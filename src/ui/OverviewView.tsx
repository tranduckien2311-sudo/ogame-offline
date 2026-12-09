import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  Edit3,
  Globe,
  Moon,
  Radar,
  Rocket,
  Shield,
  Sparkles,
  Trophy,
  X,
  Check,
  Clock,
  Zap,
} from 'lucide-react';
import { BUILDINGS, CHARACTER_CLASSES, DEFENSES, RESEARCHES, SHIPS } from '../data/coreCatalog';
import { LIFEFORMS_CATALOG, getLifeformBuildingDef } from '../data/lifeformsCatalog';
import {
  BuildingId,
  CharacterClass,
  DefenseId,
  FleetMission,
  ResearchId,
  ShipId,
  ShipMap,
} from '../types/game';
import { getEffectiveMaxFields, getUsedFields } from '../engine/economy';
import { getPhalanxRange, PHALANX_SCAN_COST_DEUT } from '../engine/fleet';
import { getLifeformPopulationCap } from '../engine/lifeforms';
import { GameStore } from '../store/useGameStore';
import { getLifeformEmblemAsset, getPlanetAsset } from './assets';
import {
  ARCHETYPE_LABELS_VI,
  MISSION_LABELS_VI,
  formatCompact,
  formatCoords,
  formatDurationMs,
} from './format';

