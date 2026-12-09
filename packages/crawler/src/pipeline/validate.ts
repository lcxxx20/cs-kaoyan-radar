import {
  SchoolSchema,
  ScoreLineSchema,
  TiaojiNoticeSchema,
  TimelineEventSchema,
  type School,
  type ScoreLine,
  type TiaojiNotice,
  type TimelineEvent,
} from '@cs-kaoyan-radar/shared';
import { z } from 'zod';

export interface AnomalyWarning {
  schoolId: string;
  majorCode: string;
  yearFrom: number;
  yearTo: number;
  delta: number;
}

export function validateDataset(input: {
  schools: School[];
  nationalLines: ScoreLine[];
  schoolScores: ScoreLine[];
  tiaoji: TiaojiNotice[];
  timeline: TimelineEvent[];
}): { warnings: AnomalyWarning[] } {
  z.array(SchoolSchema).parse(input.schools);
  z.array(ScoreLineSchema).parse(input.nationalLines);
  z.array(ScoreLineSchema).parse(input.schoolScores);
  z.array(TiaojiNoticeSchema).parse(input.tiaoji);
  z.array(TimelineEventSchema).parse(input.timeline);

  // Check year-over-year jump > 40 points without dropping
  const warnings: AnomalyWarning[] = [];
  const grouped = new Map<string, ScoreLine[]>();
  for (const line of [...input.nationalLines, ...input.schoolScores]) {
    const k = `${line.schoolId}::${line.majorCode}::${line.degreeType}::${line.region ?? ''}`;
    const arr = grouped.get(k) ?? [];
    arr.push(line);
    grouped.set(k, arr);
  }

  for (const lines of grouped.values()) {
    const sorted = [...lines].sort((a, b) => a.year - b.year);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (curr.year - prev.year === 1) {
        const delta = curr.total - prev.total;
        if (Math.abs(delta) > 40) {
          warnings.push({
            schoolId: curr.schoolId,
            majorCode: curr.majorCode,
            yearFrom: prev.year,
            yearTo: curr.year,
            delta,
          });
        }
      }
    }
  }

  return { warnings };
}
