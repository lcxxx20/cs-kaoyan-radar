<script setup lang="ts">
import {
  effectiveExamConfidence,
  effectiveExamType,
  getSchoolMajorSnapshots,
  pairDegreeLines,
  schoolLevel,
  type ScoreLine,
} from '@cs-kaoyan-radar/shared';
import { showToast } from 'vant';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ContributeSheet from '@/components/ContributeSheet.vue';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import ScoreTrendChart from '@/components/ScoreTrendChart.vue';
import { openExternalUrl } from '@/services/updateService';
import { useRadarStore } from '@/stores/radar';

const route = useRoute();
const router = useRouter();
const store = useRadarStore();

const schoolId = computed(() => String(route.params.id));
const school = computed(() => store.schoolsMap.get(schoolId.value));
const lines = computed(() =>
  [...(store.scoresBySchool[schoolId.value] ?? [])].sort((a, b) => b.year - a.year)
);

const degreeTab = ref<'all' | 'academic' | 'professional'>('all');
const selectedMajorFilter = ref<string>('ALL');
const showAllLines = ref(false);
const showNoteDialog = ref(false);
const noteDraft = ref('');
const showContribute = ref(false);
const contributeLine = ref<ScoreLine | null>(null);

const headerGradient = computed(() => {
  if (!school.value) return { background: 'var(--grad-985)' };
  const lv = schoolLevel(school.value);
  if (lv === '985') return { background: 'var(--grad-985)' };
  if (school.value.selfLine) return { background: 'var(--grad-selfline)' };
  if (lv === '211') return { background: 'var(--grad-211)' };
  if (lv === '双一流') return { background: 'var(--grad-double)' };
  if (lv === '省重点') return { background: 'var(--grad-provincial)' };
  return { background: 'var(--grad-tier1)' };
});

const examStatus = computed(() => {
  if (!school.value) return { label: '未知', confidence: 'unverified' as const, isUnknown: true };
  const t = effectiveExamType(school.value, lines.value);
  const conf = effectiveExamConfidence(school.value, lines.value);
  const label = t === '408' ? '统考 408' : t === '自命题' ? '院校自命题' : '科目待查招生目录';
  return { label, confidence: conf, isUnknown: t === 'unknown' };
});

const pairedDegrees = computed(() => pairDegreeLines(lines.value));
const majorSnapshots = computed(() => getSchoolMajorSnapshots(lines.value));
const maxSnapshotScore = computed(() =>
  majorSnapshots.value.length > 0 ? Math.max(...majorSnapshots.value.map((s) => s.total)) : 400
);
const minSnapshotScore = computed(() =>
  majorSnapshots.value.length > 0 ? Math.min(...majorSnapshots.value.map((s) => s.total)) : 260
);

const availableMajors = computed(() => {
  const map = new Map<string, string>();
  for (const l of lines.value) {
    if (!map.has(l.majorCode)) map.set(l.majorCode, l.majorName);
  }
  return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
});

const hasAcademic = computed(() => lines.value.some((l) => l.degreeType === 'academic'));
const hasProfessional = computed(() => lines.value.some((l) => l.degreeType === 'professional'));

const filteredLines = computed(() => {
  return lines.value.filter((l) => {
    if (degreeTab.value !== 'all' && l.degreeType !== degreeTab.value) return false;
    if (selectedMajorFilter.value !== 'ALL' && l.majorCode !== selectedMajorFilter.value) return false;
    return true;
  });
});

const displayedLines = computed(() =>
  showAllLines.value ? filteredLines.value : filteredLines.value.slice(0, 12)
);

function selectMajorFromSnapshot(code: string) {
  selectedMajorFilter.value = selectedMajorFilter.value === code ? 'ALL' : code;
  degreeTab.value = 'all';
  showAllLines.value = true;
}

function snapBarWidth(total: number): string {
  const span = Math.max(20, maxSnapshotScore.value - minSnapshotScore.value + 16);
  const pct = 38 + ((total - minSnapshotScore.value) / span) * 62;
  return `${Math.min(100, Math.max(32, Math.round(pct)))}%`;
}

