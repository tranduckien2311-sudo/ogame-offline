import { SHIPS } from '../data/coreCatalog';
import {
  BOOSTER_DURATION_MS,
  EXPEDITION_DROP_ITEM_IDS,
  OFFICERS,
  SHOP_ITEMS,
} from '../data/shopCatalog';
import type {
  ActivePlayerBuff,
  BuildingId,
  DefenseId,
  GameState,
  OfficerId,
  Planet,
  Player,
  QueueItem,
  ResearchId,
  ShipId,
  ShopItemId,
} from '../types/game';
import { createMoonForPlanet } from './fleet';
import {
  getRaceOfficerBonus,
  getRaceOfficerSynergyMult,
  hasFullCommandStaff,
  hasFullRaceCouncil,
  hasRaceOfficerSynergy,
  isOfficerActive,
} from './formulas';

export {
  getRaceOfficerBonus,
  getRaceOfficerSynergyMult,
  hasFullCommandStaff,
  hasFullRaceCouncil,
  hasRaceOfficerSynergy,
  isOfficerActive,
};

export const STARTING_DARK_MATTER = 30_000;
export const DAILY_DARK_MATTER_REWARD = 10_000;
export const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const SPEEDUP_REDUCTION_MS = 6 * 60 * 60 * 1000;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function upsertPlayerBuff(
  player: Player,
  itemId: ShopItemId,
  kind: ActivePlayerBuff['kind'],
  value: number,
  durationMs: number,
  now: number,
): number {
  const existing = (player.activeBuffs ?? []).filter((b) => b.expiresAt > now);
  const idx = existing.findIndex((b) => b.kind === kind && b.itemId === itemId);
  let expiresAt = now + durationMs;
  if (idx !== -1) {
    expiresAt = Math.max(now, existing[idx].expiresAt) + durationMs;
    existing[idx] = {
      ...existing[idx],
      value: Math.max(existing[idx].value, value),
      expiresAt,
    };
  } else {
    existing.push({ itemId, kind, value, expiresAt });
  }
  player.activeBuffs = existing;
  return expiresAt;
}

function halveSequentialQueue(queue: QueueItem[], now: number): void {
  if (queue.length === 0) return;
  const first = queue[0];
  const remFirst = Math.max(0, first.endsAt - now);
  first.endsAt = now + Math.floor(remFirst * 0.5);
  let cursor = first.endsAt;
  for (let i = 1; i < queue.length; i++) {
    const dur = Math.max(1000, queue[i].endsAt - queue[i].startedAt);
    const nextDur = Math.max(1000, Math.floor(dur * 0.5));
    queue[i].startedAt = cursor;
    queue[i].endsAt = cursor + nextDur;
    cursor = queue[i].endsAt;
  }
}

export function getPlayerDarkMatter(player: Player | undefined): number {
  return Math.max(0, Math.floor(player?.darkMatter ?? 0));
}

function getTargetPlayer(state: GameState, playerId?: string): Player | undefined {
  return state.players[playerId ?? state.humanPlayerId];
}

function completeFinishedBuildingQueueItems(planet: Planet, now: number): void {
  while (planet.buildingQueue.length > 0 && planet.buildingQueue[0].endsAt <= now) {
    const done = planet.buildingQueue.shift()!;
    if (done.itemType === 'building') {
      const bId = done.targetId as BuildingId;
      planet.buildings[bId] = done.targetLevel ?? (planet.buildings[bId] ?? 0) + 1;
    } else if (done.itemType === 'lifeformBuilding' && planet.lifeform) {
      planet.lifeform.buildings[done.targetId] =
        done.targetLevel ?? (planet.lifeform.buildings[done.targetId] ?? 0) + 1;
    }
  }
}

function completeFinishedShipyardQueueItems(planet: Planet, now: number): void {
  while (planet.shipyardQueue.length > 0 && planet.shipyardQueue[0].endsAt <= now) {
    const done = planet.shipyardQueue.shift()!;
    const count = done.count ?? 1;
    if (done.itemType === 'ship') {
      const sId = done.targetId as ShipId;
      planet.ships[sId] = (planet.ships[sId] ?? 0) + count;
    } else if (done.itemType === 'defense') {
      const dId = done.targetId as DefenseId;
      planet.defenses[dId] = (planet.defenses[dId] ?? 0) + count;
    }
  }
}

