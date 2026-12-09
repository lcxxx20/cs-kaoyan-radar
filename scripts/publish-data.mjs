import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const distData = resolve(root, 'dist-data');
const wtDir = resolve(root, '.data-worktree');

if (!existsSync(resolve(distData, 'manifest.json'))) {
  console.error('dist-data/manifest.json 不存在，请先运行 npm run crawl');
  process.exit(1);
}

function git(args, cwd = root) {
  return execFileSync('git', args, { cwd, stdio: 'inherit' });
}

if (existsSync(wtDir)) {
  rmSync(wtDir, { recursive: true, force: true });
}

let hasRemoteData = false;
try {
  execFileSync('git', ['ls-remote', '--exit-code', '--heads', 'origin', 'data'], {
    cwd: root,
    stdio: 'ignore',
  });
  hasRemoteData = true;
} catch {
  hasRemoteData = false;
}

if (hasRemoteData) {
  git(['fetch', 'origin', 'data']);
  git(['worktree', 'add', wtDir, 'origin/data']);
  git(['checkout', '-B', 'data', 'origin/data'], wtDir);
} else {
  mkdirSync(wtDir, { recursive: true });
  git(['worktree', 'add', '--orphan', '-b', 'data', wtDir]);
}

cpSync(distData, wtDir, { recursive: true, force: true });
if (existsSync(resolve(wtDir, '.crawl-meta.json'))) {
  rmSync(resolve(wtDir, '.crawl-meta.json'));
}

git(['add', '-A'], wtDir);
try {
  execFileSync('git', ['diff', '--cached', '--quiet'], { cwd: wtDir });
  console.log('data 分支无新变更。');
} catch {
  git(['commit', '-m', `chore(data): local publish ${new Date().toISOString().slice(0, 10)}`], wtDir);
  git(['push', 'origin', 'data'], wtDir);
  console.log('已推送至 data 分支！');
}

git(['worktree', 'remove', '--force', wtDir]);
