import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Crosshair,
  Eye,
  Flag,
  Fuel,
  Globe,
  Home,
  Package,
  Recycle,
  Rocket,
  Send,
  Shield,
  Swords,
  Truck,
} from 'lucide-react';
import { SHIPS } from '../data/coreCatalog';
import {
  getEffectiveFuelFactor,
  getFleetCargoCapacity,
  getFleetDistance,
  getFleetDurationMs,
  getFleetFuelCost,
} from '../engine/formulas';
import { getLifeformBonuses } from '../engine/lifeforms';
import { areAllies, hasActivePact } from '../ai/diplomacy';
import {
  Coordinates,
  FleetMissionType,
  Planet,
  Resources,
  ShipId,
  ShipMap,
} from '../types/game';
import { getMaxFleetSlots } from '../engine/fleet';
import { GameStore } from '../store/useGameStore';
import {
  ARCHETYPE_LABELS_VI,
  MISSION_LABELS_VI,
  formatCompact,
  formatCoords,
  formatDurationMs,
  formatResourcesInline,
} from './format';
import {
  ASSET_MOON,
  getLifeformEmblemAsset,
  getPlanetAssetByPosition,
  getRaceShipAsset,
  getRaceShipBorderClass,
  getShipAsset,
  isRaceStyledShip,
} from './assets';

interface FleetGalaxyViewProps {
  store: GameStore;
}

type FleetSubTab = 'galaxy' | 'fleet';

const ALL_MISSIONS: FleetMissionType[] = [
  'attack',
  'acs_attack',
  'acs_defend',
  'transport',
  'deploy',
  'espionage',
  'harvest',
  'colonize',
  'expedition',
];

const MOVABLE_SHIPS = Object.values(SHIPS).filter((s) => s.speed > 0);

const SPEED_STEPS = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10] as const;

