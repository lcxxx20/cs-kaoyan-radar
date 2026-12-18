import { describe, expect, it } from 'vitest';
import {
  getSchoolMajorSnapshots,
  HOT_MAJORS,
  matchMajorCode,
  summarizeHotMajors,
} from '../src/majors.js';
import { recommendSchools } from '../src/recommend.js';
import type { School, ScoreLine } from '../src/types.js';

function makeSchool(overrides: Partial<School> = {}): School {
  return {
    id: 'chd',
    name: '长安大学',
    province: '陕西',
    city: '西安',
    region: 'A',
    tags: ['211', '双一流'],
    csRating: 'B-',
    selfLine: false,
    website: 'https://www.chd.edu.cn',
    gradSchoolUrl: 'https://yzb.chd.edu.cn',
    exam408: true,
    examConfidence: 'official-manual',
    ...overrides,
  };
}

function makeLine(overrides: Partial<ScoreLine> = {}): ScoreLine {
  return {
    schoolId: 'chd',
    year: 2026,
    majorCode: '081200',
    majorName: '计算机科学与技术',
    degreeType: 'academic',
    lineType: 'retest',
    total: 310,
    politics: 35,
    foreign: 35,
    subject1: 53,
    subject2: 53,
    examType: '408',
    sourceUrl: 'https://yzb.chd.edu.cn',
    fetchedAt: '2026-12-18T00:00:00.000Z',
    confidence: 'unverified',
    ...overrides,
  };
}

describe('HOT_MAJORS & matchMajorCode', () => {
  it('defines 8 core IT and engineering hot majors', () => {
    expect(HOT_MAJORS).toHaveLength(8);
    expect(HOT_MAJORS.map((m) => m.code)).toEqual([
      '081200',
      '085404',
      '085410',
      '085405',
      '085412',
      '085411',
      '085402',
      '085406',
    ]);
  });

  it('matches exact codes and standard academic aliases', () => {
    expect(matchMajorCode('085410', '085410')).toBe(true);
    expect(matchMajorCode('083500', '085405')).toBe(true);
    expect(matchMajorCode('083900', '085412')).toBe(true);
    expect(matchMajorCode('081000', '085402')).toBe(true);
    expect(matchMajorCode('081100', '085406')).toBe(true);
    expect(matchMajorCode('085402', '085410')).toBe(false);
    expect(matchMajorCode('085402', 'ALL')).toBe(true);
  });
});

describe('summarizeHotMajors & getSchoolMajorSnapshots', () => {
  it('aggregates school count, average, median, and 408 ratio per hot major', () => {
    const s1 = makeSchool({ id: 'chd', name: '长安大学', exam408: true, examConfidence: 'official-manual' });
    const s2 = makeSchool({ id: 'nwpu', name: '西北工业大学', exam408: false, examConfidence: 'official-manual' });
    const lines: ScoreLine[] = [
      makeLine({ schoolId: 'chd', majorCode: '085410', majorName: '人工智能', degreeType: 'professional', total: 310 }),
      makeLine({ schoolId: 'nwpu', majorCode: '085410', majorName: '人工智能', degreeType: 'professional', total: 350, examType: '自命题' }),
      makeLine({ schoolId: 'chd', majorCode: '085402', majorName: '通信工程', degreeType: 'professional', total: 298, examType: '自命题' }),
    ];

    const summaries = summarizeHotMajors([s1, s2], lines);
    const ai = summaries.find((s) => s.meta.code === '085410')!;
    expect(ai.schoolCount).toBe(2);
    expect(ai.avgScore).toBe(330);
    expect(ai.medianScore).toBe(330);
    expect(ai.minScore).toBe(310);
    expect(ai.maxScore).toBe(350);
    expect(ai.exam408Count).toBe(1);
    expect(ai.exam408Ratio).toBe(50);

    const comm = summaries.find((s) => s.meta.code === '085402')!;
    expect(comm.schoolCount).toBe(1);
    expect(comm.exam408Count).toBe(0);
  });

  it('computes cross-major diffs inside one school', () => {
    const lines: ScoreLine[] = [
      makeLine({ majorCode: '085410', majorName: '人工智能', degreeType: 'professional', total: 315 }),
      makeLine({ majorCode: '081200', majorName: '计算机科学与技术', degreeType: 'academic', total: 305 }),
      makeLine({ majorCode: '085402', majorName: '通信工程', degreeType: 'professional', total: 295, examType: '自命题' }),
    ];
    const snaps = getSchoolMajorSnapshots(lines);
    expect(snaps).toHaveLength(3);
    expect(snaps[0].majorCode).toBe('085410');
    expect(snaps[0].diffFromMin).toBe(20);
    expect(snaps[2].diffFromMin).toBe(0);
  });
});

describe('recommendSchools majorCode filter', () => {
  it('filters recommendations strictly by selected majorCode', () => {
    const s1 = makeSchool({ id: 'chd' });
    const lines: ScoreLine[] = [
      makeLine({ year: 2026, majorCode: '085410', majorName: '人工智能', degreeType: 'professional', total: 315 }),
      makeLine({ year: 2025, majorCode: '085410', majorName: '人工智能', degreeType: 'professional', total: 310 }),
      makeLine({ year: 2026, majorCode: '085402', majorName: '通信工程', degreeType: 'professional', total: 300, examType: '自命题' }),
      makeLine({ year: 2025, majorCode: '085402', majorName: '通信工程', degreeType: 'professional', total: 296, examType: '自命题' }),
    ];

    const aiOnly = recommendSchools({ total: 320, majorCode: '085410' }, [s1], lines);
    const allItems = [...aiOnly.rush, ...aiOnly.steady, ...aiOnly.safe];
    expect(allItems).toHaveLength(1);
    expect(allItems[0].majorCode).toBe('085410');
  });
});
