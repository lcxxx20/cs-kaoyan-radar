import * as cheerio from 'cheerio';
import type { ScoreLine, SourceHealth, TiaojiNotice } from '@cs-kaoyan-radar/shared';
import type { PoliteHttpClient } from '../http/client.js';
import { parseScoreLinesFromPdfBuffer } from './pdfParser.js';
import { parseScoreTablesFromHtml } from './tableParser.js';

export interface SourceConfig {
  id: string;
  schoolId: string;
  type: 'national' | 'announcement-list';
  listUrl: string;
  extraUrls?: string[];
  keywords?: string;
  tiaojiKeywords?: string;
  enabled: boolean;
  reason?: string;
}

export interface AnnouncementCrawlResult {
  scoreLines: ScoreLine[];
  tiaojiNotices: TiaojiNotice[];
  health: SourceHealth;
}

const DEFAULT_SCORE_KEYWORDS = /复试.*(分数线|基本要求|办法|通知)|复试线|自划线/;
const DEFAULT_TIAOJI_KEYWORDS = /调剂/;

function resolveUrl(href: string, base: string): string | null {
  try {
    if (!href || href.startsWith('javascript:') || href.startsWith('#')) return null;
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function inferYear(text: string, url: string): number | null {
  const m = text.match(/(202[1-6])/) ?? url.match(/(202[1-6])/);
  return m ? Number(m[1]) : null;
}

export async function crawlAnnouncementList(
  source: SourceConfig,
  client: PoliteHttpClient
): Promise<AnnouncementCrawlResult> {
  const nowIso = new Date().toISOString();
  if (!source.enabled) {
    return {
      scoreLines: [],
      tiaojiNotices: [],
      health: {
        sourceId: source.id,
        schoolId: source.schoolId,
        status: 'disabled',
        lastSuccessAt: null,
        message: source.reason ?? 'Disabled in sources.yaml',
      },
    };
  }

  const scoreRe = source.keywords ? new RegExp(source.keywords) : DEFAULT_SCORE_KEYWORDS;
  const tiaojiRe = source.tiaojiKeywords ? new RegExp(source.tiaojiKeywords) : DEFAULT_TIAOJI_KEYWORDS;

  try {
    const listRes = await client.get(source.listUrl);
    const $ = cheerio.load(listRes.text);
    const scoreLinks: Array<{ url: string; title: string; year: number }> = [];
    const tiaojiNotices: TiaojiNotice[] = [];
    const seenUrls = new Set<string>();

    $('a').each((_, el) => {
      const title = $(el).text().replace(/\s+/g, ' ').trim();
      const href = $(el).attr('href') ?? '';
      const absUrl = resolveUrl(href, source.listUrl);
      if (!absUrl || !title || seenUrls.has(absUrl)) return;

      if (tiaojiRe.test(title)) {
        seenUrls.add(absUrl);
        const dateMatch = $(el).parent().text().match(/(202\d[-./年]\d{1,2}[-./月]\d{1,2})/);
        tiaojiNotices.push({
          schoolId: source.schoolId,
          title,
          url: absUrl,
          publishedAt: dateMatch ? dateMatch[1].replace(/[年月]/g, '-').replace(/日/g, '') : null,
          fetchedAt: nowIso,
        });
      }

      if (scoreRe.test(title) || (/^202[1-6]$/.test(title) && /info|ssln|fsx/i.test(absUrl))) {
        seenUrls.add(absUrl);
        const year = inferYear(title, absUrl) ?? new Date().getFullYear();
        if (year >= 2021 && year <= 2026) {
          scoreLinks.push({ url: absUrl, title, year });
        }
      }
    });

    for (const extra of source.extraUrls ?? []) {
      if (!seenUrls.has(extra)) {
        seenUrls.add(extra);
        const year = inferYear(extra, extra) ?? new Date().getFullYear();
        scoreLinks.push({ url: extra, title: `extra-${year}`, year });
      }
    }

    // Also inspect current list page itself in case it directly contains a score table
    const directLines = parseScoreTablesFromHtml(listRes.text, {
      schoolId: source.schoolId,
      year: inferYear(listRes.text, source.listUrl) ?? new Date().getFullYear(),
      sourceUrl: source.listUrl,
      fetchedAt: nowIso,
    });

    const allScoreLines: ScoreLine[] = [...directLines];
    let manualNeededCount = 0;

    // Fetch up to 6 most recent matching announcement posts
    const topLinks = scoreLinks.sort((a, b) => b.year - a.year).slice(0, 6);
    for (const item of topLinks) {
      try {
        if (item.url.toLowerCase().endsWith('.pdf')) {
          const pdfRes = await client.get(item.url);
          const lines = await parseScoreLinesFromPdfBuffer(pdfRes.body, {
            schoolId: source.schoolId,
            year: item.year,
            sourceUrl: item.url,
            fetchedAt: nowIso,
          });
          allScoreLines.push(...lines);
          continue;
        }

        const detailRes = await client.get(item.url);
        const parsed = parseScoreTablesFromHtml(detailRes.text, {
          schoolId: source.schoolId,
          year: item.year,
          sourceUrl: item.url,
          fetchedAt: nowIso,
        });

        if (parsed.length > 0) {
          allScoreLines.push(...parsed);
        } else {
          // Check for embedded PDF links on detail page
          const $d = cheerio.load(detailRes.text);
          const pdfHref = $d('a[href$=".pdf"], a[href*=".pdf?"]').first().attr('href');
          const pdfUrl = pdfHref ? resolveUrl(pdfHref, item.url) : null;
          if (pdfUrl) {
            const pdfRes = await client.get(pdfUrl);
            const pdfLines = await parseScoreLinesFromPdfBuffer(pdfRes.body, {
              schoolId: source.schoolId,
              year: item.year,
              sourceUrl: pdfUrl,
              fetchedAt: nowIso,
            });
            allScoreLines.push(...pdfLines);
          } else if ($d('img').length > 0 && $d('table').length === 0) {
            manualNeededCount += 1;
          }
        }
      } catch {
        // Individual post error shouldn't fail the whole list
      }
    }

    const msgParts = [
      `公告链接 ${scoreLinks.length} 条`,
      `解析分数线 ${allScoreLines.length} 条`,
      `调剂公告 ${tiaojiNotices.length} 条`,
    ];
    if (manualNeededCount > 0) {
      msgParts.push(`含纯图片公告 ${manualNeededCount} 条(manual-needed)`);
    }

    return {
      scoreLines: allScoreLines,
      tiaojiNotices: tiaojiNotices.slice(0, 10),
      health: {
        sourceId: source.id,
        schoolId: source.schoolId,
        status: 'ok',
        lastSuccessAt: nowIso,
        message: msgParts.join('，'),
      },
    };
  } catch (err) {
    return {
      scoreLines: [],
      tiaojiNotices: [],
      health: {
        sourceId: source.id,
        schoolId: source.schoolId,
        status: 'failed',
        lastSuccessAt: null,
        message: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
