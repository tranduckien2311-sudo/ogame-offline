import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Flame,
  Handshake,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Swords,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { DEFENSES, SHIPS } from '../data/coreCatalog';
import { LIFEFORMS_CATALOG } from '../data/lifeformsCatalog';
import {
  areAllies,
  getRelation,
  getRelationLabelVi,
  hasActivePact,
} from '../ai/diplomacy';
import {
  CombatResult,
  CombatUnitId,
  Coordinates,
  DefenseId,
  GameMessage,
  Player,
  Resources,
  ShipId,
  UnitMap,
} from '../types/game';
import { GameStore } from '../store/useGameStore';
import {
  ARCHETYPE_LABELS_VI,
  formatCompact,
  formatCoords,
  formatResourcesInline,
  formatTimeAgo,
} from './format';
import { getLifeformEmblemAsset } from './assets';

interface DiplomacyMessagesViewProps {
  store: GameStore;
}

type DipSubTab = 'diplomacy' | 'alliances' | 'messages';
type MsgFilter = 'all' | GameMessage['category'];
type BotFilter = 'all' | 'ally' | 'friendly' | 'hostile';

const MSG_CATEGORIES: Array<{ id: MsgFilter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'combat', label: 'Chiến báo' },
  { id: 'espionage', label: 'Do thám' },
  { id: 'diplomacy', label: 'Ngoại giao' },
  { id: 'alliance', label: 'Liên minh' },
  { id: 'fleet', label: 'Hạm đội' },
  { id: 'system', label: 'Hệ thống' },
];

const CATEGORY_BADGE: Record<GameMessage['category'], string> = {
  combat: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  espionage: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  diplomacy: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  alliance: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  fleet: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  system: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
};

const CATEGORY_LABEL_VI: Record<GameMessage['category'], string> = {
  combat: 'Chiến báo',
  espionage: 'Do thám',
  diplomacy: 'Ngoại giao',
  alliance: 'Liên minh',
  fleet: 'Hạm đội',
  system: 'Hệ thống',
};

function getUnitNameVi(id: CombatUnitId): string {
  if (id in SHIPS) return SHIPS[id as ShipId].nameVi;
  if (id in DEFENSES) return DEFENSES[id as DefenseId].nameVi;
  return id;
}

function summarizeUnitMap(units: UnitMap): Array<{ id: CombatUnitId; name: string; count: number }> {
  return (Object.entries(units) as [CombatUnitId, number | undefined][])
    .filter(([, c]) => Boolean(c && c > 0))
    .map(([id, c]) => ({ id, name: getUnitNameVi(id), count: c ?? 0 }));
}

