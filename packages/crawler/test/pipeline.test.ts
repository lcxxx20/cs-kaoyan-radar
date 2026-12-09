import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { School, ScoreLine } from '@cs-kaoyan-radar/shared';
import { describe, expect, it } from 'vitest';
import { buildDistData, sha256Buffer } from '../src/pipeline/build.js';
import { mergeScoreLines } from '../src/pipeline/merge.js';

const school: School = {
  id: 'pku',
  name: '北京大学',
  province: '北京',
  city: '北京',
  region: 'A',
  tags: ['985', '211', '双一流'],
  csRating: 'A+',
  selfLine: true,
  website: 'https://www.pku.edu.cn',
  gradSchoolUrl: 'https://admission.pku.edu.cn',
};

function makeLine(total: number, confidence: ScoreLine['confidence']): ScoreLine {
  return {
    schoolId: 'pku',
    year: 2025,
    majorCode: '081200',
    majorName: '计算机科学与技术',
    degreeType: 'academic',
    lineType: 'retest',
    total,
    politics: 55,
    foreign: 55,
    subject1: 90,
    subject2: 90,
    examType: '408',
    sourceUrl: 'https://admission.pku.edu.cn/1',
    fetchedAt: '2026-01-01T00:00:00.000Z',
    confidence,
  };
}

describe('mergeScoreLines', () => {
  it('only overwrites seed when crawled confidence is official-parsed', () => {
    const seed = [makeLine(360, 'official-manual')];
    const unverifiedCrawl = [makeLine(399, 'unverified')];
    const r1 = mergeScoreLines(seed, [], unverifiedCrawl, []);
    expect(r1.lines[0].total).toBe(360);

    const parsedCrawl = [makeLine(372, 'official-parsed')];
    const r2 = mergeScoreLines(seed, [], parsedCrawl, []);
    expect(r2.lines[0].total).toBe(372);
  });
});

describe('buildDistData manifest sha256 & diff', () => {
  it('writes files with accurate sha256 hashes and detects incremental changes', async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'cskaoyan-build-'));
    try {
      const res1 = await buildDistData({
        outDir,
        schools: [school],
        nationalLines: [],
        schoolScores: [makeLine(360, 'official-manual')],
        tiaoji: [],
        timeline: [],
        sourceHealth: [],
        prevManifest: null,
        anomalyWarnings: [],
      });

      const schoolsBytes = await readFile(join(outDir, 'schools.json'));
      expect(res1.manifest.files['schools.json'].sha256).toBe(sha256Buffer(schoolsBytes));
      expect(res1.diff.hasDataChanges).toBe(true);

      // Rebuilding identical data shows no changes
      const res2 = await buildDistData({
        outDir,
        schools: [school],
        nationalLines: [],
        schoolScores: [makeLine(360, 'official-manual')],
        tiaoji: [],
        timeline: [],
        sourceHealth: [],
        prevManifest: res1.manifest,
        anomalyWarnings: [],
      });
      expect(res2.diff.hasDataChanges).toBe(false);
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });
});
