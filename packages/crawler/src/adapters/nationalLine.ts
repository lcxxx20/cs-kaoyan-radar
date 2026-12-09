import * as cheerio from 'cheerio';
import JSON5 from 'json5';
import type { ScoreLine } from '@cs-kaoyan-radar/shared';
import type { PoliteHttpClient } from '../http/client.js';

interface ChsiDkxEntry {
  year: string;
  typeaone: string;
  typeatwo: string;
  typebone: string;
  typebtwo: string;
}

interface ChsiTyhxEntry {
  name: string;
  gjx?: {
    typea?: number[];
    typeb?: number[];
  };
  dkx?: ChsiDkxEntry[];
}

export interface ChsiZhxEntry {
  yxmc: string;
  yearList: Array<{ year: string; url: string }>;
}

/**
 * Safely extracts a JS array literal assigned to `var <varName> = [...]`
 * using balanced bracket scanning (no eval / vm) and parses it via JSON5.
 */
export function extractJsArrayVar<T = unknown>(source: string, varName: string): T[] | null {
  const assignRe = new RegExp(`\\b(?:var|let|const)\\s+${varName}\\s*=\\s*\\[`);
  const m = assignRe.exec(source);
  if (!m) return null;

  const startIdx = m.index + m[0].length - 1; // points to '['
  let depth = 0;
  let inStr: string | null = null;
  let escaped = false;

  for (let i = startIdx; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        const rawLiteral = source.slice(startIdx, i + 1);
        try {
          const parsed = JSON5.parse(rawLiteral);
          return Array.isArray(parsed) ? (parsed as T[]) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function extractZhxListFromHtml(html: string): ChsiZhxEntry[] {
  const $ = cheerio.load(html);
  let result: ChsiZhxEntry[] = [];
  $('script').each((_, el) => {
    const txt = $(el).html() ?? '';
    if (!txt.includes('zhxList')) return;
    const arr = extractJsArrayVar<ChsiZhxEntry>(txt, 'zhxList');
    if (arr && arr.length > 0) {
      result = arr;
    }
  });
  return result;
}

/**
 * Parses national engineering lines from CHSI's lnfsx*.shtml embedded script JSON5 arrays,
 * falling back to HTML table parsing if needed.
 */
export function parseNationalLinesFromHtml(
  html: string,
  sourceUrl: string,
  defaultYear?: number
): ScoreLine[] {
  const $ = cheerio.load(html);
  const fetchedAt = new Date().toISOString();
  const results: ScoreLine[] = [];

  $('script').each((_, el) => {
    const txt = $(el).html() ?? '';
    if (!txt.includes('tyhxList') || !txt.includes('gjxYears')) return;

    const years = extractJsArrayVar<number>(txt, 'gjxYears');
    const tyhxList = extractJsArrayVar<ChsiTyhxEntry>(txt, 'tyhxList');
    if (!years || !tyhxList) return;

    const eng = tyhxList.find((item) => item.name === '工学');
    if (!eng?.gjx?.typea || !eng?.gjx?.typeb) return;

    const dkxByYear = new Map<number, ChsiDkxEntry>();
    for (const d of eng.dkx ?? []) {
      const y = Number(d.year);
      if (!Number.isNaN(y)) dkxByYear.set(y, d);
    }

    years.forEach((year, idx) => {
      const totalA = eng.gjx?.typea?.[idx];
      const totalB = eng.gjx?.typeb?.[idx];
      const dkx = dkxByYear.get(year);

      const s100A = dkx ? Number(dkx.typeaone) : null;
      const s150A = dkx ? Number(dkx.typeatwo) : null;
      const s100B = dkx ? Number(dkx.typebone) : null;
      const s150B = dkx ? Number(dkx.typebtwo) : null;

      const variants: Array<{
        majorCode: string;
        majorName: string;
        degreeType: 'academic' | 'professional';
      }> = [
        { majorCode: '08', majorName: '工学（学硕国家线）', degreeType: 'academic' },
        {
          majorCode: '0854',
          majorName: '电子信息（专硕，执行工学线）',
          degreeType: 'professional',
        },
      ];

      for (const v of variants) {
        if (typeof totalA === 'number' && totalA >= 200 && totalA <= 500) {
          results.push({
            schoolId: 'national',
            year,
            majorCode: v.majorCode,
            majorName: v.majorName,
            degreeType: v.degreeType,
            lineType: 'national',
            region: 'A',
            total: totalA,
            politics: s100A,
            foreign: s100A,
            subject1: s150A,
            subject2: s150A,
            examType: 'unknown',
            sourceUrl,
            fetchedAt,
            confidence: 'official-parsed',
          });
        }
        if (typeof totalB === 'number' && totalB >= 200 && totalB <= 500) {
          results.push({
            schoolId: 'national',
            year,
            majorCode: v.majorCode,
            majorName: v.majorName,
            degreeType: v.degreeType,
            lineType: 'national',
            region: 'B',
            total: totalB,
            politics: s100B,
            foreign: s100B,
            subject1: s150B,
            subject2: s150B,
            examType: 'unknown',
            sourceUrl,
            fetchedAt,
            confidence: 'official-parsed',
          });
        }
      }
    });
  });

  if (results.length > 0) {
    return results;
  }

  // Fallback for plain HTML tables
  const pageText = $('body').text();
  const yearMatch =
    pageText.match(/(202[1-6])\s*年全国硕士研究生/) ?? sourceUrl.match(/(202[1-6])/);
  const year = yearMatch ? Number(yearMatch[1]) : (defaultYear ?? new Date().getFullYear());

  $('table').each((_, tableEl) => {
    const rows = $(tableEl).find('tr').toArray();
    for (const tr of rows) {
      const cells = $(tr)
        .find('th, td')
        .toArray()
        .map((c) => $(c).text().replace(/\s+/g, ' ').trim());
      const rowText = cells.join(' ');
      if (!/工学|0854|电子信息/.test(rowText)) continue;
      const nums = cells
        .map((c) => {
          const m = c.match(/(\d{2,3})/);
          return m ? Number(m[1]) : null;
        })
        .filter((n): n is number => n !== null);
      const totals = nums.filter((n) => n >= 230 && n <= 400);
      if (totals.length === 0) continue;
      const singles100 = nums.filter((n) => n >= 30 && n <= 70);
      const singles150 = nums.filter((n) => n >= 45 && n <= 110);

      results.push({
        schoolId: 'national',
        year,
        majorCode: '08',
        majorName: '工学（学硕国家线）',
        degreeType: 'academic',
        lineType: 'national',
        region: 'A',
        total: totals[0],
        politics: singles100[0] ?? null,
        foreign: singles100[0] ?? null,
        subject1: singles150[0] ?? null,
        subject2: singles150[0] ?? null,
        examType: 'unknown',
        sourceUrl,
        fetchedAt,
        confidence: 'official-parsed',
      });
    }
  });

  return results;
}

export async function crawlNationalLines(
  client: PoliteHttpClient,
  urls: string[]
): Promise<{ lines: ScoreLine[]; ok: boolean; message: string }> {
  const byKey = new Map<string, ScoreLine>();
  const errors: string[] = [];

  for (const url of urls) {
    try {
      const res = await client.get(url);
      const parsed = parseNationalLinesFromHtml(res.text, url);
      for (const line of parsed) {
        const k = `${line.year}::${line.majorCode}::${line.region ?? ''}`;
        if (!byKey.has(k)) {
          byKey.set(k, line);
        }
      }
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const lines = Array.from(byKey.values());
  return {
    lines,
    ok: lines.length > 0,
    message:
      lines.length > 0
        ? `成功解析 ${lines.length} 条国家线（覆盖 ${new Set(lines.map((l) => l.year)).size} 年）`
        : errors.join('; ') || 'No national lines parsed',
  };
}
