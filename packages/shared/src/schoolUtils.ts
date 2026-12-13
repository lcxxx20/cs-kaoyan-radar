import type { ExamType, School, ScoreLine } from './types.js';

export type SchoolLevel = '985' | '211' | '双一流' | '省重点' | '一本';

export interface DegreeLinePair {
  year: number;
  academic?: ScoreLine;
  professional?: ScoreLine;
}

/**
 * Return the highest tier label for a school in priority order.
 */
export function schoolLevel(school: School): SchoolLevel {
  if (school.tags.includes('985')) return '985';
  if (school.tags.includes('211')) return '211';
  if (school.tags.includes('双一流')) return '双一流';
  if (school.labels?.includes('省重点')) return '省重点';
  return '一本';
}

/**
 * Group score lines by year and pick the lowest total score line for academic and professional degrees.
 * Results are sorted by year descending.
 */
export function pairDegreeLines(lines: ScoreLine[]): DegreeLinePair[] {
  const retestLines = lines.filter((l) => l.lineType === 'retest');
  const source = retestLines.length > 0 ? retestLines : lines;

  const byYear = new Map<number, DegreeLinePair>();
  for (const line of source) {
    let pair = byYear.get(line.year);
    if (!pair) {
      pair = { year: line.year };
      byYear.set(line.year, pair);
    }

    const slot = line.degreeType;
    const prev = pair[slot];
    if (
      !prev ||
      line.total < prev.total ||
      (line.total === prev.total &&
        line.confidence === 'official-parsed' &&
        prev.confidence !== 'official-parsed')
    ) {
      pair[slot] = line;
    }
  }

  return Array.from(byYear.values()).sort((a, b) => b.year - a.year);
}

/**
 * Determine the effective exam subject type (408 / 自命题 / unknown),
 * prioritizing known score lines (latest year first) before falling back to school metadata.
 */
export function effectiveExamType(school: School, lines: ScoreLine[]): ExamType {
  const sorted = [...lines].sort((a, b) => b.year - a.year);
  const fromLine = sorted.find((l) => l.examType !== 'unknown');
  if (fromLine) return fromLine.examType;

  if (school.exam408 === true) return '408';
  if (school.exam408 === false) return '自命题';
  return 'unknown';
}
