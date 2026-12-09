import React, { useEffect } from 'react';
import { Clock, Lock, Plus, X } from 'lucide-react';
import { Resources } from '../types/game';
import { formatCompact, formatDurationMs } from './format';

export type TileAccent = 'cyan' | 'purple';

export interface CompactTileBadge {
  label: string;
  className?: string;
  icon?: React.ReactNode;
}

export interface CompactTileProps {
  title: string;
  imageSrc: string;
  fallbackImageSrc?: string;
  /** Top-right badge text, e.g. "Lv.4", "Lv.4 +1", or "x120" */
  badgeText: string;
  /** Glow badge and border when actively building/researching/queued */
  inQueue?: boolean;
  /** Optional subtle pulsing indicator when item is at the front of the active queue */
  isActiveNow?: boolean;
  /** Locked state: dims image and shows top-left lock icon */
  locked?: boolean;
  /** Unlocked and currently affordable: adds crisp glowing border and status dot */
  affordable?: boolean;
  /** Accent palette ('cyan' for Economy/Lab, 'purple' for Lifeforms) */
  accent?: TileAccent;
  /** Optional compact top-left pill (Class/Race exclusive, Moon-only, Star tower, etc.) when unlocked or alongside lock */
  topLeftBadge?: CompactTileBadge;
  /** Optional custom border override (e.g., race-styled border) when not affordable/inQueue */
  customBorderClass?: string;
  /** Click handler to open DetailBottomSheet */
  onClick: () => void;
  /** Optional tiny quick-action '+' button (stops propagation) */
  onQuickAction?: () => void;
  quickActionDisabled?: boolean;
  quickActionLabel?: string;
}

