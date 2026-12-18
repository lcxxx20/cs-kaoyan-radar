import type { DegreeType, School, ScoreLine } from './types.js';
import { effectiveExamType, isCsCoreMajor } from './schoolUtils.js';

export type MajorCategory = 'cs' | 'ee';

export interface HotMajorMeta {
  code: string;
  aliasCodes: string[];
  name: string;
  shortName: string;
  category: MajorCategory;
  degreeType: DegreeType;
  tag: string;
  examHint: string;
  desc: string;
  gradient: string;
}

export const HOT_MAJORS: HotMajorMeta[] = [
  {
    code: '081200',
    aliasCodes: ['0812'],
    name: '计算机科学与技术',
    shortName: '计科学硕',
    category: 'cs',
    degreeType: 'academic',
    tag: '计算机王牌学硕',
    examHint: '数一 + 英一 + 408/计算机专业课',
    desc: '计算机核心一级学科，学术深造与直博读博首选，名校推免占比高。',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
  },
  {
    code: '085404',
    aliasCodes: ['0854'],
    name: '计算机技术',
    shortName: '计算机技术',
    category: 'cs',
    degreeType: 'professional',
    tag: '招生体量最大',
    examHint: '数一/数二 + 英一/英二 + 408/自命题',
    desc: '电子信息类招生规模最大的计算机专硕方向，面向工程研发与大厂就业。',
    gradient: 'linear-gradient(135deg, #2563eb 0%, #06b6d4 100%)',
  },
  {
    code: '085410',
    aliasCodes: [],
    name: '人工智能',
    shortName: '人工智能',
    category: 'cs',
    degreeType: 'professional',
    tag: '当前热度第一',
    examHint: '数一/数二 + 408/AI专业课',
    desc: '聚焦大模型、深度学习、计算机视觉与具身智能，近年报考热度与复试线领跑。',
    gradient: 'linear-gradient(135deg, #ec4899 0%, #f97316 100%)',
  },
  {
    code: '085405',
    aliasCodes: ['083500', '0835'],
    name: '软件工程',
    shortName: '软件工程',
    category: 'cs',
    degreeType: 'professional',
    tag: '大厂就业友好',
    examHint: '408/软件工程专业基础',
    desc: '偏重系统架构、工程开发与云原生实践，多所名校软件学院单独招生名额充足。',
    gradient: 'linear-gradient(135deg, #0ea5e9 0%, #10b981 100%)',
  },
  {
    code: '085412',
    aliasCodes: ['083900', '0839'],
    name: '网络空间安全',
    shortName: '网安',
    category: 'cs',
    degreeType: 'professional',
    tag: '国家战略紧缺',
    examHint: '408/网络安全专业基础',
    desc: '涵盖密码学、攻防对抗、数据安全与合规治理，央国企与头部安全大厂需求旺盛。',
    gradient: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
  },
  {
    code: '085411',
    aliasCodes: [],
    name: '大数据技术与工程',
    shortName: '大数据',
    category: 'cs',
    degreeType: 'professional',
    tag: '交叉上岸优选',
    examHint: '408/数据结构与数据库',
    desc: '数据挖掘、分布式计算与金融科技交叉热门，财经与综合高校普遍开设、性价比高。',
    gradient: 'linear-gradient(135deg, #14b8a6 0%, #0284c7 100%)',
  },
  {
    code: '085402',
    aliasCodes: ['081000', '0810', '085401'],
    name: '通信工程',
    shortName: '通信工程',
    category: 'ee',
    degreeType: 'professional',
    tag: '泛工科热门·不考408',
    examHint: '数一/数二 + 信号与系统/通信原理(自命题)',
    desc: '聚焦5G/6G、无线通信与网络芯片，华为/中兴/三大运营商核心对口方向。',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
  },
  {
    code: '085406',
    aliasCodes: ['081100', '0811'],
    name: '控制工程',
    shortName: '控制工程',
    category: 'ee',
    degreeType: 'professional',
    tag: '自动化/机器人热门',
    examHint: '数一/数二 + 自动控制原理(自命题)',
    desc: '机器人控制、自动驾驶与工业智能化核心专业，跨考计算机/自动化考生的热门互补方向。',
    gradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
  },
];

const HOT_MAJOR_MAP = new Map<string, HotMajorMeta>(HOT_MAJORS.map((m) => [m.code, m]));

export function getHotMajorByCode(code: string): HotMajorMeta | undefined {
  return HOT_MAJOR_MAP.get(code);
}

/**
 * Matches a ScoreLine.majorCode against a target hot major code (supporting standard academic aliases,
 * e.g. 083500 -> 085405 Software Engineering, 083900 -> 085412 Cybersecurity).
 */
export function matchMajorCode(lineMajorCode: string, targetCode: string): boolean {
  if (!targetCode || targetCode === 'ALL') return true;
  const lc = lineMajorCode.trim();
  const tc = targetCode.trim();
  if (lc === tc) return true;
  const meta = HOT_MAJOR_MAP.get(tc);
  if (!meta) return lc.startsWith(tc);
  return meta.aliasCodes.some((alias) => lc === alias || (alias.length === 4 && lc.startsWith(alias)));
}

