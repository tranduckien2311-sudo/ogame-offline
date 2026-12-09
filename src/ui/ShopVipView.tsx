import React, { useEffect, useState } from 'react';
import {
  Backpack,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Gem,
  Gift,
  Moon,
  PlusCircle,
  ShoppingBag,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_OFFICER_IDS,
  OFFICERS,
  RACE_OFFICER_IDS,
  SHOP_ITEMS,
  ShopItemDefinition,
} from '../data/shopCatalog';
import { LIFEFORMS_CATALOG } from '../data/lifeformsCatalog';
import { OfficerId, ShopItemId } from '../types/game';
import {
  DAILY_COOLDOWN_MS,
  DAILY_DARK_MATTER_REWARD,
  getPlayerDarkMatter,
  hasFullCommandStaff,
  hasFullRaceCouncil,
  hasRaceOfficerSynergy,
  isOfficerActive,
} from '../engine/shop';
import { GameStore } from '../store/useGameStore';
import { ASSET_APP_ICON, getItemAsset, getOfficerAsset } from './assets';
import { formatCompact, formatCoords, formatDurationMs } from './format';

type ShopTab = 'officers' | 'shop' | 'inventory';

interface ShopVipViewProps {
  store: GameStore;
  onClose: () => void;
}

function formatRemainingDaysOrTime(remainingMs: number): string {
  if (remainingMs <= 0) return 'Hết hạn';
  const days = Math.floor(remainingMs / 86_400_000);
  const hours = Math.floor((remainingMs % 86_400_000) / 3_600_000);
  if (days >= 1) return `${days} ngày ${hours}g`;
  return formatDurationMs(remainingMs);
}

const STAT_LABELS_VI: Record<'metal' | 'crystal' | 'deuterium' | 'energy', string> = {
  metal: 'Kim Loại',
  crystal: 'Pha Lê',
  deuterium: 'Deuterium',
  energy: 'Năng Lượng',
};

const RARITY_BADGE_MAP: Record<
  ShopItemDefinition['rarity'],
  { label: string; badge: string; cardBg: string; border: string }
> = {
  common: {
    label: 'Phổ Thông',
    badge: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
    cardBg: 'bg-space-950/80',
    border: 'border-space-700/80',
  },
  rare: {
    label: 'Hiếm',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-400/45',
    cardBg: 'bg-gradient-to-br from-sky-950/45 via-space-900 to-space-950',
    border: 'border-sky-500/40',
  },
  gold: {
    label: 'Vàng',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/45',
    cardBg: 'bg-space-950/80',
    border: 'border-amber-500/35',
  },
  epic: {
    label: 'Sử Thi',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-400/45',
    cardBg: 'bg-gradient-to-br from-indigo-950/70 via-space-900 to-space-950',
    border: 'border-purple-500/45',
  },
  artifact: {
    label: 'Cổ Vật',
    badge: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/55',
    cardBg: 'bg-gradient-to-br from-fuchsia-950/60 via-space-900 to-amber-950/35',
    border: 'border-fuchsia-500/55',
  },
};

const BUFF_KIND_LABELS_VI: Record<
  'fleet_slots' | 'expedition_slots' | 'hyperdrive' | 'lifeform_growth',
  string
> = {
  fleet_slots: '+2 Ô Hạm Đội',
  expedition_slots: '+1 Ô Thám Hiểm',
  hyperdrive: 'Quá Tải Siêu Động Cơ (-30%)',
  lifeform_growth: 'Huyết Thanh Chủng Tộc (+50%)',
};

