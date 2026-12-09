import { appendFile, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Manifest,
  ScoreLine,
  SourceHealth,
  TiaojiNotice,
} from '@cs-kaoyan-radar/shared';
import { crawlAnnouncementList } from './adapters/announcementList.js';
import { crawlNationalLines } from './adapters/nationalLine.js';
import { mergeTiaojiNotices } from './adapters/tiaoji.js';
import { PoliteHttpClient } from './http/client.js';
import { buildDistData } from './pipeline/build.js';
import { loadSeedDataset, loadSourcesConfig } from './pipeline/loadSeed.js';
import { mergeScoreLines } from './pipeline/merge.js';
import { validateDataset } from './pipeline/validate.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../..');

interface CliArgs {
  offline: boolean;
  dryRun: boolean;
  only: string | null;
  outDir: string;
  prevDir: string | null;
  budgetMs: number;
}

function parseArgs(argv: string[]): CliArgs {
  let offline = false;
  let dryRun = false;
  let only: string | null = null;
  let outDir = resolve(REPO_ROOT, 'dist-data');
  let prevDir: string | null = null;
  let budgetMs = 55 * 60 * 1000;

  const baseCwd = process.env.INIT_CWD || REPO_ROOT;

  for (const arg of argv) {
    if (arg === '--offline') offline = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg.startsWith('--only=')) only = arg.slice('--only='.length);
    else if (arg.startsWith('--out=')) outDir = resolve(baseCwd, arg.slice('--out='.length));
    else if (arg.startsWith('--prev-dir=')) {
      prevDir = resolve(baseCwd, arg.slice('--prev-dir='.length));
    } else if (arg.startsWith('--budget-min=')) {
      const m = Number(arg.slice('--budget-min='.length));
      if (!Number.isNaN(m) && m > 0) budgetMs = m * 60 * 1000;
    }
  }

  return { offline, dryRun, only, outDir, prevDir, budgetMs };
}

