// Shared TypeScript Contracts for OGame Offline PWA

export type CharacterClass = 'collector' | 'general' | 'discoverer';

export type LifeformRace = 'humans' | 'rocktal' | 'mechas' | 'kaelesh';

export type ResourceType = 'metal' | 'crystal' | 'deuterium';

export interface Resources {
  metal: number;
  crystal: number;
  deuterium: number;
}

export interface Coordinates {
  galaxy: number;   // 1..2
  system: number;   // 1..50
  position: number; // 1..15 (16 = expedition)
  isMoon?: boolean;
}

export type BuildingId =
  | 'metalMine'
  | 'crystalMine'
  | 'deuteriumSynthesizer'
  | 'solarPlant'
  | 'fusionReactor'
  | 'metalStorage'
  | 'crystalStorage'
  | 'deuteriumTank'
  | 'roboticsFactory'
  | 'shipyard'
  | 'researchLab'
  | 'allianceDepot'
  | 'missileSilo'
  | 'naniteFactory'
  | 'terraformer'
  | 'spaceDock'
  | 'lunarBase'
  | 'sensorPhalanx'
  | 'jumpGate';

export type OfficerId =
  | 'commander'
  | 'admiral'
  | 'engineer'
  | 'geologist'
  | 'technocrat'
  | 'humanEnvoy'
  | 'rocktalForgemaster'
  | 'mechaOverlord'
  | 'kaeleshOracle';

export type ShopItemId =
  | 'booster_metal_30'
  | 'booster_crystal_30'
  | 'booster_deut_30'
  | 'booster_energy_30'
  | 'kraken_gold'
  | 'detroid_gold'
  | 'newtron_gold'
  | 'planet_fields_15'
  | 'moons_item'
  // 13 Expedition / Auction / Black Market Activatable Items
  | 'fleet_slot_plus_2'
  | 'expedition_slot_plus_1'
  | 'safe_expedition_beacon'
  | 'emergency_shield_capacitor'
  | 'hyperdrive_overcharger'
  | 'truce_jammer'
  | 'nanite_repair_kit'
  | 'ancient_artifact_core'
  | 'lost_fleet_blueprint'
  | 'lifeform_growth_serum'
  | 'debris_magnet'
  | 'supply_crate'
  | 'galactic_festival_pass';

export interface ActivePlayerBuff {
  itemId: ShopItemId;
  kind:
    | 'fleet_slots'
    | 'expedition_slots'
    | 'hyperdrive'
    | 'lifeform_growth';
  value: number;
  expiresAt: number; // unix ms
}

export interface MarketRates {
  metalToCrystal: number;
  metalToDeuterium: number;
  crystalToDeuterium: number;
  updatedAt: number;
  nextRefreshAt: number;
}

export interface BlackMarketOffer {
  id: string;
  itemId: ShopItemId;
  cost: Resources;
  stock: number;
  purchased: number;
}

export interface AuctionState {
  id: string;
  itemId: ShopItemId;
  startedAt: number;
  endsAt: number;
  currentBid: number; // metal-equivalent value
  highestBidderId: string | null;
  highestBidderName: string | null;
  playerContributed: number;
  resolved: boolean;
}

export interface MercenaryContract {
  id: string;
  issuerBotId: string;
  issuerBotName: string;
  kind: 'deliver_resources' | 'espionage_target' | 'raid_target';
  titleVi: string;
  descriptionVi: string;
  targetCoords?: Coordinates;
  targetBotId?: string;
  requiredResources?: Resources;
  rewardDm: number;
  rewardResources: Resources;
  rewardItemId?: ShopItemId;
  expiresAt: number;
  status: 'available' | 'accepted' | 'completed' | 'claimed';
}

export interface QuestProgress {
  id: string;
  scope: 'daily' | 'milestone';
  titleVi: string;
  descriptionVi: string;
  target: number;
  current: number;
  rewardDm: number;
  rewardItemId?: ShopItemId;
  claimed: boolean;
}

export interface EconomyHubState {
  rates: MarketRates;
  blackMarket: BlackMarketOffer[];
  blackMarketRefreshAt: number;
  auction: AuctionState | null;
  contracts: MercenaryContract[];
  contractsRefreshAt: number;
  quests: QuestProgress[];
  dailyQuestsResetAt: number;
}

export interface ActiveBooster {
  itemId: ShopItemId;
  stat: 'metal' | 'crystal' | 'deuterium' | 'energy';
  bonus: number;     // e.g. 0.30
  expiresAt: number; // unix ms
}

