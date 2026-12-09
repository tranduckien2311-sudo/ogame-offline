import { EXPEDITION_DROP_ITEM_IDS, SHOP_ITEMS } from '../data/shopCatalog';
import type {
  AuctionState,
  BlackMarketOffer,
  Coordinates,
  EconomyHubState,
  GameState,
  LifeformRace,
  MarketRates,
  MercenaryContract,
  Planet,
  Player,
  QuestProgress,
  ResourceType,
  Resources,
  ShopItemId,
} from '../types/game';
import { canAfford, getStorageCapacity } from './formulas';
import { getLifeformFoodConsumptionPerHour, getLifeformFoodPerHour } from './lifeforms';

export const MARKET_REFRESH_MS = 20 * 60 * 1000;
export const BLACK_MARKET_REFRESH_MS = 30 * 60 * 1000;
export const AUCTION_ROUND_MS = 10 * 60 * 1000;
export const CONTRACTS_REFRESH_MS = 45 * 60 * 1000;
export const DAILY_QUEST_RESET_MS = 24 * 60 * 60 * 1000;
export const MAX_TRADE_PARTNERS = 5;
export const MAX_ACCEPTED_CONTRACTS = 5;

export type MoraleTierId = 'prosperous' | 'stable' | 'unrest' | 'crisis';

export interface MoraleTierInfo {
  id: MoraleTierId;
  nameVi: string;
  prodBonus: number;
  tourismMult: number;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  summaryVi: string;
}

export interface AllianceSynergiesSummary {
  inAlliance: boolean;
  allianceTag?: string;
  allianceName?: string;
  allyCount: number;
  distinctAllyRaces: LifeformRace[];
  // 1. Cultural Exchange
  culturalResearchSpeedBonus: number; // +4% if Humans ally
  culturalMcProdBonus: number; // +4% if Rock'tal ally
  culturalShipyardSpeedBonus: number; // +5% if Mechas ally
  culturalExpeditionBonus: number; // +8% if Kaelesh ally
  // 2. Alliance Research Network
  researchTimeReduction: number; // -4% per ally, max -20%
  // 3. Allied Refueling
  fuelReduction: number; // -15% when >=1 bot ally
  acsDefendSpeedBonus: number; // +25% when >=1 bot ally
  // 4. Shared Intel
  sharedIntelActive: boolean;
  espionageLevelBonus: number; // +2 when >=1 bot ally
  // 5. Ally Contracts Bonus
  allyContractRewardBonus: number; // +25% when >=1 bot ally
}

export interface EmpireEconomySummary {
  warHeat: number;
  morale: number;
  targetMorale: number;
  moraleTier: MoraleTierInfo;
  tradePartnerIds: string[];
  tradePartnersCount: number;
  maxTradePartners: number;
  rawTradeProdBonus: number;
  tradeProdBonus: number;
  tourismPerHour: {
    crystal: number;
    deuterium: number;
    darkMatter: number;
  };
  allianceSynergies: AllianceSynergiesSummary;
  totalLifeformPop: number;
  energySurplusOk: boolean;
  foodSurplusOk: boolean;
}

let hubIdSeq = 0;