async function loadPreviousData(prevDir: string | null): Promise<{
  manifest: Manifest | null;
  nationalLines: ScoreLine[];
  schoolScores: ScoreLine[];
  tiaoji: TiaojiNotice[];
}> {
  if (!prevDir) {
    return { manifest: null, nationalLines: [], schoolScores: [], tiaoji: [] };
  }
  try {
    const manifest = JSON.parse(
      await readFile(join(prevDir, 'manifest.json'), 'utf-8')
    ) as Manifest;
    const nationalLines = JSON.parse(
      await readFile(join(prevDir, 'national-lines.json'), 'utf-8')
    ) as ScoreLine[];
    const tiaoji = JSON.parse(
      await readFile(join(prevDir, 'tiaoji.json'), 'utf-8')
    ) as TiaojiNotice[];

    const schoolScores: ScoreLine[] = [];
    const scoresDir = join(prevDir, 'scores');
    const files = await readdir(scoresDir).catch(() => []);
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const arr = JSON.parse(await readFile(join(scoresDir, f), 'utf-8')) as ScoreLine[];
      schoolScores.push(...arr);
    }

    return { manifest, nationalLines, schoolScores, tiaoji };
  } catch {
    return { manifest: null, nationalLines: [], schoolScores: [], tiaoji: [] };
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const startedAt = Date.now();

  const seedDir = resolve(REPO_ROOT, 'data/seed');
  const sourcesPath = resolve(REPO_ROOT, 'packages/crawler/config/sources.yaml');

  const seed = await loadSeedDataset(seedDir);
  const allSources = await loadSourcesConfig(sourcesPath);
  const targetSources = args.only
    ? allSources.filter((s) => s.id === args.only)
    : allSources;

  const prev = await loadPreviousData(args.prevDir);
  const client = new PoliteHttpClient({
    cacheDir: resolve(REPO_ROOT, '.cache/http'),
    timeoutMs: 20_000,
    maxRetries: 3,
    maxPagesPerDomain: 30,
  });

  const crawledNational: ScoreLine[] = [];
  const crawledSchoolScores: ScoreLine[] = [];
  const crawledTiaoji: TiaojiNotice[] = [];
  const healthList: SourceHealth[] = [];

  if (args.offline) {
    for (const s of targetSources) {
      healthList.push({
        sourceId: s.id,
        schoolId: s.schoolId,
        status: s.enabled ? 'ok' : 'disabled',
        lastSuccessAt: s.enabled ? new Date().toISOString() : null,
        message: s.enabled ? 'Offline dry-run (seed dataset validated)' : (s.reason ?? 'Disabled'),
      });
    }
  } else {
    // Run up to 4 sources concurrently; PoliteHttpClient enforces per-domain 4-8s + global <=4
    const queue = [...targetSources];
    const workers = Array.from({ length: 4 }, async () => {
      while (queue.length > 0) {
        if (Date.now() - startedAt > args.budgetMs) {
          const left = queue.shift()!;
          healthList.push({
            sourceId: left.id,
            schoolId: left.schoolId,
            status: 'failed',
            lastSuccessAt: null,
            message: 'Time budget exceeded',
          });
          continue;
        }
        const src = queue.shift();
        if (!src) break;

        if (src.type === 'national') {
          if (!src.enabled) {
            healthList.push({
              sourceId: src.id,
              schoolId: src.schoolId,
              status: 'disabled',
              lastSuccessAt: null,
              message: src.reason ?? 'Disabled',
            });
            continue;
          }
          const urls = [src.listUrl, ...(src.extraUrls ?? [])];
          const res = await crawlNationalLines(client, urls);
          crawledNational.push(...res.lines);
          healthList.push({
            sourceId: src.id,
            schoolId: src.schoolId,
            status: res.ok ? 'ok' : 'failed',
            lastSuccessAt: res.ok ? new Date().toISOString() : null,
            message: res.message,
          });
        } else {
          const res = await crawlAnnouncementList(src, client);
          crawledSchoolScores.push(...res.scoreLines);
          crawledTiaoji.push(...res.tiaojiNotices);
          healthList.push(res.health);
        }
      }
    });
    await Promise.all(workers);
  }

  const mergedNational = mergeScoreLines(
    seed.nationalLines,
    prev.nationalLines,
    crawledNational,
    healthList.filter((h) => h.schoolId === 'national')
  );
  const mergedSchools = mergeScoreLines(
    seed.schoolScores,
    prev.schoolScores,
    crawledSchoolScores,
    healthList.filter((h) => h.schoolId !== 'national')
  );

  // Combine updatedHealth preserving all sources
  const updatedHealthMap = new Map<string, SourceHealth>();
  for (const h of healthList) updatedHealthMap.set(h.sourceId, h);
  for (const h of [...mergedNational.updatedHealth, ...mergedSchools.updatedHealth]) {
    updatedHealthMap.set(h.sourceId, h);
  }
  const finalHealth = Array.from(updatedHealthMap.values()).sort((a, b) =>
    a.sourceId.localeCompare(b.sourceId)
  );

  const mergedTiaoji = mergeTiaojiNotices(crawledTiaoji, [...prev.tiaoji, ...seed.tiaoji]);

  const { warnings } = validateDataset({
    schools: seed.schools,
    nationalLines: mergedNational.lines,
    schoolScores: mergedSchools.lines,
    tiaoji: mergedTiaoji,
    timeline: seed.timeline,
  });

  const { manifest, diff } = await buildDistData({
    outDir: args.outDir,
    schools: seed.schools,
    nationalLines: mergedNational.lines,
    schoolScores: mergedSchools.lines,
    tiaoji: mergedTiaoji,
    timeline: seed.timeline,
    sourceHealth: finalHealth,
    prevManifest: prev.manifest,
    anomalyWarnings: warnings,
  });

  const okCount = finalHealth.filter((h) => h.status === 'ok').length;
  const staleCount = finalHealth.filter((h) => h.status === 'stale').length;
  const failedCount = finalHealth.filter((h) => h.status === 'failed').length;
  const disabledCount = finalHealth.filter((h) => h.status === 'disabled').length;

  const summaryLines = [
    `## 计研雷达爬虫运行报告 (${manifest.datasetVersion})`,
    `- 模式: ${args.offline ? '离线校验' : '在线采集'}${args.dryRun ? ' (dry-run)' : ''}`,
    `- 院校数: ${manifest.stats.schoolCount}`,
    `- 分数线总数: ${manifest.stats.scoreLineCount} (新解析国家线 ${crawledNational.length} 条, 院校线 ${crawledSchoolScores.length} 条)`,
    `- 调剂公告数: ${manifest.stats.tiaojiCount}`,
    `- 数据源健康: ok=${okCount}, stale=${staleCount}, failed=${failedCount}, disabled=${disabledCount}`,
    `- 变更文件: 新增 ${diff.addedFiles.length}, 修改 ${diff.changedFiles.length}, 删除 ${diff.removedFiles.length}`,
  ];

  if (warnings.length > 0) {
    summaryLines.push(`- 分数跳变告警 (>40分): ${warnings.length} 项`);
    for (const w of warnings.slice(0, 10)) {
      summaryLines.push(`  - ${w.schoolId} ${w.majorCode} (${w.yearFrom}→${w.yearTo}: ${w.delta > 0 ? '+' : ''}${w.delta})`);
    }
  }

  const summaryText = summaryLines.join('\n') + '\n';
  console.log(summaryText);

  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summaryText, 'utf-8');
  }

  if (!args.dryRun) {
    await writeFile(
      join(args.outDir, '.crawl-meta.json'),
      JSON.stringify(
        {
          hasDataChanges: diff.hasDataChanges,
          changedFiles: [...diff.addedFiles, ...diff.changedFiles],
          enabledCount: finalHealth.filter((h) => h.status !== 'disabled').length,
          failedCount: failedCount + staleCount,
          healthSummary: { okCount, staleCount, failedCount, disabledCount },
        },
        null,
        2
      ),
      'utf-8'
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
