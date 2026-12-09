import type {
  BuildingId,
  CombatUnitId,
  DefenseId,
  LifeformRace,
  OfficerId,
  ResearchId,
  ShipId,
  ShopItemId,
} from '../types/game';

export const ASSET_APP_ICON = './assets/pwa_app_icon.webp';
export const ASSET_MOON = './assets/moon.webp';

export const PLANET_ASSETS = {
  volcanic: './assets/planet_volcanic.webp',
  desert: './assets/planet_desert.webp',
  temperate: './assets/planet_temperate.webp',
  gasJungle: './assets/planet_gas_jungle.webp',
  ice: './assets/planet_ice.webp',
  moon: ASSET_MOON,
} as const;

export const BUILDING_ASSETS: Record<BuildingId, string> = {
  metalMine: './assets/building_metal_mine.webp',
  crystalMine: './assets/building_crystal_mine.webp',
  deuteriumSynthesizer: './assets/building_deuterium_synthesizer.webp',
  solarPlant: './assets/building_solar_plant.webp',
  fusionReactor: './assets/building_fusion_reactor.webp',
  metalStorage: './assets/building_metal_storage.webp',
  crystalStorage: './assets/building_crystal_storage.webp',
  deuteriumTank: './assets/building_deuterium_tank.webp',
  roboticsFactory: './assets/building_robotics_factory.webp',
  shipyard: './assets/building_shipyard.webp',
  researchLab: './assets/building_research_lab.webp',
  allianceDepot: './assets/building_alliance_depot.webp',
  missileSilo: './assets/building_missile_silo.webp',
  naniteFactory: './assets/building_nanite_factory.webp',
  terraformer: './assets/building_terraformer.webp',
  spaceDock: './assets/building_space_dock.webp',
  lunarBase: './assets/building_lunar_base.webp',
  sensorPhalanx: './assets/building_sensor_phalanx.webp',
  jumpGate: './assets/building_jump_gate.webp',
};

export const OFFICER_ASSETS: Record<OfficerId, string> = {
  commander: './assets/officer_commander.webp',
  admiral: './assets/officer_admiral.webp',
  engineer: './assets/officer_engineer.webp',
  geologist: './assets/officer_geologist.webp',
  technocrat: './assets/officer_technocrat.webp',
  humanEnvoy: './assets/officer_human_envoy.webp',
  rocktalForgemaster: './assets/officer_rocktal_forgemaster.webp',
  mechaOverlord: './assets/officer_mecha_overlord.webp',
  kaeleshOracle: './assets/officer_kaelesh_oracle.webp',
};

export const SHIP_ASSETS: Record<ShipId, string> = {
  smallCargo: './assets/ship_small_cargo.webp',
  largeCargo: './assets/ship_large_cargo.webp',
  lightFighter: './assets/ship_light_fighter.webp',
  heavyFighter: './assets/ship_heavy_fighter.webp',
  cruiser: './assets/ship_cruiser.webp',
  battleship: './assets/ship_battleship.webp',
  colonyShip: './assets/ship_colony_ship.webp',
  recycler: './assets/ship_recycler.webp',
  espionageProbe: './assets/ship_espionage_probe.webp',
  bomber: './assets/ship_bomber.webp',
  solarSatellite: './assets/ship_solar_satellite.webp',
  destroyer: './assets/ship_destroyer.webp',
  deathstar: './assets/ship_deathstar.webp',
  battlecruiser: './assets/ship_battlecruiser.webp',
  reaper: './assets/ship_reaper.webp',
  pathfinder: './assets/ship_pathfinder.webp',
  crawler: './assets/ship_crawler.webp',
  logisticsCarrier: './assets/ship_logistics_carrier.webp',
  aegisFrigate: './assets/ship_aegis_frigate.webp',
  seismicDriller: './assets/ship_seismic_driller.webp',
  magmaBastion: './assets/ship_magma_bastion.webp',
  swarmDrone: './assets/ship_swarm_drone.webp',
  apexDreadnought: './assets/ship_apex_dreadnought.webp',
  voidStalker: './assets/ship_void_stalker.webp',
  psionicLeviathan: './assets/ship_psionic_leviathan.webp',
};