const years = computed(() =>
  Array.from(new Set(filteredLines.value.map((l) => l.year))).sort((a, b) => a - b)
);

const chartSeries = computed(() => {
  if (degreeTab.value === 'all' && hasAcademic.value && hasProfessional.value) {
    const asc = [...pairedDegrees.value].sort((a, b) => a.year - b.year);
    const yrMap = new Map(asc.map((p) => [p.year, p]));
    return [
      {
        name: '学硕最低复试线',
        data: years.value.map((y) => yrMap.get(y)?.academic?.total ?? null),
        color: '#7c3aed',
      },
      {
        name: '专硕最低复试线',
        data: years.value.map((y) => yrMap.get(y)?.professional?.total ?? null),
        color: '#06b6d4',
      },
    ];
  }

  const byMajor = new Map<string, Map<number, number>>();
  for (const l of filteredLines.value) {
    const key = `${l.majorCode} ${l.majorName}`;
    if (!byMajor.has(key)) byMajor.set(key, new Map());
    byMajor.get(key)!.set(l.year, l.total);
  }
  return Array.from(byMajor.entries())
    .slice(0, 4)
    .map(([name, yrMap]) => ({
      name,
      data: years.value.map((y) => yrMap.get(y) ?? null),
    }));
});

function formatGap(acad?: ScoreLine, prof?: ScoreLine): string {
  if (!acad || !prof) return '-';
  const diff = acad.total - prof.total;
  return diff > 0 ? `+${diff}` : String(diff);
}

function openNoteModal() {
  noteDraft.value = store.getFavoriteNote(schoolId.value);
  showNoteDialog.value = true;
}

async function saveNote() {
  await store.updateFavoriteNote(schoolId.value, noteDraft.value);
  showToast('已保存备考备注');
}

async function onToggleCompare() {
  const res = await store.toggleCompare(schoolId.value);
  if (res === 'full') showToast('最多对比 4 所院校');
  else if (res === 'added') showToast('已加入对比');
  else showToast('已移出对比');
}

function openContribute(line: ScoreLine | null = null) {
  contributeLine.value = line;
  showContribute.value = true;
}

const admissionRows = computed(() => filteredLines.value.filter((l) => l.admission).slice(0, 12));
</script>