export function hireOfficer(
  state: GameState,
  officerId: OfficerId,
  days: 7 | 30,
  now: number,
  playerId?: string,
): { ok: boolean; error?: string; expiresAt?: number } {
  const player = getTargetPlayer(state, playerId);
  if (!player) {
    return { ok: false, error: 'Không tìm thấy người chơi.' };
  }

  const def = OFFICERS[officerId];
  if (!def) {
    return { ok: false, error: 'Sĩ quan không hợp lệ.' };
  }

  if (days !== 7 && days !== 30) {
    return { ok: false, error: 'Thời hạn thuê chỉ hỗ trợ 7 ngày hoặc 30 ngày.' };
  }

  const cost = days === 7 ? def.cost7d : def.cost30d;
  const currentDm = getPlayerDarkMatter(player);
  if (currentDm < cost) {
    return {
      ok: false,
      error: `Không đủ Vật Chất Tối (cần ${cost.toLocaleString('vi-VN')} VCT).`,
    };
  }

  player.darkMatter = currentDm - cost;
  if (!player.officers) {
    player.officers = {};
  }

  const baseStart = Math.max(now, player.officers[officerId] ?? 0);
  const expiresAt = baseStart + days * 24 * 60 * 60 * 1000;
  player.officers[officerId] = expiresAt;

  return { ok: true, expiresAt };
}

export function buyShopItem(
  state: GameState,
  itemId: ShopItemId,
  qty = 1,
  playerId?: string,
): { ok: boolean; error?: string; newCount?: number } {
  const player = getTargetPlayer(state, playerId);
  if (!player) {
    return { ok: false, error: 'Không tìm thấy người chơi.' };
  }

  const def = SHOP_ITEMS[itemId];
  if (!def) {
    return { ok: false, error: 'Vật phẩm không hợp lệ.' };
  }

  const count = Math.floor(qty);
  if (!Number.isFinite(count) || count < 1) {
    return { ok: false, error: 'Số lượng mua phải lớn hơn 0.' };
  }

  const totalCost = def.costDm * count;
  const currentDm = getPlayerDarkMatter(player);
  if (currentDm < totalCost) {
    return {
      ok: false,
      error: `Không đủ Vật Chất Tối (cần ${totalCost.toLocaleString('vi-VN')} VCT).`,
    };
  }

  player.darkMatter = currentDm - totalCost;
  if (!player.inventory) {
    player.inventory = {};
  }
  const newCount = (player.inventory[itemId] ?? 0) + count;
  player.inventory[itemId] = newCount;

  return { ok: true, newCount };
}

