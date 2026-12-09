import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BuildingId,
  CharacterClass,
  Coordinates,
  DefenseId,
  DiplomacyActionType,
  FleetMission,
  FleetMissionType,
  GameState,
  LifeformRace,
  OfficerId,
  Planet,
  Player,
  ResearchId,
  ResourceType,
  Resources,
  ShipId,
  ShipMap,
  ShopItemId,
  UniverseSettings,
} from '../types/game';
import {
  cancelQueueItem,
  cancelResearch,
  createNewUniverse,
  getPlayerPlanets,
  shiftAllTimestamps,
  startBuildingUpgrade,
  startLifeformBuildingUpgrade,
  startResearchUpgrade,
  startShipyardBuild,
  tickUniverse,
  upgradeLifeformTech,
} from '../engine/economy';
import {
  dispatchFleet,
  scanPhalanx as scanPhalanxEngine,
  useJumpGate as useJumpGateEngine,
} from '../engine/fleet';
import {
  STARTING_DARK_MATTER,
  activateShopItem as activateShopItemEngine,
  buyShopItem as buyShopItemEngine,
  claimDailyDarkMatter as claimDailyDarkMatterEngine,
  grantSandboxDarkMatter as grantSandboxDarkMatterEngine,
  hireOfficer as hireOfficerEngine,
} from '../engine/shop';
import {
  activateRaceSkill as activateRaceSkillEngine,
  switchPlanetLifeformRace,
} from '../engine/lifeforms';
import {
  acceptContract as acceptContractEngine,
  buyBlackMarketOffer as buyBlackMarketOfferEngine,
  claimContractReward as claimContractRewardEngine,
  claimQuestReward as claimQuestRewardEngine,
  completeDeliverContract as completeDeliverContractEngine,
  ensureEconomyHub,
  exchangeResources as exchangeResourcesEngine,
  incrementQuestProgress,
  placeAuctionBid as placeAuctionBidEngine,
  toggleTradeAgreement as toggleTradeAgreementEngine,
} from '../engine/economyHub';
import { SHOP_ITEMS } from '../data/shopCatalog';
import {
  createPlayerAlliance,
  executeDiplomacyAction,
  generateOptionalOllamaReply,
  leaveAlliance,
} from '../ai/diplomacy';
import {
  clearGameState,
  downloadSaveFile,
  exportGameStateJson,
  importGameStateJson,
  loadGameState,
  saveGameState,
} from '../storage/db';

export interface ToastNotice {
  id: number;
  type: 'ok' | 'error';
  text: string;
}

function cloneState(s: GameState): GameState {
  if (typeof structuredClone === 'function') {
    return structuredClone(s);
  }
  return JSON.parse(JSON.stringify(s)) as GameState;
}

