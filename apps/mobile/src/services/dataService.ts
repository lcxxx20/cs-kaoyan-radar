import { diffManifestFiles } from '@cs-kaoyan-radar/shared';
import type {
  Manifest,
  School,
  ScoreLine,
  TiaojiNotice,
  TimelineEvent,
} from '@cs-kaoyan-radar/shared';
import { clear, entries, get, set } from 'idb-keyval';

export const DATA_MIRRORS = [
  {
    name: 'jsDelivr CDN（推荐）',
    baseUrl: 'https://cdn.jsdelivr.net/gh/lcxxx20/cs-kaoyan-radar@data/',
  },
  {
    name: 'Fastly jsDelivr',
    baseUrl: 'https://fastly.jsdelivr.net/gh/lcxxx20/cs-kaoyan-radar@data/',
  },
  {
    name: 'GitHub Raw（直连）',
    baseUrl: 'https://raw.githubusercontent.com/lcxxx20/cs-kaoyan-radar/data/',
  },
] as const;

const IDB_KEYS = {
  MANIFEST: 'radar_manifest',
  HASHES: 'radar_file_hashes',
  FILE_PREFIX: 'radar_file:',
} as const;

const SNAPSHOT_BASE = `${import.meta.env.BASE_URL || './'}data-snapshot/`;

function parseDatasetVersionParts(ver: string): number[] {
  // Format: YYYY.MM.DD-N
  const [datePart = '', seqPart = '0'] = ver.split('-');
  const nums = datePart.split('.').map((x) => Number(x) || 0);
  while (nums.length < 3) nums.push(0);
  nums.push(Number(seqPart) || 0);
  return nums;
}

