import { GameState } from '../types/game';

const DB_NAME = 'ogame_offline_pwa_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'primary_universe';
const FALLBACK_LS_KEY = 'ogame_offline_pwa_fallback_save';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveGameState(state: GameState): Promise<void> {
  const payload: GameState = {
    ...state,
    lastSavedAt: Date.now(),
  };

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}

export async function loadGameState(): Promise<GameState | null> {
  try {
    const db = await openDb();
    const result = await new Promise<GameState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve((req.result as GameState | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
    });
    db.close();
    if (result && isValidGameState(result)) {
      return result;
    }
  } catch {
    // Fall back to localStorage below
  }

  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function clearGameState(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
    });
    db.close();
  } catch {
    // Ignore
  }

  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // Ignore
  }
}

export function isValidGameState(data: unknown): data is GameState {
  if (!data || typeof data !== 'object') return false;
  const s = data as Partial<GameState>;
  return (
    typeof s.version === 'string' &&
    typeof s.humanPlayerId === 'string' &&
    typeof s.settings === 'object' &&
    s.settings !== null &&
    typeof s.players === 'object' &&
    s.players !== null &&
    typeof s.planets === 'object' &&
    s.planets !== null &&
    Array.isArray(s.fleets) &&
    Array.isArray(s.pacts) &&
    Array.isArray(s.messages) &&
    Boolean(s.players[s.humanPlayerId])
  );
}

export function exportGameStateJson(state: GameState): string {
  return JSON.stringify(
    {
      ...state,
      lastSavedAt: Date.now(),
    },
    null,
    2
  );
}

export function importGameStateJson(raw: string): { ok: boolean; state?: GameState; error?: string } {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidGameState(parsed)) {
      return { ok: false, error: 'Tệp sao lưu JSON không đúng cấu trúc OGame Offline.' };
    }
    return { ok: true, state: parsed };
  } catch {
    return { ok: false, error: 'Nội dung JSON không hợp lệ, vui lòng kiểm tra lại.' };
  }
}

export function downloadSaveFile(state: GameState): void {
  const json = exportGameStateJson(state);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `ogame-offline-save-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
