import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Crosshair,
  Eye,
  Flame,
  Gavel,
  Gem,
  Handshake,
  Heart,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { LIFEFORMS_CATALOG } from '../data/lifeformsCatalog';
import { SHOP_ITEMS, ShopItemDefinition } from '../data/shopCatalog';
import {
  MAX_ACCEPTED_CONTRACTS,
  ensureEconomyHub,
  getAuctionBidMetalValue,
  getEmpireEconomySummary,
  getExchangePreview,
  getMinNextAuctionBid,
  isTradePartnerEligible,
} from '../engine/economyHub';
import { canAfford } from '../engine/formulas';
import { GameStore } from '../store/useGameStore';
import {
  LifeformRace,
  MercenaryContract,
  QuestProgress,
  ResourceType,
} from '../types/game';
import { ASSET_APP_ICON, getItemAsset } from './assets';
import {
  ARCHETYPE_LABELS_VI,
  formatCompact,
  formatCoords,
  formatDurationMs,
  formatNumber,
} from './format';

type TradeSubTab = 'economy' | 'blackmarket' | 'auction' | 'contracts' | 'quests';

interface TradeEconomyViewProps {
  store: GameStore;
}

const RARITY_STYLES: Record<
  ShopItemDefinition['rarity'],
  { label: string; badge: string; border: string; glow: string }
> = {
  common: {
    label: 'Phổ Thông',
    badge: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
    border: 'border-space-700',
    glow: 'bg-space-950/80',
  },
  rare: {
    label: 'Hiếm',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-400/45',
    border: 'border-sky-500/40',
    glow: 'bg-gradient-to-br from-sky-950/45 via-space-900 to-space-950',
  },
  gold: {
    label: 'Vàng',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/45',
    border: 'border-amber-500/40',
    glow: 'bg-gradient-to-br from-amber-950/40 via-space-900 to-space-950',
  },
  epic: {
    label: 'Sử Thi',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-400/45',
    border: 'border-purple-500/45',
    glow: 'bg-gradient-to-br from-purple-950/45 via-space-900 to-space-950',
  },
  artifact: {
    label: 'Cổ Vật',
    badge: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/55',
    border: 'border-fuchsia-500/55',
    glow: 'bg-gradient-to-br from-fuchsia-950/55 via-space-900 to-amber-950/35',
  },
};

const RESOURCE_META: Record<
  ResourceType,
  { label: string; short: string; textClass: string; bgClass: string; borderClass: string }
> = {
  metal: {
    label: 'Kim Loại',
    short: 'KL',
    textClass: 'text-slate-200',
    bgClass: 'bg-slate-500/15',
    borderClass: 'border-slate-400/40',
  },
  crystal: {
    label: 'Pha Lê',
    short: 'PL',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15',
    borderClass: 'border-sky-400/40',
  },
  deuterium: {
    label: 'Deuterium',
    short: 'Deut',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15',
    borderClass: 'border-emerald-400/40',
  },
};

const CULTURAL_RACES: Array<{
  race: LifeformRace;
  bonusVi: string;
  accent: string;
}> = [
  { race: 'humans', bonusVi: '+4% Tốc độ Nghiên cứu', accent: 'text-sky-300' },
  { race: 'rocktal', bonusVi: '+4% Sản lượng KL & PL', accent: 'text-amber-300' },
  { race: 'mechas', bonusVi: '+5% Tốc độ Xưởng tàu', accent: 'text-rose-300' },
  { race: 'kaelesh', bonusVi: '+8% Thưởng Thám hiểm', accent: 'text-purple-300' },
];

