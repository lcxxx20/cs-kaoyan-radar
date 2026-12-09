import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  SchoolSchema,
  ScoreLineSchema,
  TiaojiNoticeSchema,
  TimelineEventSchema,
  type School,
  type ScoreLine,
  type TiaojiNotice,
  type TimelineEvent,
} from '@cs-kaoyan-radar/shared';
import YAML from 'yaml';
import { z } from 'zod';
import type { SourceConfig } from '../adapters/announcementList.js';

export interface SeedDataset {
  schools: School[];
  nationalLines: ScoreLine[];
  schoolScores: ScoreLine[];
  timeline: TimelineEvent[];
  tiaoji: TiaojiNotice[];
}

export async function loadSourcesConfig(configPath: string): Promise<SourceConfig[]> {
  const raw = await readFile(configPath, 'utf-8');
  const parsed = YAML.parse(raw) as { sources?: SourceConfig[] };
  return parsed?.sources ?? [];
}

export async function loadSeedDataset(seedDir: string): Promise<SeedDataset> {
  const schoolsRaw = YAML.parse(await readFile(join(seedDir, 'schools.yaml'), 'utf-8')) as unknown;
  const schools = z.array(SchoolSchema).parse(schoolsRaw);

  const nationalRaw = YAML.parse(
    await readFile(join(seedDir, 'national-lines.yaml'), 'utf-8')
  ) as unknown;
  const nationalLines = z.array(ScoreLineSchema).parse(nationalRaw);

  const timelineRaw = YAML.parse(
    await readFile(join(seedDir, 'timeline.yaml'), 'utf-8')
  ) as unknown;
  const timeline = z.array(TimelineEventSchema).parse(timelineRaw);

  let tiaoji: TiaojiNotice[] = [];
  try {
    const tiaojiRaw = YAML.parse(await readFile(join(seedDir, 'tiaoji.yaml'), 'utf-8')) as unknown;
    tiaoji = z.array(TiaojiNoticeSchema).parse(tiaojiRaw);
  } catch {
    tiaoji = [];
  }

  const schoolScores: ScoreLine[] = [];
  const scoresDir = join(seedDir, 'scores');
  try {
    const entries = await readdir(scoresDir);
    for (const file of entries) {
      if (!file.endsWith('.yaml') && !file.endsWith('.yml')) continue;
      const content = YAML.parse(await readFile(join(scoresDir, file), 'utf-8')) as unknown;
      if (Array.isArray(content)) {
        const parsed = z.array(ScoreLineSchema).parse(content);
        schoolScores.push(...parsed);
      }
    }
  } catch {
    // No scores directory yet
  }

  return {
    schools,
    nationalLines,
    schoolScores,
    timeline,
    tiaoji,
  };
}
