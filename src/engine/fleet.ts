import { CHARACTER_CLASSES, DEFENSES, SHIPS } from '../data/coreCatalog';
import { EXPEDITION_DROP_ITEM_IDS, SHOP_ITEMS } from '../data/shopCatalog';
import type {
  CombatSideInput,
  CombatUnitId,
  Coordinates,
  DefenseId,
  DefenseMap,
  FleetMission,
  FleetMissionType,
  GameMessage,
  GameState,
  Planet,
  Player,
  Resources,
  ShipId,
  ShipMap,
  TechLevels,
  UnitMap,
} from '../types/game';
import { simulateCombat } from './combat';
import {
  getActivePlayerBuffValue,
  getEffectiveFuelFactor,
  getFleetCargoCapacity,
  getFleetDistance,
  getFleetDurationMs,
  getFleetFuelCost,
  getRaceOfficerBonus,
  isOfficerActive,
  isRaceSkillActiveOnPlanet,
} from './formulas';
import { getLifeformBonuses } from './lifeforms';
import {
  adjustMorale,
  getAllianceSynergies,
  incrementQuestProgress,
  markContractProgressFromFleet,
  recordWarHeat,
} from './economyHub';

export const PHALANX_SCAN_COST_DEUT = 5_000;
export const JUMP_GATE_COOLDOWN_MS = 15 * 60 * 1000;

const NON_MOVABLE_SHIPS: ReadonlySet<ShipId> = new Set<ShipId>([
  'solarSatellite',
  'crawler',
  'seismicDriller',
]);
const MISSILE_DEFENSES: ReadonlySet<DefenseId> = new Set<DefenseId>([
  'antiBallisticMissile',
  'interplanetaryMissile',
]);

let idCounter = 0;

function nextId(prefix: string, now: number): string {
  idCounter += 1;
  return `${prefix}_${now}_${idCounter}`;
}

function coordsEqual(a: Coordinates, b: Coordinates): boolean {
  return (
    a.galaxy === b.galaxy &&
    a.system === b.system &&
    a.position === b.position &&
    Boolean(a.isMoon) === Boolean(b.isMoon)
  );
}

function formatCoords(coords: Coordinates): string {
  return `[${coords.galaxy}:${coords.system}:${coords.position}]${coords.isMoon ? ' (Mặt trăng)' : ''}`;
}

function findPlanetByCoords(state: GameState, coords: Coordinates): Planet | undefined {
  for (const planet of Object.values(state.planets)) {
    if (coordsEqual(planet.coords, coords)) {
      return planet;
    }
  }
  return undefined;
}

function countPlayerPlanets(state: GameState, playerId: string): number {
  let count = 0;
  for (const planet of Object.values(state.planets)) {
    if (planet.ownerId === playerId && !planet.coords.isMoon) {
      count += 1;
    }
  }
  return count;
}

export function getMaxFleetSlots(player: Player, now: number = Date.now()): number {
  const computerTech = player.research.computerTech ?? 0;
  const generalBonus = player.characterClass === 'general' ? 2 : 0;
  const admiralBonus = isOfficerActive(player, 'admiral', now) ? 2 : 0;
  const buffBonus = Math.floor(getActivePlayerBuffValue(player, 'fleet_slots', now));
  return 1 + computerTech + generalBonus + admiralBonus + buffBonus;
}

export function createMoonForPlanet(
  state: GameState,
  planetId: string,
  diameter?: number,
): { ok: boolean; error?: string; moon?: Planet } {
  const parent = state.planets[planetId];
  if (!parent) {
    return { ok: false, error: 'Không tìm thấy hành tinh gốc để tạo Mặt Trăng.' };
  }
  if (parent.coords.isMoon) {
    return { ok: false, error: 'Không thể tạo Mặt Trăng cho một Mặt Trăng khác.' };
  }
  const existingMoon = Object.values(state.planets).find(
    (p) =>
      p.coords.isMoon &&
      (p.parentPlanetId === parent.id ||
        (p.coords.galaxy === parent.coords.galaxy &&
          p.coords.system === parent.coords.system &&
          p.coords.position === parent.coords.position)),
  );
  if (parent.hasMoon || existingMoon) {
    parent.hasMoon = true;
    return { ok: false, error: 'Hành tinh này đã có Mặt Trăng.', moon: existingMoon };
  }

  const moonId = `moon_${parent.id}`;
  const moonName = `Mặt Trăng ${parent.name}`.slice(0, 24);
  const safeDiameter = Math.max(3000, Math.min(9500, Math.floor(diameter ?? 8366)));
  const tempOffset = Math.floor((safeDiameter - 3000) / 500);

  const moon: Planet = {
    id: moonId,
    ownerId: parent.ownerId,
    name: moonName,
    coords: {
      galaxy: parent.coords.galaxy,
      system: parent.coords.system,
      position: parent.coords.position,
      isMoon: true,
    },
    parentPlanetId: parent.id,
    fieldsMax: 1,
    tempMin: parent.tempMin - 15 - tempOffset,
    tempMax: parent.tempMax - 15 - tempOffset,
    resources: { metal: 0, crystal: 0, deuterium: 0 },
    energyProduced: 0,
    energyUsed: 0,
    buildings: {},
    ships: {},
    defenses: {},
    buildingQueue: [],
    shipyardQueue: [],
    debris: { metal: 0, crystal: 0 },
    hasMoon: false,
    lastUpdated: parent.lastUpdated || Date.now(),
  };

  parent.hasMoon = true;
  state.planets[moon.id] = moon;
  return { ok: true, moon };
}

export function getPhalanxRange(
  phalanxLevel: number,
  player?: Player,
  now: number = Date.now(),
  parentPlanet?: Planet,
): number {
  if (phalanxLevel <= 0) return 0;
  const baseRange = Math.max(0, phalanxLevel * phalanxLevel - 1);
  const oracleBonus = Math.round(getRaceOfficerBonus(player, parentPlanet, 'kaeleshOracle', 2, now));
  return baseRange + oracleBonus;
}

export function scanPhalanx(
  state: GameState,
  moonPlanetId: string,
  targetCoords: Coordinates,
  now: number = Date.now(),
): { ok: boolean; error?: string; range?: number; fleets?: FleetMission[] } {
  const moon = state.planets[moonPlanetId];
  if (!moon || !moon.coords.isMoon) {
    return { ok: false, error: 'Chỉ Mặt Trăng mới có thể thực hiện quét Cảm Biến Phalanx.' };
  }

  const level = moon.buildings.sensorPhalanx ?? 0;
  if (level < 1) {
    return { ok: false, error: 'Cần xây Trạm Cảm Biến Phalanx Lv.1 trở lên trên Mặt Trăng.' };
  }

  if (targetCoords.isMoon) {
    return { ok: false, error: 'Cảm Biến Phalanx không thể quét Mặt Trăng — chỉ quét hành tinh.' };
  }

  if (targetCoords.galaxy !== moon.coords.galaxy) {
    return { ok: false, error: 'Cảm Biến Phalanx chỉ quét được các hành tinh trong cùng thiên hà.' };
  }

  const owner = state.players[moon.ownerId];
  const parentPlanet = moon.parentPlanetId ? state.planets[moon.parentPlanetId] : undefined;
  const range = getPhalanxRange(level, owner, now, parentPlanet);
  const sysDiff = Math.abs(targetCoords.system - moon.coords.system);
  if (sysDiff > range) {
    return {
      ok: false,
      error: `Mục tiêu ngoài tầm quét Phalanx Lv.${level} (tối đa ±${range} hệ sao).`,
    };
  }

  if (moon.resources.deuterium < PHALANX_SCAN_COST_DEUT) {
    return {
      ok: false,
      error: `Cần ${PHALANX_SCAN_COST_DEUT.toLocaleString('vi-VN')} Deuterium trên Mặt Trăng để quét Phalanx.`,
    };
  }

  moon.resources.deuterium -= PHALANX_SCAN_COST_DEUT;

  const matchesTargetPlanet = (c: Coordinates) =>
    c.galaxy === targetCoords.galaxy &&
    c.system === targetCoords.system &&
    c.position === targetCoords.position &&
    !c.isMoon;

  const detected = state.fleets
    .filter((f) => matchesTargetPlanet(f.targetCoords) || matchesTargetPlanet(f.originCoords))
    .sort((a, b) => getNextEventTime(a) - getNextEventTime(b));

  return { ok: true, range, fleets: detected };
}

