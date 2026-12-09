import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  extractZhxListFromHtml,
  parseNationalLinesFromHtml,
} from '../src/adapters/nationalLine.js';
import { parseScoreLinesFromText } from '../src/adapters/pdfParser.js';
import { parseScoreTablesFromHtml } from '../src/adapters/tableParser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('CHSI national line parser', () => {
  it('parses 2021-2026 engineering A/B lines and zhxList from fixtures', async () => {
    const html26 = await readFile(join(__dirname, 'fixtures/chsi-lnfsx.html'), 'utf-8');
    const html25 = await readFile(join(__dirname, 'fixtures/chsi-lnfsx-2025.html'), 'utf-8');

    const lines26 = parseNationalLinesFromHtml(html26, 'https://yz.chsi.com.cn/kyzx/zt/lnfsx2026.shtml');
    const lines25 = parseNationalLinesFromHtml(html25, 'https://yz.chsi.com.cn/kyzx/zt/lnfsx2025.shtml');

    const byKey = new Map<string, number>();
    for (const l of [...lines26, ...lines25]) {
      byKey.set(`${l.year}-${l.majorCode}-${l.region}`, l.total);
    }

    expect(byKey.get('2021-08-A')).toBe(263);
    expect(byKey.get('2022-08-A')).toBe(273);
    expect(byKey.get('2023-08-A')).toBe(273);
    expect(byKey.get('2024-08-A')).toBe(273);
    expect(byKey.get('2025-08-A')).toBe(260);
    expect(byKey.get('2026-08-A')).toBe(264);
    expect(byKey.get('2026-0854-B')).toBe(254);

    const line2026A = lines26.find((l) => l.year === 2026 && l.majorCode === '08' && l.region === 'A');
    expect(line2026A?.politics).toBe(35);
    expect(line2026A?.subject1).toBe(53);
    expect(line2026A?.confidence).toBe('official-parsed');

    const zhx = extractZhxListFromHtml(html26);
    expect(zhx).toHaveLength(1);
    expect(zhx[0].yxmc).toBe('北京大学');
  });
});

describe('tableParser', () => {
  it('parses CS rows from HTML table fixture', async () => {
    const html = await readFile(join(__dirname, 'fixtures/sample-table.html'), 'utf-8');
    const lines = parseScoreTablesFromHtml(html, {
      schoolId: 'test-univ',
      year: 2025,
      sourceUrl: 'https://example.edu.cn/fsx',
    });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({
      majorCode: '081200',
      degreeType: 'academic',
      total: 355,
      politics: 50,
      subject1: 75,
      examType: '408',
    });
    expect(lines[1]).toMatchObject({
      majorCode: '085404',
      degreeType: 'professional',
      total: 348,
      examType: '408',
    });
    expect(lines[2]).toMatchObject({
      majorCode: '083500',
      total: 342,
      examType: '自命题',
    });
  });

  it('parses 一单元/二单元/三单元/四单元 column headers (UESTC format)', () => {
    const html = `<table>
      <tr><th>院系</th><th>专业代码</th><th>专业名称</th><th>一单元</th><th>二单元</th><th>三单元</th><th>四单元</th><th>总分</th></tr>
      <tr><td>008 计算机科学与工程学院</td><td>081200</td><td>计算机科学与技术</td><td>50</td><td>50</td><td>90</td><td>90</td><td>340</td></tr>
    </table>`;
    const lines = parseScoreTablesFromHtml(html, {
      schoolId: 'uestc',
      year: 2026,
      sourceUrl: 'https://yz.uestc.edu.cn/info/1082/5854.htm',
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      majorCode: '081200',
      total: 340,
      politics: 50,
      foreign: 50,
      subject1: 90,
      subject2: 90,
    });
  });
});

describe('pdfParser', () => {
  it('parses CS rows from extracted PDF text fixture', async () => {
    const txt = await readFile(join(__dirname, 'fixtures/sample-pdf-text.txt'), 'utf-8');
    const lines = parseScoreLinesFromText(txt, {
      schoolId: 'test-univ',
      year: 2025,
      sourceUrl: 'https://example.edu.cn/fsx.pdf',
    });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({
      majorCode: '081200',
      total: 362,
      politics: 50,
      subject1: 75,
      examType: '408',
    });
    expect(lines[1].degreeType).toBe('professional');
    expect(lines[2].majorCode).toBe('083900');
  });
});