export type ResearchId =
  | 'energyTech'
  | 'laserTech'
  | 'ionTech'
  | 'hyperspaceTech'
  | 'plasmaTech'
  | 'combustionDrive'
  | 'impulseDrive'
  | 'hyperspaceDrive'
  | 'espionageTech'
  | 'computerTech'
  | 'astrophysics'
  | 'intergalacticResearchNetwork'
  | 'gravitonTech'
  | 'weaponsTech'
  | 'shieldingTech'
  | 'armourTech';

export type ShipId =
  | 'smallCargo'
  | 'largeCargo'
  | 'lightFighter'
  | 'heavyFighter'
  | 'cruiser'
  | 'battleship'
  | 'colonyShip'
  | 'recycler'
  | 'espionageProbe'
  | 'bomber'
  | 'solarSatellite'
  | 'destroyer'
  | 'deathstar'
  | 'battlecruiser'
  | 'reaper'
  | 'pathfinder'
  | 'crawler'
  // 8 Race-exclusive special units (2 per Lifeforms race)
  | 'logisticsCarrier'
  | 'aegisFrigate'
  | 'seismicDriller'
  | 'magmaBastion'
  | 'swarmDrone'
  | 'apexDreadnought'
  | 'voidStalker'
  | 'psionicLeviathan';

export type DefenseId =
  | 'rocketLauncher'
  | 'lightLaser'
  | 'heavyLaser'
  | 'gaussCannon'
  | 'ionCannon'
  | 'plasmaTurret'
  | 'smallShieldDome'
  | 'largeShieldDome'
  | 'antiBallisticMissile'
  | 'interplanetaryMissile'
  // 4 Race-exclusive special defense towers (1 per Lifeforms race)
  | 'humanOrbitalRailgun'
  | 'rocktalMagmaMonolith'
  | 'mechaTeslaCoil'
  | 'kaeleshVoidPrism';

export type CombatUnitId = ShipId | DefenseId;

export type UnitMap = Partial<Record<CombatUnitId, number>>;
export type ShipMap = Partial<Record<ShipId, number>>;
export type DefenseMap = Partial<Record<DefenseId, number>>;

export interface QueueItem {
  id: string;
  itemType: 'building' | 'lifeformBuilding' | 'research' | 'ship' | 'defense';
  targetId: string;
  targetLevel?: number;
  count?: number;
  startedAt: number; // unix ms
  endsAt: number;    // unix ms
  cost: Resources;
}

export interface ActiveRaceSkillState {
  race: LifeformRace;
  activeUntil: number;   // unix ms
  cooldownUntil: number; // unix ms
}

export interface LifeformPlanetState {
  race: LifeformRace;
  population: number;
  food: number;
  buildings: Record<string, number>; // race-specific building IDs -> level
  techSlots: Record<number, { techId: string; level: number }>; // slot 1..18
  activeSkill?: ActiveRaceSkillState;
}

export interface Planet {
  id: string;
  ownerId: string;
  name: string;
  coords: Coordinates;
  fieldsMax: number;
  tempMin: number;
  tempMax: number;
  resources: Resources;
  energyProduced: number;
  energyUsed: number;
  buildings: Partial<Record<BuildingId, number>>;
  ships: ShipMap;
  defenses: DefenseMap;
  buildingQueue: QueueItem[];
  shipyardQueue: QueueItem[];
  lifeform?: LifeformPlanetState;
  debris: { metal: number; crystal: number };
  hasMoon: boolean;
  parentPlanetId?: string; // set when coords.isMoon === true
  jumpGateReadyAt?: number; // unix ms cooldown for Jump Gate
  activeBoosters?: ActiveBooster[];
  bonusFields?: number; // from planet_fields_15 shop item
  truceUntil?: number; // from truce_jammer item (bots cannot spy/attack)
  emergencyShieldUntil?: number; // from emergency_shield_capacitor (+40% defense hull/shield)
  lastUpdated: number; // unix ms
}

export type FleetMissionType =
  | 'attack'
  | 'acs_attack'
  | 'acs_defend'
  | 'transport'
  | 'deploy'
  | 'espionage'
  | 'harvest'
  | 'colonize'
  | 'expedition';

export interface FleetMission {
  id: string;
  ownerId: string;
  originPlanetId: string;
  originCoords: Coordinates;
  targetCoords: Coordinates;
  targetPlanetId?: string;
  mission: FleetMissionType;
  ships: ShipMap;
  cargo: Resources;
  departedAt: number; // unix ms
  arrivesAt: number;  // unix ms
  returnsAt?: number; // unix ms (set once returning or planned)
  returning: boolean;
  acsGroupId?: string;
  holdUntil?: number; // for acs_defend / expedition
  fuelUsed: number;
}

