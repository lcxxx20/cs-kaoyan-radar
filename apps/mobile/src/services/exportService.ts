import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { School, ScoreLine } from '@cs-kaoyan-radar/shared';
import html2canvas from 'html2canvas';
import type { FavoriteEntry } from './storageService.js';

function escapeCsv(val: string | number | null | undefined): string {
  const s = val == null ? '' : String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportFavoritesCsv(
  favorites: FavoriteEntry[],
  schoolsMap: Map<string, School>,
  scoresBySchool: Record<string, ScoreLine[]>
): Promise<void> {
  const header = ['学校名称', '省份', '区域', '标签', '最新年份', '专业代码', '专业名称', '复试线总分', '备注'];
  const rows: string[] = [header.join(',')];

  for (const fav of favorites) {
    const school = schoolsMap.get(fav.schoolId);
    if (!school) continue;
    const lines = [...(scoresBySchool[fav.schoolId] ?? [])].sort((a, b) => b.year - a.year);
    const latest = lines[0];
    rows.push(
      [
        escapeCsv(school.name),
        escapeCsv(school.province),
        escapeCsv(school.region + '区'),
        escapeCsv(school.tags.join('/')),
        escapeCsv(latest?.year ?? '-'),
        escapeCsv(latest?.majorCode ?? '-'),
        escapeCsv(latest?.majorName ?? '-'),
        escapeCsv(latest?.total ?? '-'),
        escapeCsv(fav.note),
      ].join(',')
    );
  }

  const csvContent = '\uFEFF' + rows.join('\n');
  const fileName = `cs-kaoyan-favorites-${new Date().toISOString().slice(0, 10)}.csv`;

  if (Capacitor.isNativePlatform()) {
    const res = await Filesystem.writeFile({
      path: fileName,
      data: csvContent,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: '我的计研雷达收藏院校',
      url: res.uri,
      dialogTitle: '导出收藏院校 CSV',
    });
  } else {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }
}

export async function shareElementAsImage(el: HTMLElement, fileNamePrefix: string): Promise<void> {
  const canvas = await html2canvas(el, {
    backgroundColor: null,
    scale: 2,
    useCORS: true,
  });
  const dataUrl = canvas.toDataURL('image/png');
  const fileName = `${fileNamePrefix}-${Date.now()}.png`;

  if (Capacitor.isNativePlatform()) {
    const base64 = dataUrl.split(',')[1];
    const res = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: '计研雷达分享卡片',
      url: res.uri,
      dialogTitle: '分享图片',
    });
  } else {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    a.click();
  }
}
