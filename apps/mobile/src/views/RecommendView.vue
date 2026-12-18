<script setup lang="ts">
import {
  HOT_MAJORS,
  matchMajorCode,
  recommendSchools,
  type RecommendItem,
  type School,
  type ScoreLine,
} from '@cs-kaoyan-radar/shared';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import GapRadarChart, { type RadarScoreTuple } from '@/components/GapRadarChart.vue';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const route = useRoute();

const totalScore = ref(store.myScores.total);
const politicsScore = ref<string>(store.myScores.politics);
const foreignScore = ref<string>(store.myScores.foreign);
const subject1Score = ref<string>(store.myScores.subject1);
const subject2Score = ref<string>(store.myScores.subject2);
const region = ref<'ALL' | 'A' | 'B'>('ALL');
const degreeType = ref<'ALL' | 'academic' | 'professional'>('ALL');
const examType = ref<'ALL' | '408' | '自命题'>('ALL');
const majorCode = ref<string>(
  typeof route.query.major === 'string' && route.query.major ? route.query.major : 'ALL'
);
const activeTier = ref<'rush' | 'steady' | 'safe'>('steady');

watch(
  () => route.query.major,
  (val) => {
    if (typeof val === 'string' && val) {
      majorCode.value = val;
    }
  }
);

const showTargetPicker = ref(false);
const selectedTargetId = ref<string>('');

watch(
  () => store.loading,
  (isLoading) => {
    if (!isLoading) {
      totalScore.value = store.myScores.total;
      politicsScore.value = store.myScores.politics;
      foreignScore.value = store.myScores.foreign;
      subject1Score.value = store.myScores.subject1;
      subject2Score.value = store.myScores.subject2;
    }
  },
  { immediate: true }
);

watch([totalScore, politicsScore, foreignScore, subject1Score, subject2Score], () => {
  if (store.loading) return;
  store.updateMyScores({
    total: Number(totalScore.value) || 0,
    politics: politicsScore.value,
    foreign: foreignScore.value,
    subject1: subject1Score.value,
    subject2: subject2Score.value,
  });
});

const toNum = (v: string): number | null => {
  const n = Number(v.trim());
  return v.trim() !== '' && !Number.isNaN(n) ? n : null;
};

const result = computed(() =>
  recommendSchools(
    {
      total: Number(totalScore.value) || 0,
      politics: toNum(politicsScore.value),
      foreign: toNum(foreignScore.value),
      subject1: toNum(subject1Score.value),
      subject2: toNum(subject2Score.value),
      region: region.value,
      degreeType: degreeType.value,
      examType: examType.value,
      majorCode: majorCode.value,
    },
    store.schools,
    store.allSchoolScoreLines,
    store.nationalLines
  )
);

const currentList = computed<RecommendItem[]>(() => result.value[activeTier.value]);

const targetCandidates = computed<School[]>(() => {
  const seen = new Set<string>();
  const list: School[] = [];
  const pushId = (id: string) => {
    if (seen.has(id)) return;
    const s = store.schoolsMap.get(id);
    if (s) {
      seen.add(id);
      list.push(s);
    }
  };

  for (const f of store.favorites) pushId(f.schoolId);
  for (const id of store.compareIds) pushId(id);
  for (const item of [...result.value.steady, ...result.value.rush, ...result.value.safe]) {
    pushId(item.school.id);
  }
  if (list.length === 0) {
    for (const hs of store.hotSchools) pushId(hs.id);
  }
  return list;
});

watch(
  targetCandidates,
  (list) => {
    if (list.length > 0 && (!selectedTargetId.value || !list.some((s) => s.id === selectedTargetId.value))) {
      selectedTargetId.value = list[0].id;
    }
  },
  { immediate: true }
);

const pickerColumns = computed(() =>
  targetCandidates.value.map((s) => ({
    text: `${s.name} (${s.province})`,
    value: s.id,
  }))
);

const targetSchool = computed<School | null>(
  () => store.schoolsMap.get(selectedTargetId.value) ?? targetCandidates.value[0] ?? null
);

function findLatestNational(reg: 'A' | 'B', deg: 'ALL' | 'academic' | 'professional'): ScoreLine | null {
  const matching = store.nationalLines
    .filter(
      (l) =>
        (l.region === undefined || l.region === reg) &&
        (deg === 'ALL' || l.degreeType === deg)
    )
    .sort((a, b) => b.year - a.year);
  return matching[0] ?? null;
}