export function useJumpGate(
  state: GameState,
  fromMoonId: string,
  toMoonId: string,
  ships: ShipMap,
  now: number,
): { ok: boolean; error?: string; cooldownEndsAt?: number; transferredCount?: number } {
  const fromMoon = state.planets[fromMoonId];
  const toMoon = state.planets[toMoonId];

  if (!fromMoon || !toMoon) {
    return { ok: false, error: 'Không tìm thấy Mặt Trăng nguồn hoặc đích.' };
  }
  if (fromMoon.id === toMoon.id) {
    return { ok: false, error: 'Mặt Trăng đích phải khác Mặt Trăng hiện tại.' };
  }
  if (!fromMoon.coords.isMoon || !toMoon.coords.isMoon) {
    return { ok: false, error: 'Cổng Nhảy Không Gian chỉ hoạt động giữa hai Mặt Trăng.' };
  }
  if (fromMoon.ownerId !== toMoon.ownerId) {
    return { ok: false, error: 'Chỉ có thể dịch chuyển giữa các Mặt Trăng thuộc sở hữu của bạn.' };
  }
  if ((fromMoon.buildings.jumpGate ?? 0) < 1 || (toMoon.buildings.jumpGate ?? 0) < 1) {
    return { ok: false, error: 'Cả hai Mặt Trăng phải có Cổng Nhảy Không Gian Lv.1 trở lên.' };
  }

  if ((fromMoon.jumpGateReadyAt ?? 0) > now) {
    const remMin = Math.ceil(((fromMoon.jumpGateReadyAt ?? 0) - now) / 60_000);
    return { ok: false, error: `Cổng Nhảy nguồn đang hồi năng lượng (còn ~${remMin} phút).` };
  }
  if ((toMoon.jumpGateReadyAt ?? 0) > now) {
    const remMin = Math.ceil(((toMoon.jumpGateReadyAt ?? 0) - now) / 60_000);
    return { ok: false, error: `Cổng Nhảy đích đang hồi năng lượng (còn ~${remMin} phút).` };
  }

  const cleanShips: ShipMap = {};
  let totalCount = 0;
  for (const [id, raw] of Object.entries(ships) as [ShipId, number | undefined][]) {
    const qty = Math.floor(raw ?? 0);
    if (qty <= 0) continue;
    if (NON_MOVABLE_SHIPS.has(id)) {
      return { ok: false, error: `${SHIPS[id].nameVi} không thể đi qua Cổng Nhảy Không Gian.` };
    }
    const available = fromMoon.ships[id] ?? 0;
    if (available < qty) {
      return { ok: false, error: `Không đủ ${SHIPS[id].nameVi} trên Mặt Trăng nguồn.` };
    }
    cleanShips[id] = qty;
    totalCount += qty;
  }

  if (totalCount <= 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một tàu để dịch chuyển.' };
  }

  // Instant transfer with 0 fuel cost
  for (const [id, qty] of Object.entries(cleanShips) as [ShipId, number | undefined][]) {
    if (!qty) continue;
    const rem = (fromMoon.ships[id] ?? 0) - qty;
    if (rem <= 0) {
      delete fromMoon.ships[id];
    } else {
      fromMoon.ships[id] = rem;
    }
    toMoon.ships[id] = (toMoon.ships[id] ?? 0) + qty;
  }

  const cooldownEndsAt = now + JUMP_GATE_COOLDOWN_MS;
  fromMoon.jumpGateReadyAt = cooldownEndsAt;
  toMoon.jumpGateReadyAt = cooldownEndsAt;

  return { ok: true, cooldownEndsAt, transferredCount: totalCount };
}

export function getMaxExpeditionSlots(player: Player, now: number = Date.now()): number {
  const astro = player.research.astrophysics ?? 0;
  const buffBonus = Math.floor(getActivePlayerBuffValue(player, 'expedition_slots', now));
  if (astro < 1) return buffBonus;
  const discovererBonus = player.characterClass === 'discoverer' ? 1 : 0;
  return Math.floor(Math.sqrt(astro)) + discovererBonus + buffBonus;
}

function getMaxColonies(player: Player): number {
  const astro = player.research.astrophysics ?? 0;
  return 1 + Math.floor((astro + 1) / 2);
}

function getCombatTech(player: Player | undefined): TechLevels {
  return {
    weapons: player?.research.weaponsTech ?? 0,
    shielding: player?.research.shieldingTech ?? 0,
    armour: player?.research.armourTech ?? 0,
  };
}

function sumShips(ships: ShipMap): number {
  let total = 0;
  for (const count of Object.values(ships)) {
    if (count && count > 0) total += count;
  }
  return total;
}

function addShips(target: ShipMap, delta: ShipMap): void {
  for (const [id, count] of Object.entries(delta) as [ShipId, number | undefined][]) {
    if (!count || count <= 0) continue;
    target[id] = (target[id] ?? 0) + count;
  }
}

function addResources(target: Resources, delta: Resources): void {
  target.metal += Math.max(0, Math.floor(delta.metal));
  target.crystal += Math.max(0, Math.floor(delta.crystal));
  target.deuterium += Math.max(0, Math.floor(delta.deuterium));
}

function totalResources(res: Resources): number {
  return Math.max(0, res.metal) + Math.max(0, res.crystal) + Math.max(0, res.deuterium);
}

function createMessage(
  state: GameState,
  newMessages: GameMessage[],
  msg: Omit<GameMessage, 'id' | 'read'>,
): GameMessage {
  const full: GameMessage = {
    ...msg,
    id: nextId('msg', msg.timestamp),
    read: false,
  };
  state.messages.push(full);
  newMessages.push(full);
  return full;
}

function extractShipsFromUnitMap(units: UnitMap): ShipMap {
  const ships: ShipMap = {};
  for (const [id, count] of Object.entries(units) as [CombatUnitId, number | undefined][]) {
    if (!count || count <= 0) continue;
    if (id in SHIPS) {
      ships[id as ShipId] = count;
    }
  }
  return ships;
}

function extractDefensesFromUnitMap(units: UnitMap): DefenseMap {
  const defenses: DefenseMap = {};
  for (const [id, count] of Object.entries(units) as [CombatUnitId, number | undefined][]) {
    if (!count || count <= 0) continue;
    if (id in DEFENSES) {
      defenses[id as DefenseId] = count;
    }
  }
  return defenses;
}

function distributeShipSurvivors(
  initialGroups: ShipMap[],
  totalRemaining: ShipMap,
): ShipMap[] {
  const results: ShipMap[] = initialGroups.map(() => ({}));

  for (const [shipId, survivedTotal] of Object.entries(totalRemaining) as [
    ShipId,
    number | undefined,
  ][]) {
    if (!survivedTotal || survivedTotal <= 0) continue;

    let initialSum = 0;
    for (const grp of initialGroups) {
      initialSum += grp[shipId] ?? 0;
    }
    if (initialSum <= 0) continue;

    let assigned = 0;
    const shares = initialGroups.map((grp, idx) => {
      const init = grp[shipId] ?? 0;
      const exact = (init / initialSum) * survivedTotal;
      const base = Math.min(init, Math.floor(exact));
      assigned += base;
      return { idx, init, base, frac: exact - base };
    });

    shares.sort((a, b) => b.frac - a.frac);
    let remainder = survivedTotal - assigned;
    for (const s of shares) {
      if (remainder <= 0) break;
      if (s.base < s.init) {
        s.base += 1;
        remainder -= 1;
      }
    }

    for (const s of shares) {
      if (s.base > 0) {
        results[s.idx][shipId] = s.base;
      }
    }
  }

  return results;
}

function getNextEventTime(fleet: FleetMission): number {
  if (fleet.returning) {
    return fleet.returnsAt ?? fleet.arrivesAt;
  }
  if (
    (fleet.mission === 'acs_defend' || fleet.mission === 'expedition') &&
    fleet.holdUntil !== undefined
  ) {
    return Math.max(fleet.arrivesAt, fleet.holdUntil);
  }
  return fleet.arrivesAt;
}

function sendReturning(fleet: FleetMission, departureTime: number, returnDurationMs?: number): void {
  const baseDuration = Math.max(1000, fleet.arrivesAt - fleet.departedAt);
  const duration = Math.max(1000, Math.round(returnDurationMs ?? baseDuration));
  fleet.returning = true;
  fleet.returnsAt = departureTime + duration;
}

function removeFleet(state: GameState, fleetId: string): void {
  const idx = state.fleets.findIndex((f) => f.id === fleetId);
  if (idx !== -1) {
    state.fleets.splice(idx, 1);
  }
}

