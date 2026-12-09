import {
  DiplomacyEvent,
  renderDiplomacyTemplate,
} from '../data/diplomacyTemplates';
import {
  Alliance,
  BotArchetype,
  Coordinates,
  DiplomacyActionType,
  GameMessage,
  GameState,
  PactType,
  Player,
  Resources,
  ShipId,
  ShipMap,
} from '../types/game';
import { dispatchFleet } from '../engine/fleet';
import { canAfford, getRaceOfficerBonus } from '../engine/formulas';
import { getPlayerPlanets } from '../engine/economy';
import { adjustMorale, recordWarHeat } from '../engine/economyHub';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getRelation(state: GameState, playerA: string, playerB: string): number {
  return state.players[playerA]?.relations[playerB] ?? 0;
}

export function adjustRelation(state: GameState, playerA: string, playerB: string, delta: number): number {
  const a = state.players[playerA];
  const b = state.players[playerB];
  if (!a || !b) return 0;
  const next = Math.max(-100, Math.min(100, (a.relations[playerB] ?? 0) + delta));
  a.relations[playerB] = next;
  b.relations[playerA] = next;
  return next;
}

export function getRelationLabelVi(score: number): { label: string; colorClass: string } {
  if (score >= 60) return { label: 'Đồng minh thân thiết', colorClass: 'text-emerald-400' };
  if (score >= 25) return { label: 'Thân thiện', colorClass: 'text-sky-400' };
  if (score >= -15) return { label: 'Trung lập', colorClass: 'text-slate-300' };
  if (score >= -50) return { label: 'Căng thẳng', colorClass: 'text-amber-400' };
  return { label: 'Thù địch', colorClass: 'text-rose-400' };
}

export function hasActivePact(state: GameState, aId: string, bId: string, type: PactType): boolean {
  return state.pacts.some(
    (p) =>
      p.type === type &&
      ((p.playerA === aId && p.playerB === bId) || (p.playerA === bId && p.playerB === aId))
  );
}

export function areAllies(state: GameState, aId: string, bId: string): boolean {
  const a = state.players[aId];
  const b = state.players[bId];
  return Boolean(a?.allianceId && b?.allianceId && a.allianceId === b.allianceId);
}

function getResourceValue(r: Resources): number {
  // Standard OGame relative value: 1 Metal : 1.5 Crystal : 2.5 Deuterium
  return r.metal * 1 + r.crystal * 1.5 + r.deuterium * 2.5;
}

function addMessage(state: GameState, msg: GameMessage): void {
  state.messages.unshift(msg);
}

export interface DiplomacyActionParams {
  targetBotId: string;
  actionType: DiplomacyActionType;
  originPlanetId?: string;
  offer?: Resources;
  request?: Resources;
  targetCoords?: Coordinates;
  customText?: string;
  now: number;
}

export interface DiplomacyActionResult {
  ok: boolean;
  accepted?: boolean;
  replyMessage?: GameMessage;
  error?: string;
}

