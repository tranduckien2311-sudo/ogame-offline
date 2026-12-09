import {
  BUILDINGS,
  CHARACTER_CLASSES,
  DEFENSES,
  MOON_ALLOWED_BUILDINGS,
  RESEARCHES,
  SHIPS,
} from '../data/coreCatalog';
import {
  LIFEFORMS_CATALOG,
  getLifeformBuildingCost,
  getLifeformBuildingDef,
  getLifeformTechCost,
  getLifeformTechDef,
} from '../data/lifeformsCatalog';
import { PRESET_ALLIANCES } from '../data/diplomacyTemplates';
import {
  Alliance,
  BotArchetype,
  BuildingId,
  CharacterClass,
  Coordinates,
  DefenseId,
  GameState,
  LifeformRace,
  Planet,
  Player,
  QueueItem,
  ResearchId,
  Resources,
  ShipId,
  UniverseSettings,
} from '../types/game';
import {
  canAfford,
  getActivePlayerBuffValue,
  getBuildTimeMs,
  getBuildingCost,
  getProductionPerHour,
  getResearchCost,
  getResearchTimeMs,
  getShipyardUnitTimeMs,
  getStorageCapacity,
  isOfficerActive,
  meetsRequirements,
} from './formulas';
import { createMoonForPlanet, resolveDueFleets } from './fleet';
import {
  ensureEconomyHub,
  getAllianceSynergies,
  getEmpireProductionBonuses,
  tickEconomyHub,
} from './economyHub';

export { createMoonForPlanet };
import {
  canUnlockLifeformTech,
  createInitialLifeformState,
  getEffectiveLifeformBuildingCost,
  getLifeformBonuses,
  meetsLifeformBuildingRequirements,
  tickLifeformPlanet,
} from './lifeforms';
import { stepDueBots } from '../ai/botEngine';
import { checkAlliedAcsDefendResponse } from '../ai/diplomacy';

const GAME_VERSION = '1.0.0';

const BOT_PROFILES: Array<{
  name: string;
  planetName: string;
  archetype: BotArchetype;
  characterClass: CharacterClass;
  race: LifeformRace;
  difficulty: 'easy' | 'normal' | 'hard';
}> = [
  // 6 Miners
  { name: 'Thương Đế Kaelen', planetName: 'Aurum Prime', archetype: 'miner', characterClass: 'collector', race: 'rocktal', difficulty: 'normal' },
  { name: 'Địa Chất Sư Borin', planetName: 'Granite Hold', archetype: 'miner', characterClass: 'collector', race: 'rocktal', difficulty: 'normal' },
  { name: 'Nữ Hoàng Lyra', planetName: 'Veridia IV', archetype: 'miner', characterClass: 'collector', race: 'humans', difficulty: 'easy' },
  { name: 'Kỹ Sư Solis', planetName: 'Helios Basin', archetype: 'miner', characterClass: 'discoverer', race: 'kaelesh', difficulty: 'normal' },
  { name: 'Tài Phiệt Orion', planetName: 'Midas Reach', archetype: 'miner', characterClass: 'collector', race: 'rocktal', difficulty: 'hard' },
  { name: 'Học Giả Mira', planetName: 'Aetheris', archetype: 'miner', characterClass: 'discoverer', race: 'kaelesh', difficulty: 'easy' },

  // 6 Turtles
  { name: 'Pháo Đài Vaelor', planetName: 'Bastion IX', archetype: 'turtle', characterClass: 'collector', race: 'rocktal', difficulty: 'normal' },
  { name: 'Thiết Giáp Dorn', planetName: 'Ironwall', archetype: 'turtle', characterClass: 'general', race: 'rocktal', difficulty: 'hard' },
  { name: 'Hộ Vệ Selene', planetName: 'Aegis Citadel', archetype: 'turtle', characterClass: 'collector', race: 'humans', difficulty: 'normal' },
  { name: 'Cổ Thạch Gorak', planetName: 'Obsidian Core', archetype: 'turtle', characterClass: 'collector', race: 'rocktal', difficulty: 'normal' },
  { name: 'Lõi Thép Unit-7', planetName: 'Fortress Zero', archetype: 'turtle', characterClass: 'general', race: 'mechas', difficulty: 'hard' },
  { name: 'Vệ Binh Cassian', planetName: 'Sentinel V', archetype: 'turtle', characterClass: 'collector', race: 'humans', difficulty: 'easy' },

  // 6 Fleeters
  { name: 'Đô Đốc Vex', planetName: 'Valkyrie Dock', archetype: 'fleeter', characterClass: 'general', race: 'mechas', difficulty: 'hard' },
  { name: 'Tướng Quân Kratos', planetName: 'Ares Orbital', archetype: 'fleeter', characterClass: 'general', race: 'humans', difficulty: 'normal' },
  { name: 'Cơ Giới Alpha-9', planetName: 'Cyberia Prime', archetype: 'fleeter', characterClass: 'general', race: 'mechas', difficulty: 'hard' },
  { name: 'Tinh Vân Zeph', planetName: 'Nebula Gate', archetype: 'fleeter', characterClass: 'discoverer', race: 'kaelesh', difficulty: 'normal' },
  { name: 'Nữ Tướng Nova', planetName: 'Supernova VII', archetype: 'fleeter', characterClass: 'general', race: 'humans', difficulty: 'normal' },
  { name: 'Bóng Ma Nyx', planetName: 'Eclipse Station', archetype: 'fleeter', characterClass: 'discoverer', race: 'kaelesh', difficulty: 'easy' },

  // 6 Raiders
  { name: 'Hải Tặc Draven', planetName: 'Corsair Cove', archetype: 'raider', characterClass: 'general', race: 'mechas', difficulty: 'hard' },
  { name: 'Lưỡi Hái Raze', planetName: 'Bloodrock', archetype: 'raider', characterClass: 'general', race: 'mechas', difficulty: 'normal' },
  { name: 'Bão Lửa Ignis', planetName: 'Cinderfall', archetype: 'raider', characterClass: 'general', race: 'humans', difficulty: 'normal' },
  { name: 'Kẻ Săn Talon', planetName: 'Raptor Nest', archetype: 'raider', characterClass: 'discoverer', race: 'kaelesh', difficulty: 'easy' },
  { name: 'Tử Thần Malakor', planetName: 'Dread Spire', archetype: 'raider', characterClass: 'general', race: 'mechas', difficulty: 'hard' },
  { name: 'Du Mục Kora', planetName: 'Drift Haven', archetype: 'raider', characterClass: 'discoverer', race: 'humans', difficulty: 'easy' },
];

