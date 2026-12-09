import { BUILDINGS, CHARACTER_CLASSES, RESEARCHES, SHIPS } from '../data/coreCatalog';
import { ALL_OFFICER_IDS, OFFICERS, RACE_OFFICER_IDS } from '../data/shopCatalog';
import type {
  ActivePlayerBuff,
  BuildingId,
  Coordinates,
  LifeformRace,
  OfficerId,
  Planet,
  Player,
  ResearchId,
  Resources,
  ShipId,
  ShipMap,
} from '../types/game';

export function isOfficerActive(
  player: Player | undefined,
  officerId: OfficerId,
  now: number = Date.now(),
): boolean {
  if (!player?.officers) return false;
  return (player.officers[officerId] ?? 0) > now;
}

export function hasFullCommandStaff(
  player: Player | undefined,
  now: number = Date.now(),
): boolean {
  if (!player?.officers) return false;
  return ALL_OFFICER_IDS.every((id) => (player.officers?.[id] ?? 0) > now);
}

export function hasFullRaceCouncil(
  player: Player | undefined,
  now: number = Date.now(),
): boolean {
  if (!player?.officers) return false;
  return RACE_OFFICER_IDS.every((id) => (player.officers?.[id] ?? 0) > now);
}

export function hasRaceOfficerSynergy(
  planet: Planet | undefined,
  officerId: OfficerId,
): boolean {
  const officerRace = OFFICERS[officerId]?.race;
  if (!officerRace) return false;
  return planet?.lifeform?.race === officerRace;
}

export function getRaceOfficerSynergyMult(
  planet: Planet | undefined,
  officerId: OfficerId,
): number {
  return hasRaceOfficerSynergy(planet, officerId) ? 1.25 : 1;
}

export function getRaceOfficerBonus(
  player: Player | undefined,
  planet: Planet | undefined,
  officerId: OfficerId,
  baseValue: number,
  now: number = Date.now(),
): number {
  if (!isOfficerActive(player, officerId, now)) return 0;
  return baseValue * getRaceOfficerSynergyMult(planet, officerId);
}

export function isRaceSkillActiveOnPlanet(
  planet: Planet | undefined,
  race: LifeformRace,
  now: number = Date.now(),
): boolean {
  const skill = planet?.lifeform?.activeSkill;
  if (!skill) return false;
  return planet?.lifeform?.race === race && skill.race === race && skill.activeUntil > now;
}

export function getActiveBoosterBonus(
  planet: Planet | undefined,
  stat: 'metal' | 'crystal' | 'deuterium' | 'energy',
  now: number = Date.now(),
): number {
  if (!planet?.activeBoosters || planet.activeBoosters.length === 0) return 0;
  let total = 0;
  for (const b of planet.activeBoosters) {
    if (b.stat === stat && b.expiresAt > now) {
      total += b.bonus;
    }
  }
  return total;
}

export function getActivePlayerBuffValue(
  player: Player | undefined,
  kind: ActivePlayerBuff['kind'],
  now: number = Date.now(),
): number {
  if (!player?.activeBuffs || player.activeBuffs.length === 0) return 0;
  let total = 0;
  for (const b of player.activeBuffs) {
    if (b.kind === kind && b.expiresAt > now) {
      total += b.value;
    }
  }
  return total;
}

export function getMoraleProdModifier(morale?: number): number {
  if (morale === undefined) return 0;
  if (morale >= 85) return 0.1;
  if (morale >= 55) return 0;
  if (morale >= 30) return -0.15;
  return -0.3;
}

const COMBAT_SPEED_CLASS_SHIPS: ReadonlySet<ShipId> = new Set<ShipId>([
  'lightFighter',
  'heavyFighter',
  'cruiser',
  'battleship',
  'battlecruiser',
  'bomber',
  'destroyer',
  'reaper',
  'pathfinder',
  'aegisFrigate',
  'magmaBastion',
  'swarmDrone',
  'apexDreadnought',
  'voidStalker',
  'psionicLeviathan',
]);

