import React, { useEffect, useState } from 'react';
import {
  Factory,
  Pickaxe,
  Rocket,
  Shield,
  X,
  Moon,
  Crown,
  Sparkles,
  Clock,
} from 'lucide-react';
import {
  BUILDINGS,
  CHARACTER_CLASSES,
  DEFENSES,
  RACE_DEFENSE_DOCTRINES,
  RESEARCHES,
  SHIPS,
  getRaceDefenseStats,
} from '../data/coreCatalog';
import { LIFEFORMS_CATALOG } from '../data/lifeformsCatalog';
import {
  BuildingId,
  CharacterClass,
  CombatUnitId,
  DefenseId,
  LifeformRace,
  ResearchId,
  Resources,
  ShipId,
} from '../types/game';
import {
  canBuildDefenseOnPlanet,
  canBuildShipOnPlanet,
  getMaxBuildingQueue,
  isBuildingAllowedOnPlanet,
} from '../engine/economy';
import {
  canAfford,
  getBuildTimeMs,
  getBuildingCost,
  getShipyardUnitTimeMs,
  meetsRequirements,
} from '../engine/formulas';
import { getLifeformBonuses } from '../engine/lifeforms';
import { GameStore } from '../store/useGameStore';
import {
  getBuildingAsset,
  getDefenseAsset,
  getRaceDefenseAsset,
  getRaceDefenseBannerAsset,
  getRaceDefenseFallbackBannerAsset,
  getRaceShipAsset,
  getRaceShipBorderClass,
  getShipAsset,
  isRaceStyledShip,
} from './assets';
import {
  CompactTile,
  CompactTileBadge,
  DetailBottomSheet,
  DetailStatItem,
  DetailTagItem,
} from './CompactGridUI';
import { formatCompact, formatDurationMs } from './format';

type EcoSubTab = 'resources' | 'facilities' | 'shipyard' | 'defense';

type SelectedEcoItem =
  | { kind: 'building'; id: BuildingId }
  | { kind: 'ship'; id: ShipId }
  | { kind: 'defense'; id: DefenseId };

const RACE_SHORT_LABEL: Record<LifeformRace, string> = {
  humans: 'Humans',
  rocktal: "Rock'tal",
  mechas: 'Mechas',
  kaelesh: 'Kaelesh',
};

const CLASS_SHORT_LABEL: Record<CharacterClass, string> = {
  collector: 'Collector',
  general: 'General',
  discoverer: 'Discoverer',
};

interface EconomyBuildViewProps {
  store: GameStore;
}

