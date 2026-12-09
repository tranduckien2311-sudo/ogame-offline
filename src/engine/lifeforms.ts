import {
  LIFEFORMS_CATALOG,
  LifeformBuildingDef,
  LifeformTechDef,
  getLifeformBuildingCost,
  getLifeformBuildingDef,
  getLifeformTechDef,
} from '../data/lifeformsCatalog';
import { GameState, LifeformPlanetState, LifeformRace, Planet, Player, Resources } from '../types/game';
import { getRaceOfficerBonus, hasFullRaceCouncil, isRaceSkillActiveOnPlanet } from './formulas';

export interface LifeformBonuses {
  metal: number;           // e.g. 0.12 = +12%
  crystal: number;
  deuterium: number;
  energy: number;
  combat: number;          // e.g. 0.08 = +8%
  fleetSpeed: number;      // e.g. 0.10 = +10%
  fuelReduction: number;   // clamped to max 0.50 (50% reduction)
  expedition: number;      // e.g. 0.15 = +15%
  researchSpeed: number;   // e.g. 0.12 = +12%
  shipyardSpeed: number;   // e.g. 0.12 = +12%
  cargo: number;           // e.g. 0.10 = +10%
  populationGrowth: number;
}

export function createInitialLifeformState(race: LifeformRace): LifeformPlanetState {
  const catalog = LIFEFORMS_CATALOG[race];
  const housingId = catalog.buildings[0]?.id;
  const foodId = catalog.buildings[1]?.id;
  const buildings: Record<string, number> = {};
  if (housingId) buildings[housingId] = 1;
  if (foodId) buildings[foodId] = 1;

  return {
    race,
    population: 120,
    food: 150,
    buildings,
    techSlots: {},
  };
}

export function getLifeformPopulationCap(lf: LifeformPlanetState): number {
  const catalog = LIFEFORMS_CATALOG[lf.race];
  let cap = 100; // base planetary shelter
  for (const b of catalog.buildings) {
    const lvl = lf.buildings[b.id] ?? 0;
    if (lvl > 0 && b.popCapBase && b.popCapFactor) {
      cap += Math.floor(b.popCapBase * lvl * Math.pow(b.popCapFactor, lvl - 1));
    }
  }
  return cap;
}

export function getLifeformFoodPerHour(
  lf: LifeformPlanetState,
  ecoSpeed: number,
  growthBuffBonus = 0,
): number {
  const catalog = LIFEFORMS_CATALOG[lf.race];
  let foodPerHour = 30 * ecoSpeed; // baseline natural food
  for (const b of catalog.buildings) {
    const lvl = lf.buildings[b.id] ?? 0;
    if (lvl > 0 && b.foodPerHourBase && b.foodPerHourFactor) {
      foodPerHour += b.foodPerHourBase * lvl * Math.pow(b.foodPerHourFactor, lvl - 1) * ecoSpeed;
    }
  }
  return Math.floor(foodPerHour * (1 + Math.max(0, growthBuffBonus)));
}

export function getLifeformFoodConsumptionPerHour(lf: LifeformPlanetState): number {
  // Balanced so sustainable population scales smoothly with food farms
  return Math.floor(lf.population * 0.12);
}

export function getLifeformEnergyUsed(lf: LifeformPlanetState): number {
  const catalog = LIFEFORMS_CATALOG[lf.race];
  let energy = 0;
  for (const b of catalog.buildings) {
    const lvl = lf.buildings[b.id] ?? 0;
    if (lvl > 0 && b.energyBase) {
      energy += Math.floor(b.energyBase * lvl * Math.pow(1.1, lvl - 1));
    }
  }
  return energy;
}