export function dispatchFleet(
  state: GameState,
  params: {
    ownerId: string;
    originPlanetId: string;
    targetCoords: Coordinates;
    mission: FleetMissionType;
    ships: ShipMap;
    cargo?: Resources;
    speedPercent?: number;
    now: number;
  },
): { ok: boolean; error?: string; fleet?: FleetMission } {
  const owner = state.players[params.ownerId];
  if (!owner) {
    return { ok: false, error: 'Không tìm thấy người chơi.' };
  }

  const originPlanet = state.planets[params.originPlanetId];
  if (!originPlanet || originPlanet.ownerId !== params.ownerId) {
    return { ok: false, error: 'Hành tinh xuất phát không hợp lệ.' };
  }

  // Validate fleet slot limits
  const activeFleets = state.fleets.filter((f) => f.ownerId === params.ownerId);
  const maxSlots = getMaxFleetSlots(owner, params.now);
  if (activeFleets.length >= maxSlots) {
    return { ok: false, error: `Đã đạt giới hạn ${maxSlots} hạm đội đang hoạt động.` };
  }

  // Validate and clean ships
  const cleanShips: ShipMap = {};
  let totalShipCount = 0;
  for (const [id, rawCount] of Object.entries(params.ships) as [ShipId, number | undefined][]) {
    const count = Math.floor(rawCount ?? 0);
    if (count <= 0) continue;
    if (NON_MOVABLE_SHIPS.has(id)) {
      return { ok: false, error: `${SHIPS[id].nameVi} không thể rời khỏi hành tinh.` };
    }
    const available = originPlanet.ships[id] ?? 0;
    if (available < count) {
      return { ok: false, error: `Không đủ ${SHIPS[id].nameVi} trên hành tinh xuất phát.` };
    }
    cleanShips[id] = count;
    totalShipCount += count;
  }

  if (totalShipCount <= 0) {
    return { ok: false, error: 'Cần chọn ít nhất một tàu để xuất phát.' };
  }

  const targetPlanet = findPlanetByCoords(state, params.targetCoords);

  // Mission-specific checks
  if (params.mission === 'espionage' && (cleanShips.espionageProbe ?? 0) < 1) {
    return { ok: false, error: 'Nhiệm vụ do thám yêu cầu ít nhất 1 Tàu Do Thám.' };
  }
  if (params.mission === 'harvest' && (cleanShips.recycler ?? 0) < 1) {
    return { ok: false, error: 'Nhiệm vụ thu gom yêu cầu ít nhất 1 Tàu Thu Gom Mảnh Vỡ.' };
  }
  if (params.mission === 'colonize') {
    if ((cleanShips.colonyShip ?? 0) < 1) {
      return { ok: false, error: 'Nhiệm vụ thuộc địa hóa yêu cầu ít nhất 1 Tàu Thuộc Địa.' };
    }
    if (params.targetCoords.position < 1 || params.targetCoords.position > 15) {
      return { ok: false, error: 'Tọa độ thuộc địa hóa phải nằm trong vị trí 1..15.' };
    }
    if (targetPlanet) {
      return { ok: false, error: 'Vị trí này đã có hành tinh tồn tại.' };
    }
    if (countPlayerPlanets(state, params.ownerId) >= getMaxColonies(owner)) {
      return { ok: false, error: 'Đã đạt giới hạn thuộc địa theo cấp Vật Lý Thiên Văn.' };
    }
  }
  if (params.mission === 'deploy') {
    if (!targetPlanet || targetPlanet.ownerId !== params.ownerId) {
      return { ok: false, error: 'Chỉ có thể điều động hạm đội tới hành tinh của chính bạn.' };
    }
  }
  if (params.mission === 'expedition') {
    if (params.targetCoords.position !== 16) {
      return { ok: false, error: 'Thám hiểm phải nhắm tới vị trí 16 của hệ sao.' };
    }
    const maxExpSlots = getMaxExpeditionSlots(owner, params.now);
    if (maxExpSlots <= 0) {
      return { ok: false, error: 'Cần nghiên cứu Vật Lý Thiên Văn cấp 1 để thám hiểm.' };
    }
    const activeExpeditions = activeFleets.filter((f) => f.mission === 'expedition').length;
    if (activeExpeditions >= maxExpSlots) {
      return { ok: false, error: `Đã đạt giới hạn ${maxExpSlots} hạm đội thám hiểm.` };
    }
  }

  // Calculate distance, duration, fuel, and cargo capacity
  const lfBonuses = getLifeformBonuses(originPlanet);
  const allianceSyn = getAllianceSynergies(state, params.ownerId);
  const acsDefendSpeedBonus =
    params.mission === 'acs_defend' ? allianceSyn.acsDefendSpeedBonus : 0;
  const distance = getFleetDistance(originPlanet.coords, params.targetCoords);
  const durationMs = getFleetDurationMs(
    cleanShips,
    owner,
    originPlanet.coords,
    params.targetCoords,
    state.settings.fleetSpeed,
    params.speedPercent ?? 100,
    originPlanet,
    params.now,
    lfBonuses.fleetSpeed + acsDefendSpeedBonus,
  );
  if (durationMs <= 0) {
    return { ok: false, error: 'Không thể tính thời gian bay cho hạm đội.' };
  }

  const fuelFactor = getEffectiveFuelFactor(
    owner,
    originPlanet,
    lfBonuses.fuelReduction,
    params.now,
    allianceSyn.fuelReduction,
  );
  const fuelUsed = getFleetFuelCost(cleanShips, distance, Math.round(durationMs / 1000), fuelFactor);
  const cargoCapacity = getFleetCargoCapacity(
    cleanShips,
    owner,
    originPlanet,
    params.now,
    lfBonuses.cargo,
  );

  const cargo: Resources = {
    metal: Math.max(0, Math.floor(params.cargo?.metal ?? 0)),
    crystal: Math.max(0, Math.floor(params.cargo?.crystal ?? 0)),
    deuterium: Math.max(0, Math.floor(params.cargo?.deuterium ?? 0)),
  };

  if (totalResources(cargo) > cargoCapacity) {
    return { ok: false, error: 'Lượng tài nguyên vượt quá sức chứa khoang hàng của hạm đội.' };
  }

  if (
    originPlanet.resources.metal < cargo.metal ||
    originPlanet.resources.crystal < cargo.crystal ||
    originPlanet.resources.deuterium < cargo.deuterium + fuelUsed
  ) {
    return { ok: false, error: 'Không đủ tài nguyên hoặc nhiên liệu Deuterium để xuất phát.' };
  }

  // Deduct ships, cargo, and fuel from origin planet
  for (const [id, count] of Object.entries(cleanShips) as [ShipId, number | undefined][]) {
    if (!count) continue;
    const nextCount = (originPlanet.ships[id] ?? 0) - count;
    if (nextCount <= 0) {
      delete originPlanet.ships[id];
    } else {
      originPlanet.ships[id] = nextCount;
    }
  }

  originPlanet.resources.metal -= cargo.metal;
  originPlanet.resources.crystal -= cargo.crystal;
  originPlanet.resources.deuterium -= cargo.deuterium + fuelUsed;

  const fleet: FleetMission = {
    id: nextId('fleet', params.now),
    ownerId: params.ownerId,
    originPlanetId: params.originPlanetId,
    originCoords: { ...originPlanet.coords },
    targetCoords: { ...params.targetCoords },
    targetPlanetId: targetPlanet?.id,
    mission: params.mission,
    ships: cleanShips,
    cargo,
    departedAt: params.now,
    arrivesAt: params.now + durationMs,
    returnsAt: params.mission === 'deploy' ? undefined : params.now + durationMs * 2,
    returning: false,
    fuelUsed,
  };

  if (
    params.ownerId === state.humanPlayerId &&
    (params.mission === 'attack' || params.mission === 'acs_attack') &&
    targetPlanet &&
    targetPlanet.ownerId !== params.ownerId
  ) {
    recordWarHeat(owner, 8);
  }

  state.fleets.push(fleet);
  return { ok: true, fleet };
}