export interface TechLevels {
  weapons: number;
  shielding: number;
  armour: number;
}

export interface CombatSideInput {
  ownerId: string;
  name: string;
  units: UnitMap;
  tech: TechLevels;
}

export interface CombatRoundSummary {
  round: number;
  attackerShots: number;
  attackerDamage: number;
  defenderAbsorbed: number;
  defenderShots: number;
  defenderDamage: number;
  attackerAbsorbed: number;
  attackerRemaining: UnitMap;
  defenderRemaining: UnitMap;
}

export interface CombatResult {
  winner: 'attacker' | 'defender' | 'draw';
  rounds: CombatRoundSummary[];
  attackerLosses: Resources;
  defenderLosses: Resources;
  attackerRemaining: UnitMap;
  defenderRemaining: UnitMap;
  debrisCreated: { metal: number; crystal: number };
  loot: Resources;
  moonChance: number;
  moonCreated: boolean;
}

export type BotArchetype = 'miner' | 'fleeter' | 'turtle' | 'raider';

export interface Player {
  id: string;
  name: string;
  isBot: boolean;
  characterClass: CharacterClass;
  primaryRace: LifeformRace;
  research: Partial<Record<ResearchId, number>>;
  researchQueue: QueueItem | null;
  allianceId?: string;
  points: {
    economy: number;
    research: number;
    military: number;
    total: number;
  };
  // Bot-only fields
  botArchetype?: BotArchetype;
  botDifficulty?: 'easy' | 'normal' | 'hard';
  botNextActionAt?: number;
  // Relation scores with other players: targetPlayerId -> -100..+100
  relations: Record<string, number>;
  // Dark Matter, VIP Officers (expiry unix ms), and Item Shop inventory
  darkMatter?: number;
  officers?: Partial<Record<OfficerId, number>>;
  inventory?: Partial<Record<ShopItemId, number>>;
  lastDailyClaimAt?: number;
  // Trade Agreements, Tourism, War Heat (0..100), and Public Morale (0..100)
  tradePartnerIds?: string[];
  warHeat?: number;
  morale?: number;
  activeBuffs?: ActivePlayerBuff[];
  safeExpeditionCharges?: number;
}

export type PactType = 'nap' | 'alliance_ally' | 'war';

export interface Pact {
  id: string;
  playerA: string;
  playerB: string;
  type: PactType;
  createdAt: number;
  expiresAt?: number;
}

export interface Alliance {
  id: string;
  tag: string;
  name: string;
  leaderId: string;
  memberIds: string[];
  description: string;
  createdAt: number;
}

export type DiplomacyActionType =
  | 'propose_nap'
  | 'propose_alliance_join'
  | 'invite_alliance'
  | 'offer_trade'
  | 'demand_tribute'
  | 'request_acs_defend'
  | 'request_acs_attack'
  | 'declare_war'
  | 'chat';

export interface GameMessage {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  category: 'diplomacy' | 'combat' | 'espionage' | 'fleet' | 'alliance' | 'system';
  subject: string;
  body: string;
  timestamp: number;
  read: boolean;
  actionPayload?: {
    actionType: DiplomacyActionType;
    status: 'pending' | 'accepted' | 'rejected';
    offer?: Resources;
    request?: Resources;
    targetCoords?: Coordinates;
  };
  combatReport?: CombatResult;
}

export interface UniverseSettings {
  name: string;
  ecoSpeed: number;      // e.g. 5
  fleetSpeed: number;    // e.g. 2
  researchSpeed: number; // e.g. 10
  debrisFactor: number;  // e.g. 0.5
  galaxies: number;      // default 2
  systemsPerGalaxy: number; // default 50
  pauseWhenClosed: boolean;
  ollamaEndpoint?: string; // optional e.g. http://127.0.0.1:11434
  ollamaModel?: string;    // e.g. qwen3.5:4b
}

export interface GameState {
  version: string;
  createdAt: number;
  lastSavedAt: number;
  paused: boolean;
  humanPlayerId: string;
  settings: UniverseSettings;
  players: Record<string, Player>;
  planets: Record<string, Planet>;
  fleets: FleetMission[];
  alliances: Record<string, Alliance>;
  pacts: Pact[];
  messages: GameMessage[];
  economyHub?: EconomyHubState;
}
