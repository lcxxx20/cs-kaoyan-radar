import iconv from 'iconv-lite';
import { fetch as undiciFetch, type Response } from 'undici';
import { DomainCircuitBreaker } from './breaker.js';
import { HttpCache } from './cache.js';
import { DomainRateLimiter } from './rateLimiter.js';
import { RobotsChecker } from './robots.js';

export const BOT_USER_AGENT =
  'CsKaoyanRadarBot/1.0 (+https://github.com/lcxxx20/cs-kaoyan-radar)';

export interface FetchResult {
  url: string;
  status: number;
  body: Buffer;
  text: string;
  contentType: string;
  fromCache: boolean;
  contentChanged: boolean;
}

export interface PoliteClientOptions {
  cacheDir?: string;
  timeoutMs?: number;
  maxRetries?: number;
  maxPagesPerDomain?: number;
  rateLimiter?: DomainRateLimiter;
  breaker?: DomainCircuitBreaker;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  sleepFn?: (ms: number) => Promise<void>;
}

export function detectCharset(contentType: string, raw: Buffer): string {
  const ctMatch = contentType.match(/charset=([^;\s"']+)/i);
  if (ctMatch) return ctMatch[1].toLowerCase();

  const head = raw.subarray(0, 2048).toString('latin1');
  const metaMatch =
    head.match(/<meta[^>]+charset=["']?\s*([a-zA-Z0-9\-_]+)/i) ??
    head.match(/content=["'][^"']*charset=([a-zA-Z0-9\-_]+)/i);
  if (metaMatch) return metaMatch[1].toLowerCase();

  return 'utf-8';
}

export function decodeBuffer(raw: Buffer, contentType: string): string {
  const charset = detectCharset(contentType, raw);
  if (charset === 'gbk' || charset === 'gb2312' || charset === 'gb18030') {
    return iconv.decode(raw, 'gb18030');
  }
  return raw.toString('utf-8');
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const dateMs = Date.parse(value);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

export class PoliteHttpClient {
  private readonly cache: HttpCache;
  private readonly rateLimiter: DomainRateLimiter;
  private readonly breaker: DomainCircuitBreaker;
  private readonly robots: RobotsChecker;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly maxPagesPerDomain: number;
  private readonly fetchImpl: (url: string, init?: RequestInit) => Promise<Response>;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly domainPageCounts = new Map<string, number>();

  constructor(options: PoliteClientOptions = {}) {
    this.cache = new HttpCache(options.cacheDir ?? '.cache/http');
    this.rateLimiter = options.rateLimiter ?? new DomainRateLimiter();
    this.breaker = options.breaker ?? new DomainCircuitBreaker(3);
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.maxRetries = options.maxRetries ?? 3;
    this.maxPagesPerDomain = options.maxPagesPerDomain ?? 30;
    this.fetchImpl =
      options.fetchImpl ??
      ((u, init) => undiciFetch(u, init as Parameters<typeof undiciFetch>[1]));
    this.sleepFn =
      options.sleepFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

    this.robots = new RobotsChecker(BOT_USER_AGENT, async (robotsUrl) => {
      try {
        const res = await this.rawFetchWithTimeout(robotsUrl, {});
        if (!res.ok) return null;
        return await res.text();
      } catch {
        return null;
      }
    });
  }

  private async rawFetchWithTimeout(
    url: string,
    headers: Record<string, string>
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(url, {
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml,application/pdf,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          ...headers,
        },
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async get(url: string, opts: { skipRobots?: boolean } = {}): Promise<FetchResult> {
    const parsed = new URL(url);
    const domain = parsed.hostname;

    if (this.breaker.isOpen(domain)) {
      throw new Error(`Circuit breaker open for ${domain}: ${this.breaker.getReason(domain)}`);
    }

    const usedPages = this.domainPageCounts.get(domain) ?? 0;
    if (usedPages >= this.maxPagesPerDomain) {
      throw new Error(`Max pages per domain (${this.maxPagesPerDomain}) reached for ${domain}`);
    }

    let crawlDelayMs: number | undefined;
    if (!opts.skipRobots) {
      const robotsRes = await this.robots.check(url);
      if (!robotsRes.allowed) {
        throw new Error(`Blocked by robots.txt: ${url}`);
      }
      crawlDelayMs = robotsRes.crawlDelayMs;
    }

    this.domainPageCounts.set(domain, usedPages + 1);

    const cached = await this.cache.get(url);
    const condHeaders: Record<string, string> = {};
    if (cached?.entry.etag) condHeaders['If-None-Match'] = cached.entry.etag;
    if (cached?.entry.lastModified) condHeaders['If-Modified-Since'] = cached.entry.lastModified;

    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await this.rateLimiter.schedule(
          domain,
          () => this.rawFetchWithTimeout(url, condHeaders),
          crawlDelayMs
        );

        if (res.status === 304 && cached) {
          this.breaker.recordSuccess(domain);
          await this.cache.touch(url);
          const ct = cached.entry.contentType ?? 'text/html';
          return {
            url,
            status: 304,
            body: cached.body,
            text: ct.includes('pdf') ? '' : decodeBuffer(cached.body, ct),
            contentType: ct,
            fromCache: true,
            contentChanged: false,
          };
        }

        if (res.status === 429 || res.status === 403 || res.status >= 500) {
          const retryAfterMs = parseRetryAfter(res.headers.get('retry-after'));
          const backoffMs = retryAfterMs ?? Math.min(30_000, 1500 * Math.pow(2, attempt));
          lastErr = new Error(`HTTP ${res.status} for ${url}`);
          if (attempt < this.maxRetries) {
            await this.sleepFn(backoffMs);
            continue;
          }
          this.breaker.recordFailure(domain, `HTTP ${res.status}`);
          throw lastErr;
        }

        if (!res.ok) {
          throw new Error(`HTTP ${res.status} for ${url}`);
        }

        const arrBuf = await res.arrayBuffer();
        const body = Buffer.from(arrBuf);
        const ct = res.headers.get('content-type') ?? 'text/html';
        const etag = res.headers.get('etag') ?? undefined;
        const lastModified = res.headers.get('last-modified') ?? undefined;

        const { contentChanged } = await this.cache.set(url, body, {
          etag,
          lastModified,
          contentType: ct,
        });

        this.breaker.recordSuccess(domain);

        return {
          url,
          status: res.status,
          body,
          text: ct.includes('pdf') ? '' : decodeBuffer(body, ct),
          contentType: ct,
          fromCache: false,
          contentChanged,
        };
      } catch (err) {
        lastErr = err;
        if (attempt < this.maxRetries) {
          const backoffMs = Math.min(20_000, 1500 * Math.pow(2, attempt));
          await this.sleepFn(backoffMs);
          continue;
        }
        this.breaker.recordFailure(domain, err instanceof Error ? err.message : String(err));
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  getBreaker(): DomainCircuitBreaker {
    return this.breaker;
  }
}
