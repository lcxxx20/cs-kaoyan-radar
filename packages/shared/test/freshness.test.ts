import { describe, expect, it } from 'vitest';
import { computeFreshness, diffManifestFiles } from '../src/freshness.js';
import { compareSemVer, computeVersionCode } from '../src/version.js';

describe('computeFreshness', () => {
  it('marks dataset stale after 30 days', () => {
    const now = new Date('2026-04-15T00:00:00Z');
    const fresh = computeFreshness('2026-04-01T00:00:00Z', [{ year: 2026 }], now);
    expect(fresh.daysAgo).toBe(14);
    expect(fresh.isStale).toBe(false);
    expect(fresh.missingCurrentYearInSeason).toBe(false);

    const stale = computeFreshness('2026-03-01T00:00:00Z', [{ year: 2025 }], now);
    expect(stale.daysAgo).toBe(45);
    expect(stale.isStale).toBe(true);
    expect(stale.missingCurrentYearInSeason).toBe(true);
  });
});

describe('diffManifestFiles', () => {
  it('detects new, modified, unchanged, and removed files', () => {
    const remote = {
      'schools.json': { sha256: 'a'.repeat(64), size: 10 },
      'national-lines.json': { sha256: 'b'.repeat(64), size: 20 },
      'scores/pku.json': { sha256: 'c'.repeat(64), size: 30 },
    };
    const local = {
      'schools.json': 'a'.repeat(64),
      'national-lines.json': '0'.repeat(64),
      'scores/old.json': 'd'.repeat(64),
    };
    const diff = diffManifestFiles(remote, local);
    expect(diff.unchanged).toEqual(['schools.json']);
    expect(diff.toDownload).toEqual(['national-lines.json', 'scores/pku.json']);
    expect(diff.removed).toEqual(['scores/old.json']);
  });
});

describe('version helpers', () => {
  it('compares semver and computes versionCode', () => {
    expect(compareSemVer('1.2.0', '1.1.9')).toBe(1);
    expect(compareSemVer('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemVer('1.0.0', '2.0.0')).toBe(-1);
    expect(computeVersionCode('1.2.3')).toBe(10203);
  });
});
