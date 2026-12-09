<script setup lang="ts">
import { recommendSchools, type RecommendItem } from '@cs-kaoyan-radar/shared';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();

const totalScore = ref(340);
const politicsScore = ref<string>('');
const foreignScore = ref<string>('');
const subject1Score = ref<string>('');
const subject2Score = ref<string>('');
const region = ref<'ALL' | 'A' | 'B'>('ALL');
const degreeType = ref<'ALL' | 'academic' | 'professional'>('ALL');
const examType = ref<'ALL' | '408' | '自命题'>('ALL');
const activeTier = ref<'rush' | 'steady' | 'safe'>('steady');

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
    },
    store.schools,
    store.allSchoolScoreLines,
    store.nationalLines
  )
);

const currentList = computed<RecommendItem[]>(() => result.value[activeTier.value]);
</script>

<template>
  <div class="page-container">
    <div class="vibrant-card form-hero">
      <div class="hero-title">按我的分数智能择校</div>
      <div class="hero-sub">基于近 3 年复试线加权均值、波动率与趋势外推</div>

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
          <span v-if="item.latestLine.confidence === 'unverified'" class="badge-unverified">待核实</span>
        </div>
      </div>
    </div>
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
</style>