export function activateShopItem(
  state: GameState,
  planetId: string,
  itemId: ShopItemId,
  now: number,
  playerId?: string,
  rng: () => number = Math.random,
): { ok: boolean; error?: string; message?: string; createdMoonId?: string } {
  const player = getTargetPlayer(state, playerId);
  const planet = state.planets[planetId];
  if (!player || !planet || planet.ownerId !== player.id) {
    return { ok: false, error: 'Không tìm thấy hành tinh hợp lệ.' };
  }

  const def = SHOP_ITEMS[itemId];
  if (!def) {
    return { ok: false, error: 'Vật phẩm không hợp lệ.' };
  }

  const owned = player.inventory?.[itemId] ?? 0;
  if (owned < 1) {
    return { ok: false, error: `Bạn không có ${def.nameVi} trong túi đồ.` };
  }

  let message = `Đã kích hoạt ${def.nameVi}!`;
  let createdMoonId: string | undefined;

  if (
    itemId === 'booster_metal_30' ||
    itemId === 'booster_crystal_30' ||
    itemId === 'booster_deut_30' ||
    itemId === 'booster_energy_30'
  ) {
    const stat = def.boosterStat!;
    const bonus = def.boosterBonus ?? 0.3;
    const duration = def.boosterDurationMs ?? BOOSTER_DURATION_MS;

    const existing = (planet.activeBoosters ?? []).filter((b) => b.expiresAt > now);
    const sameIdx = existing.findIndex((b) => b.stat === stat);
    if (sameIdx !== -1) {
      existing[sameIdx] = {
        ...existing[sameIdx],
        itemId,
        bonus: Math.max(existing[sameIdx].bonus, bonus),
        expiresAt: Math.max(now, existing[sameIdx].expiresAt) + duration,
      };
    } else {
      existing.push({
        itemId,
        stat,
        bonus,
        expiresAt: now + duration,
      });
    }
    planet.activeBoosters = existing;
    message = `Đã kích hoạt ${def.nameVi} trên ${planet.name} (7 ngày)!`;
  } else if (itemId === 'kraken_gold') {
    if (planet.buildingQueue.length === 0) {
      return { ok: false, error: 'Không có công trình nào đang xây dựng trên hành tinh này.' };
    }
    const active = planet.buildingQueue[0];
    const remaining = Math.max(0, active.endsAt - now);
    const applied = Math.min(remaining, SPEEDUP_REDUCTION_MS);
    active.endsAt = Math.max(now, active.endsAt - applied);
    for (let i = 1; i < planet.buildingQueue.length; i++) {
      planet.buildingQueue[i].startedAt = Math.max(now, planet.buildingQueue[i].startedAt - applied);
      planet.buildingQueue[i].endsAt = Math.max(now, planet.buildingQueue[i].endsAt - applied);
    }
    completeFinishedBuildingQueueItems(planet, now);
    message = `KRAKEN Vàng đã rút ngắn 6 giờ xây dựng trên ${planet.name}!`;
  } else if (itemId === 'detroid_gold') {
    if (planet.shipyardQueue.length === 0) {
      return { ok: false, error: 'Không có đơn hàng Xưởng tàu nào đang chạy trên hành tinh này.' };
    }
    const active = planet.shipyardQueue[0];
    const remaining = Math.max(0, active.endsAt - now);
    const applied = Math.min(remaining, SPEEDUP_REDUCTION_MS);
    active.endsAt = Math.max(now, active.endsAt - applied);
    for (let i = 1; i < planet.shipyardQueue.length; i++) {
      planet.shipyardQueue[i].startedAt = Math.max(now, planet.shipyardQueue[i].startedAt - applied);
      planet.shipyardQueue[i].endsAt = Math.max(now, planet.shipyardQueue[i].endsAt - applied);
    }
    completeFinishedShipyardQueueItems(planet, now);
    message = `DETROID Vàng đã rút ngắn 6 giờ Xưởng tàu trên ${planet.name}!`;
  } else if (itemId === 'newtron_gold') {
    if (!player.researchQueue) {
      return { ok: false, error: 'Hiện không có công nghệ nào đang được nghiên cứu.' };
    }
    player.researchQueue.endsAt = Math.max(now, player.researchQueue.endsAt - SPEEDUP_REDUCTION_MS);
    if (player.researchQueue.endsAt <= now) {
      const rId = player.researchQueue.targetId as ResearchId;
      player.research[rId] = player.researchQueue.targetLevel ?? (player.research[rId] ?? 0) + 1;
      player.researchQueue = null;
    }
    message = 'NEWTRON Vàng đã rút ngắn 6 giờ nghiên cứu công nghệ!';
  } else if (itemId === 'planet_fields_15') {
    planet.bonusFields = (planet.bonusFields ?? 0) + 15;
    message = `Đã mở rộng thêm +15 ô đất cho ${planet.name}!`;
  } else if (itemId === 'moons_item') {
    if (planet.coords.isMoon) {
      return { ok: false, error: 'Không thể sử dụng M.O.O.N.S. trên Mặt Trăng.' };
    }
    if (planet.hasMoon) {
      return { ok: false, error: 'Hành tinh này đã sở hữu Mặt Trăng.' };
    }
    const moonRes = createMoonForPlanet(state, planetId, 8650);
    if (!moonRes.ok || !moonRes.moon) {
      return { ok: false, error: moonRes.error ?? 'Không thể tạo Mặt Trăng.' };
    }
    createdMoonId = moonRes.moon.id;
    message = `M.O.O.N.S. thành công! Đã tạo ${moonRes.moon.name} quay quanh ${planet.name}!`;
  } else if (itemId === 'fleet_slot_plus_2') {
    upsertPlayerBuff(player, itemId, 'fleet_slots', 2, SEVEN_DAYS_MS, now);
    message = 'Đã kích hoạt +2 ô điều khiển hạm đội trong 7 ngày!';
  } else if (itemId === 'expedition_slot_plus_1') {
    upsertPlayerBuff(player, itemId, 'expedition_slots', 1, SEVEN_DAYS_MS, now);
    message = 'Đã kích hoạt +1 ô thám hiểm đồng thời trong 7 ngày!';
  } else if (itemId === 'safe_expedition_beacon') {
    player.safeExpeditionCharges = (player.safeExpeditionCharges ?? 0) + 3;
    message = `Đã nạp +3 lượt Bảo Hiểm Thám Hiểm (hiện có ${player.safeExpeditionCharges} lượt: 0% rủi ro & +40% rơi vật phẩm)!`;
  } else if (itemId === 'emergency_shield_capacitor') {
    planet.emergencyShieldUntil = Math.max(now, planet.emergencyShieldUntil ?? 0) + TWO_HOURS_MS;
    message = `Tụ Điện Khiên Khẩn Cấp kích hoạt trên ${planet.name}: +40% Giáp & Khiên phòng thủ trong 2 giờ!`;
  } else if (itemId === 'hyperdrive_overcharger') {
    upsertPlayerBuff(player, itemId, 'hyperdrive', 0.3, THREE_HOURS_MS, now);
    message = 'Bộ Quá Tải Siêu Động Cơ kích hoạt: -30% thời gian bay & nhiên liệu trong 3 giờ!';
  } else if (itemId === 'truce_jammer') {
    planet.truceUntil = Math.max(now, planet.truceUntil ?? 0) + SIX_HOURS_MS;
    message = `Máy Gây Nhiễu Đình Chiến bật trên ${planet.name}: các đế chế AI sẽ bỏ qua hành tinh này trong 6 giờ!`;
  } else if (itemId === 'nanite_repair_kit') {
    const hasBuilding = planet.buildingQueue.length > 0;
    const hasShipyard = planet.shipyardQueue.length > 0;
    const hasResearch = Boolean(player.researchQueue);
    if (!hasBuilding && !hasShipyard && !hasResearch) {
      return {
        ok: false,
        error: 'Không có hàng chờ Xây dựng, Xưởng tàu hoặc Nghiên cứu nào đang chạy để tăng tốc.',
      };
    }
    if (hasBuilding) {
      halveSequentialQueue(planet.buildingQueue, now);
      completeFinishedBuildingQueueItems(planet, now);
    }
    if (hasShipyard) {
      halveSequentialQueue(planet.shipyardQueue, now);
      completeFinishedShipyardQueueItems(planet, now);
    }
    if (player.researchQueue) {
      const rem = Math.max(0, player.researchQueue.endsAt - now);
      player.researchQueue.endsAt = now + Math.floor(rem * 0.5);
      if (player.researchQueue.endsAt <= now) {
        const rId = player.researchQueue.targetId as ResearchId;
        player.research[rId] =
          player.researchQueue.targetLevel ?? (player.research[rId] ?? 0) + 1;
        player.researchQueue = null;
      }
    }
    message = `Bộ Sửa Chữa Nanite đã cắt giảm 50% thời gian còn lại của toàn bộ hàng chờ trên ${planet.name}!`;
  } else if (itemId === 'ancient_artifact_core') {
    if (planet.lifeform?.activeSkill) {
      planet.lifeform.activeSkill.cooldownUntil = now;
    }
    player.darkMatter = getPlayerDarkMatter(player) + 5_000;
    message = `Lõi Cổ Vật Thiên Hà: đã hồi ngay Tuyệt Chiêu Chủng Tộc trên ${planet.name} và tặng +5.000 VCT!`;
  } else if (itemId === 'lost_fleet_blueprint') {
    const squads: Array<{ shipId: ShipId; count: number }> = [
      { shipId: 'cruiser', count: 4 },
      { shipId: 'heavyFighter', count: 8 },
      { shipId: 'pathfinder', count: 4 },
      { shipId: 'smallCargo', count: 14 },
    ];
    const picked = squads[Math.min(squads.length - 1, Math.floor(rng() * squads.length))];
    planet.ships[picked.shipId] = (planet.ships[picked.shipId] ?? 0) + picked.count;
    message = `Bản Thiết Kế Hạm Đội Thất Lạc: +${picked.count} ${SHIPS[picked.shipId].nameVi} đã cập cảng ${planet.name}!`;
  } else if (itemId === 'lifeform_growth_serum') {
    upsertPlayerBuff(player, itemId, 'lifeform_growth', 0.5, TWENTY_FOUR_HOURS_MS, now);
    message = 'Huyết Thanh Tăng Trưởng Chủng Tộc: +50% tốc độ dân số & lương thực Chủng tộc trong 24 giờ!';
  } else if (itemId === 'debris_magnet') {
    const m = Math.floor(planet.debris.metal);
    const c = Math.floor(planet.debris.crystal);
    if (m + c <= 0) {
      return { ok: false, error: 'Hiện không có bãi mảnh vỡ nào trên quỹ đạo hành tinh này.' };
    }
    planet.resources.metal += m;
    planet.resources.crystal += c;
    planet.debris.metal = 0;
    planet.debris.crystal = 0;
    message = `Nam Châm Mảnh Vỡ đã thu hồi +${m.toLocaleString('vi-VN')} KL & +${c.toLocaleString('vi-VN')} PL về ${planet.name}!`;
  } else if (itemId === 'supply_crate') {
    const pool = EXPEDITION_DROP_ITEM_IDS.filter((id) => id !== 'supply_crate');
    const itemCount = rng() < 0.45 ? 2 : 1;
    const grantedItems: ShopItemId[] = [];
    if (!player.inventory) player.inventory = {};
    for (let i = 0; i < itemCount; i++) {
      const picked = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
      player.inventory[picked] = (player.inventory[picked] ?? 0) + 1;
      grantedItems.push(picked);
    }
    const mult = Math.max(1, Math.min(4, Math.floor(state.settings.ecoSpeed / 2)));
    const grantM = 15_000 * mult;
    const grantC = 10_000 * mult;
    const grantD = 5_000 * mult;
    const grantDm = 2_500 + Math.floor(rng() * 2_501);
    planet.resources.metal += grantM;
    planet.resources.crystal += grantC;
    planet.resources.deuterium += grantD;
    player.darkMatter = getPlayerDarkMatter(player) + grantDm;
    const itemNames = grantedItems.map((id) => SHOP_ITEMS[id].nameVi).join(', ');
    message = `Mở Hòm Tiếp Tế: nhận ${itemNames}, +${grantM.toLocaleString('vi-VN')} KL / +${grantC.toLocaleString('vi-VN')} PL / +${grantD.toLocaleString('vi-VN')} Deut và +${grantDm.toLocaleString('vi-VN')} VCT!`;
  } else if (itemId === 'galactic_festival_pass') {
    const prevMorale = player.morale ?? 70;
    const prevHeat = player.warHeat ?? 0;
    player.morale = Math.min(100, prevMorale + 25);
    player.warHeat = Math.max(0, prevHeat - 20);
    message = `Đại Lễ Hội Thiên Hà thành công! Lòng Dân: ${Math.round(prevMorale)} → ${Math.round(player.morale)} (+25), Hiếu Chiến: ${Math.round(prevHeat)} → ${Math.round(player.warHeat)} (-20)!`;
  }

  // Consume 1 item from inventory
  const nextQty = owned - 1;
  if (!player.inventory) player.inventory = {};
  if (nextQty <= 0) {
    delete player.inventory[itemId];
  } else {
    player.inventory[itemId] = nextQty;
  }

  return { ok: true, message, createdMoonId };
}

