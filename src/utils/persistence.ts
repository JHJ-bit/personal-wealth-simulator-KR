import { ASSET_DEFS } from '../data/assets';
import { makeDefaultState } from '../state/defaults';
import type { AssetKey, AssetParam, LifeEvent, ShellMode, SimState } from '../types/simulator';

export const STORAGE_KEY = 'PWS_STATE_V1';
export const SHELL_MODE_KEY = 'PWS_SHELL_MODE';
export const THEME_KEY = 'PWS_THEME';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Encode SimState into UTF-8 safe base64 compatible with legacy #s= URLs */
export function encodeStateToHash(state: SimState): string {
  const payload = JSON.stringify(state);
  const bytes = new TextEncoder().encode(payload);
  return bytesToBase64(bytes);
}

/** Decode legacy or current #s= URL hash string into a sanitized SimState */
export function decodeStateFromHash(hash: string): SimState | null {
  if (!hash.startsWith('#s=')) return null;
  try {
    const b64 = hash.slice(3);
    const bytes = base64ToBytes(b64);
    const raw = new TextDecoder().decode(bytes);
    return sanitizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function sanitizeNumber(v: unknown, fallback: number, min?: number, max?: number): number {
  const n = typeof v === 'number' && isFinite(v) ? v : fallback;
  let out = n;
  if (min !== undefined) out = Math.max(min, out);
  if (max !== undefined) out = Math.min(max, out);
  return out;
}

function sanitizeWeights<T extends number[]>(raw: unknown, fallback: T): T {
  if (!Array.isArray(raw) || raw.length !== fallback.length) return fallback.slice() as T;
  const nums = raw.map((x, i) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.round(x)) : fallback[i]));
  const sum = nums.reduce((a, b) => a + b, 0);
  if (sum !== 100) return fallback.slice() as T;
  return nums as T;
}

function sanitizeLocks<T extends boolean[]>(raw: unknown, fallback: T): T {
  if (!Array.isArray(raw) || raw.length !== fallback.length) return fallback.slice() as T;
  return raw.map((x) => Boolean(x)) as T;
}

function sanitizeEvents(raw: unknown, fallback: LifeEvent[]): LifeEvent[] {
  if (!Array.isArray(raw)) return fallback.map((e) => ({ ...e }));
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((e) => {
      const year = Math.round(sanitizeNumber(e.year, 1, 1, 50));
      const mode = e.mode === 'annual' || e.mode === 'monthly' ? e.mode : 'once';
      const endYear = mode === 'once' ? year : Math.round(sanitizeNumber(e.endYear, year, year, 50));
      return {
        on: e.on !== false,
        icon: typeof e.icon === 'string' && e.icon ? e.icon : '📌',
        name: typeof e.name === 'string' ? e.name : '이벤트',
        kind: e.kind === 'inflow' ? 'inflow' : 'outflow',
        mode,
        year,
        endYear,
        amount: sanitizeNumber(e.amount, 0, 0, 999999999),
        infl: Boolean(e.infl),
      };
    });
}

export function sanitizeState(raw: unknown): SimState {
  const def = makeDefaultState();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;

  const assetParams = { ...def.assetParams } as Record<AssetKey, AssetParam>;
  const rawParams = obj.assetParams;
  if (rawParams && typeof rawParams === 'object') {
    const map = rawParams as Record<string, unknown>;
    ASSET_DEFS.forEach((d) => {
      const p = map[d.key];
      if (p && typeof p === 'object') {
        const po = p as Record<string, unknown>;
        assetParams[d.key] = {
          muTotal: sanitizeNumber(po.muTotal, def.assetParams[d.key].muTotal, -0.5, 0.6),
          sigma: sanitizeNumber(po.sigma, def.assetParams[d.key].sigma, 0, 1.2),
        };
      }
    });
  }

  const currentAge =
    obj.currentAge === null
      ? null
      : typeof obj.currentAge === 'number' && isFinite(obj.currentAge)
        ? Math.round(sanitizeNumber(obj.currentAge, 35, 15, 90))
        : def.currentAge ?? 35;

  return {
    currentAge,
    years: Math.round(sanitizeNumber(obj.years, def.years, 3, 50)),
    initWealth: sanitizeNumber(obj.initWealth, def.initWealth, 0, 999999999),
    monthlySave: sanitizeNumber(obj.monthlySave, def.monthlySave, 0, 999999999),
    saveGrowth: sanitizeNumber(obj.saveGrowth, def.saveGrowth, -0.05, 0.25),
    targetReal: sanitizeNumber(obj.targetReal, def.targetReal, 0, 999999999),
    topWeights: sanitizeWeights(obj.topWeights, def.topWeights),
    topLocks: sanitizeLocks(obj.topLocks, def.topLocks),
    usWeights: sanitizeWeights(obj.usWeights, def.usWeights),
    usLocks: sanitizeLocks(obj.usLocks, def.usLocks),
    usOpen: typeof obj.usOpen === 'boolean' ? obj.usOpen : def.usOpen,
    engine: obj.engine === 'bootstrap' || obj.engine === 'fat_tail' ? obj.engine : 'parametric',
    inflation: sanitizeNumber(obj.inflation, def.inflation, 0, 0.15),
    rho: sanitizeNumber(obj.rho, def.rho, 0, 0.95),
    rebal: obj.rebal === 'annual' || obj.rebal === 'none' ? obj.rebal : 'contrib',
    blockMonths: [1, 3, 6, 12].includes(Number(obj.blockMonths)) ? Number(obj.blockMonths) : 1,
    taxRate: [0, 0.132, 0.165].includes(Number(obj.taxRate)) ? Number(obj.taxRate) : 0,
    divReinvest: typeof obj.divReinvest === 'boolean' ? obj.divReinvest : def.divReinvest,
    divTax: typeof obj.divTax === 'boolean' ? obj.divTax : def.divTax,
    seed: Math.max(1, Math.round(sanitizeNumber(obj.seed, def.seed, 1))),
    assetParams,
    events: sanitizeEvents(obj.events, def.events),
  };
}

export function loadStateFromStorage(): SimState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return sanitizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveStateToStorage(state: SimState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearStateStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadShellMode(): ShellMode {
  try {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    if (view === 'mobile' || view === 'desktop') return view;
  } catch {
    // Ignore
  }
  try {
    const saved = localStorage.getItem(SHELL_MODE_KEY);
    if (saved === 'desktop' || saved === 'mobile' || saved === 'auto') return saved;
  } catch {
    // Ignore
  }
  return 'auto';
}

export function saveShellMode(mode: ShellMode): void {
  try {
    localStorage.setItem(SHELL_MODE_KEY, mode);
  } catch {
    // Ignore
  }
}

export function loadThemeMode(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function saveThemeMode(dark: boolean): void {
  try {
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  } catch {
    // Ignore
  }
}
