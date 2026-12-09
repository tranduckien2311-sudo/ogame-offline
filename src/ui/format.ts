import { BotArchetype, Coordinates, FleetMissionType, Resources } from '../types/game';

export function formatNumber(n: number): string {
  return Math.floor(n).toLocaleString('vi-VN');
}

export function formatCompact(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.floor(abs).toLocaleString('vi-VN')}`;
}

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}g ${String(m).padStart(2, '0')}p ${String(s).padStart(2, '0')}s`;
  if (m > 0) return `${m}p ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatCoords(c: Coordinates): string {
  return `[${c.galaxy}:${c.system}:${c.position}]${c.isMoon ? ' ☾' : ''}`;
}

export function formatResourcesInline(r: Resources): string {
  const parts: string[] = [];
  if (r.metal > 0) parts.push(`${formatCompact(r.metal)} M`);
  if (r.crystal > 0) parts.push(`${formatCompact(r.crystal)} C`);
  if (r.deuterium > 0) parts.push(`${formatCompact(r.deuterium)} D`);
  return parts.length > 0 ? parts.join(' • ') : 'Miễn phí';
}

export const MISSION_LABELS_VI: Record<FleetMissionType, string> = {
  attack: 'Tấn công',
  acs_attack: 'Liên kích ACS',
  acs_defend: 'Chi viện ACS',
  transport: 'Vận chuyển',
  deploy: 'Đóng quân',
  espionage: 'Do thám',
  harvest: 'Thu gom mảnh vỡ',
  colonize: 'Thuộc địa hóa',
  expedition: 'Thám hiểm',
};

export const ARCHETYPE_LABELS_VI: Record<BotArchetype, { name: string; badge: string }> = {
  miner: { name: 'Khai Khoáng', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  turtle: { name: 'Pháo Đài', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  fleeter: { name: 'Đô Đốc', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  raider: { name: 'Hải Tặc', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
};

export function formatTimeAgo(timestamp: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return `${diffSec}s trước`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}p trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}g trước`;
  return `${Math.floor(diffHr / 24)} ngày trước`;
}