export const DEFAULT_UNIVERSE_SETTINGS: UniverseSettings = {
  name: 'Thiên Hà Andromeda-X',
  ecoSpeed: 5,
  fleetSpeed: 2,
  researchSpeed: 10,
  debrisFactor: 0.5,
  galaxies: 2,
  systemsPerGalaxy: 50,
  pauseWhenClosed: false,
};

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function coordKey(c: Coordinates): string {
  return `${c.galaxy}:${c.system}:${c.position}`;
}

function getTempRangeForPosition(position: number): { tempMin: number; tempMax: number } {
  const baseMax = Math.max(-40, 140 - position * 12);
  return { tempMin: baseMax - 40, tempMax: baseMax };
}

function subtractResources(res: Resources, cost: Resources): void {
  res.metal = Math.max(0, res.metal - cost.metal);
  res.crystal = Math.max(0, res.crystal - cost.crystal);
  res.deuterium = Math.max(0, res.deuterium - cost.deuterium);
}

function addResources(res: Resources, delta: Resources): void {
  res.metal += delta.metal;
  res.crystal += delta.crystal;
  res.deuterium += delta.deuterium;
}

export function createStarterPlanet(
  id: string,
  ownerId: string,
  name: string,
  coords: Coordinates,
  race: LifeformRace,
  now: number,
  isHuman: boolean,
  archetype?: BotArchetype
): Planet {
  const { tempMin, tempMax } = getTempRangeForPosition(coords.position);
  const planet: Planet = {
    id,
    ownerId,
    name,
    coords,
    fieldsMax: isHuman ? 210 : 175 + Math.floor(Math.random() * 55),
    tempMin,
    tempMax,
    resources: isHuman
      ? { metal: 1800, crystal: 1000, deuterium: 400 }
      : { metal: 1600, crystal: 900, deuterium: 350 },
    energyProduced: 40,
    energyUsed: 20,
    buildings: {
      metalMine: isHuman ? 2 : 2,
      crystalMine: isHuman ? 1 : 1,
      deuteriumSynthesizer: 1,
      solarPlant: 2,
      roboticsFactory: 1,
      shipyard: isHuman ? 1 : 1,
      researchLab: 1,
    },
    ships: isHuman
      ? { smallCargo: 1, espionageProbe: 2 }
      : { smallCargo: 1, espionageProbe: 1 },
    defenses: {},
    buildingQueue: [],
    shipyardQueue: [],
    lifeform: createInitialLifeformState(race),
    debris: { metal: 0, crystal: 0 },
    hasMoon: false,
    lastUpdated: now,
  };

  if (!isHuman && archetype) {
    if (archetype === 'miner') {
      planet.buildings.metalMine = 4;
      planet.buildings.crystalMine = 3;
      planet.buildings.solarPlant = 4;
      planet.ships.smallCargo = 2;
    } else if (archetype === 'turtle') {
      planet.buildings.metalMine = 3;
      planet.buildings.crystalMine = 2;
      planet.buildings.solarPlant = 3;
      planet.buildings.shipyard = 2;
      planet.defenses.rocketLauncher = 6;
      planet.defenses.lightLaser = 3;
    } else if (archetype === 'fleeter') {
      planet.buildings.metalMine = 3;
      planet.buildings.crystalMine = 2;
      planet.buildings.deuteriumSynthesizer = 2;
      planet.buildings.solarPlant = 4;
      planet.buildings.shipyard = 2;
      planet.ships.lightFighter = 4;
      planet.ships.smallCargo = 2;
      planet.ships.espionageProbe = 3;
    } else if (archetype === 'raider') {
      planet.buildings.metalMine = 3;
      planet.buildings.crystalMine = 2;
      planet.buildings.solarPlant = 3;
      planet.buildings.shipyard = 2;
      planet.ships.lightFighter = 5;
      planet.ships.smallCargo = 3;
      planet.ships.espionageProbe = 2;
    }
  }

  return planet;
}