export const DEFENSE_ASSETS: Record<DefenseId, string> = {
  rocketLauncher: './assets/defense_rocket_launcher.webp',
  lightLaser: './assets/defense_light_laser.webp',
  heavyLaser: './assets/defense_heavy_laser.webp',
  gaussCannon: './assets/defense_gauss_cannon.webp',
  ionCannon: './assets/defense_ion_cannon.webp',
  plasmaTurret: './assets/defense_plasma_turret.webp',
  smallShieldDome: './assets/defense_shield_dome.webp',
  largeShieldDome: './assets/defense_large_shield_dome.webp',
  antiBallisticMissile: './assets/defense_anti_ballistic_missile.webp',
  interplanetaryMissile: './assets/defense_interplanetary_missile.webp',
  humanOrbitalRailgun: './assets/defense_human_orbital_railgun.webp',
  rocktalMagmaMonolith: './assets/defense_rocktal_magma_monolith.webp',
  mechaTeslaCoil: './assets/defense_mecha_tesla_coil.webp',
  kaeleshVoidPrism: './assets/defense_kaelesh_void_prism.webp',
};

export const RACE_SPECIAL_DEFENSE_ID: Record<LifeformRace, DefenseId> = {
  humans: 'humanOrbitalRailgun',
  rocktal: 'rocktalMagmaMonolith',
  mechas: 'mechaTeslaCoil',
  kaelesh: 'kaeleshVoidPrism',
};

export const LIFEFORM_EMBLEM_ASSETS: Record<LifeformRace, string> = {
  humans: './assets/lifeform_humans_emblem.webp',
  rocktal: './assets/lifeform_rocktal_emblem.webp',
  mechas: './assets/lifeform_mechas_emblem.webp',
  kaelesh: './assets/lifeform_kaelesh_emblem.webp',
};

export const LIFEFORM_ARCHITECTURE_ASSETS: Record<LifeformRace, string> = {
  humans: './assets/lifeform_humans_architecture.webp',
  rocktal: './assets/lifeform_rocktal_architecture.webp',
  mechas: './assets/lifeform_mechas_architecture.webp',
  kaelesh: './assets/lifeform_kaelesh_architecture.webp',
};

export function getPlanetAssetByPosition(position: number, isMoon?: boolean): string {
  if (isMoon) return PLANET_ASSETS.moon;
  if (position <= 3) return PLANET_ASSETS.volcanic;
  if (position <= 6) return PLANET_ASSETS.desert;
  if (position <= 9) return PLANET_ASSETS.temperate;
  if (position <= 12) return PLANET_ASSETS.gasJungle;
  return PLANET_ASSETS.ice;
}

export function getPlanetAsset(planet: {
  coords: { position: number; isMoon?: boolean };
}): string {
  return getPlanetAssetByPosition(planet.coords.position, planet.coords.isMoon);
}

export function getBuildingAsset(id: BuildingId): string {
  return BUILDING_ASSETS[id];
}

export function getShipAsset(id: ShipId): string {
  return SHIP_ASSETS[id];
}

export function getDefenseAsset(id: DefenseId): string {
  return DEFENSE_ASSETS[id];
}

export function getRaceDefenseBannerAsset(race: LifeformRace): string {
  return `/assets/defense_race_${race}_turret.webp`;
}

export function getRaceDefenseFallbackBannerAsset(race: LifeformRace): string {
  return DEFENSE_ASSETS[RACE_SPECIAL_DEFENSE_ID[race]];
}

export function getRaceDefenseAsset(id: DefenseId, _race?: LifeformRace): string {
  return DEFENSE_ASSETS[id];
}

export function getUnitAsset(id: CombatUnitId): string {
  if (id in SHIP_ASSETS) {
    return SHIP_ASSETS[id as ShipId];
  }
  return DEFENSE_ASSETS[id as DefenseId];
}

export function getLifeformEmblemAsset(race: LifeformRace): string {
  return LIFEFORM_EMBLEM_ASSETS[race];
}

export const RESEARCH_ASSETS: Record<ResearchId, string> = {
  energyTech: './assets/building_fusion_reactor.webp',
  laserTech: './assets/defense_light_laser.webp',
  ionTech: './assets/defense_ion_cannon.webp',
  hyperspaceTech: './assets/building_nanite_factory.webp',
  plasmaTech: './assets/defense_plasma_turret.webp',
  combustionDrive: './assets/ship_light_fighter.webp',
  impulseDrive: './assets/ship_cruiser.webp',
  hyperspaceDrive: './assets/ship_battlecruiser.webp',
  espionageTech: './assets/ship_espionage_probe.webp',
  computerTech: './assets/building_research_lab.webp',
  astrophysics: './assets/planet_gas_jungle.webp',
  intergalacticResearchNetwork: './assets/building_research_lab.webp',
  gravitonTech: './assets/ship_deathstar.webp',
  weaponsTech: './assets/defense_gauss_cannon.webp',
  shieldingTech: './assets/defense_shield_dome.webp',
  armourTech: './assets/ship_battleship.webp',
};

