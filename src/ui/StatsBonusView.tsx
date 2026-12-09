import React, { useState } from 'react';
import {
  BarChart3,
  Clock,
  Flame,
  Globe,
  Layers,
  Pickaxe,
  Rocket,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTER_CLASSES, RACE_DEFENSE_DOCTRINES } from '../data/coreCatalog';
import { LIFEFORMS_CATALOG } from '../data/lifeformsCatalog';
import { ALL_OFFICER_IDS, OFFICERS, RACE_OFFICER_IDS, SHOP_ITEMS } from '../data/shopCatalog';
import {
  getActiveBoosterBonus,
  getActivePlayerBuffValue,
  getEffectiveFuelFactor,
  getMoraleProdModifier,
  getProductionPerHour,
  getRaceOfficerBonus,
  getStorageCapacity,
  hasFullCommandStaff,
  hasFullRaceCouncil,
  hasRaceOfficerSynergy,
  isOfficerActive,
  isRaceSkillActiveOnPlanet,
} from '../engine/formulas';
import { getEmpireEconomySummary, getEmpireProductionBonuses } from '../engine/economyHub';
import { getLifeformBonuses } from '../engine/lifeforms';
import { GameStore } from '../store/useGameStore';
import { formatCompact, formatCoords, formatDurationMs } from './format';

interface StatsBonusViewProps {
  store: GameStore;
  onClose: () => void;
}

type StatsSubTab = 'rates' | 'bonuses' | 'timers';

function pct(val: number, showSign = true): string {
  const n = Math.round(val * 1000) / 10;
  if (n === 0) return '0%';
  return `${showSign && n > 0 ? '+' : ''}${n}%`;
}

function formatTimeToFull(current: number, cap: number, perHour: number): string {
  if (current >= cap) return 'Đã đầy kho';
  if (perHour <= 0) return 'Không tăng';
  const hours = (cap - current) / perHour;
  return formatDurationMs(hours * 3600 * 1000);
}