export function executeDiplomacyAction(
  state: GameState,
  params: DiplomacyActionParams
): DiplomacyActionResult {
  const human = state.players[state.humanPlayerId];
  const bot = state.players[params.targetBotId];
  if (!human || !bot || !bot.isBot) {
    return { ok: false, error: 'Đế chế mục tiêu không hợp lệ.' };
  }

  const archetype: BotArchetype = bot.botArchetype ?? 'miner';
  const rel = getRelation(state, human.id, bot.id);
  const botPlanets = getPlayerPlanets(state, bot.id);
  const botHome = botPlanets[0];
  const humanPlanets = getPlayerPlanets(state, human.id);
  const humanPlanet =
    (params.originPlanetId ? state.planets[params.originPlanetId] : undefined) ?? humanPlanets[0];

  // Human Envoy VIP Officer: +25% diplomacy acceptance (+31.25% with Humans planet synergy)
  const envoyBonus = getRaceOfficerBonus(human, humanPlanet, 'humanEnvoy', 0.25, params.now);
  const envoyRelationBoost = Math.round(envoyBonus * 100);

  const varsBase = {
    playerName: human.name,
    botName: bot.name,
    planetName: botHome?.name ?? 'Hành tinh chủ',
    metal: params.request?.metal ?? params.offer?.metal ?? 0,
    crystal: params.request?.crystal ?? params.offer?.crystal ?? 0,
    deuterium: params.request?.deuterium ?? params.offer?.deuterium ?? 0,
  };

  const buildReply = (
    event: DiplomacyEvent,
    subject: string,
    accepted: boolean,
    category: GameMessage['category'] = 'diplomacy'
  ): GameMessage => ({
    id: makeId('dip'),
    fromId: bot.id,
    fromName: bot.name,
    toId: human.id,
    category,
    subject,
    body: renderDiplomacyTemplate(archetype, event, varsBase),
    timestamp: params.now,
    read: false,
    actionPayload: {
      actionType: params.actionType,
      status: accepted ? 'accepted' : 'rejected',
      offer: params.offer,
      request: params.request,
      targetCoords: params.targetCoords,
    },
  });

  switch (params.actionType) {
    case 'propose_nap': {
      if (hasActivePact(state, human.id, bot.id, 'nap')) {
        return { ok: false, error: 'Hai bên đã có Hiệp ước Không xâm phạm (NAP).' };
      }
      const threshold =
        archetype === 'miner' ? -15 : archetype === 'turtle' ? -5 : archetype === 'fleeter' ? 10 : 25;
      const strengthBonus =
        human.points.military > bot.points.military * 1.25 ? 20 : 0;
      const accepted =
        !hasActivePact(state, human.id, bot.id, 'war') &&
        rel + strengthBonus + envoyRelationBoost >= threshold;

      if (accepted) {
        state.pacts.push({
          id: makeId('pact'),
          playerA: human.id,
          playerB: bot.id,
          type: 'nap',
          createdAt: params.now,
          expiresAt: params.now + 24 * 3_600_000, // 24h
        });
        adjustRelation(state, human.id, bot.id, 15);
      } else {
        adjustRelation(state, human.id, bot.id, -4);
      }

      const msg = buildReply(
        accepted ? 'nap_accept' : 'nap_reject',
        accepted ? `Chấp thuận NAP từ ${bot.name}` : `Từ chối NAP từ ${bot.name}`,
        accepted
      );
      addMessage(state, msg);
      return { ok: true, accepted, replyMessage: msg };
    }

    case 'propose_alliance_join': {
      if (!bot.allianceId || !state.alliances[bot.allianceId]) {
        return { ok: false, error: `${bot.name} hiện không thuộc liên minh nào.` };
      }
      if (human.allianceId === bot.allianceId) {
        return { ok: false, error: 'Ngài đã là thành viên của liên minh này rồi.' };
      }

      const targetAlly = state.alliances[bot.allianceId];
      const threshold = archetype === 'miner' || archetype === 'turtle' ? 10 : 20;
      const accepted =
        !hasActivePact(state, human.id, bot.id, 'war') &&
        targetAlly.memberIds.length < 10 &&
        rel + envoyRelationBoost >= threshold;

      if (accepted) {
        if (human.allianceId) {
          leaveAlliance(state, human.id);
        }
        human.allianceId = targetAlly.id;
        if (!targetAlly.memberIds.includes(human.id)) {
          targetAlly.memberIds.push(human.id);
        }
        for (const memberId of targetAlly.memberIds) {
          if (memberId !== human.id) {
            adjustRelation(state, human.id, memberId, 25);
          }
        }
      } else {
        adjustRelation(state, human.id, bot.id, -3);
      }

      const msg = buildReply(
        accepted ? 'alliance_join' : 'alliance_reject',
        accepted
          ? `Chào mừng gia nhập [${targetAlly.tag}] ${targetAlly.name}`
          : `Đơn gia nhập [${targetAlly.tag}] chưa được duyệt`,
        accepted,
        'alliance'
      );
      addMessage(state, msg);
      return { ok: true, accepted, replyMessage: msg };
    }

    case 'invite_alliance': {
      if (!human.allianceId || !state.alliances[human.allianceId]) {
        return { ok: false, error: 'Hãy tạo Liên minh của riêng ngài trước khi mời người khác.' };
      }
      const myAlly = state.alliances[human.allianceId];
      if (bot.allianceId) {
        return { ok: false, error: `${bot.name} đã thuộc liên minh khác.` };
      }

      const threshold = archetype === 'miner' ? 15 : archetype === 'turtle' ? 20 : 30;
      const accepted =
        rel + envoyRelationBoost >= threshold && !hasActivePact(state, human.id, bot.id, 'war');

      if (accepted) {
        bot.allianceId = myAlly.id;
        if (!myAlly.memberIds.includes(bot.id)) {
          myAlly.memberIds.push(bot.id);
        }
        adjustRelation(state, human.id, bot.id, 30);
      }

      const msg = buildReply(
        accepted ? 'alliance_join' : 'alliance_reject',
        accepted
          ? `${bot.name} đã gia nhập [${myAlly.tag}]!`
          : `${bot.name} từ chối lời mời liên minh`,
        accepted,
        'alliance'
      );
      addMessage(state, msg);
      return { ok: true, accepted, replyMessage: msg };
    }

    case 'offer_trade': {
      if (!humanPlanet || !botHome) {
        return { ok: false, error: 'Thiếu hành tinh để thực hiện giao dịch.' };
      }
      const offer: Resources = params.offer ?? { metal: 0, crystal: 0, deuterium: 0 };
      const request: Resources = params.request ?? { metal: 0, crystal: 0, deuterium: 0 };
      const offerVal = getResourceValue(offer);
      const reqVal = getResourceValue(request);

      if (offerVal <= 0 || reqVal <= 0) {
        return { ok: false, error: 'Hãy nhập số lượng tài nguyên muốn trao đổi.' };
      }
      if (!canAfford(humanPlanet.resources, offer)) {
        return { ok: false, error: 'Hành tinh hiện tại không đủ tài nguyên để giao dịch.' };
      }

      const botCanAfford = canAfford(botHome.resources, request);
      const baseFairness = 0.92 + (rel >= 25 ? -0.1 : rel < -20 ? 0.2 : 0);
      const fairnessFactor = Math.max(0.55, baseFairness * (1 - envoyBonus));
      const accepted =
        botCanAfford &&
        !hasActivePact(state, human.id, bot.id, 'war') &&
        offerVal >= reqVal * fairnessFactor;

      if (accepted) {
        humanPlanet.resources.metal = Math.max(0, humanPlanet.resources.metal - offer.metal) + request.metal;
        humanPlanet.resources.crystal = Math.max(0, humanPlanet.resources.crystal - offer.crystal) + request.crystal;
        humanPlanet.resources.deuterium = Math.max(0, humanPlanet.resources.deuterium - offer.deuterium) + request.deuterium;

        botHome.resources.metal = Math.max(0, botHome.resources.metal - request.metal) + offer.metal;
        botHome.resources.crystal = Math.max(0, botHome.resources.crystal - request.crystal) + offer.crystal;
        botHome.resources.deuterium = Math.max(0, botHome.resources.deuterium - request.deuterium) + offer.deuterium;

        adjustRelation(state, human.id, bot.id, 8);
      } else {
        adjustRelation(state, human.id, bot.id, -2);
      }

      const msg = buildReply(
        accepted ? 'trade_accept' : 'trade_reject',
        accepted ? `Giao thương thành công với ${bot.name}` : `${bot.name} từ chối giao thương`,
        accepted
      );
      addMessage(state, msg);
      return { ok: true, accepted, replyMessage: msg };
    }

    case 'demand_tribute': {
      if (!humanPlanet || !botHome) {
        return { ok: false, error: 'Không tìm thấy hành tinh nhận cống phẩm.' };
      }
      const req: Resources = params.request ?? {
        metal: Math.floor(botHome.resources.metal * 0.25),
        crystal: Math.floor(botHome.resources.crystal * 0.25),
        deuterium: Math.floor(botHome.resources.deuterium * 0.2),
      };
      const milRatio = (human.points.military + 1) / (bot.points.military + 1);
      const requiredRatio =
        (archetype === 'miner' ? 1.35 : archetype === 'turtle' ? 2.4 : archetype === 'fleeter' ? 2.1 : 2.3) *
        (1 - envoyBonus);

      const accepted = milRatio >= requiredRatio && canAfford(botHome.resources, req);

      if (accepted) {
        botHome.resources.metal = Math.max(0, botHome.resources.metal - req.metal);
        botHome.resources.crystal = Math.max(0, botHome.resources.crystal - req.crystal);
        botHome.resources.deuterium = Math.max(0, botHome.resources.deuterium - req.deuterium);

        humanPlanet.resources.metal += req.metal;
        humanPlanet.resources.crystal += req.crystal;
        humanPlanet.resources.deuterium += req.deuterium;

        adjustRelation(state, human.id, bot.id, -25);
      } else {
        adjustRelation(state, human.id, bot.id, -35);
      }

      const msg = buildReply(
        accepted ? 'tribute_accept' : 'tribute_reject',
        accepted ? `${bot.name} chấp nhận cống nạp` : `${bot.name} từ chối cống nạp!`,
        accepted
      );
      addMessage(state, msg);
      return { ok: true, accepted, replyMessage: msg };
    }

    case 'request_acs_defend': {
      if (!humanPlanet || !botHome) {
        return { ok: false, error: 'Thiếu thông tin hành tinh để chi viện ACS.' };
      }
      const allied = areAllies(state, human.id, bot.id);
      if (!allied && rel < 40) {
        return {
          ok: false,
          error: `${bot.name} chỉ gửi ACS Defend cho Đồng minh cùng Liên minh hoặc quan hệ từ +40 trở lên.`,
        };
      }

      const defendShips = pickSupportFleet(botHome);
      if (Object.keys(defendShips).length === 0) {
        return { ok: false, error: `${bot.name} hiện không có chiến hạm rảnh rỗi tại cảng để chi viện.` };
      }

      const res = dispatchFleet(state, {
        ownerId: bot.id,
        originPlanetId: botHome.id,
        targetCoords: humanPlanet.coords,
        mission: 'acs_defend',
        ships: defendShips,
        now: params.now,
      });

      if (!res.ok) {
        return { ok: false, error: `${bot.name} không thể xuất kích: ${res.error ?? 'lỗi hạm đội'}` };
      }

      const msg = buildReply(
        'acs_defend_coming',
        `[ACS Defend] ${bot.name} đang chi viện cho ${humanPlanet.name}!`,
        true,
        'alliance'
      );
      addMessage(state, msg);
      return { ok: true, accepted: true, replyMessage: msg };
    }

    case 'request_acs_attack': {
      if (!botHome || !params.targetCoords) {
        return { ok: false, error: 'Hãy chọn tọa độ mục tiêu để phối hợp ACS Attack.' };
      }
      const allied = areAllies(state, human.id, bot.id);
      if (!allied && rel < 45) {
        return { ok: false, error: 'Cần là Đồng minh hoặc quan hệ >= +45 để phối hợp ACS Attack.' };
      }

      const attackShips = pickSupportFleet(botHome);
      if (Object.keys(attackShips).length === 0) {
        return { ok: false, error: `${bot.name} không có đủ tàu chiến tại căn cứ để tham gia liên kích.` };
      }

      const res = dispatchFleet(state, {
        ownerId: bot.id,
        originPlanetId: botHome.id,
        targetCoords: params.targetCoords,
        mission: 'acs_attack',
        ships: attackShips,
        now: params.now,
      });

      if (!res.ok) {
        return { ok: false, error: `${bot.name} không thể xuất kích ACS Attack: ${res.error ?? ''}` };
      }

      const msg: GameMessage = {
        id: makeId('acs'),
        fromId: bot.id,
        fromName: bot.name,
        toId: human.id,
        category: 'alliance',
        subject: `[ACS Attack] ${bot.name} xuất kích tới [${params.targetCoords.galaxy}:${params.targetCoords.system}:${params.targetCoords.position}]`,
        body: `Rõ thưa ${human.name}! Phi đội liên kích của ${bot.name} đã rời quỹ đạo tiến về tọa độ [${params.targetCoords.galaxy}:${params.targetCoords.system}:${params.targetCoords.position}]. Hẹn gặp nhau trên chiến trường!`,
        timestamp: params.now,
        read: false,
        actionPayload: {
          actionType: 'request_acs_attack',
          status: 'accepted',
          targetCoords: params.targetCoords,
        },
      };
      addMessage(state, msg);
      return { ok: true, accepted: true, replyMessage: msg };
    }

    case 'declare_war': {
      // Remove existing NAPs
      state.pacts = state.pacts.filter(
        (p) =>
          !(
            (p.playerA === human.id && p.playerB === bot.id) ||
            (p.playerA === bot.id && p.playerB === human.id)
          )
      );
      state.pacts.push({
        id: makeId('war'),
        playerA: human.id,
        playerB: bot.id,
        type: 'war',
        createdAt: params.now,
      });
      adjustRelation(state, human.id, bot.id, -120);
      recordWarHeat(human, 20);
      adjustMorale(human, -6);
      if (human.tradePartnerIds?.includes(bot.id)) {
        human.tradePartnerIds = human.tradePartnerIds.filter((id) => id !== bot.id);
      }

      const msg = buildReply('war_declared', `Tuyên chiến với ${bot.name}!`, true);
      addMessage(state, msg);
      return { ok: true, accepted: true, replyMessage: msg };
    }

    case 'chat':
    default: {
      // Friendly chat gives a tiny +2 relation bump if not at war
      if (!hasActivePact(state, human.id, bot.id, 'war')) {
        adjustRelation(state, human.id, bot.id, 2);
      }
      const msg = buildReply('chat_reply', `Phản hồi ngoại giao từ ${bot.name}`, true);
      addMessage(state, msg);
      return { ok: true, accepted: true, replyMessage: msg };
    }
  }
}

