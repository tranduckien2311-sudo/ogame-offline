import React from 'react';
import { Pause, Play, Settings, Zap, AlertTriangle, ChevronDown, Gem, BarChart3 } from 'lucide-react';
import { GameState, Planet, Player } from '../types/game';
import { getProductionPerHour, getStorageCapacity } from '../engine/formulas';
import { getLifeformBonuses } from '../engine/lifeforms';
import { getPlayerDarkMatter } from '../engine/shop';
import { formatCompact, formatCoords } from './format';

interface TopBarProps {
  state: GameState;
  player: Player;
  planets: Planet[];
  activePlanet: Planet;
  now: number;
  incomingAttackCount: number;
  onSelectPlanet: (planetId: string) => void;
  onTogglePause: () => void;
  onOpenShop: () => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  state,
  player,
  planets,
  activePlanet,
  now,
  incomingAttackCount,
  onSelectPlanet,
  onTogglePause,
  onOpenShop,
  onOpenStats,
  onOpenSettings,
}) => {
  const lfBonuses = getLifeformBonuses(activePlanet);
  const prod = getProductionPerHour(
    activePlanet,
    player,
    state.settings.ecoSpeed,
    {
      metal: lfBonuses.metal,
      crystal: lfBonuses.crystal,
      deuterium: lfBonuses.deuterium,
      energy: lfBonuses.energy,
    },
    now,
  );
  const cap = getStorageCapacity(activePlanet);
  const netEnergy = prod.energyProduced - prod.energyUsed;
  const dm = getPlayerDarkMatter(player);

  return (
    <header className="sticky top-0 z-30 bg-space-950/95 backdrop-blur-md border-b border-space-700/80 shadow-lg shadow-black/40">
      <div className="max-w-2xl mx-auto px-3 pt-2 pb-2">
        {/* Top row: Planet selector + Speed/Pause + Settings */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="relative flex-1 min-w-0">
            <select
              value={activePlanet.id}
              onChange={(e) => onSelectPlanet(e.target.value)}
              className={`w-full appearance-none bg-space-900 border rounded-xl pl-3 pr-8 py-1.5 text-xs font-semibold truncate focus:outline-none focus:border-cyan-400 ${
                activePlanet.coords.isMoon
                  ? 'border-indigo-400/60 text-indigo-200'
                  : 'border-space-700 text-white'
              }`}
            >
              {planets.map((p) => (
                <option key={p.id} value={p.id} className="bg-space-900 text-white">
                  {p.coords.isMoon
                    ? `☾ Mặt Trăng • ${p.name} ${formatCoords(p.coords)}`
                    : `${p.name} ${formatCoords(p.coords)}${p.hasMoon ? ' (☾)' : ''}`}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {incomingAttackCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[11px] font-bold animate-pulse">
                <AlertTriangle className="w-3.5 h-3.5" />
                {incomingAttackCount}
              </span>
            )}

            <button
              type="button"
              onClick={onOpenShop}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/50 text-fuchsia-200 text-[11px] font-bold transition active:scale-95"
              title="Sĩ Quan VIP & Cửa Hàng Vật Phẩm"
            >
              <Gem className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
              <span className="font-mono tabular-nums">{formatCompact(dm)}</span>
              <span className="text-[10px] text-amber-300 font-extrabold">
                VIP
              </span>
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition ${
                state.paused
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  : 'bg-space-800 border-space-700 text-cyan-300 hover:border-cyan-500/50'
              }`}
              title={state.paused ? 'Tiếp tục thời gian' : 'Tạm dừng thời gian'}
            >
              {state.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{state.paused ? 'Dừng' : `x${state.settings.ecoSpeed}`}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStats}
              className="p-1.5 rounded-xl bg-space-800 border border-space-700 text-cyan-300 hover:border-cyan-500/50"
              title="Thống kê Rate & Tổng Bonus"
            >
              <BarChart3 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-xl bg-space-800 border border-space-700 text-slate-300 hover:text-white"
              title="Cài đặt & Sao lưu"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Real-time ticking Resource strip */}
        <div className="grid grid-cols-4 gap-1.5">
          <ResourcePill
            label="Kim loại"
            value={activePlanet.resources.metal}
            cap={cap.metal}
            rate={prod.metal}
            colorClass="text-metal"
            barClass="bg-slate-400"
          />
          <ResourcePill
            label="Tinh thể"
            value={activePlanet.resources.crystal}
            cap={cap.crystal}
            rate={prod.crystal}
            colorClass="text-crystal"
            barClass="bg-sky-400"
          />
          <ResourcePill
            label="Deut"
            value={activePlanet.resources.deuterium}
            cap={cap.deuterium}
            rate={prod.deuterium}
            colorClass="text-deut"
            barClass="bg-emerald-400"
          />
          <div className="bg-space-900/90 border border-space-800 rounded-xl px-2 py-1">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span className="flex items-center gap-0.5">
                <Zap className="w-2.5 h-2.5 text-energy" />
                Năng
              </span>
              <span className="text-[9px] text-slate-500">
                {Math.round(prod.energyFactor * 100)}%
              </span>
            </div>
            <div
              className={`text-xs font-bold tabular-nums leading-tight mt-0.5 ${
                netEnergy < 0 ? 'text-rose-400' : 'text-energy'
              }`}
            >
              {netEnergy >= 0 ? `+${formatCompact(netEnergy)}` : formatCompact(netEnergy)}
            </div>
            <div className="text-[9px] text-slate-500 tabular-nums truncate">
              {formatCompact(prod.energyProduced)}/{formatCompact(prod.energyUsed)}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

interface ResourcePillProps {
  label: string;
  value: number;
  cap: number;
  rate: number;
  colorClass: string;
  barClass: string;
}

const ResourcePill: React.FC<ResourcePillProps> = ({
  label,
  value,
  cap,
  rate,
  colorClass,
  barClass,
}) => {
  const pct = Math.min(100, Math.round((value / Math.max(1, cap)) * 100));
  const full = value >= cap;

  return (
    <div className="bg-space-900/90 border border-space-800 rounded-xl px-2 py-1">
      <div className="flex items-center justify-between text-[10px] text-slate-400">
        <span className="truncate">{label}</span>
        <span className="text-[9px] text-slate-500 tabular-nums">+{formatCompact(rate)}</span>
      </div>
      <div
        className={`text-xs font-bold tabular-nums leading-tight mt-0.5 ${
          full ? 'text-amber-300' : colorClass
        }`}
      >
        {formatCompact(value)}
      </div>
      <div className="w-full h-1 bg-space-800 rounded-full overflow-hidden mt-1">
        <div
          className={`h-full ${full ? 'bg-amber-400' : barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
