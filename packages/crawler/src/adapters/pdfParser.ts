import { createRequire } from 'node:module';
import type { Confidence, ScoreLine } from '@cs-kaoyan-radar/shared';

const require = createRequire(import.meta.url);

export interface PdfParseOptions {
  schoolId: string;
  year: number;
  sourceUrl: string;
  fetchedAt?: string;
  confidence?: Confidence;
}

const CS_LINE_RE =
  /(0812\d{0,2}|0854\d{0,2}|0835\d{0,2}|0839\d{0,2}|0810\d{0,2}|0811\d{0,2})?\s*([^\d\n]{0,20}?(?:计算机|软件工程|网络空间安全|人工智能|大数据|电子信息|通信工程|信息与通信|控制工程|控制科学)[^\d\n]{0,20})/;

export function parseScoreLinesFromText(text: string, opts: PdfParseOptions): ScoreLine[] {
  const fetchedAt = opts.fetchedAt ?? new Date().toISOString();
  const confidence = opts.confidence ?? 'official-parsed';
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: ScoreLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(CS_LINE_RE);
    if (!m) continue;

    // Look at current line + next line in case PDF wraps columns
    const windowText = `${line} ${lines[i + 1] ?? ''}`;
    // Strip subject exam codes like (408), 408计算机 before extracting score numbers
    const scoreText = windowText.replace(/[（(]?\b408\b[）)]?/g, ' ');
    const numbers = Array.from(scoreText.matchAll(/\b(\d{2,3})\b/g))
      .map((x) => Number(x[1]))
      .filter((n) => n >= 30 && n <= 500);

    const totalCandidates = numbers.filter((n) => n >= 200 && n <= 500);
    if (totalCandidates.length === 0) continue;

    // Usually total is either the first >= 200 number after the code/name, or the largest <= 500
    const total = totalCandidates[0];
    const singles = numbers.filter((n) => n >= 30 && n <= 150);

    let majorCode = m[1] ?? '';
    const majorName = (m[2] ?? '计算机类').replace(/\s+/g, '');
    if (!majorCode) {
      if (/软件/.test(majorName)) majorCode = '083500';
      else if (/网安|网络空间/.test(majorName)) majorCode = '083900';
      else if (/人工智能/.test(majorName)) majorCode = '085410';
      else if (/大数据/.test(majorName)) majorCode = '085411';
      else if (/通信/.test(majorName)) majorCode = '085402';
      else if (/控制/.test(majorName)) majorCode = '085406';
      else if (/电子信息/.test(majorName)) majorCode = '085404';
      else majorCode = '081200';
    }

    const degreeType = /^0854/.test(majorCode) || /专业学位|专硕/.test(windowText)
      ? 'professional'
      : 'academic';

    let politics: number | null = null;
    let foreign: number | null = null;
    let subject1: number | null = null;
    let subject2: number | null = null;

    if (singles.length >= 4) {
      [politics, foreign, subject1, subject2] = singles.slice(0, 4);
    } else if (singles.length === 2) {
      politics = singles[0];
      foreign = singles[0];
      subject1 = singles[1];
      subject2 = singles[1];
    }

    results.push({
      schoolId: opts.schoolId,
      year: opts.year,
      majorCode,
      majorName,
      degreeType,
      lineType: 'retest',
      total,
      politics,
      foreign,
      subject1,
      subject2,
      examType: /408/.test(windowText) ? '408' : /自命题/.test(windowText) ? '自命题' : 'unknown',
      sourceUrl: opts.sourceUrl,
      fetchedAt,
      confidence,
    });
  }

  return results;
}

export async function parseScoreLinesFromPdfBuffer(
  buffer: Buffer,
  opts: PdfParseOptions
): Promise<ScoreLine[]> {
  // Import internal implementation to skip pdf-parse's top-level test runner bug
  const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
    buf: Buffer
  ) => Promise<{ text: string }>;
  const data = await pdfParse(buffer);
  return parseScoreLinesFromText(data.text, opts);
}
