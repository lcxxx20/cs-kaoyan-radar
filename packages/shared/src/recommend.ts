import { matchMajorCode } from './majors.js';
import type { DegreeType, ExamType, Region, School, SchoolTag, ScoreLine } from './types.js';

export type RecommendTier = 'rush' | 'steady' | 'safe';

export interface RecommendInput {
  total: number;
  politics?: number | null;
  foreign?: number | null;
  subject1?: number | null;
  subject2?: number | null;
  region?: Region | 'ALL';
  degreeType?: DegreeType | 'ALL';
  tags?: SchoolTag[];
  examType?: ExamType | 'ALL';
  majorCode?: string | 'ALL';
}

export interface RecommendItem {
  school: School;
  majorCode: string;
  majorName: string;
  degreeType: DegreeType;
  examType: ExamType;
  predictedLine: number;
  mean: number;
  sigma: number;
  trend: number;
  margin: number;
  tier: RecommendTier;
  lowData: boolean;
  usedYears: number[];
  latestLine: ScoreLine;
}

export interface RecommendResult {
  rush: RecommendItem[];
  steady: RecommendItem[];
  safe: RecommendItem[];
}

const BASE_WEIGHTS = [0.5, 0.3, 0.2] as const;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getEffectiveScore(line: ScoreLine): number {
  if (line.admission?.minScore != null && line.admission.minScore > 0) {
    return line.admission.minScore;
  }
  return line.total;
}

function passesSingleSubjectCheck(
  input: RecommendInput,
  latest: ScoreLine,
  nationalFallback?: ScoreLine
): boolean {
  const politicsReq = latest.politics ?? nationalFallback?.politics ?? null;
  const foreignReq = latest.foreign ?? nationalFallback?.foreign ?? null;
  const sub1Req = latest.subject1 ?? nationalFallback?.subject1 ?? null;
  const sub2Req = latest.subject2 ?? nationalFallback?.subject2 ?? null;

  if (input.politics != null && politicsReq != null && input.politics < politicsReq) return false;
  if (input.foreign != null && foreignReq != null && input.foreign < foreignReq) return false;
  if (input.subject1 != null && sub1Req != null && input.subject1 < sub1Req) return false;
  if (input.subject2 != null && sub2Req != null && input.subject2 < sub2Req) return false;
  return true;
}

export function classifyMargin(margin: number, sigma: number): RecommendTier | null {
  if (margin < -2 * sigma) return null;
  if (margin < 0) return 'rush';
  if (margin < sigma + 10) return 'steady';
  return 'safe';
}

export function recommendSchools(
  input: RecommendInput,
  schools: School[],
  scoreLines: ScoreLine[],
  nationalLines: ScoreLine[] = []
): RecommendResult {
  const schoolMap = new Map<string, School>();
  for (const s of schools) {
    schoolMap.set(s.id, s);
  }

  // Group lines by schoolId + majorCode + degreeType
  const groups = new Map<string, ScoreLine[]>();
  for (const line of scoreLines) {
    if (line.lineType !== 'retest') continue;
    if (input.majorCode && input.majorCode !== 'ALL' && !matchMajorCode(line.majorCode, input.majorCode)) {
      continue;
    }
    const key = `${line.schoolId}::${line.majorCode}::${line.degreeType}`;
    const arr = groups.get(key) ?? [];
    arr.push(line);
    groups.set(key, arr);
  }

  const result: RecommendResult = { rush: [], steady: [], safe: [] };

  for (const lines of groups.values()) {
    const school = schoolMap.get(lines[0].schoolId);
    if (!school) continue;

    if (input.region && input.region !== 'ALL' && school.region !== input.region) continue;
    if (input.tags && input.tags.length > 0) {
      const hasAny = input.tags.some((t) => school.tags.includes(t));
      if (!hasAny) continue;
    }

    // Deduplicate by year (keep highest confidence / latest)
    const byYear = new Map<number, ScoreLine>();
    for (const l of lines) {
      const existing = byYear.get(l.year);
      if (!existing || l.confidence === 'official-parsed') {
        byYear.set(l.year, l);
      }
    }

    const sorted = Array.from(byYear.values()).sort((a, b) => b.year - a.year);
    const recent3 = sorted.slice(0, 3);
    if (recent3.length === 0) continue;

    const latest = recent3[0];
    if (input.degreeType && input.degreeType !== 'ALL' && latest.degreeType !== input.degreeType) {
      continue;
    }
    if (input.examType && input.examType !== 'ALL' && latest.examType !== input.examType) {
      continue;
    }

    const natFallback = nationalLines.find(
      (n) =>
        n.year === latest.year &&
        n.degreeType === latest.degreeType &&
        (n.region === undefined || n.region === school.region)
    );

    if (!passesSingleSubjectCheck(input, latest, natFallback)) {
      continue;
    }

    const scores = recent3.map(getEffectiveScore);
    const rawWeights = BASE_WEIGHTS.slice(0, scores.length);
    const weightSum = rawWeights.reduce((acc, w) => acc + w, 0);
    const weights = rawWeights.map((w) => w / weightSum);

    const mean = scores.reduce((acc, s, i) => acc + s * weights[i], 0);

    let sigma: number;
    const lowData = scores.length === 1;
    if (lowData) {
      sigma = 15;
    } else {
      const variance = scores.reduce((acc, s, i) => acc + weights[i] * Math.pow(s - mean, 2), 0);
      sigma = Math.max(5, Math.sqrt(variance));
    }

    let trend = 0;
    if (recent3.length >= 2) {
      const dy = recent3[0].year - recent3[1].year;
      if (dy > 0) {
        const slope = (scores[0] - scores[1]) / dy;
        trend = clamp(slope * 0.5, -10, 10);
      }
    }

    const predictedLine = Number((mean + trend).toFixed(1));
    const margin = Number((input.total - predictedLine).toFixed(1));
    const tier = classifyMargin(margin, sigma);
    if (!tier) continue;

    result[tier].push({
      school,
      majorCode: latest.majorCode,
      majorName: latest.majorName,
      degreeType: latest.degreeType,
      examType: latest.examType,
      predictedLine,
      mean: Number(mean.toFixed(1)),
      sigma: Number(sigma.toFixed(1)),
      trend: Number(trend.toFixed(1)),
      margin,
      tier,
      lowData,
      usedYears: recent3.map((r) => r.year),
      latestLine: latest,
    });
  }

  // Sort each tier cleanly: rush by closest to 0 margin (highest margin first),
  // steady by smallest |margin - 5|, safe by margin ascending (most relevant first)
  result.rush.sort((a, b) => b.margin - a.margin);
  result.steady.sort((a, b) => Math.abs(a.margin - 5) - Math.abs(b.margin - 5));
  result.safe.sort((a, b) => a.margin - b.margin);

  return result;
}