export function createNewUniverse(
  playerName: string,
  characterClass: CharacterClass,
  primaryRace: LifeformRace,
  customSettings?: Partial<UniverseSettings>
): GameState {
  const now = Date.now();
  const settings: UniverseSettings = {
    ...DEFAULT_UNIVERSE_SETTINGS,
    ...customSettings,
  };

  const humanPlayerId = 'player_human';
  const occupied = new Set<string>();

  const humanCoords: Coordinates = {
    galaxy: 1,
    system: 15 + Math.floor(Math.random() * 20),
    position: 5 + Math.floor(Math.random() * 5),
  };
  occupied.add(coordKey(humanCoords));

  const players: Record<string, Player> = {};
  const planets: Record<string, Planet> = {};
  const alliances: Record<string, Alliance> = {};

  // Human player
  players[humanPlayerId] = {
    id: humanPlayerId,
    name: playerName.trim() || 'Chỉ Huy',
    isBot: false,
    characterClass,
    primaryRace,
    research: {
      energyTech: 1,
      combustionDrive: 1,
      espionageTech: 1,
      computerTech: 1,
    },
    researchQueue: null,
    points: { economy: 0, research: 0, military: 0, total: 0 },
    relations: {},
    darkMatter: 30_000,
    officers: {},
    inventory: {},
    tradePartnerIds: [],
    warHeat: 0,
    morale: 70,
    activeBuffs: [],
    safeExpeditionCharges: 0,
  };

  const humanPlanet = createStarterPlanet(
    'planet_home',
    humanPlayerId,
    'Hành Tinh Mẹ',
    humanCoords,
    primaryRace,
    now,
    true
  );
  planets[humanPlanet.id] = humanPlanet;

  // Pick unique coords helper
  const pickCoords = (galaxyHint: number): Coordinates => {
    for (let tries = 0; tries < 200; tries++) {
      const galaxy = ((galaxyHint - 1) % settings.galaxies) + 1;
      const system = 1 + Math.floor(Math.random() * settings.systemsPerGalaxy);
      const position = 3 + Math.floor(Math.random() * 10);
      const c: Coordinates = { galaxy, system, position };
      const k = coordKey(c);
      if (!occupied.has(k)) {
        occupied.add(k);
        return c;
      }
    }
    return { galaxy: 1, system: 1, position: 1 };
  };

  // Spawn 24 bots evenly across galaxies
  const botIds: string[] = [];
  BOT_PROFILES.forEach((profile, index) => {
    const botId = `bot_${index + 1}`;
    botIds.push(botId);

    // Put some bots close to human in Galaxy 1, rest distributed across Galaxy 1 & 2
    const galaxyHint = index < 14 ? 1 : 2;
    let coords: Coordinates;
    if (index < 4) {
      // Nearby neighbors within +-4 systems for immediate galaxy interaction
      const nearbySystem = Math.max(
        1,
        Math.min(settings.systemsPerGalaxy, humanCoords.system + (index % 2 === 0 ? index + 1 : -(index + 1)))
      );
      const pos = 4 + ((index * 3) % 8);
      const candidate: Coordinates = { galaxy: 1, system: nearbySystem, position: pos };
      if (!occupied.has(coordKey(candidate))) {
        occupied.add(coordKey(candidate));
        coords = candidate;
      } else {
        coords = pickCoords(galaxyHint);
      }
    } else {
      coords = pickCoords(galaxyHint);
    }

    const baseRel =
      profile.archetype === 'miner'
        ? 15
        : profile.archetype === 'turtle'
          ? 5
          : profile.archetype === 'fleeter'
            ? -5
            : -15;

    const botPlayer: Player = {
      id: botId,
      name: profile.name,
      isBot: true,
      characterClass: profile.characterClass,
      primaryRace: profile.race,
      research: {
        energyTech: 1,
        combustionDrive: profile.archetype === 'fleeter' || profile.archetype === 'raider' ? 2 : 1,
        espionageTech: 1,
        computerTech: 1,
        weaponsTech: profile.archetype === 'raider' ? 1 : 0,
        armourTech: profile.archetype === 'turtle' ? 1 : 0,
      },
      researchQueue: null,
      points: { economy: 0, research: 0, military: 0, total: 0 },
      botArchetype: profile.archetype,
      botDifficulty: profile.difficulty,
      botNextActionAt: now + 15_000 + Math.floor(Math.random() * 45_000),
      relations: {
        [humanPlayerId]: baseRel,
      },
    };

    players[humanPlayerId].relations[botId] = baseRel;
    players[botId] = botPlayer;

    const botPlanet = createStarterPlanet(
      `planet_${botId}_1`,
      botId,
      profile.planetName,
      coords,
      profile.race,
      now,
      false,
      profile.archetype
    );
    planets[botPlanet.id] = botPlanet;
  });

  // Create 4 preset bot alliances & assign matching bots (leave ~6 bots independent)
  PRESET_ALLIANCES.forEach((preset) => {
    alliances[preset.id] = {
      id: preset.id,
      tag: preset.tag,
      name: preset.name,
      leaderId: '',
      memberIds: [],
      description: preset.description,
      createdAt: now,
    };
  });

  for (const botId of botIds) {
    const bot = players[botId];
    // ~75% of bots belong to one of the 4 alliances
    const idxNum = Number(botId.replace('bot_', ''));
    if (idxNum % 4 === 0) continue; // keep some solo bots for inviting to player's alliance

    const candidate = PRESET_ALLIANCES.find(
      (a) =>
        a.preferredArchetypes.includes(bot.botArchetype ?? 'miner') &&
        alliances[a.id].memberIds.length < 5
    );
    if (candidate) {
      const ally = alliances[candidate.id];
      ally.memberIds.push(botId);
      if (!ally.leaderId) ally.leaderId = botId;
      bot.allianceId = ally.id;
    }
  }

  // Ensure every preset alliance has a leader
  for (const ally of Object.values(alliances)) {
    if (!ally.leaderId && ally.memberIds.length > 0) {
      ally.leaderId = ally.memberIds[0];
    }
  }

  // Set friendly bot-to-bot relations inside alliances
  for (const ally of Object.values(alliances)) {
    for (const a of ally.memberIds) {
      for (const b of ally.memberIds) {
        if (a !== b) {
          players[a].relations[b] = 75;
        }
      }
    }
  }

  const state: GameState = {
    version: GAME_VERSION,
    createdAt: now,
    lastSavedAt: now,
    paused: false,
    humanPlayerId,
    settings,
    players,
    planets,
    fleets: [],
    alliances,
    pacts: [],
    messages: [
      {
        id: makeId('msg'),
        fromId: 'system',
        fromName: 'Trung Tâm Chỉ Huy Thiên Hà',
        toId: humanPlayerId,
        category: 'system',
        subject: 'Chào mừng đến với OGame Offline!',
        body: `Chào Chỉ huy ${players[humanPlayerId].name}! Hành tinh mẹ của ngài tại [${humanCoords.galaxy}:${humanCoords.system}:${humanCoords.position}] đã sẵn sàng hoạt động. Hãy nâng cấp các mỏ tài nguyên, phát triển Chủng tộc ${LIFEFORMS_CATALOG[primaryRace].nameVi}, xây dựng hạm đội và thiết lập ngoại giao với 24 đế chế AI trong thiên hà!`,
        timestamp: now,
        read: false,
      },
    ],
  };

  ensureEconomyHub(state, now);
  recalculateAllPoints(state);
  return state;
}