export const EconomyBuildView: React.FC<EconomyBuildViewProps> = ({ store }) => {
  const [subTab, setSubTab] = useState<EcoSubTab>('resources');
  const [unitCounts, setUnitCounts] = useState<Record<string, number>>({});
  const [selectedItem, setSelectedItem] = useState<SelectedEcoItem | null>(null);

  const { state, humanPlayer, activePlanet, now } = store;

  // Auto-switch from Resources to Facilities when switching onto a Moon
  useEffect(() => {
    if (activePlanet?.coords.isMoon && subTab === 'resources') {
      setSubTab('facilities');
    }
  }, [activePlanet?.id, activePlanet?.coords.isMoon, subTab]);

  // Close detail sheet when changing planet or sub-tab
  useEffect(() => {
    setSelectedItem(null);
  }, [activePlanet?.id, subTab]);

  if (!state || !humanPlayer || !activePlanet) return null;

  const isMoon = Boolean(activePlanet.coords.isMoon);
  const maxBuildQueue = getMaxBuildingQueue(humanPlayer, now);
  const activeRace = activePlanet.lifeform?.race ?? humanPlayer.primaryRace;
  const planetDefenseRace = activePlanet.lifeform?.race;
  const lfBonuses = getLifeformBonuses(activePlanet);
  const allBuildings = Object.values(BUILDINGS).filter((b) =>
    isBuildingAllowedOnPlanet(b.id, activePlanet)
  );
  const resourceBuildings = allBuildings.filter((b) => b.category === 'resource');
  const facilityBuildings = allBuildings.filter((b) => b.category === 'facility');

  const formatReqList = (reqs?: Partial<Record<BuildingId | ResearchId, number>>): string => {
    if (!reqs) return '';
    return Object.entries(reqs)
      .map(([id, lvl]) => {
        const bName = BUILDINGS[id as BuildingId]?.nameVi;
        const rName = RESEARCHES[id as ResearchId]?.nameVi;
        return `${bName ?? rName ?? id} Lv.${lvl}`;
      })
      .join(', ');
  };

  const getMaxAffordable = (unitCost: Resources): number => {
    const limits: number[] = [];
    if (unitCost.metal > 0) limits.push(Math.floor(activePlanet.resources.metal / unitCost.metal));
    if (unitCost.crystal > 0) limits.push(Math.floor(activePlanet.resources.crystal / unitCost.crystal));
    if (unitCost.deuterium > 0) limits.push(Math.floor(activePlanet.resources.deuterium / unitCost.deuterium));
    return limits.length > 0 ? Math.max(0, Math.min(...limits)) : 0;
  };

  const renderBuildingGrid = (list: typeof allBuildings) => (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
      {list.map((b) => {
        const curLvl = activePlanet.buildings[b.id] ?? 0;
        const queuedCount = activePlanet.buildingQueue.filter(
          (q) => q.itemType === 'building' && q.targetId === b.id
        ).length;
        const isActiveNow =
          activePlanet.buildingQueue[0]?.itemType === 'building' &&
          activePlanet.buildingQueue[0]?.targetId === b.id;
        const nextLvl = curLvl + queuedCount + 1;
        const cost = getBuildingCost(b.id, nextLvl);
        const unlocked = meetsRequirements(b.requires, activePlanet, humanPlayer);
        const affordable =
          unlocked &&
          canAfford(activePlanet.resources, cost) &&
          activePlanet.buildingQueue.length < maxBuildQueue;

        const topLeftBadge: CompactTileBadge | undefined = b.moonOnly
          ? {
              label: '☾ Trăng',
              className: 'bg-indigo-500/35 border-indigo-400/55 text-indigo-100',
            }
          : undefined;

        return (
          <CompactTile
            key={b.id}
            title={b.nameVi}
            imageSrc={getBuildingAsset(b.id)}
            badgeText={queuedCount > 0 ? `Lv.${curLvl} +${queuedCount}` : `Lv.${curLvl}`}
            inQueue={queuedCount > 0}
            isActiveNow={isActiveNow}
            locked={!unlocked}
            affordable={affordable}
            accent="cyan"
            topLeftBadge={topLeftBadge}
            onClick={() => setSelectedItem({ kind: 'building', id: b.id })}
          />
        );
      })}
    </div>
  );

  const renderUnitsGrid = (kind: 'ship' | 'defense') => {
    const rawItems = kind === 'ship' ? Object.values(SHIPS) : Object.values(DEFENSES);
    const items =
      kind === 'defense'
        ? [...rawItems].sort((a, b) => {
            const aDef = a as (typeof DEFENSES)[DefenseId];
            const bDef = b as (typeof DEFENSES)[DefenseId];
            const rank = (def: (typeof DEFENSES)[DefenseId]) => {
              if (def.raceOnly && def.raceOnly === planetDefenseRace) return 0;
              if (!def.raceOnly) return 1;
              return 2;
            };
            return rank(aDef) - rank(bDef);
          })
        : rawItems;
    const shipyardLvl = activePlanet.buildings.shipyard ?? 0;

    const formatDoctrineBadge = (label: string, mult: number) => {
      const pct = Math.round((mult - 1) * 100);
      if (pct === 0) return null;
      return (
        <span
          key={label}
          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
            pct > 0
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
          }`}
        >
          {label} {pct > 0 ? `+${pct}%` : `${pct}%`}
        </span>
      );
    };

    const activeDoctrine = planetDefenseRace ? RACE_DEFENSE_DOCTRINES[planetDefenseRace] : null;
    const activeDoctrineRaceInfo = planetDefenseRace ? LIFEFORMS_CATALOG[planetDefenseRace] : null;

    return (
      <div className="space-y-2.5">
        {kind === 'defense' && activeDoctrine && activeDoctrineRaceInfo && planetDefenseRace && (
          <div
            className={`rounded-2xl p-3.5 border ${activeDoctrineRaceInfo.accentBg} ${activeDoctrineRaceInfo.accentBorder}`}
          >
            <div className="flex items-start gap-3">
              <img
                src={getRaceDefenseBannerAsset(planetDefenseRace)}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = getRaceDefenseFallbackBannerAsset(planetDefenseRace);
                }}
                alt={activeDoctrine.titleVi}
                className={`w-14 h-14 rounded-xl object-cover shrink-0 border bg-space-950 ${getRaceShipBorderClass(planetDefenseRace)}`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] uppercase tracking-wider font-bold text-slate-300">
                  Học Thuyết Phòng Thủ Chủng Tộc • {activeDoctrineRaceInfo.nameVi}
                </div>
                <h3 className={`text-sm font-extrabold mt-0.5 ${activeDoctrineRaceInfo.accentText}`}>
                  {activeDoctrine.titleVi}
                </h3>
                <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
                  {activeDoctrine.summaryVi}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {formatDoctrineBadge('Giáp', activeDoctrine.hullMult)}
                  {formatDoctrineBadge('Khiên', activeDoctrine.shieldMult)}
                  {formatDoctrineBadge('Công', activeDoctrine.attackMult)}
                </div>
              </div>
            </div>
          </div>
        )}

        {shipyardLvl === 0 && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200">
            Bạn cần xây <strong>Xưởng Đóng Tàu Lv.1</strong> ở mục Cơ sở trước khi đóng tàu hoặc công trình phòng thủ.
          </div>
        )}

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {items.map((u) => {
            const owned =
              kind === 'ship'
                ? activePlanet.ships[u.id as ShipId] ?? 0
                : activePlanet.defenses[u.id as DefenseId] ?? 0;
            const queuedUnits = activePlanet.shipyardQueue
              .filter((q) => q.itemType === kind && q.targetId === u.id)
              .reduce((sum, q) => sum + (q.count ?? 1), 0);
            const isActiveNow =
              activePlanet.shipyardQueue[0]?.itemType === kind &&
              activePlanet.shipyardQueue[0]?.targetId === u.id;

            const shipExtra = kind === 'ship' ? (u as (typeof SHIPS)[ShipId]) : null;
            const defExtra = kind === 'defense' ? (u as (typeof DEFENSES)[DefenseId]) : null;

            const shipAccess =
              kind === 'ship'
                ? canBuildShipOnPlanet(u.id as ShipId, activePlanet, humanPlayer)
                : null;
            const defAccess =
              kind === 'defense'
                ? canBuildDefenseOnPlanet(u.id as DefenseId, activePlanet, humanPlayer)
                : null;

            const unlocked =
              kind === 'ship'
                ? shipyardLvl > 0 && Boolean(shipAccess?.ok)
                : shipyardLvl > 0 && Boolean(defAccess?.ok);

            const defStatsRace = defExtra ? (defExtra.raceOnly ?? planetDefenseRace) : undefined;
            const tunedDef = defExtra ? getRaceDefenseStats(defExtra.id, defStatsRace) : null;
            const displayName = tunedDef ? tunedDef.nameVi : u.nameVi;
            const isActiveRaceSpecialDef = Boolean(
              defExtra?.raceOnly && defExtra.raceOnly === planetDefenseRace
            );

            const cappedOut = Boolean(
              defExtra?.maxPerPlanet && owned + queuedUnits >= defExtra.maxPerPlanet
            );
            const affordable =
              unlocked && !cappedOut && canAfford(activePlanet.resources, u.cost);

            const raceOnlyId = shipExtra?.raceOnly ?? defExtra?.raceOnly;
            const raceBadgeInfo = raceOnlyId ? LIFEFORMS_CATALOG[raceOnlyId] : null;
            const classBadgeInfo = shipExtra?.classOnly
              ? CHARACTER_CLASSES[shipExtra.classOnly]
              : null;

            let topLeftBadge: CompactTileBadge | undefined;
            if (isActiveRaceSpecialDef) {
              topLeftBadge = {
                label: '★ Chủ Lực',
                className: 'bg-amber-500/35 border-amber-300/60 text-amber-100',
              };
            } else if (raceOnlyId && raceBadgeInfo) {
              topLeftBadge = {
                label: RACE_SHORT_LABEL[raceOnlyId],
                icon: <Sparkles className="w-2.5 h-2.5 shrink-0" />,
                className: `${raceBadgeInfo.accentBg} ${raceBadgeInfo.accentBorder} ${raceBadgeInfo.accentText} bg-space-950/75`,
              };
            } else if (shipExtra?.classOnly && classBadgeInfo) {
              topLeftBadge = {
                label: CLASS_SHORT_LABEL[shipExtra.classOnly],
                icon: <Crown className="w-2.5 h-2.5 shrink-0" />,
                className: 'bg-amber-500/30 border-amber-400/55 text-amber-200',
              };
            }

            const customBorderClass = raceOnlyId
              ? getRaceShipBorderClass(raceOnlyId)
              : kind === 'ship' && isRaceStyledShip(u.id as ShipId)
                ? getRaceShipBorderClass(activeRace)
                : classBadgeInfo
                  ? 'border-amber-500/45'
                  : undefined;

            const badgeText =
              queuedUnits > 0
                ? `x${formatCompact(owned)} +${formatCompact(queuedUnits)}`
                : `x${formatCompact(owned)}`;

            return (
              <CompactTile
                key={u.id}
                title={displayName}
                imageSrc={
                  kind === 'ship'
                    ? getRaceShipAsset(u.id as ShipId, activeRace)
                    : getRaceDefenseAsset(u.id as DefenseId, planetDefenseRace)
                }
                fallbackImageSrc={
                  kind === 'ship'
                    ? getShipAsset(u.id as ShipId)
                    : getDefenseAsset(u.id as DefenseId)
                }
                badgeText={badgeText}
                inQueue={queuedUnits > 0}
                isActiveNow={isActiveNow}
                locked={!unlocked}
                affordable={affordable}
                accent="cyan"
                topLeftBadge={topLeftBadge}
                customBorderClass={customBorderClass}
                onClick={() =>
                  setSelectedItem(
                    kind === 'ship'
                      ? { kind: 'ship', id: u.id as ShipId }
                      : { kind: 'defense', id: u.id as DefenseId }
                  )
                }
              />
            );
          })}
        </div>
      </div>
    );
  };

  const renderDetailSheet = () => {
    if (!selectedItem) return null;

    if (selectedItem.kind === 'building') {
      const b = BUILDINGS[selectedItem.id];
      if (!b) return null;

      const curLvl = activePlanet.buildings[b.id] ?? 0;
      const queuedCount = activePlanet.buildingQueue.filter(
        (q) => q.itemType === 'building' && q.targetId === b.id
      ).length;
      const activeQueueEntry =
        activePlanet.buildingQueue[0]?.itemType === 'building' &&
        activePlanet.buildingQueue[0]?.targetId === b.id
          ? activePlanet.buildingQueue[0]
          : null;
      const nextLvl = curLvl + queuedCount + 1;
      const cost = getBuildingCost(b.id, nextLvl);
      const unlocked = meetsRequirements(b.requires, activePlanet, humanPlayer);
      const affordable = canAfford(activePlanet.resources, cost);
      const queueFull = activePlanet.buildingQueue.length >= maxBuildQueue;
      const buildMs = getBuildTimeMs(
        cost,
        activePlanet.buildings.roboticsFactory ?? 0,
        activePlanet.buildings.naniteFactory ?? 0,
        state.settings.ecoSpeed,
        activePlanet,
        now
      );

      const tags: DetailTagItem[] = [];
      if (b.moonOnly) {
        tags.push({
          label: '☾ Mặt Trăng',
          className: 'bg-indigo-500/20 border-indigo-400/40 text-indigo-300',
        });
      }
      if (queuedCount > 0) {
        tags.push({
          label: `Đang chờ +${queuedCount}`,
          className: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
        });
      }

      const canUpgrade = unlocked && affordable && !queueFull;

      return (
        <DetailBottomSheet
          open
          onClose={() => setSelectedItem(null)}
          title={b.nameVi}
          subtitle={b.category === 'resource' ? 'Công trình Tài nguyên & Kho' : 'Công trình Cơ sở hạ tầng'}
          imageSrc={getBuildingAsset(b.id)}
          imageBorderClass={b.moonOnly ? 'border-indigo-400/60' : 'border-cyan-500/40'}
          primaryBadge={{
            text: `Lv.${curLvl}${queuedCount > 0 ? ` (+${queuedCount})` : ''}`,
            className: 'bg-space-800 border-cyan-500/35 text-cyan-300',
          }}
          tags={tags}
          description={b.descriptionVi}
          extraContent={
            activeQueueEntry ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 px-3 py-2 text-xs text-cyan-200">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
                  Đang nâng Lv.{activeQueueEntry.targetLevel ?? curLvl + 1}
                </span>
                <span className="font-mono font-bold text-cyan-100">
                  {formatDurationMs(Math.max(0, activeQueueEntry.endsAt - now))}
                </span>
              </div>
            ) : undefined
          }
          cost={cost}
          availableResources={activePlanet.resources}
          costLabel={`Chi phí nâng Lv.${nextLvl}`}
          durationMs={buildMs}
          renderCost={(c, avail) => <CostBadges cost={c} available={avail} />}
          lockedMessage={!unlocked ? `Cần: ${formatReqList(b.requires)}` : undefined}
          actions={
            unlocked ? (
              <button
                type="button"
                disabled={!canUpgrade}
                onClick={() => store.upgradeBuilding(b.id)}
                className={`w-full py-3 rounded-2xl text-sm font-extrabold transition ${
                  canUpgrade
                    ? 'bg-cyan-500 hover:bg-cyan-400 text-space-950 shadow-lg shadow-cyan-500/25 active:scale-[0.98]'
                    : 'bg-space-800 text-slate-500 border border-space-700 cursor-not-allowed'
                }`}
              >
                {queueFull
                  ? `Hàng chờ đầy (${activePlanet.buildingQueue.length}/${maxBuildQueue})`
                  : !affordable
                    ? `Chưa đủ tài nguyên • Nâng Lv.${nextLvl}`
                    : `Nâng cấp Lv.${nextLvl}`}
              </button>
            ) : undefined
          }
        />
      );
    }

    // Ship or Defense Detail Sheet
    const kind = selectedItem.kind;
    const shipExtra = kind === 'ship' ? SHIPS[selectedItem.id] : null;
    const defExtra = kind === 'defense' ? DEFENSES[selectedItem.id] : null;
    const u = shipExtra ?? defExtra;
    if (!u) return null;

    const shipyardLvl = activePlanet.buildings.shipyard ?? 0;
    const owned =
      kind === 'ship'
        ? activePlanet.ships[u.id as ShipId] ?? 0
        : activePlanet.defenses[u.id as DefenseId] ?? 0;
    const queuedUnits = activePlanet.shipyardQueue
      .filter((q) => q.itemType === kind && q.targetId === u.id)
      .reduce((sum, q) => sum + (q.count ?? 1), 0);
    const activeQueueEntry =
      activePlanet.shipyardQueue[0]?.itemType === kind &&
      activePlanet.shipyardQueue[0]?.targetId === u.id
        ? activePlanet.shipyardQueue[0]
        : null;

    const shipAccess =
      kind === 'ship'
        ? canBuildShipOnPlanet(u.id as ShipId, activePlanet, humanPlayer)
        : null;
    const defAccess =
      kind === 'defense'
        ? canBuildDefenseOnPlanet(u.id as DefenseId, activePlanet, humanPlayer)
        : null;
    const classLocked = shipAccess?.lockType === 'class';
    const raceLocked =
      kind === 'ship'
        ? shipAccess?.lockType === 'race'
        : defAccess?.lockType === 'race';
    const unlocked =
      kind === 'ship'
        ? shipyardLvl > 0 && Boolean(shipAccess?.ok)
        : shipyardLvl > 0 && Boolean(defAccess?.ok);

    const defStatsRace = defExtra ? (defExtra.raceOnly ?? planetDefenseRace) : undefined;
    const tunedDef = defExtra ? getRaceDefenseStats(defExtra.id, defStatsRace) : null;
    const displayName = tunedDef ? tunedDef.nameVi : u.nameVi;
    const displayAttack = tunedDef ? tunedDef.attack : u.attack;
    const displayShield = tunedDef ? tunedDef.shield : u.shield;
    const displayHull = tunedDef ? tunedDef.hull : u.hull;
    const isActiveRaceSpecialDef = Boolean(
      defExtra?.raceOnly && defExtra.raceOnly === planetDefenseRace
    );

    const maxAllowedCap = defExtra?.maxPerPlanet
      ? Math.max(0, defExtra.maxPerPlanet - owned - queuedUnits)
      : 9999;
    const maxQty = Math.min(maxAllowedCap, getMaxAffordable(u.cost));
    const selectedQty = Math.max(
      1,
      Math.min(defExtra?.maxPerPlanet ?? 9999, unitCounts[u.id] ?? 1)
    );
    const totalCost: Resources = {
      metal: u.cost.metal * selectedQty,
      crystal: u.cost.crystal * selectedQty,
      deuterium: u.cost.deuterium * selectedQty,
    };
    const cappedOut = Boolean(defExtra?.maxPerPlanet && maxAllowedCap <= 0);
    const affordable =
      !cappedOut &&
      selectedQty <= maxAllowedCap &&
      canAfford(activePlanet.resources, totalCost) &&
      selectedQty > 0;

    const unitMs = Math.max(
      1000,
      Math.floor(
        getShipyardUnitTimeMs(
          u.cost,
          Math.max(1, shipyardLvl),
          activePlanet.buildings.naniteFactory ?? 0,
          state.settings.ecoSpeed,
          humanPlayer,
          activePlanet,
          now
        ) /
          (1 + lfBonuses.shipyardSpeed)
      )
    );

    const raceOnlyId = shipExtra?.raceOnly ?? defExtra?.raceOnly;
    const raceBadgeInfo = raceOnlyId ? LIFEFORMS_CATALOG[raceOnlyId] : null;
    const classBadgeInfo = shipExtra?.classOnly
      ? CHARACTER_CLASSES[shipExtra.classOnly]
      : null;

    const rapidFireEntries = u.rapidFire
      ? (Object.entries(u.rapidFire) as [CombatUnitId, number][])
      : [];

    const tags: DetailTagItem[] = [];
    if (classBadgeInfo) {
      tags.push({
        label: `Hệ phái: ${classBadgeInfo.nameVi}`,
        icon: <Crown className="w-3 h-3" />,
        className: classLocked
          ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          : 'bg-amber-500/15 border-amber-400/45 text-amber-300',
      });
    }
    if (raceBadgeInfo) {
      tags.push({
        label: `Độc quyền: ${raceBadgeInfo.nameVi}`,
        icon: <Sparkles className="w-3 h-3" />,
        className: raceLocked
          ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          : `${raceBadgeInfo.accentBg} ${raceBadgeInfo.accentBorder} ${raceBadgeInfo.accentText}`,
      });
    }
    if (isActiveRaceSpecialDef) {
      tags.push({
        label: '★ Tháp Chủ Lực',
        className: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
      });
    }
    if (defExtra?.maxPerPlanet) {
      tags.push({
        label: `Tối đa ${defExtra.maxPerPlanet}/hành tinh`,
        className: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
      });
    }

    const stats: DetailStatItem[] = [
      {
        label: 'Công',
        value: formatCompact(displayAttack),
        valueClassName:
          displayAttack > u.attack
            ? 'text-emerald-300 font-mono'
            : displayAttack < u.attack
              ? 'text-amber-300 font-mono'
              : 'text-rose-300 font-mono',
      },
      {
        label: 'Khiên',
        value: formatCompact(displayShield),
        valueClassName:
          displayShield > u.shield
            ? 'text-emerald-300 font-mono'
            : displayShield < u.shield
              ? 'text-amber-300 font-mono'
              : 'text-sky-300 font-mono',
      },
      {
        label: 'Giáp',
        value: formatCompact(displayHull),
        valueClassName:
          displayHull > u.hull
            ? 'text-emerald-300 font-mono'
            : displayHull < u.hull
              ? 'text-amber-300 font-mono'
              : 'text-slate-200 font-mono',
      },
    ];

    if (shipExtra && shipExtra.cargo > 0) {
      stats.push({
        label: 'Khoang',
        value: formatCompact(shipExtra.cargo),
        valueClassName: 'text-emerald-300 font-mono',
      });
    }
    if (shipExtra && shipExtra.speed > 0) {
      stats.push({
        label: 'Tốc độ',
        value: formatCompact(shipExtra.speed),
        valueClassName: 'text-amber-300 font-mono',
      });
    }

    const lockedMessage = !unlocked
      ? classLocked && classBadgeInfo
        ? `Khóa Hệ phái: Chỉ dành cho ${classBadgeInfo.nameVi}`
        : raceLocked && raceBadgeInfo
          ? `Khóa Chủng tộc: Cần hành tinh thuộc tộc ${raceBadgeInfo.nameVi}`
          : `Cần: ${shipyardLvl === 0 ? 'Xưởng Đóng Tàu Lv.1' : formatReqList(u.requires)}`
      : undefined;

    const imageBorderClass = raceOnlyId
      ? getRaceShipBorderClass(raceOnlyId)
      : kind === 'ship' && isRaceStyledShip(u.id as ShipId)
        ? getRaceShipBorderClass(activeRace)
        : kind === 'defense' && planetDefenseRace
          ? getRaceShipBorderClass(planetDefenseRace)
          : 'border-space-700';

    const setQty = (next: number) => {
      const clamped = Math.max(1, Math.min(defExtra?.maxPerPlanet ?? 9999, next));
      setUnitCounts((prev) => ({ ...prev, [u.id]: clamped }));
    };

    return (
      <DetailBottomSheet
        open
        onClose={() => setSelectedItem(null)}
        title={displayName}
        subtitle={
          tunedDef && tunedDef.nameVi !== u.nameVi
            ? `Phân lớp tiêu chuẩn: ${u.nameVi}`
            : undefined
        }
        imageSrc={
          kind === 'ship'
            ? getRaceShipAsset(u.id as ShipId, activeRace)
            : getRaceDefenseAsset(u.id as DefenseId, planetDefenseRace)
        }
        fallbackImageSrc={
          kind === 'ship'
            ? getShipAsset(u.id as ShipId)
            : getDefenseAsset(u.id as DefenseId)
        }
        imageBorderClass={imageBorderClass}
        primaryBadge={{
          text: `Có: ${formatCompact(owned)}${queuedUnits > 0 ? ` (+${formatCompact(queuedUnits)})` : ''}`,
          className: 'bg-space-800 border-sky-500/35 text-sky-300',
        }}
        tags={tags}
        description={u.descriptionVi}
        stats={stats}
        extraContent={
          rapidFireEntries.length > 0 || activeQueueEntry ? (
            <div className="space-y-2">
              {rapidFireEntries.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] bg-space-950/60 border border-space-800 rounded-2xl px-3 py-2">
                  <span className="text-slate-400 font-semibold">Liên thanh:</span>
                  {rapidFireEntries.map(([targetId, rf]) => {
                    const targetName =
                      SHIPS[targetId as ShipId]?.nameVi ??
                      DEFENSES[targetId as DefenseId]?.nameVi ??
                      targetId;
                    return (
                      <span
                        key={targetId}
                        className="px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 font-mono"
                      >
                        {targetName} ×{rf}
                      </span>
                    );
                  })}
                </div>
              )}
              {activeQueueEntry && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 px-3 py-2 text-xs text-cyan-200">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Clock className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
                    Đang sản xuất ×{formatCompact(activeQueueEntry.count ?? 1)}
                  </span>
                  <span className="font-mono font-bold text-cyan-100">
                    {formatDurationMs(Math.max(0, activeQueueEntry.endsAt - now))}
                  </span>
                </div>
              )}
            </div>
          ) : undefined
        }
        cost={unlocked ? totalCost : u.cost}
        availableResources={activePlanet.resources}
        costLabel={
          unlocked && selectedQty > 1
            ? `Tổng chi phí (×${formatCompact(selectedQty)})`
            : 'Chi phí / chiếc'
        }
        durationMs={unlocked ? unitMs * selectedQty : unitMs}
        durationSuffix={!unlocked || selectedQty === 1 ? '/ chiếc' : undefined}
        durationDetail={
          unlocked && selectedQty > 1
            ? `Đơn giá: ${formatDurationMs(unitMs)} / chiếc`
            : undefined
        }
        renderCost={(c, avail) => <CostBadges cost={c} available={avail} />}
        lockedMessage={lockedMessage}
        lockedVariant={classLocked || raceLocked ? 'rose' : 'amber'}
        actions={
          unlocked ? (
            <div className="space-y-2.5">
              {/* Quantity selector row: input + 1 / +5 / +10 / Max */}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={defExtra?.maxPerPlanet ?? 9999}
                  value={selectedQty}
                  onChange={(e) => setQty(Number(e.target.value) || 1)}
                  className="w-16 bg-space-950 border border-space-700 focus:border-cyan-400 focus:outline-none rounded-xl px-2 py-2 text-xs text-white text-center font-mono"
                />
                <button
                  type="button"
                  onClick={() => setQty(1)}
                  className="px-2.5 py-2 rounded-xl bg-space-800 hover:bg-space-700 border border-space-700 text-[11px] text-slate-200 font-semibold active:scale-95 transition"
                >
                  1
                </button>
                <button
                  type="button"
                  onClick={() => setQty(selectedQty + 5)}
                  className="px-2.5 py-2 rounded-xl bg-space-800 hover:bg-space-700 border border-space-700 text-[11px] text-slate-200 font-semibold active:scale-95 transition"
                >
                  +5
                </button>
                <button
                  type="button"
                  onClick={() => setQty(selectedQty + 10)}
                  className="px-2.5 py-2 rounded-xl bg-space-800 hover:bg-space-700 border border-space-700 text-[11px] text-slate-200 font-semibold active:scale-95 transition"
                >
                  +10
                </button>
                <button
                  type="button"
                  onClick={() => setQty(Math.max(1, maxQty))}
                  className="ml-auto px-2.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-[11px] text-cyan-300 font-bold active:scale-95 transition"
                >
                  Max ({formatCompact(maxQty)})
                </button>
              </div>

              <button
                type="button"
                disabled={!affordable}
                onClick={() =>
                  store.buildShipyard(kind, u.id as ShipId | DefenseId, selectedQty)
                }
                className={`w-full py-3 rounded-2xl text-sm font-extrabold transition ${
                  affordable
                    ? 'bg-cyan-500 hover:bg-cyan-400 text-space-950 shadow-lg shadow-cyan-500/25 active:scale-[0.98]'
                    : 'bg-space-800 text-slate-500 border border-space-700 cursor-not-allowed'
                }`}
              >
                {cappedOut
                  ? `Đã đạt giới hạn tối đa (${defExtra?.maxPerPlanet}/hành tinh)`
                  : !affordable
                    ? 'Chưa đủ tài nguyên'
                    : kind === 'ship'
                      ? `Đóng ${formatCompact(selectedQty)} tàu`
                      : `Xây ${formatCompact(selectedQty)} công trình`}
              </button>
            </div>
          ) : undefined
        }
      />
    );
  };

  const activeQueue =
    subTab === 'resources' || subTab === 'facilities'
      ? activePlanet.buildingQueue
      : activePlanet.shipyardQueue;

  return (
    <div className="space-y-3">
      {/* Sub-tab pills */}
      <div className="grid grid-cols-4 gap-1.5 bg-space-900 p-1 rounded-2xl border border-space-700/80">
        {(
          [
            { id: 'resources', label: 'Mỏ & Kho', icon: Pickaxe },
            { id: 'facilities', label: 'Cơ sở', icon: Factory },
            { id: 'shipyard', label: 'Xưởng tàu', icon: Rocket },
            { id: 'defense', label: 'Phòng thủ', icon: Shield },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`flex items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold transition ${
                active
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mini active queue strip */}
      {activeQueue.length > 0 && (
        <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
          <div className="truncate text-cyan-200">
            Đang thực hiện ({activeQueue.length}):{' '}
            <strong>
              {formatDurationMs(Math.max(0, activeQueue[0].endsAt - now))}
            </strong>
          </div>
          <button
            type="button"
            onClick={() =>
              store.cancelQueue(
                subTab === 'resources' || subTab === 'facilities' ? 'building' : 'shipyard',
                activeQueue[0].id
              )
            }
            className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-0.5 text-[11px] font-semibold shrink-0 ml-2"
          >
            <X className="w-3.5 h-3.5" /> Hủy
          </button>
        </div>
      )}

      {subTab === 'resources' &&
        (isMoon ? (
          <div className="rounded-2xl p-5 bg-indigo-950/40 border border-indigo-500/40 text-center space-y-2.5">
            <Moon className="w-8 h-8 text-indigo-300 mx-auto" />
            <div className="text-sm font-bold text-white">Mặt Trăng Không Xây Mỏ Tài Nguyên</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Mặt Trăng là tiền đồn quân sự chiến lược — hãy chuyển sang tab{' '}
              <strong>Cơ sở</strong> để xây <strong>Căn Cứ Mặt Trăng</strong>,{' '}
              <strong>Trạm Cảm Biến Phalanx</strong> và <strong>Cổng Nhảy Không Gian</strong>.
            </p>
            <button
              type="button"
              onClick={() => setSubTab('facilities')}
              className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-space-950 text-xs font-bold"
            >
              Mở Công Trình Mặt Trăng
            </button>
          </div>
        ) : (
          renderBuildingGrid(resourceBuildings)
        ))}
      {subTab === 'facilities' && renderBuildingGrid(facilityBuildings)}
      {subTab === 'shipyard' && renderUnitsGrid('ship')}
      {subTab === 'defense' && renderUnitsGrid('defense')}

      {renderDetailSheet()}
    </div>
  );
};

export const CostBadges: React.FC<{ cost: Resources; available: Resources }> = ({
  cost,
  available,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
      {cost.metal > 0 && (
        <span
          className={`px-1.5 py-0.5 rounded bg-space-950 border ${
            available.metal >= cost.metal
              ? 'border-space-700 text-metal'
              : 'border-rose-500/50 text-rose-400'
          }`}
        >
          M: {formatCompact(cost.metal)}
        </span>
      )}
      {cost.crystal > 0 && (
        <span
          className={`px-1.5 py-0.5 rounded bg-space-950 border ${
            available.crystal >= cost.crystal
              ? 'border-space-700 text-crystal'
              : 'border-rose-500/50 text-rose-400'
          }`}
        >
          C: {formatCompact(cost.crystal)}
        </span>
      )}
      {cost.deuterium > 0 && (
        <span
          className={`px-1.5 py-0.5 rounded bg-space-950 border ${
            available.deuterium >= cost.deuterium
              ? 'border-space-700 text-deut'
              : 'border-rose-500/50 text-rose-400'
          }`}
        >
          D: {formatCompact(cost.deuterium)}
        </span>
      )}
    </div>
  );
};
