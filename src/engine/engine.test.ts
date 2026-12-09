import { describe, expect, it } from 'vitest';
import { executeDiplomacyAction } from '../ai/diplomacy';
import {
  BUILDINGS,
  CHARACTER_CLASSES,
  DEFENSES,
  RACE_DEFENSE_DOCTRINES,
  RESEARCHES,
  SHIPS,
  getRaceDefenseStats,
} from '../data/coreCatalog';
import { LIFEFORMS_CATALOG, RACE_SKILL_COOLDOWN_MS } from '../data/lifeformsCatalog';
import { OFFICERS_CATALOG, RACE_OFFICER_IDS } from '../data/shopCatalog';
import type { GameState, Planet, Player } from '../types/game';
import { simulateCombat } from './combat';
import {
  canBuildDefenseOnPlanet,
  canBuildShipOnPlanet,
  createNewUniverse,
  getEffectiveMaxFields,
  getMaxBuildingQueue,
  isBuildingAllowedOnPlanet,
  startBuildingUpgrade,
  startLifeformBuildingUpgrade,
  startResearchUpgrade,
  startShipyardBuild,
} from './economy';
import {
  createMoonForPlanet,
  dispatchFleet,
  getMaxFleetSlots,
  getPhalanxRange,
  resolveDueFleets,
  scanPhalanx,
  useJumpGate,
} from './fleet';
import {
  activateRaceSkill,
  createInitialLifeformState,
  getEffectiveLifeformBuildingCost,
  getRaceSkillCooldownMs,
} from './lifeforms';
import {
  activateShopItem,
  buyShopItem,
  claimDailyDarkMatter,
  grantSandboxDarkMatter,
  hasFullCommandStaff,
  hasFullRaceCouncil,
  hasRaceOfficerSynergy,
  hireOfficer,
  isOfficerActive,
} from './shop';
import {
  ensureEconomyHub,
  getAllianceSynergies,
  getEmpireEconomySummary,
  getEmpireProductionBonuses,
  getMinNextAuctionBid,
  getMoraleTier,
  placeAuctionBid,
  tickEconomyHub,
  toggleTradeAgreement,
} from './economyHub';
import {
  canAfford,
  getBuildTimeMs,
  getBuildingCost,
  getEffectiveFuelFactor,
  getFleetCargoCapacity,
  getFleetDistance,
  getFleetDurationMs,
  getFleetFuelCost,
  getProductionPerHour,
  getResearchCost,
  getResearchTimeMs,
  getShipyardUnitTimeMs,
  getStorageCapacity,
  isRaceSkillActiveOnPlanet,
  meetsRequirements,
} from './formulas';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1',
    name: 'Commander',
    isBot: false,
    characterClass: 'collector',
    primaryRace: 'humans',
    research: {},
    researchQueue: null,
    points: { economy: 0, research: 0, military: 0, total: 0 },
    relations: {},
    ...overrides,
  };
}

function makePlanet(overrides: Partial<Planet> = {}): Planet {
  return {
    id: 'pl1',
    ownerId: 'p1',
    name: 'Homeworld',
    coords: { galaxy: 1, system: 10, position: 7 },
    fieldsMax: 200,
    tempMin: 10,
    tempMax: 50,
    resources: { metal: 100000, crystal: 100000, deuterium: 100000 },
    energyProduced: 0,
    energyUsed: 0,
    buildings: {},
    ships: {},
    defenses: {},
    buildingQueue: [],
    shipyardQueue: [],
    debris: { metal: 0, crystal: 0 },
    hasMoon: false,
    lastUpdated: 0,
    ...overrides,
  };
}

function makeState(players: Player[], planets: Planet[]): GameState {
  const playerMap: Record<string, Player> = {};
  for (const p of players) playerMap[p.id] = p;
  const planetMap: Record<string, Planet> = {};
  for (const pl of planets) planetMap[pl.id] = pl;

  return {
    version: '1.0.0',
    createdAt: 0,
    lastSavedAt: 0,
    paused: false,
    humanPlayerId: players[0]?.id ?? 'p1',
    settings: {
      name: 'Test Universe',
      ecoSpeed: 5,
      fleetSpeed: 2,
      researchSpeed: 10,
      debrisFactor: 0.5,
      galaxies: 2,
      systemsPerGalaxy: 50,
      pauseWhenClosed: false,
    },
    players: playerMap,
    planets: planetMap,
    fleets: [],
    alliances: {},
    pacts: [],
    messages: [],
  };
}

describe('Core Data Catalog', () => {
  it('contains all 19 buildings (incl. 3 moon buildings), 16 researches, 25 ships (17 classic + 8 race), 14 defenses (10 classic + 4 race), and 3 character classes', () => {
    expect(Object.keys(BUILDINGS)).toHaveLength(19);
    expect(BUILDINGS.lunarBase.moonOnly).toBe(true);
    expect(BUILDINGS.sensorPhalanx.moonOnly).toBe(true);
    expect(BUILDINGS.jumpGate.moonOnly).toBe(true);
    expect(Object.keys(RESEARCHES)).toHaveLength(16);
    expect(Object.keys(SHIPS)).toHaveLength(25);
    expect(Object.keys(DEFENSES)).toHaveLength(14);
    expect(Object.keys(CHARACTER_CLASSES)).toHaveLength(3);
  });

  it('includes accurate rapid fire entries and shield dome planet caps', () => {
    expect(SHIPS.cruiser.rapidFire?.lightFighter).toBe(6);
    expect(SHIPS.cruiser.rapidFire?.rocketLauncher).toBe(10);
    expect(SHIPS.battlecruiser.rapidFire?.battleship).toBe(7);
    expect(SHIPS.deathstar.rapidFire?.lightFighter).toBe(200);
    expect(DEFENSES.smallShieldDome.maxPerPlanet).toBe(1);
    expect(DEFENSES.largeShieldDome.maxPerPlanet).toBe(1);
  });
});

describe('Formulas', () => {
  it('calculates building and research costs accurately', () => {
    expect(getBuildingCost('metalMine', 0)).toEqual({ metal: 0, crystal: 0, deuterium: 0 });
    expect(getBuildingCost('metalMine', 1)).toEqual({ metal: 60, crystal: 15, deuterium: 0 });
    expect(getBuildingCost('metalMine', 2)).toEqual({ metal: 90, crystal: 22, deuterium: 0 });
    expect(getBuildingCost('crystalMine', 1)).toEqual({ metal: 48, crystal: 24, deuterium: 0 });

    expect(getResearchCost('weaponsTech', 1)).toEqual({ metal: 800, crystal: 200, deuterium: 0 });
    expect(getResearchCost('weaponsTech', 3)).toEqual({ metal: 3200, crystal: 800, deuterium: 0 });
  });

  it('calculates temperature-aware Deuterium and Solar Satellite production and energy factor', () => {
    const general = makePlayer({ characterClass: 'general' });
    const hotPlanet = makePlanet({
      tempMin: 180,
      tempMax: 220,
      buildings: { deuteriumSynthesizer: 10, solarPlant: 10 },
      ships: { solarSatellite: 10 },
    });
    const coldPlanet = makePlanet({
      tempMin: -130,
      tempMax: -90,
      buildings: { deuteriumSynthesizer: 10, solarPlant: 10 },
      ships: { solarSatellite: 10 },
    });

    const hotProd = getProductionPerHour(hotPlanet, general, 1);
    const coldProd = getProductionPerHour(coldPlanet, general, 1);

    // Hot planet produces much more Solar Satellite energy
    expect(hotProd.energyProduced).toBeGreaterThan(coldProd.energyProduced);
    // Cold planet produces significantly more Deuterium
    expect(coldProd.deuterium).toBeGreaterThan(hotProd.deuterium * 2);

    // Energy shortage scales mine output down via energyFactor
    const lowEnergyPlanet = makePlanet({
      buildings: { metalMine: 15, solarPlant: 1 },
    });
    const lowProd = getProductionPerHour(lowEnergyPlanet, general, 1);
    expect(lowProd.energyFactor).toBeGreaterThan(0);
    expect(lowProd.energyFactor).toBeLessThan(1);

    const fullEnergyPlanet = makePlanet({
      buildings: { metalMine: 15, solarPlant: 20 },
    });
    const fullProd = getProductionPerHour(fullEnergyPlanet, general, 1);
    expect(fullProd.energyFactor).toBe(1);
    expect(fullProd.metal).toBeGreaterThan(lowProd.metal);
  });

  it('applies Collector class, Plasma Tech, and Lifeform bonuses to production', () => {
    const basePlanet = makePlanet({
      buildings: { metalMine: 10, crystalMine: 10, solarPlant: 15 },
    });
    const general = makePlayer({ characterClass: 'general', research: { plasmaTech: 0 } });
    const collector = makePlayer({ characterClass: 'collector', research: { plasmaTech: 10 } });

    const genProd = getProductionPerHour(basePlanet, general, 2);
    const colProd = getProductionPerHour(basePlanet, collector, 2, { metal: 0.1, energy: 0.1 });

    expect(colProd.energyProduced).toBeGreaterThan(genProd.energyProduced);
    expect(colProd.metal).toBeGreaterThan(genProd.metal * 1.4);
    expect(colProd.crystal).toBeGreaterThan(genProd.crystal * 1.25);
  });

  it('calculates classic OGame storage capacity', () => {
    const p0 = makePlanet({ buildings: {} });
    expect(getStorageCapacity(p0)).toEqual({ metal: 10000, crystal: 10000, deuterium: 10000 });

    const p3 = makePlanet({
      buildings: { metalStorage: 1, crystalStorage: 2, deuteriumTank: 3 },
    });
    expect(getStorageCapacity(p3)).toEqual({ metal: 20000, crystal: 40000, deuterium: 75000 });
  });

  it('calculates build, research, and shipyard times with nanite and speed scaling', () => {
    const cost = { metal: 20000, crystal: 10000, deuterium: 0 };
    const t0 = getBuildTimeMs(cost, 0, 0, 1);
    const tNanite = getBuildTimeMs(cost, 0, 1, 1);
    const tFastEco = getBuildTimeMs(cost, 0, 0, 5);

    expect(tNanite).toBe(Math.floor(t0 / 2));
    expect(tFastEco).toBe(Math.floor(t0 / 5));

    const r0 = getResearchTimeMs(cost, 1, 1);
    const rFast = getResearchTimeMs(cost, 1, 10);
    expect(rFast).toBeLessThan(r0);

    const s0 = getShipyardUnitTimeMs(SHIPS.cruiser.cost, 5, 0, 1);
    const sNanite2 = getShipyardUnitTimeMs(SHIPS.cruiser.cost, 5, 2, 1);
    expect(sNanite2).toBe(Math.floor(s0 / 4));
  });

  it('calculates fleet distance, duration, fuel, cargo, affordability, and requirements', () => {
    const a = { galaxy: 1, system: 10, position: 5 };
    expect(getFleetDistance(a, { galaxy: 1, system: 10, position: 5 })).toBe(5);
    expect(getFleetDistance(a, { galaxy: 1, system: 10, position: 8 })).toBe(1015);
    expect(getFleetDistance(a, { galaxy: 1, system: 14, position: 5 })).toBe(2700 + 95 * 4);
    expect(getFleetDistance(a, { galaxy: 2, system: 10, position: 5 })).toBe(20000);

    const discoverer = makePlayer({ characterClass: 'discoverer', research: { combustionDrive: 5 } });
    const general = makePlayer({ characterClass: 'general', research: { combustionDrive: 5 } });

    const durDisc = getFleetDurationMs(
      { lightFighter: 10 },
      discoverer,
      a,
      { galaxy: 1, system: 12, position: 5 },
      1,
      100,
    );
    const durGen = getFleetDurationMs(
      { lightFighter: 10 },
      general,
      a,
      { galaxy: 1, system: 12, position: 5 },
      1,
      100,
    );
    // General has +100% combat ship speed -> noticeably faster
    expect(durGen).toBeLessThan(durDisc);

    // Lower speedPercent takes longer and consumes less fuel
    const durHalf = getFleetDurationMs(
      { lightFighter: 10 },
      discoverer,
      a,
      { galaxy: 1, system: 12, position: 5 },
      1,
      50,
    );
    expect(durHalf).toBeGreaterThan(durDisc);

    const dist = getFleetDistance(a, { galaxy: 1, system: 12, position: 5 });
    const fuelFull = getFleetFuelCost({ lightFighter: 10 }, dist, durDisc / 1000);
    const fuelHalf = getFleetFuelCost({ lightFighter: 10 }, dist, durHalf / 1000);
    expect(fuelFull).toBeGreaterThan(fuelHalf);

    // Cargo capacity includes Hyperspace Tech (+5%/lv) & Collector (+25%)
    const collector = makePlayer({
      characterClass: 'collector',
      research: { hyperspaceTech: 4 }, // +20% + 25% = +45%
    });
    expect(getFleetCargoCapacity({ largeCargo: 2 }, collector)).toBe(Math.floor(50000 * 1.45));

    // Affordability & requirements
    expect(canAfford({ metal: 100, crystal: 50, deuterium: 0 }, { metal: 60, crystal: 15, deuterium: 0 })).toBe(true);
    expect(canAfford({ metal: 50, crystal: 50, deuterium: 0 }, { metal: 60, crystal: 15, deuterium: 0 })).toBe(false);

    const planet = makePlanet({ buildings: { shipyard: 5, roboticsFactory: 2 } });
    const player = makePlayer({ research: { impulseDrive: 4, ionTech: 2 } });
    expect(meetsRequirements(SHIPS.cruiser.requires, planet, player)).toBe(true);
    expect(meetsRequirements(SHIPS.battleship.requires, planet, player)).toBe(false);
  });
});