export const CompactTile: React.FC<CompactTileProps> = ({
  title,
  imageSrc,
  fallbackImageSrc,
  badgeText,
  inQueue = false,
  isActiveNow = false,
  locked = false,
  affordable = false,
  accent = 'cyan',
  topLeftBadge,
  customBorderClass,
  onClick,
  onQuickAction,
  quickActionDisabled = false,
  quickActionLabel = 'Hành động nhanh',
}) => {
  const isPurple = accent === 'purple';

  const borderClass = locked
    ? 'border-space-800/90'
    : inQueue
      ? isPurple
        ? 'border-purple-400/90 shadow-md shadow-purple-500/30 ring-1 ring-purple-400/40'
        : 'border-cyan-400/90 shadow-md shadow-cyan-500/30 ring-1 ring-cyan-400/40'
      : affordable
        ? isPurple
          ? 'border-purple-400/75 shadow-sm shadow-purple-500/25'
          : 'border-cyan-400/70 shadow-sm shadow-cyan-500/20'
        : customBorderClass ?? 'border-space-700/80';

  const topRightBadgeClass = inQueue
    ? isPurple
      ? 'bg-purple-500/90 text-white border-purple-300/80 shadow-sm shadow-purple-500/50'
      : 'bg-cyan-500/90 text-space-950 border-cyan-200/80 shadow-sm shadow-cyan-500/50'
    : locked
      ? 'bg-space-950/80 text-slate-400 border-white/10'
      : isPurple
        ? 'bg-space-950/85 text-purple-200 border-purple-400/35'
        : 'bg-space-950/85 text-cyan-200 border-cyan-400/30';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      aria-label={`${title} (${badgeText})`}
      className={`group aspect-square rounded-2xl overflow-hidden relative border bg-space-950 select-none cursor-pointer transition duration-150 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${borderClass}`}
    >
      {/* Full-bleed WebP artwork */}
      <img
        src={imageSrc}
        onError={(e) => {
          if (fallbackImageSrc && e.currentTarget.src !== fallbackImageSrc) {
            e.currentTarget.onerror = null;
            e.currentTarget.src = fallbackImageSrc;
          }
        }}
        alt={title}
        loading="lazy"
        className={`w-full h-full object-cover transition duration-200 group-hover:scale-[1.03] ${
          locked ? 'opacity-55 grayscale-[40%]' : ''
        }`}
      />

      {/* Top subtle scrim for badge legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-space-950/75 via-space-950/25 to-transparent" />

      {/* Bottom dark gradient scrim for title */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-space-950/95 via-space-950/70 to-transparent" />

      {/* Top-left badge: Lock icon or compact Class/Race exclusive pill */}
      <div className="absolute top-1.5 left-1.5 z-10 flex items-center gap-1 max-w-[56%]">
        {locked ? (
          <span
            className="inline-flex items-center justify-center w-5 h-5 rounded-lg bg-space-950/85 border border-amber-400/45 text-amber-300 backdrop-blur-sm shadow-sm"
            title="Chưa mở khóa"
          >
            <Lock className="w-3 h-3" />
          </span>
        ) : topLeftBadge ? (
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold border backdrop-blur-sm truncate max-w-full leading-none ${
              topLeftBadge.className ??
              'bg-space-950/80 border-white/20 text-slate-200'
            }`}
          >
            {topLeftBadge.icon}
            <span className="truncate">{topLeftBadge.label}</span>
          </span>
        ) : null}

        {/* Subtle ready-to-build green/cyan dot when unlocked & affordable */}
        {!locked && affordable && !inQueue && (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ring-2 ring-space-950/80 ${
              isPurple
                ? 'bg-emerald-400 shadow-sm shadow-emerald-400/80'
                : 'bg-cyan-400 shadow-sm shadow-cyan-400/80'
            }`}
            title="Đủ tài nguyên"
          />
        )}
      </div>

      {/* Top-right level / quantity badge */}
      <div className="absolute top-1.5 right-1.5 z-10">
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[10px] font-mono font-extrabold leading-none backdrop-blur-sm ${topRightBadgeClass}`}
        >
          {isActiveNow && (
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
          )}
          {badgeText}
        </span>
      </div>

      {/* Bottom concise Vietnamese title + optional quick action */}
      <div className="absolute inset-x-0 bottom-0 z-10 px-2 pb-1.5 pt-3 flex items-end justify-between gap-1">
        <span className="text-[11px] font-bold leading-tight line-clamp-2 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {title}
        </span>
        {onQuickAction && !locked && (
          <button
            type="button"
            disabled={quickActionDisabled}
            aria-label={quickActionLabel}
            onClick={(e) => {
              e.stopPropagation();
              onQuickAction();
            }}
            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition active:scale-90 ${
              quickActionDisabled
                ? 'bg-space-900/75 border-space-700 text-slate-500 cursor-not-allowed'
                : isPurple
                  ? 'bg-purple-500/90 hover:bg-purple-400 border-purple-300/60 text-white'
                  : 'bg-cyan-500/90 hover:bg-cyan-400 border-cyan-200/60 text-space-950'
            }`}
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
          </button>
        )}
      </div>
    </div>
  );
};

export interface DetailStatItem {
  label: string;
  value: string;
  valueClassName?: string;
}

export interface DetailTagItem {
  label: string;
  className: string;
  icon?: React.ReactNode;
}

export interface DetailBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  imageSrc: string;
  fallbackImageSrc?: string;
  imageBorderClass?: string;
  /** Primary badge shown beside title, e.g. "Lv.5 (+1)" or "Có: 24" */
  primaryBadge?: {
    text: string;
    className?: string;
  };
  tags?: DetailTagItem[];
  description: string;
  /** Structured key-value stat chips (Attack, Shield, Hull, Cargo, Speed, Bonus/lv, etc.) */
  stats?: DetailStatItem[];
  /** Optional extra section below stats (e.g., Rapid Fire list, active queue status, bonus details) */
  extraContent?: React.ReactNode;
  /** Resource cost display */
  cost?: Resources;
  availableResources?: Resources;
  costLabel?: string;
  /** Build or research duration in ms */
  durationMs?: number;
  durationSuffix?: string;
  /** Secondary duration note, e.g. per-unit time when building multiple units */
  durationDetail?: string;
  /** Lock message banner when item is locked */
  lockedMessage?: string;
  lockedVariant?: 'amber' | 'rose';
  /** Action controls (Upgrade button or Ship/Defense quantity selector + Build button) */
  actions?: React.ReactNode;
  /** Custom CostBadges renderer (allows reusing CostBadges cleanly) */
  renderCost?: (cost: Resources, available: Resources) => React.ReactNode;
}