export function useGameStore() {
  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePlanetId, setActivePlanetId] = useState<string>('');
  const [now, setNow] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const stateRef = useRef<GameState | null>(null);
  const lastPausedAtRef = useRef<number | null>(null);
  const lastHiddenAtRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  stateRef.current = state;

  const notify = useCallback((type: 'ok' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const scheduleAutosave = useCallback((nextState: GameState, immediate = false) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      void saveGameState(nextState);
      return;
    }
    saveTimerRef.current = window.setTimeout(() => {
      void saveGameState(nextState);
      saveTimerRef.current = null;
    }, 2500);
  }, []);

  // Load persisted save on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const loaded = await loadGameState();
      if (!active) return;

      if (loaded) {
        const currentNow = Date.now();
        const copy = cloneState(loaded);
        const human = copy.players[copy.humanPlayerId];
        if (human && human.darkMatter === undefined) {
          human.darkMatter = STARTING_DARK_MATTER;
        }
        if (human && human.morale === undefined) {
          human.morale = 70;
        }
        if (human && human.warHeat === undefined) {
          human.warHeat = 0;
        }
        ensureEconomyHub(copy, currentNow);

        if (copy.settings.pauseWhenClosed && !copy.paused) {
          const offlineDelta = Math.max(0, currentNow - copy.lastSavedAt);
          shiftAllTimestamps(copy, offlineDelta);
        } else if (!copy.paused) {
          tickUniverse(copy, currentNow);
        }

        const owned = getPlayerPlanets(copy, copy.humanPlayerId);
        setState(copy);
        setActivePlanetId(owned[0]?.id ?? '');
        setNow(currentNow);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  // 1-second real-time simulation loop
  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = stateRef.current;
      const t = Date.now();
      setNow(t);
      if (!current || current.paused) return;

      const next = cloneState(current);
      tickUniverse(next, t);
      setState(next);

      // Periodic autosave roughly every 8 seconds during normal play
      if (t - next.lastSavedAt > 8000) {
        next.lastSavedAt = t;
        void saveGameState(next);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  // Offline catch-up on visibilitychange (mobile app resume / background)
  useEffect(() => {
    const onVisibility = () => {
      const current = stateRef.current;
      if (!current) return;

      if (document.visibilityState === 'hidden') {
        lastHiddenAtRef.current = Date.now();
        void saveGameState(current);
      } else if (document.visibilityState === 'visible') {
        const resumeNow = Date.now();
        const copy = cloneState(current);
        if (copy.settings.pauseWhenClosed && lastHiddenAtRef.current && !copy.paused) {
          const hiddenDelta = Math.max(0, resumeNow - lastHiddenAtRef.current);
          shiftAllTimestamps(copy, hiddenDelta);
        } else if (!copy.paused) {
          tickUniverse(copy, resumeNow);
        }
        lastHiddenAtRef.current = null;
        setNow(resumeNow);
        setState(copy);
        scheduleAutosave(copy, true);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [scheduleAutosave]);

  const mutateState = useCallback(
    (
      fn: (draft: GameState, t: number) => { ok: boolean; error?: string; okMsg?: string },
      immediateSave = true
    ): boolean => {
      const current = stateRef.current;
      if (!current) return false;
      const t = Date.now();
      const draft = cloneState(current);
      if (!draft.paused) {
        tickUniverse(draft, t);
      }
      const res = fn(draft, t);
      if (!res.ok) {
        if (res.error) notify('error', res.error);
        return false;
      }
      setNow(t);
      setState(draft);
      scheduleAutosave(draft, immediateSave);
      if (res.okMsg) notify('ok', res.okMsg);
      return true;
    },
    [notify, scheduleAutosave]
  );

  // Derived selectors
  const humanPlayer: Player | null = useMemo(() => {
    if (!state) return null;
    return state.players[state.humanPlayerId] ?? null;
  }, [state]);

  const myPlanets: Planet[] = useMemo(() => {
    if (!state) return [];
    const owned = getPlayerPlanets(state, state.humanPlayerId);
    // Keep normal planets first, with each planet's Moon listed immediately underneath it
    const normals = owned.filter((p) => !p.coords.isMoon);
    const moons = owned.filter((p) => p.coords.isMoon);
    const ordered: Planet[] = [];
    const placedMoons = new Set<string>();
    for (const p of normals) {
      ordered.push(p);
      const childMoon = moons.find(
        (m) =>
          m.parentPlanetId === p.id ||
          (m.coords.galaxy === p.coords.galaxy &&
            m.coords.system === p.coords.system &&
            m.coords.position === p.coords.position)
      );
      if (childMoon) {
        ordered.push(childMoon);
        placedMoons.add(childMoon.id);
      }
    }
    for (const m of moons) {
      if (!placedMoons.has(m.id)) ordered.push(m);
    }
    return ordered;
  }, [state]);

  const activePlanet: Planet | null = useMemo(() => {
    if (!state) return null;
    if (activePlanetId && state.planets[activePlanetId]?.ownerId === state.humanPlayerId) {
      return state.planets[activePlanetId];
    }
    return myPlanets[0] ?? null;
  }, [state, activePlanetId, myPlanets]);

  const unreadMessagesCount = useMemo(() => {
    if (!state) return 0;
    return state.messages.filter((m) => m.toId === state.humanPlayerId && !m.read).length;
  }, [state]);

  const incomingAttackCount = useMemo(() => {
    if (!state) return 0;
    const myIds = new Set(myPlanets.map((p) => p.id));
    return state.fleets.filter(
      (f) =>
        !f.returning &&
        (f.mission === 'attack' || f.mission === 'acs_attack') &&
        f.targetPlanetId &&
        myIds.has(f.targetPlanetId)
    ).length;
  }, [state, myPlanets]);

  const claimableTradeCount = useMemo(() => {
    const hub = state?.economyHub;
    if (!hub) return 0;
    const questsReady = hub.quests.filter((q) => !q.claimed && q.current >= q.target).length;
    const contractsReady = hub.contracts.filter((c) => c.status === 'completed').length;
    return questsReady + contractsReady;
  }, [state]);

  // Actions
  const startNewGame = useCallback(
    (
      playerName: string,
      characterClass: CharacterClass,
      primaryRace: LifeformRace,
      customSettings?: Partial<UniverseSettings>
    ) => {
      const fresh = createNewUniverse(playerName, characterClass, primaryRace, customSettings);
      const owned = getPlayerPlanets(fresh, fresh.humanPlayerId);
      setState(fresh);
      setActivePlanetId(owned[0]?.id ?? '');
      setNow(Date.now());
      void saveGameState(fresh);
      notify('ok', 'Đã khởi tạo Thiên Hà mới! Chúc Chỉ huy thắng lợi.');
    },
    [notify]
  );

  const togglePause = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    const t = Date.now();
    const draft = cloneState(current);
    if (!draft.paused) {
      tickUniverse(draft, t);
      draft.paused = true;
      lastPausedAtRef.current = t;
    } else {
      const pausedDelta = lastPausedAtRef.current ? Math.max(0, t - lastPausedAtRef.current) : 0;
      shiftAllTimestamps(draft, pausedDelta);
      draft.paused = false;
      lastPausedAtRef.current = null;
    }
    setNow(t);
    setState(draft);
    scheduleAutosave(draft, true);
  }, [scheduleAutosave]);

  const upgradeBuilding = useCallback(
    (buildingId: BuildingId) => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = startBuildingUpgrade(draft, activePlanet.id, buildingId, t);
        if (res.ok) incrementQuestProgress(draft, 'daily_build', 1);
        return res.ok ? { ok: true, okMsg: 'Đã đưa công trình vào hàng chờ xây dựng.' } : res;
      });
    },
    [activePlanet, mutateState]
  );

  const upgradeLifeformBuilding = useCallback(
    (lfBuildingId: string) => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = startLifeformBuildingUpgrade(draft, activePlanet.id, lfBuildingId, t);
        if (res.ok) incrementQuestProgress(draft, 'daily_build', 1);
        return res.ok ? { ok: true, okMsg: 'Đã bắt đầu nâng cấp công trình Chủng tộc.' } : res;
      });
    },
    [activePlanet, mutateState]
  );

  const upgradeLifeformTechAction = useCallback(
    (techId: string) => {
      if (!activePlanet) return false;
      return mutateState((draft) => {
        const res = upgradeLifeformTech(draft, activePlanet.id, techId);
        if (res.ok) incrementQuestProgress(draft, 'daily_research', 1);
        return res.ok ? { ok: true, okMsg: 'Đã nâng cấp Công nghệ Chủng tộc!' } : res;
      });
    },
    [activePlanet, mutateState]
  );

  const switchLifeformRace = useCallback(
    (newRace: LifeformRace) => {
      if (!activePlanet) return false;
      return mutateState((draft) => {
        const p = draft.planets[activePlanet.id];
        if (!p) return { ok: false, error: 'Không tìm thấy hành tinh.' };
        const res = switchPlanetLifeformRace(p, newRace);
        return res.ok ? { ok: true, okMsg: 'Đã chuyển đổi Chủng tộc trên hành tinh!' } : res;
      });
    },
    [activePlanet, mutateState]
  );

  const activateRaceSkill = useCallback((): boolean => {
    if (!activePlanet) return false;
    return mutateState((draft, t) => {
      const res = activateRaceSkillEngine(draft, activePlanet.id, t);
      return res.ok
        ? {
            ok: true,
            okMsg: `Đã kích hoạt Tuyệt Chiêu Chủng Tộc: ${res.skillName ?? 'Thành công'}!`,
          }
        : { ok: false, error: res.error };
    });
  }, [activePlanet, mutateState]);

  const startResearch = useCallback(
    (researchId: ResearchId) => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = startResearchUpgrade(draft, draft.humanPlayerId, activePlanet.id, researchId, t);
        if (res.ok) incrementQuestProgress(draft, 'daily_research', 1);
        return res.ok ? { ok: true, okMsg: 'Đã bắt đầu nghiên cứu công nghệ.' } : res;
      });
    },
    [activePlanet, mutateState]
  );

  const cancelResearchAction = useCallback(() => {
    if (!activePlanet) return false;
    return mutateState((draft) => {
      const res = cancelResearch(draft, draft.humanPlayerId, activePlanet.id);
      return res.ok ? { ok: true, okMsg: 'Đã hủy nghiên cứu và hoàn 85% tài nguyên.' } : res;
    });
  }, [activePlanet, mutateState]);

  const buildShipyard = useCallback(
    (unitType: 'ship' | 'defense', unitId: ShipId | DefenseId, count: number) => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = startShipyardBuild(draft, activePlanet.id, unitType, unitId, count, t);
        if (res.ok) incrementQuestProgress(draft, 'daily_shipyard', count);
        return res.ok
          ? { ok: true, okMsg: `Đã đặt đóng ${count} đơn vị tại Xưởng tàu.` }
          : res;
      });
    },
    [activePlanet, mutateState]
  );

  const cancelQueue = useCallback(
    (queueKind: 'building' | 'shipyard', itemId: string) => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = cancelQueueItem(draft, activePlanet.id, queueKind, itemId, t);
        return res.ok ? { ok: true, okMsg: 'Đã hủy hàng chờ và hoàn tài nguyên.' } : res;
      });
    },
    [activePlanet, mutateState]
  );

  const sendFleet = useCallback(
    (params: {
      targetCoords: Coordinates;
      mission: FleetMissionType;
      ships: ShipMap;
      cargo?: Resources;
      speedPercent?: number;
    }) => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = dispatchFleet(draft, {
          ownerId: draft.humanPlayerId,
          originPlanetId: activePlanet.id,
          targetCoords: params.targetCoords,
          mission: params.mission,
          ships: params.ships,
          cargo: params.cargo,
          speedPercent: params.speedPercent,
          now: t,
        });
        if (res.ok && params.mission === 'espionage') {
          incrementQuestProgress(draft, 'daily_spy', 1);
        }
        return res.ok
          ? { ok: true, okMsg: 'Hạm đội đã cất cánh thành công!' }
          : { ok: false, error: res.error ?? 'Không thể xuất kích hạm đội.' };
      });
    },
    [activePlanet, mutateState]
  );

  const scanPhalanx = useCallback(
    (
      targetCoords: Coordinates
    ): { ok: boolean; error?: string; range?: number; fleets?: FleetMission[] } => {
      if (!activePlanet) return { ok: false, error: 'Chưa chọn Mặt Trăng.' };
      let scanResult: { ok: boolean; error?: string; range?: number; fleets?: FleetMission[] } = {
        ok: false,
        error: 'Không thể quét Phalanx.',
      };
      mutateState((draft, t) => {
        const res = scanPhalanxEngine(draft, activePlanet.id, targetCoords, t);
        scanResult = res;
        return res.ok
          ? {
              ok: true,
              okMsg: `Quét Phalanx hoàn tất: phát hiện ${res.fleets?.length ?? 0} hạm đội.`,
            }
          : { ok: false, error: res.error };
      });
      return scanResult;
    },
    [activePlanet, mutateState]
  );

  const useJumpGate = useCallback(
    (toMoonId: string, ships: ShipMap): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = useJumpGateEngine(draft, activePlanet.id, toMoonId, ships, t);
        return res.ok
          ? {
              ok: true,
              okMsg: `Đã dịch chuyển tức thời ${res.transferredCount ?? 0} tàu qua Cổng Nhảy Không Gian!`,
            }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const hireOfficer = useCallback(
    (officerId: OfficerId, days: 7 | 30): boolean => {
      return mutateState((draft, t) => {
        const res = hireOfficerEngine(draft, officerId, days, t);
        return res.ok
          ? { ok: true, okMsg: `Đã kích hoạt Sĩ Quan VIP (${days} ngày)!` }
          : { ok: false, error: res.error };
      });
    },
    [mutateState]
  );

  const buyShopItem = useCallback(
    (itemId: ShopItemId, qty = 1): boolean => {
      return mutateState((draft) => {
        const res = buyShopItemEngine(draft, itemId, qty);
        return res.ok
          ? { ok: true, okMsg: `Đã mua vật phẩm vào túi đồ (hiện có: ${res.newCount ?? 1}).` }
          : { ok: false, error: res.error };
      });
    },
    [mutateState]
  );

  const activateShopItem = useCallback(
    (itemId: ShopItemId): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = activateShopItemEngine(draft, activePlanet.id, itemId, t);
        return res.ok
          ? { ok: true, okMsg: res.message ?? 'Đã kích hoạt vật phẩm!' }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const claimDailyDarkMatter = useCallback((): boolean => {
    return mutateState((draft, t) => {
      const res = claimDailyDarkMatterEngine(draft, t);
      return res.ok
        ? {
            ok: true,
            okMsg: `Đã nhận +${(res.amount ?? 10000).toLocaleString('vi-VN')} Vật Chất Tối hàng ngày!`,
          }
        : { ok: false, error: res.error };
    });
  }, [mutateState]);

  const grantSandboxDarkMatter = useCallback(
    (amount = 50_000): boolean => {
      return mutateState((draft) => {
        const res = grantSandboxDarkMatterEngine(draft, amount);
        return res.ok
          ? {
              ok: true,
              okMsg: `Đã nạp miễn phí +${(res.amount ?? amount).toLocaleString('vi-VN')} Vật Chất Tối (Sandbox)!`,
            }
          : { ok: false, error: res.error };
      });
    },
    [mutateState]
  );

  // Economy Hub Actions (Trade Agreements, Market, Black Market, Auction, Contracts, Quests)
  const toggleTradeAgreement = useCallback(
    (botId: string): boolean => {
      return mutateState((draft, t) => {
        const res = toggleTradeAgreementEngine(draft, botId, t);
        return res.ok ? { ok: true, okMsg: res.message } : { ok: false, error: res.error };
      });
    },
    [mutateState]
  );

  const exchangeResources = useCallback(
    (fromRes: ResourceType, toRes: ResourceType, amount: number): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = exchangeResourcesEngine(draft, activePlanet.id, fromRes, toRes, amount, t);
        return res.ok
          ? {
              ok: true,
              okMsg: `Quy đổi thành công! Nhận +${(res.received ?? 0).toLocaleString('vi-VN')} ${
                toRes === 'metal' ? 'Kim Loại' : toRes === 'crystal' ? 'Pha Lê' : 'Deuterium'
              }.`,
            }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const buyBlackMarketOffer = useCallback(
    (offerId: string): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = buyBlackMarketOfferEngine(draft, activePlanet.id, offerId, t);
        const name = res.itemId ? SHOP_ITEMS[res.itemId]?.nameVi : 'vật phẩm';
        return res.ok
          ? { ok: true, okMsg: `Đã mua ${name} từ Chợ Đen vào Túi Đồ!` }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const placeAuctionBid = useCallback(
    (bidResources: Resources): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = placeAuctionBidEngine(draft, activePlanet.id, bidResources, t);
        return res.ok
          ? {
              ok: true,
              okMsg: `Đã đặt giá đấu giá thành công! Mức dẫn đầu: ${(res.newBid ?? 0).toLocaleString('vi-VN')}.`,
            }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const acceptContract = useCallback(
    (contractId: string): boolean => {
      return mutateState((draft, t) => {
        const res = acceptContractEngine(draft, contractId, t);
        return res.ok
          ? { ok: true, okMsg: 'Đã nhận Hợp đồng Làm thuê!' }
          : { ok: false, error: res.error };
      });
    },
    [mutateState]
  );

  const completeDeliverContract = useCallback(
    (contractId: string): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = completeDeliverContractEngine(draft, activePlanet.id, contractId, t);
        return res.ok
          ? { ok: true, okMsg: 'Đã giao đủ tài nguyên! Nhấn Nhận Thưởng để lĩnh quà.' }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const claimContractReward = useCallback(
    (contractId: string): boolean => {
      if (!activePlanet) return false;
      return mutateState((draft, t) => {
        const res = claimContractRewardEngine(draft, activePlanet.id, contractId, t);
        const itemStr = res.rewardItemId ? ` + 1× ${SHOP_ITEMS[res.rewardItemId]?.nameVi}` : '';
        return res.ok
          ? {
              ok: true,
              okMsg: `Nhận thưởng hợp đồng: +${(res.rewardDm ?? 0).toLocaleString('vi-VN')} VCT${itemStr}!`,
            }
          : { ok: false, error: res.error };
      });
    },
    [activePlanet, mutateState]
  );

  const claimQuestReward = useCallback(
    (questId: string): boolean => {
      return mutateState((draft, t) => {
        const res = claimQuestRewardEngine(draft, questId, t);
        const itemStr = res.rewardItemId ? ` + 1× ${SHOP_ITEMS[res.rewardItemId]?.nameVi}` : '';
        return res.ok
          ? {
              ok: true,
              okMsg: `Hoàn thành nhiệm vụ! Nhận +${(res.rewardDm ?? 0).toLocaleString('vi-VN')} VCT${itemStr}!`,
            }
          : { ok: false, error: res.error };
      });
    },
    [mutateState]
  );

  const performDiplomacy = useCallback(
    (params: {
      targetBotId: string;
      actionType: DiplomacyActionType;
      offer?: Resources;
      request?: Resources;
      targetCoords?: Coordinates;
      customText?: string;
    }) => {
      let createdMsgId: string | null = null;
      const ok = mutateState((draft, t) => {
        const res = executeDiplomacyAction(draft, {
          ...params,
          originPlanetId: activePlanet?.id,
          now: t,
        });
        if (!res.ok) return { ok: false, error: res.error };
        incrementQuestProgress(draft, 'daily_diplomacy', 1);
        createdMsgId = res.replyMessage?.id ?? null;
        return {
          ok: true,
          okMsg: res.accepted
            ? 'Hành động ngoại giao được chấp thuận! Kiểm tra hộp thư.'
            : 'Đế chế mục tiêu đã từ chối đề nghị. Kiểm tra hộp thư.',
        };
      });

      // Optional local Ollama reply upgrade for chat actions
      if (ok && params.actionType === 'chat' && createdMsgId && stateRef.current?.settings.ollamaEndpoint) {
        const snapshot = stateRef.current;
        const msgIdToUpdate = createdMsgId;
        void generateOptionalOllamaReply(
          snapshot,
          params.targetBotId,
          params.customText || 'Chào bạn, tình hình thiên hà thế nào?'
        ).then((aiReply) => {
          if (!aiReply || !stateRef.current) return;
          const updated = cloneState(stateRef.current);
          const msg = updated.messages.find((m) => m.id === msgIdToUpdate);
          if (msg) {
            msg.body = `${aiReply}\n\n[Phản hồi qua Ollama nội bộ]`;
            setState(updated);
            scheduleAutosave(updated, true);
          }
        });
      }

      return ok;
    },
    [activePlanet, mutateState, scheduleAutosave]
  );

  const createAlliance = useCallback(
    (tag: string, name: string, description: string) => {
      return mutateState((draft, t) => {
        const res = createPlayerAlliance(draft, tag, name, description, t);
        return res.ok ? { ok: true, okMsg: `Đã thành lập liên minh [${res.alliance?.tag}]!` } : res;
      });
    },
    [mutateState]
  );

  const leaveMyAlliance = useCallback(() => {
    return mutateState((draft) => {
      const res = leaveAlliance(draft, draft.humanPlayerId);
      return res.ok ? { ok: true, okMsg: 'Bạn đã rời khỏi liên minh.' } : res;
    });
  }, [mutateState]);

  const markMessageRead = useCallback(
    (msgId: string) => {
      mutateState((draft) => {
        const m = draft.messages.find((x) => x.id === msgId);
        if (m) m.read = true;
        return { ok: true };
      }, false);
    },
    [mutateState]
  );

  const markAllMessagesRead = useCallback(() => {
    mutateState((draft) => {
      for (const m of draft.messages) {
        if (m.toId === draft.humanPlayerId) m.read = true;
      }
      return { ok: true, okMsg: 'Đã đánh dấu đọc tất cả thư.' };
    }, false);
  }, [mutateState]);

  const deleteMessage = useCallback(
    (msgId: string) => {
      mutateState((draft) => {
        draft.messages = draft.messages.filter((m) => m.id !== msgId);
        return { ok: true };
      }, false);
    },
    [mutateState]
  );

  const renamePlanet = useCallback(
    (planetId: string, newName: string) => {
      const clean = newName.trim().slice(0, 24);
      if (clean.length < 2) {
        notify('error', 'Tên hành tinh phải có ít nhất 2 ký tự.');
        return false;
      }
      return mutateState((draft) => {
        const p = draft.planets[planetId];
        if (!p || p.ownerId !== draft.humanPlayerId) {
          return { ok: false, error: 'Không có quyền đổi tên hành tinh này.' };
        }
        p.name = clean;
        return { ok: true, okMsg: `Đã đổi tên hành tinh thành ${clean}.` };
      });
    },
    [mutateState, notify]
  );

  const updateSettings = useCallback(
    (partial: Partial<UniverseSettings>) => {
      return mutateState((draft) => {
        draft.settings = { ...draft.settings, ...partial };
        return { ok: true, okMsg: 'Đã lưu cài đặt thiên hà.' };
      });
    },
    [mutateState]
  );

  const exportSave = useCallback((): string => {
    if (!stateRef.current) return '';
    downloadSaveFile(stateRef.current);
    notify('ok', 'Đã tải xuống tệp sao lưu JSON.');
    return exportGameStateJson(stateRef.current);
  }, [notify]);

  const importSave = useCallback(
    (jsonText: string): boolean => {
      const res = importGameStateJson(jsonText);
      if (!res.ok || !res.state) {
        notify('error', res.error ?? 'Nhập sao lưu thất bại.');
        return false;
      }
      const owned = getPlayerPlanets(res.state, res.state.humanPlayerId);
      setState(res.state);
      setActivePlanetId(owned[0]?.id ?? '');
      setNow(Date.now());
      void saveGameState(res.state);
      notify('ok', 'Đã khôi phục thiên hà từ tệp sao lưu!');
      return true;
    },
    [notify]
  );

  const switchCharacterClass = useCallback(
    (nextClass: CharacterClass, costDm = 5000): boolean => {
      return mutateState((draft) => {
        const player = draft.players[draft.humanPlayerId];
        if (!player) return { ok: false, error: 'Không tìm thấy chỉ huy.' };
        if (player.characterClass === nextClass) {
          return { ok: false, error: 'Bạn đang sử dụng Hệ Nhân Vật này rồi.' };
        }
        const dm = player.darkMatter ?? 0;
        if (dm < costDm) {
          return {
            ok: false,
            error: `Cần ${costDm.toLocaleString('vi-VN')} Vật Chất Tối để đổi Hệ (bạn có ${dm.toLocaleString('vi-VN')}).`,
          };
        }
        player.darkMatter = dm - costDm;
        player.characterClass = nextClass;
        return {
          ok: true,
          okMsg: 'Đã chuyển đổi Hệ Nhân Vật thành công!',
        };
      });
    },
    [mutateState]
  );

  const resetUniverse = useCallback(async () => {
    await clearGameState();
    setState(null);
    setActivePlanetId('');
    notify('ok', 'Đã xóa dữ liệu lưu cũ. Hãy tạo Thiên Hà mới.');
  }, [notify]);

  return {
    state,
    loading,
    now,
    toast,
    humanPlayer,
    myPlanets,
    activePlanet,
    activePlanetId: activePlanet?.id ?? '',
    unreadMessagesCount,
    incomingAttackCount,
    claimableTradeCount,
    selectPlanet: setActivePlanetId,
    startNewGame,
    togglePause,
    upgradeBuilding,
    upgradeLifeformBuilding,
    upgradeLifeformTechAction,
    switchLifeformRace,
    switchCharacterClass,
    activateRaceSkill,
    startResearch,
    cancelResearchAction,
    buildShipyard,
    cancelQueue,
    sendFleet,
    scanPhalanx,
    useJumpGate,
    hireOfficer,
    buyShopItem,
    activateShopItem,
    claimDailyDarkMatter,
    grantSandboxDarkMatter,
    toggleTradeAgreement,
    exchangeResources,
    buyBlackMarketOffer,
    placeAuctionBid,
    acceptContract,
    completeDeliverContract,
    claimContractReward,
    claimQuestReward,
    performDiplomacy,
    createAlliance,
    leaveMyAlliance,
    markMessageRead,
    markAllMessagesRead,
    deleteMessage,
    renamePlanet,
    updateSettings,
    exportSave,
    importSave,
    resetUniverse,
  };
}

export type GameStore = ReturnType<typeof useGameStore>;