describe('6-Round Combat Simulator', () => {
  it('is fully deterministic with a seeded PRNG', () => {
    const atk = [{ ownerId: 'a', name: 'A', units: { cruiser: 10, lightFighter: 25 }, tech: { weapons: 5, shielding: 5, armour: 5 } }];
    const def = [{ ownerId: 'd', name: 'D', units: { heavyFighter: 15, rocketLauncher: 30 }, tech: { weapons: 4, shielding: 4, armour: 4 } }];
    const res = { metal: 50000, crystal: 30000, deuterium: 10000 };

    const r1 = simulateCombat(atk, def, res, 100000, 0.5, mulberry32(42));
    const r2 = simulateCombat(atk, def, res, 100000, 0.5, mulberry32(42));

    expect(r1).toEqual(r2);
    expect(r1.rounds.length).toBeGreaterThan(0);
    expect(r1.rounds.length).toBeLessThanOrEqual(6);
  });

  it('enforces the <1% shield bounce rule (Light Fighters vs Large Shield Dome)', () => {
    const atk = [{ ownerId: 'a', name: 'A', units: { lightFighter: 50 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const def = [{ ownerId: 'd', name: 'D', units: { largeShieldDome: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];

    const result = simulateCombat(
      atk,
      def,
      { metal: 50000, crystal: 50000, deuterium: 50000 },
      50000,
      0.5,
      mulberry32(7),
    );

    // Light Fighter attack = 50 < 1% of Large Shield Dome shield (100) -> all shots bounce!
    expect(result.winner).toBe('draw');
    expect(result.rounds).toHaveLength(6);
    expect(result.defenderRemaining.largeShieldDome).toBe(1);
    expect(result.attackerRemaining.lightFighter).toBe(50);
    expect(result.loot).toEqual({ metal: 0, crystal: 0, deuterium: 0 });
  });

  it('triggers rapid fire loops (Cruisers vs Light Fighters) and guards against degenerate rng', () => {
    const atk = [{ ownerId: 'a', name: 'A', units: { cruiser: 20 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const def = [{ ownerId: 'd', name: 'D', units: { lightFighter: 150 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];

    const result = simulateCombat(atk, def, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, mulberry32(12345));

    // Cruisers have RF 6 against Light Fighters (avg 6 shots per cruiser in round 1)
    expect(result.rounds[0].attackerShots).toBeGreaterThan(60);
    expect(result.winner).toBe('attacker');

    // Degenerate rng = () => 0 must terminate safely
    const safeRes = simulateCombat(
      [{ ownerId: 'a', name: 'A', units: { cruiser: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'D', units: { lightFighter: 5 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      () => 0,
    );
    expect(safeRes.winner).toBe('attacker');
  });

  it('applies 70% defense repair without adding defenses to debris, and computes ship debris & moon chance', () => {
    // 1) Defenses only -> 0 debris, ~70% repaired
    const defOnlyRes = simulateCombat(
      [{ ownerId: 'a', name: 'A', units: { battleship: 30 }, tech: { weapons: 5, shielding: 5, armour: 5 } }],
      [{ ownerId: 'd', name: 'D', units: { rocketLauncher: 100 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 100000, crystal: 60000, deuterium: 20000 },
      20000,
      0.5,
      mulberry32(99),
    );
    expect(defOnlyRes.winner).toBe('attacker');
    expect(defOnlyRes.debrisCreated).toEqual({ metal: 0, crystal: 0 });
    expect(defOnlyRes.defenderRemaining.rocketLauncher ?? 0).toBeGreaterThan(50);
    expect(defOnlyRes.defenderRemaining.rocketLauncher ?? 0).toBeLessThan(90);

    // Loot is capped by surviving attacker cargo capacity (20000) and <= 50% per resource
    const lootSum = defOnlyRes.loot.metal + defOnlyRes.loot.crystal + defOnlyRes.loot.deuterium;
    expect(lootSum).toBeLessThanOrEqual(20000);
    expect(defOnlyRes.loot.metal).toBeLessThanOrEqual(50000);
    expect(defOnlyRes.loot.crystal).toBeLessThanOrEqual(30000);
    expect(defOnlyRes.loot.deuterium).toBeLessThanOrEqual(10000);

    // 2) Large ship battle -> high debris and moon chance capped at 20%
    const bigShipBattle = simulateCombat(
      [{ ownerId: 'a', name: 'A', units: { battleship: 150 }, tech: { weapons: 10, shielding: 10, armour: 10 } }],
      [{ ownerId: 'd', name: 'D', units: { battleship: 100 }, tech: { weapons: 10, shielding: 10, armour: 10 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(777),
    );
    const totalDebris = bigShipBattle.debrisCreated.metal + bigShipBattle.debrisCreated.crystal;
    expect(totalDebris).toBeGreaterThan(2_000_000);
    expect(bigShipBattle.moonChance).toBe(20);
  });

  it('caps loot at 50% of defender resources when attacker cargo exceeds available loot', () => {
    const result = simulateCombat(
      [{ ownerId: 'a', name: 'A', units: { largeCargo: 10 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'D', units: {}, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 40000, crystal: 20000, deuterium: 10000 },
      250000,
      0.5,
      mulberry32(1),
    );

    expect(result.winner).toBe('attacker');
    expect(result.loot).toEqual({ metal: 20000, crystal: 10000, deuterium: 5000 });
  });
});

describe('Fleet Dispatch & Mission Resolution', () => {
  it('validates dispatch preconditions and deducts ships, cargo, and fuel', () => {
    const p1 = makePlayer({ id: 'p1', research: { computerTech: 0 } });
    const home = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      ships: { smallCargo: 5, solarSatellite: 3 },
      resources: { metal: 50000, crystal: 50000, deuterium: 5000 },
    });
    const state = makeState([p1], [home]);

    // Rejects non-movable ship
    const badSat = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: { galaxy: 1, system: 10, position: 8 },
      mission: 'transport',
      ships: { solarSatellite: 1 },
      now: 1000,
    });
    expect(badSat.ok).toBe(false);

    // Rejects overloaded cargo
    const badCargo = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: { galaxy: 1, system: 10, position: 8 },
      mission: 'transport',
      ships: { smallCargo: 1 },
      cargo: { metal: 99999, crystal: 0, deuterium: 0 },
      now: 1000,
    });
    expect(badCargo.ok).toBe(false);

    // Valid dispatch succeeds and consumes fleet slot (max 1 at computerTech 0)
    const ok = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: { galaxy: 1, system: 10, position: 8 },
      mission: 'transport',
      ships: { smallCargo: 2 },
      cargo: { metal: 1000, crystal: 500, deuterium: 0 },
      now: 1000,
    });
    expect(ok.ok).toBe(true);
    expect(home.ships.smallCargo).toBe(3);
    expect(home.resources.metal).toBe(49000);
    expect(home.resources.deuterium).toBeLessThan(5000);

    // Second dispatch fails due to fleet slot limit
    const slotFail = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: { galaxy: 1, system: 10, position: 8 },
      mission: 'transport',
      ships: { smallCargo: 1 },
      now: 1000,
    });
    expect(slotFail.ok).toBe(false);
  });

  it('resolves transport and deploy missions accurately', () => {
    const p1 = makePlayer({ id: 'p1', research: { computerTech: 3 } });
    const home = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      coords: { galaxy: 1, system: 10, position: 7 },
      ships: { largeCargo: 5, lightFighter: 10 },
      resources: { metal: 50000, crystal: 50000, deuterium: 50000 },
    });
    const colony = makePlanet({
      id: 'pl2',
      ownerId: 'p1',
      name: 'Colony',
      coords: { galaxy: 1, system: 10, position: 8 },
      ships: {},
      resources: { metal: 1000, crystal: 1000, deuterium: 1000 },
    });
    const state = makeState([p1], [home, colony]);

    // Transport
    const tr = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: colony.coords,
      mission: 'transport',
      ships: { largeCargo: 2 },
      cargo: { metal: 10000, crystal: 5000, deuterium: 0 },
      now: 1000,
    });
    expect(tr.ok).toBe(true);

    // Resolve outbound arrival only
    const msgs1 = resolveDueFleets(state, tr.fleet!.arrivesAt);
    expect(colony.resources.metal).toBe(11000);
    expect(colony.resources.crystal).toBe(6000);
    expect(state.fleets).toHaveLength(1);
    expect(state.fleets[0].returning).toBe(true);
    expect(msgs1.length).toBeGreaterThanOrEqual(1);

    // Resolve return arrival
    resolveDueFleets(state, tr.fleet!.returnsAt!);
    expect(state.fleets).toHaveLength(0);
    expect(home.ships.largeCargo).toBe(5);

    // Deploy (one-way)
    const dep = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: colony.coords,
      mission: 'deploy',
      ships: { lightFighter: 10 },
      cargo: { metal: 200, crystal: 0, deuterium: 0 },
      now: 100000,
    });
    expect(dep.ok).toBe(true);
    resolveDueFleets(state, dep.fleet!.arrivesAt);
    expect(state.fleets).toHaveLength(0);
    expect(colony.ships.lightFighter).toBe(10);
    expect(colony.resources.metal).toBe(11200);
  });

  it('resolves attack, ACS defend/attack, harvest, espionage, colonize, and expedition missions', () => {
    const p1 = makePlayer({
      id: 'p1',
      name: 'Alpha',
      characterClass: 'discoverer',
      research: {
        computerTech: 10,
        astrophysics: 5,
        espionageTech: 8,
        weaponsTech: 5,
        shieldingTech: 5,
        armourTech: 5,
      },
    });
    const p2 = makePlayer({
      id: 'p2',
      name: 'Beta',
      characterClass: 'general',
      research: { computerTech: 5, espionageTech: 2, weaponsTech: 1, shieldingTech: 1, armourTech: 1 },
    });
    const p3 = makePlayer({
      id: 'p3',
      name: 'Ally',
      characterClass: 'general',
      research: { computerTech: 5, weaponsTech: 5, shieldingTech: 5, armourTech: 5 },
    });

    const p1Home = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      coords: { galaxy: 1, system: 10, position: 7 },
      ships: {
        battleship: 25,
        largeCargo: 10,
        espionageProbe: 5,
        recycler: 10,
        colonyShip: 1,
        pathfinder: 5,
      },
      resources: { metal: 200000, crystal: 200000, deuterium: 200000 },
    });
    const p2Home = makePlanet({
      id: 'pl2',
      ownerId: 'p2',
      name: 'Beta Prime',
      coords: { galaxy: 1, system: 10, position: 9 },
      ships: { lightFighter: 20 },
      defenses: { rocketLauncher: 10, antiBallisticMissile: 4 },
      resources: { metal: 100000, crystal: 80000, deuterium: 40000 },
    });
    const p3Home = makePlanet({
      id: 'pl3',
      ownerId: 'p3',
      name: 'Ally Base',
      coords: { galaxy: 1, system: 10, position: 6 },
      ships: { cruiser: 15 },
      resources: { metal: 50000, crystal: 50000, deuterium: 50000 },
    });

    const state = makeState([p1, p2, p3], [p1Home, p2Home, p3Home]);
    const rng = mulberry32(2026);

    // 1) Espionage
    const esp = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: p2Home.coords,
      mission: 'espionage',
      ships: { espionageProbe: 3 },
      now: 1000,
    });
    expect(esp.ok).toBe(true);
    const espMsgs = resolveDueFleets(state, esp.fleet!.returnsAt!, rng);
    expect(espMsgs.some((m) => m.category === 'espionage' && m.toId === 'p1')).toBe(true);

    // 2) ACS Attack (p1 + p3 together against p2)
    const acs1 = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: p2Home.coords,
      mission: 'acs_attack',
      ships: { battleship: 15, largeCargo: 5 },
      now: 500000,
    });
    const acs2 = dispatchFleet(state, {
      ownerId: 'p3',
      originPlanetId: 'pl3',
      targetCoords: p2Home.coords,
      mission: 'acs_attack',
      ships: { cruiser: 10 },
      now: 500000,
    });
    expect(acs1.ok && acs2.ok).toBe(true);
    acs1.fleet!.acsGroupId = 'grp1';
    acs2.fleet!.acsGroupId = 'grp1';
    // Synchronize arrival
    const syncArrival = Math.max(acs1.fleet!.arrivesAt, acs2.fleet!.arrivesAt);
    acs1.fleet!.arrivesAt = syncArrival;
    acs2.fleet!.arrivesAt = syncArrival;

    const atkMsgs = resolveDueFleets(state, syncArrival + 10_000_000, rng);
    const combatMsg = atkMsgs.find((m) => m.category === 'combat' && m.combatReport);
    expect(combatMsg).toBeDefined();
    expect(combatMsg!.combatReport!.winner).toBe('attacker');
    // ABM missiles preserved untouched
    expect(p2Home.defenses.antiBallisticMissile).toBe(4);
    // Debris created from destroyed defender light fighters
    expect(p2Home.debris.metal + p2Home.debris.crystal).toBeGreaterThan(0);
    // Loot taken from p2Home
    expect(p2Home.resources.metal).toBeLessThan(100000);

    // 3) Harvest debris
    const debrisBefore = p2Home.debris.metal + p2Home.debris.crystal;
    const harv = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: p2Home.coords,
      mission: 'harvest',
      ships: { recycler: 5 },
      now: syncArrival + 20_000_000,
    });
    expect(harv.ok).toBe(true);
    resolveDueFleets(state, harv.fleet!.returnsAt!, rng);
    expect(p2Home.debris.metal + p2Home.debris.crystal).toBeLessThan(debrisBefore);

    // 4) Colonize empty coordinate
    const col = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: { galaxy: 1, system: 10, position: 4 },
      mission: 'colonize',
      ships: { colonyShip: 1 },
      cargo: { metal: 1000, crystal: 500, deuterium: 0 },
      now: syncArrival + 30_000_000,
    });
    expect(col.ok).toBe(true);
    resolveDueFleets(state, col.fleet!.arrivesAt, rng);
    const newColony = Object.values(state.planets).find(
      (pl) => pl.coords.galaxy === 1 && pl.coords.system === 10 && pl.coords.position === 4,
    );
    expect(newColony).toBeDefined();
    expect(newColony!.ownerId).toBe('p1');
    expect(newColony!.resources.metal).toBe(1500);
    expect(newColony!.resources.crystal).toBe(1000);

    // 5) Expedition to position 16 (resource find deterministic rng = 0.1)
    const metalBeforeExp = p1Home.resources.metal;
    const exp = dispatchFleet(state, {
      ownerId: 'p1',
      originPlanetId: 'pl1',
      targetCoords: { galaxy: 1, system: 10, position: 16 },
      mission: 'expedition',
      ships: { pathfinder: 5, largeCargo: 5 },
      now: syncArrival + 40_000_000,
    });
    expect(exp.ok).toBe(true);
    const expMsgs = resolveDueFleets(state, exp.fleet!.returnsAt!, () => 0.1);
    expect(expMsgs.some((m) => m.subject.includes('thám hiểm'))).toBe(true);
    expect(p1Home.resources.metal).toBeGreaterThan(metalBeforeExp);
  });

  it('includes holding ACS Defend fleets in battle against incoming attacks', () => {
    const defender = makePlayer({ id: 'def', name: 'Defender', research: { computerTech: 2 } });
    const ally = makePlayer({
      id: 'ally',
      name: 'Guardian',
      research: { computerTech: 2, weaponsTech: 8, shieldingTech: 8, armourTech: 8 },
    });
    const attacker = makePlayer({ id: 'atk', name: 'Raider', research: { computerTech: 2 } });

    const defPlanet = makePlanet({
      id: 'pDef',
      ownerId: 'def',
      coords: { galaxy: 1, system: 5, position: 5 },
      ships: {},
      defenses: {},
      resources: { metal: 50000, crystal: 50000, deuterium: 0 },
    });
    const allyPlanet = makePlanet({
      id: 'pAlly',
      ownerId: 'ally',
      coords: { galaxy: 1, system: 5, position: 6 },
      ships: { battleship: 20 },
      resources: { metal: 50000, crystal: 50000, deuterium: 50000 },
    });
    const atkPlanet = makePlanet({
      id: 'pAtk',
      ownerId: 'atk',
      coords: { galaxy: 1, system: 5, position: 7 },
      ships: { lightFighter: 10 },
      resources: { metal: 50000, crystal: 50000, deuterium: 50000 },
    });

    const state = makeState([defender, ally, attacker], [defPlanet, allyPlanet, atkPlanet]);

    const hold = dispatchFleet(state, {
      ownerId: 'ally',
      originPlanetId: 'pAlly',
      targetCoords: defPlanet.coords,
      mission: 'acs_defend',
      ships: { battleship: 20 },
      now: 1000,
    });
    expect(hold.ok).toBe(true);
    hold.fleet!.holdUntil = hold.fleet!.arrivesAt + 1_000_000;

    const atk = dispatchFleet(state, {
      ownerId: 'atk',
      originPlanetId: 'pAtk',
      targetCoords: defPlanet.coords,
      mission: 'attack',
      ships: { lightFighter: 10 },
      now: 5000,
    });
    expect(atk.ok).toBe(true);
    // Ensure attack arrives while ally is holding
    atk.fleet!.arrivesAt = hold.fleet!.arrivesAt + 50_000;

    const msgs = resolveDueFleets(state, atk.fleet!.arrivesAt, mulberry32(55));
    const report = msgs.find((m) => m.combatReport)?.combatReport;
    expect(report).toBeDefined();
    expect(report!.winner).toBe('defender');
    expect(defPlanet.resources.metal).toBe(50000);
  });
});

