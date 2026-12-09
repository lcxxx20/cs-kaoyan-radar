import type { ScoreLine, SourceHealth } from '@cs-kaoyan-radar/shared';
import type { PoliteHttpClient } from '../http/client.js';

export async function checkSeedSourceUrls(
  lines: ScoreLine[],
  client: PoliteHttpClient,
  limit = 10
): Promise<SourceHealth[]> {
  const uniqueUrls = Array.from(new Set(lines.map((l) => l.sourceUrl))).slice(0, limit);
  const healthList: SourceHealth[] = [];

  for (const url of uniqueUrls) {
    const nowIso = new Date().toISOString();
    try {
      const res = await client.get(url);
      healthList.push({
        sourceId: `seed-check:${new URL(url).hostname}`,
        status: res.status >= 200 && res.status < 400 ? 'ok' : 'failed',
        lastSuccessAt: nowIso,
        message: `HTTP ${res.status} (${res.fromCache ? 'cache' : 'live'})`,
      });
    } catch (err) {
      healthList.push({
        sourceId: `seed-check:${url}`,
        status: 'failed',
        lastSuccessAt: null,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return healthList;
}
