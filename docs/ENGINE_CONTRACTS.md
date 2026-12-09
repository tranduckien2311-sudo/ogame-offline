# Engine Function Contracts (Shared between acc2 and acc3)

All types come from `../types/game`.

## 1. `src/data/coreCatalog.ts` (owned by acc2)
Exports:
- `BUILDINGS: Record<BuildingId, { id: BuildingId; nameVi: string; category: 'resource' | 'facility'; baseCost: Resources; factor: number; requires?: Partial<Record<BuildingId | ResearchId, number>>; descriptionVi: string }>`
- `RESEARCHES: Record<ResearchId, { id: ResearchId; nameVi: string; baseCost: Resources; factor: number; requires?: Partial<Record<BuildingId | ResearchId, number>>; descriptionVi: string }>`
- `SHIPS: Record<ShipId, { id: ShipId; nameVi: string; cost: Resources; hull: number; shield: number; attack: number; cargo: number; speed: number; fuel: number; drive: 'combustion' | 'impulse' | 'hyperspace'; rapidFire?: Partial<Record<CombatUnitId, number>>; requires?: Partial<Record<BuildingId | ResearchId, number>>; descriptionVi: string }>`
- `DEFENSES: Record<DefenseId, { id: DefenseId; nameVi: string; cost: Resources; hull: number; shield: number; attack: number; maxPerPlanet?: number; requires?: Partial<Record<BuildingId | ResearchId, number>>; descriptionVi: string }>`
- `CHARACTER_CLASSES: Record<CharacterClass, { id: CharacterClass; nameVi: string; summaryVi: string; mineBonus: number; energyBonus: number; combatSpeedBonus: number; cargoBonus: number; expeditionBonus: number }>`

## 2. `src/engine/formulas.ts` (owned by acc2)
Exports:
- `getBuildingCost(id: BuildingId, level: number): Resources`
- `getResearchCost(id: ResearchId, level: number): Resources`
- `getProductionPerHour(planet: Planet, player: Player, ecoSpeed: number, lifeformBonuses?: { metal?: number; crystal?: number; deuterium?: number; energy?: number }): { metal: number; crystal: number; deuterium: number; energyProduced: number; energyUsed: number; energyFactor: number }`
- `getStorageCapacity(planet: Planet): Resources`
- `getBuildTimeMs(cost: Resources, roboticsLevel: number, naniteLevel: number, ecoSpeed: number): number`
- `getResearchTimeMs(cost: Resources, labLevel: number, researchSpeed: number): number`
- `getShipyardUnitTimeMs(cost: Resources, shipyardLevel: number, naniteLevel: number, ecoSpeed: number): number`
- `getFleetDistance(origin: Coordinates, target: Coordinates): number`
- `getFleetDurationMs(ships: ShipMap, player: Player, origin: Coordinates, target: Coordinates, fleetSpeed: number, speedPercent?: number): number`
- `getFleetFuelCost(ships: ShipMap, distance: number, durationSeconds: number, fuelFactor?: number): number`
- `getFleetCargoCapacity(ships: ShipMap, player: Player): number`
- `canAfford(available: Resources, cost: Resources): boolean`
- `meetsRequirements(requires: Partial<Record<BuildingId | ResearchId, number>> | undefined, planet: Planet, player: Player): boolean`

## 3. `src/engine/combat.ts` (owned by acc2)
Exports:
- `simulateCombat(attackers: CombatSideInput[], defenders: CombatSideInput[], defenderResources: Resources, attackerCargoCapacity: number, debrisFactor?: number, rng?: () => number): CombatResult`

## 4. `src/engine/fleet.ts` (owned by acc2)
Exports:
- `dispatchFleet(state: GameState, params: { ownerId: string; originPlanetId: string; targetCoords: Coordinates; mission: FleetMissionType; ships: ShipMap; cargo?: Resources; speedPercent?: number; now: number }): { ok: boolean; error?: string; fleet?: FleetMission }`
- `resolveDueFleets(state: GameState, now: number): GameMessage[]`
