import { describe, expect, it } from 'vitest';
import { SchoolSchema } from '../src/schema.js';
import {
  effectiveExamConfidence,
  effectiveExamType,
  isCsCoreMajor,
  pairDegreeLines,
  schoolLevel,
} from '../src/schoolUtils.js';
import type { School, ScoreLine } from '../src/types.js';

function makeSchool(overrides: Partial<School> = {}): School {
  return {
    id: 'test-univ',
    name: '测试大学',
    province: '江苏',
    city: '南京',
    region: 'A',
    tags: [],
    csRating: 'B',
    selfLine: false,
    website: 'https://www.example.edu.cn',
    gradSchoolUrl: 'https://yz.example.edu.cn',
    ...overrides,
  };
}

function makeLine(overrides: Partial<ScoreLine> = {}): ScoreLine {
  return {
    schoolId: 'test-univ',
    year: 2025,
    majorCode: '081200',
    majorName: '计算机科学与技术',
    degreeType: 'academic',
    lineType: 'retest',
    total: 320,
    politics: 45,
    foreign: 45,
    subject1: 70,
    subject2: 70,
    examType: 'unknown',
    sourceUrl: 'https://yz.example.edu.cn/1',
    fetchedAt: '2026-01-01T00:00:00.000Z',
    confidence: 'official-manual',
    ...overrides,
  };
}

describe('SchoolSchema backward compatibility', () => {
  it('parses v1.0 school object without new optional fields', () => {
    const parsed = SchoolSchema.parse(makeSchool({ tags: ['985', '211', '双一流'] }));
    expect(parsed.id).toBe('test-univ');
  });

  it('parses tier-1 school with new optional fields', () => {
    const parsed = SchoolSchema.parse(
      makeSchool({
        schoolType: '理工',
        labels: ['省重点', '行业特色'],
        exam408: true,
        examNote: '统考 408',
        examConfidence: 'unverified',
      })
    );
    expect(parsed.schoolType).toBe('理工');
    expect(parsed.labels).toEqual(['省重点', '行业特色']);
    expect(parsed.exam408).toBe(true);
    expect(parsed.examConfidence).toBe('unverified');
  });
});

describe('schoolLevel', () => {
  it('returns highest level in priority order', () => {
    expect(schoolLevel(makeSchool({ tags: ['985', '211', '双一流'] }))).toBe('985');
    expect(schoolLevel(makeSchool({ tags: ['211', '双一流'] }))).toBe('211');
    expect(schoolLevel(makeSchool({ tags: ['双一流'], labels: ['省重点'] }))).toBe('双一流');
    expect(schoolLevel(makeSchool({ tags: [], labels: ['省重点', '部省共建'] }))).toBe('省重点');
    expect(schoolLevel(makeSchool({ tags: [], labels: ['行业特色'] }))).toBe('一本');
    expect(schoolLevel(makeSchool({ tags: [] }))).toBe('一本');
  });
});

describe('pairDegreeLines', () => {
  it('pairs lowest academic and professional line per year sorted descending', () => {
    const lines: ScoreLine[] = [
      makeLine({ year: 2024, degreeType: 'academic', total: 330, majorCode: '081200' }),
      makeLine({ year: 2024, degreeType: 'academic', total: 315, majorCode: '083500' }),
      makeLine({ year: 2024, degreeType: 'professional', total: 305, majorCode: '085404' }),
      makeLine({ year: 2025, degreeType: 'academic', total: 340 }),
      makeLine({ year: 2025, degreeType: 'professional', total: 325, majorCode: '085404' }),
      makeLine({ year: 2025, degreeType: 'professional', total: 335, majorCode: '085410' }),
    ];

    const paired = pairDegreeLines(lines);
    expect(paired).toHaveLength(2);
    expect(paired[0].year).toBe(2025);
    expect(paired[0].academic?.total).toBe(340);
    expect(paired[0].professional?.total).toBe(325);
    expect(paired[1].year).toBe(2024);
    expect(paired[1].academic?.total).toBe(315);
    expect(paired[1].professional?.total).toBe(305);
  });

  it('handles missing degree type for a year', () => {
    const lines = [makeLine({ year: 2025, degreeType: 'professional', total: 300 })];
    const paired = pairDegreeLines(lines);
    expect(paired).toHaveLength(1);
    expect(paired[0].academic).toBeUndefined();
    expect(paired[0].professional?.total).toBe(300);
  });
});

describe('effectiveExamType', () => {
  it('prefers non-unknown score line examType over school metadata', () => {
    const school = makeSchool({ exam408: false });
    const lines = [
      makeLine({ year: 2024, examType: '自命题' }),
      makeLine({ year: 2025, examType: '408' }),
    ];
    expect(effectiveExamType(school, lines)).toBe('408');
  });

  it('falls back to school.exam408 when score lines are missing or unknown', () => {
    expect(effectiveExamType(makeSchool({ exam408: true }), [])).toBe('408');
    expect(
      effectiveExamType(makeSchool({ exam408: false }), [makeLine({ examType: 'unknown' })])
    ).toBe('自命题');
    expect(effectiveExamType(makeSchool({ exam408: null }), [])).toBe('unknown');
    expect(effectiveExamType(makeSchool(), [])).toBe('unknown');
  });

  it('respects official-manual 408 switchover (e.g. ChangAn Univ / Tsinghua) even when older lines or EE/Control lines are 自命题', () => {
    const chd = makeSchool({
      id: 'chd',
      name: '长安大学',
      exam408: true,
      examConfidence: 'official-manual',
    });
    const lines = [
      makeLine({ schoolId: 'chd', year: 2025, majorCode: '081200', examType: '自命题', confidence: 'unverified' }),
      makeLine({ schoolId: 'chd', year: 2026, majorCode: '085402', majorName: '通信工程', examType: '自命题', confidence: 'unverified' }),
      makeLine({ schoolId: 'chd', year: 2026, majorCode: '085406', majorName: '控制工程', examType: '自命题', confidence: 'unverified' }),
      makeLine({ schoolId: 'chd', year: 2026, majorCode: '081200', examType: '408', confidence: 'unverified' }),
    ];
    expect(effectiveExamType(chd, lines)).toBe('408');
    expect(effectiveExamConfidence(chd, lines)).toBe('official-manual');
  });

  it('does not let EE/Control 自命题 pollute CS exam type for unverified schools', () => {
    const unverifiedSchool = makeSchool({ exam408: null, examConfidence: 'unverified' });
    const lines = [
      makeLine({ year: 2026, majorCode: '081200', examType: 'unknown', confidence: 'unverified' }),
      makeLine({ year: 2026, majorCode: '085402', majorName: '通信工程', examType: '自命题', confidence: 'unverified' }),
      makeLine({ year: 2026, majorCode: '085406', majorName: '控制工程', examType: '自命题', confidence: 'unverified' }),
    ];
    expect(isCsCoreMajor('085402')).toBe(false);
    expect(isCsCoreMajor('085406')).toBe(false);
    expect(isCsCoreMajor('085410')).toBe(true);
    expect(effectiveExamType(unverifiedSchool, lines)).toBe('unknown');
    expect(effectiveExamConfidence(unverifiedSchool, lines)).toBe('unverified');
  });
});
