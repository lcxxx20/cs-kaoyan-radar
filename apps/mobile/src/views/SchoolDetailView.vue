<script setup lang="ts">
import { showToast } from 'vant';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import ScoreTrendChart from '@/components/ScoreTrendChart.vue';
import { GITHUB_REPO, openExternalUrl } from '@/services/updateService';
import { useRadarStore } from '@/stores/radar';

const route = useRoute();
const router = useRouter();
const store = useRadarStore();

const schoolId = computed(() => String(route.params.id));
const school = computed(() => store.schoolsMap.get(schoolId.value));
const lines = computed(() =>
  [...(store.scoresBySchool[schoolId.value] ?? [])].sort((a, b) => b.year - a.year)
);

const showNoteDialog = ref(false);
const noteDraft = ref('');

const headerGradient = computed(() => {
  if (!school.value) return { background: 'var(--grad-985)' };
  if (school.value.tags.includes('985')) return { background: 'var(--grad-985)' };
  if (school.value.selfLine) return { background: 'var(--grad-selfline)' };
  if (school.value.tags.includes('211')) return { background: 'var(--grad-211)' };
  return { background: 'var(--grad-double)' };
});

const years = computed(() =>
  Array.from(new Set(lines.value.map((l) => l.year))).sort((a, b) => a - b)
);

const chartSeries = computed(() => {
  const byMajor = new Map<string, Map<number, number>>();
  for (const l of lines.value) {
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

function openCorrectionIssue() {
  if (!school.value) return;
  const params = new URLSearchParams({
    template: 'data-error.yml',
    title: `[数据纠错] ${school.value.name}`,
    school: `${school.value.name} (${school.value.id})`,
  });
  openExternalUrl(`https://github.com/${GITHUB_REPO}/issues/new?${params.toString()}`);
}

const admissionRows = computed(() => lines.value.filter((l) => l.admission));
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

      <div v-if="store.getFavoriteNote(school.id)" class="surface-card note-box">
        <div class="note-label">我的备考备注</div>
        <div class="note-text">{{ store.getFavoriteNote(school.id) }}</div>
      </div>

      <div v-if="years.length > 0" class="surface-card section-card">
        <div class="card-title">历年计算机类复试线趋势</div>
        <ScoreTrendChart :years="years" :series="chartSeries" height="230px" />
      </div>

      <div class="surface-card section-card">
        <div class="card-title">历年各专业分数线明细</div>
        <EmptyIllustration
          v-if="lines.length === 0"
          type="box"
          title="暂未收录该校分专业明细"
          description="可点击下方「打开研招网核实」直达官方招生页面，或提交纠错补充数据。"
        />
        <div v-else class="line-list">
          <div v-for="(l, idx) in lines" :key="idx" class="line-item">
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
              <span>{{ l.examType === 'unknown' ? '科目待确认' : l.examType }}</span>
              <span>·</span>
              <span>单科: {{ l.politics ?? '-' }} / {{ l.foreign ?? '-' }} / {{ l.subject1 ?? '-' }} / {{ l.subject2 ?? '-' }}</span>
            </div>
            <div class="line-foot">
              <span v-if="l.confidence === 'unverified'" class="badge-unverified">待核实</span>
              <span v-else class="verified-tag">{{ l.confidence === 'official-parsed' ? '官网自动解析' : '官网人工核录' }}</span>
              <a class="src-link" @click="openExternalUrl(l.sourceUrl)">查看来源 ↗</a>
            </div>
          </div>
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
        <van-button block round plain type="warning" style="margin-top: 10px" @click="openCorrectionIssue">
          数据有误？提交纠错反馈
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
