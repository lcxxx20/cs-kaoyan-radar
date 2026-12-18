import * as cheerio from 'cheerio';
import type { Confidence, DegreeType, ExamType, ScoreLine } from '@cs-kaoyan-radar/shared';

export interface TableParseOptions {
  schoolId: string;
  year: number;
  sourceUrl: string;
  fetchedAt?: string;
  confidence?: Confidence;
  lineType?: 'national' | 'retest';
  includeBroadEngineering?: boolean;
}

const CS_CODE_RE =
  /\b(0812\d{0,2}|0854\d{0,2}|0835\d{0,2}|0839\d{0,2}|0810\d{0,2}|0811\d{0,2}|085211|085212)\b/;
const CS_NAME_RE =
  /(计算机|软件工程|网络空间安全|人工智能|大数据|电子信息|通信工程|信息与通信|控制工程|控制科学)/;

function parseNum(text: string): number | null {
  const cleaned = text.replace(/[^\d.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (Number.isNaN(n)) return null;
  return n;
}

function parseValidTotal(text: string): number | null {
  const m = text.match(/\b([2-4]\d{2}(?:\.\d)?)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 200 && n <= 500 ? n : null;
}

function parseValidSingle(text: string): number | null {
  const m = text.match(/\b(\d{2,3}(?:\.\d)?)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 30 && n <= 150 ? n : null;
}

function inferDegreeType(code: string, name: string, rowText: string): DegreeType {
  if (/专业学位|专硕/.test(rowText)) return 'professional';
  if (/学术型|学硕|学术学位/.test(rowText)) return 'academic';
  if (/^0854|^0852/.test(code)) return 'professional';
  return 'academic';
}

function inferExamType(rowText: string): ExamType {
  if (/408/.test(rowText)) return '408';
  if (/自命题/.test(rowText)) return '自命题';
  return 'unknown';
}

interface ColMap {
  code: number;
  name: number;
  degreeType: number;
  total: number;
  politics: number;
  foreign: number;
  subject1: number;
  subject2: number;
  single100: number;
  single150: number;
}

function detectColumns(headers: string[]): ColMap {
  const map: ColMap = {
    code: -1,
    name: -1,
    degreeType: -1,
    total: -1,
    politics: -1,
    foreign: -1,
    subject1: -1,
    subject2: -1,
    single100: -1,
    single150: -1,
  };

  headers.forEach((raw, idx) => {
    const h = raw.replace(/\s+/g, '');
    if (/专业代码|学科代码|代码/.test(h) && map.code === -1) map.code = idx;
    else if (/专业名称|学科专业|专业|学科|门类|学院/.test(h) && map.name === -1) map.name = idx;
    else if (/学位类型|类别|类型/.test(h) && map.degreeType === -1) map.degreeType = idx;
    else if (/总分/.test(h) && map.total === -1) map.total = idx;
    else if (/政治|一单元/.test(h) && map.politics === -1) map.politics = idx;
    else if (/外语|英语|二单元/.test(h) && map.foreign === -1) map.foreign = idx;
    else if (/业务课一|业务一|数学|三单元/.test(h) && map.subject1 === -1) map.subject1 = idx;
    else if (/业务课二|业务二|专业课|四单元/.test(h) && map.subject2 === -1) map.subject2 = idx;
    else if (/满分=100|满分100|100分/.test(h) && map.single100 === -1) map.single100 = idx;
    else if (/满分>100|大于100|150分/.test(h) && map.single150 === -1) map.single150 = idx;
  });

  return map;
}

export function parseScoreTablesFromHtml(html: string, opts: TableParseOptions): ScoreLine[] {
  const $ = cheerio.load(html);
  const fetchedAt = opts.fetchedAt ?? new Date().toISOString();
  const confidence = opts.confidence ?? 'official-parsed';
  const lineType = opts.lineType ?? 'retest';
  const results: ScoreLine[] = [];

  $('table').each((_, tableEl) => {
    const rows = $(tableEl).find('tr').toArray();
    if (rows.length < 2) return;

    const extractCells = (tr: (typeof rows)[number]) =>
      $(tr)
        .find('th, td')
        .toArray()
        .map((cell) => $(cell).text().replace(/\s+/g, ' ').trim());

    let headerIdx = 0;
    let headerCells = extractCells(rows[0]);
    let cols = detectColumns(headerCells);

    // Sometimes row 0 is a title banner spanning multiple columns
    if (cols.total === -1 && rows.length > 2) {
      const row1Cells = extractCells(rows[1]);
      const cols1 = detectColumns(row1Cells);
      if (cols1.total !== -1) {
        headerIdx = 1;
        headerCells = row1Cells;
        cols = cols1;
      }
    }

    if (cols.total === -1) return;

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const cells = extractCells(rows[i]);
      if (cells.length === 0) continue;
      const rowText = cells.join(' ');

      const codeMatch = rowText.match(CS_CODE_RE);
      const nameMatch = rowText.match(CS_NAME_RE);
      const isBroadEng = opts.includeBroadEngineering && /\b08\b|工学/.test(rowText);

      if (!codeMatch && !nameMatch && !isBroadEng) continue;

      const totalCell = cols.total < cells.length ? cells[cols.total] : '';
      const total = parseValidTotal(totalCell) ?? parseValidTotal(rowText);
      if (total === null) continue;

      let majorCode = codeMatch ? codeMatch[1] : '';
      let majorName =
        cols.name >= 0 && cols.name < cells.length
          ? cells[cols.name]
          : nameMatch
            ? nameMatch[1]
            : '计算机类';

      if (!majorCode) {
        if (/软件/.test(majorName)) majorCode = '083500';
        else if (/网安|网络空间/.test(majorName)) majorCode = '083900';
        else if (/人工智能/.test(majorName)) majorCode = '085410';
        else if (/大数据/.test(majorName)) majorCode = '085411';
        else if (/通信/.test(majorName)) majorCode = '085402';
        else if (/控制/.test(majorName)) majorCode = '085406';
        else if (/电子信息|专硕/.test(majorName + rowText)) majorCode = '085404';
        else if (isBroadEng) majorCode = '08';
        else majorCode = '081200';
      }

      majorName = majorName.replace(CS_CODE_RE, '').trim() || '计算机科学与技术';

      const single100 =
        cols.single100 >= 0 && cols.single100 < cells.length
          ? parseValidSingle(cells[cols.single100])
          : null;
      const single150 =
        cols.single150 >= 0 && cols.single150 < cells.length
          ? parseValidSingle(cells[cols.single150])
          : null;

      const politics =
        (cols.politics >= 0 && cols.politics < cells.length
          ? parseValidSingle(cells[cols.politics])
          : null) ?? single100;
      const foreign =
        (cols.foreign >= 0 && cols.foreign < cells.length
          ? parseValidSingle(cells[cols.foreign])
          : null) ?? single100;
      const subject1 =
        (cols.subject1 >= 0 && cols.subject1 < cells.length
          ? parseValidSingle(cells[cols.subject1])
          : null) ?? single150;
      const subject2 =
        (cols.subject2 >= 0 && cols.subject2 < cells.length
          ? parseValidSingle(cells[cols.subject2])
          : null) ?? single150;

      const degreeType = inferDegreeType(
        majorCode,
        majorName,
        (cols.degreeType >= 0 && cols.degreeType < cells.length ? cells[cols.degreeType] : '') +
          ' ' +
          rowText
      );

      results.push({
        schoolId: opts.schoolId,
        year: opts.year,
        majorCode,
        majorName,
        degreeType,
        lineType,
        total,
        politics,
        foreign,
        subject1,
        subject2,
        examType: inferExamType(rowText),
        sourceUrl: opts.sourceUrl,
        fetchedAt,
        confidence,
      });
    }
  });

  return results;
}

export function extractNumFromText(text: string): number | null {
  return parseNum(text);
}
