import { Preferences } from '@capacitor/preferences';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface FavoriteEntry {
  schoolId: string;
  note: string;
  createdAt: string;
}

const KEYS = {
  THEME: 'radar_theme',
  MIRROR: 'radar_mirror',
  FAVORITES: 'radar_favorites',
  COMPARE: 'radar_compare',
  NOTIFY_ENABLED: 'radar_notify_enabled',
  LAST_CHECK: 'radar_last_check',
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
