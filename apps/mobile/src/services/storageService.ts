import { Preferences } from '@capacitor/preferences';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface FavoriteEntry {
  schoolId: string;
  note: string;
  createdAt: string;
}

export interface MyScores {
  total: number;
  politics: string;
  foreign: string;
  subject1: string;
  subject2: string;
}

const KEYS = {
  THEME: 'radar_theme',
  MIRROR: 'radar_mirror',
  FAVORITES: 'radar_favorites',
  COMPARE: 'radar_compare',
  NOTIFY_ENABLED: 'radar_notify_enabled',
  LAST_CHECK: 'radar_last_check',
  SEARCH_HISTORY: 'radar_search_history',
  MY_SCORES: 'radar_my_scores',
} as const;

async function getPref(key: string): Promise<string | null> {
  try {
    const res = await Preferences.get({ key });
    return res.value;
  } catch {
    return localStorage.getItem(key);
  }
}

async function setPref(key: string, value: string): Promise<void> {
  try {
    await Preferences.set({ key, value });
  } catch {
    localStorage.setItem(key, value);
  }
}

export async function loadThemeMode(): Promise<ThemeMode> {
  const v = await getPref(KEYS.THEME);
  if (v === 'light' || v === 'dark' || v === 'system') return v;
  return 'system';
}

export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  await setPref(KEYS.THEME, mode);
}

export async function loadSelectedMirror(): Promise<number> {
  const v = await getPref(KEYS.MIRROR);
  const idx = Number(v);
  return Number.isInteger(idx) && idx >= 0 ? idx : 0;
}

export async function saveSelectedMirror(index: number): Promise<void> {
  await setPref(KEYS.MIRROR, String(index));
}

export async function loadFavorites(): Promise<FavoriteEntry[]> {
  const v = await getPref(KEYS.FAVORITES);
  if (!v) return [];
  try {
    return JSON.parse(v) as FavoriteEntry[];
  } catch {
    return [];
  }
}

export async function saveFavorites(list: FavoriteEntry[]): Promise<void> {
  await setPref(KEYS.FAVORITES, JSON.stringify(list));
}

export async function loadCompareIds(): Promise<string[]> {
  const v = await getPref(KEYS.COMPARE);
  if (!v) return [];
  try {
    return JSON.parse(v) as string[];
  } catch {
    return [];
  }
}

export async function saveCompareIds(ids: string[]): Promise<void> {
  await setPref(KEYS.COMPARE, JSON.stringify(ids.slice(0, 4)));
}

export async function loadNotifyEnabled(): Promise<boolean> {
  return (await getPref(KEYS.NOTIFY_ENABLED)) === 'true';
}

export async function saveNotifyEnabled(enabled: boolean): Promise<void> {
  await setPref(KEYS.NOTIFY_ENABLED, enabled ? 'true' : 'false');
}

export async function loadLastCheckAt(): Promise<number> {
  const v = await getPref(KEYS.LAST_CHECK);
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function saveLastCheckAt(ts: number): Promise<void> {
  await setPref(KEYS.LAST_CHECK, String(ts));
}

export async function loadSearchHistory(): Promise<string[]> {
  const v = await getPref(KEYS.SEARCH_HISTORY);
  if (!v) return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
}

export async function saveSearchHistory(history: string[]): Promise<void> {
  await setPref(KEYS.SEARCH_HISTORY, JSON.stringify(history.slice(0, 10)));
}

export async function loadMyScores(): Promise<MyScores | null> {
  const v = await getPref(KEYS.MY_SCORES);
  if (!v) return null;
  try {
    const parsed = JSON.parse(v) as Partial<MyScores>;
    if (typeof parsed.total !== 'number') return null;
    return {
      total: parsed.total,
      politics: typeof parsed.politics === 'string' ? parsed.politics : '',
      foreign: typeof parsed.foreign === 'string' ? parsed.foreign : '',
      subject1: typeof parsed.subject1 === 'string' ? parsed.subject1 : '',
      subject2: typeof parsed.subject2 === 'string' ? parsed.subject2 : '',
    };
  } catch {
    return null;
  }
}

export async function saveMyScores(scores: MyScores): Promise<void> {
  await setPref(KEYS.MY_SCORES, JSON.stringify(scores));
}
