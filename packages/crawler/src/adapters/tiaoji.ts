import type { TiaojiNotice } from '@cs-kaoyan-radar/shared';

export function mergeTiaojiNotices(
  crawled: TiaojiNotice[],
  seedOrPrev: TiaojiNotice[]
): TiaojiNotice[] {
  const byUrl = new Map<string, TiaojiNotice>();
  for (const n of seedOrPrev) {
    byUrl.set(n.url, n);
  }
  for (const n of crawled) {
    byUrl.set(n.url, n);
  }
  return Array.from(byUrl.values()).sort((a, b) => {
    const da = a.publishedAt ?? a.fetchedAt;
    const db = b.publishedAt ?? b.fetchedAt;
    return db.localeCompare(da);
  });
}