function resolveCombatMission(
  state: GameState,
  primaryFleet: FleetMission,
  now: number,
  newMessages: GameMessage[],
  rng: () => number,
): void {
  const arrivalTime = primaryFleet.arrivesAt;
  const targetPlanet = findPlanetByCoords(state, primaryFleet.targetCoords);

  // Gather participating attacking fleets (combine ACS Attack peers arriving at same target/group)
  const attackingFleets: FleetMission[] =
    primaryFleet.mission === 'acs_attack'
      ? state.fleets.filter(
          (f) =>
            !f.returning &&
            f.mission === 'acs_attack' &&
            f.arrivesAt <= now &&
            (primaryFleet.acsGroupId
              ? f.acsGroupId === primaryFleet.acsGroupId
              : coordsEqual(f.targetCoords, primaryFleet.targetCoords)),
        )
      : [primaryFleet];

  if (!targetPlanet) {
    for (const f of attackingFleets) {
      sendReturning(f, f.arrivesAt);
      createMessage(state, newMessages, {
        fromId: 'system',
        fromName: 'Bộ Chỉ Huy Hạm Đội',
        toId: f.ownerId,
        category: 'fleet',
        subject: `Không tìm thấy mục tiêu tại ${formatCoords(f.targetCoords)}`,
        body: `Hạm đội tấn công đến ${formatCoords(f.targetCoords)} nhưng không phát hiện hành tinh nào. Hạm đội đang quay về.`,
        timestamp: f.arrivesAt,
      });
    }
    return;
  }

  const defenderPlayer = state.players[targetPlanet.ownerId];

  // Build attacker sides & available loot cargo capacity
  const attackerSides: CombatSideInput[] = [];
  const attackerAttackBonusByOwner: Record<string, number> = {};
  let totalAvailableCargo = 0;

  for (const f of attackingFleets) {
    const p = state.players[f.ownerId];
    const originPlanet = state.planets[f.originPlanetId];
    const originLf = originPlanet ? getLifeformBonuses(originPlanet) : undefined;
    attackerSides.push({
      ownerId: f.ownerId,
      name: p?.name ?? f.ownerId,
      units: { ...f.ships },
      tech: getCombatTech(p),
    });

    const overlordAtk = getRaceOfficerBonus(p, originPlanet, 'mechaOverlord', 0.08, arrivalTime);
    const mechasSkillAtk =
      isRaceSkillActiveOnPlanet(originPlanet, 'mechas', arrivalTime) ||
      isRaceSkillActiveOnPlanet(originPlanet, 'mechas', f.departedAt)
        ? 0.15
        : 0;
    const totalAtkBonus = overlordAtk + mechasSkillAtk;
    attackerAttackBonusByOwner[f.ownerId] = Math.max(
      attackerAttackBonusByOwner[f.ownerId] ?? 0,
      totalAtkBonus,
    );

    const cap = p
      ? getFleetCargoCapacity(f.ships, p, originPlanet, arrivalTime, originLf?.cargo ?? 0)
      : 0;
    totalAvailableCargo += Math.max(0, cap - totalResources(f.cargo));
  }

  // Build defender sides: target planet + any holding ACS Defend fleets
  const planetCombatUnits: UnitMap = {};
  for (const [id, count] of Object.entries(targetPlanet.ships) as [ShipId, number | undefined][]) {
    if (count && count > 0) planetCombatUnits[id] = count;
  }
  for (const [id, count] of Object.entries(targetPlanet.defenses) as [
    DefenseId,
    number | undefined,
  ][]) {
    if (count && count > 0 && !MISSILE_DEFENSES.has(id)) {
      planetCombatUnits[id] = count;
    }
  }

  const defenderAttackBonusByOwner: Record<string, number> = {};
  const defOverlordAtk = getRaceOfficerBonus(
    defenderPlayer,
    targetPlanet,
    'mechaOverlord',
    0.08,
    arrivalTime,
  );
  const defMechasSkillAtk = isRaceSkillActiveOnPlanet(targetPlanet, 'mechas', arrivalTime)
    ? 0.15
    : 0;
  if (defOverlordAtk + defMechasSkillAtk > 0) {
    defenderAttackBonusByOwner[targetPlanet.ownerId] = defOverlordAtk + defMechasSkillAtk;
  }

  const defenderSides: CombatSideInput[] = [
    {
      ownerId: targetPlanet.ownerId,
      name: defenderPlayer?.name ?? targetPlanet.ownerId,
      units: planetCombatUnits,
      tech: getCombatTech(defenderPlayer),
    },
  ];

  const acsDefenders = state.fleets.filter(
    (f) =>
      !f.returning &&
      f.mission === 'acs_defend' &&
      coordsEqual(f.targetCoords, primaryFleet.targetCoords) &&
      f.arrivesAt <= arrivalTime &&
      (f.holdUntil === undefined || f.holdUntil >= arrivalTime),
  );

  for (const defFleet of acsDefenders) {
    const p = state.players[defFleet.ownerId];
    const originPlanet = state.planets[defFleet.originPlanetId];
    const ovAtk = getRaceOfficerBonus(p, originPlanet, 'mechaOverlord', 0.08, arrivalTime);
    const mcSkill = isRaceSkillActiveOnPlanet(originPlanet, 'mechas', arrivalTime) ? 0.15 : 0;
    if (ovAtk + mcSkill > 0) {
      defenderAttackBonusByOwner[defFleet.ownerId] = Math.max(
        defenderAttackBonusByOwner[defFleet.ownerId] ?? 0,
        ovAtk + mcSkill,
      );
    }
    defenderSides.push({
      ownerId: defFleet.ownerId,
      name: p?.name ?? defFleet.ownerId,
      units: { ...defFleet.ships },
      tech: getCombatTech(p),
    });
  }

  const rocktalDefSkillBonus = isRaceSkillActiveOnPlanet(targetPlanet, 'rocktal', arrivalTime)
    ? 0.2
    : 0;
  const emergencyShieldBonus =
    targetPlanet.emergencyShieldUntil && targetPlanet.emergencyShieldUntil > arrivalTime
      ? 0.4
      : 0;
  const defenseRepairRate =
    0.7 + getRaceOfficerBonus(defenderPlayer, targetPlanet, 'rocktalForgemaster', 0.15, arrivalTime);

  const result = simulateCombat(
    attackerSides,
    defenderSides,
    targetPlanet.resources,
    totalAvailableCargo,
    state.settings.debrisFactor,
    rng,
    {
      attackerAttackBonusByOwner,
      defenderAttackBonusByOwner,
      defenderDefenseHullBonus: rocktalDefSkillBonus + emergencyShieldBonus,
      defenderDefenseShieldBonus: rocktalDefSkillBonus + emergencyShieldBonus,
      defenseRepairRate,
      defenderRace: targetPlanet.lifeform?.race,
    },
  );

  // Update planet debris, moon, and resources
  targetPlanet.debris.metal += result.debrisCreated.metal;
  targetPlanet.debris.crystal += result.debrisCreated.crystal;
  if (result.moonCreated && !targetPlanet.hasMoon && !targetPlanet.coords.isMoon) {
    const moonDiameter = Math.floor(4000 + rng() * 4800);
    createMoonForPlanet(state, targetPlanet.id, moonDiameter);
  }

  targetPlanet.resources.metal = Math.max(0, targetPlanet.resources.metal - result.loot.metal);
  targetPlanet.resources.crystal = Math.max(
    0,
    targetPlanet.resources.crystal - result.loot.crystal,
  );
  targetPlanet.resources.deuterium = Math.max(
    0,
    targetPlanet.resources.deuterium - result.loot.deuterium,
  );

  // Update defender ships & defenses (preserving ABM/IPM missiles)
  const survivingDefShips = extractShipsFromUnitMap(result.defenderRemaining);
  const survivingDefenses = extractDefensesFromUnitMap(result.defenderRemaining);

  const preservedMissiles: DefenseMap = {};
  for (const missileId of MISSILE_DEFENSES) {
    const count = targetPlanet.defenses[missileId];
    if (count && count > 0) {
      preservedMissiles[missileId] = count;
    }
  }
  targetPlanet.defenses = { ...survivingDefenses, ...preservedMissiles };

  if (acsDefenders.length === 0) {
    targetPlanet.ships = survivingDefShips;
  } else {
    const initialDefGroups: ShipMap[] = [
      { ...targetPlanet.ships },
      ...acsDefenders.map((f) => ({ ...f.ships })),
    ];
    const distributed = distributeShipSurvivors(initialDefGroups, survivingDefShips);
    targetPlanet.ships = distributed[0];

    for (let i = 0; i < acsDefenders.length; i++) {
      const defFleet = acsDefenders[i];
      defFleet.ships = distributed[i + 1];
      if (sumShips(defFleet.ships) <= 0) {
        removeFleet(state, defFleet.id);
      }
    }
  }

  // Update attacking fleet(s) ships & distribute loot
  const survivingAtkShips = extractShipsFromUnitMap(result.attackerRemaining);
  const distributedAtk =
    attackingFleets.length === 1
      ? [survivingAtkShips]
      : distributeShipSurvivors(
          attackingFleets.map((f) => ({ ...f.ships })),
          survivingAtkShips,
        );

  const survivingFleetCapacities = attackingFleets.map((f, idx) => {
    const p = state.players[f.ownerId];
    const originPlanet = state.planets[f.originPlanetId];
    const originLf = originPlanet ? getLifeformBonuses(originPlanet) : undefined;
    const cap = p
      ? getFleetCargoCapacity(distributedAtk[idx], p, originPlanet, arrivalTime, originLf?.cargo ?? 0)
      : 0;
    return Math.max(0, cap - totalResources(f.cargo));
  });
  const totalSurvivingCap = survivingFleetCapacities.reduce((a, b) => a + b, 0);

  let remLootM = result.loot.metal;
  let remLootC = result.loot.crystal;
  let remLootD = result.loot.deuterium;
  let autoReclaimedMetal = 0;
  let autoReclaimedCrystal = 0;

  for (let i = 0; i < attackingFleets.length; i++) {
    const f = attackingFleets[i];
    f.ships = distributedAtk[i];

    if (sumShips(f.ships) <= 0) {
      removeFleet(state, f.id);
    } else {
      if (totalSurvivingCap > 0 && (remLootM > 0 || remLootC > 0 || remLootD > 0)) {
        const isLast = i === attackingFleets.length - 1;
        const share = survivingFleetCapacities[i] / totalSurvivingCap;
        const takeM = isLast ? remLootM : Math.min(remLootM, Math.floor(result.loot.metal * share));
        const takeC = isLast
          ? remLootC
          : Math.min(remLootC, Math.floor(result.loot.crystal * share));
        const takeD = isLast
          ? remLootD
          : Math.min(remLootD, Math.floor(result.loot.deuterium * share));
        addResources(f.cargo, { metal: takeM, crystal: takeC, deuterium: takeD });
        remLootM -= takeM;
        remLootC -= takeC;
        remLootD -= takeD;
      }

      // Mecha Overlord VIP Officer: auto-reclaims +10% (+12.5% w/ synergy) combat debris immediately on attacker win
      if (
        result.winner === 'attacker' &&
        (result.debrisCreated.metal > 0 || result.debrisCreated.crystal > 0)
      ) {
        const attackerPlayer = state.players[f.ownerId];
        const originPlanet = state.planets[f.originPlanetId];
        const reclaimRate = getRaceOfficerBonus(
          attackerPlayer,
          originPlanet,
          'mechaOverlord',
          0.1,
          arrivalTime,
        );
        if (reclaimRate > 0) {
          const recM = Math.min(
            targetPlanet.debris.metal,
            Math.floor(result.debrisCreated.metal * reclaimRate),
          );
          const recC = Math.min(
            targetPlanet.debris.crystal,
            Math.floor(result.debrisCreated.crystal * reclaimRate),
          );
          if (recM > 0 || recC > 0) {
            targetPlanet.debris.metal = Math.max(0, targetPlanet.debris.metal - recM);
            targetPlanet.debris.crystal = Math.max(0, targetPlanet.debris.crystal - recC);
            addResources(f.cargo, { metal: recM, crystal: recC, deuterium: 0 });
            autoReclaimedMetal += recM;
            autoReclaimedCrystal += recC;
          }
        }
      }

      sendReturning(f, arrivalTime);
    }
  }

  // Morale & Mercenary Contract hooks
  const humanAttacked = attackingFleets.some((f) => f.ownerId === state.humanPlayerId);
  if (targetPlanet.ownerId === state.humanPlayerId && result.winner === 'attacker') {
    adjustMorale(defenderPlayer, -8);
  }
  if (humanAttacked && result.winner === 'defender') {
    adjustMorale(state.players[state.humanPlayerId], -6);
  }
  if (humanAttacked && result.winner === 'attacker') {
    markContractProgressFromFleet(state, 'raid_target', targetPlanet.coords, targetPlanet.ownerId);
  }

  // Emit combat report messages to all unique participants
  const outcomeVi =
    result.winner === 'attacker'
      ? 'Phe tấn công chiến thắng'
      : result.winner === 'defender'
        ? 'Phe phòng thủ đẩy lùi cuộc tấn công'
        : 'Trận chiến bất phân thắng bại (Hòa)';

  const summaryLines = [
    `Kết quả tại ${targetPlanet.name} ${formatCoords(targetPlanet.coords)}: ${outcomeVi} sau ${result.rounds.length} hiệp.`,
    `Tổn thất phe công: ${result.attackerLosses.metal} KL / ${result.attackerLosses.crystal} PL / ${result.attackerLosses.deuterium} Deut.`,
    `Tổn thất phe thủ: ${result.defenderLosses.metal} KL / ${result.defenderLosses.crystal} PL / ${result.defenderLosses.deuterium} Deut.`,
    `Chiến lợi phẩm: ${result.loot.metal} KL / ${result.loot.crystal} PL / ${result.loot.deuterium} Deut.`,
    `Mảnh vỡ tạo thành: ${result.debrisCreated.metal} KL / ${result.debrisCreated.crystal} PL (Cơ hội Mặt trăng: ${result.moonChance}%${result.moonCreated ? ' — ĐÃ TẠO MẶT TRĂNG!' : ''}).`,
  ];
  if (autoReclaimedMetal > 0 || autoReclaimedCrystal > 0) {
    summaryLines.push(
      `Thu hồi mảnh vỡ tự động (Unit-09 Overlord): +${autoReclaimedMetal} KL / +${autoReclaimedCrystal} PL.`,
    );
  }
  const summaryBody = summaryLines.join('\n');

  const recipients = new Set<string>([
    targetPlanet.ownerId,
    ...attackingFleets.map((f) => f.ownerId),
    ...acsDefenders.map((f) => f.ownerId),
  ]);

  for (const recipientId of recipients) {
    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Báo Cáo Chiến Sự',
      toId: recipientId,
      category: 'combat',
      subject: `Báo cáo chiến trận tại ${formatCoords(targetPlanet.coords)}`,
      body: summaryBody,
      timestamp: arrivalTime,
      combatReport: result,
    });
  }
}