function makeHubId(prefix: string, now: number): string {
  hubIdSeq += 1;
  return `${prefix}_${now.toString(36)}_${hubIdSeq}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hasPactOfType(
  state: GameState,
  aId: string,
  bId: string,
  type: 'nap' | 'alliance_ally' | 'war',
): boolean {
  return state.pacts.some(
    (p) =>
      p.type === type &&
      ((p.playerA === aId && p.playerB === bId) || (p.playerA === bId && p.playerB === aId)),
  );
}

function areSameAlliance(a: Player | undefined, b: Player | undefined): boolean {
  return Boolean(a?.allianceId && b?.allianceId && a.allianceId === b.allianceId);
}

export function getMoraleTier(morale: number): MoraleTierInfo {
  const m = clamp(morale, 0, 100);
  if (m >= 85) {
    return {
      id: 'prosperous',
      nameVi: 'Hưng Thịnh',
      prodBonus: 0.1,
      tourismMult: 1.25,
      colorClass: 'text-emerald-300',
      bgClass: 'bg-emerald-500/15',
      borderClass: 'border-emerald-400/45',
      summaryVi: '+10% sản lượng mỏ • +25% thu nhập Du lịch',
    };
  }
  if (m >= 55) {
    return {
      id: 'stable',
      nameVi: 'Ổn Định',
      prodBonus: 0,
      tourismMult: 1,
      colorClass: 'text-sky-300',
      bgClass: 'bg-sky-500/15',
      borderClass: 'border-sky-400/45',
      summaryVi: 'Kinh tế vận hành ổn định (0% phạt/thưởng)',
    };
  }
  if (m >= 30) {
    return {
      id: 'unrest',
      nameVi: 'Bất Mãn',
      prodBonus: -0.15,
      tourismMult: 0.7,
      colorClass: 'text-amber-300',
      bgClass: 'bg-amber-500/15',
      borderClass: 'border-amber-400/45',
      summaryVi: '-15% sản lượng mỏ • -30% thu nhập Du lịch',
    };
  }
  return {
    id: 'crisis',
    nameVi: 'Bất Ổn',
    prodBonus: -0.3,
    tourismMult: 0.3,
    colorClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15',
    borderClass: 'border-rose-400/45',
    summaryVi: '-30% sản lượng mỏ • -70% thu nhập Du lịch',
  };
}

export function recordWarHeat(player: Player | undefined, delta: number): number {
  if (!player) return 0;
  const next = clamp((player.warHeat ?? 0) + delta, 0, 100);
  player.warHeat = next;
  return next;
}

export function adjustMorale(player: Player | undefined, delta: number): number {
  if (!player) return 70;
  const next = clamp((player.morale ?? 70) + delta, 0, 100);
  player.morale = next;
  return next;
}

export function getAllianceSynergies(
  state: GameState,
  playerId?: string,
): AllianceSynergiesSummary {
  const player = state.players[playerId ?? state.humanPlayerId];
  const alliance = player?.allianceId ? state.alliances[player.allianceId] : undefined;

  if (!player || !alliance) {
    return {
      inAlliance: false,
      allyCount: 0,
      distinctAllyRaces: [],
      culturalResearchSpeedBonus: 0,
      culturalMcProdBonus: 0,
      culturalShipyardSpeedBonus: 0,
      culturalExpeditionBonus: 0,
      researchTimeReduction: 0,
      fuelReduction: 0,
      acsDefendSpeedBonus: 0,
      sharedIntelActive: false,
      espionageLevelBonus: 0,
      allyContractRewardBonus: 0,
    };
  }

  const allyBots = alliance.memberIds
    .map((id) => state.players[id])
    .filter((p): p is Player => Boolean(p && p.id !== player.id && p.isBot));

  const raceSet = new Set<LifeformRace>();
  for (const ally of allyBots) {
    raceSet.add(ally.primaryRace);
  }
  const distinctAllyRaces = Array.from(raceSet);
  const allyCount = allyBots.length;
  const hasAllies = allyCount >= 1;

  return {
    inAlliance: true,
    allianceTag: alliance.tag,
    allianceName: alliance.name,
    allyCount,
    distinctAllyRaces,
    culturalResearchSpeedBonus: raceSet.has('humans') ? 0.04 : 0,
    culturalMcProdBonus: raceSet.has('rocktal') ? 0.04 : 0,
    culturalShipyardSpeedBonus: raceSet.has('mechas') ? 0.05 : 0,
    culturalExpeditionBonus: raceSet.has('kaelesh') ? 0.08 : 0,
    researchTimeReduction: Math.min(0.2, allyCount * 0.04),
    fuelReduction: hasAllies ? 0.15 : 0,
    acsDefendSpeedBonus: hasAllies ? 0.25 : 0,
    sharedIntelActive: hasAllies,
    espionageLevelBonus: hasAllies ? 2 : 0,
    allyContractRewardBonus: hasAllies ? 0.25 : 0,
  };
}

export function isTradePartnerEligible(
  state: GameState,
  botId: string,
  playerId?: string,
): {
  eligible: boolean;
  reason?: string;
  isAlly: boolean;
  hasNap: boolean;
  relation: number;
} {
  const player = state.players[playerId ?? state.humanPlayerId];
  const bot = state.players[botId];
  if (!player || !bot || !bot.isBot) {
    return {
      eligible: false,
      reason: 'Đối tác không hợp lệ.',
      isAlly: false,
      hasNap: false,
      relation: 0,
    };
  }

  const relation = player.relations[botId] ?? 0;
  const isAlly = areSameAlliance(player, bot);
  const hasNap = hasPactOfType(state, player.id, botId, 'nap');
  const atWar = hasPactOfType(state, player.id, botId, 'war');

  if (atWar) {
    return {
      eligible: false,
      reason: 'Đang có chiến tranh với đế chế này.',
      isAlly,
      hasNap,
      relation,
    };
  }

  if (isAlly || hasNap || relation >= 20) {
    return { eligible: true, isAlly, hasNap, relation };
  }

  return {
    eligible: false,
    reason: 'Cần NAP, cùng Liên minh hoặc quan hệ từ +20 trở lên.',
    isAlly,
    hasNap,
    relation,
  };
}

export function getValidTradePartnerIds(state: GameState, playerId?: string): string[] {
  const player = state.players[playerId ?? state.humanPlayerId];
  if (!player?.tradePartnerIds || player.tradePartnerIds.length === 0) return [];
  const valid: string[] = [];
  for (const botId of player.tradePartnerIds) {
    if (valid.includes(botId)) continue;
    const check = isTradePartnerEligible(state, botId, player.id);
    if (check.eligible) {
      valid.push(botId);
    }
    if (valid.length >= MAX_TRADE_PARTNERS) break;
  }
  return valid;
}

export function getTradeAgreementProdBonus(
  state: GameState,
  player: Player | undefined,
): { rawBonus: number; effectiveBonus: number; partnerIds: string[] } {
  if (!player) return { rawBonus: 0, effectiveBonus: 0, partnerIds: [] };
  const partnerIds = getValidTradePartnerIds(state, player.id);
  let rawBonus = 0;
  for (const botId of partnerIds) {
    const bot = state.players[botId];
    if (!bot) continue;
    rawBonus += areSameAlliance(player, bot) ? 0.06 : 0.04;
  }
  rawBonus = Math.min(0.25, rawBonus);

  const warHeat = clamp(player.warHeat ?? 0, 0, 100);
  const heatScale = Math.max(0.2, 1 - warHeat * 0.008);
  const effectiveBonus = rawBonus * heatScale;

  return { rawBonus, effectiveBonus, partnerIds };
}

export function getEmpireProductionBonuses(
  state: GameState,
  player: Player | undefined,
): { tradeProdBonus: number; allianceMcBonus: number } {
  if (!player) return { tradeProdBonus: 0, allianceMcBonus: 0 };
  const trade = getTradeAgreementProdBonus(state, player);
  const syn = getAllianceSynergies(state, player.id);
  return {
    tradeProdBonus: trade.effectiveBonus,
    allianceMcBonus: syn.culturalMcProdBonus,
  };
}

export function toggleTradeAgreement(
  state: GameState,
  botId: string,
  now: number = Date.now(),
): { ok: boolean; active?: boolean; error?: string; message?: string } {
  const human = state.players[state.humanPlayerId];
  const bot = state.players[botId];
  if (!human || !bot || !bot.isBot) {
    return { ok: false, error: 'Đế chế thương mại không hợp lệ.' };
  }

  const current = getValidTradePartnerIds(state, human.id);
  if (current.includes(botId)) {
    human.tradePartnerIds = current.filter((id) => id !== botId);
    return {
      ok: true,
      active: false,
      message: `Đã hủy Hiệp ước Thương mại với ${bot.name}.`,
    };
  }

  const check = isTradePartnerEligible(state, botId, human.id);
  if (!check.eligible) {
    return { ok: false, error: check.reason ?? 'Chưa đủ điều kiện ký Hiệp ước Thương mại.' };
  }

  if (current.length >= MAX_TRADE_PARTNERS) {
    return {
      ok: false,
      error: `Đã đạt tối đa ${MAX_TRADE_PARTNERS} đối tác Hiệp ước Thương mại.`,
    };
  }

  human.tradePartnerIds = [...current, botId];
  syncMilestoneQuests(state, now);

  const pct = check.isAlly ? '+6%' : '+4%';
  return {
    ok: true,
    active: true,
    message: `Đã ký Hiệp ước Thương mại với ${bot.name} (${pct} sản lượng toàn đế chế)!`,
  };
}

export function getEmpireEconomySummary(
  state: GameState,
  _now: number = Date.now(),
  playerId?: string,
): EmpireEconomySummary {
  const player = state.players[playerId ?? state.humanPlayerId];
  const warHeat = clamp(player?.warHeat ?? 0, 0, 100);
  const morale = clamp(player?.morale ?? 70, 0, 100);
  const moraleTier = getMoraleTier(morale);
  const trade = getTradeAgreementProdBonus(state, player);
  const allianceSynergies = getAllianceSynergies(state, player?.id);

  const ownedPlanets = Object.values(state.planets).filter(
    (p) => p.ownerId === (player?.id ?? '') && !p.coords.isMoon,
  );

  let totalLifeformPop = 0;
  let energyDeficitCount = 0;
  let totalFoodNet = 0;
  let hasLifeform = false;

  for (const p of ownedPlanets) {
    if (p.energyUsed > p.energyProduced) {
      energyDeficitCount += 1;
    }
    if (p.lifeform) {
      hasLifeform = true;
      totalLifeformPop += p.lifeform.population;
      const foodProd = getLifeformFoodPerHour(p.lifeform, state.settings.ecoSpeed);
      const foodUse = getLifeformFoodConsumptionPerHour(p.lifeform);
      totalFoodNet += foodProd - foodUse;
    }
  }

  const energySurplusOk = energyDeficitCount === 0;
  const foodSurplusOk = !hasLifeform || totalFoodNet >= 0;

  const peaceFactor = Math.max(0.1, 1 - warHeat * 0.008);
  const speedMult = Math.max(1, Math.sqrt(Math.max(1, state.settings.ecoSpeed)));
  const partnerTourismMult =
    1 + trade.partnerIds.length * 0.25 + allianceSynergies.allyCount * 0.2;
  const baseTourismScore = (totalLifeformPop * 0.12 + 40) * partnerTourismMult * speedMult;

  const tourismPerHour = {
    crystal: Math.floor(baseTourismScore * 2.2 * peaceFactor * moraleTier.tourismMult),
    deuterium: Math.floor(baseTourismScore * 0.9 * peaceFactor * moraleTier.tourismMult),
    darkMatter: Math.floor(
      (15 +
        totalLifeformPop * 0.015 +
        trade.partnerIds.length * 12 +
        allianceSynergies.allyCount * 15) *
        peaceFactor *
        moraleTier.tourismMult,
    ),
  };

  let targetMorale = 68;
  targetMorale += energySurplusOk ? 6 : -Math.min(20, energyDeficitCount * 10);
  targetMorale += foodSurplusOk ? 5 : -8;
  targetMorale += Math.min(15, trade.partnerIds.length * 3);
  targetMorale += Math.min(12, allianceSynergies.allyCount * 3);
  if (tourismPerHour.crystal >= 200) targetMorale += 4;
  targetMorale -= warHeat * 0.45;
  targetMorale = clamp(Math.round(targetMorale), 0, 100);

  return {
    warHeat,
    morale,
    targetMorale,
    moraleTier,
    tradePartnerIds: trade.partnerIds,
    tradePartnersCount: trade.partnerIds.length,
    maxTradePartners: MAX_TRADE_PARTNERS,
    rawTradeProdBonus: trade.rawBonus,
    tradeProdBonus: trade.effectiveBonus,
    tourismPerHour,
    allianceSynergies,
    totalLifeformPop,
    energySurplusOk,
    foodSurplusOk,
  };
}

// ==========================================
// MARKET RATES, BLACK MARKET, AUCTION, CONTRACTS, QUESTS
// ==========================================

function generateMarketRates(now: number, rng: () => number): MarketRates {
  // Fluctuates around classic 3:2:1 (metalToCrystal ~1.5, metalToDeuterium ~3.0, crystalToDeuterium ~2.0)
  const m2c = Number((1.35 + rng() * 0.3).toFixed(2));
  const m2d = Number((2.65 + rng() * 0.7).toFixed(2));
  const c2d = Number((m2d / m2c).toFixed(2));
  return {
    metalToCrystal: m2c,
    metalToDeuterium: m2d,
    crystalToDeuterium: c2d,
    updatedAt: now,
    nextRefreshAt: now + MARKET_REFRESH_MS,
  };
}

function getItemBaseResourcePrice(itemId: ShopItemId, ecoSpeed: number): Resources {
  const def = SHOP_ITEMS[itemId];
  const dm = def?.costDm ?? 6_000;
  const speedScale = Math.max(1, Math.sqrt(Math.max(1, ecoSpeed)));
  // Affordable mid-game resource cost scaled by DM price
  const metal = Math.round((dm * 2.2 * speedScale) / 100) * 100;
  const crystal = Math.round((dm * 1.1 * speedScale) / 100) * 100;
  const deuterium = Math.round((dm * 0.45 * speedScale) / 100) * 100;
  return { metal, crystal, deuterium };
}

function generateBlackMarketOffers(
  now: number,
  ecoSpeed: number,
  rng: () => number,
): BlackMarketOffer[] {
  const pool = [...EXPEDITION_DROP_ITEM_IDS];
  const picked: ShopItemId[] = [];
  while (picked.length < 4 && pool.length > 0) {
    const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked.map((itemId, i) => {
    const base = getItemBaseResourcePrice(itemId, ecoSpeed);
    const discount = 0.85 + rng() * 0.25;
    return {
      id: makeHubId(`bm${i}`, now),
      itemId,
      cost: {
        metal: Math.max(1000, Math.round((base.metal * discount) / 100) * 100),
        crystal: Math.max(500, Math.round((base.crystal * discount) / 100) * 100),
        deuterium: Math.max(200, Math.round((base.deuterium * discount) / 100) * 100),
      },
      stock: itemId === 'ancient_artifact_core' ? 1 : 2,
      purchased: 0,
    };
  });
}

function generateAuctionRound(
  state: GameState,
  now: number,
  rng: () => number,
): AuctionState {
  const rarePool: ShopItemId[] = [
    'ancient_artifact_core',
    'lost_fleet_blueprint',
    'nanite_repair_kit',
    'hyperdrive_overcharger',
    'truce_jammer',
    'fleet_slot_plus_2',
    'expedition_slot_plus_1',
    'safe_expedition_beacon',
    'emergency_shield_capacitor',
    'supply_crate',
  ];
  const itemId = rarePool[Math.min(rarePool.length - 1, Math.floor(rng() * rarePool.length))];
  const basePrice = getItemBaseResourcePrice(itemId, state.settings.ecoSpeed);
  const startBid = Math.max(
    2_500,
    Math.round((basePrice.metal * 0.35 + basePrice.crystal * 0.5) / 500) * 500,
  );
  return {
    id: makeHubId('auc', now),
    itemId,
    startedAt: now,
    endsAt: now + AUCTION_ROUND_MS,
    currentBid: startBid,
    highestBidderId: null,
    highestBidderName: null,
    playerContributed: 0,
    resolved: false,
  };
}

function generateContracts(
  state: GameState,
  now: number,
  rng: () => number,
  existingKeep: MercenaryContract[] = [],
): MercenaryContract[] {
  const bots = Object.values(state.players).filter((p) => p.isBot);
  if (bots.length === 0) return existingKeep;

  const speedScale = Math.max(1, Math.sqrt(Math.max(1, state.settings.ecoSpeed)));
  const contracts: MercenaryContract[] = [...existingKeep];
  const targetCount = 10;

  const pickBot = () => bots[Math.min(bots.length - 1, Math.floor(rng() * bots.length))];
  const findBotPlanet = (botId: string): Planet | undefined =>
    Object.values(state.planets).find((p) => p.ownerId === botId && !p.coords.isMoon);

  const rewardPool: ShopItemId[] = [
    'supply_crate',
    'safe_expedition_beacon',
    'debris_magnet',
    'galactic_festival_pass',
    'lifeform_growth_serum',
    'emergency_shield_capacitor',
    'hyperdrive_overcharger',
    'nanite_repair_kit',
  ];

  let guard = 0;
  while (contracts.length < targetCount && guard < 40) {
    guard += 1;
    const issuer = pickBot();
    const kindIdx = (contracts.length + guard) % 3;
    const rewardItemId =
      rng() < 0.65
        ? rewardPool[Math.min(rewardPool.length - 1, Math.floor(rng() * rewardPool.length))]
        : undefined;

    if (kindIdx === 0) {
      // Deliver resources
      const reqMetal = Math.round((4_000 + rng() * 6_000) * speedScale);
      const reqCrystal = Math.round((2_000 + rng() * 3_500) * speedScale);
      const reqDeut = Math.round((800 + rng() * 1_500) * speedScale);
      contracts.push({
        id: makeHubId('ctr', now),
        issuerBotId: issuer.id,
        issuerBotName: issuer.name,
        kind: 'deliver_resources',
        titleVi: `Tiếp tế khẩn cấp cho ${issuer.name}`,
        descriptionVi: `Chuyển gấp tài nguyên xây dựng để đổi lấy Vật Chất Tối và thưởng thương mại.`,
        requiredResources: { metal: reqMetal, crystal: reqCrystal, deuterium: reqDeut },
        rewardDm: Math.round(2_500 + rng() * 2_000),
        rewardResources: {
          metal: Math.round(reqCrystal * 1.4),
          crystal: Math.round(reqMetal * 0.5),
          deuterium: Math.round(reqDeut * 0.5),
        },
        rewardItemId,
        expiresAt: now + CONTRACTS_REFRESH_MS,
        status: 'available',
      });
    } else if (kindIdx === 1) {
      // Espionage target
      const otherBots = bots.filter((b) => b.id !== issuer.id);
      const targetBot =
        otherBots.length > 0
          ? otherBots[Math.min(otherBots.length - 1, Math.floor(rng() * otherBots.length))]
          : issuer;
      const targetPlanet = findBotPlanet(targetBot.id);
      if (!targetPlanet) continue;
      contracts.push({
        id: makeHubId('ctr', now),
        issuerBotId: issuer.id,
        issuerBotName: issuer.name,
        kind: 'espionage_target',
        titleVi: `Do thám căn cứ ${targetBot.name}`,
        descriptionVi: `Cử Tàu Do Thám quét hành tinh ${targetPlanet.name} [${targetPlanet.coords.galaxy}:${targetPlanet.coords.system}:${targetPlanet.coords.position}] cho ${issuer.name}.`,
        targetBotId: targetBot.id,
        targetCoords: { ...targetPlanet.coords },
        rewardDm: Math.round(3_000 + rng() * 2_000),
        rewardResources: {
          metal: Math.round(6_000 * speedScale),
          crystal: Math.round(4_000 * speedScale),
          deuterium: Math.round(2_000 * speedScale),
        },
        rewardItemId,
        expiresAt: now + CONTRACTS_REFRESH_MS,
        status: 'available',
      });
    } else {
      // Raid target
      const otherBots = bots.filter((b) => b.id !== issuer.id);
      const targetBot =
        otherBots.length > 0
          ? otherBots[Math.min(otherBots.length - 1, Math.floor(rng() * otherBots.length))]
          : issuer;
      const targetPlanet = findBotPlanet(targetBot.id);
      if (!targetPlanet) continue;
      contracts.push({
        id: makeHubId('ctr', now),
        issuerBotId: issuer.id,
        issuerBotName: issuer.name,
        kind: 'raid_target',
        titleVi: `Đột kích trừng phạt ${targetBot.name}`,
        descriptionVi: `Tấn công thắng lợi hành tinh ${targetPlanet.name} [${targetPlanet.coords.galaxy}:${targetPlanet.coords.system}:${targetPlanet.coords.position}] theo ủy thác của ${issuer.name}.`,
        targetBotId: targetBot.id,
        targetCoords: { ...targetPlanet.coords },
        rewardDm: Math.round(4_500 + rng() * 2_500),
        rewardResources: {
          metal: Math.round(10_000 * speedScale),
          crystal: Math.round(6_500 * speedScale),
          deuterium: Math.round(3_500 * speedScale),
        },
        rewardItemId: rewardItemId ?? 'supply_crate',
        expiresAt: now + CONTRACTS_REFRESH_MS,
        status: 'available',
      });
    }
  }

  return contracts;
}

function createDailyQuests(): QuestProgress[] {
  return [
    {
      id: 'daily_expeditions',
      scope: 'daily',
      titleVi: 'Thám Hiểm Vùng Sâu',
      descriptionVi: 'Hoàn thành 2 chuyến hạm đội Thám Hiểm (vị trí 16).',
      target: 2,
      current: 0,
      rewardDm: 3_500,
      rewardItemId: 'safe_expedition_beacon',
      claimed: false,
    },
    {
      id: 'daily_trade',
      scope: 'daily',
      titleVi: 'Thương Nhân Ngân Hà',
      descriptionVi: 'Thực hiện 2 giao dịch Sàn Tài Nguyên, Chợ Đen hoặc Đấu Giá.',
      target: 2,
      current: 0,
      rewardDm: 2_500,
      rewardItemId: 'supply_crate',
      claimed: false,
    },
    {
      id: 'daily_contracts',
      scope: 'daily',
      titleVi: 'Lính Đánh Thuê Tinh Nhuệ',
      descriptionVi: 'Hoàn thành & nhận thưởng 1 Hợp đồng Làm thuê.',
      target: 1,
      current: 0,
      rewardDm: 3_500,
      rewardItemId: 'nanite_repair_kit',
      claimed: false,
    },
    {
      id: 'daily_contracts_3',
      scope: 'daily',
      titleVi: 'Ông Trùm Hợp Đồng',
      descriptionVi: 'Hoàn thành & nhận thưởng 3 Hợp đồng Làm thuê trong ngày.',
      target: 3,
      current: 0,
      rewardDm: 6_000,
      rewardItemId: 'lost_fleet_blueprint',
      claimed: false,
    },
    {
      id: 'daily_build',
      scope: 'daily',
      titleVi: 'Kiến Trúc Sư Thiên Hà',
      descriptionVi: 'Đưa 3 công trình (Mỏ, Cơ sở hoặc Lifeforms) vào hàng đợi nâng cấp.',
      target: 3,
      current: 0,
      rewardDm: 2_000,
      rewardItemId: 'debris_magnet',
      claimed: false,
    },
    {
      id: 'daily_shipyard',
      scope: 'daily',
      titleVi: 'Tổng Tư Lệnh Đóng Tàu',
      descriptionVi: 'Đặt đóng tổng cộng 10 tàu chiến hoặc tháp phòng thủ tại Xưởng tàu.',
      target: 10,
      current: 0,
      rewardDm: 2_500,
      rewardItemId: 'emergency_shield_capacitor',
      claimed: false,
    },
    {
      id: 'daily_research',
      scope: 'daily',
      titleVi: 'Nhà Khoa Học Tiên Phong',
      descriptionVi: 'Bắt đầu 1 công trình Nghiên Cứu (Lab) hoặc nâng cấp Công nghệ Chủng tộc.',
      target: 1,
      current: 0,
      rewardDm: 2_500,
      rewardItemId: 'lifeform_growth_serum',
      claimed: false,
    },
    {
      id: 'daily_spy',
      scope: 'daily',
      titleVi: 'Mạng Lưới Tình Báo',
      descriptionVi: 'Gửi 2 nhiệm vụ Do Thám tới các hành tinh AI trong thiên hà.',
      target: 2,
      current: 0,
      rewardDm: 2_500,
      rewardItemId: 'truce_jammer',
      claimed: false,
    },
    {
      id: 'daily_diplomacy',
      scope: 'daily',
      titleVi: 'Nhà Ngoại Giao Tài Ba',
      descriptionVi: 'Thực hiện 2 hành động Ngoại giao hoặc ký Hiệp ước Thương mại với Bot.',
      target: 2,
      current: 0,
      rewardDm: 3_000,
      rewardItemId: 'galactic_festival_pass',
      claimed: false,
    },
    {
      id: 'daily_morale',
      scope: 'daily',
      titleVi: 'Đế Chế Hưng Thịnh',
      descriptionVi: 'Đưa chỉ số Lòng Dân đế chế đạt tối thiểu 80%.',
      target: 80,
      current: 0,
      rewardDm: 4_000,
      rewardItemId: 'hyperdrive_overcharger',
      claimed: false,
    },
  ];
}

function createMilestoneQuests(): QuestProgress[] {
  return [
    {
      id: 'mile_trade_partners',
      scope: 'milestone',
      titleVi: 'Mạng Lưới Thương Mại',
      descriptionVi: 'Ký kết đồng thời 3 Hiệp ước Thương mại với các đế chế AI.',
      target: 3,
      current: 0,
      rewardDm: 6_000,
      rewardItemId: 'galactic_festival_pass',
      claimed: false,
    },
    {
      id: 'mile_alliance',
      scope: 'milestone',
      titleVi: 'Liên Minh Hùng Cường',
      descriptionVi: 'Gia nhập hoặc lập Liên minh có ít nhất 2 thành viên.',
      target: 2,
      current: 0,
      rewardDm: 5_000,
      rewardItemId: 'fleet_slot_plus_2',
      claimed: false,
    },
    {
      id: 'mile_lifeform_pop',
      scope: 'milestone',
      titleVi: 'Đô Thị Liên Hành Tinh',
      descriptionVi: 'Đạt tổng 2.000 dân số Chủng tộc trên toàn đế chế.',
      target: 2_000,
      current: 0,
      rewardDm: 5_500,
      rewardItemId: 'lifeform_growth_serum',
      claimed: false,
    },
    {
      id: 'mile_eco_points',
      scope: 'milestone',
      titleVi: 'Cường Quốc Kinh Tế',
      descriptionVi: 'Đạt 50 điểm Kinh tế trên bảng xếp hạng thiên hà.',
      target: 50,
      current: 0,
      rewardDm: 7_500,
      rewardItemId: 'ancient_artifact_core',
      claimed: false,
    },
  ];
}

export function syncMilestoneQuests(state: GameState, _now: number = Date.now()): void {
  const hub = state.economyHub;
  const human = state.players[state.humanPlayerId];
  if (!hub || !human) return;

  const partnerCount = getValidTradePartnerIds(state, human.id).length;
  const allianceMembers = human.allianceId
    ? state.alliances[human.allianceId]?.memberIds.length ?? 0
    : 0;
  let totalPop = 0;
  for (const p of Object.values(state.planets)) {
    if (p.ownerId === human.id && !p.coords.isMoon && p.lifeform) {
      totalPop += p.lifeform.population;
    }
  }
  const ecoPts = human.points.economy;
  const moraleVal = Math.floor(clamp(human.morale ?? 70, 0, 100));

  for (const q of hub.quests) {
    if (q.id === 'mile_trade_partners') q.current = Math.max(q.current, partnerCount);
    else if (q.id === 'mile_alliance') q.current = Math.max(q.current, allianceMembers);
    else if (q.id === 'mile_lifeform_pop') q.current = Math.max(q.current, Math.floor(totalPop));
    else if (q.id === 'mile_eco_points') q.current = Math.max(q.current, Math.floor(ecoPts));
    else if (q.id === 'daily_morale' && !q.claimed) q.current = Math.max(q.current, Math.min(q.target, moraleVal));
  }
}

export type DailyQuestId =
  | 'daily_expeditions'
  | 'daily_trade'
  | 'daily_contracts'
  | 'daily_contracts_3'
  | 'daily_build'
  | 'daily_shipyard'
  | 'daily_research'
  | 'daily_spy'
  | 'daily_diplomacy'
  | 'daily_morale';

export function incrementQuestProgress(
  state: GameState,
  questId: DailyQuestId,
  delta = 1,
): void {
  const hub = state.economyHub;
  if (!hub) return;
  const q = hub.quests.find((item) => item.id === questId);
  if (q && !q.claimed) {
    q.current = Math.min(q.target, q.current + Math.max(1, delta));
  }
  if (questId === 'daily_contracts') {
    const q3 = hub.quests.find((item) => item.id === 'daily_contracts_3');
    if (q3 && !q3.claimed) {
      q3.current = Math.min(q3.target, q3.current + Math.max(1, delta));
    }
  }
}

function resolveAuctionIfEnded(
  state: GameState,
  hub: EconomyHubState,
  now: number,
  rng: () => number,
): void {
  const auc = hub.auction;
  if (!auc || auc.resolved || now < auc.endsAt) return;

  auc.resolved = true;
  const human = state.players[state.humanPlayerId];
  const itemDef = SHOP_ITEMS[auc.itemId];

  if (human && auc.highestBidderId === human.id) {
    if (!human.inventory) human.inventory = {};
    human.inventory[auc.itemId] = (human.inventory[auc.itemId] ?? 0) + 1;
    state.messages.unshift({
      id: makeHubId('msg_auc', now),
      fromId: 'system',
      fromName: 'Sàn Đấu Giá Thiên Hà',
      toId: human.id,
      category: 'system',
      subject: `Trúng đấu giá: ${itemDef?.nameVi ?? auc.itemId}!`,
      body: `Chúc mừng Chỉ huy! Ngài đã chiến thắng phiên đấu giá với mức ${auc.currentBid.toLocaleString('vi-VN')} điểm tài nguyên và nhận ngay 1× ${itemDef?.nameVi ?? auc.itemId} vào túi đồ.`,
      timestamp: now,
      read: false,
    });
  } else if (human && auc.playerContributed > 0 && auc.highestBidderName) {
    state.messages.unshift({
      id: makeHubId('msg_auc', now),
      fromId: 'system',
      fromName: 'Sàn Đấu Giá Thiên Hà',
      toId: human.id,
      category: 'system',
      subject: `Kết thúc đấu giá: ${itemDef?.nameVi ?? auc.itemId}`,
      body: `${auc.highestBidderName} đã vượt giá và giành được ${itemDef?.nameVi ?? auc.itemId} với mức ${auc.currentBid.toLocaleString('vi-VN')}. Phiên đấu giá mới đã bắt đầu!`,
      timestamp: now,
      read: false,
    });
  }

  // Start fresh 10-minute round
  hub.auction = generateAuctionRound(state, now, rng);
}

export function ensureEconomyHub(
  state: GameState,
  now: number,
  rng: () => number = Math.random,
): EconomyHubState {
  if (!state.economyHub) {
    state.economyHub = {
      rates: generateMarketRates(now, rng),
      blackMarket: generateBlackMarketOffers(now, state.settings.ecoSpeed, rng),
      blackMarketRefreshAt: now + BLACK_MARKET_REFRESH_MS,
      auction: generateAuctionRound(state, now, rng),
      contracts: generateContracts(state, now, rng),
      contractsRefreshAt: now + CONTRACTS_REFRESH_MS,
      quests: [...createDailyQuests(), ...createMilestoneQuests()],
      dailyQuestsResetAt: now + DAILY_QUEST_RESET_MS,
    };
    syncMilestoneQuests(state, now);
    return state.economyHub;
  }

  const hub = state.economyHub;

  if (!hub.rates || now >= hub.rates.nextRefreshAt) {
    hub.rates = generateMarketRates(now, rng);
  }

  if (!hub.blackMarket || hub.blackMarket.length === 0 || now >= hub.blackMarketRefreshAt) {
    hub.blackMarket = generateBlackMarketOffers(now, state.settings.ecoSpeed, rng);
    hub.blackMarketRefreshAt = now + BLACK_MARKET_REFRESH_MS;
  }

  if (!hub.auction) {
    hub.auction = generateAuctionRound(state, now, rng);
  } else if (now >= hub.auction.endsAt && !hub.auction.resolved) {
    resolveAuctionIfEnded(state, hub, now, rng);
  }

  if (!hub.contracts || hub.contracts.length < 10 || now >= hub.contractsRefreshAt) {
    const kept = (hub.contracts ?? []).filter(
      (c) => (c.status === 'accepted' || c.status === 'completed' || (now < hub.contractsRefreshAt && c.status === 'available')) && c.expiresAt > now,
    );
    hub.contracts = generateContracts(state, now, rng, kept);
    if (now >= hub.contractsRefreshAt || !hub.contractsRefreshAt) {
      hub.contractsRefreshAt = now + CONTRACTS_REFRESH_MS;
    }
  }

  if (!hub.quests || hub.quests.length === 0) {
    hub.quests = [...createDailyQuests(), ...createMilestoneQuests()];
    hub.dailyQuestsResetAt = now + DAILY_QUEST_RESET_MS;
  } else if (now >= hub.dailyQuestsResetAt) {
    const milestones = hub.quests.filter((q) => q.scope === 'milestone');
    hub.quests = [
      ...createDailyQuests(),
      ...(milestones.length > 0 ? milestones : createMilestoneQuests()),
    ];
    hub.dailyQuestsResetAt = now + DAILY_QUEST_RESET_MS;
  } else {
    // Top up any newly added daily quests for existing saves
    const existingIds = new Set(hub.quests.map((q) => q.id));
    const missingDaily = createDailyQuests().filter((q) => !existingIds.has(q.id));
    if (missingDaily.length > 0) {
      const dailies = hub.quests.filter((q) => q.scope === 'daily');
      const milestones = hub.quests.filter((q) => q.scope === 'milestone');
      hub.quests = [...dailies, ...missingDaily, ...milestones];
    }
  }

  syncMilestoneQuests(state, now);
  return hub;
}

export function getExchangePreview(
  rates: MarketRates,
  fromRes: ResourceType,
  toRes: ResourceType,
  amount: number,
): number {
  if (fromRes === toRes || amount <= 0 || !Number.isFinite(amount)) return 0;
  const unitValue = (res: ResourceType): number => {
    if (res === 'metal') return 1;
    if (res === 'crystal') return rates.metalToCrystal;
    return rates.metalToDeuterium;
  };
  // 4% galactic broker spread prevents zero-cost arbitrage loops
  return Math.max(0, Math.floor(((amount * unitValue(fromRes)) / unitValue(toRes)) * 0.96));
}

export function exchangeResources(
  state: GameState,
  planetId: string,
  fromRes: ResourceType,
  toRes: ResourceType,
  amount: number,
  now: number,
): { ok: boolean; error?: string; received?: number } {
  const planet = state.planets[planetId];
  if (!planet || planet.ownerId !== state.humanPlayerId) {
    return { ok: false, error: 'Hành tinh không hợp lệ.' };
  }
  if (fromRes === toRes) {
    return { ok: false, error: 'Hãy chọn hai loại tài nguyên khác nhau để quy đổi.' };
  }
  const cleanAmt = Math.floor(amount);
  if (!Number.isFinite(cleanAmt) || cleanAmt < 100) {
    return { ok: false, error: 'Số lượng quy đổi tối thiểu là 100.' };
  }
  if (planet.resources[fromRes] < cleanAmt) {
    return { ok: false, error: 'Không đủ tài nguyên trên hành tinh để quy đổi.' };
  }

  const hub = ensureEconomyHub(state, now);
  const received = getExchangePreview(hub.rates, fromRes, toRes, cleanAmt);
  if (received <= 0) {
    return { ok: false, error: 'Lượng nhận được quá nhỏ.' };
  }

  planet.resources[fromRes] -= cleanAmt;
  planet.resources[toRes] += received;
  incrementQuestProgress(state, 'daily_trade', 1);

  return { ok: true, received };
}

export function buyBlackMarketOffer(
  state: GameState,
  planetId: string,
  offerId: string,
  now: number,
): { ok: boolean; error?: string; itemId?: ShopItemId } {
  const human = state.players[state.humanPlayerId];
  const planet = state.planets[planetId];
  if (!human || !planet || planet.ownerId !== human.id) {
    return { ok: false, error: 'Hành tinh không hợp lệ.' };
  }

  const hub = ensureEconomyHub(state, now);
  const offer = hub.blackMarket.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, error: 'Ưu đãi Chợ Đen không còn tồn tại.' };
  }
  if (offer.purchased >= offer.stock) {
    return { ok: false, error: 'Vật phẩm này đã hết hàng trong đợt hiện tại.' };
  }
  if (!canAfford(planet.resources, offer.cost)) {
    return { ok: false, error: 'Không đủ Kim Loại / Pha Lê / Deuterium để mua.' };
  }

  planet.resources.metal -= offer.cost.metal;
  planet.resources.crystal -= offer.cost.crystal;
  planet.resources.deuterium -= offer.cost.deuterium;
  offer.purchased += 1;

  if (!human.inventory) human.inventory = {};
  human.inventory[offer.itemId] = (human.inventory[offer.itemId] ?? 0) + 1;
  incrementQuestProgress(state, 'daily_trade', 1);

  return { ok: true, itemId: offer.itemId };
}

export function getAuctionBidMetalValue(bidResources: Resources): number {
  const m = Math.max(0, Math.floor(bidResources.metal));
  const c = Math.max(0, Math.floor(bidResources.crystal));
  const d = Math.max(0, Math.floor(bidResources.deuterium));
  return Math.floor(m * 1 + c * 1.5 + d * 3);
}

export function getMinNextAuctionBid(auction: AuctionState): number {
  const step = Math.max(500, Math.floor(auction.currentBid * 0.05));
  return auction.currentBid + step;
}

export function placeAuctionBid(
  state: GameState,
  planetId: string,
  bidResources: Resources,
  now: number,
): { ok: boolean; error?: string; newBid?: number } {
  const human = state.players[state.humanPlayerId];
  const planet = state.planets[planetId];
  if (!human || !planet || planet.ownerId !== human.id) {
    return { ok: false, error: 'Hành tinh không hợp lệ.' };
  }

  const hub = ensureEconomyHub(state, now);
  const auction = hub.auction;
  if (!auction || auction.resolved || now >= auction.endsAt) {
    return { ok: false, error: 'Phiên đấu giá đã kết thúc, hãy chờ phiên mới.' };
  }

  const cleanCost: Resources = {
    metal: Math.max(0, Math.floor(bidResources.metal)),
    crystal: Math.max(0, Math.floor(bidResources.crystal)),
    deuterium: Math.max(0, Math.floor(bidResources.deuterium)),
  };
  const addedValue = getAuctionBidMetalValue(cleanCost);
  if (addedValue <= 0) {
    return { ok: false, error: 'Hãy nhập số tài nguyên muốn đặt giá.' };
  }
  if (!canAfford(planet.resources, cleanCost)) {
    return { ok: false, error: 'Không đủ tài nguyên trên hành tinh để đặt giá.' };
  }

  const minNext = getMinNextAuctionBid(auction);
  const nextTotal = auction.playerContributed + addedValue;
  if (nextTotal < minNext) {
    const neededDelta = minNext - auction.playerContributed;
    return {
      ok: false,
      error: `Giá đặt chưa đủ! Cần thêm ít nhất ${neededDelta.toLocaleString('vi-VN')} điểm tài nguyên (tổng ≥ ${minNext.toLocaleString('vi-VN')}).`,
    };
  }

  planet.resources.metal -= cleanCost.metal;
  planet.resources.crystal -= cleanCost.crystal;
  planet.resources.deuterium -= cleanCost.deuterium;

  auction.playerContributed = nextTotal;
  auction.currentBid = nextTotal;
  auction.highestBidderId = human.id;
  auction.highestBidderName = human.name;

  incrementQuestProgress(state, 'daily_trade', 1);

  return { ok: true, newBid: nextTotal };
}

export function acceptContract(
  state: GameState,
  contractId: string,
  now: number,
): { ok: boolean; error?: string } {
  const hub = ensureEconomyHub(state, now);
  const contract = hub.contracts.find((c) => c.id === contractId);
  if (!contract) {
    return { ok: false, error: 'Không tìm thấy hợp đồng này.' };
  }
  if (contract.status !== 'available') {
    return { ok: false, error: 'Hợp đồng này không ở trạng thái khả dụng.' };
  }
  const activeCount = hub.contracts.filter((c) => c.status === 'accepted').length;
  if (activeCount >= MAX_ACCEPTED_CONTRACTS) {
    return {
      ok: false,
      error: `Chỉ được nhận tối đa ${MAX_ACCEPTED_CONTRACTS} hợp đồng cùng lúc.`,
    };
  }
  contract.status = 'accepted';
  return { ok: true };
}

export function completeDeliverContract(
  state: GameState,
  planetId: string,
  contractId: string,
  now: number,
): { ok: boolean; error?: string } {
  const planet = state.planets[planetId];
  if (!planet || planet.ownerId !== state.humanPlayerId) {
    return { ok: false, error: 'Hành tinh không hợp lệ.' };
  }

  const hub = ensureEconomyHub(state, now);
  const contract = hub.contracts.find((c) => c.id === contractId);
  if (!contract || contract.kind !== 'deliver_resources') {
    return { ok: false, error: 'Hợp đồng giao hàng không hợp lệ.' };
  }
  if (contract.status !== 'accepted' && contract.status !== 'available') {
    return { ok: false, error: 'Hợp đồng này đã hoàn thành hoặc đã nhận thưởng.' };
  }
  if (!contract.requiredResources || !canAfford(planet.resources, contract.requiredResources)) {
    return { ok: false, error: 'Không đủ tài nguyên trên hành tinh để giao hợp đồng.' };
  }

  planet.resources.metal -= contract.requiredResources.metal;
  planet.resources.crystal -= contract.requiredResources.crystal;
  planet.resources.deuterium -= contract.requiredResources.deuterium;
  contract.status = 'completed';

  return { ok: true };
}

export function markContractProgressFromFleet(
  state: GameState,
  kind: 'espionage_target' | 'raid_target',
  targetCoords: Coordinates,
  targetOwnerId?: string,
): boolean {
  const hub = state.economyHub;
  if (!hub) return false;
  let updated = false;
  for (const c of hub.contracts) {
    if (c.status !== 'accepted' || c.kind !== kind) continue;
    const coordsMatch =
      c.targetCoords &&
      c.targetCoords.galaxy === targetCoords.galaxy &&
      c.targetCoords.system === targetCoords.system &&
      c.targetCoords.position === targetCoords.position;
    const ownerMatch = Boolean(targetOwnerId && c.targetBotId === targetOwnerId);
    if (coordsMatch || ownerMatch) {
      c.status = 'completed';
      updated = true;
    }
  }
  return updated;
}

export function claimContractReward(
  state: GameState,
  planetId: string,
  contractId: string,
  now: number,
): { ok: boolean; error?: string; rewardDm?: number; rewardItemId?: ShopItemId } {
  const human = state.players[state.humanPlayerId];
  const planet = state.planets[planetId];
  if (!human || !planet || planet.ownerId !== human.id) {
    return { ok: false, error: 'Hành tinh nhận thưởng không hợp lệ.' };
  }

  const hub = ensureEconomyHub(state, now);
  const contract = hub.contracts.find((c) => c.id === contractId);
  if (!contract) {
    return { ok: false, error: 'Không tìm thấy hợp đồng.' };
  }
  if (contract.status !== 'completed') {
    return { ok: false, error: 'Hợp đồng chưa hoàn thành để nhận thưởng.' };
  }

  const syn = getAllianceSynergies(state, human.id);
  const bonusMult = 1 + syn.allyContractRewardBonus;

  const dmReward = Math.floor(contract.rewardDm * bonusMult);
  const resM = Math.floor(contract.rewardResources.metal * bonusMult);
  const resC = Math.floor(contract.rewardResources.crystal * bonusMult);
  const resD = Math.floor(contract.rewardResources.deuterium * bonusMult);

  human.darkMatter = (human.darkMatter ?? 0) + dmReward;
  planet.resources.metal += resM;
  planet.resources.crystal += resC;
  planet.resources.deuterium += resD;

  if (contract.rewardItemId) {
    if (!human.inventory) human.inventory = {};
    human.inventory[contract.rewardItemId] = (human.inventory[contract.rewardItemId] ?? 0) + 1;
  }

  // Boost relation with issuer bot
  const issuer = state.players[contract.issuerBotId];
  if (issuer) {
    const nextRel = clamp((human.relations[issuer.id] ?? 0) + 10, -100, 100);
    human.relations[issuer.id] = nextRel;
    issuer.relations[human.id] = nextRel;
  }

  contract.status = 'claimed';
  incrementQuestProgress(state, 'daily_contracts', 1);

  return { ok: true, rewardDm: dmReward, rewardItemId: contract.rewardItemId };
}

export function claimQuestReward(
  state: GameState,
  questId: string,
  now: number,
): { ok: boolean; error?: string; rewardDm?: number; rewardItemId?: ShopItemId } {
  const human = state.players[state.humanPlayerId];
  if (!human) return { ok: false, error: 'Không tìm thấy người chơi.' };

  const hub = ensureEconomyHub(state, now);
  const quest = hub.quests.find((q) => q.id === questId);
  if (!quest) {
    return { ok: false, error: 'Không tìm thấy nhiệm vụ.' };
  }
  if (quest.claimed) {
    return { ok: false, error: 'Nhiệm vụ này đã được nhận thưởng.' };
  }
  if (quest.current < quest.target) {
    return { ok: false, error: 'Chưa hoàn thành tiến độ nhiệm vụ.' };
  }

  human.darkMatter = (human.darkMatter ?? 0) + quest.rewardDm;
  if (quest.rewardItemId) {
    if (!human.inventory) human.inventory = {};
    human.inventory[quest.rewardItemId] = (human.inventory[quest.rewardItemId] ?? 0) + 1;
  }
  quest.claimed = true;

  return { ok: true, rewardDm: quest.rewardDm, rewardItemId: quest.rewardItemId };
}

export function tickEconomyHub(
  state: GameState,
  now: number,
  elapsedHours: number,
  rng: () => number = Math.random,
): void {
  const human = state.players[state.humanPlayerId];
  if (!human) return;

  const hub = ensureEconomyHub(state, now, rng);

  // Clean up invalid/at-war trade partners
  if (human.tradePartnerIds && human.tradePartnerIds.length > 0) {
    human.tradePartnerIds = getValidTradePartnerIds(state, human.id);
  }

  if (elapsedHours > 0) {
    const summary = getEmpireEconomySummary(state, now, human.id);

    // 1. Interplanetary Tourism passive generation (Crystal, Deuterium, DM)
    const homePlanet = Object.values(state.planets).find(
      (p) => p.ownerId === human.id && !p.coords.isMoon,
    );
    if (homePlanet) {
      const cap = getStorageCapacity(homePlanet);
      if (homePlanet.resources.crystal < cap.crystal) {
        homePlanet.resources.crystal = Math.min(
          cap.crystal,
          homePlanet.resources.crystal + summary.tourismPerHour.crystal * elapsedHours,
        );
      }
      if (homePlanet.resources.deuterium < cap.deuterium) {
        homePlanet.resources.deuterium = Math.min(
          cap.deuterium,
          homePlanet.resources.deuterium + summary.tourismPerHour.deuterium * elapsedHours,
        );
      }
    }
    if (summary.tourismPerHour.darkMatter > 0) {
      human.darkMatter =
        (human.darkMatter ?? 0) + summary.tourismPerHour.darkMatter * elapsedHours;
    }

    // 2. Peaceful War Heat decay (-4/h when human is not actively launching attack fleets)
    const hasOutgoingAttack = state.fleets.some(
      (f) =>
        f.ownerId === human.id &&
        !f.returning &&
        (f.mission === 'attack' || f.mission === 'acs_attack'),
    );
    if (!hasOutgoingAttack && (human.warHeat ?? 0) > 0) {
      human.warHeat = Math.max(0, (human.warHeat ?? 0) - 4 * elapsedHours);
    }

    // 3. Public Morale smooth adjustment toward targetMorale
    if (human.morale !== undefined) {
      const diff = summary.targetMorale - human.morale;
      const step = diff * Math.min(1, elapsedHours * 0.45);
      human.morale = clamp(human.morale + step, 0, 100);
    }

    // 4. Live Bot Auctioneer competing bids
    const auc = hub.auction;
    if (auc && !auc.resolved && now < auc.endsAt) {
      const basePrice = getItemBaseResourcePrice(auc.itemId, state.settings.ecoSpeed);
      const maxBotWillingness = Math.floor(
        (basePrice.metal + basePrice.crystal * 1.5 + basePrice.deuterium * 3) * 1.1,
      );
      const botBidChance = Math.min(0.28, elapsedHours * 18);
      if (auc.currentBid < maxBotWillingness && rng() < botBidChance) {
        const bots = Object.values(state.players).filter(
          (p) => p.isBot && p.id !== auc.highestBidderId,
        );
        if (bots.length > 0) {
          const bidder = bots[Math.min(bots.length - 1, Math.floor(rng() * bots.length))];
          const increment = Math.max(500, Math.floor(auc.currentBid * (0.06 + rng() * 0.08)));
          auc.currentBid += increment;
          auc.highestBidderId = bidder.id;
          auc.highestBidderName = bidder.name;
        }
      }
    }
  }

  // Resolve auction if timer elapsed
  if (hub.auction && !hub.auction.resolved && now >= hub.auction.endsAt) {
    resolveAuctionIfEnded(state, hub, now, rng);
  }

  syncMilestoneQuests(state, now);
}