<template>
  <div class="detail-page">
    <van-nav-bar
      :title="school?.name ?? '院校详情'"
      left-arrow
      fixed
      placeholder
      @click-left="router.back()"
    />

    <div v-if="school" class="page-container" style="padding-top: 12px">
      <div class="vibrant-card hero" :style="headerGradient">
        <div class="hero-name">{{ school.name }}</div>
        <div class="hero-sub">
          {{ school.province }} · {{ school.city }} · {{ school.region }}区
        </div>
        <div class="chip-row">
          <span v-for="t in school.tags" :key="t" class="chip-on-grad">{{ t }}</span>
          <span v-if="school.tags.length === 0" class="chip-on-grad">公办本科</span>
          <span v-for="lbl in (school.labels ?? [])" :key="lbl" class="chip-on-grad">{{ lbl }}</span>
          <span v-if="school.schoolType" class="chip-on-grad">{{ school.schoolType }}</span>
          <span v-if="school.selfLine" class="chip-on-grad">34所自划线</span>
          <span v-if="school.csRating" class="chip-on-grad">计算机学科评估 {{ school.csRating }}</span>
        </div>

        <div class="hero-actions">
          <button class="hero-btn" @click="openNoteModal">
            <van-icon :name="store.isFavorite(school.id) ? 'star' : 'star-o'" />
            {{ store.isFavorite(school.id) ? '已收藏 / 备注' : '收藏并备注' }}
          </button>
          <button class="hero-btn" @click="onToggleCompare">
            <van-icon :name="store.isInCompare(school.id) ? 'passed' : 'balance-o'" />
            {{ store.isInCompare(school.id) ? '已在对比中' : '加入对比' }}
          </button>
        </div>
      </div>

      <!-- Exam Subject Card -->
      <div class="surface-card section-card exam-card">
        <div class="exam-top">
          <div>
            <div class="exam-lbl">计算机类初试专业课科目</div>
            <div class="exam-val">{{ examStatus.label }}</div>
          </div>
          <span v-if="examStatus.confidence === 'official-parsed'" class="verified-pill-detail">官网实测</span>
          <span v-else-if="examStatus.confidence === 'official-manual'" class="verified-pill-detail">已核实目录</span>
          <span v-else class="badge-unverified">待查招生目录</span>
        </div>
        <div v-if="school.examNote" class="exam-note">{{ school.examNote }}</div>
        <div v-else class="exam-note muted">以该校最新硕士研究生招生专业目录为准</div>
        <div class="exam-foot">
          <a class="src-link" @click="openExternalUrl(school.gradSchoolUrl)">前往研招官网核对目录 ↗</a>
          <a class="src-link" @click="openContribute(null)">科目有变动？一键反馈</a>
        </div>
      </div>

      <!-- Cross-Major Comparison Card inside this school -->
      <div v-if="majorSnapshots.length > 1" class="surface-card section-card">
        <div class="card-title">同校热门专业横向分差对比（点击筛选）</div>
        <div class="snap-list">
          <div
            v-for="snap in majorSnapshots"
            :key="`${snap.majorCode}-${snap.line.degreeType}`"
            class="snap-row"
            :class="{ active: selectedMajorFilter === snap.majorCode }"
            @click="selectMajorFromSnapshot(snap.majorCode)"
          >
            <div class="snap-head">
              <span class="snap-name">
                {{ snap.majorCode }} {{ snap.majorName }}
                <span class="snap-cat">{{ snap.category === 'ee' ? '泛工科·自命题' : snap.line.degreeType === 'academic' ? '学硕' : '专硕' }}</span>
              </span>
              <span class="snap-score">
                {{ snap.total }}分
                <em v-if="snap.diffFromMin > 0" class="snap-diff">+{{ snap.diffFromMin }}</em>
                <em v-else class="snap-min">本校最低</em>
              </span>
            </div>
            <div class="snap-track">
              <div
                class="snap-bar"
                :class="{ ee: snap.category === 'ee' }"
                :style="{ width: snapBarWidth(snap.total) }"
              />
            </div>
          </div>
        </div>
      </div>

      <div v-if="store.getFavoriteNote(school.id)" class="surface-card note-box">
        <div class="note-label">我的备考备注</div>
        <div class="note-text">{{ store.getFavoriteNote(school.id) }}</div>
      </div>

      <div v-if="years.length > 0" class="surface-card section-card">
        <div class="card-title">历年计算机类复试线趋势</div>
        <ScoreTrendChart :years="years" :series="chartSeries" height="230px" />
      </div>

      <!-- Academic vs Professional Side-by-Side Comparison -->
      <div v-if="pairedDegrees.length > 0" class="surface-card section-card">
        <div class="card-title">学硕 vs 专硕复试线并排对比</div>
        <table class="pair-table">
          <thead>
            <tr>
              <th>年份</th>
              <th>学硕最低线</th>
              <th>专硕最低线</th>
              <th>差值(学-专)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in pairedDegrees" :key="p.year">
              <td class="yr-col">{{ p.year }}</td>
              <td>{{ p.academic ? `${p.academic.total}分` : '-' }}</td>
              <td>{{ p.professional ? `${p.professional.total}分` : '-' }}</td>
              <td class="gap-col">{{ formatGap(p.academic, p.professional) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="surface-card section-card">
        <div class="card-title">历年各专业分数线明细</div>

        <van-tabs
          v-if="lines.length > 0"
          v-model:active="degreeTab"
          shrink
          color="var(--accent-primary)"
          style="margin-bottom: 10px"
        >
          <van-tab title="全部" name="all" />
          <van-tab title="学硕" name="academic" />
          <van-tab title="专硕" name="professional" />
        </van-tabs>

        <div v-if="availableMajors.length > 1" class="major-filter-row">
          <button
            class="glass-chip"
            :class="{ active: selectedMajorFilter === 'ALL' }"
            @click="selectedMajorFilter = 'ALL'"
          >
            全部专业 ({{ lines.length }})
          </button>
          <button
            v-for="m in availableMajors"
            :key="m.code"
            class="glass-chip"
            :class="{ active: selectedMajorFilter === m.code }"
            @click="selectedMajorFilter = m.code"
          >
            {{ m.name }}
          </button>
        </div>

        <EmptyIllustration
          v-if="lines.length === 0"
          type="box"
          title="暂无数据，欢迎贡献"
          description="该校历年分数线尚未收录。可访问官网核实，或通过贡献向导一键生成 YAML 与纠错 Issue。"
        >
          <van-button
            round
            type="primary"
            size="small"
            style="margin-top: 12px"
            @click="openContribute(null)"
          >
            贡献该校分数线
          </van-button>
        </EmptyIllustration>

        <EmptyIllustration
          v-else-if="filteredLines.length === 0"
          type="box"
          title="该学位类型暂无明细"
          description="可切换「全部」查看，或补充该校学硕/专硕分数线"
        />

        <div v-else class="line-list">
          <div v-for="(l, idx) in displayedLines" :key="idx" class="line-item">
            <div class="line-top">
              <div class="line-major">
                <span class="yr-badge">{{ l.year }}</span>
                {{ l.majorCode }} {{ l.majorName }}
              </div>
              <div class="line-total">{{ l.total }}分</div>
            </div>
            <div class="line-meta">
              <span>{{ l.degreeType === 'academic' ? '学硕' : '专硕' }}</span>
              <span>·</span>
              <span>{{ l.examType === 'unknown' ? '科目待查目录' : l.examType }}</span>
              <span>·</span>
              <span>单科: {{ l.politics ?? '-' }} / {{ l.foreign ?? '-' }} / {{ l.subject1 ?? '-' }} / {{ l.subject2 ?? '-' }}</span>
            </div>
            <div class="line-foot">
              <span v-if="l.confidence === 'unverified'" class="badge-unverified">参考值</span>
              <span v-else class="verified-tag">{{ l.confidence === 'official-parsed' ? '官网实测' : '官网核录' }}</span>
              <div class="foot-links">
                <a class="src-link" @click="openContribute(l)">纠错</a>
                <a class="src-link" @click="openExternalUrl(l.sourceUrl)">查看来源 ↗</a>
              </div>
            </div>
          </div>

          <van-button
            v-if="!showAllLines && filteredLines.length > 12"
            block
            round
            plain
            size="small"
            type="primary"
            @click="showAllLines = true"
          >
            展开全部 {{ filteredLines.length }} 条历年分数线
          </van-button>
        </div>
      </div>

      <div v-if="admissionRows.length > 0" class="surface-card section-card">
        <div class="card-title">录取情况统计</div>
        <div class="adm-list">
          <div v-for="(l, i) in admissionRows" :key="i" class="adm-item">
            <div class="adm-head">{{ l.year }} · {{ l.majorName }}</div>
            <div class="adm-grid">
              <div>拟招: {{ l.admission?.planned ?? '-' }}</div>
              <div>推免: {{ l.admission?.exempted ?? '-' }}</div>
              <div>统考录取: {{ l.admission?.admitted ?? '-' }}</div>
              <div>最低/均/最高: {{ l.admission?.minScore ?? '-' }}/{{ l.admission?.avgScore ?? '-' }}/{{ l.admission?.maxScore ?? '-' }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="bottom-links">
        <van-button block round type="primary" @click="openExternalUrl(school.gradSchoolUrl)">
          打开官网核实 ({{ school.gradSchoolUrl.replace(/^https?:\/\//, '') }})
        </van-button>
        <van-button block round plain type="warning" style="margin-top: 10px" @click="openContribute(null)">
          数据有误或补充？打开贡献向导
        </van-button>
      </div>
    </div>

    <van-dialog
      v-model:show="showNoteDialog"
      title="收藏与备考备注"
      show-cancel-button
      @confirm="saveNote"
    >
      <div style="padding: 12px 16px">
        <van-field
          v-model="noteDraft"
          type="textarea"
          rows="3"
          placeholder="记录专业课参考书、导师方向、复试比等备考笔记..."
          border
        />
      </div>
    </van-dialog>

    <ContributeSheet
      v-model:show="showContribute"
      :school="school ?? null"
      :prefill-line="contributeLine"
    />
  </div>
</template>

<style scoped>
.hero {
  padding: 18px;
  color: #fff;
  margin-bottom: 14px;
}
.hero-name {
  font-size: 22px;
  font-weight: 900;
}
.hero-sub {
  font-size: 13px;
  opacity: 0.9;
  margin-top: 4px;
}
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.hero-actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}
.hero-btn {
  flex: 1;
  padding: 9px 12px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}
.section-card,
.note-box {
  margin-bottom: 14px;
}
.exam-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.exam-lbl {
  font-size: 12px;
  color: var(--text-secondary);
}
.exam-val {
  font-size: 16px;
  font-weight: 800;
  color: var(--accent-primary);
  margin-top: 2px;
}
.exam-note {
  font-size: 12px;
  color: var(--text-primary);
  margin-top: 6px;
}
.exam-note.muted {
  color: var(--text-muted);
}
.exam-foot {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--border-glass);
  display: flex;
  justify-content: space-between;
  font-size: 12px;
}
.verified-pill-detail {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.16);
  color: #10b981;
  font-size: 11px;
  font-weight: 700;
}
.snap-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.snap-row {
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--bg-glass-chip);
  border: 1px solid transparent;
  cursor: pointer;
}
.snap-row.active {
  border-color: var(--accent-primary);
}
.snap-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
.snap-name {
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.snap-cat {
  font-size: 10px;
  font-weight: 600;
  color: var(--text-secondary);
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(124, 58, 237, 0.1);
}
.snap-score {
  font-weight: 900;
  color: var(--accent-primary);
  white-space: nowrap;
}
.snap-diff {
  font-style: normal;
  font-size: 10px;
  color: #ec4899;
  margin-left: 4px;
}
.snap-min {
  font-style: normal;
  font-size: 10px;
  color: #10b981;
  margin-left: 4px;
}
.snap-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
  margin-top: 6px;
}
.snap-bar {
  height: 100%;
  border-radius: 999px;
  background: var(--grad-985);
}
.snap-bar.ee {
  background: linear-gradient(135deg, #f59e0b 0%, #ef4444 100%);
}
.major-filter-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  margin-bottom: 10px;
}
.major-filter-row::-webkit-scrollbar {
  display: none;
}
.note-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-primary);
}
.note-text {
  font-size: 14px;
  margin-top: 4px;
  line-height: 1.5;
}
.card-title {
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 10px;
}
.pair-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.pair-table th,
.pair-table td {
  padding: 8px 6px;
  border-bottom: 1px solid var(--border-glass);
  text-align: center;
}
.pair-table th {
  color: var(--text-secondary);
  font-weight: 700;
}
.yr-col {
  font-weight: 800;
}
.gap-col {
  font-weight: 700;
  color: var(--accent-primary);
}
.line-list,
.adm-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.line-item,
.adm-item {
  padding: 12px;
  border-radius: 14px;
  background: var(--bg-glass-chip);
}
.line-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.line-major {
  font-size: 14px;
  font-weight: 700;
}
.yr-badge {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--accent-primary);
  color: #fff;
  font-size: 11px;
  margin-right: 4px;
}
.line-total {
  font-size: 18px;
  font-weight: 900;
  color: var(--accent-primary);
}
.line-meta {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.line-foot {
  margin-top: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
}
.foot-links {
  display: flex;
  gap: 12px;
}
.verified-tag {
  color: #10b981;
  font-weight: 600;
}
.src-link {
  color: var(--accent-primary);
  font-weight: 600;
  cursor: pointer;
}
.adm-head {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 6px;
}
.adm-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}
.bottom-links {
  margin-top: 8px;
}
</style>
