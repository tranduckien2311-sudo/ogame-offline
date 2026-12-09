import {
  BUILDINGS,
  DEFENSES,
  RESEARCHES,
  SHIPS,
} from '../data/coreCatalog';
import {
  LIFEFORMS_CATALOG,
  getLifeformBuildingCost,
  getLifeformTechCost,
} from '../data/lifeformsCatalog';
import { renderDiplomacyTemplate } from '../data/diplomacyTemplates';
import {
  BotArchetype,
  BuildingId,
  CombatSideInput,
  DefenseId,
  GameState,
  Planet,
  Player,
  ResearchId,
  Resources,
  ShipId,
  ShipMap,
  UnitMap,
} from '../types/game';
import {
  canAfford,
  getBuildingCost,
  getFleetCargoCapacity,
  getResearchCost,
  getStorageCapacity,
  meetsRequirements,
} from '../engine/formulas';
import { simulateCombat } from '../engine/combat';
import { dispatchFleet } from '../engine/fleet';
import {
  getPlayerPlanets,
  startBuildingUpgrade,
  startLifeformBuildingUpgrade,
  startResearchUpgrade,
  startShipyardBuild,
  upgradeLifeformTech,
} from '../engine/economy';
import { canUnlockLifeformTech, meetsLifeformBuildingRequirements } from '../engine/lifeforms';

const FLYABLE_SHIPS: ShipId[] = [
  'smallCargo',
  'largeCargo',
  'lightFighter',
  'heavyFighter',
  'cruiser',
  'battleship',
  'colonyShip',
  'recycler',
  'espionageProbe',
  'bomber',
  'destroyer',
  'deathstar',
  'battlecruiser',
  'reaper',
  'pathfinder',
  'logisticsCarrier',
  'aegisFrigate',
  'magmaBastion',
  'swarmDrone',
  'apexDreadnought',
  'voidStalker',
  'psionicLeviathan',
];

const COMBAT_SHIPS: ShipId[] = [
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
];

function getNextBotIntervalMs(bot: Player, ecoSpeed: number): number {
  const diffMult =
    bot.botDifficulty === 'hard' ? 0.7 : bot.botDifficulty === 'easy' ? 1.45 : 1.0;
  const speedScale = Math.max(0.4, Math.min(1.5, 5 / Math.max(1, ecoSpeed)));
  const base = (32_000 + Math.random() * 28_000) * diffMult * speedScale;
  return Math.max(12_000, Math.floor(base));
}

function getActiveFleetCount(state: GameState, playerId: string): number {
  return state.fleets.filter((f) => f.ownerId === playerId).length;
}

function getMaxFleetSlots(player: Player): number {
  return 1 + (player.research.computerTech ?? 0);
}

function arePeaceful(state: GameState, aId: string, bId: string): boolean {
  if (aId === bId) return true;
  const a = state.players[aId];
  const b = state.players[bId];
  if (!a || !b) return true;
  if (a.allianceId && b.allianceId && a.allianceId === b.allianceId) return true;

  const hasNap = state.pacts.some(
    (p) =>
      (p.type === 'nap' || p.type === 'alliance_ally') &&
      ((p.playerA === aId && p.playerB === bId) || (p.playerA === bId && p.playerB === aId))
  );
  if (hasNap) return true;

  const rel = a.relations[bId] ?? 0;
  return rel >= 35;
}

function isAtWar(state: GameState, aId: string, bId: string): boolean {
  return state.pacts.some(
    (p) =>
      p.type === 'war' &&
      ((p.playerA === aId && p.playerB === bId) || (p.playerA === bId && p.playerB === aId))
  );
}

