import React, { useEffect, useState } from 'react';
import {
  FlaskConical,
  Sparkles,
  Users,
  Utensils,
  Clock,
  RefreshCw,
  X,
  Zap,
  Flame,
} from 'lucide-react';
import { BUILDINGS, RESEARCHES } from '../data/coreCatalog';
import {
  ALL_LIFEFORM_RACES,
  LIFEFORMS_CATALOG,
  getLifeformTechCost,
} from '../data/lifeformsCatalog';
import { BuildingId, ResearchId } from '../types/game';
import { getMaxBuildingQueue } from '../engine/economy';
import {
  canAfford,
  getBuildTimeMs,
  getResearchCost,
  getResearchTimeMs,
  hasFullRaceCouncil,
  meetsRequirements,
} from '../engine/formulas';
import {
  canUnlockLifeformTech,
  getEffectiveLifeformBuildingCost,
  getLifeformSummaryStats,
  getLifeformTechLevel,
  getRaceSkillCooldownMs,
  meetsLifeformBuildingRequirements,
} from '../engine/lifeforms';
import { GameStore } from '../store/useGameStore';
import {
  getLifeformArchitectureAsset,
  getLifeformEmblemAsset,
  getRaceLifeformBuildingAsset,
  getResearchAsset,
} from './assets';
import {
  CompactTile,
  DetailBottomSheet,
  DetailStatItem,
  DetailTagItem,
} from './CompactGridUI';
import { CostBadges } from './EconomyBuildView';
import { formatCompact, formatDurationMs } from './format';

type SelectedScienceItem =
  | { kind: 'lfBuilding'; id: string; index: number }
  | { kind: 'lfTech'; id: string }
  | { kind: 'research'; id: ResearchId };

interface ScienceLifeformsViewProps {
  store: GameStore;
}