const targetLineInfo = computed(() => {
  const sch = targetSchool.value;
  if (!sch) return null;
  const rawLines = (store.scoresBySchool[sch.id] ?? []).filter(
    (l) =>
      (degreeType.value === 'ALL' || l.degreeType === degreeType.value) &&
      (majorCode.value === 'ALL' || matchMajorCode(l.majorCode, majorCode.value))
  );
  const nat = findLatestNational(sch.region, degreeType.value);

  if (rawLines.length > 0) {
    const sorted = [...rawLines].sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return a.total - b.total;
    });
    const picked = sorted[0];
    const natForYr =
      store.nationalLines.find(
        (n) =>
          n.year === picked.year &&
          n.degreeType === picked.degreeType &&
          (n.region === undefined || n.region === sch.region)
      ) ?? nat;

    return {
      isNationalFallback: false,
      label: `${sch.name} (${picked.year} ${picked.degreeType === 'academic' ? '学硕' : '专硕'})`,
      scores: {
        total: picked.total,
        politics: picked.politics ?? natForYr?.politics ?? 40,
        foreign: picked.foreign ?? natForYr?.foreign ?? 40,
        subject1: picked.subject1 ?? natForYr?.subject1 ?? 60,
        subject2: picked.subject2 ?? natForYr?.subject2 ?? 60,
      } satisfies RadarScoreTuple,
    };
  }

  const fallback = nat;
  return {
    isNationalFallback: true,
    label: `国家线 (${fallback?.year ?? 2026} ${sch.region}区)`,
    scores: {
      total: fallback?.total ?? 264,
      politics: fallback?.politics ?? 38,
      foreign: fallback?.foreign ?? 38,
      subject1: fallback?.subject1 ?? 57,
      subject2: fallback?.subject2 ?? 57,
    } satisfies RadarScoreTuple,
  };
});

const myRadarTuple = computed<RadarScoreTuple>(() => ({
  total: Number(totalScore.value) || 0,
  politics: toNum(politicsScore.value) ?? 0,
  foreign: toNum(foreignScore.value) ?? 0,
  subject1: toNum(subject1Score.value) ?? 0,
  subject2: toNum(subject2Score.value) ?? 0,
}));

const gapRows = computed(() => {
  if (!targetLineInfo.value) return [];
  const t = targetLineInfo.value.scores;
  const p = toNum(politicsScore.value);
  const f = toNum(foreignScore.value);
  const s1 = toNum(subject1Score.value);
  const s2 = toNum(subject2Score.value);
  const tot = Number(totalScore.value) || 0;

  return [
    { name: '总分', mine: tot, target: t.total, diff: Number((tot - t.total).toFixed(1)), filled: true },
    { name: '政治', mine: p, target: t.politics, diff: p != null ? Number((p - t.politics).toFixed(1)) : null, filled: p != null },
    { name: '外语', mine: f, target: t.foreign, diff: f != null ? Number((f - t.foreign).toFixed(1)) : null, filled: f != null },
    { name: '业务课一', mine: s1, target: t.subject1, diff: s1 != null ? Number((s1 - t.subject1).toFixed(1)) : null, filled: s1 != null },
    { name: '业务课二', mine: s2, target: t.subject2, diff: s2 != null ? Number((s2 - t.subject2).toFixed(1)) : null, filled: s2 != null },
  ];
});

function onPickerConfirm(payload: { selectedValues?: Array<string | number> }) {
  const val = payload.selectedValues?.[0];
  if (val) selectedTargetId.value = String(val);
  showTargetPicker.value = false;
}
</script>

