import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface HttpCacheEntry {
  url: string;
  etag?: string;
  lastModified?: string;
  contentSha256: string;
  contentType?: string;
  charset?: string;
  fetchedAt: string;
  bodyFile: string;
}

export class HttpCache {
  constructor(private readonly cacheDir: string) {}

  private urlHash(url: string): string {
    return createHash('sha256').update(url).digest('hex');
  }

  private metaPath(hash: string): string {
    return join(this.cacheDir, `${hash}.meta.json`);
  }

  private bodyPath(hash: string): string {
    return join(this.cacheDir, `${hash}.body`);
  }

  async get(url: string): Promise<{ entry: HttpCacheEntry; body: Buffer } | null> {
    const hash = this.urlHash(url);
    try {
      const rawMeta = await readFile(this.metaPath(hash), 'utf-8');
      const entry = JSON.parse(rawMeta) as HttpCacheEntry;
      const body = await readFile(this.bodyPath(hash));
      return { entry, body };
    } catch {
      return null;
    }
  }

  async set(
    url: string,
    body: Buffer,
    headers: { etag?: string; lastModified?: string; contentType?: string; charset?: string }
  ): Promise<{ entry: HttpCacheEntry; contentChanged: boolean }> {
    await mkdir(this.cacheDir, { recursive: true });
    const hash = this.urlHash(url);
    const contentSha256 = createHash('sha256').update(body).digest('hex');

    const prev = await this.get(url);
    const contentChanged = !prev || prev.entry.contentSha256 !== contentSha256;

    const entry: HttpCacheEntry = {
      url,
      etag: headers.etag,
      lastModified: headers.lastModified,
      contentSha256,
      contentType: headers.contentType,
      charset: headers.charset,
      fetchedAt: new Date().toISOString(),
      bodyFile: `${hash}.body`,
    };

    await writeFile(this.metaPath(hash), JSON.stringify(entry, null, 2), 'utf-8');
    if (contentChanged) {
      await writeFile(this.bodyPath(hash), body);
    }

    return { entry, contentChanged };
  }

  async touch(url: string): Promise<void> {
    const prev = await this.get(url);
    if (!prev) return;
    prev.entry.fetchedAt = new Date().toISOString();
    const hash = this.urlHash(url);
    await writeFile(this.metaPath(hash), JSON.stringify(prev.entry, null, 2), 'utf-8');
  }
}