export const TradeEconomyView: React.FC<TradeEconomyViewProps> = ({ store }) => {
  const { state, humanPlayer, activePlanet, now } = store;
  const [subTab, setSubTab] = useState<TradeSubTab>('economy');

  // Black Market resource exchange controls
  const [fromRes, setFromRes] = useState<ResourceType>('metal');
  const [toRes, setToRes] = useState<ResourceType>('crystal');
  const [exchangeAmount, setExchangeAmount] = useState<string>('5000');

  // Auction bid controls
  const [bidMetal, setBidMetal] = useState<string>('0');
  const [bidCrystal, setBidCrystal] = useState<string>('0');
  const [bidDeut, setBidDeut] = useState<string>('0');

  const hub = useMemo(() => {
    if (!state) return null;
    if (state.economyHub) return state.economyHub;
    // Fallback read-only preview if hub has not been ticked yet
    const cloned = structuredClone(state);
    return ensureEconomyHub(cloned, now);
  }, [state, now]);

  const summary = useMemo(() => {
    if (!state || !humanPlayer) return null;
    return getEmpireEconomySummary(state, now, humanPlayer.id);
  }, [state, humanPlayer, now]);

  if (!state || !humanPlayer || !activePlanet || !hub || !summary) return null;

  const readyContractsCount = hub.contracts.filter((c) => c.status === 'completed').length;
  const readyQuestsCount = hub.quests.filter((q) => !q.claimed && q.current >= q.target).length;

  // Derived War Heat penalty display
  const heatFactor = Math.max(0.2, 1 - summary.warHeat * 0.008);
  const peaceTourismFactor = Math.max(0.1, 1 - summary.warHeat * 0.008);
  const tradePenaltyPct = Math.round((1 - heatFactor) * 100);
  const tourismPenaltyPct = Math.round((1 - peaceTourismFactor) * 100);

  // Morale bar color
  const moraleBarClass =
    summary.moraleTier.id === 'prosperous'
      ? 'bg-emerald-400'
      : summary.moraleTier.id === 'stable'
        ? 'bg-sky-400'
        : summary.moraleTier.id === 'unrest'
          ? 'bg-amber-400'
          : 'bg-rose-500';

  const warHeatBarClass =
    summary.warHeat <= 20
      ? 'bg-emerald-400'
      : summary.warHeat <= 55
        ? 'bg-amber-400'
        : 'bg-rose-500';

  // Bots list for Trade Agreements
  const botEntries = Object.values(state.players)
    .filter((p) => p.isBot)
    .map((bot) => {
      const check = isTradePartnerEligible(state, bot.id, humanPlayer.id);
      const isPartner = summary.tradePartnerIds.includes(bot.id);
      return { bot, check, isPartner };
    })
    .sort((a, b) => {
      if (a.isPartner !== b.isPartner) return a.isPartner ? -1 : 1;
      if (a.check.eligible !== b.check.eligible) return a.check.eligible ? -1 : 1;
      return b.check.relation - a.check.relation;
    });

  // Exchange calculations
  const parsedExchangeAmt = Math.max(0, Math.floor(Number(exchangeAmount) || 0));
  const exchangePreview = getExchangePreview(hub.rates, fromRes, toRes, parsedExchangeAmt);
  const availableFromRes = Math.floor(activePlanet.resources[fromRes]);
  const canSubmitExchange =
    fromRes !== toRes &&
    parsedExchangeAmt >= 100 &&
    parsedExchangeAmt <= availableFromRes &&
    exchangePreview > 0;

  const handleSelectFromRes = (res: ResourceType) => {
    setFromRes(res);
    if (res === toRes) {
      const next = (['metal', 'crystal', 'deuterium'] as ResourceType[]).find((r) => r !== res)!;
      setToRes(next);
    }
  };

  const handleSelectToRes = (res: ResourceType) => {
    setToRes(res);
    if (res === fromRes) {
      const next = (['metal', 'crystal', 'deuterium'] as ResourceType[]).find((r) => r !== res)!;
      setFromRes(next);
    }
  };

  const handleSwapExchange = () => {
    setFromRes(toRes);
    setToRes(fromRes);
  };

  // Auction calculations
  const auction = hub.auction;
  const auctionItem = auction ? SHOP_ITEMS[auction.itemId] : null;
  const auctionRarity = auctionItem ? RARITY_STYLES[auctionItem.rarity] : RARITY_STYLES.rare;
  const minNextBid = auction ? getMinNextAuctionBid(auction) : 0;
  const neededBidDelta = auction ? Math.max(0, minNextBid - auction.playerContributed) : 0;
  const bidCost = {
    metal: Math.max(0, Math.floor(Number(bidMetal) || 0)),
    crystal: Math.max(0, Math.floor(Number(bidCrystal) || 0)),
    deuterium: Math.max(0, Math.floor(Number(bidDeut) || 0)),
  };
  const bidValue = getAuctionBidMetalValue(bidCost);
  const canBid =
    Boolean(auction && !auction.resolved && now < auction.endsAt) &&
    bidValue > 0 &&
    (auction?.playerContributed ?? 0) + bidValue >= minNextBid &&
    canAfford(activePlanet.resources, bidCost);

  const fillAuctionBid = (res: ResourceType, mult = 1) => {
    const targetVal = Math.max(500, Math.ceil(neededBidDelta * mult));
    const divisor = res === 'metal' ? 1 : res === 'crystal' ? 1.5 : 3;
    const rawUnits = Math.ceil(targetVal / divisor);
    const capped = Math.min(Math.floor(activePlanet.resources[res]), rawUnits);
    setBidMetal(res === 'metal' ? String(capped) : '0');
    setBidCrystal(res === 'crystal' ? String(capped) : '0');
    setBidDeut(res === 'deuterium' ? String(capped) : '0');
  };

  const handleSubmitBid = () => {
    if (!canBid) return;
    if (store.placeAuctionBid(bidCost)) {
      setBidMetal('0');
      setBidCrystal('0');
      setBidDeut('0');
    }
  };

  // Contracts grouping
  const activeContractsCount = hub.contracts.filter((c) => c.status === 'accepted').length;
  const sortedContracts = [...hub.contracts].sort((a, b) => {
    const order: Record<MercenaryContract['status'], number> = {
      completed: 0,
      accepted: 1,
      available: 2,
      claimed: 3,
    };
    return order[a.status] - order[b.status];
  });

  // Quests grouping
  const dailyQuests = hub.quests.filter((q) => q.scope === 'daily');
  const milestoneQuests = hub.quests.filter((q) => q.scope === 'milestone');

  const SUB_TABS: Array<{
    id: TradeSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'economy', label: 'Kinh tế', icon: TrendingUp },
    { id: 'blackmarket', label: 'Chợ Đen', icon: Store },
    { id: 'auction', label: 'Đấu Giá', icon: Gavel },
    { id: 'contracts', label: 'Làm Thuê', icon: Briefcase, badge: readyContractsCount },
    { id: 'quests', label: 'Nhiệm Vụ', icon: Trophy, badge: readyQuestsCount },
  ];

  const renderQuestCard = (q: QuestProgress) => {
    const pct = Math.min(100, Math.round((q.current / Math.max(1, q.target)) * 100));
    const ready = !q.claimed && q.current >= q.target;
    const rewardItem = q.rewardItemId ? SHOP_ITEMS[q.rewardItemId] : null;
    const rewardRarity = rewardItem ? RARITY_STYLES[rewardItem.rarity] : null;

    return (
      <div
        key={q.id}
        className={`rounded-2xl p-3.5 border transition ${
          ready
            ? 'bg-emerald-950/35 border-emerald-500/50 shadow-sm shadow-emerald-500/10'
            : q.claimed
              ? 'bg-space-950/45 border-space-800/80 opacity-70'
              : 'bg-space-900/80 border-space-700/80'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h4 className="text-sm font-bold text-white">{q.titleVi}</h4>
              {q.claimed && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  Đã nhận
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{q.descriptionVi}</p>
          </div>
          <span className="text-xs font-mono font-bold text-cyan-300 shrink-0">
            {formatNumber(Math.min(q.current, q.target))}/{formatNumber(q.target)}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-2.5 h-2 rounded-full bg-space-950 overflow-hidden border border-space-800">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              q.claimed || ready ? 'bg-emerald-400' : 'bg-cyan-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Rewards & Claim */}
        <div className="mt-3 pt-2.5 border-t border-space-800 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-fuchsia-500/15 border border-fuchsia-400/35 text-fuchsia-200 text-[11px] font-mono font-bold">
              <Gem className="w-3 h-3 text-fuchsia-400" />+{formatCompact(q.rewardDm)} VCT
            </span>
            {rewardItem && rewardRarity && (
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-space-950 border border-space-700 min-w-0">
                <img
                  src={getItemAsset(rewardItem.id)}
                  alt={rewardItem.nameVi}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = ASSET_APP_ICON;
                  }}
                  className="w-5 h-5 rounded object-cover shrink-0"
                />
                <span className="text-[11px] font-semibold text-slate-200 truncate max-w-[155px]">
                  {rewardItem.nameVi}
                </span>
              </div>
            )}
          </div>

          {ready ? (
            <button
              type="button"
              onClick={() => store.claimQuestReward(q.id)}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-space-950 text-xs font-extrabold active:scale-95 transition shrink-0"
            >
              Nhận Thưởng
            </button>
          ) : q.claimed ? (
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">Hoàn tất</span>
          ) : (
            <span className="text-[11px] font-mono text-slate-400 shrink-0">{pct}%</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <div className="rounded-2xl p-3.5 bg-gradient-to-r from-cyan-950/60 via-space-900 to-indigo-950/60 border border-cyan-500/30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-white truncate">
              Trung Tâm Thương Mại & Kinh Tế
            </h2>
            <div className="text-[11px] text-slate-400 truncate">
              Giao dịch tại {activePlanet.coords.isMoon ? '☾ ' : ''}
              <span className="text-slate-200 font-semibold">{activePlanet.name}</span>{' '}
              {formatCoords(activePlanet.coords)}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Lòng Dân</div>
          <div className={`text-xs font-mono font-extrabold ${summary.moraleTier.colorClass}`}>
            {Math.round(summary.morale)}% • {summary.moraleTier.nameVi}
          </div>
        </div>
      </div>

      {/* 5 Sub-Tabs Navigation */}
      <div className="grid grid-cols-5 gap-1 bg-space-900/90 p-1 rounded-2xl border border-space-800">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl gap-1 transition ${
                active
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/45 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <div className="relative">
                <Icon className="w-4 h-4" />
                {t.badge && t.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-emerald-400 text-space-950 text-[9px] font-extrabold flex items-center justify-center">
                    {t.badge}
                  </span>
                ) : null}
              </div>
              <span className="text-[10px] font-bold leading-none truncate max-w-full">
                {t.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ======================================================
          SUB-TAB 1: KINH TẾ & DU LỊCH
         ====================================================== */}
      {subTab === 'economy' && (
        <div className="space-y-3">
          {/* Morale & War Heat Dual Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Public Morale */}
            <div
              className={`rounded-2xl p-3.5 border ${summary.moraleTier.bgClass} ${summary.moraleTier.borderClass} space-y-2.5`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Heart className={`w-4 h-4 ${summary.moraleTier.colorClass}`} />
                  <span className="text-xs font-extrabold uppercase tracking-wide text-white">
                    Lòng Dân
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${summary.moraleTier.bgClass} ${summary.moraleTier.borderClass} ${summary.moraleTier.colorClass}`}
                >
                  {summary.moraleTier.nameVi}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <span className={`text-2xl font-mono font-extrabold ${summary.moraleTier.colorClass}`}>
                  {Math.round(summary.morale)}%
                </span>
                <span className="text-[11px] text-slate-300 font-mono">
                  Mục tiêu: {summary.targetMorale}%
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-space-950/90 overflow-hidden border border-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${moraleBarClass}`}
                  style={{ width: `${Math.max(2, Math.min(100, summary.morale))}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="px-2 py-1 rounded-lg bg-space-950/70 border border-white/5 flex items-center justify-between">
                  <span className="text-slate-400">Sản lượng mỏ</span>
                  <span className={`font-mono font-bold ${summary.moraleTier.colorClass}`}>
                    {summary.moraleTier.prodBonus >= 0 ? '+' : ''}
                    {Math.round(summary.moraleTier.prodBonus * 100)}%
                  </span>
                </div>
                <div className="px-2 py-1 rounded-lg bg-space-950/70 border border-white/5 flex items-center justify-between">
                  <span className="text-slate-400">Du lịch</span>
                  <span className={`font-mono font-bold ${summary.moraleTier.colorClass}`}>
                    ×{summary.moraleTier.tourismMult.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                <span
                  className={`px-2 py-0.5 rounded-md border ${
                    summary.energySurplusOk
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                  }`}
                >
                  {summary.energySurplusOk ? '⚡ Điện đủ (+6)' : '⚡ Thiếu điện (-10/HT)'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border ${
                    summary.foodSurplusOk
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                  }`}
                >
                  {summary.foodSurplusOk ? '🌾 Lương thực đủ (+5)' : '🌾 Thiếu lương thực (-8)'}
                </span>
              </div>
            </div>

            {/* War Heat */}
            <div className="rounded-2xl p-3.5 bg-space-900/85 border border-space-700/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Flame
                    className={`w-4 h-4 ${
                      summary.warHeat <= 20
                        ? 'text-emerald-400'
                        : summary.warHeat <= 55
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  />
                  <span className="text-xs font-extrabold uppercase tracking-wide text-white">
                    Chỉ Số Hiếu Chiến
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    summary.warHeat <= 20
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      : summary.warHeat <= 55
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                  }`}
                >
                  {summary.warHeat <= 20
                    ? 'Hòa Bình'
                    : summary.warHeat <= 55
                      ? 'Căng Thẳng'
                      : 'Chiến Tranh'}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-mono font-extrabold text-white">
                  {Math.round(summary.warHeat)}
                  <span className="text-xs text-slate-400 font-normal">/100</span>
                </span>
                <span className="text-[11px] text-slate-400">Giảm -4/giờ khi hòa bình</span>
              </div>

              <div className="h-2.5 rounded-full bg-space-950 overflow-hidden border border-space-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${warHeatBarClass}`}
                  style={{ width: `${Math.min(100, summary.warHeat)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="px-2 py-1 rounded-lg bg-space-950/75 border border-space-800 flex items-center justify-between">
                  <span className="text-slate-400">Phạt Du lịch</span>
                  <span
                    className={`font-mono font-bold ${
                      tourismPenaltyPct > 0 ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {tourismPenaltyPct > 0 ? `-${tourismPenaltyPct}%` : '0%'}
                  </span>
                </div>
                <div className="px-2 py-1 rounded-lg bg-space-950/75 border border-space-800 flex items-center justify-between">
                  <span className="text-slate-400">Phạt Thương mại</span>
                  <span
                    className={`font-mono font-bold ${
                      tradePenaltyPct > 0 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {tradePenaltyPct > 0 ? `-${tradePenaltyPct}%` : '0%'}
                  </span>
                </div>
              </div>

              <p className="text-[10px] text-slate-400 leading-relaxed">
                Tấn công hành tinh khác làm tăng Hiếu Chiến, giảm doanh thu Du lịch, Thương mại & Lòng Dân. Dùng{' '}
                <strong className="text-cyan-300">Thẻ Đại Lễ Hội</strong> để hạ nhiệt tức thì!
              </p>
            </div>
          </div>

          {/* Interplanetary Tourism Card */}
          <div className="rounded-2xl p-3.5 bg-gradient-to-br from-sky-950/45 via-space-900 to-fuchsia-950/35 border border-sky-500/35 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-200">
                  Du Lịch Liên Hành Tinh (Thu Nhập Thụ Động)
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-300">
                Dân số: {formatCompact(summary.totalLifeformPop)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl p-2.5 bg-space-950/80 border border-sky-500/30 text-center">
                <div className="text-[10px] text-slate-400">Pha Lê / giờ</div>
                <div className="text-sm font-mono font-extrabold text-sky-300 mt-0.5">
                  +{formatCompact(summary.tourismPerHour.crystal)}
                </div>
              </div>
              <div className="rounded-xl p-2.5 bg-space-950/80 border border-emerald-500/30 text-center">
                <div className="text-[10px] text-slate-400">Deuterium / giờ</div>
                <div className="text-sm font-mono font-extrabold text-emerald-300 mt-0.5">
                  +{formatCompact(summary.tourismPerHour.deuterium)}
                </div>
              </div>
              <div className="rounded-xl p-2.5 bg-space-950/80 border border-fuchsia-500/35 text-center">
                <div className="text-[10px] text-slate-400">VCT / giờ</div>
                <div className="text-sm font-mono font-extrabold text-fuchsia-300 mt-0.5">
                  +{formatCompact(summary.tourismPerHour.darkMatter)}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Tự động cộng vào Hành Tinh Chính & kho VCT mỗi giây. Tăng mạnh nhờ Dân số Chủng tộc, Hiệp ước Thương mại (+25%/đối tác), Đồng minh (+20%/đồng minh) và Lòng Dân Hưng Thịnh!
            </p>
          </div>

          {/* 5 Alliance Synergies Summary Card */}
          <div className="rounded-2xl p-3.5 bg-space-900/85 border border-indigo-500/35 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-200 truncate">
                  5 Quyền Lợi Đồng Minh (Alliance Synergies)
                </span>
              </div>
              {summary.allianceSynergies.inAlliance ? (
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold shrink-0">
                  [{summary.allianceSynergies.allianceTag}] • {summary.allianceSynergies.allyCount} Đồng minh
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-space-800 text-slate-400 text-[10px] font-semibold shrink-0">
                  Chưa có Liên minh
                </span>
              )}
            </div>

            <div className="space-y-2 text-xs">
              {/* 1. Cultural Exchange */}
              <div className="p-2.5 rounded-xl bg-space-950/75 border border-space-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">
                    1. Giao Lưu Văn Hóa (Theo Chủng tộc đồng minh)
                  </span>
                  <span className="text-[10px] font-mono text-indigo-300">
                    {summary.allianceSynergies.distinctAllyRaces.length}/4 tộc
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CULTURAL_RACES.map((cr) => {
                    const active = summary.allianceSynergies.distinctAllyRaces.includes(cr.race);
                    return (
                      <div
                        key={cr.race}
                        className={`px-2 py-1 rounded-lg border text-[10px] flex items-center justify-between gap-1 ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : 'bg-space-900/80 border-space-800 text-slate-500'
                        }`}
                      >
                        <span className={`font-bold ${active ? cr.accent : 'text-slate-400'}`}>
                          {LIFEFORMS_CATALOG[cr.race].nameVi}
                        </span>
                        <span className="truncate">{cr.bonusVi}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2..5 Synergies */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <SynergyRow
                  title="2. Mạng Lưới Nghiên Cứu"
                  active={summary.allianceSynergies.researchTimeReduction > 0}
                  value={
                    summary.allianceSynergies.researchTimeReduction > 0
                      ? `-${Math.round(summary.allianceSynergies.researchTimeReduction * 100)}% thời gian`
                      : '-4%/đồng minh (tối đa -20%)'
                  }
                />
                <SynergyRow
                  title="3. Tiếp Nhiên Liệu Đồng Minh"
                  active={summary.allianceSynergies.fuelReduction > 0}
                  value={
                    summary.allianceSynergies.fuelReduction > 0
                      ? '-15% Deut • +25% tốc độ ACS'
                      : 'Cần ≥1 đồng minh AI'
                  }
                />
                <SynergyRow
                  title="4. Chia Sẻ Tình Báo"
                  active={summary.allianceSynergies.sharedIntelActive}
                  value={
                    summary.allianceSynergies.sharedIntelActive
                      ? `+${summary.allianceSynergies.espionageLevelBonus} cấp Do thám`
                      : 'Cần ≥1 đồng minh AI'
                  }
                />
                <SynergyRow
                  title="5. Hợp Đồng Đồng Minh"
                  active={summary.allianceSynergies.allyContractRewardBonus > 0}
                  value={
                    summary.allianceSynergies.allyContractRewardBonus > 0
                      ? '+25% thưởng Làm thuê'
                      : 'Cần ≥1 đồng minh AI'
                  }
                />
              </div>
            </div>
          </div>

          {/* Trade Agreements List */}
          <div className="rounded-2xl p-3.5 bg-space-900/85 border border-space-700/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Handshake className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                  Hiệp Ước Thương Mại ({summary.tradePartnersCount}/{summary.maxTradePartners})
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-mono font-bold">
                +{(summary.tradeProdBonus * 100).toFixed(1)}% M/C/D
              </span>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Ký Hiệp ước với đế chế AI có NAP, cùng Liên minh (+6%) hoặc quan hệ ≥ +20 (+4%), cộng dồn tối đa +25% sản lượng toàn đế chế.
              {summary.rawTradeProdBonus > summary.tradeProdBonus + 0.001 && (
                <span className="text-amber-300">
                  {' '}
                  (Gốc +{(summary.rawTradeProdBonus * 100).toFixed(0)}%, đang bị giảm do Hiếu Chiến!)
                </span>
              )}
            </p>

            <div className="space-y-2">
              {botEntries.map(({ bot, check, isPartner }) => {
                const arch = bot.botArchetype ? ARCHETYPE_LABELS_VI[bot.botArchetype] : null;
                const boostLabel = check.isAlly ? '+6% M/C/D' : '+4% M/C/D';
                const atLimit = !isPartner && summary.tradePartnersCount >= summary.maxTradePartners;

                return (
                  <div
                    key={bot.id}
                    className={`rounded-xl p-2.5 border flex items-center justify-between gap-2.5 ${
                      isPartner
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : check.eligible
                          ? 'bg-space-950/75 border-space-700'
                          : 'bg-space-950/45 border-space-800/80 opacity-75'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-white truncate">{bot.name}</span>
                        {arch && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${arch.badge}`}
                          >
                            {arch.name}
                          </span>
                        )}
                        {check.isAlly && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[9px] font-bold">
                            Đồng minh
                          </span>
                        )}
                        {check.hasNap && !check.isAlly && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-[9px] font-bold">
                            NAP
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>
                          Quan hệ:{' '}
                          <strong
                            className={
                              check.relation >= 20
                                ? 'text-emerald-300'
                                : check.relation <= -20
                                  ? 'text-rose-300'
                                  : 'text-slate-200'
                            }
                          >
                            {check.relation >= 0 ? `+${check.relation}` : check.relation}
                          </strong>
                        </span>
                        {check.eligible ? (
                          <span className="text-emerald-300 font-semibold">{boostLabel}</span>
                        ) : (
                          <span className="text-slate-500">{check.reason}</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!isPartner && (!check.eligible || atLimit)}
                      onClick={() => store.toggleTradeAgreement(bot.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 transition ${
                        isPartner
                          ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200'
                          : check.eligible && !atLimit
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-space-950 active:scale-95'
                            : 'bg-space-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {isPartner ? 'Hủy' : atLimit ? 'Đủ 5/5' : 'Ký kết'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          SUB-TAB 2: CHỢ ĐEN (BLACK MARKET & RESOURCE EXCHANGE)
         ====================================================== */}
      {subTab === 'blackmarket' && (
        <div className="space-y-3">
          {/* Live Fluctuating Exchange Rates & Quick Converter */}
          <div className="rounded-2xl p-3.5 bg-space-900/90 border border-cyan-500/35 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-200">
                  Sàn Quy Đổi Tài Nguyên (Phí môi giới 4%)
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 shrink-0">
                <RefreshCw className="w-3 h-3 text-cyan-400" />
                {formatDurationMs(Math.max(0, hub.rates.nextRefreshAt - now))}
              </span>
            </div>

            {/* Live Rate Chips */}
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl py-1.5 px-2 bg-space-950/80 border border-space-800">
                <div className="text-[10px] text-slate-400">KL : PL</div>
                <div className="text-xs font-mono font-bold text-sky-300">
                  {hub.rates.metalToCrystal.toFixed(2)} : 1
                </div>
              </div>
              <div className="rounded-xl py-1.5 px-2 bg-space-950/80 border border-space-800">
                <div className="text-[10px] text-slate-400">KL : Deut</div>
                <div className="text-xs font-mono font-bold text-emerald-300">
                  {hub.rates.metalToDeuterium.toFixed(2)} : 1
                </div>
              </div>
              <div className="rounded-xl py-1.5 px-2 bg-space-950/80 border border-space-800">
                <div className="text-[10px] text-slate-400">PL : Deut</div>
                <div className="text-xs font-mono font-bold text-amber-300">
                  {hub.rates.crystalToDeuterium.toFixed(2)} : 1
                </div>
              </div>
            </div>

            {/* From / To selectors */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-400">Bán ra</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['metal', 'crystal', 'deuterium'] as ResourceType[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleSelectFromRes(r)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold border transition ${
                        fromRes === r
                          ? `${RESOURCE_META[r].bgClass} ${RESOURCE_META[r].borderClass} ${RESOURCE_META[r].textClass}`
                          : 'bg-space-950 border-space-800 text-slate-400'
                      }`}
                    >
                      {RESOURCE_META[r].short}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSwapExchange}
                className="p-2 rounded-xl bg-space-800 hover:bg-space-700 border border-space-600 text-cyan-300"
                title="Đảo chiều"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-400">Nhận về</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['metal', 'crystal', 'deuterium'] as ResourceType[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleSelectToRes(r)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold border transition ${
                        toRes === r
                          ? `${RESOURCE_META[r].bgClass} ${RESOURCE_META[r].borderClass} ${RESOURCE_META[r].textClass}`
                          : 'bg-space-950 border-space-800 text-slate-400'
                      }`}
                    >
                      {RESOURCE_META[r].short}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Amount input + Quick presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  Kho {RESOURCE_META[fromRes].label}:{' '}
                  <strong className={RESOURCE_META[fromRes].textClass}>
                    {formatNumber(availableFromRes)}
                  </strong>
                </span>
                <div className="flex items-center gap-1">
                  {[0.25, 0.5, 1].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setExchangeAmount(String(Math.floor(availableFromRes * pct)))}
                      className="px-2 py-0.5 rounded-md bg-space-800 hover:bg-space-700 text-cyan-300 text-[10px] font-bold"
                    >
                      {pct === 1 ? 'Tối đa' : `${Math.round(pct * 100)}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={exchangeAmount}
                  onChange={(e) => setExchangeAmount(e.target.value)}
                  className="flex-1 bg-space-950 border border-space-700 rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                  placeholder="Số lượng..."
                />
                <button
                  type="button"
                  disabled={!canSubmitExchange}
                  onClick={() => store.exchangeResources(fromRes, toRes, parsedExchangeAmt)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold shrink-0 transition ${
                    canSubmitExchange
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-space-950 active:scale-95'
                      : 'bg-space-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  Quy Đổi
                </button>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-space-950/75 border border-space-800 text-xs">
                <span className="text-slate-400">Nhận dự kiến:</span>
                <span className={`font-mono font-extrabold ${RESOURCE_META[toRes].textClass}`}>
                  +{formatNumber(exchangePreview)} {RESOURCE_META[toRes].label}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Rotating Black Market Deals */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5" />
                Hàng Hiếm Chợ Đen (Mua bằng M/C/D)
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                <Clock className="w-3 h-3 text-amber-400" />
                Làm mới: {formatDurationMs(Math.max(0, hub.blackMarketRefreshAt - now))}
              </span>
            </div>

            <div className="space-y-2.5">
              {hub.blackMarket.map((offer) => {
                const item = SHOP_ITEMS[offer.itemId];
                if (!item) return null;
                const rarity = RARITY_STYLES[item.rarity];
                const stockLeft = Math.max(0, offer.stock - offer.purchased);
                const affordable = canAfford(activePlanet.resources, offer.cost);
                const canBuy = stockLeft > 0 && affordable;

                return (
                  <div
                    key={offer.id}
                    className={`rounded-2xl p-3.5 border ${rarity.glow} ${rarity.border} space-y-2.5`}
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={getItemAsset(item.id)}
                        alt={item.nameVi}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = ASSET_APP_ICON;
                        }}
                        className={`w-14 h-14 rounded-xl object-cover shrink-0 border bg-space-950 ${rarity.border}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${rarity.badge}`}
                          >
                            {rarity.label}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                              stockLeft > 0
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-500/35'
                            }`}
                          >
                            Còn {stockLeft}/{offer.stock}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white mt-1">{item.nameVi}</h4>
                        <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                          {item.effectShortVi}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span
                          className={
                            activePlanet.resources.metal >= offer.cost.metal
                              ? 'text-slate-200'
                              : 'text-rose-400'
                          }
                        >
                          {formatCompact(offer.cost.metal)} KL
                        </span>
                        <span
                          className={
                            activePlanet.resources.crystal >= offer.cost.crystal
                              ? 'text-sky-300'
                              : 'text-rose-400'
                          }
                        >
                          {formatCompact(offer.cost.crystal)} PL
                        </span>
                        <span
                          className={
                            activePlanet.resources.deuterium >= offer.cost.deuterium
                              ? 'text-emerald-300'
                              : 'text-rose-400'
                          }
                        >
                          {formatCompact(offer.cost.deuterium)} D
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => store.buyBlackMarketOffer(offer.id)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                          canBuy
                            ? 'bg-amber-400 hover:bg-amber-300 text-space-950 active:scale-95'
                            : 'bg-space-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {stockLeft <= 0 ? 'Hết hàng' : 'Mua Ngay'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          SUB-TAB 3: ĐẤU GIÁ (AUCTIONEER)
         ====================================================== */}
      {subTab === 'auction' && (
        <div className="space-y-3">
          {!auction || !auctionItem ? (
            <div className="rounded-2xl p-6 bg-space-900 border border-space-800 text-center text-xs text-slate-400">
              Đang chuẩn bị phiên Đấu Giá tiếp theo...
            </div>
          ) : (
            <div
              className={`rounded-2xl p-4 border ${auctionRarity.glow} ${auctionRarity.border} space-y-3.5`}
            >
              {/* Live Header */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <Gavel className="w-4 h-4" />
                  Đấu Giá Thiên Hà Trực Tiếp
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-space-950/90 border border-amber-400/40 text-amber-300 text-xs font-mono font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDurationMs(Math.max(0, auction.endsAt - now))}
                </span>
              </div>

              {/* Item Showcase */}
              <div className="flex items-start gap-3.5">
                <img
                  src={getItemAsset(auctionItem.id)}
                  alt={auctionItem.nameVi}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = ASSET_APP_ICON;
                  }}
                  className={`w-20 h-20 rounded-2xl object-cover shrink-0 border-2 bg-space-950 shadow-lg ${auctionRarity.border}`}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${auctionRarity.badge}`}
                  >
                    {auctionRarity.label}
                  </span>
                  <h3 className="text-base font-extrabold text-white leading-snug">
                    {auctionItem.nameVi}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {auctionItem.descriptionVi}
                  </p>
                </div>
              </div>

              {/* Current Bid & Highest Bidder */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl p-3 bg-space-950/85 border border-space-800">
                  <div className="text-[10px] uppercase text-slate-400">Giá dẫn đầu hiện tại</div>
                  <div className="text-lg font-mono font-extrabold text-amber-300 mt-0.5">
                    {formatNumber(auction.currentBid)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Đặt tối thiểu: {formatNumber(minNextBid)}
                  </div>
                </div>
                <div className="rounded-xl p-3 bg-space-950/85 border border-space-800">
                  <div className="text-[10px] uppercase text-slate-400">Người dẫn đầu</div>
                  <div
                    className={`text-sm font-extrabold mt-1 truncate ${
                      auction.highestBidderId === humanPlayer.id
                        ? 'text-emerald-300'
                        : auction.highestBidderName
                          ? 'text-rose-300'
                          : 'text-slate-400'
                    }`}
                  >
                    {auction.highestBidderId === humanPlayer.id
                      ? `★ Bạn (${humanPlayer.name})`
                      : auction.highestBidderName ?? 'Chưa có ai đặt giá'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                    Bạn đã góp: {formatNumber(auction.playerContributed)}
                  </div>
                </div>
              </div>

              {/* Quick Bid Controls */}
              <div className="rounded-xl p-3 bg-space-950/80 border border-space-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-200">
                    Đặt giá bằng M/C/D (1 KL = 1 • 1 PL = 1.5 • 1 Deut = 3)
                  </span>
                  <span className="text-[10px] font-mono text-amber-300">
                    Cần thêm ≥ {formatNumber(neededBidDelta)}
                  </span>
                </div>

                {/* 1-tap Quick Fill Buttons */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => fillAuctionBid('metal', 1)}
                    className="py-1.5 px-2 rounded-lg bg-space-800 hover:bg-space-700 border border-space-600 text-slate-200 text-[10px] font-bold"
                  >
                    Min KL
                  </button>
                  <button
                    type="button"
                    onClick={() => fillAuctionBid('crystal', 1)}
                    className="py-1.5 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-200 text-[10px] font-bold"
                  >
                    Min PL
                  </button>
                  <button
                    type="button"
                    onClick={() => fillAuctionBid('deuterium', 1)}
                    className="py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-[10px] font-bold"
                  >
                    Min Deut
                  </button>
                  <button
                    type="button"
                    onClick={() => fillAuctionBid('metal', 1.15)}
                    className="py-1.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-[10px] font-bold"
                  >
                    +15% KL
                  </button>
                </div>

                {/* M/C/D Inputs */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">
                      KL ({formatCompact(activePlanet.resources.metal)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bidMetal}
                      onChange={(e) => setBidMetal(e.target.value)}
                      className="w-full bg-space-900 border border-space-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-sky-300 block mb-1">
                      PL ({formatCompact(activePlanet.resources.crystal)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bidCrystal}
                      onChange={(e) => setBidCrystal(e.target.value)}
                      className="w-full bg-space-900 border border-space-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-emerald-300 block mb-1">
                      Deut ({formatCompact(activePlanet.resources.deuterium)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bidDeut}
                      onChange={(e) => setBidDeut(e.target.value)}
                      className="w-full bg-space-900 border border-space-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="text-xs text-slate-300">
                    Giá trị cộng thêm:{' '}
                    <strong className="font-mono text-amber-300">+{formatNumber(bidValue)}</strong>
                    <span className="text-[11px] text-slate-400">
                      {' '}
                      (Tổng: {formatNumber(auction.playerContributed + bidValue)})
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!canBid}
                    onClick={handleSubmitBid}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold shrink-0 transition ${
                      canBid
                        ? 'bg-amber-400 hover:bg-amber-300 text-space-950 active:scale-95'
                        : 'bg-space-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Đặt Giá
                  </button>
                </div>
              </div>

              <p className="text-[10px] text-slate-400 leading-relaxed">
                Lưu ý kiểu OGame cổ điển: tài nguyên đã bỏ thầu không hoàn lại nếu bị Bot vượt giá. Khi hết giờ, người dẫn đầu nhận ngay vật phẩm vào Túi Đồ!
              </p>
            </div>
          )}
        </div>
      )}

      {/* ======================================================
          SUB-TAB 4: LÀM THUÊ (MERCENARY CONTRACTS)
         ====================================================== */}
      {subTab === 'contracts' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1 flex-wrap gap-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
              Hợp Đồng Đang Nhận: {activeContractsCount}/{MAX_ACCEPTED_CONTRACTS}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
              <Clock className="w-3 h-3 text-cyan-400" />
              Làm mới: {formatDurationMs(Math.max(0, hub.contractsRefreshAt - now))}
            </span>
          </div>

          {summary.allianceSynergies.allyContractRewardBonus > 0 && (
            <div className="rounded-xl px-3 py-2 bg-indigo-500/15 border border-indigo-400/40 text-indigo-200 text-[11px] font-semibold flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              Quyền Lợi Đồng Minh đang kích hoạt: +25% toàn bộ VCT & tài nguyên thưởng hợp đồng!
            </div>
          )}

          <div className="space-y-2.5">
            {sortedContracts.map((c) => {
              const rewardItem = c.rewardItemId ? SHOP_ITEMS[c.rewardItemId] : null;
              const isDeliver = c.kind === 'deliver_resources';
              const canDeliver =
                isDeliver &&
                (c.status === 'accepted' || c.status === 'available') &&
                Boolean(c.requiredResources && canAfford(activePlanet.resources, c.requiredResources));

              const kindMeta =
                c.kind === 'deliver_resources'
                  ? { label: 'Tiếp Tế', icon: Package, color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' }
                  : c.kind === 'espionage_target'
                    ? { label: 'Do Thám', icon: Eye, color: 'text-sky-300 bg-sky-500/15 border-sky-500/35' }
                    : { label: 'Đột Kích', icon: Crosshair, color: 'text-rose-300 bg-rose-500/15 border-rose-500/35' };
              const KindIcon = kindMeta.icon;

              const statusBadge =
                c.status === 'completed'
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : c.status === 'accepted'
                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                    : c.status === 'claimed'
                      ? 'bg-space-800 border-space-700 text-slate-400'
                      : 'bg-space-800 border-space-700 text-cyan-300';

              const statusText =
                c.status === 'completed'
                  ? 'Sẵn sàng nhận thưởng'
                  : c.status === 'accepted'
                    ? 'Đang thực hiện'
                    : c.status === 'claimed'
                      ? 'Đã hoàn tất'
                      : 'Khả dụng';

              return (
                <div
                  key={c.id}
                  className={`rounded-2xl p-3.5 border space-y-2.5 ${
                    c.status === 'completed'
                      ? 'bg-emerald-950/35 border-emerald-500/50'
                      : c.status === 'claimed'
                        ? 'bg-space-950/45 border-space-800 opacity-65'
                        : 'bg-space-900/85 border-space-700/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${kindMeta.color}`}
                        >
                          <KindIcon className="w-3 h-3" />
                          {kindMeta.label}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${statusBadge}`}>
                          {statusText}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mt-1.5">{c.titleVi}</h4>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        {c.descriptionVi}
                      </p>
                      <div className="text-[10px] text-slate-400 mt-1">
                        Bên thuê: <strong className="text-slate-200">{c.issuerBotName}</strong> (+10 quan hệ khi hoàn thành)
                      </div>
                    </div>
                  </div>

                  {/* Requirement box */}
                  {isDeliver && c.requiredResources && (
                    <div className="px-3 py-2 rounded-xl bg-space-950/80 border border-space-800 text-[11px] flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-slate-400">Yêu cầu giao:</span>
                      <div className="flex items-center gap-2 font-mono font-bold">
                        <span
                          className={
                            activePlanet.resources.metal >= c.requiredResources.metal
                              ? 'text-slate-200'
                              : 'text-rose-400'
                          }
                        >
                          {formatCompact(c.requiredResources.metal)} KL
                        </span>
                        <span
                          className={
                            activePlanet.resources.crystal >= c.requiredResources.crystal
                              ? 'text-sky-300'
                              : 'text-rose-400'
                          }
                        >
                          {formatCompact(c.requiredResources.crystal)} PL
                        </span>
                        <span
                          className={
                            activePlanet.resources.deuterium >= c.requiredResources.deuterium
                              ? 'text-emerald-300'
                              : 'text-rose-400'
                          }
                        >
                          {formatCompact(c.requiredResources.deuterium)} D
                        </span>
                      </div>
                    </div>
                  )}

                  {!isDeliver && c.targetCoords && (
                    <div className="px-3 py-1.5 rounded-xl bg-space-950/80 border border-space-800 text-[11px] flex items-center justify-between">
                      <span className="text-slate-400">Tọa độ mục tiêu:</span>
                      <span className="font-mono font-bold text-amber-300">
                        {formatCoords(c.targetCoords)}
                      </span>
                    </div>
                  )}

                  {/* Rewards & Actions */}
                  <div className="pt-2.5 border-t border-space-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-fuchsia-500/15 border border-fuchsia-400/35 text-fuchsia-200 text-[11px] font-mono font-bold">
                        <Gem className="w-3 h-3 text-fuchsia-400" />+{formatCompact(c.rewardDm)} VCT
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-space-950 border border-space-700 text-[10px] font-mono text-slate-300">
                        +{formatCompact(c.rewardResources.metal)}M / +{formatCompact(c.rewardResources.crystal)}C / +{formatCompact(c.rewardResources.deuterium)}D
                      </span>
                      {rewardItem && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-space-950 border border-space-700 text-[10px] text-cyan-200 font-semibold">
                          <img
                            src={getItemAsset(rewardItem.id)}
                            alt={rewardItem.nameVi}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = ASSET_APP_ICON;
                            }}
                            className="w-4 h-4 rounded object-cover"
                          />
                          <span className="truncate max-w-[120px]">{rewardItem.nameVi}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {c.status === 'available' && (
                        <>
                          <button
                            type="button"
                            onClick={() => store.acceptContract(c.id)}
                            className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-space-950 text-xs font-extrabold active:scale-95 transition"
                          >
                            Nhận HĐ
                          </button>
                          {isDeliver && (
                            <button
                              type="button"
                              disabled={!canDeliver}
                              onClick={() => store.completeDeliverContract(c.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                                canDeliver
                                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200'
                                  : 'bg-space-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              Giao ngay
                            </button>
                          )}
                        </>
                      )}

                      {c.status === 'accepted' && isDeliver && (
                        <button
                          type="button"
                          disabled={!canDeliver}
                          onClick={() => store.completeDeliverContract(c.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                            canDeliver
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-space-950 active:scale-95'
                              : 'bg-space-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Giao Hàng
                        </button>
                      )}

                      {c.status === 'accepted' && !isDeliver && (
                        <span className="text-[11px] font-semibold text-amber-300">
                          Cử hạm đội tới mục tiêu
                        </span>
                      )}

                      {c.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => store.claimContractReward(c.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-space-950 text-xs font-extrabold active:scale-95 transition"
                        >
                          Nhận Thưởng
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================
          SUB-TAB 5: NHIỆM VỤ (QUESTS & MILESTONES)
         ====================================================== */}
      {subTab === 'quests' && (
        <div className="space-y-4">
          {/* Daily Quests */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                Nhiệm Vụ Hàng Ngày
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                <Clock className="w-3 h-3 text-cyan-400" />
                Reset: {formatDurationMs(Math.max(0, hub.dailyQuestsResetAt - now))}
              </span>
            </div>
            <div className="space-y-2.5">{dailyQuests.map(renderQuestCard)}</div>
          </div>

          {/* Milestone Achievements */}
          <div className="space-y-2.5 pt-2 border-t border-space-800">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Thành Tựu Cột Mốc Đế Chế
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {milestoneQuests.filter((q) => q.claimed).length}/{milestoneQuests.length}
              </span>
            </div>
            <div className="space-y-2.5">{milestoneQuests.map(renderQuestCard)}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const SynergyRow: React.FC<{ title: string; active: boolean; value: string }> = ({
  title,
  active,
  value,
}) => (
  <div
    className={`p-2.5 rounded-xl border flex flex-col gap-0.5 ${
      active
        ? 'bg-emerald-500/10 border-emerald-500/40'
        : 'bg-space-950/70 border-space-800'
    }`}
  >
    <div className="flex items-center justify-between gap-1">
      <span className="text-[11px] font-bold text-slate-200">{title}</span>
      {active ? (
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      ) : (
        <span className="w-2 h-2 rounded-full bg-space-700 shrink-0" />
      )}
    </div>
    <span className={`text-[10px] font-semibold ${active ? 'text-emerald-300' : 'text-slate-500'}`}>
      {value}
    </span>
  </div>
);