export function getResearchAsset(id: ResearchId): string {
  return RESEARCH_ASSETS[id];
}

export function getLifeformArchitectureAsset(race: LifeformRace): string {
  return LIFEFORM_ARCHITECTURE_ASSETS[race];
}

export function getOfficerAsset(id: OfficerId): string {
  return OFFICER_ASSETS[id];
}

const RACE_FIGHTER_SHIPS: ReadonlySet<ShipId> = new Set<ShipId>([
  'lightFighter',
  'heavyFighter',
  'cruiser',
  'pathfinder',
]);

const RACE_CAPITAL_SHIPS: ReadonlySet<ShipId> = new Set<ShipId>([
  'battleship',
  'battlecruiser',
  'bomber',
  'destroyer',
  'reaper',
]);

export function isRaceStyledShip(shipId: ShipId): boolean {
  return RACE_FIGHTER_SHIPS.has(shipId) || RACE_CAPITAL_SHIPS.has(shipId);
}

export function getRaceShipAsset(shipId: ShipId, race?: LifeformRace): string {
  if (!race) return SHIP_ASSETS[shipId];
  if (RACE_FIGHTER_SHIPS.has(shipId)) {
    return `/assets/race_${race}_ship_fighter.webp`;
  }
  if (RACE_CAPITAL_SHIPS.has(shipId)) {
    return `/assets/race_${race}_ship_capital.webp`;
  }
  return SHIP_ASSETS[shipId];
}

export function getRaceShipBorderClass(race?: LifeformRace): string {
  switch (race) {
    case 'humans':
      return 'border-sky-400/70 shadow-sm shadow-sky-500/25';
    case 'rocktal':
      return 'border-amber-400/70 shadow-sm shadow-amber-500/25';
    case 'mechas':
      return 'border-rose-400/70 shadow-sm shadow-rose-500/25';
    case 'kaelesh':
      return 'border-purple-400/70 shadow-sm shadow-purple-500/25';
    default:
      return 'border-space-700';
  }
}

export function getRaceLifeformBuildingAsset(race: LifeformRace, buildingIndex: number): string {
  const mod = Math.abs(Math.floor(buildingIndex)) % 3;
  if (mod === 0) {
    return `/assets/race_${race}_building_housing.webp`;
  }
  if (mod === 1) {
    return `/assets/race_${race}_building_industry.webp`;
  }
  return LIFEFORM_ARCHITECTURE_ASSETS[race];
}

export const ITEM_ASSETS: Record<ShopItemId, string> = {
  booster_metal_30: './assets/building_metal_mine.webp',
  booster_crystal_30: './assets/building_crystal_mine.webp',
  booster_deut_30: './assets/building_deuterium_synthesizer.webp',
  booster_energy_30: './assets/building_solar_plant.webp',
  kraken_gold: './assets/building_robotics_factory.webp',
  detroid_gold: './assets/building_shipyard.webp',
  newtron_gold: './assets/building_research_lab.webp',
  planet_fields_15: './assets/building_terraformer.webp',
  moons_item: './assets/moon.webp',
  fleet_slot_plus_2: './assets/item_fleet_slot_plus_2.webp',
  expedition_slot_plus_1: './assets/item_expedition_slot_plus_1.webp',
  safe_expedition_beacon: './assets/item_safe_expedition_beacon.webp',
  emergency_shield_capacitor: './assets/item_emergency_shield_capacitor.webp',
  hyperdrive_overcharger: './assets/item_hyperdrive_overcharger.webp',
  truce_jammer: './assets/item_truce_jammer.webp',
  nanite_repair_kit: './assets/item_nanite_repair_kit.webp',
  ancient_artifact_core: './assets/item_ancient_artifact_core.webp',
  lost_fleet_blueprint: './assets/item_lost_fleet_blueprint.webp',
  lifeform_growth_serum: './assets/item_lifeform_growth_serum.webp',
  debris_magnet: './assets/item_debris_magnet.webp',
  supply_crate: './assets/item_supply_crate.webp',
  galactic_festival_pass: './assets/item_galactic_festival_pass.webp',
};

export function getItemAsset(id: ShopItemId): string {
  return ITEM_ASSETS[id];
}