export function getLifeformBonuses(planet: Planet): LifeformBonuses {
  const bonuses: LifeformBonuses = {
    metal: 0,
    crystal: 0,
    deuterium: 0,
    energy: 0,
    combat: 0,
    fleetSpeed: 0,
    fuelReduction: 0,
    expedition: 0,
    researchSpeed: 0,
    shipyardSpeed: 0,
    cargo: 0,
    populationGrowth: 0,
  };

  const lf = planet.lifeform;
  if (!lf) return bonuses;

  const applyBonus = (key: string | undefined, amount: number) => {
    switch (key) {
      case 'metalProd':
        bonuses.metal += amount;
        break;
      case 'crystalProd':
        bonuses.crystal += amount;
        break;
      case 'deutProd':
        bonuses.deuterium += amount;
        break;
      case 'energyProd':
        bonuses.energy += amount;
        break;
      case 'combatPower':
        bonuses.combat += amount;
        break;
      case 'fleetSpeed':
        bonuses.fleetSpeed += amount;
        break;
      case 'fuelReduction':
        bonuses.fuelReduction += amount;
        break;
      case 'expeditionBonus':
        bonuses.expedition += amount;
        break;
      case 'researchSpeed':
        bonuses.researchSpeed += amount;
        break;
      case 'shipyardSpeed':
        bonuses.shipyardSpeed += amount;
        break;
      case 'cargoBonus':
        bonuses.cargo += amount;
        break;
      case 'populationGrowth':
        bonuses.populationGrowth += amount;
        break;
      default:
        break;
    }
  };

  const catalog = LIFEFORMS_CATALOG[lf.race];
  for (const b of catalog.buildings) {
    const lvl = lf.buildings[b.id] ?? 0;
    if (lvl > 0 && b.bonusKey && b.bonusPerLevel) {
      applyBonus(b.bonusKey, lvl * b.bonusPerLevel);
    }
  }

  for (const slotEntry of Object.values(lf.techSlots)) {
    if (!slotEntry || slotEntry.level <= 0) continue;
    const def = getLifeformTechDef(lf.race, slotEntry.techId);
    if (def) {
      applyBonus(def.bonusKey, slotEntry.level * def.bonusPerLevel);
    }
  }

  // Clamp fuel reduction to max 50%
  bonuses.fuelReduction = Math.min(0.5, bonuses.fuelReduction);
  return bonuses;
}

export function getLifeformPopulationGrowthPerHour(
  planet: Planet,
  ecoSpeed: number,
  growthBuffBonus = 0,
): number {
  const lf = planet.lifeform;
  if (!lf) return 0;
  const cap = getLifeformPopulationCap(lf);
  if (lf.population >= cap) return 0;

  const foodProd = getLifeformFoodPerHour(lf, ecoSpeed, growthBuffBonus);
  const foodUse = getLifeformFoodConsumptionPerHour(lf);
  const netFood = foodProd - foodUse;
  if (netFood <= 0 && lf.food <= 0) {
    return -Math.max(10, Math.floor(lf.population * 0.03));
  }

  const bonuses = getLifeformBonuses(planet);
  const baseRate = Math.max(40, cap * 0.08) * ecoSpeed;
  return Math.floor(baseRate * (1 + bonuses.populationGrowth + Math.max(0, growthBuffBonus)));
}

export function tickLifeformPlanet(
  planet: Planet,
  elapsedHours: number,
  ecoSpeed: number,
  growthBuffBonus = 0,
): void {
  if (!planet.lifeform || elapsedHours <= 0) return;
  const lf = planet.lifeform;

  const cap = getLifeformPopulationCap(lf);
  const foodCap = Math.max(5000, cap * 4);
  const foodProd = getLifeformFoodPerHour(lf, ecoSpeed, growthBuffBonus);
  const foodUse = getLifeformFoodConsumptionPerHour(lf);

  const deltaFood = (foodProd - foodUse) * elapsedHours;
  lf.food = Math.max(0, Math.min(foodCap, lf.food + deltaFood));

  const growthPerHour = getLifeformPopulationGrowthPerHour(planet, ecoSpeed, growthBuffBonus);
  const nextPop = lf.population + growthPerHour * elapsedHours;
  lf.population = Math.max(50, Math.min(cap, Math.floor(nextPop)));
}

export function meetsLifeformBuildingRequirements(planet: Planet, def: LifeformBuildingDef): boolean {
  const lf = planet.lifeform;
  if (!lf || lf.race !== def.race) return false;
  if (!def.requires) return true;
  for (const [reqId, reqLvl] of Object.entries(def.requires)) {
    if ((lf.buildings[reqId] ?? 0) < reqLvl) return false;
  }
  return true;
}

export function canUnlockLifeformTech(planet: Planet, def: LifeformTechDef): boolean {
  const lf = planet.lifeform;
  if (!lf || lf.race !== def.race) return false;
  return lf.population >= def.popRequired;
}