export function getBuildingCost(id: BuildingId, level: number): Resources {
  if (level <= 0) {
    return { metal: 0, crystal: 0, deuterium: 0 };
  }
  const def = BUILDINGS[id];
  const mult = Math.pow(def.factor, level - 1);
  return {
    metal: Math.floor(def.baseCost.metal * mult),
    crystal: Math.floor(def.baseCost.crystal * mult),
    deuterium: Math.floor(def.baseCost.deuterium * mult),
  };
}

export function getResearchCost(id: ResearchId, level: number): Resources {
  if (level <= 0) {
    return { metal: 0, crystal: 0, deuterium: 0 };
  }
  const def = RESEARCHES[id];
  const mult = Math.pow(def.factor, level - 1);
  return {
    metal: Math.floor(def.baseCost.metal * mult),
    crystal: Math.floor(def.baseCost.crystal * mult),
    deuterium: Math.floor(def.baseCost.deuterium * mult),
  };
}

export function getProductionPerHour(
  planet: Planet,
  player: Player,
  ecoSpeed: number,
  lifeformBonuses?: {
    metal?: number;
    crystal?: number;
    deuterium?: number;
    energy?: number;
  },
  now: number = Date.now(),
  empireBonuses?: {
    tradeProdBonus?: number;
    allianceMcBonus?: number;
  },
): {
  metal: number;
  crystal: number;
  deuterium: number;
  energyProduced: number;
  energyUsed: number;
  energyFactor: number;
} {
  const speed = Math.max(1, ecoSpeed);
  const metalLevel = planet.buildings.metalMine ?? 0;
  const crystalLevel = planet.buildings.crystalMine ?? 0;
  const deutLevel = planet.buildings.deuteriumSynthesizer ?? 0;
  const solarLevel = planet.buildings.solarPlant ?? 0;
  const fusionLevel = planet.buildings.fusionReactor ?? 0;
  const solarSatellites = planet.ships.solarSatellite ?? 0;
  const crawlersOwned = planet.ships.crawler ?? 0;
  const drillersOwned = planet.ships.seismicDriller ?? 0;

  const energyTech = player.research.energyTech ?? 0;
  const plasmaTech = player.research.plasmaTech ?? 0;
  const classDef = CHARACTER_CLASSES[player.characterClass];

  // VIP Officer, Race Officer, Synergy, Council & Planet Booster bonuses
  const engineerBonus = isOfficerActive(player, 'engineer', now) ? 0.1 : 0;
  const hasGeo = isOfficerActive(player, 'geologist', now);
  const geologistBonus = hasGeo ? (hasFullCommandStaff(player, now) ? 0.12 : 0.1) : 0;
  const forgemasterMcBonus = getRaceOfficerBonus(player, planet, 'rocktalForgemaster', 0.12, now);
  const forgemasterCapBonus = getRaceOfficerBonus(player, planet, 'rocktalForgemaster', 0.15, now);
  const raceCouncilMineBonus = hasFullRaceCouncil(player, now) ? 0.05 : 0;
  const rocktalSkillProdBonus = isRaceSkillActiveOnPlanet(planet, 'rocktal', now) ? 0.35 : 0;

  const metalBooster = getActiveBoosterBonus(planet, 'metal', now);
  const crystalBooster = getActiveBoosterBonus(planet, 'crystal', now);
  const deutBooster = getActiveBoosterBonus(planet, 'deuterium', now);
  const energyBooster = getActiveBoosterBonus(planet, 'energy', now);

  const avgTemp = (planet.tempMin + planet.tempMax) / 2;

  // Energy production (Solar Plant + Fusion Reactor + Temperature-aware Solar Satellites)
  const solarEnergy = solarLevel > 0 ? Math.floor(20 * solarLevel * Math.pow(1.1, solarLevel)) : 0;
  const fusionEnergy =
    fusionLevel > 0
      ? Math.floor(30 * fusionLevel * Math.pow(1.05 + energyTech * 0.01, fusionLevel))
      : 0;
  const satEnergyPerUnit = Math.max(1, Math.floor((avgTemp + 160) / 6));
  const satEnergy = solarSatellites > 0 ? solarSatellites * satEnergyPerUnit : 0;

  const baseEnergyProduced = solarEnergy + fusionEnergy + satEnergy;
  const energyProduced = Math.floor(
    baseEnergyProduced *
      (1 + classDef.energyBonus + engineerBonus + energyBooster + (lifeformBonuses?.energy ?? 0)),
  );

  // Energy consumption
  const metalEnergyUsed =
    metalLevel > 0 ? Math.ceil(10 * metalLevel * Math.pow(1.1, metalLevel)) : 0;
  const crystalEnergyUsed =
    crystalLevel > 0 ? Math.ceil(10 * crystalLevel * Math.pow(1.1, crystalLevel)) : 0;
  const deutEnergyUsed = deutLevel > 0 ? Math.ceil(20 * deutLevel * Math.pow(1.1, deutLevel)) : 0;

  const maxActiveCrawlers = (metalLevel + crystalLevel + deutLevel) * 8;
  const activeCrawlers = Math.min(crawlersOwned, maxActiveCrawlers);
  const crawlerEnergyUsed = activeCrawlers * 50;

  const maxActiveDrillers = (metalLevel + crystalLevel + deutLevel) * 8;
  const activeDrillers = Math.min(drillersOwned, maxActiveDrillers);
  const drillerEnergyUsed = activeDrillers * 250;

  const energyUsed =
    metalEnergyUsed + crystalEnergyUsed + deutEnergyUsed + crawlerEnergyUsed + drillerEnergyUsed;
  const energyFactor = energyUsed <= 0 ? 1 : Math.min(1, Math.max(0, energyProduced / energyUsed));

  // Crawler (0.02%/unit, 0.03% Collector) + Seismic Driller (0.5%/unit M/C); combined cap +50% (+65% with Rock'tal Forgemaster, +68.75% with synergy)
  const crawlerRate = player.characterClass === 'collector' ? 0.0003 : 0.0002;
  const drillerRate = 0.005;
  const mineUnitCap = 0.5 + forgemasterCapBonus;
  const rawCrawlerBonus = activeCrawlers * crawlerRate;
  const rawDrillerBonus = activeDrillers * drillerRate;
  const mcMineUnitBonus = Math.min(mineUnitCap, rawCrawlerBonus + rawDrillerBonus);
  const deutMineUnitBonus = Math.min(mineUnitCap, rawCrawlerBonus);

  // Base mine hourly production before bonuses
  const metalMineBase =
    metalLevel > 0 ? 30 * metalLevel * Math.pow(1.1, metalLevel) * speed : 0;
  const crystalMineBase =
    crystalLevel > 0 ? 20 * crystalLevel * Math.pow(1.1, crystalLevel) * speed : 0;

  // Classic temperature-aware Deuterium formula: 10 * L * 1.1^L * (1.36 - 0.004 * avgTemp) * ecoSpeed
  const tempMultiplier = Math.max(0.1, 1.36 - 0.004 * avgTemp);
  const deutMineBase =
    deutLevel > 0 ? 10 * deutLevel * Math.pow(1.1, deutLevel) * tempMultiplier * speed : 0;

  // Fusion Reactor deuterium consumption per hour
  const fusionDeutConsumption =
    fusionLevel > 0 ? Math.floor(10 * fusionLevel * Math.pow(1.1, fusionLevel) * speed) : 0;

  // Base natural planet income (unaffected by energy factor; moons have 0 natural production)
  const baseMetalIncome = planet.coords.isMoon ? 0 : 30 * speed;
  const baseCrystalIncome = planet.coords.isMoon ? 0 : 15 * speed;

  const moraleMod = getMoraleProdModifier(player.morale);
  const tradeProdBonus = Math.max(0, empireBonuses?.tradeProdBonus ?? 0);
  const allianceMcBonus = Math.max(0, empireBonuses?.allianceMcBonus ?? 0);

  const metalBonus = Math.max(
    0.25,
    1 +
      plasmaTech * 0.01 +
      classDef.mineBonus +
      geologistBonus +
      forgemasterMcBonus +
      raceCouncilMineBonus +
      rocktalSkillProdBonus +
      metalBooster +
      mcMineUnitBonus +
      moraleMod +
      tradeProdBonus +
      allianceMcBonus +
      (lifeformBonuses?.metal ?? 0),
  );
  const crystalBonus = Math.max(
    0.25,
    1 +
      plasmaTech * 0.0066 +
      classDef.mineBonus +
      geologistBonus +
      forgemasterMcBonus +
      raceCouncilMineBonus +
      rocktalSkillProdBonus +
      crystalBooster +
      mcMineUnitBonus +
      moraleMod +
      tradeProdBonus +
      allianceMcBonus +
      (lifeformBonuses?.crystal ?? 0),
  );
  const deutBonus = Math.max(
    0.25,
    1 +
      plasmaTech * 0.0033 +
      classDef.mineBonus +
      geologistBonus +
      raceCouncilMineBonus +
      rocktalSkillProdBonus +
      deutBooster +
      deutMineUnitBonus +
      moraleMod +
      tradeProdBonus +
      (lifeformBonuses?.deuterium ?? 0),
  );

  const metal = Math.floor(baseMetalIncome + metalMineBase * energyFactor * metalBonus);
  const crystal = Math.floor(baseCrystalIncome + crystalMineBase * energyFactor * crystalBonus);
  const deuterium = Math.floor(deutMineBase * energyFactor * deutBonus - fusionDeutConsumption);

  return {
    metal,
    crystal,
    deuterium,
    energyProduced,
    energyUsed,
    energyFactor,
  };
}