describe('Phase 2: Playable Moons, Phalanx, Jump Gate, VIP Officers & Item Shop', () => {
  it('creates playable moons with moon-only building restrictions, phalanx scanning, and jump gate teleport', () => {
    const p1 = makePlayer({
      id: 'p1',
      research: { computerTech: 3, hyperspaceTech: 8 },
    });
    const p2 = makePlayer({ id: 'p2', research: { computerTech: 2 } });

    const home1 = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      coords: { galaxy: 1, system: 10, position: 5 },
      resources: { metal: 500000, crystal: 500000, deuterium: 500000 },
    });
    const home2 = makePlanet({
      id: 'pl2',
      ownerId: 'p1',
      coords: { galaxy: 1, system: 25, position: 8 },
      resources: { metal: 500000, crystal: 500000, deuterium: 500000 },
    });
    const enemy = makePlanet({
      id: 'plEnemy',
      ownerId: 'p2',
      coords: { galaxy: 1, system: 12, position: 6 },
      ships: { lightFighter: 10 },
      resources: { metal: 50000, crystal: 50000, deuterium: 50000 },
    });
    const state = makeState([p1, p2], [home1, home2, enemy]);

    // Disallow moonOnly buildings on normal planets
    expect(isBuildingAllowedOnPlanet('lunarBase', home1)).toBe(false);
    expect(startBuildingUpgrade(state, home1.id, 'lunarBase', 1000).ok).toBe(false);

    // Create two moons
    const m1Res = createMoonForPlanet(state, home1.id, 8400);
    const m2Res = createMoonForPlanet(state, home2.id, 8400);
    expect(m1Res.ok && m1Res.moon).toBeTruthy();
    expect(m2Res.ok && m2Res.moon).toBeTruthy();
    expect(home1.hasMoon).toBe(true);

    const moon1 = m1Res.moon!;
    const moon2 = m2Res.moon!;
    expect(moon1.coords.isMoon).toBe(true);
    expect(moon1.parentPlanetId).toBe(home1.id);
    expect(getEffectiveMaxFields(moon1)).toBe(1);

    // Moon building rules: disallow metalMine, allow lunarBase
    expect(isBuildingAllowedOnPlanet('metalMine', moon1)).toBe(false);
    expect(isBuildingAllowedOnPlanet('lunarBase', moon1)).toBe(true);
    expect(startBuildingUpgrade(state, moon1.id, 'metalMine', 1000).ok).toBe(false);

    moon1.buildings.lunarBase = 2;
    expect(getEffectiveMaxFields(moon1)).toBe(7); // 1 + 2 * 3

    // Sensor Phalanx scan (Lv.2 -> range 3 systems, cost 5000 Deut)
    moon1.buildings.sensorPhalanx = 2;
    moon1.resources.deuterium = 10000;
    const enemyFlight = dispatchFleet(state, {
      ownerId: 'p2',
      originPlanetId: enemy.id,
      targetCoords: home1.coords,
      mission: 'attack',
      ships: { lightFighter: 5 },
      now: 2000,
    });
    expect(enemyFlight.ok).toBe(true);

    const scanInRange = scanPhalanx(state, moon1.id, enemy.coords);
    expect(scanInRange.ok).toBe(true);
    expect(scanInRange.range).toBe(3);
    expect(scanInRange.fleets).toHaveLength(1);
    expect(moon1.resources.deuterium).toBe(5000);

    // Out-of-range scan fails
    const scanOutOfRange = scanPhalanx(state, moon1.id, { galaxy: 1, system: 20, position: 1 });
    expect(scanOutOfRange.ok).toBe(false);

    // Jump Gate teleport between two owned Moons with 15-min cooldown
    moon1.buildings.jumpGate = 1;
    moon2.buildings.jumpGate = 1;
    moon1.ships = { battleship: 10, cruiser: 5 };

    const jumpOk = useJumpGate(state, moon1.id, moon2.id, { battleship: 6, cruiser: 5 }, 5000);
    expect(jumpOk.ok).toBe(true);
    expect(moon1.ships.battleship).toBe(4);
    expect(moon1.ships.cruiser).toBeUndefined();
    expect(moon2.ships.battleship).toBe(6);
    expect(moon2.ships.cruiser).toBe(5);

    // Cooldown prevents immediate second jump
    const jumpCooldown = useJumpGate(state, moon1.id, moon2.id, { battleship: 2 }, 6000);
    expect(jumpCooldown.ok).toBe(false);
  });

  it('applies VIP Officer perks, Command Staff bonus, Shop Items, and Dark Matter flows', () => {
    const now = 1_700_000_000_000;
    const state = createNewUniverse('Chỉ Huy VIP', 'general', 'humans');
    const human = state.players[state.humanPlayerId];
    const home = state.planets.planet_home;

    // Starts with 30,000 DM
    expect(human.darkMatter).toBe(30_000);

    // Daily claim (+10,000 DM once per 24h) + sandbox refill
    expect(claimDailyDarkMatter(state, now).ok).toBe(true);
    expect(human.darkMatter).toBe(40_000);
    expect(claimDailyDarkMatter(state, now + 60_000).ok).toBe(false);
    expect(grantSandboxDarkMatter(state, 100_000).ok).toBe(true);
    expect(human.darkMatter).toBe(140_000);

    // Base stats before officers
    home.buildings.metalMine = 10;
    home.buildings.solarPlant = 15;
    home.buildings.researchLab = 5;
    home.buildings.shipyard = 4;
    home.resources = { metal: 500_000, crystal: 500_000, deuterium: 500_000 };

    const baseProd = getProductionPerHour(home, human, 5, undefined, now);
    const baseSlots = getMaxFleetSlots(human, now);
    const baseQueueMax = getMaxBuildingQueue(human, now);
    const baseResMs = getResearchTimeMs({ metal: 10000, crystal: 10000, deuterium: 0 }, 5, 5, human, now);

    expect(baseQueueMax).toBe(4);

    // Hire all 5 VIP Officers -> Full Command Staff active!
    expect(hireOfficer(state, 'commander', 7, now).ok).toBe(true);
    expect(hireOfficer(state, 'admiral', 7, now).ok).toBe(true);
    expect(hireOfficer(state, 'engineer', 7, now).ok).toBe(true);
    expect(hireOfficer(state, 'geologist', 7, now).ok).toBe(true);
    expect(hireOfficer(state, 'technocrat', 7, now).ok).toBe(true);

    expect(isOfficerActive(human, 'commander', now)).toBe(true);
    expect(hasFullCommandStaff(human, now)).toBe(true);
    expect(getMaxBuildingQueue(human, now)).toBe(8);
    expect(getMaxFleetSlots(human, now)).toBe(baseSlots + 2);

    const staffProd = getProductionPerHour(home, human, 5, undefined, now);
    expect(staffProd.energyProduced).toBeGreaterThan(baseProd.energyProduced);
    expect(staffProd.metal).toBeGreaterThan(baseProd.metal);

    const techResMs = getResearchTimeMs({ metal: 10000, crystal: 10000, deuterium: 0 }, 5, 5, human, now);
    expect(techResMs).toBe(Math.floor(baseResMs * 0.75));

    // Buy & activate Booster +30% Metal, +15 Fields, Kraken, Detroid, Newtron, and M.O.O.N.S.
    expect(buyShopItem(state, 'booster_metal_30', 1).ok).toBe(true);
    expect(activateShopItem(state, home.id, 'booster_metal_30', now).ok).toBe(true);
    const boostedProd = getProductionPerHour(home, human, 5, undefined, now);
    expect(boostedProd.metal).toBeGreaterThan(staffProd.metal);

    const fieldsBefore = getEffectiveMaxFields(home);
    expect(buyShopItem(state, 'planet_fields_15', 1).ok).toBe(true);
    expect(activateShopItem(state, home.id, 'planet_fields_15', now).ok).toBe(true);
    expect(getEffectiveMaxFields(home)).toBe(fieldsBefore + 15);

    // Kraken completes building queue item
    expect(startBuildingUpgrade(state, home.id, 'metalMine', now).ok).toBe(true);
    expect(buyShopItem(state, 'kraken_gold', 1).ok).toBe(true);
    expect(activateShopItem(state, home.id, 'kraken_gold', now).ok).toBe(true);
    expect(home.buildings.metalMine).toBe(11);

    // Detroid completes shipyard queue item
    expect(startShipyardBuild(state, home.id, 'ship', 'lightFighter', 2, now).ok).toBe(true);
    expect(buyShopItem(state, 'detroid_gold', 1).ok).toBe(true);
    expect(activateShopItem(state, home.id, 'detroid_gold', now).ok).toBe(true);
    expect(home.ships.lightFighter).toBe(2);

    // Newtron completes research queue item
    expect(startResearchUpgrade(state, human.id, home.id, 'weaponsTech', now).ok).toBe(true);
    expect(buyShopItem(state, 'newtron_gold', 1).ok).toBe(true);
    expect(activateShopItem(state, home.id, 'newtron_gold', now).ok).toBe(true);
    expect(human.research.weaponsTech).toBe(1);

    // M.O.O.N.S. spawns playable Moon on active planet
    expect(buyShopItem(state, 'moons_item', 1).ok).toBe(true);
    const moonsAct = activateShopItem(state, home.id, 'moons_item', now);
    expect(moonsAct.ok).toBe(true);
    expect(moonsAct.createdMoonId).toBeDefined();
    expect(home.hasMoon).toBe(true);
    expect(state.planets[moonsAct.createdMoonId!].coords.isMoon).toBe(true);
  });
});