export const ScienceLifeformsView: React.FC<ScienceLifeformsViewProps> = ({ store }) => {
  const [subTab, setSubTab] = useState<'lifeforms' | 'research'>('lifeforms');
  const [lfSection, setLfSection] = useState<'buildings' | 'techs'>('buildings');
  const [showRacePicker, setShowRacePicker] = useState(false);
  const [selectedItem, setSelectedItem] = useState<SelectedScienceItem | null>(null);

  const { state, humanPlayer, activePlanet, now } = store;
  const activeRaceId = activePlanet?.lifeform?.race;

  // Close bottom sheet when switching tabs, sections, planet, or race
  useEffect(() => {
    setSelectedItem(null);
  }, [subTab, lfSection, activePlanet?.id, activeRaceId]);

  if (!state || !humanPlayer || !activePlanet) return null;

  const lf = activePlanet.lifeform;
  const maxBuildQueue = getMaxBuildingQueue(humanPlayer, now);
  const lfCatalog = lf ? LIFEFORMS_CATALOG[lf.race] : LIFEFORMS_CATALOG.humans;
  const lfStats = getLifeformSummaryStats(activePlanet, state.settings.ecoSpeed);
  const popPct = lf ? Math.min(100, Math.round((lf.population / Math.max(1, lfStats.popCap)) * 100)) : 0;
  const activeSkillDef = lfCatalog.activeSkill;
  const activeSkillState = lf?.activeSkill;
  const skillActiveRemMs =
    activeSkillState && activeSkillState.race === lf?.race
      ? Math.max(0, activeSkillState.activeUntil - now)
      : 0;
  const skillCooldownRemMs =
    activeSkillState && activeSkillState.race === lf?.race
      ? Math.max(0, activeSkillState.cooldownUntil - now)
      : 0;
  const isSkillActive = skillActiveRemMs > 0;
  const isSkillOnCooldown = !isSkillActive && skillCooldownRemMs > 0;
  const hasRaceCouncil = hasFullRaceCouncil(humanPlayer, now);
  const effectiveCooldownMs = lf ? getRaceSkillCooldownMs(humanPlayer, lf.race, now) : activeSkillDef.cooldownMs;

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

  const formatLfBuildingReqs = (reqs?: Record<string, number>): string => {
    if (!reqs || Object.keys(reqs).length === 0) return 'Chưa đủ công trình tiền đề';
    const list = Object.entries(reqs)
      .map(([id, lvl]) => {
        const match = lfCatalog.buildings.find((item) => item.id === id);
        return `${match?.nameVi ?? id} Lv.${lvl}`;
      })
      .join(', ');
    return `Cần: ${list}`;
  };

  const bonusEntries = [
    { label: 'Kim loại', val: lfStats.bonuses.metal },
    { label: 'Tinh thể', val: lfStats.bonuses.crystal },
    { label: 'Deuterium', val: lfStats.bonuses.deuterium },
    { label: 'Năng lượng', val: lfStats.bonuses.energy },
    { label: 'Chiến đấu', val: lfStats.bonuses.combat },
    { label: 'Tốc độ bay', val: lfStats.bonuses.fleetSpeed },
    { label: 'Tiết kiệm nhiên liệu', val: lfStats.bonuses.fuelReduction },
    { label: 'Thám hiểm', val: lfStats.bonuses.expedition },
    { label: 'Tốc độ NC', val: lfStats.bonuses.researchSpeed },
    { label: 'Xưởng tàu', val: lfStats.bonuses.shipyardSpeed },
    { label: 'Khoang hàng', val: lfStats.bonuses.cargo },
  ].filter((x) => x.val > 0);

  const renderDetailSheet = () => {
    if (!selectedItem) return null;

    if (selectedItem.kind === 'lfBuilding') {
      if (!lf) return null;
      const b = lfCatalog.buildings.find((item) => item.id === selectedItem.id);
      if (!b) return null;

      const curLvl = lf.buildings[b.id] ?? 0;
      const queued = activePlanet.buildingQueue.filter(
        (q) => q.itemType === 'lifeformBuilding' && q.targetId === b.id
      ).length;
      const activeQueueEntry =
        activePlanet.buildingQueue[0]?.itemType === 'lifeformBuilding' &&
        activePlanet.buildingQueue[0]?.targetId === b.id
          ? activePlanet.buildingQueue[0]
          : null;
      const nextLvl = curLvl + queued + 1;
      const cost = getEffectiveLifeformBuildingCost(b, nextLvl, humanPlayer, activePlanet, now);
      const unlocked = meetsLifeformBuildingRequirements(activePlanet, b);
      const affordable = canAfford(activePlanet.resources, cost);
      const queueFull = activePlanet.buildingQueue.length >= maxBuildQueue;
      const durationMs = getBuildTimeMs(
        cost,
        activePlanet.buildings.roboticsFactory ?? 0,
        activePlanet.buildings.naniteFactory ?? 0,
        state.settings.ecoSpeed,
        activePlanet,
        now
      );

      const tags: DetailTagItem[] = [
        {
          label: lfCatalog.nameVi,
          icon: <Sparkles className="w-3 h-3" />,
          className: `${lfCatalog.accentBg} ${lfCatalog.accentBorder} ${lfCatalog.accentText}`,
        },
      ];
      if (queued > 0) {
        tags.push({
          label: `Đang chờ +${queued}`,
          className: 'bg-purple-500/20 border-purple-400/45 text-purple-200',
        });
      }

      const stats: DetailStatItem[] = [];
      if (b.bonusPerLevel) {
        stats.push({
          label: 'Thưởng mỗi cấp',
          value: `+${(b.bonusPerLevel * 100).toFixed(1)}%`,
          valueClassName: 'text-emerald-300 font-mono',
        });
        stats.push({
          label: 'Hiện tại',
          value: `+${(curLvl * b.bonusPerLevel * 100).toFixed(1)}%`,
          valueClassName: 'text-emerald-300 font-mono',
        });
      }
      if (b.energyBase) {
        stats.push({
          label: 'Năng lượng cơ bản',
          value: formatCompact(b.energyBase),
          valueClassName: 'text-amber-300 font-mono',
        });
      }

      const canUpgrade = unlocked && affordable && !queueFull;

      return (
        <DetailBottomSheet
          open
          onClose={() => setSelectedItem(null)}
          title={b.nameVi}
          subtitle="Công trình Chủng tộc (Lifeforms)"
          imageSrc={getRaceLifeformBuildingAsset(lf.race, selectedItem.index)}
          fallbackImageSrc={getLifeformArchitectureAsset(lf.race)}
          imageBorderClass="border-purple-400/50"
          primaryBadge={{
            text: `Lv.${curLvl}${queued > 0 ? ` (+${queued})` : ''}`,
            className: 'bg-space-800 border-purple-500/40 text-purple-300',
          }}
          tags={tags}
          description={b.descriptionVi}
          stats={stats.length > 0 ? stats : undefined}
          extraContent={
            activeQueueEntry ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-purple-500/15 border border-purple-400/40 px-3 py-2 text-xs text-purple-200">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Clock className="w-3.5 h-3.5 text-purple-300 animate-pulse" />
                  Đang nâng Lv.{activeQueueEntry.targetLevel ?? curLvl + 1}
                </span>
                <span className="font-mono font-bold text-purple-100">
                  {formatDurationMs(Math.max(0, activeQueueEntry.endsAt - now))}
                </span>
              </div>
            ) : undefined
          }
          cost={cost}
          availableResources={activePlanet.resources}
          costLabel={`Chi phí nâng Lv.${nextLvl}`}
          durationMs={durationMs}
          renderCost={(c, avail) => <CostBadges cost={c} available={avail} />}
          lockedMessage={!unlocked ? formatLfBuildingReqs(b.requires) : undefined}
          actions={
            unlocked ? (
              <button
                type="button"
                disabled={!canUpgrade}
                onClick={() => store.upgradeLifeformBuilding(b.id)}
                className={`w-full py-3 rounded-2xl text-sm font-extrabold transition ${
                  canUpgrade
                    ? 'bg-purple-500 hover:bg-purple-400 text-white shadow-lg shadow-purple-500/25 active:scale-[0.98]'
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

    if (selectedItem.kind === 'lfTech') {
      if (!lf) return null;
      const t = lfCatalog.techs.find((item) => item.id === selectedItem.id);
      if (!t) return null;

      const curLvl = getLifeformTechLevel(activePlanet, t.id);
      const nextLvl = curLvl + 1;
      const cost = getLifeformTechCost(t, nextLvl);
      const unlocked = canUnlockLifeformTech(activePlanet, t);
      const affordable = canAfford(activePlanet.resources, cost);

      const tags: DetailTagItem[] = [
        {
          label: `Tầng ${t.tier} (Tier ${t.tier})`,
          className: 'bg-purple-500/20 border-purple-400/45 text-purple-200',
        },
        {
          label: lfCatalog.nameVi,
          icon: <Sparkles className="w-3 h-3" />,
          className: `${lfCatalog.accentBg} ${lfCatalog.accentBorder} ${lfCatalog.accentText}`,
        },
      ];

      const stats: DetailStatItem[] = [
        {
          label: 'Hiệu ứng / cấp',
          value: `+${(t.bonusPerLevel * 100).toFixed(1)}%`,
          valueClassName: 'text-emerald-300 font-mono',
        },
        {
          label: 'Hiện tại',
          value: `+${(curLvl * t.bonusPerLevel * 100).toFixed(1)}%`,
          valueClassName: 'text-emerald-300 font-mono',
        },
        {
          label: 'Yêu cầu dân số',
          value: formatCompact(t.popRequired),
          valueClassName: unlocked ? 'text-sky-300 font-mono' : 'text-amber-300 font-mono',
        },
      ];

      return (
        <DetailBottomSheet
          open
          onClose={() => setSelectedItem(null)}
          title={t.nameVi}
          subtitle={`Công nghệ Chủng tộc • Tầng ${t.tier}`}
          imageSrc={getLifeformEmblemAsset(lf.race)}
          imageBorderClass="border-purple-400/50"
          primaryBadge={{
            text: `Lv.${curLvl}`,
            className: 'bg-space-800 border-purple-500/40 text-purple-300',
          }}
          tags={tags}
          description={t.descriptionVi}
          stats={stats}
          cost={cost}
          availableResources={activePlanet.resources}
          costLabel={`Chi phí nâng Lv.${nextLvl} (Nâng tức thì)`}
          renderCost={(c, avail) => <CostBadges cost={c} available={avail} />}
          lockedMessage={
            !unlocked
              ? `Cần ${formatCompact(t.popRequired)} dân số để mở khóa Tầng ${t.tier} (Hiện tại: ${formatCompact(lf.population)})`
              : undefined
          }
          actions={
            unlocked ? (
              <button
                type="button"
                disabled={!affordable}
                onClick={() => store.upgradeLifeformTechAction(t.id)}
                className={`w-full py-3 rounded-2xl text-sm font-extrabold transition ${
                  affordable
                    ? 'bg-purple-500 hover:bg-purple-400 text-white shadow-lg shadow-purple-500/25 active:scale-[0.98]'
                    : 'bg-space-800 text-slate-500 border border-space-700 cursor-not-allowed'
                }`}
              >
                {!affordable ? `Chưa đủ tài nguyên • Nâng Lv.${nextLvl}` : `Nâng cấp Lv.${nextLvl}`}
              </button>
            ) : undefined
          }
        />
      );
    }

    // Lab Research Detail Sheet
    const r = RESEARCHES[selectedItem.id];
    if (!r) return null;

    const curLvl = humanPlayer.research[r.id] ?? 0;
    const isActiveResearch = humanPlayer.researchQueue?.targetId === r.id;
    const nextLvl = curLvl + 1;
    const cost = getResearchCost(r.id, nextLvl);
    const labLvl = activePlanet.buildings.researchLab ?? 0;
    const unlocked = labLvl > 0 && meetsRequirements(r.requires, activePlanet, humanPlayer);
    const affordable = canAfford(activePlanet.resources, cost);
    const researchBusy = Boolean(humanPlayer.researchQueue);
    const durationMs = Math.max(
      1000,
      Math.floor(
        getResearchTimeMs(
          cost,
          Math.max(1, labLvl),
          state.settings.researchSpeed,
          humanPlayer,
          now,
          activePlanet
        ) /
          (1 + lfStats.bonuses.researchSpeed)
      )
    );

    const canResearch = unlocked && affordable && !researchBusy;

    return (
      <DetailBottomSheet
        open
        onClose={() => setSelectedItem(null)}
        title={r.nameVi}
        subtitle="Công nghệ Phòng Nghiên Cứu (Lab)"
        imageSrc={getResearchAsset(r.id)}
        imageBorderClass="border-cyan-500/45"
        primaryBadge={{
          text: `Lv.${curLvl}${isActiveResearch ? ' (+1)' : ''}`,
          className: 'bg-space-800 border-cyan-500/35 text-cyan-300',
        }}
        tags={
          isActiveResearch
            ? [
                {
                  label: 'Đang nghiên cứu',
                  className: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
                },
              ]
            : undefined
        }
        description={r.descriptionVi}
        extraContent={
          isActiveResearch && humanPlayer.researchQueue ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 px-3 py-2 text-xs text-cyan-200">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Clock className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
                Đang nghiên cứu Lv.{humanPlayer.researchQueue.targetLevel}
              </span>
              <span className="font-mono font-bold text-cyan-100">
                {formatDurationMs(Math.max(0, humanPlayer.researchQueue.endsAt - now))}
              </span>
            </div>
          ) : undefined
        }
        cost={cost}
        availableResources={activePlanet.resources}
        costLabel={`Chi phí nghiên cứu Lv.${nextLvl}`}
        durationMs={durationMs}
        renderCost={(c, avail) => <CostBadges cost={c} available={avail} />}
        lockedMessage={
          !unlocked
            ? `Cần: ${labLvl === 0 ? 'Phòng Nghiên Cứu Lv.1' : formatReqList(r.requires)}`
            : undefined
        }
        actions={
          unlocked ? (
            <button
              type="button"
              disabled={!canResearch}
              onClick={() => store.startResearch(r.id)}
              className={`w-full py-3 rounded-2xl text-sm font-extrabold transition ${
                canResearch
                  ? 'bg-cyan-500 hover:bg-cyan-400 text-space-950 shadow-lg shadow-cyan-500/25 active:scale-[0.98]'
                  : 'bg-space-800 text-slate-500 border border-space-700 cursor-not-allowed'
              }`}
            >
              {isActiveResearch
                ? 'Đang nghiên cứu công nghệ này'
                : researchBusy
                  ? 'Phòng Nghiên Cứu đang bận'
                  : !affordable
                    ? `Chưa đủ tài nguyên • Nghiên cứu Lv.${nextLvl}`
                    : `Nghiên cứu Lv.${nextLvl}`}
            </button>
          ) : undefined
        }
      />
    );
  };

  return (
    <div className="space-y-3">
      {/* Main Sub-tabs */}
      <div className="grid grid-cols-2 gap-1.5 bg-space-900 p-1 rounded-2xl border border-space-700/80">
        <button
          type="button"
          onClick={() => setSubTab('lifeforms')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition ${
            subTab === 'lifeforms'
              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
              : 'text-slate-400'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Chủng Tộc (Lifeforms)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('research')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition ${
            subTab === 'research'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
          Nghiên Cứu (Lab)
        </button>
      </div>

      {subTab === 'lifeforms' && !lf && (
        <div className="rounded-2xl p-5 bg-indigo-950/40 border border-indigo-500/40 text-center space-y-2">
          <div className="text-sm font-bold text-white">
            {activePlanet.coords.isMoon
              ? 'Mặt Trăng không có dân cư Chủng tộc (Lifeforms)'
              : 'Hành tinh này chưa kích hoạt Chủng tộc'}
          </div>
          <p className="text-xs text-slate-300">
            Hãy chuyển sang một hành tinh chính hoặc thuộc địa để phát triển công trình và công nghệ Chủng tộc.
          </p>
        </div>
      )}

      {subTab === 'lifeforms' && lf && (
        <div className="space-y-3">
          {/* Active Race Header */}
          <section className={`rounded-2xl p-4 border ${lfCatalog.accentBg} ${lfCatalog.accentBorder}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={getLifeformEmblemAsset(lf.race)}
                  alt={lfCatalog.nameVi}
                  className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/15 bg-space-950"
                />
                <div className="min-w-0">
                  <h3 className={`text-base font-bold truncate ${lfCatalog.accentText}`}>{lfCatalog.nameVi}</h3>
                  <p className="text-[11px] text-slate-300 mt-0.5">{lfCatalog.taglineVi}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRacePicker((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-space-950/70 border border-white/15 text-[11px] font-semibold text-white shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                Đổi tộc
              </button>
            </div>

            <p className="text-xs text-slate-300/90 mt-2 leading-relaxed">{lfCatalog.loreVi}</p>

            {/* Population & Food meters */}
            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className="bg-space-950/70 rounded-xl p-2.5 border border-white/10">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-sky-400" /> Dân số
                  </span>
                  <span className="text-[10px] text-emerald-400">
                    +{formatCompact(lfStats.popGrowthPerHour)}/h
                  </span>
                </div>
                <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                  {formatCompact(lf.population)} / {formatCompact(lfStats.popCap)}
                </div>
                <div className="w-full h-1.5 bg-space-800 rounded-full overflow-hidden mt-1.5">
                  <div className="h-full bg-sky-400" style={{ width: `${popPct}%` }} />
                </div>
              </div>

              <div className="bg-space-950/70 rounded-xl p-2.5 border border-white/10">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="flex items-center gap-1">
                    <Utensils className="w-3.5 h-3.5 text-emerald-400" /> Lương thực
                  </span>
                  <span
                    className={`text-[10px] ${
                      lfStats.foodPerHour - lfStats.foodConsumedPerHour >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {lfStats.foodPerHour - lfStats.foodConsumedPerHour >= 0 ? '+' : ''}
                    {formatCompact(lfStats.foodPerHour - lfStats.foodConsumedPerHour)}/h
                  </span>
                </div>
                <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                  {formatCompact(lf.food)}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  Sản xuất {formatCompact(lfStats.foodPerHour)} • Tiêu thụ {formatCompact(lfStats.foodConsumedPerHour)}
                </div>
              </div>
            </div>

            {bonusEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {bonusEntries.map((b) => (
                  <span
                    key={b.label}
                    className="px-2 py-0.5 rounded-lg bg-space-950/75 border border-white/10 text-[10px] text-emerald-300 font-semibold"
                  >
                    {b.label} +{Math.round(b.val * 100)}%
                  </span>
                ))}
              </div>
            )}

            {/* Race Switcher */}
            {showRacePicker && (
              <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
                <div className="text-[11px] text-amber-200">
                  Lưu ý: Chuyển chủng tộc trên hành tinh này sẽ thiết lập lại công trình & cây công nghệ Lifeform của hành tinh.
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_LIFEFORM_RACES.map((r) => {
                    const info = LIFEFORMS_CATALOG[r];
                    const isCurrent = lf.race === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => {
                          if (store.switchLifeformRace(r)) setShowRacePicker(false);
                        }}
                        className={`p-2 rounded-xl border text-left text-xs ${
                          isCurrent
                            ? 'bg-space-950/90 border-white/30 opacity-60'
                            : 'bg-space-950/70 border-space-700 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <img
                            src={getLifeformEmblemAsset(r)}
                            alt={info.nameVi}
                            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/15"
                          />
                          <div className="min-w-0">
                            <div className={`font-bold truncate ${info.accentText}`}>{info.nameVi}</div>
                            <div className="text-[10px] text-slate-400 truncate">{info.taglineVi}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Prominent Active Race Skill Card */}
          <section
            className={`relative overflow-hidden rounded-2xl p-4 border shadow-lg transition ${
              isSkillActive
                ? `${lfCatalog.accentBg} ${lfCatalog.accentBorder} ring-1 ring-emerald-400/50 shadow-emerald-500/15`
                : isSkillOnCooldown
                  ? 'bg-space-900/90 border-space-700/80'
                  : `bg-gradient-to-br from-space-900 via-space-900 to-space-950 ${lfCatalog.accentBorder} shadow-cyan-500/10`
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${lfCatalog.accentBg} ${lfCatalog.accentBorder} ${lfCatalog.accentText}`}
                  >
                    <Flame className="w-3 h-3" />
                    Tuyệt Chiêu Chủng Tộc
                  </span>
                  {hasRaceCouncil && (
                    <span className="px-1.5 py-0.5 rounded-md bg-fuchsia-500/20 border border-fuchsia-400/45 text-fuchsia-200 text-[10px] font-bold">
                      Hội Đồng 4/4: -20% Hồi chiêu
                    </span>
                  )}
                </div>
                <h4 className={`text-base font-extrabold mt-1.5 ${lfCatalog.accentText}`}>
                  {activeSkillDef.nameVi}
                </h4>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {activeSkillDef.descriptionVi}
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-space-950/80 border border-white/10 text-[11px] font-semibold text-emerald-300">
                  <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{activeSkillDef.effectSummaryVi}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {isSkillActive ? (
                  <span className="text-emerald-300 font-mono font-bold">
                    Đang kích hoạt • Còn {formatDurationMs(skillActiveRemMs)} (Hồi: {formatDurationMs(skillCooldownRemMs)})
                  </span>
                ) : isSkillOnCooldown ? (
                  <span className="text-amber-300 font-mono font-bold">
                    Đang hồi chiêu • Còn {formatDurationMs(skillCooldownRemMs)}
                  </span>
                ) : (
                  <span>
                    Hiệu lực {Math.round(activeSkillDef.durationMs / 3_600_000)}g • Hồi chiêu{' '}
                    {(effectiveCooldownMs / 3_600_000).toFixed(hasRaceCouncil ? 1 : 0)}g
                  </span>
                )}
              </div>

              {isSkillActive ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold animate-pulse">
                  <Zap className="w-3.5 h-3.5" /> Đang hoạt động
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isSkillOnCooldown}
                  onClick={() => store.activateRaceSkill()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                    isSkillOnCooldown
                      ? 'bg-space-800 text-slate-500 border border-space-700 cursor-not-allowed'
                      : 'bg-gradient-to-r from-cyan-400 to-purple-400 hover:from-cyan-300 hover:to-purple-300 text-space-950 shadow-md shadow-purple-500/25 active:scale-95'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  {isSkillOnCooldown ? 'Đang hồi chiêu' : 'Kích Hoạt Ngay'}
                </button>
              )}
            </div>
          </section>

          {/* Toggle Lifeform Buildings vs Lifeform Techs */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setLfSection('buildings')}
              className={`py-2 rounded-xl text-xs font-semibold border ${
                lfSection === 'buildings'
                  ? 'bg-space-800 border-cyan-500/50 text-white'
                  : 'bg-space-900 border-space-800 text-slate-400'
              }`}
            >
              Công trình Chủng tộc ({lfCatalog.buildings.length})
            </button>
            <button
              type="button"
              onClick={() => setLfSection('techs')}
              className={`py-2 rounded-xl text-xs font-semibold border ${
                lfSection === 'techs'
                  ? 'bg-space-800 border-purple-500/50 text-white'
                  : 'bg-space-900 border-space-800 text-slate-400'
              }`}
            >
              Công nghệ Tầng 1–3 ({lfCatalog.techs.length})
            </button>
          </div>

          {lfSection === 'buildings' ? (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {lfCatalog.buildings.map((b, idx) => {
                const curLvl = lf.buildings[b.id] ?? 0;
                const queued = activePlanet.buildingQueue.filter(
                  (q) => q.itemType === 'lifeformBuilding' && q.targetId === b.id
                ).length;
                const isActiveNow =
                  activePlanet.buildingQueue[0]?.itemType === 'lifeformBuilding' &&
                  activePlanet.buildingQueue[0]?.targetId === b.id;
                const nextLvl = curLvl + queued + 1;
                const cost = getEffectiveLifeformBuildingCost(b, nextLvl, humanPlayer, activePlanet, now);
                const unlocked = meetsLifeformBuildingRequirements(activePlanet, b);
                const affordable =
                  unlocked &&
                  canAfford(activePlanet.resources, cost) &&
                  activePlanet.buildingQueue.length < maxBuildQueue;

                return (
                  <CompactTile
                    key={b.id}
                    title={b.nameVi}
                    imageSrc={getRaceLifeformBuildingAsset(lf.race, idx)}
                    fallbackImageSrc={getLifeformArchitectureAsset(lf.race)}
                    badgeText={queued > 0 ? `Lv.${curLvl} +${queued}` : `Lv.${curLvl}`}
                    inQueue={queued > 0}
                    isActiveNow={isActiveNow}
                    locked={!unlocked}
                    affordable={affordable}
                    accent="purple"
                    onClick={() =>
                      setSelectedItem({ kind: 'lfBuilding', id: b.id, index: idx })
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {([1, 2, 3] as const).map((tier) => {
                const tierTechs = lfCatalog.techs.filter((t) => t.tier === tier);
                const reqPop = tierTechs[0]?.popRequired ?? 500;
                const tierUnlocked = lf.population >= reqPop;
                return (
                  <div key={tier} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        Tầng {tier} (Tier {tier})
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          tierUnlocked ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {tierUnlocked
                          ? 'Đã mở khóa'
                          : `Cần ${formatCompact(reqPop)} dân số`}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {tierTechs.map((t) => {
                        const curLvl = getLifeformTechLevel(activePlanet, t.id);
                        const nextLvl = curLvl + 1;
                        const cost = getLifeformTechCost(t, nextLvl);
                        const unlocked = canUnlockLifeformTech(activePlanet, t);
                        const affordable = unlocked && canAfford(activePlanet.resources, cost);

                        return (
                          <CompactTile
                            key={t.id}
                            title={t.nameVi}
                            imageSrc={getLifeformEmblemAsset(lf.race)}
                            badgeText={`Lv.${curLvl}`}
                            locked={!unlocked}
                            affordable={affordable}
                            accent="purple"
                            topLeftBadge={{
                              label: `T${tier}`,
                              className: 'bg-purple-500/35 border-purple-400/55 text-purple-100',
                            }}
                            onClick={() => setSelectedItem({ kind: 'lfTech', id: t.id })}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'research' && (
        <div className="space-y-2.5">
          {humanPlayer.researchQueue && (
            <div className="bg-cyan-500/15 border border-cyan-500/40 rounded-2xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-cyan-200 truncate">
                  Đang nghiên cứu:{' '}
                  {RESEARCHES[humanPlayer.researchQueue.targetId as ResearchId]?.nameVi} Lv.
                  {humanPlayer.researchQueue.targetLevel}
                </div>
                <div className="text-[11px] text-cyan-300 font-mono mt-0.5">
                  Còn lại: {formatDurationMs(Math.max(0, humanPlayer.researchQueue.endsAt - now))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => store.cancelResearchAction()}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold inline-flex items-center gap-1 shrink-0"
              >
                <X className="w-3.5 h-3.5" /> Hủy
              </button>
            </div>
          )}

          {(activePlanet.buildings.researchLab ?? 0) === 0 && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200">
              Hành tinh này chưa có <strong>Phòng Nghiên Cứu</strong>. Hãy xây trong mục Xây dựng → Cơ sở.
            </div>
          )}

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {Object.values(RESEARCHES).map((r) => {
              const curLvl = humanPlayer.research[r.id] ?? 0;
              const isActiveResearch = humanPlayer.researchQueue?.targetId === r.id;
              const nextLvl = curLvl + 1;
              const cost = getResearchCost(r.id, nextLvl);
              const labLvl = activePlanet.buildings.researchLab ?? 0;
              const unlocked = labLvl > 0 && meetsRequirements(r.requires, activePlanet, humanPlayer);
              const affordable =
                unlocked &&
                !humanPlayer.researchQueue &&
                canAfford(activePlanet.resources, cost);

              return (
                <CompactTile
                  key={r.id}
                  title={r.nameVi}
                  imageSrc={getResearchAsset(r.id)}
                  badgeText={isActiveResearch ? `Lv.${curLvl} +1` : `Lv.${curLvl}`}
                  inQueue={isActiveResearch}
                  isActiveNow={isActiveResearch}
                  locked={!unlocked}
                  affordable={affordable}
                  accent="cyan"
                  onClick={() => setSelectedItem({ kind: 'research', id: r.id })}
                />
              );
            })}
          </div>
        </div>
      )}

      {renderDetailSheet()}
    </div>
  );
};