function storageCapacityForLevel(level: number): number {
  const safeLevel = Math.max(0, Math.floor(level));
  return 5000 * Math.floor(2.5 * Math.exp((20 * safeLevel) / 33));
}

export function getStorageCapacity(planet: Planet): Resources {
  return {
    metal: storageCapacityForLevel(planet.buildings.metalStorage ?? 0),
    crystal: storageCapacityForLevel(planet.buildings.crystalStorage ?? 0),
    deuterium: storageCapacityForLevel(planet.buildings.deuteriumTank ?? 0),
  };
}

export function getBuildTimeMs(
  cost: Resources,
  roboticsLevel: number,
  naniteLevel: number,
  ecoSpeed: number,
  planet?: Planet,
  now: number = Date.now(),
): number {
  const denominator =
    2500 * (1 + Math.max(0, roboticsLevel)) * Math.pow(2, Math.max(0, naniteLevel)) * Math.max(1, ecoSpeed);
  const hours = (cost.metal + cost.crystal) / denominator;
  const humansSkillSpeed = isRaceSkillActiveOnPlanet(planet, 'humans', now) ? 1.25 : 1;
  return Math.max(1000, Math.floor((hours * 3600 * 1000) / humansSkillSpeed));
}

export function getResearchTimeMs(
  cost: Resources,
  labLevel: number,
  researchSpeed: number,
  player?: Player,
  now: number = Date.now(),
  planet?: Planet,
  allianceTimeReduction = 0,
  extraSpeedBonus = 0,
): number {
  const denominator = 1000 * (1 + Math.max(0, labLevel)) * Math.max(1, researchSpeed);
  const hours = (cost.metal + cost.crystal) / denominator;
  const technocratMult = player && isOfficerActive(player, 'technocrat', now) ? 0.75 : 1;
  const allianceMult = Math.max(0.5, 1 - Math.max(0, Math.min(0.4, allianceTimeReduction)));
  const humansSkillSpeed = isRaceSkillActiveOnPlanet(planet, 'humans', now) ? 1.25 : 1;
  const totalSpeedMult = humansSkillSpeed * (1 + Math.max(0, extraSpeedBonus));
  return Math.max(
    1000,
    Math.floor((hours * 3600 * 1000 * technocratMult * allianceMult) / totalSpeedMult),
  );
}