describe('Phase 3: Class/Race Ships, Active Race Skills & Race Specialist Officers', () => {
  it('enforces classOnly locks (crawler/reaper/pathfinder) and raceOnly locks (8 race ships)', () => {
    const now = 1_700_000_000_000;
    const allTechs = {
      energyTech: 12,
      laserTech: 12,
      ionTech: 12,
      hyperspaceTech: 12,
      plasmaTech: 12,
      combustionDrive: 12,
      impulseDrive: 12,
      hyperspaceDrive: 12,
      espionageTech: 12,
      computerTech: 12,
      astrophysics: 12,
      weaponsTech: 12,
      shieldingTech: 12,
      armourTech: 12,
    };

    const collectorPlayer = makePlayer({
      id: 'p_col',
      characterClass: 'collector',
      primaryRace: 'humans',
      research: allTechs,
    });
    const generalPlayer = makePlayer({
      id: 'p_gen',
      characterClass: 'general',
      primaryRace: 'mechas',
      research: allTechs,
    });
    const discovererPlayer = makePlayer({
      id: 'p_disc',
      characterClass: 'discoverer',
      primaryRace: 'kaelesh',
      research: allTechs,
    });

    const humansPlanet = makePlanet({
      id: 'pl_hum',
      ownerId: 'p_col',
      buildings: { shipyard: 12 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('humans'),
    });
    const rocktalPlanet = makePlanet({
      id: 'pl_roc',
      ownerId: 'p_col',
      coords: { galaxy: 1, system: 10, position: 8 },
      buildings: { shipyard: 12 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('rocktal'),
    });
    const mechasPlanet = makePlanet({
      id: 'pl_mec',
      ownerId: 'p_gen',
      coords: { galaxy: 1, system: 10, position: 9 },
      buildings: { shipyard: 12 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('mechas'),
    });
    const kaeleshPlanet = makePlanet({
      id: 'pl_kae',
      ownerId: 'p_disc',
      coords: { galaxy: 1, system: 10, position: 10 },
      buildings: { shipyard: 12 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('kaelesh'),
    });

    const state = makeState(
      [collectorPlayer, generalPlayer, discovererPlayer],
      [humansPlanet, rocktalPlanet, mechasPlanet, kaeleshPlanet],
    );

    // Class locks
    expect(startShipyardBuild(state, humansPlanet.id, 'ship', 'crawler', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, humansPlanet.id, 'ship', 'reaper', 1, now).ok).toBe(false);
    expect(startShipyardBuild(state, humansPlanet.id, 'ship', 'pathfinder', 1, now).ok).toBe(false);

    expect(startShipyardBuild(state, mechasPlanet.id, 'ship', 'reaper', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, mechasPlanet.id, 'ship', 'crawler', 1, now).ok).toBe(false);

    expect(startShipyardBuild(state, kaeleshPlanet.id, 'ship', 'pathfinder', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, kaeleshPlanet.id, 'ship', 'reaper', 1, now).ok).toBe(false);

    // Race locks based on active planet's lifeform.race
    expect(startShipyardBuild(state, humansPlanet.id, 'ship', 'logisticsCarrier', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, humansPlanet.id, 'ship', 'aegisFrigate', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, humansPlanet.id, 'ship', 'swarmDrone', 1, now).ok).toBe(false);
    expect(canBuildShipOnPlanet('seismicDriller', humansPlanet, collectorPlayer).lockType).toBe('race');

    expect(startShipyardBuild(state, rocktalPlanet.id, 'ship', 'seismicDriller', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, rocktalPlanet.id, 'ship', 'magmaBastion', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, rocktalPlanet.id, 'ship', 'logisticsCarrier', 1, now).ok).toBe(false);

    expect(startShipyardBuild(state, mechasPlanet.id, 'ship', 'swarmDrone', 5, now).ok).toBe(true);
    expect(startShipyardBuild(state, mechasPlanet.id, 'ship', 'apexDreadnought', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, mechasPlanet.id, 'ship', 'voidStalker', 1, now).ok).toBe(false);

    expect(startShipyardBuild(state, kaeleshPlanet.id, 'ship', 'voidStalker', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, kaeleshPlanet.id, 'ship', 'psionicLeviathan', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, kaeleshPlanet.id, 'ship', 'aegisFrigate', 1, now).ok).toBe(false);
  });

  it('verifies Swarm Drone counterplay vs Cruiser/Aegis Frigate RF and Psionic Leviathan <1% shield bounce', () => {
    expect(SHIPS.cruiser.rapidFire?.swarmDrone).toBe(10);
    expect(SHIPS.aegisFrigate.rapidFire?.swarmDrone).toBe(10);
    expect(SHIPS.swarmDrone.shield).toBe(0);

    // 1) Cruisers shred Swarm Drones using RF 10
    const cruiserVsSwarm = simulateCombat(
      [{ ownerId: 'a', name: 'Cruisers', units: { cruiser: 15 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Swarm', units: { swarmDrone: 150 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(101),
    );
    expect(cruiserVsSwarm.rounds[0].attackerShots).toBeGreaterThan(60);
    expect(cruiserVsSwarm.winner).toBe('attacker');

    // 2) Aegis Frigates shred Swarm Drones using RF 10 and heavy shield
    const aegisVsSwarm = simulateCombat(
      [{ ownerId: 'a', name: 'Aegis', units: { aegisFrigate: 10 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Swarm', units: { swarmDrone: 120 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(202),
    );
    expect(aegisVsSwarm.rounds[0].attackerShots).toBeGreaterThan(45);
    expect(aegisVsSwarm.winner).toBe('attacker');

    // 3) Swarm Drones (attack 40) bounce (<1% shield rule) against Psionic Leviathan (shield 5500 -> 1% = 55)
    const swarmVsLeviathan = simulateCombat(
      [{ ownerId: 'a', name: 'Swarm', units: { swarmDrone: 80 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Leviathan', units: { psionicLeviathan: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(303),
    );
    expect(swarmVsLeviathan.defenderRemaining.psionicLeviathan).toBe(1);
    expect(swarmVsLeviathan.rounds[0].defenderAbsorbed).toBe(swarmVsLeviathan.rounds[0].attackerDamage);
  });

  it('applies Seismic Driller 250 energy cost, M/C boost, non-movability, and +50% / +65% Forgemaster cap', () => {
    const now = 1_700_000_000_000;
    const player = makePlayer({ characterClass: 'general' });
    const planetNoDriller = makePlanet({
      buildings: { metalMine: 15, crystalMine: 15, solarPlant: 35 },
      ships: {},
      lifeform: createInitialLifeformState('humans'),
    });
    const planetWith10Drillers = makePlanet({
      buildings: { metalMine: 15, crystalMine: 15, solarPlant: 35 },
      ships: { seismicDriller: 10 },
      lifeform: createInitialLifeformState('humans'),
    });
    const planetOverCap = makePlanet({
      buildings: { metalMine: 15, crystalMine: 15, solarPlant: 40 },
      ships: { seismicDriller: 160 }, // 160 * 0.5% = 80% raw -> capped at 50%
      lifeform: createInitialLifeformState('humans'),
    });

    const p0 = getProductionPerHour(planetNoDriller, player, 1, undefined, now);
    const p10 = getProductionPerHour(planetWith10Drillers, player, 1, undefined, now);
    const pCap = getProductionPerHour(planetOverCap, player, 1, undefined, now);

    // 10 drillers consume 2,500 energy and boost Metal & Crystal
    expect(p10.energyUsed - p0.energyUsed).toBe(2500);
    expect(p10.metal).toBeGreaterThan(p0.metal);
    expect(p10.crystal).toBeGreaterThan(p0.crystal);

    // Cannot dispatch Seismic Driller
    const state = makeState([player], [planetWith10Drillers]);
    const badDispatch = dispatchFleet(state, {
      ownerId: player.id,
      originPlanetId: planetWith10Drillers.id,
      targetCoords: { galaxy: 1, system: 10, position: 8 },
      mission: 'transport',
      ships: { seismicDriller: 1 },
      now,
    });
    expect(badDispatch.ok).toBe(false);

    // Rock'tal Forgemaster raises cap (+15% -> 65%) and adds +12% M/C prod
    player.officers = { rocktalForgemaster: now + 86_400_000 };
    const pForgemaster = getProductionPerHour(planetOverCap, player, 1, undefined, now);
    expect(pForgemaster.metal).toBeGreaterThan(pCap.metal * 1.15);

    // On a Rock'tal planet, Forgemaster receives +25% Race Synergy!
    const rocktalOverCap = {
      ...planetOverCap,
      lifeform: createInitialLifeformState('rocktal'),
    };
    expect(hasRaceOfficerSynergy(rocktalOverCap, 'rocktalForgemaster')).toBe(true);
    const pRocktalSynergy = getProductionPerHour(rocktalOverCap, player, 1, undefined, now);
    expect(pRocktalSynergy.metal).toBeGreaterThan(pForgemaster.metal);
  });

  it('activates all 4 Active Race Skills with 12h cooldown (-20% with 4/4 Race Council) and applies their effects', () => {
    const now = 1_700_000_000_000;
    const state = createNewUniverse('Skill Commander', 'general', 'humans');
    const human = state.players[state.humanPlayerId];
    const home = state.planets.planet_home;
    home.buildings.metalMine = 12;
    home.buildings.crystalMine = 12;
    home.buildings.deuteriumSynthesizer = 10;
    home.buildings.solarPlant = 25;
    home.buildings.roboticsFactory = 2;
    home.buildings.shipyard = 5;
    home.buildings.researchLab = 5;
    home.resources = { metal: 500_000, crystal: 500_000, deuterium: 500_000 };

    // 1) Humans Active Skill: Tổng Động Viên (2h: +25% build & research speed, +20% cargo)
    const baseBuildMs = getBuildTimeMs({ metal: 100_000, crystal: 100_000, deuterium: 0 }, 2, 0, 1, home, now);
    const baseResMs = getResearchTimeMs({ metal: 100_000, crystal: 100_000, deuterium: 0 }, 5, 1, human, now, home);
    const baseCargo = getFleetCargoCapacity({ largeCargo: 10 }, human, home, now);

    const actHum = activateRaceSkill(state, home.id, now);
    expect(actHum.ok).toBe(true);
    expect(actHum.skillName).toBe(LIFEFORMS_CATALOG.humans.activeSkill.nameVi);
    expect(actHum.cooldownUntil).toBe(now + RACE_SKILL_COOLDOWN_MS);
    expect(isRaceSkillActiveOnPlanet(home, 'humans', now)).toBe(true);
    // Cannot reactivate during 12h cooldown
    expect(activateRaceSkill(state, home.id, now + 60_000).ok).toBe(false);

    const skillBuildMs = getBuildTimeMs({ metal: 100_000, crystal: 100_000, deuterium: 0 }, 2, 0, 1, home, now);
    const skillResMs = getResearchTimeMs({ metal: 100_000, crystal: 100_000, deuterium: 0 }, 5, 1, human, now, home);
    const skillCargo = getFleetCargoCapacity({ largeCargo: 10 }, human, home, now);
    expect(skillBuildMs).toBeLessThan(baseBuildMs);
    expect(skillResMs).toBeLessThan(baseResMs);
    expect(skillCargo).toBe(Math.floor(baseCargo * 1.2));

    // 2) Rock'tal Active Skill: Bùng Nổ Dung Nham (+35% M/C/D production)
    home.lifeform = createInitialLifeformState('rocktal');
    const rocProdBefore = getProductionPerHour(home, human, 1, undefined, now);
    expect(activateRaceSkill(state, home.id, now).ok).toBe(true);
    const rocProdAfter = getProductionPerHour(home, human, 1, undefined, now);
    expect(rocProdAfter.metal).toBeGreaterThan(rocProdBefore.metal * 1.25);
    expect(rocProdAfter.deuterium).toBeGreaterThan(rocProdBefore.deuterium * 1.25);

    // 3) Mechas Active Skill: Xung Kích Cơ Giới (+15% fleet speed, -20% shipyard time)
    home.lifeform = createInitialLifeformState('mechas');
    const targetCoords = { galaxy: 1, system: home.coords.system + 5, position: 5 };
    const durBefore = getFleetDurationMs({ cruiser: 5 }, human, home.coords, targetCoords, 1, 100, home, now);
    const shipTimeBefore = getShipyardUnitTimeMs(SHIPS.cruiser.cost, 5, 0, 1, human, home, now);
    expect(activateRaceSkill(state, home.id, now).ok).toBe(true);
    const durAfter = getFleetDurationMs({ cruiser: 5 }, human, home.coords, targetCoords, 1, 100, home, now);
    const shipTimeAfter = getShipyardUnitTimeMs(SHIPS.cruiser.cost, 5, 0, 1, human, home, now);
    expect(durAfter).toBeLessThan(durBefore);
    expect(shipTimeAfter).toBe(Math.floor(shipTimeBefore * 0.8));

    // 4) Kaelesh Active Skill: Bẻ Cong Không Gian (-40% Deuterium fuel)
    home.lifeform = createInitialLifeformState('kaelesh');
    const fuelFactorBefore = getEffectiveFuelFactor(human, home, 0, now);
    expect(activateRaceSkill(state, home.id, now).ok).toBe(true);
    const fuelFactorAfter = getEffectiveFuelFactor(human, home, 0, now);
    expect(fuelFactorAfter).toBeCloseTo(fuelFactorBefore * 0.6, 5);

    // 5) Full Race Council (4/4 Race Officers): -20% cooldown & +5% empire-wide mine production
    expect(Object.keys(OFFICERS_CATALOG)).toHaveLength(9);
    expect(RACE_OFFICER_IDS).toHaveLength(4);
    grantSandboxDarkMatter(state, 500_000);
    const prodBeforeCouncil = getProductionPerHour(home, human, 1, undefined, now + RACE_SKILL_COOLDOWN_MS + 1000);
    for (const offId of RACE_OFFICER_IDS) {
      expect(hireOfficer(state, offId, 7, now).ok).toBe(true);
    }
    expect(hasFullRaceCouncil(human, now)).toBe(true);
    expect(getRaceSkillCooldownMs(human, 'kaelesh', now)).toBe(Math.floor(RACE_SKILL_COOLDOWN_MS * 0.8));

    const t2 = now + RACE_SKILL_COOLDOWN_MS + 1000;
    const actWithCouncil = activateRaceSkill(state, home.id, t2);
    expect(actWithCouncil.ok).toBe(true);
    expect(actWithCouncil.cooldownUntil).toBe(t2 + Math.floor(RACE_SKILL_COOLDOWN_MS * 0.8));

    const prodWithCouncil = getProductionPerHour(home, human, 1, undefined, t2);
    expect(prodWithCouncil.deuterium).toBeGreaterThan(prodBeforeCouncil.deuterium);
  });

  it('applies all 4 Race Specialist VIP Officer perks (Diplomacy, LF cost, 85% Defense Repair, Debris Reclaim, Phalanx +2, Void Stalker & Oracle Expedition)', () => {
    const now = 1_700_000_000_000;
    const state = createNewUniverse('Council Master', 'general', 'humans');
    const human = state.players[state.humanPlayerId];
    const home = state.planets.planet_home;
    home.resources = { metal: 1_000_000, crystal: 1_000_000, deuterium: 1_000_000 };
    home.buildings.shipyard = 8;
    human.research.astrophysics = 4;
    human.research.computerTech = 6;
    grantSandboxDarkMatter(state, 500_000);

    // 1) Human Envoy: -10% (-12.5% w/ Humans synergy) LF building cost + +25% diplomacy acceptance
    const lfDef = LIFEFORMS_CATALOG.humans.buildings[0];
    const lfCostBefore = getEffectiveLifeformBuildingCost(lfDef, 3, human, home, now);

    const bot = Object.values(state.players).find((p) => p.isBot && p.botArchetype === 'fleeter')!;
    // Fleeter NAP threshold is 10 -> rel 0 fails without Human Envoy, succeeds with Human Envoy!
    human.relations[bot.id] = 0;
    bot.relations[human.id] = 0;
    const napFail = executeDiplomacyAction(state, {
      targetBotId: bot.id,
      actionType: 'propose_nap',
      originPlanetId: home.id,
      now,
    });
    expect(napFail.ok).toBe(true);
    expect(napFail.accepted).toBe(false);

    expect(hireOfficer(state, 'humanEnvoy', 7, now).ok).toBe(true);
    const lfCostAfter = getEffectiveLifeformBuildingCost(lfDef, 3, human, home, now);
    expect(lfCostAfter.metal).toBeLessThan(lfCostBefore.metal);
    expect(startLifeformBuildingUpgrade(state, home.id, lfDef.id, now).ok).toBe(true);

    human.relations[bot.id] = 0;
    bot.relations[human.id] = 0;
    const napSuccess = executeDiplomacyAction(state, {
      targetBotId: bot.id,
      actionType: 'propose_nap',
      originPlanetId: home.id,
      now: now + 1000,
    });
    expect(napSuccess.ok).toBe(true);
    expect(napSuccess.accepted).toBe(true);

    // 2) Rock'tal Forgemaster: 85% defense repair rate in combat
    const defRepair70 = simulateCombat(
      [{ ownerId: 'a', name: 'Atk', units: { battleship: 40 }, tech: { weapons: 5, shielding: 5, armour: 5 } }],
      [{ ownerId: 'd', name: 'Def', units: { rocketLauncher: 200 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(555),
      { defenseRepairRate: 0.7 },
    );
    const defRepair85 = simulateCombat(
      [{ ownerId: 'a', name: 'Atk', units: { battleship: 40 }, tech: { weapons: 5, shielding: 5, armour: 5 } }],
      [{ ownerId: 'd', name: 'Def', units: { rocketLauncher: 200 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(555),
      { defenseRepairRate: 0.85 },
    );
    expect(defRepair85.defenderRemaining.rocketLauncher ?? 0).toBeGreaterThan(
      defRepair70.defenderRemaining.rocketLauncher ?? 0,
    );

    // 3) Mecha Overlord: +10% shipyard speed & auto-reclaims +10% combat debris on win
    const shipTimeBeforeOv = getShipyardUnitTimeMs(SHIPS.battleship.cost, 8, 0, 1, human, home, now);
    expect(hireOfficer(state, 'mechaOverlord', 7, now).ok).toBe(true);
    const shipTimeAfterOv = getShipyardUnitTimeMs(SHIPS.battleship.cost, 8, 0, 1, human, home, now);
    expect(shipTimeAfterOv).toBeLessThan(shipTimeBeforeOv);

    // Attack a bot planet with ships -> debris created, Mecha Overlord auto-reclaims 10% into fleet cargo!
    const targetBotPlanet = Object.values(state.planets).find((p) => p.ownerId === bot.id)!;
    targetBotPlanet.ships = { lightFighter: 40 };
    targetBotPlanet.defenses = {};
    targetBotPlanet.resources = { metal: 0, crystal: 0, deuterium: 0 };
    targetBotPlanet.debris = { metal: 0, crystal: 0 };
    home.ships = { battleship: 30, largeCargo: 5, voidStalker: 5 };

    const atkDispatch = dispatchFleet(state, {
      ownerId: human.id,
      originPlanetId: home.id,
      targetCoords: targetBotPlanet.coords,
      mission: 'attack',
      ships: { battleship: 30, largeCargo: 5 },
      now,
    });
    expect(atkDispatch.ok).toBe(true);
    const metalBeforeReturn = home.resources.metal;
    const combatMsgs = resolveDueFleets(state, atkDispatch.fleet!.returnsAt!, mulberry32(88));
    const reportMsg = combatMsgs.find((m) => m.category === 'combat' && m.toId === human.id);
    expect(reportMsg?.combatReport?.winner).toBe('attacker');
    expect(reportMsg?.body).toContain('Unit-09 Overlord');
    expect(home.resources.metal).toBeGreaterThan(metalBeforeReturn);

    // 4) Kaelesh Oracle: +2 Phalanx range, -15% fuel, +35% DM & Void Stalker expedition bonus
    expect(getPhalanxRange(2, human, now, home)).toBe(3);
    const fuelBeforeOracle = getEffectiveFuelFactor(human, home, 0, now);
    expect(hireOfficer(state, 'kaeleshOracle', 7, now).ok).toBe(true);
    expect(getPhalanxRange(2, human, now, home)).toBe(5); // 3 + 2
    expect(getEffectiveFuelFactor(human, home, 0, now)).toBeLessThan(fuelBeforeOracle);

    // Expedition with Void Stalker + Kaelesh Oracle yields boosted DM on DM roll
    const dmBeforeExp = human.darkMatter ?? 0;
    const exp = dispatchFleet(state, {
      ownerId: human.id,
      originPlanetId: home.id,
      targetCoords: { galaxy: 1, system: home.coords.system, position: 16 },
      mission: 'expedition',
      ships: { voidStalker: 5 },
      now: now + 50_000_000,
    });
    expect(exp.ok).toBe(true);
    // Roll 0.65 hits DM bucket with Oracle + Void Stalker (shipEnd ~0.62, dmEnd ~0.82)
    resolveDueFleets(state, exp.fleet!.returnsAt!, () => 0.68);
    expect(human.darkMatter ?? 0).toBeGreaterThan(dmBeforeExp);
  });
});

describe('Phase 4: Race Defense Doctrines & 4 Exclusive Special Defense Towers', () => {
  it('enforces raceOnly locks on the 4 Special Race Defense Towers', () => {
    const now = 1_700_000_000_000;
    const allTechs = {
      energyTech: 12,
      laserTech: 12,
      ionTech: 12,
      hyperspaceTech: 12,
      plasmaTech: 12,
      weaponsTech: 12,
      shieldingTech: 12,
      armourTech: 12,
    };

    const player = makePlayer({ id: 'p_def', research: allTechs });
    const humansPlanet = makePlanet({
      id: 'pl_d_hum',
      ownerId: 'p_def',
      buildings: { shipyard: 10 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('humans'),
    });
    const rocktalPlanet = makePlanet({
      id: 'pl_d_roc',
      ownerId: 'p_def',
      coords: { galaxy: 1, system: 10, position: 8 },
      buildings: { shipyard: 10 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('rocktal'),
    });
    const mechasPlanet = makePlanet({
      id: 'pl_d_mec',
      ownerId: 'p_def',
      coords: { galaxy: 1, system: 10, position: 9 },
      buildings: { shipyard: 10 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('mechas'),
    });
    const kaeleshPlanet = makePlanet({
      id: 'pl_d_kae',
      ownerId: 'p_def',
      coords: { galaxy: 1, system: 10, position: 10 },
      buildings: { shipyard: 10 },
      resources: { metal: 5_000_000, crystal: 5_000_000, deuterium: 5_000_000 },
      lifeform: createInitialLifeformState('kaelesh'),
    });

    const state = makeState(
      [player],
      [humansPlanet, rocktalPlanet, mechasPlanet, kaeleshPlanet],
    );

    // Humans planet can build humanOrbitalRailgun, locked out of other 3
    expect(startShipyardBuild(state, humansPlanet.id, 'defense', 'humanOrbitalRailgun', 2, now).ok).toBe(true);
    expect(startShipyardBuild(state, humansPlanet.id, 'defense', 'rocktalMagmaMonolith', 1, now).ok).toBe(false);
    expect(canBuildDefenseOnPlanet('mechaTeslaCoil', humansPlanet, player).lockType).toBe('race');
    expect(canBuildDefenseOnPlanet('kaeleshVoidPrism', humansPlanet, player).lockType).toBe('race');

    // Rock'tal planet can build rocktalMagmaMonolith, locked out of others
    expect(startShipyardBuild(state, rocktalPlanet.id, 'defense', 'rocktalMagmaMonolith', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, rocktalPlanet.id, 'defense', 'humanOrbitalRailgun', 1, now).ok).toBe(false);

    // Mechas planet can build mechaTeslaCoil, locked out of others
    expect(startShipyardBuild(state, mechasPlanet.id, 'defense', 'mechaTeslaCoil', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, mechasPlanet.id, 'defense', 'kaeleshVoidPrism', 1, now).ok).toBe(false);

    // Kaelesh planet can build kaeleshVoidPrism, locked out of others
    expect(startShipyardBuild(state, kaeleshPlanet.id, 'defense', 'kaeleshVoidPrism', 1, now).ok).toBe(true);
    expect(startShipyardBuild(state, kaeleshPlanet.id, 'defense', 'mechaTeslaCoil', 1, now).ok).toBe(false);
  });

  it('applies Race Defense Doctrines in getRaceDefenseStats, simulateCombat, and fleet battles', () => {
    // Catalog doctrine sanity checks
    expect(RACE_DEFENSE_DOCTRINES.rocktal.hullMult).toBe(1.15);
    expect(RACE_DEFENSE_DOCTRINES.rocktal.shieldMult).toBe(0.9);
    expect(RACE_DEFENSE_DOCTRINES.mechas.attackMult).toBe(1.12);
    expect(RACE_DEFENSE_DOCTRINES.mechas.hullMult).toBe(0.9);
    expect(RACE_DEFENSE_DOCTRINES.kaelesh.shieldMult).toBe(1.2);
    expect(RACE_DEFENSE_DOCTRINES.kaelesh.attackMult).toBe(0.92);

    const rocktalPlasma = getRaceDefenseStats('plasmaTurret', 'rocktal');
    expect(rocktalPlasma.hull).toBe(11500);
    expect(rocktalPlasma.shield).toBe(270);
    expect(rocktalPlasma.attack).toBe(3000);
    expect(rocktalPlasma.nameVi).not.toBe(DEFENSES.plasmaTurret.nameVi);

    const mechaPlasma = getRaceDefenseStats('plasmaTurret', 'mechas');
    expect(mechaPlasma.hull).toBe(9000);
    expect(mechaPlasma.attack).toBe(3360);

    const kaeleshIon = getRaceDefenseStats('ionCannon', 'kaelesh');
    expect(kaeleshIon.shield).toBe(600); // 500 * 1.2
    expect(kaeleshIon.attack).toBe(138); // 150 * 0.92

    // 1) Mechas +12% attack vs Kaelesh -8% attack & +20% shield in simulateCombat
    const atkSide = [{ ownerId: 'a', name: 'Atk', units: { battleship: 10 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const defSide = [{ ownerId: 'd', name: 'Def', units: { plasmaTurret: 5 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];

    const baseSim = simulateCombat(atkSide, defSide, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, mulberry32(42));
    const mechaSim = simulateCombat(atkSide, defSide, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, mulberry32(42), {
      defenderRace: 'mechas',
    });
    const kaeleshSim = simulateCombat(atkSide, defSide, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, mulberry32(42), {
      defenderRace: 'kaelesh',
    });

    // 5 Plasma Turrets = 15,000 base; Mechas = 16,800 (+12%); Kaelesh = 13,800 (-8%)
    expect(baseSim.rounds[0].defenderDamage).toBe(15000);
    expect(mechaSim.rounds[0].defenderDamage).toBe(16800);
    expect(kaeleshSim.rounds[0].defenderDamage).toBe(13800);

    // Kaelesh +20% shield absorbs more damage on shielded turrets (Ion Cannon: 500 -> 600 shield)
    const shieldProbeAtk = [{ ownerId: 'a', name: 'Atk', units: { cruiser: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const ionDef = [{ ownerId: 'd', name: 'Def', units: { ionCannon: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const rocktalShieldSim = simulateCombat(
      shieldProbeAtk,
      ionDef,
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(11),
      { defenderRace: 'rocktal' }, // shield = 450 vs 400 dmg -> absorbs 400
    );
    const strongAtk = [{ ownerId: 'a', name: 'Atk', units: { battleship: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const rocktalVsBs = simulateCombat(strongAtk, ionDef, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, mulberry32(11), {
      defenderRace: 'rocktal', // shield 450, hull 920
    });
    const kaeleshVsBs = simulateCombat(strongAtk, ionDef, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, mulberry32(11), {
      defenderRace: 'kaelesh', // shield 600, hull 800
    });
    expect(rocktalShieldSim.rounds[0].defenderAbsorbed).toBe(400);
    expect(rocktalVsBs.rounds[0].defenderAbsorbed).toBe(450);
    expect(kaeleshVsBs.rounds[0].defenderAbsorbed).toBe(600);

    // 2) Rock'tal +15% hull lets Heavy Laser (base 800 hull + 100 shield = 900) survive a 1,000-damage Battleship shot!
    const heavyLaserDef = [{ ownerId: 'd', name: 'Def', units: { heavyLaser: 1 }, tech: { weapons: 0, shielding: 0, armour: 0 } }];
    const baseHlVsBs = simulateCombat(strongAtk, heavyLaserDef, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, () => 0.99);
    const rocktalHlVsBs = simulateCombat(strongAtk, heavyLaserDef, { metal: 0, crystal: 0, deuterium: 0 }, 0, 0.5, () => 0.99, {
      defenderRace: 'rocktal', // 800*1.15=920 hull + 90 shield = 1010 > 1000!
    });
    expect(baseHlVsBs.rounds[0].defenderRemaining.heavyLaser ?? 0).toBe(0);
    expect(rocktalHlVsBs.rounds[0].defenderRemaining.heavyLaser).toBe(1);

    // 3) End-to-end fleet attack in fleet.ts automatically applies targetPlanet.lifeform.race
    const atkPlayer = makePlayer({ id: 'p_atk', research: { computerTech: 2 } });
    const defPlayer = makePlayer({ id: 'p_def', primaryRace: 'mechas', research: { computerTech: 2 } });
    const atkPlanet = makePlanet({
      id: 'pl_atk',
      ownerId: 'p_atk',
      coords: { galaxy: 1, system: 10, position: 5 },
      ships: { battleship: 5 },
      resources: { metal: 50000, crystal: 50000, deuterium: 50000 },
    });
    const defPlanet = makePlanet({
      id: 'pl_def',
      ownerId: 'p_def',
      coords: { galaxy: 1, system: 10, position: 6 },
      defenses: { plasmaTurret: 2 },
      lifeform: createInitialLifeformState('mechas'),
    });
    const fleetState = makeState([atkPlayer, defPlayer], [atkPlanet, defPlanet]);
    const dispatched = dispatchFleet(fleetState, {
      ownerId: 'p_atk',
      originPlanetId: 'pl_atk',
      targetCoords: defPlanet.coords,
      mission: 'attack',
      ships: { battleship: 5 },
      now: 1000,
    });
    expect(dispatched.ok).toBe(true);
    const msgs = resolveDueFleets(fleetState, dispatched.fleet!.arrivesAt, mulberry32(99));
    const report = msgs.find((m) => m.combatReport)?.combatReport;
    expect(report).toBeDefined();
    // 2 Mechas Plasma Turrets = 2 * 3000 * 1.12 = 6720 damage in round 1
    expect(report!.rounds[0].defenderDamage).toBe(6720);
  });

  it('triggers Special Defense Tower Rapid Fire in simulateCombat (e.g., Human Orbital Railgun shredding Swarm Drones)', () => {
    // 1) Human Orbital Railgun (RF 8 vs swarmDrone) shreds 80 Swarm Drones
    const swarmVsRailgun = simulateCombat(
      [{ ownerId: 'a', name: 'Swarm', units: { swarmDrone: 80 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Aegis', units: { humanOrbitalRailgun: 6 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(404),
      { defenderRace: 'humans' },
    );
    // 6 Railguns with RF 8 average ~48 shots in round 1 (far above 6!)
    expect(swarmVsRailgun.rounds[0].defenderShots).toBeGreaterThan(25);
    expect(swarmVsRailgun.winner).toBe('defender');

    // 2) Mecha Tesla Coil (RF 3 vs battlecruiser, bomber) fires extra shots vs Bombers
    const bomberVsTesla = simulateCombat(
      [{ ownerId: 'a', name: 'Bombers', units: { bomber: 20 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Tesla', units: { mechaTeslaCoil: 10 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(505),
      { defenderRace: 'mechas' },
    );
    expect(bomberVsTesla.rounds[0].defenderShots).toBeGreaterThan(15);
    expect(bomberVsTesla.winner).toBe('defender');

    // 3) Kaelesh Void Prism (RF 4 vs bomber, massive shield 2400 * 1.2 = 2880)
    const bomberVsPrism = simulateCombat(
      [{ ownerId: 'a', name: 'Bombers', units: { bomber: 10 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Prism', units: { kaeleshVoidPrism: 8 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(606),
      { defenderRace: 'kaelesh' },
    );
    expect(bomberVsPrism.rounds[0].defenderShots).toBeGreaterThan(14);
    expect(bomberVsPrism.winner).toBe('defender');

    // 4) Rock'tal Magma Monolith (RF 3 vs cruiser)
    const cruiserVsMonolith = simulateCombat(
      [{ ownerId: 'a', name: 'Cruisers', units: { cruiser: 30 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      [{ ownerId: 'd', name: 'Monolith', units: { rocktalMagmaMonolith: 10 }, tech: { weapons: 0, shielding: 0, armour: 0 } }],
      { metal: 0, crystal: 0, deuterium: 0 },
      0,
      0.5,
      mulberry32(707),
      { defenderRace: 'rocktal' },
    );
    expect(cruiserVsMonolith.rounds[0].defenderShots).toBeGreaterThan(15);
    expect(cruiserVsMonolith.winner).toBe('defender');
  });
});

describe('Phase 5: Trade Hub, Morale & War Heat, Alliance Synergies, Auction & Activatable Items', () => {
  it('applies Public Morale tiers and War Heat penalties to production and Interplanetary Tourism', () => {
    const now = 1_700_000_000_000;
    const basePlanet = makePlanet({
      id: 'pl_eco',
      ownerId: 'p1',
      buildings: { metalMine: 12, crystalMine: 10, solarPlant: 18 },
      lifeform: { ...createInitialLifeformState('humans'), population: 2000 },
    });

    const prosperousPlayer = makePlayer({ id: 'p1', characterClass: 'general', morale: 92, warHeat: 0 });
    const stablePlayer = makePlayer({ id: 'p1', characterClass: 'general', morale: 70, warHeat: 0 });
    const crisisPlayer = makePlayer({ id: 'p1', characterClass: 'general', morale: 20, warHeat: 80 });

    expect(getMoraleTier(92).id).toBe('prosperous');
    expect(getMoraleTier(70).id).toBe('stable');
    expect(getMoraleTier(40).id).toBe('unrest');
    expect(getMoraleTier(20).id).toBe('crisis');

    const prodHigh = getProductionPerHour(basePlanet, prosperousPlayer, 5, undefined, now);
    const prodMid = getProductionPerHour(basePlanet, stablePlayer, 5, undefined, now);
    const prodLow = getProductionPerHour(basePlanet, crisisPlayer, 5, undefined, now);

    expect(prodHigh.metal).toBeGreaterThan(prodMid.metal);
    expect(prodMid.metal).toBeGreaterThan(prodLow.metal);

    const statePeace = makeState([prosperousPlayer], [basePlanet]);
    const stateWar = makeState([crisisPlayer], [basePlanet]);
    const sumPeace = getEmpireEconomySummary(statePeace, now);
    const sumWar = getEmpireEconomySummary(stateWar, now);

    expect(sumPeace.tourismPerHour.crystal).toBeGreaterThan(sumWar.tourismPerHour.crystal * 4);
    expect(sumPeace.tourismPerHour.darkMatter).toBeGreaterThan(sumWar.tourismPerHour.darkMatter * 4);
    expect(sumWar.targetMorale).toBeLessThan(sumPeace.targetMorale);
  });

  it('enforces Trade Agreement eligibility, max 5 partners cap, and passive production bonuses', () => {
    const now = 1_700_000_000_000;
    const human = makePlayer({
      id: 'p1',
      characterClass: 'general',
      allianceId: 'ally1',
      morale: 70,
      warHeat: 0,
      relations: { b1: 30, b2: 25, b3: 25, b4: 25, b5: 25, b6: 40, b_hostile: 0 },
    });
    const bots = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b_hostile'].map((id, idx) =>
      makePlayer({
        id,
        name: `Bot ${idx + 1}`,
        isBot: true,
        allianceId: id === 'b1' ? 'ally1' : undefined,
        relations: { p1: human.relations[id] ?? 0 },
      }),
    );
    const home = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      buildings: { metalMine: 12, crystalMine: 10, solarPlant: 18 },
    });
    const state = makeState([human, ...bots], [home]);
    state.alliances.ally1 = {
      id: 'ally1',
      tag: 'UNI',
      name: 'United',
      leaderId: 'p1',
      memberIds: ['p1', 'b1'],
      description: '',
      createdAt: now,
    };

    // Hostile/neutral bot without NAP/alliance/relation>=20 rejected
    expect(toggleTradeAgreement(state, 'b_hostile', now).ok).toBe(false);

    // Sign with ally (+6%) and 4 friendly bots (+4% each) = +22%
    for (const id of ['b1', 'b2', 'b3', 'b4', 'b5']) {
      expect(toggleTradeAgreement(state, id, now).ok).toBe(true);
    }
    // 6th partner rejected due to max 5 cap
    expect(toggleTradeAgreement(state, 'b6', now).ok).toBe(false);

    const bonusesPeace = getEmpireProductionBonuses(state, human);
    expect(bonusesPeace.tradeProdBonus).toBeCloseTo(0.22, 4);

    const baseProd = getProductionPerHour(home, human, 5, undefined, now);
    const boostedProd = getProductionPerHour(home, human, 5, undefined, now, bonusesPeace);
    expect(boostedProd.metal).toBeGreaterThan(baseProd.metal * 1.15);

    // High War Heat scales down effective trade production bonus
    human.warHeat = 50;
    const bonusesWar = getEmpireProductionBonuses(state, human);
    expect(bonusesWar.tradeProdBonus).toBeLessThan(bonusesPeace.tradeProdBonus);
  });

  it('activates all 5 Alliance Synergies across multi-race bot allies', () => {
    const now = 1_700_000_000_000;
    const human = makePlayer({ id: 'p1', allianceId: 'a_syn', primaryRace: 'humans' });
    const allyHumans = makePlayer({ id: 'b_hum', isBot: true, allianceId: 'a_syn', primaryRace: 'humans' });
    const allyRocktal = makePlayer({ id: 'b_roc', isBot: true, allianceId: 'a_syn', primaryRace: 'rocktal' });
    const allyMechas = makePlayer({ id: 'b_mec', isBot: true, allianceId: 'a_syn', primaryRace: 'mechas' });
    const allyKaelesh = makePlayer({ id: 'b_kae', isBot: true, allianceId: 'a_syn', primaryRace: 'kaelesh' });

    const state = makeState(
      [human, allyHumans, allyRocktal, allyMechas, allyKaelesh],
      [makePlanet({ id: 'pl1', ownerId: 'p1' })],
    );
    state.alliances.a_syn = {
      id: 'a_syn',
      tag: 'FED',
      name: 'Galactic Federation',
      leaderId: 'p1',
      memberIds: ['p1', 'b_hum', 'b_roc', 'b_mec', 'b_kae'],
      description: '',
      createdAt: now,
    };

    const syn = getAllianceSynergies(state, 'p1');
    expect(syn.inAlliance).toBe(true);
    expect(syn.allyCount).toBe(4);
    expect(syn.distinctAllyRaces).toHaveLength(4);
    expect(syn.culturalResearchSpeedBonus).toBe(0.04);
    expect(syn.culturalMcProdBonus).toBe(0.04);
    expect(syn.culturalShipyardSpeedBonus).toBe(0.05);
    expect(syn.culturalExpeditionBonus).toBe(0.08);
    expect(syn.researchTimeReduction).toBeCloseTo(0.16, 4);
    expect(syn.fuelReduction).toBe(0.15);
    expect(syn.acsDefendSpeedBonus).toBe(0.25);
    expect(syn.sharedIntelActive).toBe(true);
    expect(syn.espionageLevelBonus).toBe(2);
    expect(syn.allyContractRewardBonus).toBe(0.25);
  });

  it('handles live Auctioneer bidding and awards the item on round expiry', () => {
    const now = 1_700_000_000_000;
    const human = makePlayer({ id: 'p1', name: 'Commander' });
    const home = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      resources: { metal: 500_000, crystal: 500_000, deuterium: 500_000 },
    });
    const state = makeState([human], [home]);
    const hub = ensureEconomyHub(state, now, mulberry32(42));
    const auction = hub.auction!;
    const wonItemId = auction.itemId;
    const minNext = getMinNextAuctionBid(auction);

    // Bid below minimum is rejected
    const tooLow = placeAuctionBid(state, home.id, { metal: 100, crystal: 0, deuterium: 0 }, now);
    expect(tooLow.ok).toBe(false);

    // Valid bid succeeds, deducts resources, sets player as highest bidder
    const metalBefore = home.resources.metal;
    const okBid = placeAuctionBid(state, home.id, { metal: minNext, crystal: 0, deuterium: 0 }, now);
    expect(okBid.ok).toBe(true);
    expect(home.resources.metal).toBe(metalBefore - minNext);
    expect(hub.auction!.highestBidderId).toBe(human.id);
    expect(hub.auction!.currentBid).toBe(minNext);

    // Resolve after 10-minute timer ends -> item delivered to inventory & new round starts
    tickEconomyHub(state, auction.endsAt + 1000, 0, mulberry32(99));
    expect(human.inventory?.[wonItemId]).toBe(1);
    expect(hub.auction!.id).not.toBe(auction.id);
  });

  it('activates galactic_festival_pass, nanite_repair_kit, and emergency_shield_capacitor accurately', () => {
    const now = 1_700_000_000_000;
    const human = makePlayer({
      id: 'p1',
      morale: 45,
      warHeat: 50,
      inventory: {
        galactic_festival_pass: 1,
        nanite_repair_kit: 1,
        emergency_shield_capacitor: 1,
      },
      research: { computerTech: 2 },
      researchQueue: {
        id: 'rq1',
        itemType: 'research',
        targetId: 'energyTech',
        targetLevel: 1,
        startedAt: now,
        endsAt: now + 100_000,
        cost: { metal: 0, crystal: 800, deuterium: 400 },
      },
    });
    const home = makePlanet({
      id: 'pl1',
      ownerId: 'p1',
      coords: { galaxy: 1, system: 10, position: 5 },
      defenses: { heavyLaser: 1 },
      buildingQueue: [
        {
          id: 'bq1',
          itemType: 'building',
          targetId: 'metalMine',
          targetLevel: 2,
          startedAt: now,
          endsAt: now + 200_000,
          cost: { metal: 90, crystal: 22, deuterium: 0 },
        },
      ],
      shipyardQueue: [
        {
          id: 'sq1',
          itemType: 'ship',
          targetId: 'lightFighter',
          count: 5,
          startedAt: now,
          endsAt: now + 60_000,
          cost: { metal: 15000, crystal: 5000, deuterium: 0 },
        },
      ],
    });
    const attacker = makePlayer({ id: 'p_atk', research: { computerTech: 2 } });
    const atkPlanet = makePlanet({
      id: 'pl_atk',
      ownerId: 'p_atk',
      coords: { galaxy: 1, system: 10, position: 6 },
      ships: { battleship: 1 },
      resources: { metal: 50_000, crystal: 50_000, deuterium: 50_000 },
    });
    const state = makeState([human, attacker], [home, atkPlanet]);

    // 1) Galactic Festival Pass: +25 Morale, -20 War Heat
    const festRes = activateShopItem(state, home.id, 'galactic_festival_pass', now);
    expect(festRes.ok).toBe(true);
    expect(human.morale).toBe(70);
    expect(human.warHeat).toBe(30);

    // 2) Nanite Repair Kit: halves remaining time on Building, Shipyard, and Research queues
    const naniteRes = activateShopItem(state, home.id, 'nanite_repair_kit', now);
    expect(naniteRes.ok).toBe(true);
    expect(home.buildingQueue[0].endsAt).toBe(now + 100_000);
    expect(home.shipyardQueue[0].endsAt).toBe(now + 30_000);
    expect(human.researchQueue!.endsAt).toBe(now + 50_000);

    // 3) Emergency Shield Capacitor: sets 2h emergencyShieldUntil & +40% defense hull/shield lets Heavy Laser survive 1,000-dmg Battleship shot
    const shieldRes = activateShopItem(state, home.id, 'emergency_shield_capacitor', now);
    expect(shieldRes.ok).toBe(true);
    expect(home.emergencyShieldUntil).toBe(now + 2 * 60 * 60 * 1000);

    const raid = dispatchFleet(state, {
      ownerId: 'p_atk',
      originPlanetId: 'pl_atk',
      targetCoords: home.coords,
      mission: 'attack',
      ships: { battleship: 1 },
      now,
    });
    expect(raid.ok).toBe(true);
    // Arrival well within 2h shield capacitor window
    raid.fleet!.arrivesAt = now + 60_000;
    const msgs = resolveDueFleets(state, raid.fleet!.arrivesAt, () => 0.99);
    const report = msgs.find((m) => m.combatReport)?.combatReport;
    expect(report).toBeDefined();
    // Base Heavy Laser shield 100 * 1.4 = 140 absorbed, hull 800 * 1.4 = 1120 -> survives 1000 dmg!
    expect(report!.rounds[0].defenderAbsorbed).toBe(140);
    expect(report!.rounds[0].defenderRemaining.heavyLaser).toBe(1);
  });
});
