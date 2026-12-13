import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  ManifestSchema,
  type Manifest,
  type ManifestFileEntry,
  type School,
  type ScoreLine,
  type SourceHealth,
  type TiaojiNotice,
  type TimelineEvent,
} from '@cs-kaoyan-radar/shared';
import { computeBuildDiff, type BuildDiffReport } from './diff.js';
import type { AnomalyWarning } from './validate.js';

export function sha256Buffer(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function nextDatasetVersion(prevVersion?: string, now: Date = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const prefix = `${yyyy}.${mm}.${dd}`;
  if (prevVersion && prevVersion.startsWith(`${prefix}-`)) {
    const n = Number(prevVersion.slice(prefix.length + 1));
    if (!Number.isNaN(n)) return `${prefix}-${n + 1}`;
  }
  return `${prefix}-1`;
}

export interface BuildOutputInput {
  outDir: string;
  schools: School[];
  nationalLines: ScoreLine[];
  schoolScores: ScoreLine[];
  tiaoji: TiaojiNotice[];
  timeline: TimelineEvent[];
  sourceHealth: SourceHealth[];
  prevManifest: Manifest | null;
  anomalyWarnings: AnomalyWarning[];
}

export async function buildDistData(input: BuildOutputInput): Promise<{
  manifest: Manifest;
  diff: BuildDiffReport;
}> {
  await rm(input.outDir, { recursive: true, force: true });
  await mkdir(join(input.outDir, 'scores'), { recursive: true });

  const filePayloads = new Map<string, string>();
  filePayloads.set('schools.json', JSON.stringify(input.schools, null, 2));
  filePayloads.set('national-lines.json', JSON.stringify(input.nationalLines, null, 2));
  filePayloads.set('tiaoji.json', JSON.stringify(input.tiaoji, null, 2));
  filePayloads.set('timeline.json', JSON.stringify(input.timeline, null, 2));

  // Group school scores by schoolId
  const bySchool = new Map<string, ScoreLine[]>();
  for (const s of input.schools) {
    bySchool.set(s.id, []);
  }
  for (const line of input.schoolScores) {
    const arr = bySchool.get(line.schoolId) ?? [];
    arr.push(line);
    bySchool.set(line.schoolId, arr);
  }

  const scoresAllObj: Record<string, ScoreLine[]> = {};
  for (const [schoolId, lines] of bySchool.entries()) {
    scoresAllObj[schoolId] = lines;
    filePayloads.set(`scores/${schoolId}.json`, JSON.stringify(lines, null, 2));
  }

  // Write aggregated scores-all.json for fast 1-request snapshot startup (excluded from manifest.files so incremental per-school CDN sync remains granular)
  await writeFile(
    join(input.outDir, 'scores-all.json'),
    JSON.stringify(scoresAllObj),
    'utf-8'
  );

  const filesMeta: Record<string, ManifestFileEntry> = {};
  for (const [relPath, content] of filePayloads.entries()) {
    const fullPath = join(input.outDir, relPath);
    await mkdir(dirname(fullPath), { recursive: true });
    const buf = Buffer.from(content, 'utf-8');
    await writeFile(fullPath, buf);
    filesMeta[relPath] = {
      sha256: sha256Buffer(buf),
      size: buf.byteLength,
    };
  }

  const diff = computeBuildDiff(input.prevManifest, filesMeta, input.anomalyWarnings);

  const yearsSet = new Set<number>();
  for (const l of [...input.nationalLines, ...input.schoolScores]) {
    yearsSet.add(l.year);
  }

  const datasetVersion = diff.hasDataChanges
    ? nextDatasetVersion(input.prevManifest?.datasetVersion)
    : (input.prevManifest?.datasetVersion ?? nextDatasetVersion());

  const manifest: Manifest = ManifestSchema.parse({
    schemaVersion: 1,
    datasetVersion,
    generatedAt: new Date().toISOString(),
    files: filesMeta,
    stats: {
      schoolCount: input.schools.length,
      scoreLineCount: input.nationalLines.length + input.schoolScores.length,
      tiaojiCount: input.tiaoji.length,
      years: Array.from(yearsSet).sort((a, b) => a - b),
    },
    sourceHealth: input.sourceHealth,
  });

  await writeFile(
    join(input.outDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf-8'
  );

  return { manifest, diff };
}