<template>
  <div class="page-container">
    <div class="vibrant-card form-hero">
      <div class="hero-title">按我的分数智能择校</div>
      <div class="hero-sub">基于近 3 年复试线加权均值、波动率与趋势外推（自动本地保存）</div>

      <div class="score-slider-row">
        <span class="score-lbl">初试 / 预估总分</span>
        <span class="score-big">{{ totalScore }} 分</span>
      </div>
      <van-slider v-model="totalScore" :min="220" :max="460" active-color="#fff" inactive-color="rgba(255,255,255,0.35)" />

      <div class="sub-inputs">
        <input v-model="politicsScore" type="number" placeholder="政治(选填)" class="mini-input" />
        <input v-model="foreignScore" type="number" placeholder="外语(选填)" class="mini-input" />
        <input v-model="subject1Score" type="number" placeholder="数学(选填)" class="mini-input" />
        <input v-model="subject2Score" type="number" placeholder="专业课(选填)" class="mini-input" />
      </div>

      <div class="pref-row">
        <button
          v-for="r in (['ALL', 'A', 'B'] as const)"
          :key="r"
          class="chip-on-grad"
          :class="{ 'chip-selected': region === r }"
          @click="region = r"
        >
          {{ r === 'ALL' ? '全国' : r + '区' }}
        </button>
        <button
          v-for="d in (['ALL', 'academic', 'professional'] as const)"
          :key="d"
          class="chip-on-grad"
          :class="{ 'chip-selected': degreeType === d }"
          @click="degreeType = d"
        >
          {{ d === 'ALL' ? '学/专硕' : d === 'academic' ? '学硕' : '专硕' }}
        </button>
        <button
          v-for="ex in (['ALL', '408', '自命题'] as const)"
          :key="ex"
          class="chip-on-grad"
          :class="{ 'chip-selected': examType === ex }"
          @click="examType = ex"
        >
          {{ ex === 'ALL' ? '科目不限' : ex }}
        </button>
      </div>

      <div class="major-pref-row">
        <button
          class="chip-on-grad"
          :class="{ 'chip-selected': majorCode === 'ALL' }"
          @click="majorCode = 'ALL'"
        >
          全部专业
        </button>
        <button
          v-for="m in HOT_MAJORS"
          :key="m.code"
          class="chip-on-grad"
          :class="{ 'chip-selected': majorCode === m.code }"
          @click="majorCode = m.code"
        >
          {{ m.shortName }}
        </button>
      </div>
    </div>

    <div class="tier-tabs">
      <button class="tier-btn rush" :class="{ active: activeTier === 'rush' }" @click="activeTier = 'rush'">
        冲刺 ({{ result.rush.length }})
      </button>
      <button class="tier-btn steady" :class="{ active: activeTier === 'steady' }" @click="activeTier = 'steady'">
        稳妥 ({{ result.steady.length }})
      </button>
      <button class="tier-btn safe" :class="{ active: activeTier === 'safe' }" @click="activeTier = 'safe'">
        保底 ({{ result.safe.length }})
      </button>
    </div>

    <EmptyIllustration
      v-if="currentList.length === 0"
      type="radar"
      title="当前分组暂无匹配院校"
      description="可调整预估分数、切换冲/稳/保分组，或在首页下拉刷新获取更多院校数据"
    />

    <div v-else class="rec-list">
      <div
        v-for="item in currentList"
        :key="`${item.school.id}-${item.majorCode}-${item.degreeType}`"
        class="surface-card rec-card"
        @click="router.push(`/schools/${item.school.id}`)"
      >
        <div class="rec-top">
          <div>
            <div class="rec-school">{{ item.school.name }}</div>
            <div class="rec-major">{{ item.majorCode }} {{ item.majorName }} · {{ item.degreeType === 'academic' ? '学硕' : '专硕' }}</div>
          </div>
          <div class="margin-pill" :class="item.tier">
            {{ item.margin >= 0 ? `+${item.margin}` : item.margin }} 分
          </div>
        </div>
        <div class="rec-stats">
          <span>预测线 <b>{{ item.predictedLine }}</b></span>
          <span>均值 {{ item.mean }}</span>
          <span>波动 ±{{ item.sigma }}</span>
          <span v-if="item.lowData" class="badge-unverified">数据少</span>
          <span v-if="item.latestLine.confidence === 'unverified'" class="badge-unverified">参考值</span>
        </div>
      </div>
    </div>

    <!-- Gap Radar Section -->
    <div v-if="targetSchool && targetLineInfo" class="surface-card radar-section">
      <div class="radar-head">
        <div>
          <div class="radar-title">目标院校分差雷达</div>
          <div class="radar-sub">
            {{ targetSchool.name }}
            <span v-if="targetLineInfo.isNationalFallback" class="nat-badge">国家线</span>
          </div>
        </div>
        <button class="glass-chip active" @click="showTargetPicker = true">
          切换目标 ▾
        </button>
      </div>

      <GapRadarChart
        :my-scores="myRadarTuple"
        :target-scores="targetLineInfo.scores"
        :target-label="targetLineInfo.label"
        height="265px"
      />

      <div class="gap-grid">
        <div v-for="row in gapRows" :key="row.name" class="gap-cell">
          <div class="gap-name">{{ row.name }}</div>
          <div class="gap-vals">
            <span>{{ row.filled ? row.mine : '未填' }}</span>
            <span class="gap-sep">/</span>
            <span class="gap-tgt">{{ row.target }}</span>
          </div>
          <div
            class="gap-diff"
            :class="{
              pos: row.diff != null && row.diff >= 0,
              neg: row.diff != null && row.diff < 0,
            }"
          >
            {{ row.diff == null ? '待填单科' : row.diff >= 0 ? `+${row.diff}` : row.diff }}
          </div>
        </div>
      </div>
    </div>

    <van-popup v-model:show="showTargetPicker" position="bottom" round>
      <van-picker
        title="选择目标院校（收藏/对比/推荐）"
        :columns="pickerColumns"
        @confirm="onPickerConfirm"
        @cancel="showTargetPicker = false"
      />
    </van-popup>
  </div>