export interface HotMajorSchoolEntry {
  school: School;
  line: ScoreLine;
}

export interface HotMajorSummary {
  meta: HotMajorMeta;
  schoolCount: number;
  latestYear: number | null;
  avgScore: number | null;
  medianScore: number | null;
  minScore: number | null;
  maxScore: number | null;
  exam408Count: number;
  exam408Ratio: number;
  entries: HotMajorSchoolEntry[];
}

/**
 * Compute nationwide statistics and per-school latest score entries for each of the 8 hot majors.
 */
export function summarizeHotMajors(
  schools: School[],
  scoreLines: ScoreLine[]
): HotMajorSummary[] {
  const schoolMap = new Map<string, School>(schools.map((s) => [s.id, s]));
  const linesBySchool = new Map<string, ScoreLine[]>();
  for (const l of scoreLines) {
    if (l.lineType !== 'retest') continue;
    const arr = linesBySchool.get(l.schoolId) ?? [];
    arr.push(l);
    linesBySchool.set(l.schoolId, arr);
  }

  return HOT_MAJORS.map((meta) => {
    const bestPerSchool = new Map<string, ScoreLine>();

    for (const l of scoreLines) {
      if (l.lineType !== 'retest') continue;
      if (!schoolMap.has(l.schoolId)) continue;
      if (!matchMajorCode(l.majorCode, meta.code)) continue;

      const prev = bestPerSchool.get(l.schoolId);
      if (
        !prev ||
        l.year > prev.year ||
        (l.year === prev.year &&
          l.majorCode === meta.code &&
          prev.majorCode !== meta.code) ||
        (l.year === prev.year &&
          l.confidence === 'official-parsed' &&
          prev.confidence !== 'official-parsed')
      ) {
        bestPerSchool.set(l.schoolId, l);
      }
    }

    const entries: HotMajorSchoolEntry[] = [];
    let latestYear: number | null = null;
    let exam408Count = 0;

    for (const [schoolId, line] of bestPerSchool.entries()) {
      const school = schoolMap.get(schoolId)!;
      entries.push({ school, line });
      if (latestYear === null || line.year > latestYear) latestYear = line.year;

      if (meta.category === 'cs') {
        const eff = effectiveExamType(school, linesBySchool.get(schoolId) ?? []);
        if (eff === '408') exam408Count++;
      }
    }

    entries.sort((a, b) => b.line.total - a.line.total || a.school.name.localeCompare(b.school.name));

    const totals = entries.map((e) => e.line.total).sort((a, b) => a - b);
    const n = totals.length;
    const avgScore = n > 0 ? Math.round(totals.reduce((s, v) => s + v, 0) / n) : null;
    const medianScore =
      n > 0
        ? n % 2 === 1
          ? totals[(n - 1) / 2]
          : Math.round((totals[n / 2 - 1] + totals[n / 2]) / 2)
        : null;

    return {
      meta,
      schoolCount: n,
      latestYear,
      avgScore,
      medianScore,
      minScore: n > 0 ? totals[0] : null,
      maxScore: n > 0 ? totals[n - 1] : null,
      exam408Count,
      exam408Ratio: n > 0 ? Math.round((exam408Count / n) * 100) : 0,
      entries,
    };
  });
}

export interface SchoolMajorSnapshot {
  majorCode: string;
  majorName: string;
  shortName: string;
  category: MajorCategory;
  year: number;
  total: number;
  diffFromMin: number;
  line: ScoreLine;
}

/**
 * Latest-year cross-major score comparison inside a single university.
 */
export function getSchoolMajorSnapshots(lines: ScoreLine[]): SchoolMajorSnapshot[] {
  const retest = lines.filter((l) => l.lineType === 'retest');
  if (retest.length === 0) return [];

  const latestByMajor = new Map<string, ScoreLine>();
  for (const l of retest) {
    const key = `${l.majorCode}::${l.degreeType}`;
    const prev = latestByMajor.get(key);
    if (
      !prev ||
      l.year > prev.year ||
      (l.year === prev.year &&
        l.confidence === 'official-parsed' &&
        prev.confidence !== 'official-parsed')
    ) {
      latestByMajor.set(key, l);
    }
  }

  const list = Array.from(latestByMajor.values()).sort((a, b) => b.total - a.total);
  const minTotal = Math.min(...list.map((l) => l.total));

  return list.map((l) => {
    const meta = HOT_MAJORS.find((m) => matchMajorCode(l.majorCode, m.code));
    return {
      majorCode: l.majorCode,
      majorName: l.majorName,
      shortName: meta?.shortName ?? l.majorName,
      category: meta?.category ?? (isCsCoreMajor(l.majorCode) ? 'cs' : 'ee'),
      year: l.year,
      total: l.total,
      diffFromMin: l.total - minTotal,
      line: l,
    };
  });
}
