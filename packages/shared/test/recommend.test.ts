import { describe, expect, it } from 'vitest';
import { classifyMargin, recommendSchools } from '../src/recommend.js';
import type { School, ScoreLine } from '../src/types.js';

const mockSchools: School[] = [
  {
    id: 'tsinghua',
    name: '清华大学',
    province: '北京',
    city: '北京',
    region: 'A',
    tags: ['985', '211', '双一流'],
    csRating: 'A+',
    selfLine: true,
    website: 'https://www.tsinghua.edu.cn',
    gradSchoolUrl: 'https://yz.tsinghua.edu.cn',
  },
  {
    id: 'hust',
    name: '华中科技大学',
    province: '湖北',
    city: '武汉',
    region: 'A',
    tags: ['985', '211', '双一流'],
    csRating: 'A',
    selfLine: true,
    website: 'https://www.hust.edu.cn',
    gradSchoolUrl: 'https://gszs.hust.edu.cn',
  },
  {
    id: 'ynu',
    name: '云南大学',
    province: '云南',
    city: '昆明',
    region: 'B',
    tags: ['211', '双一流'],
    csRating: 'B-',
    selfLine: false,
    website: 'https://www.ynu.edu.cn',
    gradSchoolUrl: 'https://www.grs.ynu.edu.cn',
  },
];

function makeLine(overrides: Partial<ScoreLine>): ScoreLine {
  return {
    schoolId: 'hust',
    year: 2025,
    majorCode: '081200',
    majorName: '计算机科学与技术',
    degreeType: 'academic',
    lineType: 'retest',
    total: 350,
    politics: 50,
    foreign: 50,
    subject1: 75,
    subject2: 75,
    examType: '408',
    sourceUrl: 'https://example.edu.cn/1',
    fetchedAt: '2026-01-01T00:00:00.000Z',
    confidence: 'official-manual',
    ...overrides,
  };
}

describe('classifyMargin boundaries', () => {
  it('excludes when margin < -2*sigma', () => {
    expect(classifyMargin(-10.1, 5)).toBeNull();
    expect(classifyMargin(-31, 15)).toBeNull();
  });

  it('classifies [-2*sigma, 0) as rush', () => {
    expect(classifyMargin(-10, 5)).toBe('rush');
    expect(classifyMargin(-0.1, 5)).toBe('rush');
  });

  it('classifies [0, sigma + 10) as steady', () => {
    expect(classifyMargin(0, 5)).toBe('steady');
    expect(classifyMargin(14.9, 5)).toBe('steady');
  });

  it('classifies >= sigma + 10 as safe', () => {
    expect(classifyMargin(15, 5)).toBe('safe');
    expect(classifyMargin(30, 5)).toBe('safe');
  });
});

describe('recommendSchools', () => {
  it('uses admission.minScore when available and computes weighted mean, sigma, trend', () => {
    const lines: ScoreLine[] = [
      makeLine({
        schoolId: 'hust',
        year: 2025,
        total: 340,
        admission: { minScore: 360, maxScore: 410, avgScore: 380 },
      }),
      makeLine({
        schoolId: 'hust',
        year: 2024,
        total: 335,
        admission: { minScore: 350 },
      }),
      makeLine({
        schoolId: 'hust',
        year: 2023,
        total: 330,
        admission: { minScore: 340 },
      }),
    ];
    // mean = 360*0.5 + 350*0.3 + 340*0.2 = 180 + 105 + 68 = 353
    // slope = (360-350)/1 = 10 -> trend = clamp(5, -10, 10) = 5 -> predicted = 358
    const res = recommendSchools({ total: 362 }, mockSchools, lines);
    expect(res.steady).toHaveLength(1);
    expect(res.steady[0].predictedLine).toBe(358);
    expect(res.steady[0].margin).toBe(4);
    expect(res.steady[0].lowData).toBe(false);
  });

  it('sets sigma = 15 and lowData = true when only 1 year of data exists', () => {
    const lines: ScoreLine[] = [
      makeLine({ schoolId: 'ynu', year: 2025, total: 300 }),
    ];
    const res = recommendSchools({ total: 280 }, mockSchools, lines);
    expect(res.rush).toHaveLength(1);
    expect(res.rush[0].sigma).toBe(15);
    expect(res.rush[0].lowData).toBe(true);
  });

  it('excludes schools when single subject score is below requirement', () => {
    const lines: ScoreLine[] = [
      makeLine({ schoolId: 'tsinghua', year: 2025, total: 360, politics: 55, foreign: 55 }),
    ];
    const res = recommendSchools(
      { total: 400, politics: 54, foreign: 70 },
      mockSchools,
      lines
    );
    expect(res.rush).toHaveLength(0);
    expect(res.steady).toHaveLength(0);
    expect(res.safe).toHaveLength(0);
  });

  it('filters by region, tags, degreeType, examType', () => {
    const lines: ScoreLine[] = [
      makeLine({ schoolId: 'tsinghua', year: 2025, total: 360, examType: '408' }),
      makeLine({ schoolId: 'ynu', year: 2025, total: 280, examType: '自命题', degreeType: 'professional' }),
    ];
    const res = recommendSchools(
      { total: 350, region: 'B', tags: ['211'], degreeType: 'professional', examType: '自命题' },
      mockSchools,
      lines
    );
    expect(res.safe).toHaveLength(1);
    expect(res.safe[0].school.id).toBe('ynu');
  });
});