function resolveEspionageMission(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
  rng: () => number,
): void {
  const arrivalTime = fleet.arrivesAt;
  const owner = state.players[fleet.ownerId];
  const targetPlanet = findPlanetByCoords(state, fleet.targetCoords);

  if (!targetPlanet) {
    sendReturning(fleet, arrivalTime);
    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Tình Báo Vũ Trụ',
      toId: fleet.ownerId,
      category: 'espionage',
      subject: `Báo cáo do thám ${formatCoords(fleet.targetCoords)}`,
      body: `Không phát hiện hành tinh nào tại tọa độ ${formatCoords(fleet.targetCoords)}.`,
      timestamp: arrivalTime,
    });
    return;
  }

  const defender = state.players[targetPlanet.ownerId];
  const atkEsp = owner?.research.espionageTech ?? 0;
  const defEsp = defender?.research.espionageTech ?? 0;
  const probes = fleet.ships.espionageProbe ?? 0;

  const espDiff = atkEsp - defEsp;
  const sharedIntelBonus = getAllianceSynergies(state, fleet.ownerId).espionageLevelBonus;
  const infoScore = probes + espDiff * Math.abs(espDiff) + sharedIntelBonus;

  if (fleet.ownerId === state.humanPlayerId) {
    markContractProgressFromFleet(
      state,
      'espionage_target',
      targetPlanet.coords,
      targetPlanet.ownerId,
    );
  }

  const sections: string[] = [
    `Hành tinh: ${targetPlanet.name} ${formatCoords(targetPlanet.coords)} (Chủ sở hữu: ${defender?.name ?? targetPlanet.ownerId})`,
    `Tài nguyên: ${Math.floor(targetPlanet.resources.metal)} Kim Loại | ${Math.floor(targetPlanet.resources.crystal)} Pha Lê | ${Math.floor(targetPlanet.resources.deuterium)} Deuterium`,
  ];

  if (infoScore >= 2) {
    const shipList = Object.entries(targetPlanet.ships)
      .filter(([, c]) => (c ?? 0) > 0)
      .map(([id, c]) => `${SHIPS[id as ShipId].nameVi}: ${c}`)
      .join(', ');
    sections.push(`Hạm đội: ${shipList || 'Không có'}`);
  }

  if (infoScore >= 3) {
    const defList = Object.entries(targetPlanet.defenses)
      .filter(([, c]) => (c ?? 0) > 0)
      .map(([id, c]) => `${DEFENSES[id as DefenseId].nameVi}: ${c}`)
      .join(', ');
    sections.push(`Phòng thủ: ${defList || 'Không có'}`);
  }

  if (infoScore >= 5) {
    const bldList = Object.entries(targetPlanet.buildings)
      .filter(([, lvl]) => (lvl ?? 0) > 0)
      .map(([id, lvl]) => `${id}: Lv.${lvl}`)
      .join(', ');
    sections.push(`Công trình: ${bldList || 'Chưa xây dựng'}`);
  }

  if (infoScore >= 7 && defender) {
    const techList = Object.entries(defender.research)
      .filter(([, lvl]) => (lvl ?? 0) > 0)
      .map(([id, lvl]) => `${id}: Lv.${lvl}`)
      .join(', ');
    sections.push(`Nghiên cứu: ${techList || 'Chưa có'}`);
  }

  // Counter-espionage check
  const defenderShipCount = sumShips(targetPlanet.ships);
  const counterChance =
    defenderShipCount > 0
      ? Math.min(100, Math.max(0, Math.floor(probes * 2 - espDiff * 4 + 5)))
      : 0;
  const intercepted = counterChance > 0 && rng() * 100 < counterChance;

  sections.push(`Khả năng bị phản gián: ${counterChance}%${intercepted ? ' — Tàu do thám đã bị bắn hạ!' : ''}`);

  if (intercepted) {
    const debrisCrystal = Math.floor(
      probes * SHIPS.espionageProbe.cost.crystal * state.settings.debrisFactor,
    );
    targetPlanet.debris.crystal += debrisCrystal;
    removeFleet(state, fleet.id);
  } else {
    sendReturning(fleet, arrivalTime);
  }

  createMessage(state, newMessages, {
    fromId: 'system',
    fromName: 'Tình Báo Vũ Trụ',
    toId: fleet.ownerId,
    category: 'espionage',
    subject: `Báo cáo do thám ${targetPlanet.name} ${formatCoords(targetPlanet.coords)}`,
    body: sections.join('\n'),
    timestamp: arrivalTime,
  });

  if (targetPlanet.ownerId !== fleet.ownerId) {
    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Cảnh Báo Radar',
      toId: targetPlanet.ownerId,
      category: 'espionage',
      subject: `Phát hiện tàu do thám tại ${targetPlanet.name}`,
      body: `Hạm đội của ${owner?.name ?? fleet.ownerId} đã do thám ${targetPlanet.name} ${formatCoords(targetPlanet.coords)}.${intercepted ? ' Hệ thống phòng thủ quỹ đạo đã tiêu diệt tàu do thám!' : ''}`,
      timestamp: arrivalTime,
    });
  }
}