export const ShopVipView: React.FC<ShopVipViewProps> = ({ store, onClose }) => {
  const [tab, setTab] = useState<ShopTab>('officers');
  const { humanPlayer, activePlanet, now } = store;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!humanPlayer || !activePlanet) return null;

  const dmBalance = getPlayerDarkMatter(humanPlayer);
  const activeCoreOfficerCount = ALL_OFFICER_IDS.filter((id) =>
    isOfficerActive(humanPlayer, id, now)
  ).length;
  const activeRaceOfficerCount = RACE_OFFICER_IDS.filter((id) =>
    isOfficerActive(humanPlayer, id, now)
  ).length;
  const totalActiveOfficers = activeCoreOfficerCount + activeRaceOfficerCount;
  const fullStaff = hasFullCommandStaff(humanPlayer, now);
  const fullRaceCouncil = hasFullRaceCouncil(humanPlayer, now);

  const inventoryEntries = (Object.keys(SHOP_ITEMS) as ShopItemId[])
    .map((id) => ({ item: SHOP_ITEMS[id], count: humanPlayer.inventory?.[id] ?? 0 }))
    .filter((entry) => entry.count > 0);
  const totalInventoryItems = inventoryEntries.reduce((acc, e) => acc + e.count, 0);

  const activeBoosters = (activePlanet.activeBoosters ?? []).filter((b) => b.expiresAt > now);
  const activeEmpireBuffs = (humanPlayer.activeBuffs ?? []).filter((b) => b.expiresAt > now);
  const safeExpCharges = humanPlayer.safeExpeditionCharges ?? 0;
  const emergencyShieldRem = Math.max(0, (activePlanet.emergencyShieldUntil ?? 0) - now);
  const truceRem = Math.max(0, (activePlanet.truceUntil ?? 0) - now);

  const lastDaily = humanPlayer.lastDailyClaimAt ?? 0;
  const dailyNextAt = lastDaily > 0 ? lastDaily + DAILY_COOLDOWN_MS : 0;
  const dailyReady = dailyNextAt <= now;

  const tacticalItems = Object.values(SHOP_ITEMS).filter((i) => i.category === 'tactical');
  const expeditionItems = Object.values(SHOP_ITEMS).filter((i) => i.category === 'expedition');
  const specialItems = Object.values(SHOP_ITEMS).filter((i) => i.category === 'special');
  const boosterItems = Object.values(SHOP_ITEMS).filter((i) => i.category === 'booster');
  const speedupItems = Object.values(SHOP_ITEMS).filter((i) => i.category === 'speedup');
  const planetItems = Object.values(SHOP_ITEMS).filter((i) => i.category === 'planet');

  const renderShopCard = (item: (typeof SHOP_ITEMS)[ShopItemId]) => {
    const owned = humanPlayer.inventory?.[item.id] ?? 0;
    const canAffordDm = dmBalance >= item.costDm;
    const rarity = RARITY_BADGE_MAP[item.rarity];

    return (
      <div
        key={item.id}
        className={`rounded-2xl p-3.5 border ${rarity.cardBg} ${rarity.border}`}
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
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-space-900/90 text-cyan-200 border border-space-700">
                {item.id === 'moons_item' ? (
                  <Moon className="w-3 h-3 text-indigo-300" />
                ) : item.category === 'speedup' ? (
                  <Flame className="w-3 h-3 text-amber-300" />
                ) : (
                  <Zap className="w-3 h-3 text-cyan-300" />
                )}
                {item.effectShortVi}
              </span>
              {owned > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">
                  Đang có: {owned}
                </span>
              )}
            </div>
            <h4 className="font-bold text-sm text-white mt-1.5">{item.nameVi}</h4>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{item.descriptionVi}</p>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-fuchsia-300">
            <Gem className="w-3.5 h-3.5 text-fuchsia-400" />
            {item.costDm.toLocaleString('vi-VN')} VCT
          </span>

          <div className="flex items-center gap-1.5">
            {owned > 0 && (
              <button
                type="button"
                onClick={() => store.activateShopItem(item.id)}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold transition"
              >
                Kích Hoạt
              </button>
            )}
            <button
              type="button"
              disabled={!canAffordDm}
              onClick={() => store.buyShopItem(item.id, 1)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                canAffordDm
                  ? 'bg-fuchsia-500 hover:bg-fuchsia-400 text-space-950 active:scale-95'
                  : 'bg-space-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              Mua (1)
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col bg-space-900 border-t sm:border border-fuchsia-500/35 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 pb-3 border-b border-space-800 bg-gradient-to-r from-fuchsia-950/60 via-space-900 to-indigo-950/60">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/40 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  Sĩ Quan VIP & Cửa Hàng Vật Phẩm
                </h2>
                <div className="text-[11px] text-slate-400 truncate">
                  Đang chọn: {activePlanet.coords.isMoon ? '☾ ' : ''}
                  {activePlanet.name} {formatCoords(activePlanet.coords)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/45 text-fuchsia-200 text-xs font-mono font-bold">
                <Gem className="w-3.5 h-3.5 text-fuchsia-400" />
                {formatCompact(dmBalance)}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl bg-space-800 text-slate-300 hover:text-white"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3 Tabs */}
          <div className="grid grid-cols-3 gap-1.5 mt-3 bg-space-950/80 p-1 rounded-2xl border border-space-800">
            <button
              type="button"
              onClick={() => setTab('officers')}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold transition ${
                tab === 'officers'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Sĩ Quan ({totalActiveOfficers}/9)</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('shop')}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold transition ${
                tab === 'shop'
                  ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Cửa Hàng</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('inventory')}
              className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold transition ${
                tab === 'inventory'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Backpack className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Túi Đồ & VCT {totalInventoryItems > 0 ? `(${totalInventoryItems})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'officers' && (
            <div className="space-y-4">
              {/* Section 1: Core Command Staff (5 Officers) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    Bộ Tổng Tham Mưu (5 Sĩ Quan Cơ Bản)
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {activeCoreOfficerCount}/5
                  </span>
                </div>

                {/* Command Staff 5/5 Banner */}
                <div
                  className={`rounded-2xl p-3.5 border ${
                    fullStaff
                      ? 'bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 border-amber-400/60'
                      : 'bg-space-950/70 border-space-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles
                        className={`w-4 h-4 ${fullStaff ? 'text-amber-300' : 'text-slate-400'}`}
                      />
                      <span className="text-xs font-bold text-white">
                        Bộ Chỉ Huy Toàn Diện (Command Staff)
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                        fullStaff
                          ? 'bg-amber-400 text-space-950'
                          : 'bg-space-800 text-slate-300'
                      }`}
                    >
                      {activeCoreOfficerCount}/5
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                    {fullStaff
                      ? 'ĐÃ KÍCH HOẠT! Nhà Địa Chất được nâng từ +10% lên +12% sản lượng tất cả mỏ trên toàn đế chế.'
                      : 'Kích hoạt đồng thời đủ 5 Sĩ Quan Cơ Bản để nhận thưởng Bộ Chỉ Huy: nâng sản lượng Địa Chất lên +12% toàn đế chế!'}
                  </p>
                </div>

                {/* 5 Core VIP Officers */}
                <div className="space-y-2.5">
                  {ALL_OFFICER_IDS.map((id: OfficerId) => {
                    const off = OFFICERS[id];
                    const active = isOfficerActive(humanPlayer, id, now);
                    const expiresAt = humanPlayer.officers?.[id] ?? 0;
                    const remMs = Math.max(0, expiresAt - now);

                    return (
                      <div
                        key={id}
                        className={`rounded-2xl p-3.5 border transition ${
                          active
                            ? `${off.accentBg} ${off.accentBorder}`
                            : 'bg-space-950/75 border-space-800'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={getOfficerAsset(id)}
                            alt={off.nameVi}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = ASSET_APP_ICON;
                            }}
                            className={`w-14 h-14 rounded-xl object-cover shrink-0 border bg-space-950 ${
                              active ? off.accentBorder : 'border-space-700'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className={`font-bold text-sm truncate ${off.accentText}`}>
                                {off.nameVi}
                              </h4>
                              {active ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold shrink-0">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {formatRemainingDaysOrTime(remMs)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-space-800 text-slate-400 text-[10px] font-semibold shrink-0">
                                  Chưa thuê
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">{off.roleVi}</div>
                            <ul className="mt-1.5 space-y-0.5">
                              {off.perksVi.map((perk) => (
                                <li
                                  key={perk}
                                  className="text-[11px] text-slate-200 flex items-start gap-1.5"
                                >
                                  <span className="text-cyan-400 mt-0.5">•</span>
                                  <span>{perk}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-white/10">
                          <button
                            type="button"
                            disabled={dmBalance < off.cost7d}
                            onClick={() => store.hireOfficer(id, 7)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                              dmBalance >= off.cost7d
                                ? 'bg-space-800 hover:bg-space-700 border border-fuchsia-500/40 text-white active:scale-95'
                                : 'bg-space-900 text-slate-500 border border-space-800 cursor-not-allowed'
                            }`}
                          >
                            <span>{active ? '+7 ngày' : 'Thuê 7 ngày'}</span>
                            <span className="text-fuchsia-300 font-mono text-[11px]">
                              ({formatCompact(off.cost7d)})
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={dmBalance < off.cost30d}
                            onClick={() => store.hireOfficer(id, 30)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                              dmBalance >= off.cost30d
                                ? 'bg-fuchsia-500 hover:bg-fuchsia-400 text-space-950 active:scale-95'
                                : 'bg-space-900 text-slate-500 border border-space-800 cursor-not-allowed'
                            }`}
                          >
                            <span>{active ? '+30 ngày' : 'Thuê 30 ngày'}</span>
                            <span className="font-mono text-[11px]">
                              ({formatCompact(off.cost30d)})
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Race Council (4 Race Specialist Officers) */}
              <div className="space-y-2.5 pt-2 border-t border-space-800">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-fuchsia-300">
                    Hội Đồng Liên Tộc (4 Sĩ Quan Chủng Tộc)
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {activeRaceOfficerCount}/4
                  </span>
                </div>

                {/* Race Council 4/4 Synergy Banner */}
                <div
                  className={`rounded-2xl p-3.5 border ${
                    fullRaceCouncil
                      ? 'bg-gradient-to-r from-fuchsia-500/20 via-purple-500/15 to-cyan-500/20 border-fuchsia-400/60'
                      : 'bg-space-950/70 border-space-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap
                        className={`w-4 h-4 ${
                          fullRaceCouncil ? 'text-fuchsia-300' : 'text-slate-400'
                        }`}
                      />
                      <span className="text-xs font-bold text-white">
                        Hội Đồng Liên Tộc & Đồng Bộ Chủng Tộc
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                        fullRaceCouncil
                          ? 'bg-fuchsia-400 text-space-950'
                          : 'bg-space-800 text-slate-300'
                      }`}
                    >
                      {activeRaceOfficerCount}/4
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                    {fullRaceCouncil
                      ? 'ĐÃ KÍCH HOẠT HỘI ĐỒNG 4/4! Giảm -20% thời gian hồi Tuyệt Chiêu Chủng Tộc và +5% sản lượng mỏ toàn đế chế.'
                      : 'Thuê đủ 4 Sĩ Quan Chủng Tộc để mở khóa: -20% hồi chiêu Tuyệt Chiêu Chủng Tộc + +5% sản lượng mỏ toàn đế chế. Sĩ quan trùng chủng tộc hành tinh được tăng +25% chỉ số (Đồng Bộ Chủng Tộc)!'}
                  </p>
                </div>

                {/* 4 Race Specialist VIP Officers */}
                <div className="space-y-2.5">
                  {RACE_OFFICER_IDS.map((id: OfficerId) => {
                    const off = OFFICERS[id];
                    const active = isOfficerActive(humanPlayer, id, now);
                    const expiresAt = humanPlayer.officers?.[id] ?? 0;
                    const remMs = Math.max(0, expiresAt - now);
                    const synergyMatch = hasRaceOfficerSynergy(activePlanet, id);
                    const raceInfo = off.race ? LIFEFORMS_CATALOG[off.race] : null;

                    return (
                      <div
                        key={id}
                        className={`rounded-2xl p-3.5 border transition ${
                          active
                            ? `${off.accentBg} ${off.accentBorder} ${
                                synergyMatch ? 'ring-1 ring-emerald-400/50' : ''
                              }`
                            : 'bg-space-950/75 border-space-800'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={getOfficerAsset(id)}
                            alt={off.nameVi}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = ASSET_APP_ICON;
                            }}
                            className={`w-14 h-14 rounded-xl object-cover shrink-0 border bg-space-950 ${
                              active ? off.accentBorder : 'border-space-700'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className={`font-bold text-sm truncate ${off.accentText}`}>
                                {off.nameVi}
                              </h4>
                              {active ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold shrink-0">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {formatRemainingDaysOrTime(remMs)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-space-800 text-slate-400 text-[10px] font-semibold shrink-0">
                                  Chưa thuê
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[11px] text-slate-400">{off.roleVi}</span>
                              {synergyMatch ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10px] font-extrabold">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Đồng Bộ +25% ({activePlanet.name})
                                </span>
                              ) : (
                                raceInfo && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-space-900 border border-space-700 text-slate-400 text-[10px]">
                                    Đồng bộ với tộc {raceInfo.nameVi}
                                  </span>
                                )
                              )}
                            </div>
                            <ul className="mt-1.5 space-y-0.5">
                              {off.perksVi.map((perk) => (
                                <li
                                  key={perk}
                                  className="text-[11px] text-slate-200 flex items-start gap-1.5"
                                >
                                  <span className="text-fuchsia-400 mt-0.5">•</span>
                                  <span>{perk}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-white/10">
                          <button
                            type="button"
                            disabled={dmBalance < off.cost7d}
                            onClick={() => store.hireOfficer(id, 7)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                              dmBalance >= off.cost7d
                                ? 'bg-space-800 hover:bg-space-700 border border-fuchsia-500/40 text-white active:scale-95'
                                : 'bg-space-900 text-slate-500 border border-space-800 cursor-not-allowed'
                            }`}
                          >
                            <span>{active ? '+7 ngày' : 'Thuê 7 ngày'}</span>
                            <span className="text-fuchsia-300 font-mono text-[11px]">
                              ({formatCompact(off.cost7d)})
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={dmBalance < off.cost30d}
                            onClick={() => store.hireOfficer(id, 30)}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                              dmBalance >= off.cost30d
                                ? 'bg-fuchsia-500 hover:bg-fuchsia-400 text-space-950 active:scale-95'
                                : 'bg-space-900 text-slate-500 border border-space-800 cursor-not-allowed'
                            }`}
                          >
                            <span>{active ? '+30 ngày' : 'Thuê 30 ngày'}</span>
                            <span className="font-mono text-[11px]">
                              ({formatCompact(off.cost30d)})
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'shop' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300 px-1">
                  Cổ Vật & Vật Phẩm Đặc Biệt
                </div>
                {specialItems.map(renderShopCard)}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300 px-1">
                  Chiến Thuật & Phòng Thủ Hạm Đội
                </div>
                {tacticalItems.map(renderShopCard)}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 px-1">
                  Thám Hiểm Vùng Sâu
                </div>
                {expeditionItems.map(renderShopCard)}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 px-1">
                  Bộ Tăng Tốc Sản Lượng (+30% • 7 Ngày)
                </div>
                {boosterItems.map(renderShopCard)}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 px-1">
                  Rút Ngắn Hàng Chờ & Nanite
                </div>
                {speedupItems.map(renderShopCard)}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 px-1">
                  Hành Tinh, Chủng Tộc & Mặt Trăng (M.O.O.N.S.)
                </div>
                {planetItems.map(renderShopCard)}
              </div>
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-3.5">
              {/* Dark Matter Wallet + Daily Claim + Sandbox Top-up */}
              <div className="rounded-2xl p-4 bg-gradient-to-br from-fuchsia-950/60 via-space-950 to-indigo-950/50 border border-fuchsia-500/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-fuchsia-300 font-bold">
                      Kho Vật Chất Tối (Dark Matter)
                    </div>
                    <div className="text-2xl font-bold text-white font-mono tabular-nums mt-0.5 flex items-center gap-2">
                      <Gem className="w-5 h-5 text-fuchsia-400" />
                      {dmBalance.toLocaleString('vi-VN')}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!dailyReady}
                    onClick={() => store.claimDailyDarkMatter()}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      dailyReady
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-space-950 active:scale-95'
                        : 'bg-space-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Gift className="w-4 h-4 shrink-0" />
                    {dailyReady ? (
                      <span>Nhận Quà Ngày (+{formatCompact(DAILY_DARK_MATTER_REWARD)})</span>
                    ) : (
                      <span>Chờ {formatDurationMs(Math.max(0, dailyNextAt - now))}</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => store.grantSandboxDarkMatter(50_000)}
                    className="py-2.5 px-3 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/50 text-fuchsia-200 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" />
                    <span>Nạp Sandbox +50.000 VCT</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Mẹo: Bạn có thể nhận Vật Chất Tối miễn phí mỗi 24 giờ, tìm thấy khi cử hạm đội
                  Thám Hiểm (vị trí 16), hoặc dùng nút Nạp Sandbox cho chế độ chơi offline thoải mái.
                </p>
              </div>

              {/* Active Boosters & Special Buffs */}
              <div className="rounded-2xl p-3.5 bg-space-950/75 border border-space-800 space-y-2">
                <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Hiệu Ứng Đang Chạy ({activePlanet.name} & Đế Chế)
                </div>
                {activeBoosters.length === 0 &&
                activeEmpireBuffs.length === 0 &&
                safeExpCharges <= 0 &&
                emergencyShieldRem <= 0 &&
                truceRem <= 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có bộ tăng tốc hay hiệu ứng vật phẩm nào đang kích hoạt.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {activeBoosters.map((b) => (
                      <div
                        key={`${b.stat}_${b.itemId}`}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs"
                      >
                        <span className="font-semibold text-amber-200">
                          +{Math.round(b.bonus * 100)}% {STAT_LABELS_VI[b.stat]}
                        </span>
                        <span className="font-mono text-[11px] text-amber-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRemainingDaysOrTime(b.expiresAt - now)}
                        </span>
                      </div>
                    ))}
                    {activeEmpireBuffs.map((buff) => (
                      <div
                        key={`${buff.kind}_${buff.itemId}`}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs"
                      >
                        <span className="font-semibold text-cyan-200">
                          {BUFF_KIND_LABELS_VI[buff.kind]}
                        </span>
                        <span className="font-mono text-[11px] text-cyan-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRemainingDaysOrTime(buff.expiresAt - now)}
                        </span>
                      </div>
                    ))}
                    {safeExpCharges > 0 && (
                      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs">
                        <span className="font-semibold text-sky-200">
                          Bảo Hiểm Thám Hiểm (0% rủi ro & +40% rơi đồ)
                        </span>
                        <span className="font-mono text-[11px] font-bold text-sky-300">
                          ×{safeExpCharges} lượt
                        </span>
                      </div>
                    )}
                    {emergencyShieldRem > 0 && (
                      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs">
                        <span className="font-semibold text-emerald-200">
                          Tụ Điện Khiên Khẩn Cấp (+40% Giáp & Khiên thủ)
                        </span>
                        <span className="font-mono text-[11px] text-emerald-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRemainingDaysOrTime(emergencyShieldRem)}
                        </span>
                      </div>
                    )}
                    {truceRem > 0 && (
                      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-xs">
                        <span className="font-semibold text-purple-200">
                          Gây Nhiễu Đình Chiến (Chặn AI do thám & tấn công)
                        </span>
                        <span className="font-mono text-[11px] text-purple-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRemainingDaysOrTime(truceRem)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Owned Inventory Items */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300 px-1">
                  Vật Phẩm Trong Túi Đồ ({totalInventoryItems})
                </div>
                {inventoryEntries.length === 0 ? (
                  <div className="rounded-2xl p-5 bg-space-950/60 border border-dashed border-space-700 text-center space-y-2">
                    <p className="text-xs text-slate-400">
                      Túi đồ đang trống. Hãy ghé tab Cửa Hàng, Chợ Đen, Đấu Giá hoặc cử hạm đội Thám Hiểm để săn vật phẩm hiếm!
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('shop')}
                      className="px-3.5 py-1.5 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 text-xs font-bold"
                    >
                      Mở Cửa Hàng
                    </button>
                  </div>
                ) : (
                  inventoryEntries.map(({ item, count }) => {
                    const rarity = RARITY_BADGE_MAP[item.rarity];
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl p-3 border flex items-center justify-between gap-3 ${rarity.cardBg} ${rarity.border}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={getItemAsset(item.id)}
                            alt={item.nameVi}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = ASSET_APP_ICON;
                            }}
                            className={`w-12 h-12 rounded-xl object-cover shrink-0 border bg-space-950 ${rarity.border}`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase border ${rarity.badge}`}
                              >
                                {rarity.label}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-space-800 text-cyan-300 font-mono text-[10px] font-bold shrink-0">
                                ×{count}
                              </span>
                            </div>
                            <div className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                              {item.nameVi}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                              {item.effectShortVi} • <strong className="text-slate-200">{activePlanet.name}</strong>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => store.activateShopItem(item.id)}
                          className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-space-950 text-xs font-bold shrink-0 active:scale-95 transition"
                        >
                          Kích Hoạt
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
