import type { DegreeType, ExamType } from '@cs-kaoyan-radar/shared';
import { GITHUB_REPO } from './updateService';

export type ContributeIssueType =
  | '分数线有误'
  | '补充分数线'
  | '院校信息有误'
  | '考试科目有误';

export interface ContributeForm {
  issueType: ContributeIssueType;
  schoolId: string;
  schoolName: string;
  year: number;
  majorCode: string;
  majorName: string;
  degreeType: DegreeType;
  total: string;
  politics: string;
  foreign: string;
  subject1: string;
  subject2: string;
  examType: ExamType;
  sourceUrl: string;
  note: string;
}

function numOrNull(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return 'null';
  const n = Number(trimmed);
  return Number.isFinite(n) ? String(n) : 'null';
}

export function buildScoreLineYaml(form: ContributeForm): string {
  const nowIso = new Date().toISOString();
  const majorCode = form.majorCode.trim() || '085404';
  const majorName = form.majorName.trim() || '计算机技术';
  const sourceUrl = form.sourceUrl.trim() || 'https://';
  const total = numOrNull(form.total);

  return [
    `- schoolId: ${form.schoolId || 'unknown'}`,
    `  year: ${form.year}`,
    `  majorCode: "${majorCode}"`,
    `  majorName: "${majorName}"`,
    `  degreeType: ${form.degreeType}`,
    `  lineType: retest`,
    `  total: ${total === 'null' ? 300 : total}`,
    `  politics: ${numOrNull(form.politics)}`,
    `  foreign: ${numOrNull(form.foreign)}`,
    `  subject1: ${numOrNull(form.subject1)}`,
    `  subject2: ${numOrNull(form.subject2)}`,
    `  examType: ${form.examType}`,
    `  sourceUrl: ${sourceUrl}`,
    `  fetchedAt: "${nowIso}"`,
    `  confidence: unverified`,
  ].join('\n');
}

export function buildContributeIssueUrl(form: ContributeForm): string {
  const yaml = buildScoreLineYaml(form);
  const degreeLabel = form.degreeType === 'academic' ? '学硕' : '专硕';
  const detailLines = [
    `反馈类型：${form.issueType}`,
    `考试科目：${form.examType}`,
    `总分：${form.total.trim() || '未填'}`,
    `单科（政治/外语/业务一/业务二）：${form.politics || '-'} / ${form.foreign || '-'} / ${form.subject1 || '-'} / ${form.subject2 || '-'}`,
    form.note.trim() ? `备注说明：${form.note.trim()}` : '',
  ].filter(Boolean);

  const base = `https://github.com/${GITHUB_REPO}/issues/new`;
  const params = new URLSearchParams({
    template: 'data-error.yml',
    title: `[${form.issueType}] ${form.schoolName || form.schoolId || '院校数据'}`,
    school: form.schoolId ? `${form.schoolName} (${form.schoolId})` : form.schoolName,
    year_major: `${form.year}年 ${form.majorCode || '085404'} ${form.majorName || '计算机类'} (${degreeLabel})`,
    detail: detailLines.join('\n'),
    source_url: form.sourceUrl.trim(),
    yaml,
  });

  let url = `${base}?${params.toString()}`;
  if (url.length > 6000) {
    params.delete('yaml');
    url = `${base}?${params.toString()}`;
    if (url.length > 6000) {
      params.set('detail', detailLines.join('\n').slice(0, 800));
      url = `${base}?${params.toString()}`;
    }
  }
  return url;
}