export function switchPlanetLifeformRace(
  planet: Planet,
  newRace: LifeformRace
): { ok: boolean; error?: string } {
  if (planet.lifeform?.race === newRace) {
    return { ok: false, error: 'Hành tinh này đã sử dụng chủng tộc đó.' };
  }
  const hasQueuedLf = planet.buildingQueue.some((q) => q.itemType === 'lifeformBuilding');
  if (hasQueuedLf) {
    return { ok: false, error: 'Hãy hoàn thành hoặc hủy công trình Chủng tộc đang xây trước khi chuyển đổi.' };
  }

  planet.lifeform = createInitialLifeformState(newRace);
  return { ok: true };
}

export function getLifeformBuildingLevel(planet: Planet, buildingId: string): number {
  return planet.lifeform?.buildings[buildingId] ?? 0;
}

export function getLifeformTechLevel(planet: Planet, techId: string): number {
  const lf = planet.lifeform;
  if (!lf) return 0;
  const def = getLifeformTechDef(lf.race, techId);
  if (!def) return 0;
  const entry = lf.techSlots[def.slot];
  if (!entry || entry.techId !== techId) return 0;
  return entry.level;
}

export function getLifeformSummaryStats(planet: Planet, ecoSpeed: number) {
  const lf = planet.lifeform;
  if (!lf) {
    return {
      popCap: 0,
      foodPerHour: 0,
      foodConsumedPerHour: 0,
      popGrowthPerHour: 0,
      bonuses: getLifeformBonuses(planet),
    };
  }
  return {
    popCap: getLifeformPopulationCap(lf),
    foodPerHour: getLifeformFoodPerHour(lf, ecoSpeed),
    foodConsumedPerHour: getLifeformFoodConsumptionPerHour(lf),
    popGrowthPerHour: getLifeformPopulationGrowthPerHour(planet, ecoSpeed),
    bonuses: getLifeformBonuses(planet),
  };
}

export function getEffectiveLifeformBuildingCost(
  def: LifeformBuildingDef,
  nextLevel: number,
  player?: Player,
  planet?: Planet,
  now: number = Date.now(),
): Resources {
  const base = getLifeformBuildingCost(def, nextLevel);
  const discount = getRaceOfficerBonus(player, planet, 'humanEnvoy', 0.1, now);
  if (discount <= 0) return base;
  const mult = Math.max(0.5, 1 - discount);
  return {
    metal: Math.floor(base.metal * mult),
    crystal: Math.floor(base.crystal * mult),
    deuterium: Math.floor(base.deuterium * mult),
  };
}

export function getRaceSkillCooldownMs(
  player: Player | undefined,
  race: LifeformRace,
  now: number = Date.now(),
): number {
  const base = LIFEFORMS_CATALOG[race].activeSkill.cooldownMs;
  const councilMult = hasFullRaceCouncil(player, now) ? 0.8 : 1;
  return Math.floor(base * councilMult);
}

export function activateRaceSkill(
  state: GameState,
  planetId: string,
  now: number,
): {
  ok: boolean;
  error?: string;
  activeUntil?: number;
  cooldownUntil?: number;
  skillName?: string;
} {
  const planet = state.planets[planetId];
  if (!planet || planet.coords.isMoon || !planet.lifeform) {
    return { ok: false, error: 'Hành tinh chưa kích hoạt Chủng tộc (Lifeforms).' };
  }
  const player = state.players[planet.ownerId];
  if (!player) {
    return { ok: false, error: 'Không tìm thấy người chơi.' };
  }

  const lf = planet.lifeform;
  const skillDef = LIFEFORMS_CATALOG[lf.race].activeSkill;
  const existing = lf.activeSkill;

  if (existing && existing.cooldownUntil > now) {
    const remMin = Math.ceil((existing.cooldownUntil - now) / 60_000);
    return {
      ok: false,
      error: `${skillDef.nameVi} đang hồi chiêu (còn ~${remMin} phút).`,
    };
  }

  const cooldownMs = getRaceSkillCooldownMs(player, lf.race, now);
  const activeUntil = now + skillDef.durationMs;
  const cooldownUntil = now + cooldownMs;

  lf.activeSkill = {
    race: lf.race,
    activeUntil,
    cooldownUntil,
  };

  return {
    ok: true,
    activeUntil,
    cooldownUntil,
    skillName: skillDef.nameVi,
  };
}

export { getLifeformBuildingDef, getLifeformTechDef, isRaceSkillActiveOnPlanet };