export function getShipyardUnitTimeMs(
  cost: Resources,
  shipyardLevel: number,
  naniteLevel: number,
  ecoSpeed: number,
  player?: Player,
  planet?: Planet,
  now: number = Date.now(),
  extraShipyardSpeedBonus = 0,
): number {
  const denominator =
    2500 * (1 + Math.max(0, shipyardLevel)) * Math.pow(2, Math.max(0, naniteLevel)) * Math.max(1, ecoSpeed);
  const hours = (cost.metal + cost.crystal) / denominator;
  const overlordSpeedBonus = getRaceOfficerBonus(player, planet, 'mechaOverlord', 0.1, now);
  const mechasSkillMult = isRaceSkillActiveOnPlanet(planet, 'mechas', now) ? 0.8 : 1;
  return Math.max(
    1000,
    Math.floor(
      (hours * 3600 * 1000 * mechasSkillMult) /
        (1 + overlordSpeedBonus + Math.max(0, extraShipyardSpeedBonus)),
    ),
  );
}

export function getFleetDistance(origin: Coordinates, target: Coordinates): number {
  if (origin.galaxy !== target.galaxy) {
    return 20000 * Math.abs(origin.galaxy - target.galaxy);
  }
  if (origin.system !== target.system) {
    return 2700 + 95 * Math.abs(origin.system - target.system);
  }
  if (origin.position !== target.position) {
    return 1000 + 5 * Math.abs(origin.position - target.position);
  }
  return 5;
}