export function getPlayerPlanets(state: GameState, playerId: string): Planet[] {
  return Object.values(state.planets).filter((p) => p.ownerId === playerId);
}

export function getUsedFields(planet: Planet): number {
  let total = 0;
  for (const lvl of Object.values(planet.buildings)) {
    total += lvl ?? 0;
  }
  return total;
}

export function isBuildingAllowedOnPlanet(buildingId: BuildingId, planet: Planet): boolean {
  const def = BUILDINGS[buildingId];
  if (!def) return false;
  if (planet.coords.isMoon) {
    return MOON_ALLOWED_BUILDINGS.has(buildingId);
  }
  return !def.moonOnly;
}

export function canBuildShipOnPlanet(
  shipId: ShipId,
  planet: Planet,
  player: Player,
): { ok: boolean; error?: string; lockType?: 'class' | 'race' | 'requirements' } {
  const def = SHIPS[shipId];
  if (!def) return { ok: false, error: 'Loại tàu không hợp lệ.' };

  if (def.classOnly && player.characterClass !== def.classOnly) {
    const className = CHARACTER_CLASSES[def.classOnly].nameVi;
    return {
      ok: false,
      lockType: 'class',
      error: `${def.nameVi} là tàu độc quyền của Hệ phái ${className}.`,
    };
  }

  if (def.raceOnly) {
    const planetRace = planet.lifeform?.race;
    if (planetRace !== def.raceOnly) {
      const raceName = LIFEFORMS_CATALOG[def.raceOnly].nameVi;
      return {
        ok: false,
        lockType: 'race',
        error: `${def.nameVi} là tàu độc quyền của Chủng tộc ${raceName} (hành tinh phải mang chủng tộc này).`,
      };
    }
  }

  if (!meetsRequirements(def.requires, planet, player)) {
    return {
      ok: false,
      lockType: 'requirements',
      error: 'Chưa đủ công trình hoặc công nghệ để đóng tàu này.',
    };
  }

  return { ok: true };
}

export function canBuildDefenseOnPlanet(
  defenseId: DefenseId,
  planet: Planet,
  player: Player,
): { ok: boolean; error?: string; lockType?: 'race' | 'requirements' } {
  const def = DEFENSES[defenseId];
  if (!def) return { ok: false, error: 'Loại phòng thủ không hợp lệ.' };

  if (def.raceOnly) {
    const planetRace = planet.lifeform?.race;
    if (planetRace !== def.raceOnly) {
      const raceName = LIFEFORMS_CATALOG[def.raceOnly].nameVi;
      return {
        ok: false,
        lockType: 'race',
        error: `${def.nameVi} là tháp phòng thủ độc quyền của Chủng tộc ${raceName} (hành tinh phải mang chủng tộc này).`,
      };
    }
  }

  if (!meetsRequirements(def.requires, planet, player)) {
    return {
      ok: false,
      lockType: 'requirements',
      error: 'Chưa đủ yêu cầu để xây công trình phòng thủ này.',
    };
  }

  return { ok: true };
}

export function getMaxBuildingQueue(player: Player, now: number = Date.now()): number {
  return isOfficerActive(player, 'commander', now) ? 8 : 4;
}

export function getEffectiveMaxFields(planet: Planet): number {
  const bonus = planet.bonusFields ?? 0;
  if (planet.coords.isMoon) {
    const lunarBase = planet.buildings.lunarBase ?? 0;
    return 1 + lunarBase * 3 + bonus;
  }
  const terra = planet.buildings.terraformer ?? 0;
  return planet.fieldsMax + terra * 5 + bonus;
}

function advancePlanetResources(
  state: GameState,
  planet: Planet,
  player: Player,
  ecoSpeed: number,
  elapsedHours: number,
  now: number,
): void {
  const lfBonuses = getLifeformBonuses(planet);
  const empireBonuses = getEmpireProductionBonuses(state, player);
  const prod = getProductionPerHour(
    planet,
    player,
    ecoSpeed,
    {
      metal: lfBonuses.metal,
      crystal: lfBonuses.crystal,
      deuterium: lfBonuses.deuterium,
      energy: lfBonuses.energy,
    },
    now,
    empireBonuses,
  );

  planet.energyProduced = prod.energyProduced;
  planet.energyUsed = prod.energyUsed;

  if (elapsedHours <= 0) return;

  const cap = getStorageCapacity(planet);

  if (planet.resources.metal < cap.metal) {
    planet.resources.metal = Math.min(cap.metal, planet.resources.metal + prod.metal * elapsedHours);
  }
  if (planet.resources.crystal < cap.crystal) {
    planet.resources.crystal = Math.min(cap.crystal, planet.resources.crystal + prod.crystal * elapsedHours);
  }
  if (planet.resources.deuterium < cap.deuterium) {
    planet.resources.deuterium = Math.min(cap.deuterium, planet.resources.deuterium + prod.deuterium * elapsedHours);
  }

  const lfGrowthBuff = getActivePlayerBuffValue(player, 'lifeform_growth', now);
  tickLifeformPlanet(planet, elapsedHours, ecoSpeed, lfGrowthBuff);
}