export async function generateOptionalOllamaReply(
  state: GameState,
  botId: string,
  userMessage: string
): Promise<string | null> {
  const endpoint = state.settings.ollamaEndpoint?.trim();
  if (!endpoint) return null;

  const bot = state.players[botId];
  const human = state.players[state.humanPlayerId];
  if (!bot || !human) return null;

  const model = state.settings.ollamaModel?.trim() || 'qwen3.5:4b';
  const rel = getRelation(state, human.id, bot.id);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`${endpoint.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        prompt: `Bạn là ${bot.name} (tính cách: ${bot.botArchetype ?? 'miner'}, chủng tộc: ${bot.primaryRace}) trong game chiến thuật vũ trụ OGame. Điểm quan hệ với người chơi ${human.name} là ${rel}/100. Hãy trả lời ngắn gọn (tối đa 2 câu) bằng tiếng Việt nhập vai sci-fi cho tin nhắn sau: "${userMessage}"`,
      }),
    });
    clearTimeout(timeout);
    if (!resp.ok) return null;
    const data = (await resp.json()) as { response?: string };
    return data.response?.trim() || null;
  } catch {
    return null; // Graceful fallback to offline templates
  }
}

function pickSupportFleet(planet: { ships: ShipMap }): ShipMap {
  const combatPriority: ShipId[] = [
    'lightFighter',
    'heavyFighter',
    'cruiser',
    'battleship',
    'battlecruiser',
    'destroyer',
    'bomber',
    'reaper',
    'aegisFrigate',
    'magmaBastion',
    'swarmDrone',
    'apexDreadnought',
    'voidStalker',
    'psionicLeviathan',
  ];
  const out: ShipMap = {};
  for (const sId of combatPriority) {
    const avail = planet.ships[sId] ?? 0;
    const send = Math.ceil(avail * 0.5);
    if (send > 0) {
      out[sId] = send;
    }
  }
  return out;
}

export function checkAlliedAcsDefendResponse(state: GameState, now: number): void {
  const human = state.players[state.humanPlayerId];
  if (!human) return;

  const humanPlanetIds = new Set(getPlayerPlanets(state, human.id).map((p) => p.id));

  // Find incoming enemy attack on human planet
  const incoming = state.fleets.find(
    (f) =>
      !f.returning &&
      (f.mission === 'attack' || f.mission === 'acs_attack') &&
      f.targetPlanetId &&
      humanPlanetIds.has(f.targetPlanetId) &&
      f.arrivesAt > now
  );

  if (!incoming || !incoming.targetPlanetId) return;
  const targetPlanet = state.planets[incoming.targetPlanetId];
  if (!targetPlanet) return;

  // Check if an allied bot is already defending this planet
  const alreadyDefending = state.fleets.some(
    (f) =>
      f.mission === 'acs_defend' &&
      !f.returning &&
      f.targetPlanetId === targetPlanet.id &&
      f.ownerId !== human.id
  );
  if (alreadyDefending) return;

  // Find an allied bot (same alliance or relation >= 65) with ready combat ships
  const allies = Object.values(state.players).filter(
    (p) =>
      p.isBot &&
      p.id !== incoming.ownerId &&
      (areAllies(state, human.id, p.id) || getRelation(state, human.id, p.id) >= 65)
  );

  for (const ally of allies) {
    const allyHome = getPlayerPlanets(state, ally.id)[0];
    if (!allyHome) continue;
    const supportShips = pickSupportFleet(allyHome);
    if (Object.keys(supportShips).length === 0) continue;

    const dispatched = dispatchFleet(state, {
      ownerId: ally.id,
      originPlanetId: allyHome.id,
      targetCoords: targetPlanet.coords,
      mission: 'acs_defend',
      ships: supportShips,
      now,
    });

    if (dispatched.ok) {
      addMessage(state, {
        id: makeId('acs_auto'),
        fromId: ally.id,
        fromName: ally.name,
        toId: human.id,
        category: 'alliance',
        subject: `[Tự động ACS Defend] ${ally.name} đang chi viện ${targetPlanet.name}!`,
        body: renderDiplomacyTemplate(ally.botArchetype ?? 'miner', 'acs_defend_coming', {
          playerName: human.name,
          botName: ally.name,
          planetName: targetPlanet.name,
        }),
        timestamp: now,
        read: false,
      });
      return; // One automatic allied wave per incoming attack
    }
  }
}

export function createPlayerAlliance(
  state: GameState,
  tag: string,
  name: string,
  description: string,
  now: number
): { ok: boolean; error?: string; alliance?: Alliance } {
  const human = state.players[state.humanPlayerId];
  if (!human) return { ok: false, error: 'Không tìm thấy người chơi.' };

  const cleanTag = tag.trim().toUpperCase().slice(0, 6);
  const cleanName = name.trim().slice(0, 32);
  if (cleanTag.length < 2 || cleanName.length < 3) {
    return { ok: false, error: 'Tag phải từ 2–6 ký tự và Tên liên minh ít nhất 3 ký tự.' };
  }

  const dupTag = Object.values(state.alliances).some((a) => a.tag.toUpperCase() === cleanTag);
  if (dupTag) {
    return { ok: false, error: `Tag [${cleanTag}] đã tồn tại trong thiên hà.` };
  }

  if (human.allianceId) {
    leaveAlliance(state, human.id);
  }

  const alliance: Alliance = {
    id: makeId('ally'),
    tag: cleanTag,
    name: cleanName,
    leaderId: human.id,
    memberIds: [human.id],
    description: description.trim() || 'Liên minh mới thành lập của chỉ huy thiên hà.',
    createdAt: now,
  };

  state.alliances[alliance.id] = alliance;
  human.allianceId = alliance.id;
  return { ok: true, alliance };
}

export function leaveAlliance(state: GameState, playerId: string): { ok: boolean; error?: string } {
  const player = state.players[playerId];
  if (!player || !player.allianceId) {
    return { ok: false, error: 'Bạn hiện không thuộc liên minh nào.' };
  }

  const ally = state.alliances[player.allianceId];
  player.allianceId = undefined;

  if (ally) {
    ally.memberIds = ally.memberIds.filter((id) => id !== playerId);
    if (ally.memberIds.length === 0) {
      delete state.alliances[ally.id];
    } else if (ally.leaderId === playerId) {
      ally.leaderId = ally.memberIds[0];
    }
  }

  return { ok: true };
}