export function claimDailyDarkMatter(
  state: GameState,
  now: number,
  playerId?: string,
): { ok: boolean; error?: string; amount?: number; balance?: number; nextClaimAt?: number } {
  const player = getTargetPlayer(state, playerId);
  if (!player) {
    return { ok: false, error: 'Không tìm thấy người chơi.' };
  }

  const last = player.lastDailyClaimAt ?? 0;
  if (last > 0 && now - last < DAILY_COOLDOWN_MS) {
    const nextClaimAt = last + DAILY_COOLDOWN_MS;
    const remHours = Math.ceil((nextClaimAt - now) / 3_600_000);
    return {
      ok: false,
      error: `Bạn đã nhận quà Vật Chất Tối hôm nay. Quay lại sau khoảng ${remHours} giờ.`,
      nextClaimAt,
    };
  }

  player.darkMatter = getPlayerDarkMatter(player) + DAILY_DARK_MATTER_REWARD;
  player.lastDailyClaimAt = now;

  return {
    ok: true,
    amount: DAILY_DARK_MATTER_REWARD,
    balance: player.darkMatter,
    nextClaimAt: now + DAILY_COOLDOWN_MS,
  };
}

export function grantSandboxDarkMatter(
  state: GameState,
  amount = 50_000,
  playerId?: string,
): { ok: boolean; error?: string; amount?: number; balance?: number } {
  const player = getTargetPlayer(state, playerId);
  if (!player) {
    return { ok: false, error: 'Không tìm thấy người chơi.' };
  }

  const safeAmount = Math.floor(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    return { ok: false, error: 'Số lượng Vật Chất Tối phải lớn hơn 0.' };
  }

  player.darkMatter = getPlayerDarkMatter(player) + safeAmount;
  return { ok: true, amount: safeAmount, balance: player.darkMatter };
}