function tryFleetSave(state: GameState, bot: Player, planet: Planet, now: number): boolean {
  const incomingAttack = state.fleets.find(
    (f) =>
      !f.returning &&
      (f.mission === 'attack' || f.mission === 'acs_attack') &&
      f.targetPlanetId === planet.id &&
      f.arrivesAt > now &&
      f.arrivesAt - now <= 15 * 60_000
  );

  if (!incomingAttack) return false;

  // Notify human player once if they are the attacker
  if (incomingAttack.ownerId === state.humanPlayerId) {
    const recentlyNotified = state.messages.some(
      (m) =>
        m.fromId === bot.id &&
        m.toId === state.humanPlayerId &&
        m.category === 'diplomacy' &&
        now - m.timestamp < 5 * 60_000 &&
        m.subject.includes('Cảnh báo tấn công')
    );

    if (!recentlyNotified) {
      const human = state.players[state.humanPlayerId];
      bot.relations[state.humanPlayerId] = Math.max(-100, (bot.relations[state.humanPlayerId] ?? 0) - 18);
      if (human) {
        human.relations[bot.id] = bot.relations[state.humanPlayerId];
      }
      state.messages.unshift({
        id: `msg_fs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        fromId: bot.id,
        fromName: bot.name,
        toId: state.humanPlayerId,
        category: 'diplomacy',
        subject: `Cảnh báo tấn công tại ${planet.name}`,
        body: renderDiplomacyTemplate(bot.botArchetype ?? 'miner', 'under_attack', {
          playerName: human?.name ?? 'Chỉ huy',
          botName: bot.name,
          planetName: planet.name,
        }),
        timestamp: now,
        read: false,
      });
    }
  }

  // Turtles with strong defenses might hold ground instead of running if no valuable fleet
  const saveShips: ShipMap = {};
  let totalShips = 0;
  for (const sId of FLYABLE_SHIPS) {
    const qty = planet.ships[sId] ?? 0;
    if (qty > 0) {
      saveShips[sId] = qty;
      totalShips += qty;
    }
  }

  if (totalShips === 0) return false;
  if (getActiveFleetCount(state, bot.id) >= getMaxFleetSlots(bot)) return false;

  const cargoCap = getFleetCargoCapacity(saveShips, bot);
  // Keep 15% deuterium reserve for fuel
  const usableDeut = Math.max(0, Math.floor(planet.resources.deuterium * 0.8));
  let remainingCap = cargoCap;
  const cargo: Resources = { metal: 0, crystal: 0, deuterium: 0 };

  cargo.deuterium = Math.min(usableDeut, remainingCap);
  remainingCap -= cargo.deuterium;
  cargo.crystal = Math.min(Math.floor(planet.resources.crystal), remainingCap);
  remainingCap -= cargo.crystal;
  cargo.metal = Math.min(Math.floor(planet.resources.metal), remainingCap);

  // Pick safe target: another owned planet -> deploy, else expedition to pos 16 of own system
  const otherPlanet = getPlayerPlanets(state, bot.id).find((p) => p.id !== planet.id);
  const res = dispatchFleet(state, {
    ownerId: bot.id,
    originPlanetId: planet.id,
    targetCoords: otherPlanet
      ? otherPlanet.coords
      : { galaxy: planet.coords.galaxy, system: planet.coords.system, position: 16 },
    mission: otherPlanet ? 'deploy' : 'expedition',
    ships: saveShips,
    cargo,
    speedPercent: 20,
    now,
  });

  return res.ok;
}

function stepBotBuilding(state: GameState, bot: Player, planet: Planet, now: number): void {
  if (planet.buildingQueue.length >= 2) return;

  if (planet.coords.isMoon) {
    const moonOrder: BuildingId[] = ['lunarBase', 'roboticsFactory', 'sensorPhalanx', 'shipyard', 'jumpGate'];
    for (const bId of moonOrder) {
      const def = BUILDINGS[bId];
      if (!def || !meetsRequirements(def.requires, planet, bot)) continue;
      const nextLvl = (planet.buildings[bId] ?? 0) + 1;
      if (nextLvl > 6) continue;
      const cost = getBuildingCost(bId, nextLvl);
      if (canAfford(planet.resources, cost)) {
        if (startBuildingUpgrade(state, planet.id, bId, now).ok) return;
      }
    }
    return;
  }

  const archetype: BotArchetype = bot.botArchetype ?? 'miner';

  // 1. Urgent Energy fix
  if (planet.energyProduced < planet.energyUsed) {
    const solarCost = getBuildingCost('solarPlant', (planet.buildings.solarPlant ?? 0) + 1);
    if (canAfford(planet.resources, solarCost)) {
      startBuildingUpgrade(state, planet.id, 'solarPlant', now);
      return;
    }
  }

  // 2. Storage check (>82% full)
  const cap = getStorageCapacity(planet);
  if (planet.resources.metal > cap.metal * 0.82) {
    if (startBuildingUpgrade(state, planet.id, 'metalStorage', now).ok) return;
  }
  if (planet.resources.crystal > cap.crystal * 0.82) {
    if (startBuildingUpgrade(state, planet.id, 'crystalStorage', now).ok) return;
  }
  if (planet.resources.deuterium > cap.deuterium * 0.82) {
    if (startBuildingUpgrade(state, planet.id, 'deuteriumTank', now).ok) return;
  }

  // 3. Lifeform building opportunity (30% chance when affordable)
  if (planet.lifeform && Math.random() < 0.32) {
    const lfCatalog = LIFEFORMS_CATALOG[planet.lifeform.race];
    const affordableLf = lfCatalog.buildings
      .filter((b) => meetsLifeformBuildingRequirements(planet, b))
      .map((b) => {
        const lvl = planet.lifeform!.buildings[b.id] ?? 0;
        const cost = getLifeformBuildingCost(b, lvl + 1);
        return { def: b, lvl, cost };
      })
      .filter((x) => x.lvl < 10 && canAfford(planet.resources, x.cost))
      .sort((a, b) => a.lvl - b.lvl);

    if (affordableLf.length > 0) {
      startLifeformBuildingUpgrade(state, planet.id, affordableLf[0].def.id, now);
      return;
    }
  }

  // 4. Archetype building priority list
  const mLvl = planet.buildings.metalMine ?? 0;
  const cLvl = planet.buildings.crystalMine ?? 0;
  const dLvl = planet.buildings.deuteriumSynthesizer ?? 0;
  const robLvl = planet.buildings.roboticsFactory ?? 0;
  const syLvl = planet.buildings.shipyard ?? 0;
  const labLvl = planet.buildings.researchLab ?? 0;

  const candidates: Array<{ id: BuildingId; score: number }> = [
    { id: 'metalMine', score: (archetype === 'miner' ? 120 : 95) - mLvl * 5 },
    { id: 'crystalMine', score: (archetype === 'miner' ? 115 : 88) - cLvl * 5.5 },
    { id: 'deuteriumSynthesizer', score: (archetype === 'fleeter' ? 112 : 82) - dLvl * 6 },
    { id: 'roboticsFactory', score: (archetype === 'turtle' ? 88 : 80) - robLvl * 9 },
    { id: 'shipyard', score: (archetype === 'fleeter' || archetype === 'raider' ? 105 : archetype === 'turtle' ? 95 : 65) - syLvl * 10 },
    { id: 'researchLab', score: (archetype === 'miner' ? 80 : 85) - labLvl * 10 },
    { id: 'naniteFactory', score: robLvl >= 10 ? 140 : 0 },
  ];

  candidates.sort((a, b) => b.score - a.score);

  for (const cand of candidates) {
    if (cand.score <= 0) continue;
    const def = BUILDINGS[cand.id];
    if (!def || !meetsRequirements(def.requires, planet, bot)) continue;
    const nextLvl = (planet.buildings[cand.id] ?? 0) + 1;
    if (nextLvl > 24) continue;
    const cost = getBuildingCost(cand.id, nextLvl);
    if (canAfford(planet.resources, cost)) {
      if (startBuildingUpgrade(state, planet.id, cand.id, now).ok) return;
    }
  }
}

function stepBotResearch(state: GameState, bot: Player, planet: Planet, now: number): void {
  // Also try upgrading a Lifeform Tech if population unlocked & affordable
  if (planet.lifeform && Math.random() < 0.35) {
    const lfCatalog = LIFEFORMS_CATALOG[planet.lifeform.race];
    for (const tech of lfCatalog.techs) {
      if (!canUnlockLifeformTech(planet, tech)) continue;
      const cur = planet.lifeform.techSlots[tech.slot]?.level ?? 0;
      if (cur >= 6) continue;
      const cost = getLifeformTechCost(tech, cur + 1);
      if (canAfford(planet.resources, cost)) {
        upgradeLifeformTech(state, planet.id, tech.id);
        break;
      }
    }
  }

  if (bot.researchQueue) return;
  if ((planet.buildings.researchLab ?? 0) <= 0) return;

  const archetype: BotArchetype = bot.botArchetype ?? 'miner';
  const pool: ResearchId[] =
    archetype === 'miner'
      ? ['energyTech', 'plasmaTech', 'computerTech', 'astrophysics', 'combustionDrive', 'armourTech', 'shieldingTech']
      : archetype === 'turtle'
        ? ['energyTech', 'laserTech', 'ionTech', 'plasmaTech', 'shieldingTech', 'armourTech', 'weaponsTech']
        : archetype === 'fleeter'
          ? ['combustionDrive', 'impulseDrive', 'hyperspaceTech', 'hyperspaceDrive', 'weaponsTech', 'shieldingTech', 'armourTech', 'computerTech', 'espionageTech']
          : ['combustionDrive', 'impulseDrive', 'weaponsTech', 'espionageTech', 'computerTech', 'armourTech', 'shieldingTech'];

  const scored = pool
    .map((id) => ({ id, lvl: bot.research[id] ?? 0 }))
    .filter((x) => x.lvl < 12)
    .sort((a, b) => a.lvl - b.lvl);

  for (const item of scored) {
    const def = RESEARCHES[item.id];
    if (!def || !meetsRequirements(def.requires, planet, bot)) continue;
    const cost = getResearchCost(item.id, item.lvl + 1);
    if (canAfford(planet.resources, cost)) {
      if (startResearchUpgrade(state, bot.id, planet.id, item.id, now).ok) return;
    }
  }
}

function stepBotShipyard(state: GameState, bot: Player, planet: Planet, now: number): void {
  if (planet.shipyardQueue.length >= 2) return;
  if ((planet.buildings.shipyard ?? 0) <= 0) return;

  const archetype: BotArchetype = bot.botArchetype ?? 'miner';

  // Ensure minimum cargo & probes
  if ((planet.ships.smallCargo ?? 0) < 4) {
    if (startShipyardBuild(state, planet.id, 'ship', 'smallCargo', 2, now).ok) return;
  }
  if ((planet.ships.espionageProbe ?? 0) < 3 && (archetype === 'fleeter' || archetype === 'raider')) {
    if (startShipyardBuild(state, planet.id, 'ship', 'espionageProbe', 2, now).ok) return;
  }

  // Turtles & Miners build defenses
  const buildDefenseChance =
    archetype === 'turtle' ? 0.78 : archetype === 'miner' ? 0.45 : archetype === 'fleeter' ? 0.15 : 0.1;

  if (Math.random() < buildDefenseChance) {
    const defenseOptions: DefenseId[] = [
      'plasmaTurret',
      'gaussCannon',
      'heavyLaser',
      'ionCannon',
      'lightLaser',
      'rocketLauncher',
    ];
    // Shield domes first if turtle and not built
    if (archetype === 'turtle' && (planet.defenses.smallShieldDome ?? 0) === 0) {
      if (startShipyardBuild(state, planet.id, 'defense', 'smallShieldDome', 1, now).ok) return;
    }
    if (archetype === 'turtle' && (planet.defenses.largeShieldDome ?? 0) === 0) {
      if (startShipyardBuild(state, planet.id, 'defense', 'largeShieldDome', 1, now).ok) return;
    }

    for (const dId of defenseOptions) {
      const def = DEFENSES[dId];
      if (!def || !meetsRequirements(def.requires, planet, bot)) continue;
      const qty = dId === 'rocketLauncher' || dId === 'lightLaser' ? 5 : 2;
      const totalCost: Resources = {
        metal: def.cost.metal * qty,
        crystal: def.cost.crystal * qty,
        deuterium: def.cost.deuterium * qty,
      };
      if (canAfford(planet.resources, totalCost)) {
        if (startShipyardBuild(state, planet.id, 'defense', dId, qty, now).ok) return;
      }
    }
  }

  // Fleeters & Raiders build combat ships aggressively
  const shipPriority: ShipId[] =
    archetype === 'fleeter'
      ? ['battlecruiser', 'battleship', 'cruiser', 'heavyFighter', 'lightFighter', 'recycler', 'largeCargo']
      : archetype === 'raider'
        ? ['cruiser', 'battleship', 'lightFighter', 'smallCargo', 'heavyFighter', 'pathfinder']
        : archetype === 'miner'
          ? ['largeCargo', 'smallCargo', 'crawler', 'lightFighter']
          : ['smallCargo', 'lightFighter'];

  for (const sId of shipPriority) {
    const def = SHIPS[sId];
    if (!def || !meetsRequirements(def.requires, planet, bot)) continue;
    const qty = sId === 'lightFighter' || sId === 'smallCargo' ? 4 : 2;
    const totalCost: Resources = {
      metal: def.cost.metal * qty,
      crystal: def.cost.crystal * qty,
      deuterium: def.cost.deuterium * qty,
    };
    if (canAfford(planet.resources, totalCost)) {
      if (startShipyardBuild(state, planet.id, 'ship', sId, qty, now).ok) return;
    }
  }
}

function stepBotOffensiveOperations(state: GameState, bot: Player, planet: Planet, now: number): void {
  const archetype: BotArchetype = bot.botArchetype ?? 'miner';
  if (getActiveFleetCount(state, bot.id) >= getMaxFleetSlots(bot)) return;

  // Discoverer bots occasionally run expeditions
  if (bot.characterClass === 'discoverer' && Math.random() < 0.25) {
    const expShips: ShipMap = {};
    if ((planet.ships.pathfinder ?? 0) > 0) expShips.pathfinder = 1;
    if ((planet.ships.smallCargo ?? 0) >= 2) expShips.smallCargo = 2;
    if ((planet.ships.lightFighter ?? 0) >= 2) expShips.lightFighter = 2;
    if (Object.keys(expShips).length > 0) {
      dispatchFleet(state, {
        ownerId: bot.id,
        originPlanetId: planet.id,
        targetCoords: { galaxy: planet.coords.galaxy, system: planet.coords.system, position: 16 },
        mission: 'expedition',
        ships: expShips,
        now,
      });
      return;
    }
  }

  // Only fleeters, raiders, or bots actively at war launch raids
  const raidChance = archetype === 'raider' ? 0.55 : archetype === 'fleeter' ? 0.38 : 0.08;
  if (Math.random() > raidChance) return;

  // Gather available attack force (leave 20% home for defense unless raider)
  const attackShips: ShipMap = {};
  let combatCount = 0;
  for (const sId of COMBAT_SHIPS) {
    const qty = planet.ships[sId] ?? 0;
    const sendQty = archetype === 'raider' ? qty : Math.floor(qty * 0.85);
    if (sendQty > 0) {
      attackShips[sId] = sendQty;
      combatCount += sendQty;
    }
  }

  if (combatCount < 3) return;

  // Bring cargo ships to carry loot
  if ((planet.ships.largeCargo ?? 0) > 0) {
    attackShips.largeCargo = Math.min(5, planet.ships.largeCargo!);
  } else if ((planet.ships.smallCargo ?? 0) > 0) {
    attackShips.smallCargo = Math.min(8, planet.ships.smallCargo!);
  }

  // Pick up to 5 candidate enemy planets in the same galaxy
  const candidates = Object.values(state.planets).filter((target) => {
    if (target.ownerId === bot.id) return false;
    if (target.coords.galaxy !== planet.coords.galaxy) return false;
    if (arePeaceful(state, bot.id, target.ownerId)) return false;

    // Truce Jammer protection: bots skip spying/attacking this planet while active
    if (target.truceUntil && target.truceUntil > now) {
      return false;
    }

    // Protect brand-new human player during first 8 minutes unless at war
    if (
      target.ownerId === state.humanPlayerId &&
      !isAtWar(state, bot.id, state.humanPlayerId) &&
      now - state.createdAt < 8 * 60_000
    ) {
      return false;
    }

    // Avoid sending multiple simultaneous raids from same bot to same planet
    const alreadyAttacking = state.fleets.some(
      (f) => f.ownerId === bot.id && !f.returning && f.targetPlanetId === target.id && f.mission === 'attack'
    );
    return !alreadyAttacking;
  });

  if (candidates.length === 0) return;

  // Sort by proximity & evaluate top 3 via combat pre-simulation
  candidates.sort(
    (a, b) =>
      Math.abs(a.coords.system - planet.coords.system) -
      Math.abs(b.coords.system - planet.coords.system)
  );

  const attackerCargo = getFleetCargoCapacity(attackShips, bot);
  const attackerSide: CombatSideInput = {
    ownerId: bot.id,
    name: bot.name,
    units: { ...attackShips },
    tech: {
      weapons: bot.research.weaponsTech ?? 0,
      shielding: bot.research.shieldingTech ?? 0,
      armour: bot.research.armourTech ?? 0,
    },
  };

  for (const target of candidates.slice(0, 4)) {
    const defender = state.players[target.ownerId];
    if (!defender) continue;

    // 25% chance to scout first if bot has espionage probes
    if ((planet.ships.espionageProbe ?? 0) >= 1 && Math.random() < 0.25) {
      dispatchFleet(state, {
        ownerId: bot.id,
        originPlanetId: planet.id,
        targetCoords: target.coords,
        mission: 'espionage',
        ships: { espionageProbe: 1 },
        now,
      });
      return;
    }

    const defenderUnits: UnitMap = {
      ...target.ships,
      ...target.defenses,
    };

    const defenderSide: CombatSideInput = {
      ownerId: defender.id,
      name: defender.name,
      units: defenderUnits,
      tech: {
        weapons: defender.research.weaponsTech ?? 0,
        shielding: defender.research.shieldingTech ?? 0,
        armour: defender.research.armourTech ?? 0,
      },
    };

    // Deterministic pre-simulation to check profitability
    let seed = 42;
    const simRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const sim = simulateCombat(
      [attackerSide],
      [defenderSide],
      target.resources,
      attackerCargo,
      state.settings.debrisFactor,
      simRng,
      { defenderRace: target.lifeform?.race }
    );

    const lootValue = sim.loot.metal + sim.loot.crystal + sim.loot.deuterium;
    const lossValue =
      sim.attackerLosses.metal + sim.attackerLosses.crystal + sim.attackerLosses.deuterium;
    const warBonus = isAtWar(state, bot.id, defender.id) ? 0.65 : 1.15;

    if (sim.winner === 'attacker' && lootValue > Math.max(400, lossValue * warBonus)) {
      const dispatched = dispatchFleet(state, {
        ownerId: bot.id,
        originPlanetId: planet.id,
        targetCoords: target.coords,
        mission: 'attack',
        ships: attackShips,
        now,
      });
      if (dispatched.ok) return;
    }
  }
}

export function stepDueBots(state: GameState, now: number): void {
  // Cap bot decisions per tick so instant multi-hour offline catch-up stays snappy
  let stepped = 0;
  const MAX_BOTS_PER_TICK = 24;

  for (const bot of Object.values(state.players)) {
    if (!bot.isBot) continue;
    if ((bot.botNextActionAt ?? 0) > now) continue;
    if (stepped >= MAX_BOTS_PER_TICK) break;

    stepped++;
    bot.botNextActionAt = now + getNextBotIntervalMs(bot, state.settings.ecoSpeed);

    const botPlanets = getPlayerPlanets(state, bot.id);
    if (botPlanets.length === 0) continue;

    for (const planet of botPlanets) {
      // Priority 1: Emergency Fleet Save against incoming attack
      const saved = tryFleetSave(state, bot, planet, now);
      if (saved) continue;

      // Priority 2: Build economy, lifeforms, research, fleet/defenses
      stepBotBuilding(state, bot, planet, now);
      stepBotResearch(state, bot, planet, now);
      stepBotShipyard(state, bot, planet, now);

      // Priority 3: Scout, simulate & launch profitable raids / expeditions
      stepBotOffensiveOperations(state, bot, planet, now);
    }
  }
}
