import { Browser } from '@capacitor/browser';
import { compareSemVer } from '@cs-kaoyan-radar/shared';
import pkg from '../../package.json';

export const APP_VERSION = pkg.version;
export const GITHUB_REPO = 'lcxxx20/cs-kaoyan-radar';
export const SHARE_LANDING_URL = 'https://lcxxx20.github.io/cs-kaoyan-radar/';
export const SHARE_DIRECT_APK_URL = 'https://lcxxx20.github.io/cs-kaoyan-radar/kaoyan.apk';

export interface ReleaseCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  apkUrl: string | null;
  notes: string;
}

export async function checkAppUpdate(): Promise<ReleaseCheckResult> {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`检查更新失败 (HTTP ${res.status})`);
  }
  const data = (await res.json()) as {
    tag_name: string;
    html_url: string;
    body?: string;
    assets?: Array<{ name: string; browser_download_url: string }>;
  };

  const latestVersion = data.tag_name.replace(/^v/i, '');
  const apkAsset = data.assets?.find((a) => a.name.endsWith('.apk')) ?? null;

  return {
    hasUpdate: compareSemVer(latestVersion, APP_VERSION) > 0,
    currentVersion: APP_VERSION,
    latestVersion,
    releaseUrl: SHARE_LANDING_URL || data.html_url,
    apkUrl: SHARE_DIRECT_APK_URL || apkAsset?.browser_download_url || null,
    notes: data.body ?? '',
  };
}

export async function openExternalUrl(url: string): Promise<void> {
  try {
    await Browser.open({ url });
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