export const DiplomacyMessagesView: React.FC<DiplomacyMessagesViewProps> = ({ store }) => {
  const { state, humanPlayer, now } = store;

  const [subTab, setSubTab] = useState<DipSubTab>('diplomacy');
  const [botFilter, setBotFilter] = useState<BotFilter>('all');
  const [expandedBotId, setExpandedBotId] = useState<string | null>(null);
  const [activeBotPanel, setActiveBotPanel] = useState<{
    botId: string;
    mode: 'trade' | 'acs_attack' | 'chat';
  } | null>(null);

  // Trade form state
  const [offerRes, setOfferRes] = useState<Resources>({ metal: 5000, crystal: 0, deuterium: 0 });
  const [reqRes, setReqRes] = useState<Resources>({ metal: 0, crystal: 3000, deuterium: 0 });

  // ACS attack target coords
  const [acsCoords, setAcsCoords] = useState<Coordinates>({ galaxy: 1, system: 1, position: 1 });

  // Chat message state
  const [chatInput, setChatInput] = useState('');

  // Alliance create form state
  const [showCreateAlliance, setShowCreateAlliance] = useState(false);
  const [allyTag, setAllyTag] = useState('');
  const [allyName, setAllyName] = useState('');
  const [allyDesc, setAllyDesc] = useState('');
  const [expandedAllianceId, setExpandedAllianceId] = useState<string | null>(null);

  // Messages state
  const [msgFilter, setMsgFilter] = useState<MsgFilter>('all');
  const [expandedMsgIds, setExpandedMsgIds] = useState<Record<string, boolean>>({});

  const myMessages = useMemo(() => {
    if (!state || !humanPlayer) return [];
    return state.messages
      .filter((m) => m.toId === humanPlayer.id)
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [state, humanPlayer]);

  if (!state || !humanPlayer) return null;

  const bots = Object.values(state.players)
    .filter((p) => p.isBot)
    .sort((a, b) => b.points.total - a.points.total);

  const filteredBots = bots.filter((b) => {
    const rel = getRelation(state, humanPlayer.id, b.id);
    if (botFilter === 'ally') return areAllies(state, humanPlayer.id, b.id);
    if (botFilter === 'friendly') return rel >= 25 || hasActivePact(state, humanPlayer.id, b.id, 'nap');
    if (botFilter === 'hostile') return rel < -15 || hasActivePact(state, humanPlayer.id, b.id, 'war');
    return true;
  });

  const myAlliance = humanPlayer.allianceId ? state.alliances[humanPlayer.allianceId] : null;
  const allAlliances = Object.values(state.alliances).sort((a, b) => {
    const ptsA = a.memberIds.reduce((sum, id) => sum + (state.players[id]?.points.total ?? 0), 0);
    const ptsB = b.memberIds.reduce((sum, id) => sum + (state.players[id]?.points.total ?? 0), 0);
    return ptsB - ptsA;
  });

  const unreadByCat = (cat: MsgFilter): number =>
    myMessages.filter((m) => !m.read && (cat === 'all' || m.category === cat)).length;

  const filteredMessages = myMessages.filter((m) => msgFilter === 'all' || m.category === msgFilter);

  const getBotHomeCoords = (botId: string): Coordinates | null => {
    const p = Object.values(state.planets).find((pl) => pl.ownerId === botId && !pl.coords.isMoon);
    return p?.coords ?? null;
  };

  const getPowerComparison = (bot: Player): { label: string; cls: string } => {
    const myMil = Math.max(1, humanPlayer.points.military);
    const botMil = Math.max(1, bot.points.military);
    const ratio = myMil / botMil;
    if (ratio >= 1.5) return { label: 'Bạn áp đảo', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' };
    if (ratio <= 0.67) return { label: 'Địch mạnh hơn', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/35' };
    return { label: 'Ngang sức', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' };
  };

  const handleCreateAllianceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (store.createAlliance(allyTag, allyName, allyDesc)) {
      setAllyTag('');
      setAllyName('');
      setAllyDesc('');
      setShowCreateAlliance(false);
    }
  };

  const toggleExpandMessage = (msg: GameMessage) => {
    const nextOpen = !expandedMsgIds[msg.id];
    setExpandedMsgIds((prev) => ({ ...prev, [msg.id]: nextOpen }));
    if (nextOpen && !msg.read) {
      store.markMessageRead(msg.id);
    }
  };

  return (
    <div className="space-y-3">
      {/* 3 Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-space-900 p-1 rounded-2xl border border-space-700/80">
        <button
          type="button"
          onClick={() => setSubTab('diplomacy')}
          className={`flex items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold transition ${
            subTab === 'diplomacy'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Handshake className="w-3.5 h-3.5 shrink-0" />
          <span>Ngoại giao</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('alliances')}
          className={`flex items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold transition ${
            subTab === 'alliances'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>Liên minh</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('messages')}
          className={`relative flex items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold transition ${
            subTab === 'messages'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>Thư & Báo cáo</span>
          {store.unreadMessagesCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-cyan-500 text-space-950 text-[10px] font-bold">
              {store.unreadMessagesCount}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: DIPLOMACY (BOTS & RELATIONS) */}
      {subTab === 'diplomacy' && (
        <div className="space-y-3">
          {/* Relation Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: `Tất cả (${bots.length})` },
                { id: 'ally', label: 'Cùng Liên minh' },
                { id: 'friendly', label: 'Thân thiện / NAP' },
                { id: 'hostile', label: 'Thù địch / Chiến tranh' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBotFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border shrink-0 transition ${
                  botFilter === f.id
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-space-900 border-space-800 text-slate-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredBots.length === 0 ? (
            <div className="bg-space-900/80 border border-space-800 rounded-2xl p-5 text-center text-xs text-slate-400">
              Không có đế chế nào khớp bộ lọc này.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredBots.map((bot) => {
                const rel = getRelation(state, humanPlayer.id, bot.id);
                const relInfo = getRelationLabelVi(rel);
                const relPct = Math.round(((rel + 100) / 200) * 100);
                const arch = bot.botArchetype ? ARCHETYPE_LABELS_VI[bot.botArchetype] : null;
                const botAlly = bot.allianceId ? state.alliances[bot.allianceId] : null;
                const isSameAlly = areAllies(state, humanPlayer.id, bot.id);
                const hasNap = hasActivePact(state, humanPlayer.id, bot.id, 'nap');
                const atWar = hasActivePact(state, humanPlayer.id, bot.id, 'war');
                const powerComp = getPowerComparison(bot);
                const homeCoords = getBotHomeCoords(bot.id);
                const isExpanded = expandedBotId === bot.id;
                const panelMode = activeBotPanel?.botId === bot.id ? activeBotPanel.mode : null;

                return (
                  <div
                    key={bot.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      atWar
                        ? 'bg-rose-500/10 border-rose-500/45'
                        : isSameAlly
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-space-900/90 border-space-700/80'
                    }`}
                  >
                    {/* Header Row */}
                    <button
                      type="button"
                      onClick={() => setExpandedBotId(isExpanded ? null : bot.id)}
                      className="w-full text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={getLifeformEmblemAsset(bot.primaryRace)}
                            alt={bot.primaryRace}
                            className="w-10 h-10 rounded-xl object-cover border border-white/15 bg-space-950 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-bold text-white truncate">
                                {bot.name}
                              </span>
                              {botAlly && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-space-800 border border-space-600 text-sky-300 font-mono font-bold">
                                  [{botAlly.tag}]
                                </span>
                              )}
                              {arch && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold ${arch.badge}`}
                                >
                                  {arch.name}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400 flex-wrap">
                              <span>{LIFEFORMS_CATALOG[bot.primaryRace].nameVi}</span>
                              {homeCoords && (
                                <>
                                  <span>•</span>
                                  <span className="font-mono text-slate-300">
                                    {formatCoords(homeCoords)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 flex flex-col items-end gap-1">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold ${powerComp.cls}`}
                          >
                            {powerComp.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            Quân sự: {formatCompact(bot.points.military)}
                          </span>
                        </div>
                      </div>

                      {/* Relation Bar */}
                      <div className="mt-2.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`font-semibold ${relInfo.colorClass}`}>
                              {relInfo.label} ({rel > 0 ? `+${rel}` : rel})
                            </span>
                            {isSameAlly && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                Đồng minh
                              </span>
                            )}
                            {hasNap && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                                NAP
                              </span>
                            )}
                            {atWar && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 font-bold">
                                Chiến tranh
                              </span>
                            )}
                          </div>
                          <span className="text-slate-400 inline-flex items-center gap-0.5 text-[10px]">
                            {isExpanded ? 'Ẩn thao tác' : 'Ngoại giao'}
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </div>

                        <div className="relative w-full h-1.5 bg-space-950 rounded-full overflow-hidden border border-space-800">
                          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-600 z-10" />
                          <div
                            className={`h-full transition-all ${
                              rel >= 25
                                ? 'bg-emerald-400'
                                : rel >= -15
                                  ? 'bg-sky-400'
                                  : 'bg-rose-500'
                            }`}
                            style={{ width: `${relPct}%` }}
                          />
                        </div>
                      </div>
                    </button>

                    {/* Structured Diplomacy Action Buttons */}
                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-space-800 space-y-2.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={hasNap}
                            onClick={() =>
                              store.performDiplomacy({
                                targetBotId: bot.id,
                                actionType: 'propose_nap',
                              })
                            }
                            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-200 text-[11px] font-semibold disabled:opacity-40"
                          >
                            <Handshake className="w-3.5 h-3.5" />
                            {hasNap ? 'Đã ký NAP' : 'Đề nghị NAP'}
                          </button>

                          {botAlly && !isSameAlly ? (
                            <button
                              type="button"
                              onClick={() =>
                                store.performDiplomacy({
                                  targetBotId: bot.id,
                                  actionType: 'propose_alliance_join',
                                })
                              }
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-[11px] font-semibold"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Xin vào [{botAlly.tag}]
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!myAlliance || Boolean(botAlly)}
                              onClick={() =>
                                store.performDiplomacy({
                                  targetBotId: bot.id,
                                  actionType: 'invite_alliance',
                                })
                              }
                              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-[11px] font-semibold disabled:opacity-40"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              {isSameAlly ? 'Cùng Liên minh' : 'Mời vào LM'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setActiveBotPanel(
                                panelMode === 'trade' ? null : { botId: bot.id, mode: 'trade' }
                              )
                            }
                            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-semibold ${
                              panelMode === 'trade'
                                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                            }`}
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            Trao đổi tài nguyên
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              store.performDiplomacy({
                                targetBotId: bot.id,
                                actionType: 'demand_tribute',
                              })
                            }
                            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-orange-500/15 border border-orange-500/35 text-orange-200 text-[11px] font-semibold"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            Đòi cống nạp
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              store.performDiplomacy({
                                targetBotId: bot.id,
                                actionType: 'request_acs_defend',
                              })
                            }
                            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-teal-500/15 border border-teal-500/35 text-teal-200 text-[11px] font-semibold"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            Xin ACS Thủ
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setActiveBotPanel(
                                panelMode === 'acs_attack'
                                  ? null
                                  : { botId: bot.id, mode: 'acs_attack' }
                              )
                            }
                            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-semibold ${
                              panelMode === 'acs_attack'
                                ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                                : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-200'
                            }`}
                          >
                            <Swords className="w-3.5 h-3.5" />
                            Xin ACS Công
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setActiveBotPanel(
                                panelMode === 'chat' ? null : { botId: bot.id, mode: 'chat' }
                              )
                            }
                            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-semibold ${
                              panelMode === 'chat'
                                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                                : 'bg-space-800 border-space-700 text-slate-200'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Nhắn tin
                          </button>

                          <button
                            type="button"
                            disabled={atWar}
                            onClick={() =>
                              store.performDiplomacy({
                                targetBotId: bot.id,
                                actionType: 'declare_war',
                              })
                            }
                            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-rose-500/20 border border-rose-500/45 text-rose-200 text-[11px] font-semibold disabled:opacity-40"
                          >
                            <Flame className="w-3.5 h-3.5" />
                            {atWar ? 'Đang chiến tranh' : 'Tuyên chiến'}
                          </button>
                        </div>

                        {/* Sub-panel: Trade */}
                        {panelMode === 'trade' && (
                          <div className="bg-space-950/90 border border-amber-500/35 rounded-xl p-3 space-y-2.5">
                            <div className="text-xs font-bold text-amber-300">
                              Đề nghị giao thương (Tỷ giá chuẩn ~ 1 M : 1.5 C : 2.5 D)
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {(['metal', 'crystal', 'deuterium'] as const).map((k) => (
                                <div key={`offer_${k}`}>
                                  <label className="block text-[10px] text-slate-400 mb-0.5">
                                    Gửi {k === 'metal' ? 'M' : k === 'crystal' ? 'C' : 'D'}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={offerRes[k]}
                                    onChange={(e) =>
                                      setOfferRes((prev) => ({
                                        ...prev,
                                        [k]: Math.max(0, Number(e.target.value) || 0),
                                      }))
                                    }
                                    className="w-full bg-space-900 border border-space-700 rounded-lg px-2 py-1 text-xs font-mono text-white"
                                  />
                                </div>
                              ))}
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {(['metal', 'crystal', 'deuterium'] as const).map((k) => (
                                <div key={`req_${k}`}>
                                  <label className="block text-[10px] text-slate-400 mb-0.5">
                                    Nhận {k === 'metal' ? 'M' : k === 'crystal' ? 'C' : 'D'}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={reqRes[k]}
                                    onChange={(e) =>
                                      setReqRes((prev) => ({
                                        ...prev,
                                        [k]: Math.max(0, Number(e.target.value) || 0),
                                      }))
                                    }
                                    className="w-full bg-space-900 border border-space-700 rounded-lg px-2 py-1 text-xs font-mono text-white"
                                  />
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  store.performDiplomacy({
                                    targetBotId: bot.id,
                                    actionType: 'offer_trade',
                                    offer: offerRes,
                                    request: reqRes,
                                  })
                                ) {
                                  setActiveBotPanel(null);
                                }
                              }}
                              className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-space-950 font-bold text-xs"
                            >
                              Gửi Đề Nghị Giao Thương
                            </button>
                          </div>
                        )}

                        {/* Sub-panel: ACS Attack Target */}
                        {panelMode === 'acs_attack' && (
                          <div className="bg-space-950/90 border border-indigo-500/35 rounded-xl p-3 space-y-2">
                            <div className="text-xs font-bold text-indigo-300">
                              Chọn tọa độ mục tiêu để {bot.name} phối hợp ACS Công
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  Thiên hà
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={state.settings.galaxies}
                                  value={acsCoords.galaxy}
                                  onChange={(e) =>
                                    setAcsCoords((p) => ({
                                      ...p,
                                      galaxy: Number(e.target.value) || 1,
                                    }))
                                  }
                                  className="w-full bg-space-900 border border-space-700 rounded-lg px-2 py-1 text-xs font-mono text-white text-center"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  Hệ sao
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={state.settings.systemsPerGalaxy}
                                  value={acsCoords.system}
                                  onChange={(e) =>
                                    setAcsCoords((p) => ({
                                      ...p,
                                      system: Number(e.target.value) || 1,
                                    }))
                                  }
                                  className="w-full bg-space-900 border border-space-700 rounded-lg px-2 py-1 text-xs font-mono text-white text-center"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  Vị trí
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={15}
                                  value={acsCoords.position}
                                  onChange={(e) =>
                                    setAcsCoords((p) => ({
                                      ...p,
                                      position: Number(e.target.value) || 1,
                                    }))
                                  }
                                  className="w-full bg-space-900 border border-space-700 rounded-lg px-2 py-1 text-xs font-mono text-white text-center"
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  store.performDiplomacy({
                                    targetBotId: bot.id,
                                    actionType: 'request_acs_attack',
                                    targetCoords: acsCoords,
                                  })
                                ) {
                                  setActiveBotPanel(null);
                                }
                              }}
                              className="w-full py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs"
                            >
                              Yêu Cầu Liên Kích {formatCoords(acsCoords)}
                            </button>
                          </div>
                        )}

                        {/* Sub-panel: Chat */}
                        {panelMode === 'chat' && (
                          <div className="bg-space-950/90 border border-cyan-500/35 rounded-xl p-3 space-y-2">
                            <div className="text-xs font-bold text-cyan-300">
                              Gửi thông điệp tới {bot.name}
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                placeholder="Nhập lời nhắn ngoại giao..."
                                maxLength={180}
                                className="flex-1 bg-space-900 border border-space-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    store.performDiplomacy({
                                      targetBotId: bot.id,
                                      actionType: 'chat',
                                      customText: chatInput.trim() || undefined,
                                    })
                                  ) {
                                    setChatInput('');
                                    setActiveBotPanel(null);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-space-950 font-bold text-xs inline-flex items-center gap-1"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Gửi
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ALLIANCES */}
      {subTab === 'alliances' && (
        <div className="space-y-3">
          {/* Your Current Alliance or Create New */}
          {myAlliance ? (
            <section className="bg-gradient-to-br from-emerald-500/15 via-space-900 to-space-950 border border-emerald-500/40 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-mono text-xs font-bold">
                      [{myAlliance.tag}]
                    </span>
                    <h3 className="text-base font-bold text-white">{myAlliance.name}</h3>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{myAlliance.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => store.leaveMyAlliance()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-semibold shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Rời LM
                </button>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Thành viên ({myAlliance.memberIds.length})
                </div>
                {myAlliance.memberIds.map((mId) => {
                  const member = state.players[mId];
                  if (!member) return null;
                  const isLeader = myAlliance.leaderId === mId;
                  const arch = member.botArchetype ? ARCHETYPE_LABELS_VI[member.botArchetype] : null;
                  return (
                    <div
                      key={mId}
                      className="flex items-center justify-between gap-2 bg-space-950/70 border border-space-800 rounded-xl px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={getLifeformEmblemAsset(member.primaryRace)}
                          alt={member.primaryRace}
                          className="w-6 h-6 rounded-full object-cover shrink-0"
                        />
                        <span className="font-semibold text-white truncate">{member.name}</span>
                        {isLeader && (
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        {arch && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded border ${arch.badge}`}>
                            {arch.name}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-amber-300 shrink-0">
                        {formatCompact(member.points.total)}đ
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="bg-space-900/90 border border-space-700/80 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Bạn chưa thuộc Liên minh nào</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Thành lập liên minh riêng hoặc xin gia nhập một liên minh bên dưới để phối hợp ACS.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateAlliance((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-cyan-500 text-space-950 text-xs font-bold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tạo LM
                </button>
              </div>

              {showCreateAlliance && (
                <form onSubmit={handleCreateAllianceSubmit} className="space-y-2.5 pt-2 border-t border-space-800">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Tag (2–6 ký tự)</label>
                      <input
                        type="text"
                        value={allyTag}
                        onChange={(e) => setAllyTag(e.target.value.toUpperCase())}
                        maxLength={6}
                        placeholder="NOVA"
                        required
                        className="w-full bg-space-950 border border-space-700 rounded-xl px-2.5 py-2 text-xs font-mono text-white uppercase"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-slate-400 mb-1">Tên Liên minh</label>
                      <input
                        type="text"
                        value={allyName}
                        onChange={(e) => setAllyName(e.target.value)}
                        maxLength={32}
                        placeholder="Hội Đồng Tinh Vân"
                        required
                        className="w-full bg-space-950 border border-space-700 rounded-xl px-2.5 py-2 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Mô tả</label>
                    <input
                      type="text"
                      value={allyDesc}
                      onChange={(e) => setAllyDesc(e.target.value)}
                      maxLength={120}
                      placeholder="Khẩu hiệu hoặc mục tiêu của liên minh..."
                      className="w-full bg-space-950 border border-space-700 rounded-xl px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-space-950 font-bold text-xs"
                  >
                    Xác Nhận Thành Lập Liên Minh
                  </button>
                </form>
              )}
            </section>
          )}

          {/* All Alliances Browser */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
              Tất cả Liên minh trong Thiên Hà ({allAlliances.length})
            </div>

            {allAlliances.map((ally) => {
              const totalPts = ally.memberIds.reduce(
                (acc, id) => acc + (state.players[id]?.points.total ?? 0),
                0
              );
              const isMine = myAlliance?.id === ally.id;
              const expanded = expandedAllianceId === ally.id;
              const contactBotId = ally.memberIds.find((id) => state.players[id]?.isBot);

              return (
                <div
                  key={ally.id}
                  className={`rounded-2xl border p-3.5 space-y-2 ${
                    isMine
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-space-900/90 border-space-700/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedAllianceId(expanded ? null : ally.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-space-800 border border-space-600 text-sky-300 font-mono text-xs font-bold">
                          [{ally.tag}]
                        </span>
                        <span className="font-bold text-sm text-white truncate">{ally.name}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">{ally.description}</p>
                      <div className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-2">
                        <span>{ally.memberIds.length} thành viên</span>
                        <span>•</span>
                        <span className="font-mono text-amber-300">{formatCompact(totalPts)} điểm</span>
                      </div>
                    </button>

                    {!isMine && contactBotId && (
                      <button
                        type="button"
                        onClick={() =>
                          store.performDiplomacy({
                            targetBotId: contactBotId,
                            actionType: 'propose_alliance_join',
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold shrink-0"
                      >
                        Xin gia nhập
                      </button>
                    )}
                  </div>

                  {expanded && (
                    <div className="pt-2 border-t border-space-800 space-y-1.5">
                      {ally.memberIds.map((mId) => {
                        const m = state.players[mId];
                        if (!m) return null;
                        return (
                          <div
                            key={mId}
                            className="flex items-center justify-between text-xs px-2 py-1.5 rounded-lg bg-space-950/70"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <img
                                src={getLifeformEmblemAsset(m.primaryRace)}
                                alt={m.primaryRace}
                                className="w-5 h-5 rounded-full object-cover"
                              />
                              <span className="text-slate-200 truncate">{m.name}</span>
                              {ally.leaderId === mId && (
                                <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-amber-300">
                              {formatCompact(m.points.total)}đ
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: MESSAGES & COMBAT REPORTS */}
      {subTab === 'messages' && (
        <div className="space-y-3">
          {/* Category Filters + Mark All Read */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
              {MSG_CATEGORIES.map((c) => {
                const unread = unreadByCat(c.id);
                const active = msgFilter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMsgFilter(c.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border shrink-0 transition ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-space-900 border-space-800 text-slate-400'
                    }`}
                  >
                    <span>{c.label}</span>
                    {unread > 0 && (
                      <span className="px-1.5 rounded-full bg-cyan-500 text-space-950 text-[10px] font-bold">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {store.unreadMessagesCount > 0 && (
              <button
                type="button"
                onClick={() => store.markAllMessagesRead()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-space-800 border border-space-700 text-cyan-300 text-[11px] font-semibold shrink-0"
                title="Đánh dấu tất cả đã đọc"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Đọc hết
              </button>
            )}
          </div>

          {filteredMessages.length === 0 ? (
            <div className="bg-space-900/80 border border-space-800 rounded-2xl p-6 text-center text-xs text-slate-400">
              Hộp thư trống. Các báo cáo chiến đấu, do thám và thư ngoại giao sẽ xuất hiện tại đây.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMessages.map((msg) => {
                const expanded = Boolean(expandedMsgIds[msg.id]);
                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border transition ${
                      !msg.read
                        ? 'bg-space-800/90 border-cyan-500/45'
                        : 'bg-space-900/90 border-space-700/80'
                    }`}
                  >
                    <div className="p-3 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpandMessage(msg)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {!msg.read && (
                            <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                          )}
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded border font-semibold ${
                              CATEGORY_BADGE[msg.category]
                            }`}
                          >
                            {CATEGORY_LABEL_VI[msg.category]}
                          </span>
                          <span className="text-[11px] text-slate-400 truncate">
                            {msg.fromName}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            • {formatTimeAgo(msg.timestamp, now)}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-white mt-1 leading-snug">
                          {msg.subject}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleExpandMessage(msg)}
                          className="p-1.5 rounded-lg bg-space-950/70 text-slate-400 hover:text-white"
                        >
                          {expanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => store.deleteMessage(msg.id)}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                          title="Xóa thư"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="px-3 pb-3 pt-2 border-t border-space-800 space-y-3">
                        <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                          {msg.body}
                        </p>

                        {msg.actionPayload && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-space-950 border border-space-700 text-[11px]">
                            <span className="text-slate-400">Trạng thái:</span>
                            <span
                              className={
                                msg.actionPayload.status === 'accepted'
                                  ? 'text-emerald-400 font-bold'
                                  : msg.actionPayload.status === 'rejected'
                                    ? 'text-rose-400 font-bold'
                                    : 'text-amber-300 font-bold'
                              }
                            >
                              {msg.actionPayload.status === 'accepted'
                                ? 'Chấp thuận'
                                : msg.actionPayload.status === 'rejected'
                                  ? 'Từ chối'
                                  : 'Đang chờ'}
                            </span>
                          </div>
                        )}

                        {msg.combatReport && (
                          <CombatReportCard report={msg.combatReport} />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const CombatReportCard: React.FC<{ report: CombatResult }> = ({ report }) => {
  const [showRounds, setShowRounds] = useState(false);

  const winnerBanner =
    report.winner === 'attacker'
      ? { text: 'Bên Tấn Công Toàn Thắng', cls: 'bg-rose-500/20 border-rose-500/40 text-rose-200' }
      : report.winner === 'defender'
        ? { text: 'Bên Phòng Thủ Thắng Lợi', cls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200' }
        : { text: 'Trận Chiến Bất Phân Thắng Bại (Hòa)', cls: 'bg-amber-500/20 border-amber-500/40 text-amber-200' };

  const atkRem = summarizeUnitMap(report.attackerRemaining);
  const defRem = summarizeUnitMap(report.defenderRemaining);

  return (
    <div className="rounded-xl bg-space-950/90 border border-space-700 p-3 space-y-2.5">
      <div className={`px-3 py-1.5 rounded-lg border text-xs font-bold text-center ${winnerBanner.cls}`}>
        {winnerBanner.text} ({report.rounds.length} hiệp)
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="bg-space-900 rounded-lg p-2 border border-space-800">
          <div className="text-slate-400">Tổn thất Công</div>
          <div className="font-mono text-rose-300 font-semibold mt-0.5">
            {formatResourcesInline(report.attackerLosses)}
          </div>
        </div>
        <div className="bg-space-900 rounded-lg p-2 border border-space-800">
          <div className="text-slate-400">Tổn thất Thủ</div>
          <div className="font-mono text-amber-300 font-semibold mt-0.5">
            {formatResourcesInline(report.defenderLosses)}
          </div>
        </div>
        <div className="bg-space-900 rounded-lg p-2 border border-space-800">
          <div className="text-slate-400">Chiến lợi phẩm</div>
          <div className="font-mono text-emerald-300 font-semibold mt-0.5">
            {formatResourcesInline(report.loot)}
          </div>
        </div>
        <div className="bg-space-900 rounded-lg p-2 border border-space-800">
          <div className="text-slate-400">Bãi mảnh vỡ</div>
          <div className="font-mono text-sky-300 font-semibold mt-0.5">
            {formatCompact(report.debrisCreated.metal)} M • {formatCompact(report.debrisCreated.crystal)} C
          </div>
        </div>
      </div>

      {/* Moon Chance */}
      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-[11px]">
        <span className="text-indigo-200">
          Cơ hội hình thành Mặt Trăng: <strong>{report.moonChance}%</strong>
        </span>
        {report.moonCreated && (
          <span className="px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-100 font-bold">
            ☾ Đã tạo Mặt Trăng!
          </span>
        )}
      </div>

      {/* Survivors */}
      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div className="bg-space-900/70 rounded-lg p-2 border border-space-800">
          <div className="font-bold text-slate-300 mb-1">Công còn lại</div>
          {atkRem.length === 0 ? (
            <span className="text-rose-400">Bị tiêu diệt toàn bộ</span>
          ) : (
            <div className="space-y-0.5 text-slate-300">
              {atkRem.map((u) => (
                <div key={u.id} className="flex justify-between gap-1">
                  <span className="truncate">{u.name}</span>
                  <span className="font-mono text-cyan-300">{formatCompact(u.count)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="bg-space-900/70 rounded-lg p-2 border border-space-800">
          <div className="font-bold text-slate-300 mb-1">Thủ còn lại</div>
          {defRem.length === 0 ? (
            <span className="text-rose-400">Bị tiêu diệt toàn bộ</span>
          ) : (
            <div className="space-y-0.5 text-slate-300">
              {defRem.map((u) => (
                <div key={u.id} className="flex justify-between gap-1">
                  <span className="truncate">{u.name}</span>
                  <span className="font-mono text-emerald-300">{formatCompact(u.count)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expandable 6-round details */}
      <button
        type="button"
        onClick={() => setShowRounds((v) => !v)}
        className="w-full py-1.5 rounded-lg bg-space-800 hover:bg-space-700 text-[11px] font-semibold text-cyan-300 flex items-center justify-center gap-1"
      >
        {showRounds ? 'Ẩn chi tiết từng hiệp' : `Xem chi tiết ${report.rounds.length} hiệp chiến đấu`}
        {showRounds ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {showRounds && (
        <div className="space-y-2">
          {report.rounds.map((r) => {
            const aTotal = Object.values(r.attackerRemaining).reduce((s, v) => s + (v ?? 0), 0);
            const dTotal = Object.values(r.defenderRemaining).reduce((s, v) => s + (v ?? 0), 0);
            return (
              <div
                key={r.round}
                className="bg-space-900/90 border border-space-800 rounded-lg p-2 text-[10px] space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-slate-200">
                  <span>Hiệp {r.round}</span>
                  <span className="font-mono text-slate-400">
                    Còn lại: Công {formatCompact(aTotal)} • Thủ {formatCompact(dTotal)}
                  </span>
                </div>
                <div className="text-rose-300/90">
                  Công bắn <strong>{formatCompact(r.attackerShots)}</strong> phát (ST{' '}
                  <strong>{formatCompact(r.attackerDamage)}</strong>), khiên Thủ chặn{' '}
                  <strong>{formatCompact(r.defenderAbsorbed)}</strong>.
                </div>
                <div className="text-emerald-300/90">
                  Thủ bắn <strong>{formatCompact(r.defenderShots)}</strong> phát (ST{' '}
                  <strong>{formatCompact(r.defenderDamage)}</strong>), khiên Công chặn{' '}
                  <strong>{formatCompact(r.attackerAbsorbed)}</strong>.
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