export const DetailBottomSheet: React.FC<DetailBottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  imageSrc,
  fallbackImageSrc,
  imageBorderClass,
  primaryBadge,
  tags,
  description,
  stats,
  extraContent,
  cost,
  availableResources,
  costLabel,
  durationMs,
  durationSuffix,
  durationDetail,
  lockedMessage,
  lockedVariant = 'amber',
  actions,
  renderCost,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="max-w-xl mx-auto w-full rounded-t-3xl bg-space-900 border-t border-x border-space-700 max-h-[85vh] overflow-y-auto safe-bottom p-4 shadow-2xl space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle drag handle bar */}
        <div className="flex justify-center -mt-1 pb-0.5">
          <div className="w-10 h-1 rounded-full bg-space-600/80" />
        </div>

        {/* Header: large crisp thumbnail + title + badges + close button */}
        <div className="flex items-start gap-3">
          <img
            src={imageSrc}
            onError={(e) => {
              if (fallbackImageSrc && e.currentTarget.src !== fallbackImageSrc) {
                e.currentTarget.onerror = null;
                e.currentTarget.src = fallbackImageSrc;
              }
            }}
            alt={title}
            className={`w-20 h-20 rounded-2xl object-cover shrink-0 border bg-space-950 shadow-md ${
              imageBorderClass ?? 'border-space-700'
            }`}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-white leading-snug break-words">
                  {title}
                </h3>
                {subtitle && (
                  <div className="text-[11px] text-slate-400 mt-0.5">{subtitle}</div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="p-1.5 rounded-xl bg-space-800 hover:bg-space-700 border border-space-700 text-slate-300 hover:text-white shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {primaryBadge && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
                    primaryBadge.className ??
                    'bg-space-800 border-space-700 text-cyan-300'
                  }`}
                >
                  {primaryBadge.text}
                </span>
              )}
              {tags?.map((tag, idx) => (
                <span
                  key={`${tag.label}-${idx}`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${tag.className}`}
                >
                  {tag.icon}
                  {tag.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Full Vietnamese description */}
        <p className="text-xs text-slate-300 leading-relaxed bg-space-950/60 border border-space-800 rounded-2xl px-3 py-2.5">
          {description}
        </p>

        {/* Stats grid/chips */}
        {stats && stats.length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300">
            {stats.map((st, idx) => (
              <span
                key={`${st.label}-${idx}`}
                className="px-2.5 py-1 rounded-xl bg-space-950 border border-space-800"
              >
                {st.label}:{' '}
                <strong className={st.valueClassName ?? 'text-white font-mono'}>
                  {st.value}
                </strong>
              </span>
            ))}
          </div>
        )}

        {/* Extra info (Rapid Fire, active countdown, etc.) */}
        {extraContent}

        {/* Cost & duration box */}
        {cost && availableResources && (
          <div className="rounded-2xl bg-space-950/75 border border-space-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-400">
                {costLabel ?? 'Chi phí tài nguyên'}
              </span>
              {typeof durationMs === 'number' && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 font-mono">
                  <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>
                    {formatDurationMs(durationMs)}
                    {durationSuffix ? ` ${durationSuffix}` : ''}
                  </span>
                </span>
              )}
            </div>

            {renderCost ? (
              renderCost(cost, availableResources)
            ) : (
              <DefaultCostBadges cost={cost} available={availableResources} />
            )}

            {durationDetail && (
              <div className="text-[10px] text-slate-400">{durationDetail}</div>
            )}
          </div>
        )}

        {/* Lock requirements banner */}
        {lockedMessage && (
          <div
            className={`text-xs rounded-2xl px-3 py-2.5 flex items-center gap-2 border ${
              lockedVariant === 'rose'
                ? 'text-rose-200 bg-rose-500/10 border-rose-500/35'
                : 'text-amber-200 bg-amber-500/10 border-amber-500/35'
            }`}
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span className="leading-snug">{lockedMessage}</span>
          </div>
        )}

        {/* Primary action controls */}
        {actions && <div className="pt-1">{actions}</div>}
      </div>
    </div>
  );
};

const DefaultCostBadges: React.FC<{ cost: Resources; available: Resources }> = ({
  cost,
  available,
}) => (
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