function resolvePlanetQueues(planet: Planet, now: number): void {
  // Building & Lifeform Building queue (sequential)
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

  // Shipyard queue (sequential batches)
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

function resolvePlayerResearch(player: Player, now: number): void {
  if (player.researchQueue && player.researchQueue.endsAt <= now) {
    const rId = player.researchQueue.targetId as ResearchId;
    player.research[rId] = player.researchQueue.targetLevel ?? (player.research[rId] ?? 0) + 1;
    player.researchQueue = null;
  }
}

export function recalculateAllPoints(state: GameState): void {
  for (const player of Object.values(state.players)) {
    let ecoRes = 0;
    let resRes = 0;
    let milRes = 0;

    // Research points
    for (const [rKey, lvl] of Object.entries(player.research)) {
      const rId = rKey as ResearchId;
      const level = lvl ?? 0;
      for (let i = 1; i <= level; i++) {
        const c = getResearchCost(rId, i);
        resRes += c.metal + c.crystal + c.deuterium;
      }
    }

    // Planet buildings, lifeforms, ships, defenses
    for (const planet of Object.values(state.planets)) {
      if (planet.ownerId !== player.id) continue;

      for (const [bKey, lvl] of Object.entries(planet.buildings)) {
        const bId = bKey as BuildingId;
        const level = lvl ?? 0;
        for (let i = 1; i <= level; i++) {
          const c = getBuildingCost(bId, i);
          ecoRes += c.metal + c.crystal + c.deuterium;
        }
      }

      if (planet.lifeform) {
        const lf = planet.lifeform;
        for (const [lfId, lvl] of Object.entries(lf.buildings)) {
          const def = getLifeformBuildingDef(lf.race, lfId);
          if (!def) continue;
          for (let i = 1; i <= lvl; i++) {
            const c = getLifeformBuildingCost(def, i);
            ecoRes += c.metal + c.crystal + c.deuterium;
          }
        }
        for (const slot of Object.values(lf.techSlots)) {
          const def = getLifeformTechDef(lf.race, slot.techId);
          if (!def) continue;
          for (let i = 1; i <= slot.level; i++) {
            const c = getLifeformTechCost(def, i);
            resRes += c.metal + c.crystal + c.deuterium;
          }
        }
      }

      for (const [sKey, count] of Object.entries(planet.ships)) {
        const def = SHIPS[sKey as ShipId];
        if (!def || !count) continue;
        const unitCost = def.cost.metal + def.cost.crystal + def.cost.deuterium;
        milRes += unitCost * count;
      }

      for (const [dKey, count] of Object.entries(planet.defenses)) {
        const def = DEFENSES[dKey as DefenseId];
        if (!def || !count) continue;
        const unitCost = def.cost.metal + def.cost.crystal + def.cost.deuterium;
        milRes += unitCost * count;
      }
    }

    // Fleets in flight also count toward military points
    for (const fleet of state.fleets) {
      if (fleet.ownerId !== player.id) continue;
      for (const [sKey, count] of Object.entries(fleet.ships)) {
        const def = SHIPS[sKey as ShipId];
        if (!def || !count) continue;
        const unitCost = def.cost.metal + def.cost.crystal + def.cost.deuterium;
        milRes += unitCost * count;
      }
    }

    const economy = Math.floor(ecoRes / 1000);
    const research = Math.floor(resRes / 1000);
    const military = Math.floor(milRes / 1000);
    player.points = {
      economy,
      research,
      military,
      total: economy + research + military,
    };
  }
}

export function tickUniverse(state: GameState, now: number): GameState {
  if (state.paused) return state;

  // 1. Update every planet's resources, lifeforms, and completed queues
  let humanElapsedHours = 0;
  for (const planet of Object.values(state.planets)) {
    const owner = state.players[planet.ownerId];
    if (!owner) continue;

    const elapsedMs = Math.max(0, now - planet.lastUpdated);
    const elapsedHours = elapsedMs / 3_600_000;
    if (planet.ownerId === state.humanPlayerId && elapsedHours > humanElapsedHours) {
      humanElapsedHours = elapsedHours;
    }

    advancePlanetResources(state, planet, owner, state.settings.ecoSpeed, elapsedHours, now);
    resolvePlanetQueues(planet, now);
    planet.lastUpdated = now;
  }

  // 2. Resolve research queues
  for (const player of Object.values(state.players)) {
    resolvePlayerResearch(player, now);
  }

  // 3. Remove expired pacts
  if (state.pacts.length > 0) {
    state.pacts = state.pacts.filter((p) => !p.expiresAt || p.expiresAt > now);
  }

  // 4. Resolve due fleet arrivals & collect combat/espionage/fleet messages
  const fleetMessages = resolveDueFleets(state, now);
  if (fleetMessages.length > 0) {
    state.messages.unshift(...fleetMessages);
  }

  // 5. Check allied bot ACS Defend response if human player is under attack
  checkAlliedAcsDefendResponse(state, now);

  // 6. Step autonomous bot Utility AI
  stepDueBots(state, now);

  // 7. Tick Economy Hub (Tourism, War Heat decay, Morale drift, Live Bot Auction, Quests)
  tickEconomyHub(state, now, humanElapsedHours);

  // 8. Trim message inbox to keep storage lean
  if (state.messages.length > 220) {
    state.messages = state.messages.slice(0, 220);
  }

  // 9. Refresh rankings
  recalculateAllPoints(state);

  return state;
}

export function shiftAllTimestamps(state: GameState, deltaMs: number): void {
  if (deltaMs <= 0) return;
  for (const planet of Object.values(state.planets)) {
    planet.lastUpdated += deltaMs;
    for (const q of planet.buildingQueue) {
      q.startedAt += deltaMs;
      q.endsAt += deltaMs;
    }
    for (const q of planet.shipyardQueue) {
      q.startedAt += deltaMs;
      q.endsAt += deltaMs;
    }
    if (planet.jumpGateReadyAt) {
      planet.jumpGateReadyAt += deltaMs;
    }
    if (planet.truceUntil) {
      planet.truceUntil += deltaMs;
    }
    if (planet.emergencyShieldUntil) {
      planet.emergencyShieldUntil += deltaMs;
    }
    if (planet.activeBoosters) {
      for (const b of planet.activeBoosters) {
        b.expiresAt += deltaMs;
      }
    }
    if (planet.lifeform?.activeSkill) {
      planet.lifeform.activeSkill.activeUntil += deltaMs;
      planet.lifeform.activeSkill.cooldownUntil += deltaMs;
    }
  }
  for (const player of Object.values(state.players)) {
    if (player.researchQueue) {
      player.researchQueue.startedAt += deltaMs;
      player.researchQueue.endsAt += deltaMs;
    }
    if (player.botNextActionAt) {
      player.botNextActionAt += deltaMs;
    }
    if (player.officers) {
      for (const key of Object.keys(player.officers) as Array<keyof typeof player.officers>) {
        const exp = player.officers[key];
        if (exp) player.officers[key] = exp + deltaMs;
      }
    }
    if (player.activeBuffs) {
      for (const b of player.activeBuffs) {
        b.expiresAt += deltaMs;
      }
    }
    if (player.lastDailyClaimAt) {
      player.lastDailyClaimAt += deltaMs;
    }
  }
  for (const fleet of state.fleets) {
    fleet.departedAt += deltaMs;
    fleet.arrivesAt += deltaMs;
    if (fleet.returnsAt) fleet.returnsAt += deltaMs;
    if (fleet.holdUntil) fleet.holdUntil += deltaMs;
  }
  for (const pact of state.pacts) {
    if (pact.expiresAt) pact.expiresAt += deltaMs;
  }
  if (state.economyHub) {
    state.economyHub.rates.updatedAt += deltaMs;
    state.economyHub.rates.nextRefreshAt += deltaMs;
    state.economyHub.blackMarketRefreshAt += deltaMs;
    state.economyHub.contractsRefreshAt += deltaMs;
    state.economyHub.dailyQuestsResetAt += deltaMs;
    if (state.economyHub.auction) {
      state.economyHub.auction.startedAt += deltaMs;
      state.economyHub.auction.endsAt += deltaMs;
    }
    for (const c of state.economyHub.contracts) {
      c.expiresAt += deltaMs;
    }
  }
  state.lastSavedAt += deltaMs;
}

export function startBuildingUpgrade(
  state: GameState,
  planetId: string,
  buildingId: BuildingId,
  now: number
): { ok: boolean; error?: string } {
  const planet = state.planets[planetId];
  if (!planet) return { ok: false, error: 'Không tìm thấy hành tinh.' };
  const player = state.players[planet.ownerId];
  if (!player) return { ok: false, error: 'Không tìm thấy người chơi.' };

  const maxQueue = getMaxBuildingQueue(player, now);
  if (planet.buildingQueue.length >= maxQueue) {
    return { ok: false, error: `Hàng chờ xây dựng đã đầy (tối đa ${maxQueue} công trình).` };
  }

  const def = BUILDINGS[buildingId];
  if (!def) return { ok: false, error: 'Công trình không hợp lệ.' };

  if (!isBuildingAllowedOnPlanet(buildingId, planet)) {
    return {
      ok: false,
      error: planet.coords.isMoon
        ? 'Công trình này không thể xây dựng trên Mặt Trăng.'
        : 'Công trình này chỉ có thể xây dựng trên Mặt Trăng.',
    };
  }

  if (!meetsRequirements(def.requires, planet, player)) {
    return { ok: false, error: 'Chưa đủ điều kiện công trình hoặc nghiên cứu.' };
  }

  const queuedSame = planet.buildingQueue.filter(
    (q) => q.itemType === 'building' && q.targetId === buildingId
  ).length;
  const queuedNormalBuildings = planet.buildingQueue.filter((q) => q.itemType === 'building').length;

  const bypassesFieldCap = buildingId === 'terraformer' || buildingId === 'lunarBase';
  if (!bypassesFieldCap && getUsedFields(planet) + queuedNormalBuildings >= getEffectiveMaxFields(planet)) {
    return {
      ok: false,
      error: planet.coords.isMoon
        ? 'Mặt Trăng đã hết ô đất! Hãy nâng cấp Căn Cứ Mặt Trăng.'
        : 'Hành tinh đã hết ô đất! Hãy xây Máy Cải Tạo Địa Hình (Terraformer).',
    };
  }

  const nextLevel = (planet.buildings[buildingId] ?? 0) + queuedSame + 1;
  const cost = getBuildingCost(buildingId, nextLevel);

  if (!canAfford(planet.resources, cost)) {
    return { ok: false, error: 'Không đủ tài nguyên để nâng cấp công trình.' };
  }

  subtractResources(planet.resources, cost);

  const durationMs = getBuildTimeMs(
    cost,
    planet.buildings.roboticsFactory ?? 0,
    planet.buildings.naniteFactory ?? 0,
    state.settings.ecoSpeed,
    planet,
    now,
  );

  const startAt =
    planet.buildingQueue.length > 0
      ? planet.buildingQueue[planet.buildingQueue.length - 1].endsAt
      : now;

  const item: QueueItem = {
    id: makeId('bq'),
    itemType: 'building',
    targetId: buildingId,
    targetLevel: nextLevel,
    startedAt: startAt,
    endsAt: startAt + Math.max(1000, durationMs),
    cost,
  };

  planet.buildingQueue.push(item);
  return { ok: true };
}

export function startLifeformBuildingUpgrade(
  state: GameState,
  planetId: string,
  lfBuildingId: string,
  now: number
): { ok: boolean; error?: string } {
  const planet = state.planets[planetId];
  if (!planet || planet.coords.isMoon || !planet.lifeform) {
    return { ok: false, error: 'Hành tinh chưa kích hoạt Chủng tộc.' };
  }
  const player = state.players[planet.ownerId];
  const maxQueue = player ? getMaxBuildingQueue(player, now) : 4;

  if (planet.buildingQueue.length >= maxQueue) {
    return { ok: false, error: `Hàng chờ xây dựng đã đầy (tối đa ${maxQueue} mục).` };
  }

  const def = getLifeformBuildingDef(planet.lifeform.race, lfBuildingId);
  if (!def) return { ok: false, error: 'Công trình Chủng tộc không tồn tại.' };

  if (!meetsLifeformBuildingRequirements(planet, def)) {
    return { ok: false, error: 'Chưa đạt cấp công trình Chủng tộc tiền đề.' };
  }

  const queuedSame = planet.buildingQueue.filter(
    (q) => q.itemType === 'lifeformBuilding' && q.targetId === lfBuildingId
  ).length;
  const nextLevel = (planet.lifeform.buildings[lfBuildingId] ?? 0) + queuedSame + 1;
  const cost = getEffectiveLifeformBuildingCost(def, nextLevel, player, planet, now);

  if (!canAfford(planet.resources, cost)) {
    return { ok: false, error: 'Không đủ tài nguyên để xây công trình Chủng tộc.' };
  }

  subtractResources(planet.resources, cost);

  const durationMs = getBuildTimeMs(
    cost,
    planet.buildings.roboticsFactory ?? 0,
    planet.buildings.naniteFactory ?? 0,
    state.settings.ecoSpeed,
    planet,
    now,
  );

  const startAt =
    planet.buildingQueue.length > 0
      ? planet.buildingQueue[planet.buildingQueue.length - 1].endsAt
      : now;

  planet.buildingQueue.push({
    id: makeId('lfq'),
    itemType: 'lifeformBuilding',
    targetId: lfBuildingId,
    targetLevel: nextLevel,
    startedAt: startAt,
    endsAt: startAt + Math.max(1000, durationMs),
    cost,
  });

  return { ok: true };
}

export function upgradeLifeformTech(
  state: GameState,
  planetId: string,
  techId: string
): { ok: boolean; error?: string } {
  const planet = state.planets[planetId];
  if (!planet || !planet.lifeform) return { ok: false, error: 'Hành tinh chưa có Chủng tộc.' };

  const def = getLifeformTechDef(planet.lifeform.race, techId);
  if (!def) return { ok: false, error: 'Công nghệ Chủng tộc không hợp lệ.' };

  if (!canUnlockLifeformTech(planet, def)) {
    return {
      ok: false,
      error: `Cần tối thiểu ${def.popRequired.toLocaleString('vi-VN')} dân số Chủng tộc để mở khóa Tầng ${def.tier}.`,
    };
  }

  const existing = planet.lifeform.techSlots[def.slot];
  const currentLvl = existing && existing.techId === techId ? existing.level : 0;
  const nextLevel = currentLvl + 1;
  const cost = getLifeformTechCost(def, nextLevel);

  if (!canAfford(planet.resources, cost)) {
    return { ok: false, error: 'Không đủ tài nguyên để nâng cấp Công nghệ Chủng tộc.' };
  }

  subtractResources(planet.resources, cost);
  planet.lifeform.techSlots[def.slot] = {
    techId,
    level: nextLevel,
  };
  return { ok: true };
}

export function startResearchUpgrade(
  state: GameState,
  playerId: string,
  planetId: string,
  researchId: ResearchId,
  now: number
): { ok: boolean; error?: string } {
  const player = state.players[playerId];
  const planet = state.planets[planetId];
  if (!player || !planet || planet.ownerId !== playerId) {
    return { ok: false, error: 'Không tìm thấy hành tinh hợp lệ.' };
  }

  if (player.researchQueue) {
    return { ok: false, error: 'Đang có một công nghệ khác đang được nghiên cứu.' };
  }

  const labLevel = planet.buildings.researchLab ?? 0;
  if (labLevel <= 0) {
    return { ok: false, error: 'Cần xây Phòng Nghiên Cứu trước.' };
  }

  const def = RESEARCHES[researchId];
  if (!def) return { ok: false, error: 'Công nghệ không hợp lệ.' };

  if (!meetsRequirements(def.requires, planet, player)) {
    return { ok: false, error: 'Chưa đủ yêu cầu công trình hoặc công nghệ tiên quyết.' };
  }

  const nextLevel = (player.research[researchId] ?? 0) + 1;
  const cost = getResearchCost(researchId, nextLevel);
  if (!canAfford(planet.resources, cost)) {
    return { ok: false, error: 'Không đủ tài nguyên để nghiên cứu.' };
  }

  subtractResources(planet.resources, cost);

  // Intergalactic Research Network boosts effective lab level using other owned planets
  const irnLevel = player.research.intergalacticResearchNetwork ?? 0;
  let effectiveLabLevel = labLevel;
  if (irnLevel > 0) {
    const otherLabs = getPlayerPlanets(state, playerId)
      .filter((p) => p.id !== planet.id)
      .map((p) => p.buildings.researchLab ?? 0)
      .sort((a, b) => b - a)
      .slice(0, irnLevel);
    effectiveLabLevel += otherLabs.reduce((acc, l) => acc + l, 0);
  }

  const lfBonus = getLifeformBonuses(planet).researchSpeed;
  const allianceSyn = getAllianceSynergies(state, playerId);
  const baseMs = getResearchTimeMs(
    cost,
    effectiveLabLevel,
    state.settings.researchSpeed,
    player,
    now,
    planet,
    allianceSyn.researchTimeReduction,
    allianceSyn.culturalResearchSpeedBonus,
  );
  const adjustedMs = Math.max(1000, Math.floor(baseMs / (1 + lfBonus)));

  player.researchQueue = {
    id: makeId('rq'),
    itemType: 'research',
    targetId: researchId,
    targetLevel: nextLevel,
    startedAt: now,
    endsAt: now + adjustedMs,
    cost,
  };

  return { ok: true };
}

export function startShipyardBuild(
  state: GameState,
  planetId: string,
  unitType: 'ship' | 'defense',
  unitId: ShipId | DefenseId,
  count: number,
  now: number
): { ok: boolean; error?: string } {
  const planet = state.planets[planetId];
  if (!planet) return { ok: false, error: 'Không tìm thấy hành tinh.' };
  const player = state.players[planet.ownerId];
  if (!player) return { ok: false, error: 'Không tìm thấy người chơi.' };

  const qty = Math.floor(count);
  if (qty <= 0 || !Number.isFinite(qty)) {
    return { ok: false, error: 'Số lượng phải lớn hơn 0.' };
  }

  const shipyardLevel = planet.buildings.shipyard ?? 0;
  if (shipyardLevel <= 0) {
    return { ok: false, error: 'Cần xây Xưởng Đóng Tàu trước.' };
  }

  if (planet.shipyardQueue.length >= 6) {
    return { ok: false, error: 'Hàng chờ Xưởng tàu đã đầy (tối đa 6 lô).' };
  }

  let unitCost: Resources;
  if (unitType === 'ship') {
    const def = SHIPS[unitId as ShipId];
    if (!def) return { ok: false, error: 'Loại tàu không hợp lệ.' };
    const shipCheck = canBuildShipOnPlanet(unitId as ShipId, planet, player);
    if (!shipCheck.ok) {
      return { ok: false, error: shipCheck.error };
    }
    unitCost = def.cost;
  } else {
    const def = DEFENSES[unitId as DefenseId];
    if (!def) return { ok: false, error: 'Loại phòng thủ không hợp lệ.' };
    const defCheck = canBuildDefenseOnPlanet(unitId as DefenseId, planet, player);
    if (!defCheck.ok) {
      return { ok: false, error: defCheck.error };
    }
    if (def.maxPerPlanet) {
      const owned = planet.defenses[unitId as DefenseId] ?? 0;
      const queued = planet.shipyardQueue
        .filter((q) => q.itemType === 'defense' && q.targetId === unitId)
        .reduce((acc, q) => acc + (q.count ?? 0), 0);
      if (owned + queued + qty > def.maxPerPlanet) {
        return { ok: false, error: `Mỗi hành tinh chỉ xây tối đa ${def.maxPerPlanet} ${def.nameVi}.` };
      }
    }
    unitCost = def.cost;
  }

  const totalCost: Resources = {
    metal: unitCost.metal * qty,
    crystal: unitCost.crystal * qty,
    deuterium: unitCost.deuterium * qty,
  };

  if (!canAfford(planet.resources, totalCost)) {
    return { ok: false, error: 'Không đủ tài nguyên.' };
  }

  subtractResources(planet.resources, totalCost);

  const lfBonus = getLifeformBonuses(planet).shipyardSpeed;
  const allianceSyn = getAllianceSynergies(state, player.id);
  const perUnitMs = getShipyardUnitTimeMs(
    unitCost,
    shipyardLevel,
    planet.buildings.naniteFactory ?? 0,
    state.settings.ecoSpeed,
    player,
    planet,
    now,
    allianceSyn.culturalShipyardSpeedBonus,
  );
  const totalMs = Math.max(1000, Math.floor((perUnitMs * qty) / (1 + lfBonus)));

  const startAt =
    planet.shipyardQueue.length > 0
      ? planet.shipyardQueue[planet.shipyardQueue.length - 1].endsAt
      : now;

  planet.shipyardQueue.push({
    id: makeId('sq'),
    itemType: unitType,
    targetId: unitId,
    count: qty,
    startedAt: startAt,
    endsAt: startAt + totalMs,
    cost: totalCost,
  });

  return { ok: true };
}

export function cancelQueueItem(
  state: GameState,
  planetId: string,
  queueKind: 'building' | 'shipyard',
  itemId: string,
  now: number
): { ok: boolean; error?: string } {
  const planet = state.planets[planetId];
  if (!planet) return { ok: false, error: 'Không tìm thấy hành tinh.' };

  const queue = queueKind === 'building' ? planet.buildingQueue : planet.shipyardQueue;
  const idx = queue.findIndex((q) => q.id === itemId);
  if (idx === -1) return { ok: false, error: 'Không tìm thấy mục trong hàng chờ.' };

  const [removed] = queue.splice(idx, 1);
  // 100% refund if not started yet, 85% refund if already in progress
  const refundRate = removed.startedAt > now ? 1 : 0.85;
  addResources(planet.resources, {
    metal: Math.floor(removed.cost.metal * refundRate),
    crystal: Math.floor(removed.cost.crystal * refundRate),
    deuterium: Math.floor(removed.cost.deuterium * refundRate),
  });

  // Re-pack remaining items sequentially from now
  let cursor = idx === 0 ? now : queue[idx - 1].endsAt;
  for (let i = idx; i < queue.length; i++) {
    const dur = Math.max(1000, queue[i].endsAt - queue[i].startedAt);
    queue[i].startedAt = cursor;
    queue[i].endsAt = cursor + dur;
    cursor = queue[i].endsAt;
  }

  return { ok: true };
}

export function cancelResearch(
  state: GameState,
  playerId: string,
  refundPlanetId: string
): { ok: boolean; error?: string } {
  const player = state.players[playerId];
  const planet = state.planets[refundPlanetId];
  if (!player || !planet || planet.ownerId !== playerId) {
    return { ok: false, error: 'Không tìm thấy hành tinh hoàn tài nguyên.' };
  }
  if (!player.researchQueue) {
    return { ok: false, error: 'Không có nghiên cứu nào đang diễn ra.' };
  }

  const cost = player.researchQueue.cost;
  addResources(planet.resources, {
    metal: Math.floor(cost.metal * 0.85),
    crystal: Math.floor(cost.crystal * 0.85),
    deuterium: Math.floor(cost.deuterium * 0.85),
  });
  player.researchQueue = null;
  return { ok: true };
}