export function compareDatasetVersion(a: string, b: string): number {
  const pa = parseDatasetVersionParts(a);
  const pb = parseDatasetVersionParts(b);
  for (let i = 0; i < 4; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function fetchText(url: string, timeoutMs = 10_000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export interface LoadedDataset {
  manifest: Manifest;
  schools: School[];
  nationalLines: ScoreLine[];
  timeline: TimelineEvent[];
  tiaoji: TiaojiNotice[];
  scoresBySchool: Record<string, ScoreLine[]>;
  source: 'cache' | 'snapshot';
}

function extractSnapshotHashes(m: Manifest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(m.files ?? {})) {
    out[k] = v.sha256;
  }
  return out;
}

async function readFileFromIdbMapOrSnapshot<T>(
  relPath: string,
  idbMap: Map<string, string>,
  fallbackDefault: T
): Promise<T> {
  const cached = idbMap.get(IDB_KEYS.FILE_PREFIX + relPath);
  if (cached) {
    try {
      return JSON.parse(cached) as T;
    } catch {
      // fall through
    }
  }
  try {
    const snapText = await fetchText(`${SNAPSHOT_BASE}${relPath}`, 5000);
    return JSON.parse(snapText) as T;
  } catch {
    return fallbackDefault;
  }
}

export async function loadInitialDataset(): Promise<LoadedDataset> {
  let cachedManifest = await get<Manifest>(IDB_KEYS.MANIFEST);
  let snapManifest: Manifest | null = null;

  try {
    const snapManifestText = await fetchText(`${SNAPSHOT_BASE}manifest.json`, 5000);
    snapManifest = JSON.parse(snapManifestText) as Manifest;
  } catch {
    snapManifest = null;
  }

  // If APK built-in snapshot is newer or richer than stale IndexedDB cache (e.g., after app upgrade), reset IDB cache to snapshot baseline
  if (snapManifest) {
    const shouldUpgradeToSnapshot =
      !cachedManifest ||
      compareDatasetVersion(snapManifest.datasetVersion, cachedManifest.datasetVersion) > 0 ||
      (snapManifest.stats?.schoolCount ?? 0) > (cachedManifest.stats?.schoolCount ?? 0) ||
      (snapManifest.stats?.scoreLineCount ?? 0) > (cachedManifest.stats?.scoreLineCount ?? 0);

    if (shouldUpgradeToSnapshot) {
      await clear();
      await set(IDB_KEYS.MANIFEST, snapManifest);
      await set(IDB_KEYS.HASHES, extractSnapshotHashes(snapManifest));
      cachedManifest = undefined;
    }
  }

  let manifest: Manifest;
  let source: 'cache' | 'snapshot' = cachedManifest ? 'cache' : 'snapshot';

  if (cachedManifest) {
    manifest = cachedManifest;
  } else if (snapManifest) {
    manifest = snapManifest;
  } else {
    manifest = {
      schemaVersion: 1,
      datasetVersion: '2026.12.13-1',
      generatedAt: new Date().toISOString(),
      files: {},
      stats: { schoolCount: 0, scoreLineCount: 0, tiaojiCount: 0, years: [] },
      sourceHealth: [],
    };
  }

  // Read all IDB entries once for fast lookup
  const idbMap = new Map<string, string>();
  try {
    const allEntries = await entries<string, unknown>();
    for (const [k, v] of allEntries) {
      if (typeof k === 'string' && k.startsWith(IDB_KEYS.FILE_PREFIX) && typeof v === 'string') {
        idbMap.set(k, v);
      }
    }
  } catch {
    // ignore IDB read error
  }

  const [schools, nationalLines, timeline, tiaoji] = await Promise.all([
    readFileFromIdbMapOrSnapshot<School[]>('schools.json', idbMap, []),
    readFileFromIdbMapOrSnapshot<ScoreLine[]>('national-lines.json', idbMap, []),
    readFileFromIdbMapOrSnapshot<TimelineEvent[]>('timeline.json', idbMap, []),
    readFileFromIdbMapOrSnapshot<TiaojiNotice[]>('tiaoji.json', idbMap, []),
  ]);

  let scoresBySchool: Record<string, ScoreLine[]> = {};
  let loadedAggregated = false;

  try {
    const allScoresText = await fetchText(`${SNAPSHOT_BASE}scores-all.json`, 6000);
    scoresBySchool = JSON.parse(allScoresText) as Record<string, ScoreLine[]>;
    loadedAggregated = true;
  } catch {
    loadedAggregated = false;
  }

  if (loadedAggregated) {
    // Overlay any individual school score files updated via remote CDN in IDB
    for (const s of schools) {
      if (!scoresBySchool[s.id]) scoresBySchool[s.id] = [];
      const cachedScore = idbMap.get(`${IDB_KEYS.FILE_PREFIX}scores/${s.id}.json`);
      if (cachedScore) {
        try {
          scoresBySchool[s.id] = JSON.parse(cachedScore) as ScoreLine[];
        } catch {
          // keep snapshot value
        }
      }
    }
  } else {
    // Fallback: load individual files in batches of 40
    for (let i = 0; i < schools.length; i += 40) {
      const batch = schools.slice(i, i + 40);
      await Promise.all(
        batch.map(async (s) => {
          scoresBySchool[s.id] = await readFileFromIdbMapOrSnapshot<ScoreLine[]>(
            `scores/${s.id}.json`,
            idbMap,
            []
          );
        })
      );
    }
  }

  return {
    manifest,
    schools,
    nationalLines,
    timeline,
    tiaoji,
    scoresBySchool,
    source,
  };
}

export interface SyncResult {
  updated: boolean;
  downloadedCount: number;
  manifest: Manifest;
  mirrorUsed: string;
}

export async function syncRemoteDataset(preferredMirrorIdx = 0): Promise<SyncResult> {
  const order = [
    DATA_MIRRORS[preferredMirrorIdx] ?? DATA_MIRRORS[0],
    ...DATA_MIRRORS.filter((_, idx) => idx !== preferredMirrorIdx),
  ];

  let remoteManifest: Manifest | null = null;
  let baseUrl = '';
  let mirrorName = '';
  let lastError: unknown;

  for (const m of order) {
    try {
      const txt = await fetchText(`${m.baseUrl}manifest.json`);
      remoteManifest = JSON.parse(txt) as Manifest;
      baseUrl = m.baseUrl;
      mirrorName = m.name;
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!remoteManifest) {
    throw lastError instanceof Error ? lastError : new Error('无法连接任何数据镜像');
  }

  const localHashes = (await get<Record<string, string>>(IDB_KEYS.HASHES)) ?? {};
  const diff = diffManifestFiles(remoteManifest.files, localHashes);

  if (diff.toDownload.length === 0) {
    await set(IDB_KEYS.MANIFEST, remoteManifest);
    return {
      updated: false,
      downloadedCount: 0,
      manifest: remoteManifest,
      mirrorUsed: mirrorName,
    };
  }

  // Stage and verify SHA-256 before atomic commit
  const staged = new Map<string, { text: string; sha256: string }>();
  for (const relPath of diff.toDownload) {
    const text = await fetchText(`${baseUrl}${relPath}`);
    const expected = remoteManifest.files[relPath].sha256;
    const actual = await sha256Hex(text);
    if (actual !== expected) {
      throw new Error(`文件校验失败: ${relPath}`);
    }
    staged.set(relPath, { text, sha256: actual });
  }

  const nextHashes = { ...localHashes };
  for (const [relPath, item] of staged.entries()) {
    await set(IDB_KEYS.FILE_PREFIX + relPath, item.text);
    nextHashes[relPath] = item.sha256;
  }
  for (const removed of diff.removed) {
    delete nextHashes[removed];
  }

  await set(IDB_KEYS.HASHES, nextHashes);
  await set(IDB_KEYS.MANIFEST, remoteManifest);

  return {
    updated: true,
    downloadedCount: staged.size,
    manifest: remoteManifest,
    mirrorUsed: mirrorName,
  };
}