export function getEffectiveShipSpeed(
  shipId: ShipId,
  player: Player,
  extraSpeedBonus = 0,
): number {
  const ship = SHIPS[shipId];
  if (ship.speed <= 0) {
    return 0;
  }

  const combustion = player.research.combustionDrive ?? 0;
  const impulse = player.research.impulseDrive ?? 0;
  const hyperspace = player.research.hyperspaceDrive ?? 0;

  let baseSpeed = ship.speed;
  let drive: 'combustion' | 'impulse' | 'hyperspace' = ship.drive;

  // Classic OGame drive upgrades
  if (shipId === 'smallCargo' && impulse >= 5) {
    baseSpeed = 10000;
    drive = 'impulse';
  } else if (shipId === 'bomber' && hyperspace >= 8) {
    baseSpeed = 5000;
    drive = 'hyperspace';
  } else if (shipId === 'recycler') {
    if (hyperspace >= 15) {
      baseSpeed = 6000;
      drive = 'hyperspace';
    } else if (impulse >= 17) {
      baseSpeed = 4000;
      drive = 'impulse';
    }
  }

  let driveBonus = 0;
  if (drive === 'combustion') {
    driveBonus = combustion * 0.1;
  } else if (drive === 'impulse') {
    driveBonus = impulse * 0.2;
  } else {
    driveBonus = hyperspace * 0.3;
  }

  const classBonus = COMBAT_SPEED_CLASS_SHIPS.has(shipId)
    ? CHARACTER_CLASSES[player.characterClass].combatSpeedBonus
    : 0;

  return Math.floor(baseSpeed * (1 + driveBonus + classBonus + Math.max(0, extraSpeedBonus)));
}

export function getFleetDurationMs(
  ships: ShipMap,
  player: Player,
  origin: Coordinates,
  target: Coordinates,
  fleetSpeed: number,
  speedPercent = 100,
  originPlanet?: Planet,
  now: number = Date.now(),
  extraSpeedBonus = 0,
): number {
  let minSpeed = Number.POSITIVE_INFINITY;
  const mechasSkillSpeedBonus = isRaceSkillActiveOnPlanet(originPlanet, 'mechas', now) ? 0.15 : 0;
  const totalExtraSpeed = Math.max(0, extraSpeedBonus) + mechasSkillSpeedBonus;

  for (const [id, count] of Object.entries(ships) as [ShipId, number | undefined][]) {
    if (!count || count <= 0) continue;
    const speed = getEffectiveShipSpeed(id, player, totalExtraSpeed);
    if (speed > 0 && speed < minSpeed) {
      minSpeed = speed;
    }
  }

  if (!Number.isFinite(minSpeed) || minSpeed <= 0) {
    return 0;
  }

  const distance = getFleetDistance(origin, target);
  const pct = Math.max(10, Math.min(100, speedPercent));
  const safeFleetSpeed = Math.max(0.1, fleetSpeed);

  const baseSeconds = Math.max(
    1,
    Math.round((10 + (35000 / pct) * Math.sqrt((distance * 10) / minSpeed)) / safeFleetSpeed),
  );
  const hyperdriveDiscount = Math.min(0.5, getActivePlayerBuffValue(player, 'hyperdrive', now));
  const seconds = Math.max(1, Math.round(baseSeconds * (1 - hyperdriveDiscount)));

  return seconds * 1000;
}

