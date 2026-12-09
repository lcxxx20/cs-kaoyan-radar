import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DomainCircuitBreaker } from '../src/http/breaker.js';
import { PoliteHttpClient } from '../src/http/client.js';
import { DomainRateLimiter } from '../src/http/rateLimiter.js';

describe('DomainRateLimiter', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces >= 4000ms interval between requests to the same domain using fake timers', async () => {
    vi.useFakeTimers();
    let now = 10_000;
    const limiter = new DomainRateLimiter({
      minIntervalMs: 4000,
      maxIntervalMs: 8000,
      randomFn: () => 0, // deterministic 4000ms
      nowFn: () => now,
      sleepFn: (ms) =>
        new Promise((resolve) => {
          setTimeout(() => {
            now += ms;
            resolve();
          }, ms);
        }),
    });

    const timestamps: number[] = [];
    const p1 = limiter.schedule('yz.chsi.com.cn', async () => {
      timestamps.push(now);
    });
    const p2 = limiter.schedule('yz.chsi.com.cn', async () => {
      timestamps.push(now);
    });

    await vi.runAllTimersAsync();
    await Promise.all([p1, p2]);

    expect(timestamps).toHaveLength(2);
    expect(timestamps[1] - timestamps[0]).toBeGreaterThanOrEqual(4000);
  });
});

describe('DomainCircuitBreaker', () => {
  it('trips after 3 consecutive failures and resets on success', () => {
    const breaker = new DomainCircuitBreaker(3);
    expect(breaker.isOpen('a.edu.cn')).toBe(false);
    breaker.recordFailure('a.edu.cn', 'timeout');
    breaker.recordFailure('a.edu.cn', 'timeout');
    expect(breaker.isOpen('a.edu.cn')).toBe(false);
    breaker.recordFailure('a.edu.cn', 'HTTP 503');
    expect(breaker.isOpen('a.edu.cn')).toBe(true);
    expect(breaker.getReason('a.edu.cn')).toBe('HTTP 503');

    breaker.recordFailure('b.edu.cn', 'err');
    breaker.recordSuccess('b.edu.cn');
    breaker.recordFailure('b.edu.cn', 'err');
    expect(breaker.isOpen('b.edu.cn')).toBe(false);
  });
});

describe('PoliteHttpClient conditional caching', () => {
  it('sends If-None-Match on repeat request and reuses cached body on 304', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'cskaoyan-cache-'));
    try {
      const calls: Array<{ url: string; headers: Record<string, string> }> = [];
      const client = new PoliteHttpClient({
        cacheDir: tmp,
        rateLimiter: new DomainRateLimiter({ minIntervalMs: 0, maxIntervalMs: 0 }),
        fetchImpl: async (url, init) => {
          const headers = (init?.headers ?? {}) as Record<string, string>;
          calls.push({ url, headers });
          if (calls.length === 1) {
            return new Response('<html><body>hello</body></html>', {
              status: 200,
              headers: { 'content-type': 'text/html; charset=utf-8', etag: '"v1"' },
            });
          }
          return new Response(null, { status: 304 });
        },
      });

      const r1 = await client.get('https://example.edu.cn/notice.html', { skipRobots: true });
      expect(r1.fromCache).toBe(false);
      expect(r1.contentChanged).toBe(true);
      expect(r1.text).toContain('hello');

      const r2 = await client.get('https://example.edu.cn/notice.html', { skipRobots: true });
      expect(calls[1].headers['If-None-Match']).toBe('"v1"');
      expect(r2.fromCache).toBe(true);
      expect(r2.contentChanged).toBe(false);
      expect(r2.text).toContain('hello');
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
