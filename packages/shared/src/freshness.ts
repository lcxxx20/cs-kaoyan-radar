import type { ManifestFileEntry, ScoreLine } from './types.js';

export interface FreshnessStatus {
  daysAgo: number;
  isStale: boolean;
  missingCurrentYearInSeason: boolean;
  currentYear: number;
  label: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeFreshness(
  generatedAtIso: string,
  scoreLines: Pick<ScoreLine, 'year'>[],
  now: Date = new Date()
): FreshnessStatus {
  const genTime = Date.parse(generatedAtIso);
  const diffMs = Number.isNaN(genTime) ? 0 : Math.max(0, now.getTime() - genTime);
  const daysAgo = Math.floor(diffMs / MS_PER_DAY);
  const isStale = daysAgo > 30;

  const currentYear = now.getFullYear();
  const month = now.getMonth() + 1; // 1..12
  const isAdmissionSeason = month >= 3 && month <= 5;
  const hasCurrentYear = scoreLines.some((s) => s.year === currentYear);
  const missingCurrentYearInSeason = isAdmissionSeason && !hasCurrentYear;

  const label = daysAgo === 0 ? '数据更新于今天' : `数据更新于 ${daysAgo} 天前`;

  return {
    daysAgo,
    isStale,
    missingCurrentYearInSeason,
    currentYear,
    label,
  };
}

export interface FileDiffResult {
  toDownload: string[];
  unchanged: string[];
  removed: string[];
}

export function diffManifestFiles(
  remoteFiles: Record<string, ManifestFileEntry>,
  localHashes: Record<string, string>
): FileDiffResult {
  const toDownload: string[] = [];
  const unchanged: string[] = [];
  const removed: string[] = [];

  for (const [path, entry] of Object.entries(remoteFiles)) {
    if (localHashes[path] === entry.sha256) {
      unchanged.push(path);
    } else {
      toDownload.push(path);
    }
  }

  for (const localPath of Object.keys(localHashes)) {
    if (!(localPath in remoteFiles)) {
      removed.push(localPath);
    }
  }

  return { toDownload, unchanged, removed };
}