export function getEffectiveFuelFactor(
  player: Player | undefined,
  originPlanet: Planet | undefined,
  lifeformFuelReduction = 0,
  now: number = Date.now(),
  extraFuelReduction = 0,
): number {
  const lfMult = Math.max(0.5, 1 - Math.max(0, Math.min(0.5, lifeformFuelReduction)));
  const oracleReduction = getRaceOfficerBonus(player, originPlanet, 'kaeleshOracle', 0.15, now);
  const oracleMult = Math.max(0.5, 1 - oracleReduction);
  const kaeleshSkillMult = isRaceSkillActiveOnPlanet(originPlanet, 'kaelesh', now) ? 0.6 : 1;
  const hyperdriveDiscount = Math.min(0.5, getActivePlayerBuffValue(player, 'hyperdrive', now));
  const hyperdriveMult = 1 - hyperdriveDiscount;
  const allianceFuelMult = Math.max(0.5, 1 - Math.max(0, Math.min(0.4, extraFuelReduction)));
  return Math.max(
    0.1,
    lfMult * oracleMult * kaeleshSkillMult * hyperdriveMult * allianceFuelMult,
  );
}

export function getFleetFuelCost(
  ships: ShipMap,
  distance: number,
  durationSeconds: number,
  fuelFactor = 1,
): number {
  const safeDuration = Math.max(1, durationSeconds - 10);
  let totalFuel = 0;
  let hasFuelShip = false;

  for (const [id, count] of Object.entries(ships) as [ShipId, number | undefined][]) {
    if (!count || count <= 0) continue;
    const ship = SHIPS[id];
    if (ship.fuel <= 0 || ship.speed <= 0) continue;

    hasFuelShip = true;
    const speedValue = Math.min(
      10,
      (3500 / safeDuration) * Math.sqrt((Math.max(1, distance) * 10) / ship.speed),
    );
    const consumption =
      ship.fuel * count * (Math.max(1, distance) / 35000) * Math.pow(speedValue / 10 + 1, 2);
    totalFuel += consumption;
  }

  if (!hasFuelShip) {
    return 0;
  }

  return Math.max(1, Math.round(1 + totalFuel * Math.max(0, fuelFactor)));
}

export function getFleetCargoCapacity(
  ships: ShipMap,
  player: Player,
  originPlanet?: Planet,
  now: number = Date.now(),
  lifeformCargoBonus = 0,
): number {
  let baseCargo = 0;

  for (const [id, count] of Object.entries(ships) as [ShipId, number | undefined][]) {
    if (!count || count <= 0) continue;
    baseCargo += SHIPS[id].cargo * count;
  }

  const hyperspaceTech = player.research.hyperspaceTech ?? 0;
  const classCargoBonus = CHARACTER_CLASSES[player.characterClass].cargoBonus;
  const envoyCargoBonus = getRaceOfficerBonus(player, originPlanet, 'humanEnvoy', 0.15, now);
  const humansSkillCargoBonus = isRaceSkillActiveOnPlanet(originPlanet, 'humans', now) ? 0.2 : 0;

  return Math.floor(
    baseCargo *
      (1 +
        hyperspaceTech * 0.05 +
        classCargoBonus +
        envoyCargoBonus +
        humansSkillCargoBonus +
        Math.max(0, lifeformCargoBonus)),
  );
}

export function canAfford(available: Resources, cost: Resources): boolean {
  return (
    available.metal >= cost.metal &&
    available.crystal >= cost.crystal &&
    available.deuterium >= cost.deuterium
  );
}

export function meetsRequirements(
  requires: Partial<Record<BuildingId | ResearchId, number>> | undefined,
  planet: Planet,
  player: Player,
): boolean {
  if (!requires) {
    return true;
  }

  for (const [reqId, reqLevel] of Object.entries(requires) as [
    BuildingId | ResearchId,
    number | undefined,
  ][]) {
    if (reqLevel === undefined || reqLevel <= 0) continue;

    if (reqId in BUILDINGS) {
      const current = planet.buildings[reqId as BuildingId] ?? 0;
      if (current < reqLevel) return false;
    } else {
      const current = player.research[reqId as ResearchId] ?? 0;
      if (current < reqLevel) return false;
    }
  }

  return true;
}