function resolveTransportMission(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
): void {
  const arrivalTime = fleet.arrivesAt;
  const targetPlanet = findPlanetByCoords(state, fleet.targetCoords);
  const delivered = { ...fleet.cargo };

  if (targetPlanet) {
    addResources(targetPlanet.resources, delivered);
    fleet.cargo = { metal: 0, crystal: 0, deuterium: 0 };

    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Bộ Chỉ Huy Hạm Đội',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Giao hàng thành công tới ${targetPlanet.name}`,
      body: `Đã chuyển ${delivered.metal} Kim Loại, ${delivered.crystal} Pha Lê, ${delivered.deuterium} Deuterium tới ${targetPlanet.name} ${formatCoords(targetPlanet.coords)}.`,
      timestamp: arrivalTime,
    });

    if (targetPlanet.ownerId !== fleet.ownerId) {
      const senderName = state.players[fleet.ownerId]?.name ?? fleet.ownerId;
      createMessage(state, newMessages, {
        fromId: fleet.ownerId,
        fromName: senderName,
        toId: targetPlanet.ownerId,
        category: 'fleet',
        subject: `Nhận tiếp tế tại ${targetPlanet.name}`,
        body: `${senderName} đã vận chuyển ${delivered.metal} Kim Loại, ${delivered.crystal} Pha Lê, ${delivered.deuterium} Deuterium tới ${targetPlanet.name}.`,
        timestamp: arrivalTime,
      });
    }
  } else {
    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Bộ Chỉ Huy Hạm Đội',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Vận chuyển thất bại tới ${formatCoords(fleet.targetCoords)}`,
      body: `Không tìm thấy hành tinh đích tại ${formatCoords(fleet.targetCoords)}. Hạm đội đang mang hàng quay về.`,
      timestamp: arrivalTime,
    });
  }

  sendReturning(fleet, arrivalTime);
}

function resolveDeployMission(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
): void {
  const arrivalTime = fleet.arrivesAt;
  const targetPlanet = findPlanetByCoords(state, fleet.targetCoords);

  if (targetPlanet && targetPlanet.ownerId === fleet.ownerId) {
    addShips(targetPlanet.ships, fleet.ships);
    addResources(targetPlanet.resources, fleet.cargo);
    removeFleet(state, fleet.id);

    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Bộ Chỉ Huy Hạm Đội',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Điều động hoàn tất tới ${targetPlanet.name}`,
      body: `Hạm đội đã đóng quân tại ${targetPlanet.name} ${formatCoords(targetPlanet.coords)} cùng ${fleet.cargo.metal} KL, ${fleet.cargo.crystal} PL, ${fleet.cargo.deuterium} Deut.`,
      timestamp: arrivalTime,
    });
  } else {
    sendReturning(fleet, arrivalTime);
    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Bộ Chỉ Huy Hạm Đội',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Điều động bị hủy tại ${formatCoords(fleet.targetCoords)}`,
      body: `Hành tinh đích không còn thuộc quyền kiểm soát của bạn. Hạm đội đang quay về.`,
      timestamp: arrivalTime,
    });
  }
}

function resolveHarvestMission(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
): void {
  const arrivalTime = fleet.arrivesAt;
  const owner = state.players[fleet.ownerId];
  const targetPlanet = findPlanetByCoords(state, fleet.targetCoords);

  let harvestedMetal = 0;
  let harvestedCrystal = 0;

  if (targetPlanet && targetPlanet.debris.metal + targetPlanet.debris.crystal > 0) {
    const totalCap = owner ? getFleetCargoCapacity(fleet.ships, owner) : 0;
    const freeCap = Math.max(0, totalCap - totalResources(fleet.cargo));

    const half = Math.floor(freeCap / 2);
    harvestedMetal = Math.min(targetPlanet.debris.metal, half);
    harvestedCrystal = Math.min(targetPlanet.debris.crystal, freeCap - harvestedMetal);

    let remaining = freeCap - harvestedMetal - harvestedCrystal;
    if (remaining > 0) {
      const extraM = Math.min(targetPlanet.debris.metal - harvestedMetal, remaining);
      harvestedMetal += extraM;
      remaining -= extraM;
    }
    if (remaining > 0) {
      const extraC = Math.min(targetPlanet.debris.crystal - harvestedCrystal, remaining);
      harvestedCrystal += extraC;
    }

    targetPlanet.debris.metal = Math.max(0, targetPlanet.debris.metal - harvestedMetal);
    targetPlanet.debris.crystal = Math.max(0, targetPlanet.debris.crystal - harvestedCrystal);
    addResources(fleet.cargo, { metal: harvestedMetal, crystal: harvestedCrystal, deuterium: 0 });
  }

  sendReturning(fleet, arrivalTime);

  createMessage(state, newMessages, {
    fromId: 'system',
    fromName: 'Đội Thu Gom Mảnh Vỡ',
    toId: fleet.ownerId,
    category: 'fleet',
    subject: `Báo cáo thu gom tại ${formatCoords(fleet.targetCoords)}`,
    body: `Hạm đội đã thu hồi ${harvestedMetal} Kim Loại và ${harvestedCrystal} Pha Lê từ bãi mảnh vỡ tại ${formatCoords(fleet.targetCoords)}.`,
    timestamp: arrivalTime,
  });
}

function generateColonyProfile(position: number, rng: () => number): {
  fieldsMax: number;
  tempMin: number;
  tempMax: number;
} {
  let minFields = 160;
  let maxFields = 210;
  let baseTempMin = 0;
  let tempSpread = 40;

  if (position <= 3) {
    minFields = 100;
    maxFields = 150;
    baseTempMin = 120 + (3 - position) * 30;
  } else if (position <= 6) {
    minFields = 165;
    maxFields = 220;
    baseTempMin = 30 + (6 - position) * 15;
  } else if (position <= 9) {
    minFields = 185;
    maxFields = 245;
    baseTempMin = -15 + (9 - position) * 12;
  } else if (position <= 12) {
    minFields = 155;
    maxFields = 200;
    baseTempMin = -55 + (12 - position) * 12;
  } else {
    minFields = 100;
    maxFields = 150;
    baseTempMin = -140 + (15 - position) * 15;
  }

  const fieldsMax = Math.floor(minFields + rng() * (maxFields - minFields + 1));
  const tempMin = Math.floor(baseTempMin + (rng() * 20 - 10));
  return { fieldsMax, tempMin, tempMax: tempMin + tempSpread };
}

function resolveColonizeMission(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
  rng: () => number,
): void {
  const arrivalTime = fleet.arrivesAt;
  const owner = state.players[fleet.ownerId];
  const existing = findPlanetByCoords(state, fleet.targetCoords);
  const hasColonyShip = (fleet.ships.colonyShip ?? 0) >= 1;
  const canColonizeMore = owner
    ? countPlayerPlanets(state, fleet.ownerId) < getMaxColonies(owner)
    : false;

  if (
    !existing &&
    hasColonyShip &&
    canColonizeMore &&
    fleet.targetCoords.position >= 1 &&
    fleet.targetCoords.position <= 15
  ) {
    const remainingColonyShips = (fleet.ships.colonyShip ?? 1) - 1;
    if (remainingColonyShips <= 0) {
      delete fleet.ships.colonyShip;
    } else {
      fleet.ships.colonyShip = remainingColonyShips;
    }

    const profile = generateColonyProfile(fleet.targetCoords.position, rng);
    const planetId = nextId('planet', arrivalTime);
    const colonyIndex = countPlayerPlanets(state, fleet.ownerId) + 1;

    const newPlanet: Planet = {
      id: planetId,
      ownerId: fleet.ownerId,
      name: `Thuộc Địa ${colonyIndex}`,
      coords: { ...fleet.targetCoords, isMoon: false },
      fieldsMax: profile.fieldsMax,
      tempMin: profile.tempMin,
      tempMax: profile.tempMax,
      resources: {
        metal: 500 + fleet.cargo.metal,
        crystal: 500 + fleet.cargo.crystal,
        deuterium: fleet.cargo.deuterium,
      },
      energyProduced: 0,
      energyUsed: 0,
      buildings: {},
      ships: {},
      defenses: {},
      buildingQueue: [],
      shipyardQueue: [],
      debris: { metal: 0, crystal: 0 },
      hasMoon: false,
      lastUpdated: arrivalTime,
    };

    state.planets[planetId] = newPlanet;
    fleet.cargo = { metal: 0, crystal: 0, deuterium: 0 };

    if (sumShips(fleet.ships) > 0) {
      sendReturning(fleet, arrivalTime);
    } else {
      removeFleet(state, fleet.id);
    }

    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Cơ Quan Thuộc Địa Hóa',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Thành lập thuộc địa mới tại ${formatCoords(newPlanet.coords)}`,
      body: `Đã thành lập hành tinh ${newPlanet.name} (${profile.fieldsMax} ô đất, nhiệt độ ${profile.tempMin}°C..${profile.tempMax}°C) tại ${formatCoords(newPlanet.coords)}.`,
      timestamp: arrivalTime,
    });
  } else {
    sendReturning(fleet, arrivalTime);
    createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Cơ Quan Thuộc Địa Hóa',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Thuộc địa hóa thất bại tại ${formatCoords(fleet.targetCoords)}`,
      body: `Không thể thiết lập thuộc địa tại ${formatCoords(fleet.targetCoords)} (vị trí đã có chủ hoặc đã đạt giới hạn thuộc địa). Hạm đội đang quay về.`,
      timestamp: arrivalTime,
    });
  }
}

