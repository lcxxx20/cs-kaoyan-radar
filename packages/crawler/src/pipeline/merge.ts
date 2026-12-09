import type { ScoreLine, SourceHealth } from '@cs-kaoyan-radar/shared';

function lineKey(l: ScoreLine): string {
  return [
    l.schoolId,
    l.year,
    l.majorCode,
    l.degreeType,
    l.lineType,
    l.region ?? '',
  ].join('::');
}

/**
 * Merges seed data, previous live data (fallback when a source fails), and newly crawled lines.
 * Rule: only entries with confidence === 'official-parsed' may overwrite seed data.
 */
export function mergeScoreLines(
  seedLines: ScoreLine[],
  previousLines: ScoreLine[],
  crawledLines: ScoreLine[],
  healthList: SourceHealth[]
): { lines: ScoreLine[]; updatedHealth: SourceHealth[] } {
  const map = new Map<string, ScoreLine>();

  // 1. Base layer: seed lines
  for (const s of seedLines) {
    map.set(lineKey(s), s);
  }

  // 2. Previous live parsed lines (for failed/stale sources fallback)
  const failedSchoolIds = new Set(
    healthList.filter((h) => h.status === 'failed' && h.schoolId).map((h) => h.schoolId!)
  );
  for (const prev of previousLines) {
    if (prev.confidence === 'official-parsed') {
      const k = lineKey(prev);
      if (failedSchoolIds.has(prev.schoolId) || !map.has(k)) {
        map.set(k, prev);
      }
    }
  }

  // 3. Newly crawled lines: only official-parsed overwrites seed
  for (const c of crawledLines) {
    if (c.confidence !== 'official-parsed') continue;
    map.set(lineKey(c), c);
  }

  // 4. Mark failed sources as 'stale' if fallback data exists for that schoolId
  const allSchoolIdsInMerged = new Set(Array.from(map.values()).map((l) => l.schoolId));
  const prevHealthMap = new Map<string, string | null>();
  const updatedHealth = healthList.map((h) => {
    if (h.status === 'failed' && h.schoolId && allSchoolIdsInMerged.has(h.schoolId)) {
      return {
        ...h,
        status: 'stale' as const,
        lastSuccessAt: prevHealthMap.get(h.sourceId) ?? h.lastSuccessAt,
        message: `${h.message}（已回退保留上一版数据）`,
      };
    }
    return h;
  });

  const merged = Array.from(map.values()).sort((a, b) => {
    if (a.schoolId !== b.schoolId) return a.schoolId.localeCompare(b.schoolId);
    if (a.year !== b.year) return b.year - a.year;
    return a.majorCode.localeCompare(b.majorCode);
  });

  return { lines: merged, updatedHealth };
}