export const StatsBonusView: React.FC<StatsBonusViewProps> = ({ store, onClose }) => {
  const [subTab, setSubTab] = useState<StatsSubTab>('rates');
  const [scope, setScope] = useState<'planet' | 'empire'>('planet');

  const { state, humanPlayer, activePlanet, myPlanets, now } = store;
  if (!state || !humanPlayer || !activePlanet) return null;

  const ecoSummary = getEmpireEconomySummary(state, now);
  const empireProdBonuses = getEmpireProductionBonuses(state, humanPlayer);
  const cls = CHARACTER_CLASSES[humanPlayer.characterClass];
  const lfBonuses = getLifeformBonuses(activePlanet);
  const race = activePlanet.lifeform?.race;
  const raceCatalog = race ? LIFEFORMS_CATALOG[race] : null;
  const raceDefense = race ? RACE_DEFENSE_DOCTRINES[race] : null;

  const fullStaff = hasFullCommandStaff(humanPlayer, now);
  const fullCouncil = hasFullRaceCouncil(humanPlayer, now);

  // Per-planet production & storage
  const planetProd = getProductionPerHour(
    activePlanet,
    humanPlayer,
    state.settings.ecoSpeed,
    {
      metal: lfBonuses.metal,
      crystal: lfBonuses.crystal,
      deuterium: lfBonuses.deuterium,
      energy: lfBonuses.energy,
    },
    now,
    {
      tradeProdBonus: empireProdBonuses.tradeProdBonus,
      allianceMcBonus: empireProdBonuses.allianceMcBonus,
    },
  );
  const planetCap = getStorageCapacity(activePlanet);

  // Empire-wide aggregate production
  const normalPlanets = myPlanets.filter((p) => !p.coords.isMoon);
  const empireTotals = normalPlanets.reduce(
    (acc, p) => {
      const b = getLifeformBonuses(p);
      const pr = getProductionPerHour(
        p,
        humanPlayer,
        state.settings.ecoSpeed,
        { metal: b.metal, crystal: b.crystal, deuterium: b.deuterium, energy: b.energy },
        now,
        {
          tradeProdBonus: empireProdBonuses.tradeProdBonus,
          allianceMcBonus: empireProdBonuses.allianceMcBonus,
        },
      );
      const c = getStorageCapacity(p);
      acc.metal += pr.metal;
      acc.crystal += pr.crystal;
      acc.deuterium += pr.deuterium;
      acc.energyProduced += pr.energyProduced;
      acc.energyUsed += pr.energyUsed;
      acc.capMetal += c.metal;
      acc.capCrystal += c.crystal;
      acc.capDeut += c.deuterium;
      return acc;
    },
    {
      metal: 0,
      crystal: 0,
      deuterium: 0,
      energyProduced: 0,
      energyUsed: 0,
      capMetal: 0,
      capCrystal: 0,
      capDeut: 0,
    },
  );

  // Breakdown values for current planet
  const plasmaLvl = humanPlayer.research.plasmaTech ?? 0;
  const moraleMod = getMoraleProdModifier(humanPlayer.morale);
  const geoBonus = isOfficerActive(humanPlayer, 'geologist', now) ? (fullStaff ? 0.12 : 0.1) : 0;
  const engBonus = isOfficerActive(humanPlayer, 'engineer', now) ? 0.1 : 0;
  const gorakMcBonus = getRaceOfficerBonus(humanPlayer, activePlanet, 'rocktalForgemaster', 0.12, now);
  const councilBonus = fullCouncil ? 0.05 : 0;
  const rocktalSkillBonus = isRaceSkillActiveOnPlanet(activePlanet, 'rocktal', now) ? 0.35 : 0;

  const crawlerCount = activePlanet.ships.crawler ?? 0;
  const drillerCount = activePlanet.ships.seismicDriller ?? 0;
  const crawlerCap = 0.5 + getRaceOfficerBonus(humanPlayer, activePlanet, 'rocktalForgemaster', 0.15, now);
  const crawlerMult = humanPlayer.characterClass === 'collector' ? 1.5 : 1;
  const rawCrawlerBonus = (crawlerCount * 0.0002 * crawlerMult) + (drillerCount * 0.0012);
  const effectiveCrawlerBonus = Math.min(crawlerCap, rawCrawlerBonus);

  const metalBooster = getActiveBoosterBonus(activePlanet, 'metal', now);
  const crystalBooster = getActiveBoosterBonus(activePlanet, 'crystal', now);
  const deutBooster = getActiveBoosterBonus(activePlanet, 'deuterium', now);
  const energyBooster = getActiveBoosterBonus(activePlanet, 'energy', now);

  // Combat, fleet & utility modifiers
  const weaponsLvl = humanPlayer.research.weaponsTech ?? 0;
  const shieldLvl = humanPlayer.research.shieldingTech ?? 0;
  const armourLvl = humanPlayer.research.armourTech ?? 0;
  const mechaOverlordAtk = getRaceOfficerBonus(humanPlayer, activePlanet, 'mechaOverlord', 0.08, now);
  const mechaOverlordShipyard = getRaceOfficerBonus(humanPlayer, activePlanet, 'mechaOverlord', 0.1, now);
  const mechaSkillActive = isRaceSkillActiveOnPlanet(activePlanet, 'mechas', now);
  const humanSkillActive = isRaceSkillActiveOnPlanet(activePlanet, 'humans', now);
  const kaeleshSkillActive = isRaceSkillActiveOnPlanet(activePlanet, 'kaelesh', now);

  const compLvl = humanPlayer.research.computerTech ?? 0;
  const astroLvl = humanPlayer.research.astrophysics ?? 0;
  const maxFleets =
    1 +
    compLvl +
    (humanPlayer.characterClass === 'general' ? 2 : 0) +
    (isOfficerActive(humanPlayer, 'admiral', now) ? 2 : 0) +
    Math.floor(getActivePlayerBuffValue(humanPlayer, 'fleet_slots', now));
  const maxExpeditions =
    (astroLvl > 0 ? Math.floor(Math.sqrt(astroLvl)) : 0) +
    (humanPlayer.characterClass === 'discoverer' ? 2 : 0) +
    (isOfficerActive(humanPlayer, 'admiral', now) ? 1 : 0) +
    Math.floor(getActivePlayerBuffValue(humanPlayer, 'expedition_slots', now));

  const fuelFactor = getEffectiveFuelFactor(humanPlayer, activePlanet, now, ecoSummary.allianceSynergies.fuelReduction);
  const fuelSavings = Math.max(0, 1 - fuelFactor);

  const maxBuildQueue = isOfficerActive(humanPlayer, 'commander', now) ? 8 : 4;
  const techResearchSpeed =
    (isOfficerActive(humanPlayer, 'technocrat', now) ? 0.25 : 0) +
    lfBonuses.researchSpeed +
    (humanSkillActive ? 0.25 : 0) +
    ecoSummary.allianceSynergies.researchTimeReduction +
    ecoSummary.allianceSynergies.culturalResearchSpeedBonus;

  const cargoBonus =
    cls.cargoBonus +
    lfBonuses.cargo +
    getRaceOfficerBonus(humanPlayer, activePlanet, 'humanEnvoy', 0.15, now) +
    (humanSkillActive ? 0.2 : 0);

  const defenseRepairRate = isOfficerActive(humanPlayer, 'rocktalForgemaster', now) ? 0.85 : 0.7;

  // Active timers list
  const activeTimers: Array<{ label: string; detail: string; endsAt: number; accent: string }> = [];
  for (const id of [...ALL_OFFICER_IDS, ...RACE_OFFICER_IDS]) {
    const exp = humanPlayer.officers?.[id] ?? 0;
    if (exp > now) {
      const syn = hasRaceOfficerSynergy(activePlanet, id);
      activeTimers.push({
        label: OFFICERS[id]?.nameVi ?? id,
        detail: syn ? 'Sĩ Quan VIP • Đồng Bộ Chủng Tộc (+25%)' : 'Sĩ Quan VIP đang hoạt động',
        endsAt: exp,
        accent: 'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-200',
      });
    }
  }
  for (const b of activePlanet.activeBoosters ?? []) {
    if (b.expiresAt > now) {
      activeTimers.push({
        label: SHOP_ITEMS[b.itemId]?.nameVi ?? b.itemId,
        detail: `Booster hành tinh (+${Math.round(b.bonus * 100)}% ${b.stat})`,
        endsAt: b.expiresAt,
        accent: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
      });
    }
  }
  for (const bf of humanPlayer.activeBuffs ?? []) {
    if (bf.expiresAt > now) {
      activeTimers.push({
        label: SHOP_ITEMS[bf.itemId]?.nameVi ?? bf.itemId,
        detail: `Buff toàn đế chế`,
        endsAt: bf.expiresAt,
        accent: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200',
      });
    }
  }
  if (activePlanet.lifeform?.activeSkill && activePlanet.lifeform.activeSkill.activeUntil > now) {
    activeTimers.push({
      label: `Tuyệt chiêu: ${raceCatalog?.activeSkill.nameVi ?? activePlanet.lifeform.race}`,
      detail: 'Kỹ năng Chủng tộc đang kích hoạt',
      endsAt: activePlanet.lifeform.activeSkill.activeUntil,
      accent: 'border-purple-500/40 bg-purple-500/10 text-purple-200',
    });
  }
  if ((activePlanet.emergencyShieldUntil ?? 0) > now) {
    activeTimers.push({
      label: 'Tụ Khiên Khẩn Cấp',
      detail: '+40% Khiên & Giáp phòng thủ hành tinh',
      endsAt: activePlanet.emergencyShieldUntil!,
      accent: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
    });
  }
  if ((activePlanet.truceUntil ?? 0) > now) {
    activeTimers.push({
      label: 'Máy Gây Nhiễu Radar (Miễn Chiến)',
      detail: 'Bot không thể do thám hay tấn công hành tinh này',
      endsAt: activePlanet.truceUntil!,
      accent: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
    });
  }

  const displayMetal = scope === 'planet' ? planetProd.metal : empireTotals.metal;
  const displayCrystal = scope === 'planet' ? planetProd.crystal : empireTotals.crystal;
  const displayDeut = scope === 'planet' ? planetProd.deuterium : empireTotals.deuterium;

  return (
    <div className="fixed inset-0 z-50 bg-space-950/95 backdrop-blur-md overflow-y-auto">
      <div className="max-w-2xl mx-auto px-3 pt-3 pb-10 space-y-3">
        {/* Header */}
        <div className="sticky top-0 z-10 -mx-3 px-3 py-2.5 bg-space-950/95 border-b border-space-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">Thống Kê Rate & Tổng Bonus</h2>
              <p className="text-[11px] text-slate-400 truncate">
                {activePlanet.name} {formatCoords(activePlanet.coords)} • Tốc độ x{state.settings.ecoSpeed}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-space-800 border border-space-700 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-space-900 p-1 rounded-2xl border border-space-700/80">
          {(
            [
              { id: 'rates', label: 'Sản lượng Rate', icon: Pickaxe },
              { id: 'bonuses', label: 'Tổng Bonus', icon: Sparkles },
              { id: 'timers', label: `Đang chạy (${activeTimers.length})`, icon: Clock },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-semibold transition ${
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

        {/* TAB 1: RESOURCE RATES */}
        {subTab === 'rates' && (
          <div className="space-y-3">
            {/* Planet vs Empire toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScope('planet')}
                className={`py-2 rounded-xl text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
                  scope === 'planet'
                    ? 'bg-space-800 border-cyan-500/50 text-white'
                    : 'bg-space-900 border-space-800 text-slate-400'
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                Hành tinh này
              </button>
              <button
                type="button"
                onClick={() => setScope('empire')}
                className={`py-2 rounded-xl text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
                  scope === 'empire'
                    ? 'bg-space-800 border-cyan-500/50 text-white'
                    : 'bg-space-900 border-space-800 text-slate-400'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                Toàn Đế Chế ({normalPlanets.length})
              </button>
            </div>

            {/* Summary rate cards (/h, /24h, /7d) */}
            <div className="space-y-2.5">
              {[
                {
                  name: 'Kim Loại (Metal)',
                  color: 'text-slate-200',
                  border: 'border-slate-500/40',
                  perHour: displayMetal,
                  current: activePlanet.resources.metal,
                  cap: scope === 'planet' ? planetCap.metal : empireTotals.capMetal,
                  factors: [
                    { label: 'Hệ số Năng lượng', val: `${Math.round(planetProd.energyFactor * 100)}%` },
                    { label: `Plasma Tech (Lv.${plasmaLvl})`, val: pct(plasmaLvl * 0.01) },
                    { label: `Hệ (${cls.nameVi})`, val: pct(cls.mineBonus) },
                    { label: 'Lifeforms (Công trình + Tech)', val: pct(lfBonuses.metal) },
                    { label: 'Crawler / Driller', val: `${pct(effectiveCrawlerBonus)} / max ${pct(crawlerCap, false)}` },
                    { label: 'Sĩ Quan VIP & Hội Đồng', val: pct(geoBonus + gorakMcBonus + councilBonus) },
                    { label: 'Booster Vật phẩm', val: pct(metalBooster) },
                    { label: 'Thương Mại & Liên Minh', val: pct(empireProdBonuses.tradeProdBonus + empireProdBonuses.allianceMcBonus) },
                    { label: `Lòng Dân (${ecoSummary.morale}%)`, val: pct(moraleMod) },
                    ...(rocktalSkillBonus > 0 ? [{ label: 'Tuyệt chiêu Rock\'tal', val: pct(rocktalSkillBonus) }] : []),
                  ],
                },
                {
                  name: 'Pha Lê (Crystal)',
                  color: 'text-sky-300',
                  border: 'border-sky-500/40',
                  perHour: displayCrystal,
                  current: activePlanet.resources.crystal,
                  cap: scope === 'planet' ? planetCap.crystal : empireTotals.capCrystal,
                  factors: [
                    { label: 'Hệ số Năng lượng', val: `${Math.round(planetProd.energyFactor * 100)}%` },
                    { label: `Plasma Tech (Lv.${plasmaLvl})`, val: pct(plasmaLvl * 0.0066) },
                    { label: `Hệ (${cls.nameVi})`, val: pct(cls.mineBonus) },
                    { label: 'Lifeforms (Công trình + Tech)', val: pct(lfBonuses.crystal) },
                    { label: 'Crawler / Driller', val: pct(effectiveCrawlerBonus) },
                    { label: 'Sĩ Quan VIP & Hội Đồng', val: pct(geoBonus + gorakMcBonus + councilBonus) },
                    { label: 'Booster Vật phẩm', val: pct(crystalBooster) },
                    { label: 'Thương Mại & Liên Minh', val: pct(empireProdBonuses.tradeProdBonus + empireProdBonuses.allianceMcBonus) },
                    { label: `Lòng Dân (${ecoSummary.morale}%)`, val: pct(moraleMod) },
                  ],
                },
                {
                  name: 'Deuterium',
                  color: 'text-emerald-300',
                  border: 'border-emerald-500/40',
                  perHour: displayDeut,
                  current: activePlanet.resources.deuterium,
                  cap: scope === 'planet' ? planetCap.deuterium : empireTotals.capDeut,
                  factors: [
                    { label: 'Hệ số Năng lượng', val: `${Math.round(planetProd.energyFactor * 100)}%` },
                    { label: `Plasma Tech (Lv.${plasmaLvl})`, val: pct(plasmaLvl * 0.0033) },
                    { label: `Hệ (${cls.nameVi})`, val: pct(cls.mineBonus) },
                    { label: 'Lifeforms (Công trình + Tech)', val: pct(lfBonuses.deuterium) },
                    { label: 'Crawler / Driller', val: pct(effectiveCrawlerBonus) },
                    { label: 'Sĩ Quan VIP & Hội Đồng', val: pct(geoBonus + councilBonus) },
                    { label: 'Booster Vật phẩm', val: pct(deutBooster) },
                    { label: 'Hiệp Ước Thương Mại', val: pct(empireProdBonuses.tradeProdBonus) },
                    { label: `Lòng Dân (${ecoSummary.morale}%)`, val: pct(moraleMod) },
                  ],
                },
              ].map((res) => (
                <section
                  key={res.name}
                  className={`rounded-2xl bg-space-900/90 border ${res.border} p-3.5 space-y-2.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-sm font-bold ${res.color}`}>{res.name}</h3>
                    <span className="text-sm font-mono font-bold text-white tabular-nums">
                      +{formatCompact(res.perHour)}/h
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="rounded-xl bg-space-950/80 border border-space-800 py-1.5 px-1">
                      <div className="text-[10px] text-slate-400">Mỗi ngày (24h)</div>
                      <div className="text-xs font-bold text-white tabular-nums">
                        +{formatCompact(res.perHour * 24)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-space-950/80 border border-space-800 py-1.5 px-1">
                      <div className="text-[10px] text-slate-400">Mỗi tuần (7d)</div>
                      <div className="text-xs font-bold text-white tabular-nums">
                        +{formatCompact(res.perHour * 24 * 7)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-space-950/80 border border-space-800 py-1.5 px-1">
                      <div className="text-[10px] text-slate-400">
                        {scope === 'planet' ? 'Đầy kho sau' : 'Tổng kho'}
                      </div>
                      <div className="text-xs font-bold text-cyan-300 tabular-nums truncate">
                        {scope === 'planet'
                          ? formatTimeToFull(res.current, res.cap, res.perHour)
                          : formatCompact(res.cap)}
                      </div>
                    </div>
                  </div>

                  {scope === 'planet' && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 border-t border-space-800 text-[11px]">
                      {res.factors.map((f) => (
                        <div key={f.label} className="flex items-center justify-between gap-1">
                          <span className="text-slate-400 truncate">{f.label}</span>
                          <span
                            className={`font-mono font-semibold shrink-0 ${
                              f.val.startsWith('-')
                                ? 'text-rose-400'
                                : f.val === '0%'
                                  ? 'text-slate-500'
                                  : 'text-emerald-300'
                            }`}
                          >
                            {f.val}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}

              {/* Energy & Tourism Card */}
              <section className="rounded-2xl bg-space-900/90 border border-amber-500/35 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Zap className="w-4 h-4" /> Năng Lượng & Du Lịch Liên Hành Tinh
                  </span>
                  <span className="text-xs font-mono text-white">
                    {formatCompact(scope === 'planet' ? planetProd.energyProduced : empireTotals.energyProduced)} /{' '}
                    {formatCompact(scope === 'planet' ? planetProd.energyUsed : empireTotals.energyUsed)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-space-950/75 border border-space-800 p-2">
                    <div className="text-slate-400">Bonus Năng lượng</div>
                    <div className="text-amber-300 font-bold mt-0.5">
                      Class {pct(cls.energyBonus)} • Kỹ sư {pct(engBonus)} • LF {pct(lfBonuses.energy)} • Booster{' '}
                      {pct(energyBooster)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-space-950/75 border border-space-800 p-2">
                    <div className="text-slate-400">Thu nhập Du lịch / giờ</div>
                    <div className="text-fuchsia-300 font-bold mt-0.5 tabular-nums">
                      +{formatCompact(ecoSummary.tourismPerHour.crystal)} C • +
                      {formatCompact(ecoSummary.tourismPerHour.deuterium)} D • +
                      {formatCompact(ecoSummary.tourismPerHour.darkMatter)} DM
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: ALL ACTIVE MODIFIERS */}
        {subTab === 'bonuses' && (
          <div className="space-y-3">
            {/* Economy & Build Speed */}
            <section className="rounded-2xl bg-space-900/90 border border-space-700 p-3.5 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Pickaxe className="w-3.5 h-3.5" /> Kinh Tế, Xây Dựng & Nghiên Cứu
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <StatRow label="Tốc độ Nghiên cứu" value={pct(techResearchSpeed)} />
                <StatRow
                  label="Tốc độ Xưởng tàu"
                  value={pct(
                    lfBonuses.shipyardSpeed +
                      mechaOverlordShipyard +
                      (mechaSkillActive ? 0.2 : 0) +
                      ecoSummary.allianceSynergies.culturalShipyardSpeedBonus,
                  )}
                />
                <StatRow label="Tốc độ Xây dựng (Skill)" value={pct(humanSkillActive ? 0.25 : 0)} />
                <StatRow label="Hàng đợi xây tối đa" value={`${maxBuildQueue} ô`} />
                <StatRow label="Bonus Khoang hàng" value={pct(cargoBonus)} />
                <StatRow
                  label="Lòng Dân / Hiếu Chiến"
                  value={`${ecoSummary.morale}% / ${ecoSummary.warHeat}`}
                />
              </div>
            </section>

            {/* Combat & Defense */}
            <section className="rounded-2xl bg-space-900/90 border border-space-700 p-3.5 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5" /> Chiến Đấu & Phòng Thủ
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <StatRow
                  label="Tổng Công Hạm đội"
                  value={pct(
                    weaponsLvl * 0.1 + lfBonuses.combat + mechaOverlordAtk + (mechaSkillActive ? 0.15 : 0),
                  )}
                />
                <StatRow label="Tổng Khiên (Tech + LF)" value={pct(shieldLvl * 0.1 + lfBonuses.combat)} />
                <StatRow label="Tổng Giáp (Tech + LF)" value={pct(armourLvl * 0.1 + lfBonuses.combat)} />
                <StatRow label="Tỷ lệ sửa Phòng thủ" value={`${Math.round(defenseRepairRate * 100)}%`} />
                <StatRow
                  label="Học thuyết Phòng thủ"
                  value={
                    raceDefense
                      ? `C:${pct(raceDefense.attackMult - 1)} K:${pct(raceDefense.shieldMult - 1)} G:${pct(raceDefense.hullMult - 1)}`
                      : 'Chuẩn'
                  }
                />
                <StatRow
                  label="Hút Debris khi thắng"
                  value={isOfficerActive(humanPlayer, 'mechaOverlord', now) ? '+10% tức thì' : '0%'}
                />
              </div>
            </section>

            {/* Fleet & Expedition */}
            <section className="rounded-2xl bg-space-900/90 border border-space-700 p-3.5 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                <Rocket className="w-3.5 h-3.5" /> Hạm Đội, Phalanx & Thám Hiểm
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <StatRow label="Số ô Hạm đội tối đa" value={`${maxFleets} hạm đội`} />
                <StatRow label="Số ô Thám hiểm" value={`${maxExpeditions} chuyến`} />
                <StatRow
                  label="Tốc độ bay (Bonus)"
                  value={pct(
                    cls.combatSpeedBonus +
                      lfBonuses.fleetSpeed +
                      (mechaSkillActive ? 0.15 : 0) +
                      getActivePlayerBuffValue(humanPlayer, 'hyperdrive', now),
                  )}
                />
                <StatRow label="Tiết kiệm xăng Deut" value={`-${Math.round(fuelSavings * 100)}%`} />
                <StatRow
                  label="Thưởng Thám hiểm"
                  value={pct(
                    cls.expeditionBonus +
                      lfBonuses.expedition +
                      (kaeleshSkillActive ? 0.5 : 0) +
                      getRaceOfficerBonus(humanPlayer, activePlanet, 'kaeleshOracle', 0.35, now) +
                      ecoSummary.allianceSynergies.culturalExpeditionBonus,
                  )}
                />
                <StatRow
                  label="Phao Hố Đen An Toàn"
                  value={`${humanPlayer.safeExpeditionCharges ?? 0} lượt`}
                />
              </div>
            </section>

            {/* Alliance & Synergy Summary */}
            <section className="rounded-2xl bg-space-900/90 border border-emerald-500/35 p-3.5 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" /> Cộng Hưởng Đồng Minh & Sĩ Quan
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <StatRow
                  label="Bộ Tổng Tham Mưu (5 VIP)"
                  value={fullStaff ? 'Đã kích hoạt (+2% Mỏ)' : 'Chưa đủ 5'}
                />
                <StatRow
                  label="Hội Đồng Liên Tộc (4 Tộc)"
                  value={fullCouncil ? 'Đã kích hoạt (+5% Mỏ, -20% CD)' : 'Chưa đủ 4'}
                />
                <StatRow
                  label="Đối tác Thương Mại"
                  value={`${ecoSummary.tradePartnersCount}/${ecoSummary.maxTradePartners} (${pct(ecoSummary.tradeProdBonus)})`}
                />
                <StatRow
                  label="Đồng minh Liên minh"
                  value={`${ecoSummary.allianceSynergies.allyCount} Bot`}
                />
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: ACTIVE TIMERS */}
        {subTab === 'timers' && (
          <div className="space-y-2">
            {activeTimers.length === 0 ? (
              <div className="rounded-2xl bg-space-900/90 border border-space-700 p-6 text-center text-xs text-slate-400">
                <Flame className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                Hiện chưa có Sĩ Quan VIP, Booster hay hiệu ứng tạm thời nào đang kích hoạt.
              </div>
            ) : (
              activeTimers.map((t, idx) => (
                <div
                  key={`${t.label}-${idx}`}
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${t.accent}`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{t.label}</div>
                    <div className="text-[11px] opacity-80 truncate">{t.detail}</div>
                  </div>
                  <div className="text-xs font-mono font-bold shrink-0 tabular-nums">
                    {formatDurationMs(Math.max(0, t.endsAt - now))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const StatRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl bg-space-950/80 border border-space-800 px-2.5 py-2 flex items-center justify-between gap-2">
    <span className="text-[11px] text-slate-400 truncate">{label}</span>
    <span className="text-[11px] font-mono font-bold text-white shrink-0">{value}</span>
  </div>
);
