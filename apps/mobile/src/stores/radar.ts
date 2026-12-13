import { computeFreshness, type FreshnessStatus, type Manifest, type School, type ScoreLine, type TiaojiNotice, type TimelineEvent } from '@cs-kaoyan-radar/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { loadInitialDataset, syncRemoteDataset } from '@/services/dataService';
import { disableTimelineNotifications, enableTimelineNotifications } from '@/services/notifyService';
import {
  loadCompareIds,
  loadFavorites,
  loadLastCheckAt,
  loadMyScores,
  loadNotifyEnabled,
  loadSearchHistory,
  loadSelectedMirror,
  loadThemeMode,
  saveCompareIds,
  saveFavorites,
  saveLastCheckAt,
  saveMyScores,
  saveNotifyEnabled,
  saveSearchHistory,
  saveSelectedMirror,
  saveThemeMode,
  type FavoriteEntry,
  type MyScores,
  type ThemeMode,
} from '@/services/storageService';

export const useRadarStore = defineStore('radar', () => {
  const loading = ref(true);
  const syncing = ref(false);
  const syncError = ref<string | null>(null);
  const dataSource = ref<'cache' | 'snapshot'>('snapshot');

  const manifest = ref<Manifest | null>(null);
  const schools = ref<School[]>([]);
  const nationalLines = ref<ScoreLine[]>([]);
  const timeline = ref<TimelineEvent[]>([]);
  const tiaoji = ref<TiaojiNotice[]>([]);
  const scoresBySchool = ref<Record<string, ScoreLine[]>>({});

  const favorites = ref<FavoriteEntry[]>([]);
  const compareIds = ref<string[]>([]);
  const themeMode = ref<ThemeMode>('system');
  const mirrorIndex = ref<number>(0);
  const notifyEnabled = ref<boolean>(false);
  const searchHistory = ref<string[]>([]);
  const myScores = ref<MyScores>({
    total: 340,
    politics: '',
    foreign: '',
    subject1: '',
    subject2: '',
  });

  const RATING_ORDER: Record<string, number> = {
    'A+': 9,
    A: 8,
    'A-': 7,
    'B+': 6,
    B: 5,
    'B-': 4,
    'C+': 3,
    C: 2,
    'C-': 1,
  };

  const hotSchools = computed(() => {
    return [...schools.value]
      .sort((a, b) => {
        const ra = a.csRating ? (RATING_ORDER[a.csRating] ?? 0) : 0;
        const rb = b.csRating ? (RATING_ORDER[b.csRating] ?? 0) : 0;
        if (rb !== ra) return rb - ra;
        const la = scoresBySchool.value[a.id]?.length ?? 0;
        const lb = scoresBySchool.value[b.id]?.length ?? 0;
        return lb - la;
      })
      .slice(0, 8);
  });

  const schoolsMap = computed(() => {
    const m = new Map<string, School>();
    for (const s of schools.value) m.set(s.id, s);
    return m;
  });

  const allSchoolScoreLines = computed(() => {
    const arr: ScoreLine[] = [];
    for (const list of Object.values(scoresBySchool.value)) {
      arr.push(...list);
    }
    return arr;
  });

  const freshness = computed<FreshnessStatus>(() => {
    const gen = manifest.value?.generatedAt ?? new Date().toISOString();
    return computeFreshness(gen, [...nationalLines.value, ...allSchoolScoreLines.value]);
  });

  function applyTheme(mode: ThemeMode) {
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }

  async function init() {
    loading.value = true;
    try {
      const [dataset, favs, cmp, theme, mirror, notify, lastCheck, history, savedScores] = await Promise.all([
        loadInitialDataset(),
        loadFavorites(),
        loadCompareIds(),
        loadThemeMode(),
        loadSelectedMirror(),
        loadNotifyEnabled(),
        loadLastCheckAt(),
        loadSearchHistory(),
        loadMyScores(),
      ]);

      manifest.value = dataset.manifest;
      schools.value = dataset.schools;
      nationalLines.value = dataset.nationalLines;
      timeline.value = dataset.timeline;
      tiaoji.value = dataset.tiaoji;
      scoresBySchool.value = dataset.scoresBySchool;
      dataSource.value = dataset.source;

      favorites.value = favs;
      compareIds.value = cmp;
      themeMode.value = theme;
      mirrorIndex.value = mirror;
      notifyEnabled.value = notify;
      searchHistory.value = history;
      if (savedScores) {
        myScores.value = savedScores;
      }
      applyTheme(theme);

      // Auto-check remote updates if >24 hours since last check
      if (Date.now() - lastCheck > 24 * 60 * 60 * 1000) {
        refreshRemote(false).catch(() => {});
      }
    } finally {
      loading.value = false;
    }
  }

  async function refreshRemote(showErrors = true) {
    syncing.value = true;
    syncError.value = null;
    try {
      const res = await syncRemoteDataset(mirrorIndex.value);
      await saveLastCheckAt(Date.now());
      if (res.updated) {
        const reloaded = await loadInitialDataset();
        manifest.value = reloaded.manifest;
        schools.value = reloaded.schools;
        nationalLines.value = reloaded.nationalLines;
        timeline.value = reloaded.timeline;
        tiaoji.value = reloaded.tiaoji;
        scoresBySchool.value = reloaded.scoresBySchool;
        dataSource.value = 'cache';
      } else {
        manifest.value = res.manifest;
      }
      return res;
    } catch (err) {
      if (showErrors) {
        syncError.value = err instanceof Error ? err.message : String(err);
      }
      throw err;
    } finally {
      syncing.value = false;
    }
  }

  async function setTheme(mode: ThemeMode) {
    themeMode.value = mode;
    applyTheme(mode);
    await saveThemeMode(mode);
  }

  async function setMirror(idx: number) {
    mirrorIndex.value = idx;
    await saveSelectedMirror(idx);
  }

  function isFavorite(schoolId: string): boolean {
    return favorites.value.some((f) => f.schoolId === schoolId);
  }

  function getFavoriteNote(schoolId: string): string {
    return favorites.value.find((f) => f.schoolId === schoolId)?.note ?? '';
  }

  async function toggleFavorite(schoolId: string, note = '') {
    const idx = favorites.value.findIndex((f) => f.schoolId === schoolId);
    if (idx >= 0) {
      favorites.value.splice(idx, 1);
    } else {
      favorites.value.unshift({
        schoolId,
        note,
        createdAt: new Date().toISOString(),
      });
    }
    await saveFavorites([...favorites.value]);
  }

  async function updateFavoriteNote(schoolId: string, note: string) {
    const existing = favorites.value.find((f) => f.schoolId === schoolId);
    if (existing) {
      existing.note = note;
    } else {
      favorites.value.unshift({ schoolId, note, createdAt: new Date().toISOString() });
    }
    await saveFavorites([...favorites.value]);
  }

  function isInCompare(schoolId: string): boolean {
    return compareIds.value.includes(schoolId);
  }

  async function toggleCompare(schoolId: string): Promise<'added' | 'removed' | 'full'> {
    const idx = compareIds.value.indexOf(schoolId);
    if (idx >= 0) {
      compareIds.value.splice(idx, 1);
      await saveCompareIds([...compareIds.value]);
      return 'removed';
    }
    if (compareIds.value.length >= 4) {
      return 'full';
    }
    compareIds.value.push(schoolId);
    await saveCompareIds([...compareIds.value]);
    return 'added';
  }

  async function toggleNotifications(enable: boolean): Promise<{ granted: boolean; count: number }> {
    if (enable) {
      const res = await enableTimelineNotifications(timeline.value);
      notifyEnabled.value = res.granted;
      await saveNotifyEnabled(res.granted);
      return { granted: res.granted, count: res.scheduledCount };
    } else {
      await disableTimelineNotifications();
      notifyEnabled.value = false;
      await saveNotifyEnabled(false);
      return { granted: true, count: 0 };
    }
  }

  async function addSearchHistory(term: string) {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...searchHistory.value.filter((x) => x !== clean)].slice(0, 10);
    searchHistory.value = next;
    await saveSearchHistory(next);
  }

  async function clearSearchHistory() {
    searchHistory.value = [];
    await saveSearchHistory([]);
  }

  async function updateMyScores(next: MyScores) {
    myScores.value = { ...next };
    await saveMyScores(myScores.value);
  }

  return {
    loading,
    syncing,
    syncError,
    dataSource,
    manifest,
    schools,
    schoolsMap,
    nationalLines,
    timeline,
    tiaoji,
    scoresBySchool,
    allSchoolScoreLines,
    freshness,
    favorites,
    compareIds,
    themeMode,
    mirrorIndex,
    notifyEnabled,
    searchHistory,
    hotSchools,
    myScores,
    init,
    refreshRemote,
    setTheme,
    setMirror,
    isFavorite,
    getFavoriteNote,
    toggleFavorite,
    updateFavoriteNote,
    isInCompare,
    toggleCompare,
    toggleNotifications,
    addSearchHistory,
    clearSearchHistory,
    updateMyScores,
  };
});