interface OverviewViewProps {
  store: GameStore;
  onJumpToTab: (tab: 'economy' | 'fleet' | 'science' | 'diplomacy') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ store, onJumpToTab }) => {
  const { state, humanPlayer, activePlanet, now } = store;
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showClassPicker, setShowClassPicker] = useState(false);

  // Moon Control Panel state (Phalanx + Jump Gate)
  const [phalanxSystem, setPhalanxSystem] = useState<number>(activePlanet?.coords.system ?? 1);
  const [phalanxPosition, setPhalanxPosition] = useState<number>(activePlanet?.coords.position ?? 1);
  const [phalanxResults, setPhalanxResults] = useState<{
    coordsLabel: string;
    fleets: FleetMission[];
    scannedAt: number;
  } | null>(null);
  const [jumpTargetMoonId, setJumpTargetMoonId] = useState<string>('');
  const [jumpShips, setJumpShips] = useState<ShipMap>({});

  useEffect(() => {
    if (activePlanet) {
      setPhalanxSystem(activePlanet.coords.system);
      setPhalanxPosition(activePlanet.coords.position);
      setPhalanxResults(null);
      setJumpShips({});
    }
  }, [activePlanet?.id]);

  if (!state || !humanPlayer || !activePlanet) return null;

  const isMoon = Boolean(activePlanet.coords.isMoon);
  const childMoon = !isMoon
    ? store.myPlanets.find(
        (p) =>
          p.coords.isMoon &&
          (p.parentPlanetId === activePlanet.id ||
            (p.coords.galaxy === activePlanet.coords.galaxy &&
              p.coords.system === activePlanet.coords.system &&
              p.coords.position === activePlanet.coords.position))
      )
    : undefined;
  const parentPlanet =
    isMoon && activePlanet.parentPlanetId ? state.planets[activePlanet.parentPlanetId] : undefined;

  const otherJumpGateMoons = isMoon
    ? store.myPlanets.filter(
        (p) => p.coords.isMoon && p.id !== activePlanet.id && (p.buildings.jumpGate ?? 0) >= 1
      )
    : [];
  const effectiveJumpTargetId =
    otherJumpGateMoons.some((m) => m.id === jumpTargetMoonId)
      ? jumpTargetMoonId
      : otherJumpGateMoons[0]?.id ?? '';
  const phalanxLevel = activePlanet.buildings.sensorPhalanx ?? 0;
  const phalanxRange = getPhalanxRange(phalanxLevel, humanPlayer, now, parentPlanet);
  const jumpGateLevel = activePlanet.buildings.jumpGate ?? 0;
  const jumpCooldownMs = Math.max(0, (activePlanet.jumpGateReadyAt ?? 0) - now);
  const stationedMovableShips = (Object.entries(activePlanet.ships) as [ShipId, number | undefined][]).filter(
    ([id, qty]) =>
      (qty ?? 0) > 0 && id !== 'solarSatellite' && id !== 'crawler' && id !== 'seismicDriller'
  );

  const usedFields = getUsedFields(activePlanet);
  const maxFields = getEffectiveMaxFields(activePlanet);
  const lf = activePlanet.lifeform;
  const lfCatalog = lf ? LIFEFORMS_CATALOG[lf.race] : null;
  const classInfo = CHARACTER_CLASSES[humanPlayer.characterClass];
  const myAlliance = humanPlayer.allianceId ? state.alliances[humanPlayer.allianceId] : null;

  const myPlanetIds = new Set(store.myPlanets.map((p) => p.id));
  const relevantFleets = state.fleets
    .filter(
      (f) =>
        f.ownerId === humanPlayer.id ||
        (f.targetPlanetId && myPlanetIds.has(f.targetPlanetId))
    )
    .sort((a, b) => a.arrivesAt - b.arrivesAt);

  const rankedPlayers = Object.values(state.players).sort((a, b) => b.points.total - a.points.total);
  const myRank = rankedPlayers.findIndex((p) => p.id === humanPlayer.id) + 1;

  const resolveQueueLabel = (itemType: string, targetId: string): string => {
    if (itemType === 'building') return BUILDINGS[targetId as BuildingId]?.nameVi ?? targetId;
    if (itemType === 'research') return RESEARCHES[targetId as ResearchId]?.nameVi ?? targetId;
    if (itemType === 'ship') return SHIPS[targetId as ShipId]?.nameVi ?? targetId;
    if (itemType === 'defense') return DEFENSES[targetId as DefenseId]?.nameVi ?? targetId;
    if (itemType === 'lifeformBuilding' && lf) {
      return getLifeformBuildingDef(lf.race, targetId)?.nameVi ?? targetId;
    }
    return targetId;
  };

  const handleSaveName = () => {
    if (store.renamePlanet(activePlanet.id, nameInput)) {
      setEditingName(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Planet Hero Card */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-space-800 via-space-900 to-space-950 border border-space-700">
        <div className="relative h-32 w-full overflow-hidden">
          <img
            src={getPlanetAsset(activePlanet)}
            alt={activePlanet.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-space-950 via-space-950/45 to-transparent" />
          {lf && (
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 px-2 py-1 rounded-full bg-space-950/80 border border-white/15 backdrop-blur-sm">
              <img
                src={getLifeformEmblemAsset(lf.race)}
                alt={lfCatalog?.nameVi ?? lf.race}
                className="w-4 h-4 rounded-full object-cover"
              />
              <span className={`text-[10px] font-bold ${lfCatalog?.accentText ?? 'text-cyan-300'}`}>
                {lfCatalog?.nameVi}
              </span>
            </div>
          )}
        </div>
        <div className="p-4 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {editingName ? (
              <div className="flex items-center gap-1.5">
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={24}
                  className="bg-space-950 border border-cyan-500/60 rounded-lg px-2.5 py-1 text-sm text-white w-44 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-300"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="p-1.5 rounded-lg bg-space-800 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white truncate">{activePlanet.name}</h2>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(activePlanet.name);
                    setEditingName(true);
                  }}
                  className="text-slate-400 hover:text-cyan-300"
                  title="Đổi tên hành tinh"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
              <span className="px-2 py-0.5 rounded-md bg-space-950/80 border border-space-700 text-cyan-300 font-mono">
                {formatCoords(activePlanet.coords)}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-space-950/80 border border-space-700 text-slate-300">
                Ô đất: {usedFields}/{maxFields}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-space-950/80 border border-space-700 text-slate-300">
                {activePlanet.tempMin}°C ~ {activePlanet.tempMax}°C
              </span>
              {activePlanet.hasMoon && childMoon && (
                <button
                  type="button"
                  onClick={() => store.selectPlanet(childMoon.id)}
                  className="px-2 py-0.5 rounded-md bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 font-semibold transition"
                >
                  ☾ Vào Mặt Trăng →
                </button>
              )}
              {isMoon && parentPlanet && (
                <button
                  type="button"
                  onClick={() => store.selectPlanet(parentPlanet.id)}
                  className="px-2 py-0.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 font-semibold transition"
                >
                  ← Hành tinh mẹ ({parentPlanet.name})
                </button>
              )}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Hạng Thiên Hà</div>
            <button
              type="button"
              onClick={() => setShowLeaderboard((v) => !v)}
              className="inline-flex items-center gap-1 text-base font-bold text-amber-400 hover:text-amber-300"
            >
              <Trophy className="w-4 h-4" />#{myRank}
            </button>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {formatCompact(humanPlayer.points.total)} điểm
            </div>
          </div>
        </div>

        {/* Empire Identity Badges */}
        <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-space-700/70">
          <button
            type="button"
            onClick={() => setShowClassPicker((v) => !v)}
            className="text-left bg-space-950/60 hover:bg-space-900/80 rounded-xl p-2.5 border border-space-800 hover:border-cyan-500/50 transition"
          >
            <div className="text-[10px] text-slate-400 flex items-center justify-between gap-1">
              <span className="flex items-center gap-1">
                <Crown className="w-3 h-3 text-amber-400" />
                Chỉ Huy & Hệ
              </span>
              <span className="text-[9px] text-cyan-400 font-semibold">Đổi hệ ▾</span>
            </div>
            <div className="text-xs font-semibold text-white truncate mt-0.5">
              {humanPlayer.name} {myAlliance ? `[${myAlliance.tag}]` : ''}
            </div>
            <div className="text-[11px] text-cyan-300">{classInfo.nameVi}</div>
          </button>

          <button
            type="button"
            onClick={() => onJumpToTab('science')}
            className={`text-left rounded-xl p-2.5 border transition ${
              lfCatalog
                ? `${lfCatalog.accentBg} ${lfCatalog.accentBorder}`
                : 'bg-space-950/60 border-space-800'
            }`}
          >
            <div className="text-[10px] text-slate-300 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Chủng tộc Lifeforms
            </div>
            <div className={`text-xs font-semibold mt-0.5 ${lfCatalog?.accentText ?? 'text-white'}`}>
              {lfCatalog?.nameVi ?? 'Chưa kích hoạt'}
            </div>
            {lf && (
              <div className="text-[10px] text-slate-300 tabular-nums">
                Dân số: {formatCompact(lf.population)} / {formatCompact(getLifeformPopulationCap(lf))}
              </div>
            )}
          </button>
        </div>

        {showClassPicker && (
          <div className="mt-2.5 p-3 rounded-xl bg-space-950/90 border border-cyan-500/40 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-cyan-300">Đổi Hệ Nhân Vật (5.000 Vật Chất Tối)</span>
              <button
                type="button"
                onClick={() => setShowClassPicker(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              {(['collector', 'general', 'discoverer'] as CharacterClass[]).map((cls) => {
                const info = CHARACTER_CLASSES[cls];
                const isCur = humanPlayer.characterClass === cls;
                const shipLabel =
                  cls === 'collector'
                    ? 'Tàu độc quyền: Xe Khai Mỏ Tự Động (Crawler)'
                    : cls === 'general'
                      ? 'Tàu độc quyền: Chiến Hạm Tử Thần (Reaper)'
                      : 'Tàu độc quyền: Tàu Mở Đường (Pathfinder)';
                return (
                  <button
                    key={cls}
                    type="button"
                    disabled={isCur}
                    onClick={() => {
                      if (store.switchCharacterClass(cls, 5000)) {
                        setShowClassPicker(false);
                      }
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      isCur
                        ? 'bg-cyan-500/15 border-cyan-400/60 opacity-80'
                        : 'bg-space-900 border-space-700 hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">{info.nameVi}</span>
                      <span className="text-[10px] font-semibold text-cyan-300">
                        {isCur ? 'Đang dùng' : 'Đổi (5.000 DM)'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{info.summaryVi}</div>
                    <div className="text-[10px] text-amber-300 mt-0.5">{shipLabel}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(activePlanet.debris.metal > 0 || activePlanet.debris.crystal > 0) && (
          <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between">
            <span>Bãi mảnh vỡ quỹ đạo:</span>
            <span className="font-semibold tabular-nums">
              {formatCompact(activePlanet.debris.metal)} M • {formatCompact(activePlanet.debris.crystal)} C
            </span>
          </div>
        )}
        </div>
      </section>

      {/* Dedicated Moon Control Panel (Sensor Phalanx + Jump Gate) */}
      {isMoon && (
        <section className="rounded-2xl p-4 bg-gradient-to-br from-indigo-950/70 via-space-900 to-space-950 border border-indigo-500/45 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-200 flex items-center gap-1.5">
              <Moon className="w-4 h-4 text-indigo-300" />
              Bảng Điều Khiển Mặt Trăng
            </h3>
            <div className="flex items-center gap-1.5 text-[10px] font-mono">
              <span className="px-2 py-0.5 rounded-md bg-space-950/80 border border-indigo-500/30 text-indigo-300">
                Căn cứ Lv.{activePlanet.buildings.lunarBase ?? 0}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-space-950/80 border border-cyan-500/30 text-cyan-300">
                Phalanx Lv.{phalanxLevel}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-space-950/80 border border-fuchsia-500/30 text-fuchsia-300">
                Cổng Nhảy Lv.{jumpGateLevel}
              </span>
            </div>
          </div>

          {/* 1. Sensor Phalanx Scanner */}
          <div className="rounded-xl p-3 bg-space-950/75 border border-space-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                <Radar className="w-3.5 h-3.5" />
                Quét Cảm Biến Phalanx
              </div>
              <span className="text-[10px] text-slate-400">
                {phalanxLevel > 0
                  ? `Tầm: ±${phalanxRange} hệ (G${activePlanet.coords.galaxy}) • ${formatCompact(PHALANX_SCAN_COST_DEUT)} Deut`
                  : 'Chưa xây Phalanx'}
              </span>
            </div>

            {phalanxLevel < 1 ? (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>Xây Trạm Cảm Biến Phalanx Lv.1 để quét hạm đội địch quanh đây.</span>
                <button
                  type="button"
                  onClick={() => onJumpToTab('economy')}
                  className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-semibold shrink-0"
                >
                  Xây ngay
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-xs font-mono text-slate-300 bg-space-900 border border-space-700 rounded-xl px-2.5 py-1.5">
                    <span className="text-slate-500">G</span>
                    <span>{activePlanet.coords.galaxy}</span>
                  </div>
                  <div className="flex items-center gap-1 flex-1">
                    <span className="text-[11px] text-slate-400">Hệ:</span>
                    <input
                      type="number"
                      min={1}
                      max={state.settings.systemsPerGalaxy}
                      value={phalanxSystem}
                      onChange={(e) => setPhalanxSystem(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-space-900 border border-space-700 rounded-xl px-2 py-1.5 text-xs font-mono text-white text-center"
                    />
                  </div>
                  <div className="flex items-center gap-1 flex-1">
                    <span className="text-[11px] text-slate-400">Vị trí:</span>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={phalanxPosition}
                      onChange={(e) =>
                        setPhalanxPosition(Math.max(1, Math.min(15, Number(e.target.value) || 1)))
                      }
                      className="w-full bg-space-900 border border-space-700 rounded-xl px-2 py-1.5 text-xs font-mono text-white text-center"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const targetCoords = {
                        galaxy: activePlanet.coords.galaxy,
                        system: phalanxSystem,
                        position: phalanxPosition,
                        isMoon: false,
                      };
                      const res = store.scanPhalanx(targetCoords);
                      if (res.ok) {
                        setPhalanxResults({
                          coordsLabel: formatCoords(targetCoords),
                          fleets: res.fleets ?? [],
                          scannedAt: now,
                        });
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-space-950 text-xs font-bold shrink-0 active:scale-95 transition"
                  >
                    Quét
                  </button>
                </div>

                {phalanxResults && (
                  <div className="pt-2 border-t border-space-800 space-y-1.5">
                    <div className="text-[11px] text-cyan-300 font-semibold">
                      Kết quả quét {phalanxResults.coordsLabel} ({phalanxResults.fleets.length} hạm đội):
                    </div>
                    {phalanxResults.fleets.length === 0 ? (
                      <div className="text-[11px] text-slate-400">
                        Không phát hiện hạm đội nào đang bay đến/đi từ tọa độ này.
                      </div>
                    ) : (
                      phalanxResults.fleets.map((f) => {
                        const ownerName = state.players[f.ownerId]?.name ?? f.ownerId;
                        const eta = Math.max(
                          0,
                          (f.returning && f.returnsAt ? f.returnsAt : f.arrivesAt) - now
                        );
                        const shipCount = Object.values(f.ships).reduce((a, b) => a + (b ?? 0), 0);
                        return (
                          <div
                            key={f.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-space-900 border border-cyan-500/30 text-[11px]"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-white">
                                {MISSION_LABELS_VI[f.mission]} {f.returning ? '(Quay về)' : ''}
                              </span>
                              <div className="text-[10px] text-slate-400 truncate">
                                {ownerName} • {formatCoords(f.originCoords)} → {formatCoords(f.targetCoords)} • {shipCount} tàu
                              </div>
                            </div>
                            <span className="font-mono font-bold text-cyan-300 shrink-0">
                              {formatDurationMs(eta)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 2. Jump Gate Teleport */}
          <div className="rounded-xl p-3 bg-space-950/75 border border-space-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-fuchsia-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                Cổng Nhảy Không Gian (Jump Gate)
              </div>
              {jumpGateLevel > 0 && (
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                    jumpCooldownMs > 0
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {jumpCooldownMs > 0 ? `Hồi: ${formatDurationMs(jumpCooldownMs)}` : 'Sẵn sàng'}
                </span>
              )}
            </div>

            {jumpGateLevel < 1 ? (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>Xây Cổng Nhảy Không Gian Lv.1 để dịch chuyển tàu tức thời miễn phí nhiên liệu.</span>
                <button
                  type="button"
                  onClick={() => onJumpToTab('economy')}
                  className="px-2.5 py-1 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 font-semibold shrink-0"
                >
                  Xây ngay
                </button>
              </div>
            ) : otherJumpGateMoons.length === 0 ? (
              <p className="text-xs text-slate-400">
                Cần thêm ít nhất 1 Mặt Trăng khác thuộc sở hữu của bạn cũng đã xây Cổng Nhảy Không Gian Lv.1 để liên kết dịch chuyển.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-slate-400 shrink-0">Mặt Trăng đích:</label>
                  <select
                    value={effectiveJumpTargetId}
                    onChange={(e) => setJumpTargetMoonId(e.target.value)}
                    className="flex-1 bg-space-900 border border-space-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                  >
                    {otherJumpGateMoons.map((m) => (
                      <option key={m.id} value={m.id}>
                        ☾ {m.name} {formatCoords(m.coords)}
                      </option>
                    ))}
                  </select>
                </div>

                {stationedMovableShips.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có tàu chiến nào đóng quân trên Mặt Trăng này để dịch chuyển.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">
                      {stationedMovableShips.map(([sId, avail]) => (
                        <div
                          key={sId}
                          className="flex items-center justify-between gap-1.5 bg-space-900 border border-space-800 rounded-xl px-2 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-white truncate">
                              {SHIPS[sId].nameVi}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">Có: {avail}</div>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={avail ?? 0}
                            value={jumpShips[sId] ?? 0}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(avail ?? 0, Number(e.target.value) || 0));
                              setJumpShips((prev) => ({ ...prev, [sId]: val }));
                            }}
                            className="w-14 bg-space-950 border border-space-700 rounded-lg px-1.5 py-1 text-xs font-mono text-white text-center"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const all: ShipMap = {};
                          for (const [sId, avail] of stationedMovableShips) {
                            all[sId] = avail ?? 0;
                          }
                          setJumpShips(all);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-space-800 text-[11px] text-cyan-300 font-semibold"
                      >
                        Chọn tất cả
                      </button>
                      <button
                        type="button"
                        disabled={jumpCooldownMs > 0 || !effectiveJumpTargetId}
                        onClick={() => {
                          if (store.useJumpGate(effectiveJumpTargetId, jumpShips)) {
                            setJumpShips({});
                          }
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                          jumpCooldownMs === 0 && effectiveJumpTargetId
                            ? 'bg-fuchsia-500 hover:bg-fuchsia-400 text-space-950 active:scale-95'
                            : 'bg-space-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        Dịch Chuyển Tức Thời
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Active Construction / Research / Shipyard Queues */}
      <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            Tiến Độ Đang Hoạt Động
          </h3>
          <span className="text-[11px] text-slate-400">
            Hành tinh: {store.myPlanets.length}
          </span>
        </div>

        {activePlanet.buildingQueue.length === 0 &&
        activePlanet.shipyardQueue.length === 0 &&
        !humanPlayer.researchQueue ? (
          <div className="text-xs text-slate-400 py-2 text-center bg-space-950/50 rounded-xl border border-dashed border-space-700">
            Không có công trình hay nghiên cứu nào đang chạy.
            <div className="flex justify-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => onJumpToTab('economy')}
                className="px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 font-semibold"
              >
                + Xây dựng
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab('science')}
                className="px-3 py-1 rounded-lg bg-purple-500/20 text-purple-300 font-semibold"
              >
                + Nghiên cứu
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {activePlanet.buildingQueue.map((item, idx) => (
              <QueueRow
                key={item.id}
                badge={item.itemType === 'lifeformBuilding' ? 'Chủng tộc' : 'Xây dựng'}
                label={`${resolveQueueLabel(item.itemType, item.targetId)} Lv.${item.targetLevel}`}
                startedAt={item.startedAt}
                endsAt={item.endsAt}
                now={now}
                queued={idx > 0}
                onCancel={() => store.cancelQueue('building', item.id)}
              />
            ))}

            {humanPlayer.researchQueue && (
              <QueueRow
                badge="Nghiên cứu"
                label={`${resolveQueueLabel('research', humanPlayer.researchQueue.targetId)} Lv.${humanPlayer.researchQueue.targetLevel}`}
                startedAt={humanPlayer.researchQueue.startedAt}
                endsAt={humanPlayer.researchQueue.endsAt}
                now={now}
                onCancel={() => store.cancelResearchAction()}
              />
            )}

            {activePlanet.shipyardQueue.map((item, idx) => (
              <QueueRow
                key={item.id}
                badge={item.itemType === 'ship' ? 'Xưởng tàu' : 'Phòng thủ'}
                label={`${resolveQueueLabel(item.itemType, item.targetId)} ×${item.count ?? 1}`}
                startedAt={item.startedAt}
                endsAt={item.endsAt}
                now={now}
                queued={idx > 0}
                onCancel={() => store.cancelQueue('shipyard', item.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Active Fleet Movements */}
      <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Rocket className="w-3.5 h-3.5 text-sky-400" />
            Chuyển Động Hạm Đội ({relevantFleets.length})
          </h3>
          <button
            type="button"
            onClick={() => onJumpToTab('fleet')}
            className="text-[11px] text-cyan-400 hover:text-cyan-300 font-medium"
          >
            Điều quân →
          </button>
        </div>
        {relevantFleets.length === 0 ? (
          <p className="text-xs text-slate-500 py-2 text-center">
            Quỹ đạo đang yên tĩnh. Chưa có hạm đội nào đang di chuyển.
          </p>
        ) : (
          <div className="space-y-2">
            {relevantFleets.map((f) => {
              const isIncomingHostile =
                f.ownerId !== humanPlayer.id &&
                !f.returning &&
                (f.mission === 'attack' || f.mission === 'acs_attack');
              const isIncomingAlly = f.ownerId !== humanPlayer.id && f.mission === 'acs_defend';
              const sender = state.players[f.ownerId]?.name ?? 'Không rõ';
              const targetTime = f.returning && f.returnsAt ? f.returnsAt : f.arrivesAt;
              const remaining = Math.max(0, targetTime - now);
              const totalShips = Object.values(f.ships).reduce((a, b) => a + (b ?? 0), 0);

              return (
                <div
                  key={f.id}
                  className={`rounded-xl p-2.5 border text-xs flex items-center justify-between gap-2 ${
                    isIncomingHostile
                      ? 'bg-rose-500/15 border-rose-500/50 text-rose-100'
                      : isIncomingAlly
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-100'
                        : 'bg-space-950/70 border-space-800 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold flex items-center gap-1.5">
                      {isIncomingHostile && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                      {isIncomingAlly && <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      <span className="truncate">
                        {MISSION_LABELS_VI[f.mission]} {f.returning ? '(Đang về)' : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {sender} • {formatCoords(f.originCoords)} → {formatCoords(f.targetCoords)} • {totalShips} tàu
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono text-xs font-bold text-cyan-300">
                    {formatDurationMs(remaining)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Score Breakdown + Collapsible Leaderboard */}
      <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            Bảng Xếp Hạng Thiên Hà ({rankedPlayers.length} Đế Chế)
          </h3>
          <button
            type="button"
            onClick={() => setShowLeaderboard((v) => !v)}
            className="text-[11px] text-cyan-400 font-semibold"
          >
            {showLeaderboard ? 'Thu gọn' : 'Xem Top 25'}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="bg-space-950/70 rounded-xl p-2 text-center border border-space-800">
            <div className="text-[10px] text-slate-400">Kinh tế</div>
            <div className="text-xs font-bold text-emerald-400 tabular-nums">
              {formatCompact(humanPlayer.points.economy)}
            </div>
          </div>
          <div className="bg-space-950/70 rounded-xl p-2 text-center border border-space-800">
            <div className="text-[10px] text-slate-400">Nghiên cứu</div>
            <div className="text-xs font-bold text-purple-400 tabular-nums">
              {formatCompact(humanPlayer.points.research)}
            </div>
          </div>
          <div className="bg-space-950/70 rounded-xl p-2 text-center border border-space-800">
            <div className="text-[10px] text-slate-400">Quân sự</div>
            <div className="text-xs font-bold text-rose-400 tabular-nums">
              {formatCompact(humanPlayer.points.military)}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          {(showLeaderboard ? rankedPlayers : rankedPlayers.slice(0, 6)).map((p, idx) => {
            const isMe = p.id === humanPlayer.id;
            const allyTag = p.allianceId ? state.alliances[p.allianceId]?.tag : null;
            const arch = p.botArchetype ? ARCHETYPE_LABELS_VI[p.botArchetype] : null;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs border ${
                  isMe
                    ? 'bg-cyan-500/15 border-cyan-400/50 text-white font-semibold'
                    : 'bg-space-950/50 border-space-800/80 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-mono text-[11px] text-slate-400">
                    #{idx + 1}
                  </span>
                  <span className="truncate">
                    {p.name}
                    {allyTag ? ` [${allyTag}]` : ''}
                  </span>
                  {arch && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded border shrink-0 ${arch.badge}`}>
                      {arch.name}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-amber-300 shrink-0">
                  {formatCompact(p.points.total)}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface QueueRowProps {
  badge: string;
  label: string;
  startedAt: number;
  endsAt: number;
  now: number;
  queued?: boolean;
  onCancel: () => void;
}

const QueueRow: React.FC<QueueRowProps> = ({
  badge,
  label,
  startedAt,
  endsAt,
  now,
  queued,
  onCancel,
}) => {
  const total = Math.max(1, endsAt - startedAt);
  const elapsed = Math.max(0, Math.min(total, now - startedAt));
  const pct = queued ? 0 : Math.round((elapsed / total) * 100);
  const remaining = Math.max(0, endsAt - now);

  return (
    <div className="bg-space-950/75 border border-space-800 rounded-xl p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-space-800 text-cyan-300 mr-1.5">
            {badge}
          </span>
          <span className="text-xs font-semibold text-white">{label}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono text-cyan-300">
            {queued ? 'Chờ' : formatDurationMs(remaining)}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
            title="Hủy"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>      </div>
      <div className="w-full h-1.5 bg-space-800 rounded-full overflow-hidden mt-2">
        <div
          className="h-full bg-gradient-to-r from-cyan-500 to-blue-400 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