function resolveExpeditionMission(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
  rng: () => number,
): void {
  const resolveTime =
    fleet.holdUntil !== undefined ? Math.max(fleet.arrivesAt, fleet.holdUntil) : fleet.arrivesAt;
  const owner = state.players[fleet.ownerId];
  const originPlanet = state.planets[fleet.originPlanetId];
  const originLf = originPlanet ? getLifeformBonuses(originPlanet) : undefined;
  const classBonus = owner ? 1 + CHARACTER_CLASSES[owner.characterClass].expeditionBonus : 1;
  const pathfinderBonus = (fleet.ships.pathfinder ?? 0) > 0 ? 1.25 : 1;
  const hasVoidStalker = (fleet.ships.voidStalker ?? 0) > 0;
  const voidStalkerLootMult = hasVoidStalker ? 1.3 : 1;
  const voidStalkerDmMult = hasVoidStalker ? 1.35 : 1;
  const kaeleshSkillActive =
    isRaceSkillActiveOnPlanet(originPlanet, 'kaelesh', resolveTime) ||
    isRaceSkillActiveOnPlanet(originPlanet, 'kaelesh', fleet.departedAt);
  const kaeleshSkillMult = kaeleshSkillActive ? 1.5 : 1;
  const oracleBonus = getRaceOfficerBonus(owner, originPlanet, 'kaeleshOracle', 0.35, resolveTime);
  const hasOracle = oracleBonus > 0;
  const lfExpMult = 1 + (originLf?.expedition ?? 0);
  const allianceExpMult = 1 + getAllianceSynergies(state, fleet.ownerId).culturalExpeditionBonus;

  let safeBeaconActive = false;
  if (owner && (owner.safeExpeditionCharges ?? 0) > 0) {
    owner.safeExpeditionCharges = Math.max(0, (owner.safeExpeditionCharges ?? 0) - 1);
    safeBeaconActive = true;
  }

  const rewardMult =
    classBonus *
    pathfinderBonus *
    voidStalkerLootMult *
    kaeleshSkillMult *
    lfExpMult *
    allianceExpMult *
    Math.max(1, Math.sqrt(state.settings.ecoSpeed));

  // Dynamic probability buckets (backwards-compatible baseline when no Oracle/VoidStalker/SafeBeacon)
  const pirateWidth = safeBeaconActive ? 0 : hasOracle ? 0.05 : 0.1;
  const delayWidth = safeBeaconActive ? 0 : hasOracle ? 0.05 : 0.1;
  const boostWidth = 0.08;
  const positivePoolEnd = 1 - (pirateWidth + delayWidth + boostWidth); // 0.72 baseline, 0.82 with Oracle, 0.92 with SafeBeacon

  const resEnd = 0.35;
  const maxShipAndDm = Math.max(0.3, positivePoolEnd - resEnd);
  const rawShipWidth = 0.2 * (1 + oracleBonus);
  const rawDmWidth = (0.1 + (hasVoidStalker ? 0.05 : 0)) * (1 + oracleBonus);
  const shipAndDmScale =
    rawShipWidth + rawDmWidth > maxShipAndDm ? maxShipAndDm / (rawShipWidth + rawDmWidth) : 1;
  const shipEnd = resEnd + rawShipWidth * shipAndDmScale;
  const dmEnd = shipEnd + rawDmWidth * shipAndDmScale;
  const nothingEnd = positivePoolEnd;
  const pirateEnd = nothingEnd + pirateWidth;
  const delayEnd = pirateEnd + delayWidth;

  // Helper to roll bonus Activatable Item drop (35%–55% base, +40% with Safe Expedition Beacon)
  const tryDropActivatableItem = (reportMsg: GameMessage | undefined) => {
    if (!owner) return;
    if (fleet.ownerId === state.humanPlayerId) {
      incrementQuestProgress(state, 'daily_expeditions', 1);
    }
    const baseDrop =
      0.35 +
      ((fleet.ships.pathfinder ?? 0) > 0 ? 0.08 : 0) +
      (hasVoidStalker ? 0.08 : 0) +
      (hasOracle ? 0.08 : 0) +
      (safeBeaconActive ? 0.4 : 0);
    const dropChance = Math.min(0.95, baseDrop);
    if (rng() < dropChance) {
      const droppedId =
        EXPEDITION_DROP_ITEM_IDS[
          Math.min(
            EXPEDITION_DROP_ITEM_IDS.length - 1,
            Math.floor(rng() * EXPEDITION_DROP_ITEM_IDS.length),
          )
        ];
      if (!owner.inventory) owner.inventory = {};
      owner.inventory[droppedId] = (owner.inventory[droppedId] ?? 0) + 1;
      if (reportMsg) {
        reportMsg.body += `\n🎁 Phát hiện vật phẩm hiếm: +1 ${SHOP_ITEMS[droppedId].nameVi} (đã lưu vào Túi Đồ)!`;
      }
    }
  };

  // Fleet structural value in thousands
  let fleetPoints = 0;
  for (const [id, count] of Object.entries(fleet.ships) as [ShipId, number | undefined][]) {
    if (!count || count <= 0) continue;
    const cost = SHIPS[id].cost;
    fleetPoints += ((cost.metal + cost.crystal) / 1000) * count;
  }
  const baseValue = Math.min(25000, Math.max(20, fleetPoints));
  const flightDuration = Math.max(1000, fleet.arrivesAt - fleet.departedAt);
  const roll = rng();

  if (roll < resEnd) {
    // Resource discovery
    const totalCap = owner
      ? getFleetCargoCapacity(fleet.ships, owner, originPlanet, resolveTime, originLf?.cargo ?? 0)
      : 0;
    const freeCap = Math.max(0, totalCap - totalResources(fleet.cargo));
    const typeRoll = rng();
    const rawAmount = Math.floor(baseValue * (15 + rng() * 35) * rewardMult);
    const amount = Math.min(freeCap, rawAmount);

    let resLabel = 'Kim Loại';
    if (typeRoll < 0.5) {
      fleet.cargo.metal += amount;
      resLabel = 'Kim Loại';
    } else if (typeRoll < 0.85) {
      const crystalAmount = Math.min(freeCap, Math.floor(amount * 0.6));
      fleet.cargo.crystal += crystalAmount;
      resLabel = `${crystalAmount} Pha Lê`;
      sendReturning(fleet, resolveTime);
      const msg = createMessage(state, newMessages, {
        fromId: 'system',
        fromName: 'Nhật Ký Thám Hiểm',
        toId: fleet.ownerId,
        category: 'fleet',
        subject: `Kết quả thám hiểm ${formatCoords(fleet.targetCoords)}`,
        body: `Đội thám hiểm phát hiện tiểu hành tinh giàu khoáng sản và thu được ${resLabel}!`,
        timestamp: resolveTime,
      });
      tryDropActivatableItem(msg);
      return;
    } else {
      const deutAmount = Math.min(freeCap, Math.floor(amount * 0.35));
      fleet.cargo.deuterium += deutAmount;
      resLabel = `${deutAmount} Deuterium`;
      sendReturning(fleet, resolveTime);
      const msg = createMessage(state, newMessages, {
        fromId: 'system',
        fromName: 'Nhật Ký Thám Hiểm',
        toId: fleet.ownerId,
        category: 'fleet',
        subject: `Kết quả thám hiểm ${formatCoords(fleet.targetCoords)}`,
        body: `Đội thám hiểm thu thập được ${resLabel} từ đám mây khí cổ đại!`,
        timestamp: resolveTime,
      });
      tryDropActivatableItem(msg);
      return;
    }

    sendReturning(fleet, resolveTime);
    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Kết quả thám hiểm ${formatCoords(fleet.targetCoords)}`,
      body: `Đội thám hiểm phát hiện kho tài nguyên bỏ hoang và thu được ${amount} ${resLabel}!`,
      timestamp: resolveTime,
    });
    tryDropActivatableItem(msg);
  } else if (roll < shipEnd) {
    // Ship discovery
    const candidates: ShipId[] = ['lightFighter', 'smallCargo', 'heavyFighter', 'cruiser', 'pathfinder'];
    const picked = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
    const unitCost = SHIPS[picked].cost.metal + SHIPS[picked].cost.crystal;
    const budget = baseValue * 120 * rewardMult;
    const foundCount = Math.max(1, Math.min(50, Math.floor(budget / Math.max(1000, unitCost))));

    fleet.ships[picked] = (fleet.ships[picked] ?? 0) + foundCount;
    sendReturning(fleet, resolveTime);

    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Phát hiện tàu chiến tại ${formatCoords(fleet.targetCoords)}`,
      body: `Đội thám hiểm khôi phục thành công ${foundCount} ${SHIPS[picked].nameVi} trôi dạt và sáp nhập vào hạm đội!`,
      timestamp: resolveTime,
    });
    tryDropActivatableItem(msg);
  } else if (roll < dmEnd) {
    // Dark Matter discovery
    const foundDm = Math.max(
      250,
      Math.floor(
        (350 + rng() * 900) *
          classBonus *
          pathfinderBonus *
          voidStalkerDmMult *
          kaeleshSkillMult *
          (1 + oracleBonus),
      ),
    );
    if (owner) {
      owner.darkMatter = (owner.darkMatter ?? 0) + foundDm;
    }
    sendReturning(fleet, resolveTime);

    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Phát hiện Vật Chất Tối tại ${formatCoords(fleet.targetCoords)}`,
      body: `Đội thám hiểm thu thập thành công ${foundDm.toLocaleString('vi-VN')} Vật Chất Tối từ dị thường lượng tử!`,
      timestamp: resolveTime,
    });
    tryDropActivatableItem(msg);
  } else if (roll < nothingEnd) {
    // Nothing found
    sendReturning(fleet, resolveTime);
    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Kết quả thám hiểm ${formatCoords(fleet.targetCoords)}`,
      body: `Vùng không gian sâu tại ${formatCoords(fleet.targetCoords)} hoàn toàn yên ắng. Hạm đội quay về an toàn.`,
      timestamp: resolveTime,
    });
    tryDropActivatableItem(msg);
  } else if (roll < pirateEnd) {
    // Pirate ambush simulated with simulateCombat
    const pirateUnits: UnitMap = {};
    for (const [id, count] of Object.entries(fleet.ships) as [ShipId, number | undefined][]) {
      if (!count || count <= 0) continue;
      const pirateCount = Math.floor(count * 0.35);
      if (pirateCount > 0) {
        pirateUnits[id] = pirateCount;
      }
    }
    if (Object.keys(pirateUnits).length === 0) {
      pirateUnits.lightFighter = 2;
    }

    const ownerTech = getCombatTech(owner);
    const pirateTech: TechLevels = {
      weapons: Math.max(0, ownerTech.weapons - 2),
      shielding: Math.max(0, ownerTech.shielding - 2),
      armour: Math.max(0, ownerTech.armour - 2),
    };

    const combatResult = simulateCombat(
      [
        {
          ownerId: fleet.ownerId,
          name: owner?.name ?? fleet.ownerId,
          units: { ...fleet.ships },
          tech: ownerTech,
        },
      ],
      [
        {
          ownerId: 'pirates',
          name: 'Hải Tặc Không Gian',
          units: pirateUnits,
          tech: pirateTech,
        },
      ],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0,
      rng,
    );

    fleet.ships = extractShipsFromUnitMap(combatResult.attackerRemaining);
    const wipedOut = sumShips(fleet.ships) <= 0;
    if (wipedOut) {
      removeFleet(state, fleet.id);
    } else {
      sendReturning(fleet, resolveTime);
    }

    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'combat',
      subject: `Đụng độ Hải Tặc tại ${formatCoords(fleet.targetCoords)}`,
      body: wipedOut
        ? `Hạm đội thám hiểm bị Hải Tặc phục kích và tiêu diệt hoàn toàn tại ${formatCoords(fleet.targetCoords)}.`
        : `Hạm đội thám hiểm đụng độ Hải Tặc tại ${formatCoords(fleet.targetCoords)} và đang rút lui về căn cứ.`,
      timestamp: resolveTime,
      combatReport: combatResult,
    });
    if (!wipedOut) {
      tryDropActivatableItem(msg);
    }
  } else if (roll < delayEnd) {
    // Navigation delay
    const delayedDuration = Math.round(flightDuration * 1.4);
    sendReturning(fleet, resolveTime, delayedDuration);
    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Chậm trễ thám hiểm ${formatCoords(fleet.targetCoords)}`,
      body: `Bão từ trường làm sai lệch tọa độ bước nhảy khiến hạm đội phải quay về chậm hơn dự kiến 40%.`,
      timestamp: resolveTime,
    });
    tryDropActivatableItem(msg);
  } else {
    // Wormhole speed boost
    const boostedDuration = Math.max(1000, Math.round(flightDuration * 0.7));
    sendReturning(fleet, resolveTime, boostedDuration);
    const msg = createMessage(state, newMessages, {
      fromId: 'system',
      fromName: 'Nhật Ký Thám Hiểm',
      toId: fleet.ownerId,
      category: 'fleet',
      subject: `Rút ngắn hành trình từ ${formatCoords(fleet.targetCoords)}`,
      body: `Hạm đội tận dụng luồng gió siêu không gian giúp rút ngắn 30% thời gian quay về!`,
      timestamp: resolveTime,
    });
    tryDropActivatableItem(msg);
  }
}

function resolveReturnArrival(
  state: GameState,
  fleet: FleetMission,
  newMessages: GameMessage[],
): void {
  const returnTime = fleet.returnsAt ?? fleet.arrivesAt;
  const originPlanet = state.planets[fleet.originPlanetId];

  if (originPlanet) {
    addShips(originPlanet.ships, fleet.ships);
    addResources(originPlanet.resources, fleet.cargo);
  }

  removeFleet(state, fleet.id);

  createMessage(state, newMessages, {
    fromId: 'system',
    fromName: 'Bộ Chỉ Huy Hạm Đội',
    toId: fleet.ownerId,
    category: 'fleet',
    subject: `Hạm đội đã trở về ${originPlanet?.name ?? formatCoords(fleet.originCoords)}`,
    body: `Hạm đội từ ${formatCoords(fleet.targetCoords)} đã cập bến an toàn với ${fleet.cargo.metal} KL, ${fleet.cargo.crystal} PL, ${fleet.cargo.deuterium} Deut.`,
    timestamp: returnTime,
  });
}

export function resolveDueFleets(
  state: GameState,
  now: number,
  rng: () => number = Math.random,
): GameMessage[] {
  const newMessages: GameMessage[] = [];
  let guard = 0;
  const maxIterations = 10000;

  while (guard < maxIterations) {
    guard += 1;

    // Pick the earliest due fleet event <= now
    let nextFleet: FleetMission | undefined;
    let earliestTime = Number.POSITIVE_INFINITY;

    for (const fleet of state.fleets) {
      const eventTime = getNextEventTime(fleet);
      if (eventTime <= now && eventTime < earliestTime) {
        earliestTime = eventTime;
        nextFleet = fleet;
      }
    }

    if (!nextFleet) {
      break;
    }

    if (nextFleet.returning) {
      resolveReturnArrival(state, nextFleet, newMessages);
      continue;
    }

    switch (nextFleet.mission) {
      case 'attack':
      case 'acs_attack':
        resolveCombatMission(state, nextFleet, now, newMessages, rng);
        break;
      case 'acs_defend': {
        const endHoldTime =
          nextFleet.holdUntil !== undefined
            ? Math.max(nextFleet.arrivesAt, nextFleet.holdUntil)
            : nextFleet.arrivesAt;
        sendReturning(nextFleet, endHoldTime);
        createMessage(state, newMessages, {
          fromId: 'system',
          fromName: 'Bộ Chỉ Huy Hạm Đội',
          toId: nextFleet.ownerId,
          category: 'fleet',
          subject: `Kết thúc trực chiến tại ${formatCoords(nextFleet.targetCoords)}`,
          body: `Hạm đội phòng thủ liên minh tại ${formatCoords(nextFleet.targetCoords)} đã hoàn thành thời gian trực chiến và đang quay về.`,
          timestamp: endHoldTime,
        });
        break;
      }
      case 'transport':
        resolveTransportMission(state, nextFleet, newMessages);
        break;
      case 'deploy':
        resolveDeployMission(state, nextFleet, newMessages);
        break;
      case 'espionage':
        resolveEspionageMission(state, nextFleet, newMessages, rng);
        break;
      case 'harvest':
        resolveHarvestMission(state, nextFleet, newMessages);
        break;
      case 'colonize':
        resolveColonizeMission(state, nextFleet, newMessages, rng);
        break;
      case 'expedition':
        resolveExpeditionMission(state, nextFleet, newMessages, rng);
        break;
    }
  }

  return newMessages;
}