export const FleetGalaxyView: React.FC<FleetGalaxyViewProps> = ({ store }) => {
  const { state, humanPlayer, activePlanet, now } = store;

  const [subTab, setSubTab] = useState<FleetSubTab>('galaxy');
  const [viewGalaxy, setViewGalaxy] = useState<number>(activePlanet?.coords.galaxy ?? 1);
  const [viewSystem, setViewSystem] = useState<number>(activePlanet?.coords.system ?? 1);

  // Fleet Dispatch form state
  const [mission, setMission] = useState<FleetMissionType>('attack');
  const [targetGalaxy, setTargetGalaxy] = useState<number>(activePlanet?.coords.galaxy ?? 1);
  const [targetSystem, setTargetSystem] = useState<number>(activePlanet?.coords.system ?? 1);
  const [targetPosition, setTargetPosition] = useState<number>(1);
  const [targetIsMoon, setTargetIsMoon] = useState<boolean>(false);
  const [speedPercent, setSpeedPercent] = useState<number>(100);
  const [selectedShips, setSelectedShips] = useState<ShipMap>({});
  const [cargo, setCargo] = useState<Resources>({ metal: 0, crystal: 0, deuterium: 0 });

  const planetsBySlot = useMemo(() => {
    const map = new Map<number, Planet>();
    if (!state) return map;
    for (const p of Object.values(state.planets)) {
      if (
        !p.coords.isMoon &&
        p.coords.galaxy === viewGalaxy &&
        p.coords.system === viewSystem
      ) {
        map.set(p.coords.position, p);
      }
    }
    return map;
  }, [state, viewGalaxy, viewSystem]);

  if (!state || !humanPlayer || !activePlanet) return null;

  const maxGalaxies = Math.max(1, state.settings.galaxies);
  const maxSystems = Math.max(1, state.settings.systemsPerGalaxy);

  const clampedGalaxy = Math.min(maxGalaxies, Math.max(1, viewGalaxy));
  const clampedSystem = Math.min(maxSystems, Math.max(1, viewSystem));

  const targetCoords: Coordinates = {
    galaxy: Math.min(maxGalaxies, Math.max(1, targetGalaxy)),
    system: Math.min(maxSystems, Math.max(1, targetSystem)),
    position: mission === 'expedition' ? 16 : Math.min(16, Math.max(1, targetPosition)),
    isMoon: mission === 'expedition' ? false : targetIsMoon || undefined,
  };

  const targetPlanet = Object.values(state.planets).find(
    (p) =>
      p.coords.galaxy === targetCoords.galaxy &&
      p.coords.system === targetCoords.system &&
      p.coords.position === targetCoords.position &&
      Boolean(p.coords.isMoon) === Boolean(targetCoords.isMoon)
  );

  // Clean selected ships against current available stock on activePlanet
  const effectiveShips: ShipMap = {};
  let totalSelectedShips = 0;
  for (const s of MOVABLE_SHIPS) {
    const avail = activePlanet.ships[s.id] ?? 0;
    const picked = Math.min(avail, Math.max(0, Math.floor(selectedShips[s.id] ?? 0)));
    if (picked > 0) {
      effectiveShips[s.id] = picked;
      totalSelectedShips += picked;
    }
  }

  const lfBonuses = getLifeformBonuses(activePlanet);
  const distance = getFleetDistance(activePlanet.coords, targetCoords);
  const durationMs =
    totalSelectedShips > 0
      ? getFleetDurationMs(
          effectiveShips,
          humanPlayer,
          activePlanet.coords,
          targetCoords,
          state.settings.fleetSpeed,
          speedPercent,
          activePlanet,
          now,
          lfBonuses.fleetSpeed
        )
      : 0;
  const fuelFactor = getEffectiveFuelFactor(
    humanPlayer,
    activePlanet,
    lfBonuses.fuelReduction,
    now
  );
  const fuelCost =
    durationMs > 0
      ? getFleetFuelCost(effectiveShips, distance, Math.round(durationMs / 1000), fuelFactor)
      : 0;
  const cargoCap = getFleetCargoCapacity(
    effectiveShips,
    humanPlayer,
    activePlanet,
    now,
    lfBonuses.cargo
  );
  const cargoUsed = cargo.metal + cargo.crystal + cargo.deuterium;
  const maxDeutForCargo = Math.max(0, Math.floor(activePlanet.resources.deuterium - fuelCost));
  const enoughFuel = activePlanet.resources.deuterium >= fuelCost + cargo.deuterium;

  const maxFleetSlots = getMaxFleetSlots(humanPlayer, now);
  const activeRace = activePlanet.lifeform?.race ?? humanPlayer.primaryRace;
  const ownActiveFleetsCount = state.fleets.filter((f) => f.ownerId === humanPlayer.id).length;

  const myPlanetIds = new Set(store.myPlanets.map((p) => p.id));
  const visibleFleets = state.fleets
    .filter(
      (f) =>
        f.ownerId === humanPlayer.id ||
        (f.targetPlanetId && myPlanetIds.has(f.targetPlanetId))
    )
    .sort((a, b) => {
      const ta = a.returning && a.returnsAt ? a.returnsAt : a.arrivesAt;
      const tb = b.returning && b.returnsAt ? b.returnsAt : b.arrivesAt;
      return ta - tb;
    });

  const handleQuickPrefill = (coords: Coordinates, nextMission: FleetMissionType) => {
    setMission(nextMission);
    setTargetGalaxy(coords.galaxy);
    setTargetSystem(coords.system);
    setTargetPosition(nextMission === 'expedition' ? 16 : coords.position);
    setTargetIsMoon(Boolean(coords.isMoon));
    setCargo({ metal: 0, crystal: 0, deuterium: 0 });

    // Helpful smart pre-selection based on mission
    const nextShips: ShipMap = {};
    if (nextMission === 'espionage' && (activePlanet.ships.espionageProbe ?? 0) > 0) {
      nextShips.espionageProbe = Math.min(3, activePlanet.ships.espionageProbe ?? 1);
    } else if (nextMission === 'colonize' && (activePlanet.ships.colonyShip ?? 0) > 0) {
      nextShips.colonyShip = 1;
    } else if (nextMission === 'harvest' && (activePlanet.ships.recycler ?? 0) > 0) {
      nextShips.recycler = activePlanet.ships.recycler ?? 1;
    } else if (nextMission === 'transport') {
      if ((activePlanet.ships.largeCargo ?? 0) > 0) {
        nextShips.largeCargo = Math.min(5, activePlanet.ships.largeCargo ?? 1);
      } else if ((activePlanet.ships.smallCargo ?? 0) > 0) {
        nextShips.smallCargo = Math.min(5, activePlanet.ships.smallCargo ?? 1);
      }
    } else if (nextMission === 'expedition') {
      if ((activePlanet.ships.pathfinder ?? 0) > 0) {
        nextShips.pathfinder = 1;
      }
      if ((activePlanet.ships.largeCargo ?? 0) > 0) {
        nextShips.largeCargo = Math.min(5, activePlanet.ships.largeCargo ?? 0);
      } else if ((activePlanet.ships.smallCargo ?? 0) > 0) {
        nextShips.smallCargo = Math.min(10, activePlanet.ships.smallCargo ?? 0);
      }
    }
    setSelectedShips(nextShips);
    setSubTab('fleet');
  };

  const handleSelectAllShips = () => {
    const all: ShipMap = {};
    for (const s of MOVABLE_SHIPS) {
      const avail = activePlanet.ships[s.id] ?? 0;
      if (avail > 0) all[s.id] = avail;
    }
    setSelectedShips(all);
  };

  const handleClearShips = () => {
    setSelectedShips({});
    setCargo({ metal: 0, crystal: 0, deuterium: 0 });
  };

  const setShipQty = (id: ShipId, qty: number) => {
    const avail = activePlanet.ships[id] ?? 0;
    const next = Math.max(0, Math.min(avail, Math.floor(qty)));
    setSelectedShips((prev) => {
      const copy = { ...prev };
      if (next <= 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const updateCargoField = (field: keyof Resources, rawValue: number) => {
    const clean = Math.max(0, Math.floor(rawValue));
    const otherUsed = cargoUsed - cargo[field];
    const capLeft = Math.max(0, cargoCap - otherUsed);
    const planetAvail =
      field === 'deuterium' ? maxDeutForCargo : Math.floor(activePlanet.resources[field]);
    const clamped = Math.min(clean, capLeft, planetAvail);
    setCargo((prev) => ({ ...prev, [field]: clamped }));
  };

  const handleFillCargo = () => {
    let remaining = cargoCap;
    const m = Math.min(remaining, Math.floor(activePlanet.resources.metal));
    remaining -= m;
    const c = Math.min(remaining, Math.floor(activePlanet.resources.crystal));
    remaining -= c;
    const d = Math.min(remaining, maxDeutForCargo);
    setCargo({ metal: m, crystal: c, deuterium: d });
  };

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = store.sendFleet({
      targetCoords,
      mission,
      ships: effectiveShips,
      cargo,
      speedPercent,
    });
    if (ok) {
      setSelectedShips({});
      setCargo({ metal: 0, crystal: 0, deuterium: 0 });
    }
  };

  const shiftSystem = (delta: number) => {
    let g = clampedGalaxy;
    let s = clampedSystem + delta;
    if (s < 1) {
      g = g > 1 ? g - 1 : maxGalaxies;
      s = maxSystems;
    } else if (s > maxSystems) {
      g = g < maxGalaxies ? g + 1 : 1;
      s = 1;
    }
    setViewGalaxy(g);
    setViewSystem(s);
  };

  const canDispatch =
    totalSelectedShips > 0 &&
    durationMs > 0 &&
    enoughFuel &&
    cargoUsed <= cargoCap &&
    ownActiveFleetsCount < maxFleetSlots;

  return (
    <div className="space-y-3">
      {/* Sub-tab switch */}
      <div className="grid grid-cols-2 gap-1.5 bg-space-900 p-1 rounded-2xl border border-space-700/80">
        <button
          type="button"
          onClick={() => setSubTab('galaxy')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition ${
            subTab === 'galaxy'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Globe className="w-4 h-4" />
          Thiên hà (Bản đồ)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('fleet')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition ${
            subTab === 'fleet'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Rocket className="w-4 h-4" />
          Hạm đội ({ownActiveFleetsCount}/{maxFleetSlots})
        </button>
      </div>

      {/* GALAXY MAP TAB */}
      {subTab === 'galaxy' && (
        <div className="space-y-3">
          {/* Galaxy & System Navigator */}
          <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 font-semibold">Thiên hà</span>
                <div className="inline-flex items-center bg-space-950 border border-space-700 rounded-xl overflow-hidden">
                  {Array.from({ length: maxGalaxies }, (_, i) => i + 1).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setViewGalaxy(g)}
                      className={`px-2.5 py-1 text-xs font-bold transition ${
                        clampedGalaxy === g
                          ? 'bg-cyan-500 text-space-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      G{g}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setViewGalaxy(activePlanet.coords.galaxy);
                  setViewSystem(activePlanet.coords.system);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-space-800 border border-space-700 text-[11px] font-semibold text-cyan-300 hover:border-cyan-500/50"
              >
                <Home className="w-3.5 h-3.5" />
                Hệ nhà
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftSystem(-1)}
                className="p-2 rounded-xl bg-space-800 border border-space-700 text-slate-200 hover:border-cyan-500/50 active:scale-95"
                aria-label="Hệ trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 flex-1 justify-center">
                <span className="text-xs text-slate-400">Hệ mặt trời</span>
                <input
                  type="number"
                  min={1}
                  max={maxSystems}
                  value={clampedSystem}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(maxSystems, Number(e.target.value) || 1));
                    setViewSystem(val);
                  }}
                  className="w-16 bg-space-950 border border-space-700 rounded-xl px-2 py-1 text-center text-sm font-mono font-bold text-white focus:outline-none focus:border-cyan-400"
                />
                <span className="text-xs text-slate-500 font-mono">/ {maxSystems}</span>
              </div>

              <button
                type="button"
                onClick={() => shiftSystem(1)}
                className="p-2 rounded-xl bg-space-800 border border-space-700 text-slate-200 hover:border-cyan-500/50 active:scale-95"
                aria-label="Hệ sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          {/* 15 Planet Slots */}
          <div className="space-y-2">
            {Array.from({ length: 15 }, (_, idx) => {
              const pos = idx + 1;
              const planet = planetsBySlot.get(pos);
              const owner = planet ? state.players[planet.ownerId] : undefined;
              const isMine = owner?.id === humanPlayer.id;
              const isSelfActive = planet?.id === activePlanet.id;
              const alliance = owner?.allianceId ? state.alliances[owner.allianceId] : undefined;
              const arch = owner?.botArchetype ? ARCHETYPE_LABELS_VI[owner.botArchetype] : null;
              const isAlly = owner && !isMine && areAllies(state, humanPlayer.id, owner.id);
              const isWar = owner && !isMine && hasActivePact(state, humanPlayer.id, owner.id, 'war');
              const isNap = owner && !isMine && hasActivePact(state, humanPlayer.id, owner.id, 'nap');
              const hasDebris =
                Boolean(planet) && (planet!.debris.metal > 0 || planet!.debris.crystal > 0);
              const slotCoords: Coordinates = {
                galaxy: clampedGalaxy,
                system: clampedSystem,
                position: pos,
              };

              return (
                <div
                  key={pos}
                  className={`rounded-2xl border p-2.5 transition ${
                    isMine
                      ? 'bg-cyan-500/10 border-cyan-500/40'
                      : isWar
                        ? 'bg-rose-500/10 border-rose-500/40'
                        : isAlly
                          ? 'bg-emerald-500/10 border-emerald-500/35'
                          : planet
                            ? 'bg-space-900/90 border-space-700/80'
                            : 'bg-space-950/60 border-space-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {/* Slot index & Planet visual */}
                    <div className="relative shrink-0">
                      {planet ? (
                        <img
                          src={getPlanetAssetByPosition(pos)}
                          alt={planet.name}
                          className="w-11 h-11 rounded-full object-cover border border-white/15 bg-space-950"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full border border-dashed border-space-700 bg-space-900/60 flex items-center justify-center text-xs font-mono text-slate-500">
                          {pos}
                        </div>
                      )}
                      <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-space-950 border border-space-700 text-[10px] font-mono font-bold text-slate-300 flex items-center justify-center">
                        {pos}
                      </span>
                      {planet?.hasMoon && (
                        <img
                          src={ASSET_MOON}
                          alt="Mặt trăng"
                          title="Có Mặt Trăng"
                          className="w-4 h-4 rounded-full object-cover border border-indigo-300/60 absolute -bottom-0.5 -right-0.5 bg-space-950"
                        />
                      )}
                    </div>

                    {/* Planet / Owner details */}
                    <div className="min-w-0 flex-1">
                      {planet && owner ? (
                        <>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white truncate">
                              {planet.name}
                            </span>
                            {isSelfActive && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold">
                                Hiện tại
                              </span>
                            )}
                            {alliance && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-space-800 border border-space-600 text-sky-300 font-mono font-bold">
                                [{alliance.tag}]
                              </span>
                            )}
                            {arch && (
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold ${arch.badge}`}
                              >
                                {arch.name}
                              </span>
                            )}
                            {isNap && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                                NAP
                              </span>
                            )}
                            {isWar && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 font-semibold">
                                Chiến tranh
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                            <img
                              src={getLifeformEmblemAsset(owner.primaryRace)}
                              alt={owner.primaryRace}
                              className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
                            />
                            <span
                              className={`truncate ${
                                isMine ? 'text-cyan-300 font-semibold' : 'text-slate-300'
                              }`}
                            >
                              {owner.name}
                            </span>
                            <span className="text-slate-500">•</span>
                            <span className="font-mono text-amber-300/90 shrink-0">
                              {formatCompact(owner.points.total)}đ
                            </span>
                          </div>

                          {hasDebris && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[10px] text-amber-200 font-mono">
                              <Recycle className="w-3 h-3 text-amber-400" />
                              Mảnh vỡ: {formatCompact(planet.debris.metal)} M •{' '}
                              {formatCompact(planet.debris.crystal)} C
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-slate-400">
                              Vị trí trống {formatCoords(slotCoords)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Có thể cử Tàu Thuộc Địa khai phá
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleQuickPrefill(slotCoords, 'colonize')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/25 active:scale-95 shrink-0"
                          >
                            <Flag className="w-3 h-3" />
                            Thuộc địa
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick 1-tap actions for occupied planets */}
                  {planet && owner && (
                    <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-space-800/80">
                      {!isMine ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleQuickPrefill(slotCoords, 'espionage')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[11px] font-semibold hover:bg-sky-500/25"
                          >
                            <Eye className="w-3 h-3" />
                            Do thám
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickPrefill(slotCoords, 'attack')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-semibold hover:bg-rose-500/25"
                          >
                            <Swords className="w-3 h-3" />
                            Tấn công
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickPrefill(slotCoords, 'transport')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-space-800 border border-space-700 text-slate-300 text-[11px] font-semibold hover:text-white"
                          >
                            <Truck className="w-3 h-3" />
                            Vận chuyển
                          </button>
                          {isAlly && (
                            <button
                              type="button"
                              onClick={() => handleQuickPrefill(slotCoords, 'acs_defend')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold"
                            >
                              <Shield className="w-3 h-3" />
                              ACS Thủ
                            </button>
                          )}
                        </>
                      ) : (
                        !isSelfActive && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleQuickPrefill(slotCoords, 'transport')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[11px] font-semibold"
                            >
                              <Truck className="w-3 h-3" />
                              Vận chuyển
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickPrefill(slotCoords, 'deploy')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 text-[11px] font-semibold"
                            >
                              <Rocket className="w-3 h-3" />
                              Đóng quân
                            </button>
                          </>
                        )
                      )}

                      {hasDebris && (
                        <button
                          type="button"
                          onClick={() => handleQuickPrefill(slotCoords, 'harvest')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-semibold hover:bg-amber-500/25"
                        >
                          <Recycle className="w-3 h-3" />
                          Thu hoạch
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Slot 16: Deep Space Expedition */}
            <div className="rounded-2xl border border-purple-500/35 bg-purple-500/10 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-purple-400 shrink-0" />
                  Vùng Không Gian Sâu [{clampedGalaxy}:{clampedSystem}:16]
                </div>
                <p className="text-[11px] text-purple-200/75 mt-0.5">
                  Cử hạm đội thám hiểm săn tài nguyên, tàu thất lạc hoặc chạm trán hải tặc.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleQuickPrefill(
                    { galaxy: clampedGalaxy, system: clampedSystem, position: 16 },
                    'expedition'
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold shrink-0 active:scale-95"
              >
                Thám hiểm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLEET DISPATCH & ACTIVE FLEETS TAB */}
      {subTab === 'fleet' && (
        <div className="space-y-3.5">
          <form onSubmit={handleDispatch} className="space-y-3">
            {/* Mission Selector */}
            <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
                  Nhiệm vụ & Tọa độ mục tiêu
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  Ô bay: <strong className="text-cyan-300">{ownActiveFleetsCount}/{maxFleetSlots}</strong>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {ALL_MISSIONS.map((m) => {
                  const active = mission === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMission(m);
                        if (m === 'expedition') {
                          setTargetPosition(16);
                          setTargetIsMoon(false);
                        } else if (targetPosition === 16) {
                          setTargetPosition(1);
                        }
                      }}
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border transition truncate ${
                        active
                          ? m === 'attack' || m === 'acs_attack'
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-space-950/70 border-space-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {MISSION_LABELS_VI[m]}
                    </button>
                  );
                })}
              </div>

              {/* Coordinates + Speed */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Thiên hà</label>
                  <input
                    type="number"
                    min={1}
                    max={maxGalaxies}
                    value={targetCoords.galaxy}
                    onChange={(e) => setTargetGalaxy(Number(e.target.value) || 1)}
                    className="w-full bg-space-950 border border-space-700 rounded-xl px-2 py-1.5 text-xs font-mono text-white text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Hệ sao</label>
                  <input
                    type="number"
                    min={1}
                    max={maxSystems}
                    value={targetCoords.system}
                    onChange={(e) => setTargetSystem(Number(e.target.value) || 1)}
                    className="w-full bg-space-950 border border-space-700 rounded-xl px-2 py-1.5 text-xs font-mono text-white text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Vị trí</label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    disabled={mission === 'expedition'}
                    value={targetCoords.position}
                    onChange={(e) => setTargetPosition(Number(e.target.value) || 1)}
                    className="w-full bg-space-950 border border-space-700 rounded-xl px-2 py-1.5 text-xs font-mono text-white text-center disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Tốc độ</label>
                  <select
                    value={speedPercent}
                    onChange={(e) => setSpeedPercent(Number(e.target.value))}
                    className="w-full bg-space-950 border border-space-700 rounded-xl px-1.5 py-1.5 text-xs font-mono text-cyan-300 text-center"
                  >
                    {SPEED_STEPS.map((sp) => (
                      <option key={sp} value={sp} className="bg-space-900 text-white">
                        {sp}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Target summary strip */}
              <div className="bg-space-950/75 border border-space-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400 truncate">
                  Đích {formatCoords(targetCoords)}:{' '}
                  <strong className="text-white">
                    {mission === 'expedition'
                      ? 'Không gian sâu (Thám hiểm)'
                      : targetPlanet
                        ? `${targetPlanet.name} (${state.players[targetPlanet.ownerId]?.name ?? 'Không rõ'})`
                        : 'Vị trí trống'}
                  </strong>
                </span>
                {targetPlanet?.hasMoon && mission !== 'expedition' && (
                  <button
                    type="button"
                    onClick={() => setTargetIsMoon((v) => !v)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold shrink-0 border ${
                      targetIsMoon
                        ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                        : 'bg-space-800 border-space-700 text-slate-400'
                    }`}
                  >
                    ☾ Mặt trăng
                  </button>
                )}
              </div>
            </section>

            {/* Ship Pickers */}
            <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Rocket className="w-3.5 h-3.5 text-sky-400" />
                  Chọn tàu ({formatCompact(totalSelectedShips)})
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllShips}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold hover:bg-cyan-500/30"
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={handleClearShips}
                    className="px-2.5 py-1 rounded-lg bg-space-800 border border-space-700 text-slate-300 text-[11px] font-semibold hover:text-white"
                  >
                    Xóa
                  </button>
                </div>
              </div>

              {MOVABLE_SHIPS.every((s) => (activePlanet.ships[s.id] ?? 0) === 0) ? (
                <div className="text-xs text-slate-400 text-center py-4 bg-space-950/60 rounded-xl border border-dashed border-space-700">
                  Hành tinh hiện chưa có tàu chiến nào tại cảng. Hãy đóng tàu ở mục Xây dựng → Xưởng tàu.
                </div>
              ) : (
                <div className="space-y-2">
                  {MOVABLE_SHIPS.filter((s) => (activePlanet.ships[s.id] ?? 0) > 0).map((s) => {
                    const avail = activePlanet.ships[s.id] ?? 0;
                    const picked = effectiveShips[s.id] ?? 0;
                    return (
                      <div
                        key={s.id}
                        className={`flex items-center gap-2.5 p-2 rounded-xl border transition ${
                          picked > 0
                            ? 'bg-cyan-500/10 border-cyan-500/40'
                            : 'bg-space-950/65 border-space-800'
                        }`}
                      >
                        <img
                          src={getRaceShipAsset(s.id, activeRace)}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = getShipAsset(s.id);
                          }}
                          alt={s.nameVi}
                          className={`w-9 h-9 rounded-lg object-cover border bg-space-900 shrink-0 ${
                            isRaceStyledShip(s.id)
                              ? getRaceShipBorderClass(activeRace)
                              : 'border-white/10'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate">{s.nameVi}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            Sẵn có: <strong className="text-sky-300">{formatCompact(avail)}</strong> • Khoang:{' '}
                            {formatCompact(s.cargo)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={avail}
                            value={picked}
                            onChange={(e) => setShipQty(s.id, Number(e.target.value) || 0)}
                            className="w-16 bg-space-950 border border-space-700 rounded-lg px-1.5 py-1 text-xs font-mono text-white text-center"
                          />
                          <button
                            type="button"
                            onClick={() => setShipQty(s.id, avail)}
                            className="px-2 py-1 rounded-lg bg-space-800 text-[10px] font-bold text-cyan-300 hover:bg-space-700"
                          >
                            Max
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Cargo Sliders */}
            <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-emerald-400" />
                  Hàng hóa mang theo
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={cargoCap <= 0}
                    onClick={handleFillCargo}
                    className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold disabled:opacity-40"
                  >
                    Đầy khoang
                  </button>
                  <button
                    type="button"
                    onClick={() => setCargo({ metal: 0, crystal: 0, deuterium: 0 })}
                    className="px-2 py-1 rounded-lg bg-space-800 text-slate-400 text-[10px] font-semibold"
                  >
                    0
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <CargoSliderRow
                  label="Kim loại"
                  colorClass="text-metal"
                  value={cargo.metal}
                  max={Math.min(
                    Math.floor(activePlanet.resources.metal),
                    Math.max(0, cargoCap - cargo.crystal - cargo.deuterium)
                  )}
                  onChange={(v) => updateCargoField('metal', v)}
                />
                <CargoSliderRow
                  label="Tinh thể"
                  colorClass="text-crystal"
                  value={cargo.crystal}
                  max={Math.min(
                    Math.floor(activePlanet.resources.crystal),
                    Math.max(0, cargoCap - cargo.metal - cargo.deuterium)
                  )}
                  onChange={(v) => updateCargoField('crystal', v)}
                />
                <CargoSliderRow
                  label="Deuterium"
                  colorClass="text-deut"
                  value={cargo.deuterium}
                  max={Math.min(
                    maxDeutForCargo,
                    Math.max(0, cargoCap - cargo.metal - cargo.crystal)
                  )}
                  onChange={(v) => updateCargoField('deuterium', v)}
                />
              </div>
            </section>

            {/* Live Flight Preview + Dispatch */}
            <section className="bg-space-900/95 border border-cyan-500/35 rounded-2xl p-3.5 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-space-950/80 rounded-xl p-2 border border-space-800">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Clock className="w-3 h-3 text-cyan-400" />
                    Thời gian
                  </div>
                  <div className="text-xs font-mono font-bold text-white mt-0.5">
                    {durationMs > 0 ? formatDurationMs(durationMs) : '--'}
                  </div>
                </div>
                <div className="bg-space-950/80 rounded-xl p-2 border border-space-800">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Fuel className="w-3 h-3 text-emerald-400" />
                    Nhiên liệu
                  </div>
                  <div
                    className={`text-xs font-mono font-bold mt-0.5 ${
                      enoughFuel ? 'text-deut' : 'text-rose-400'
                    }`}
                  >
                    {formatCompact(fuelCost)} D
                  </div>
                </div>
                <div className="bg-space-950/80 rounded-xl p-2 border border-space-800">
                  <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                    <Package className="w-3 h-3 text-amber-400" />
                    Khoang hàng
                  </div>
                  <div
                    className={`text-xs font-mono font-bold mt-0.5 ${
                      cargoUsed > cargoCap ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  >
                    {formatCompact(cargoUsed)}/{formatCompact(cargoCap)}
                  </div>
                </div>
              </div>

              {!enoughFuel && totalSelectedShips > 0 && (
                <div className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-500/40 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Không đủ Deuterium cho nhiên liệu bay ({formatCompact(fuelCost)} D).
                </div>
              )}

              <button
                type="submit"
                disabled={!canDispatch}
                className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                  canDispatch
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-500/20 active:scale-[0.99]'
                    : 'bg-space-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Send className="w-4 h-4" />
                Xuất Kích: {MISSION_LABELS_VI[mission]} {formatCoords(targetCoords)}
              </button>
            </section>
          </form>

          {/* Active Flying Fleets */}
          <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              Hạm Đội Đang Hoạt Động ({visibleFleets.length})
            </h3>

            {visibleFleets.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-3">
                Chưa có hạm đội nào đang trên đường bay.
              </p>
            ) : (
              <div className="space-y-2">
                {visibleFleets.map((f) => {
                  const isMine = f.ownerId === humanPlayer.id;
                  const isHostile =
                    !isMine && !f.returning && (f.mission === 'attack' || f.mission === 'acs_attack');
                  const isAllyDefend = !isMine && f.mission === 'acs_defend';
                  const ownerName = state.players[f.ownerId]?.name ?? 'Không rõ';
                  const targetEta = f.returning && f.returnsAt ? f.returnsAt : f.arrivesAt;
                  const remaining = Math.max(0, targetEta - now);
                  const totalShips = Object.values(f.ships).reduce((acc, v) => acc + (v ?? 0), 0);
                  const hasCargo = f.cargo.metal + f.cargo.crystal + f.cargo.deuterium > 0;

                  return (
                    <div
                      key={f.id}
                      className={`rounded-xl border p-2.5 space-y-1.5 ${
                        isHostile
                          ? 'bg-rose-500/15 border-rose-500/50'
                          : isAllyDefend
                            ? 'bg-emerald-500/15 border-emerald-500/40'
                            : 'bg-space-950/75 border-space-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isHostile && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          {isAllyDefend && <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          <span className="text-xs font-bold text-white truncate">
                            {MISSION_LABELS_VI[f.mission]}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              f.returning
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-cyan-500/15 text-cyan-300'
                            }`}
                          >
                            {f.returning ? 'Đang về' : 'Đang tiến tới'}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-cyan-300 shrink-0">
                          {formatDurationMs(remaining)}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                        <span>
                          {isMine ? 'Của bạn' : ownerName} • {formatCoords(f.originCoords)} →{' '}
                          {formatCoords(f.targetCoords)}
                        </span>
                        <span className="font-mono text-slate-300">{formatCompact(totalShips)} tàu</span>
                      </div>

                      {hasCargo && (
                        <div className="text-[10px] text-emerald-300 font-mono">
                          Hàng: {formatResourcesInline(f.cargo)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

interface CargoSliderRowProps {
  label: string;
  colorClass: string;
  value: number;
  max: number;
  onChange: (val: number) => void;
}

const CargoSliderRow: React.FC<CargoSliderRowProps> = ({
  label,
  colorClass,
  value,
  max,
  onChange,
}) => {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className={`font-semibold ${colorClass}`}>{label}</span>
        <span className="font-mono text-slate-300">
          {formatCompact(value)} / {formatCompact(max)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={Math.max(0, max)}
          step={Math.max(1, Math.floor(max / 100))}
          value={Math.min(value, max)}
          disabled={max <= 0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 accent-cyan-400 h-1.5 bg-space-800 rounded-lg cursor-pointer"
        />
        <button
          type="button"
          disabled={max <= 0}
          onClick={() => onChange(max)}
          className="px-2 py-0.5 rounded bg-space-800 text-[10px] font-bold text-cyan-300 disabled:opacity-40"
        >
          Max
        </button>
      </div>
    </div>
  );
};
