import type { Confidence, ExamType, School, ScoreLine } from './types.js';

export type SchoolLevel = '985' | '211' | '双一流' | '省重点' | '一本';

export interface DegreeLinePair {
  year: number;
  academic?: ScoreLine;
  professional?: ScoreLine;
}

const CS_CORE_PREFIXES = ['0812', '0835', '0839'];
const CS_CORE_EXACT = new Set(['0854', '085404', '085405', '085410', '085411', '085412']);

/**
 * Returns true if majorCode belongs to core Computer Science / Software / AI / Cyber / BigData
 * where 408 vs CS self-proposition applies (excludes EE/Comm 085402 and Control 085406).
 */
export function isCsCoreMajor(majorCode: string): boolean {
  const code = majorCode.trim();
  if (CS_CORE_EXACT.has(code)) return true;
  return CS_CORE_PREFIXES.some((p) => code.startsWith(p));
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
 * Determine the effective CS exam subject type (408 / 自命题 / unknown):
 * 1. Verified official-manual school policy (reflects latest 2026/2027 408 switchover, e.g. CHD/Tsinghua)
 *    unless overridden by an official-parsed live CS core line.
 * 2. Latest non-unverified CS core score line with known examType (ignoring non-CS EE/Control lines).
 * 3. School metadata school.exam408 fallback.
 * 4. Latest unverified CS core score line with known examType.
 * 5. Otherwise 'unknown'.
 */
export function effectiveExamType(school: School, lines: ScoreLine[]): ExamType {
  const csLines = lines
    .filter((l) => isCsCoreMajor(l.majorCode) && l.examType !== 'unknown')
    .sort((a, b) => b.year - a.year);

  if (school.examConfidence === 'official-manual' && school.exam408 != null) {
    return school.exam408 ? '408' : '自命题';
  }

  const verifiedLine = csLines.find((l) => l.confidence !== 'unverified');
  if (verifiedLine) return verifiedLine.examType;

  if (school.exam408 === true) return '408';
  if (school.exam408 === false) return '自命题';

  const anyCsLine = csLines[0];
  if (anyCsLine) return anyCsLine.examType;

  return 'unknown';
}

/**
 * Determine confidence of the effective CS exam subject label shown in UI.
 * Never treats unverified reference lines as official verification.
 */
export function effectiveExamConfidence(school: School, lines: ScoreLine[]): Confidence {
  if (school.examConfidence === 'official-manual' && school.exam408 != null) {
    return 'official-manual';
  }
  const verifiedParsed = lines.find(
    (l) => isCsCoreMajor(l.majorCode) && l.examType !== 'unknown' && l.confidence === 'official-parsed'
  );
  if (verifiedParsed) return 'official-parsed';
  const verifiedManual = lines.find(
    (l) => isCsCoreMajor(l.majorCode) && l.examType !== 'unknown' && l.confidence === 'official-manual'
  );
  if (verifiedManual) return 'official-manual';
  return 'unverified';
}