</template>

<style scoped>
.form-hero {
  background: var(--grad-985);
  color: #fff;
  padding: 18px;
  margin-bottom: 14px;
}
.hero-title {
  font-size: 18px;
  font-weight: 800;
}
.hero-sub {
  font-size: 12px;
  opacity: 0.88;
  margin-top: 3px;
}
.score-slider-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin: 14px 0 8px;
}
.score-lbl {
  font-size: 13px;
  font-weight: 600;
}
.score-big {
  font-size: 28px;
  font-weight: 900;
}
.sub-inputs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 14px;
}
.mini-input {
  width: 100%;
  padding: 7px 6px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  font-size: 12px;
  text-align: center;
  outline: none;
}
.mini-input::placeholder {
  color: rgba(255, 255, 255, 0.72);
}
.major-pref-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  margin-top: 8px;
  padding-bottom: 2px;
}
.major-pref-row::-webkit-scrollbar {
  display: none;
}
.major-pref-row .chip-on-grad {
  flex-shrink: 0;
}
.pref-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
.chip-selected {
  background: #fff !important;
  color: #7c3aed !important;
}

.tier-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}
.tier-btn {
  padding: 10px 6px;
  border-radius: 14px;
  border: 1px solid var(--border-glass);
  background: var(--bg-card);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.tier-btn.active.rush {
  background: linear-gradient(135deg, #f97316, #ec4899);
  color: #fff;
}
.tier-btn.active.steady {
  background: var(--grad-211);
  color: #fff;
}
.tier-btn.active.safe {
  background: var(--grad-selfline);
  color: #fff;
}

.rec-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.rec-card {
  cursor: pointer;
}
.rec-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.rec-school {
  font-size: 16px;
  font-weight: 800;
}
.rec-major {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 3px;
}
.margin-pill {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  color: #fff;
}
.margin-pill.rush {
  background: #ec4899;
}
.margin-pill.steady {
  background: #2563eb;
}
.margin-pill.safe {
  background: #10b981;
}
.rec-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 10px;
}

.radar-section {
  margin-top: 16px;
}
.radar-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.radar-title {
  font-size: 15px;
  font-weight: 800;
}
.radar-sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.nat-badge {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(6, 182, 212, 0.16);
  color: #0891b2;
  font-size: 10px;
  font-weight: 700;
}
.gap-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin-top: 8px;
}
.gap-cell {
  background: var(--bg-glass-chip);
  border-radius: 12px;
  padding: 8px 4px;
  text-align: center;
}
.gap-name {
  font-size: 11px;
  color: var(--text-secondary);
  font-weight: 600;
}
.gap-vals {
  font-size: 11px;
  margin-top: 3px;
  font-weight: 700;
}
.gap-sep,
.gap-tgt {
  color: var(--text-muted);
  font-weight: 500;
}
.gap-diff {
  font-size: 12px;
  font-weight: 800;
  margin-top: 3px;
  color: var(--text-muted);
}
.gap-diff.pos {
  color: #10b981;
}
.gap-diff.neg {
  color: #ef4444;
}
</style>
