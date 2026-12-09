import { diffManifestFiles } from '@cs-kaoyan-radar/shared';
import type {
  Manifest,
  School,
  ScoreLine,
  TiaojiNotice,
  TimelineEvent,
} from '@cs-kaoyan-radar/shared';
import { get, set } from 'idb-keyval';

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

async function readFileFromIdbOrSnapshot<T>(
  relPath: string,
  fallbackDefault: T
): Promise<T> {
  const cached = await get<string>(IDB_KEYS.FILE_PREFIX + relPath);
  if (cached) {
    try {
      return JSON.parse(cached) as T;
    } catch {
      // fall through
    }
  }
  try {
    const snapText = await fetchText(`/data-snapshot/${relPath}`, 4000);
    return JSON.parse(snapText) as T;
  } catch {
    return fallbackDefault;
  }
}

export async function loadInitialDataset(): Promise<LoadedDataset> {
  const cachedManifest = await get<Manifest>(IDB_KEYS.MANIFEST);
  let manifest: Manifest;
  let source: 'cache' | 'snapshot' = 'cache';

  if (cachedManifest) {
    manifest = cachedManifest;
  } else {
    source = 'snapshot';
    try {
      const snapManifestText = await fetchText('/data-snapshot/manifest.json', 4000);
      manifest = JSON.parse(snapManifestText) as Manifest;
    } catch {
      manifest = {
        schemaVersion: 1,
        datasetVersion: '2026.12.09-1',
        generatedAt: new Date().toISOString(),
        files: {},
        stats: { schoolCount: 0, scoreLineCount: 0, tiaojiCount: 0, years: [] },
        sourceHealth: [],
      };
    }
  }

  const [schools, nationalLines, timeline, tiaoji] = await Promise.all([
    readFileFromIdbOrSnapshot<School[]>('schools.json', []),
    readFileFromIdbOrSnapshot<ScoreLine[]>('national-lines.json', []),
    readFileFromIdbOrSnapshot<TimelineEvent[]>('timeline.json', []),
    readFileFromIdbOrSnapshot<TiaojiNotice[]>('tiaoji.json', []),
  ]);

  const scoresBySchool: Record<string, ScoreLine[]> = {};
  await Promise.all(
    schools.map(async (s) => {
      scoresBySchool[s.id] = await readFileFromIdbOrSnapshot<ScoreLine[]>(
        `scores/${s.id}.json`,
        []
      );
    })
  );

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
