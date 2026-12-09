import React from 'react';
import { LayoutDashboard, Hammer, Rocket, FlaskConical, Store, Handshake } from 'lucide-react';

export type MainTab = 'overview' | 'economy' | 'fleet' | 'science' | 'trade' | 'diplomacy';

interface BottomNavProps {
  activeTab: MainTab;
  unreadMessages: number;
  incomingAttacks: number;
  claimableTradeCount?: number;
  onChangeTab: (tab: MainTab) => void;
}

const TABS: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'economy', label: 'Xây dựng', icon: Hammer },
  { id: 'fleet', label: 'Hạm đội', icon: Rocket },
  { id: 'science', label: 'Khoa học', icon: FlaskConical },
  { id: 'trade', label: 'Thương mại', icon: Store },
  { id: 'diplomacy', label: 'Ngoại giao', icon: Handshake },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  unreadMessages,
  incomingAttacks,
  claimableTradeCount = 0,
  onChangeTab,
}) => {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-space-950/95 backdrop-blur-md border-t border-space-700/80 safe-bottom">
      <div className="max-w-2xl mx-auto grid grid-cols-6">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          const badge =
            t.id === 'diplomacy' && unreadMessages > 0
              ? { count: unreadMessages, color: 'bg-cyan-500 text-space-950' }
              : t.id === 'fleet' && incomingAttacks > 0
                ? { count: incomingAttacks, color: 'bg-rose-500 text-white' }
                : null;
          const showTradeDot = t.id === 'trade' && claimableTradeCount > 0;

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`relative flex flex-col items-center justify-center py-2.5 px-0.5 gap-1 transition-colors ${
                active ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-2 right-2 h-0.5 bg-cyan-400 rounded-full" />
              )}
              <div className="relative">
                <Icon className="w-5 h-5" />
                {badge && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${badge.color}`}
                  >
                    {badge.count > 99 ? '99+' : badge.count}
                  </span>
                )}
                {showTradeDot && (
                  <span
                    aria-label="Có phần thưởng sẵn sàng nhận"
                    className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-space-950 animate-pulse"
                  />
                )}
              </div>
              <span className="text-[9px] font-medium leading-none whitespace-nowrap tracking-tight">
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
