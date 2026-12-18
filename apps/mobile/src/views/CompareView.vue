<script setup lang="ts">
import { effectiveExamType, schoolLevel, type School } from '@cs-kaoyan-radar/shared';
import { showToast } from 'vant';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import ScoreTrendChart from '@/components/ScoreTrendChart.vue';
import { shareElementAsImage } from '@/services/exportService';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const captureRef = ref<HTMLElement | null>(null);

const selectedSchools = computed(() =>
  store.compareIds
    .map((id) => store.schoolsMap.get(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
);

const years = computed(() => {
  const ys = new Set<number>();
  for (const s of selectedSchools.value) {
    for (const l of store.scoresBySchool[s.id] ?? []) {
      ys.add(l.year);
    }
  }
  const arr = Array.from(ys).sort((a, b) => a - b);
  return arr.length > 0 ? arr : [2022, 2023, 2024, 2025, 2026];
});

const series = computed(() =>
  selectedSchools.value.map((s) => {
    const lines = store.scoresBySchool[s.id] ?? [];
    const byYear = new Map<number, number>();
    for (const l of lines) {
      // Pick representative CS line (081200 preferred, else first)
      if (!byYear.has(l.year) || l.majorCode.startsWith('0812')) {
        byYear.set(l.year, l.total);
      }
    }
    return {
      name: s.name,
      data: years.value.map((y) => byYear.get(y) ?? null),
    };
  })
);

function getLatestSummary(schoolId: string) {
  const lines = [...(store.scoresBySchool[schoolId] ?? [])].sort((a, b) => b.year - a.year);
  return lines[0] ?? null;
}

function formatSchoolLevel(s: School): string {
  const base = s.tags.length > 0 ? s.tags.join('/') : schoolLevel(s);
  if (s.labels && s.labels.length > 0) {
    return `${base} · ${s.labels.join('/')}`;
  }
  return base;
}

function formatExamType(s: School): string {
  const t = effectiveExamType(s, store.scoresBySchool[s.id] ?? []);
  return t === 'unknown' ? '待查目录' : t;
}

async function exportImage() {
  if (!captureRef.value) return;
  try {
    await shareElementAsImage(captureRef.value, 'cs-kaoyan-compare');
    showToast('已生成对比长图');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '生成失败');
  }
}
</script>

<template>
  <div class="page-container">
    <div class="head-row">
      <div>
        <h2 class="page-title">多校对比 ({{ selectedSchools.length }}/4)</h2>
        <div class="page-sub">在院校库或详情页点击对比按钮即可加入</div>
      </div>
      <van-button
        v-if="selectedSchools.length > 0"
        size="small"
        round
        type="primary"
        icon="share-o"
        @click="exportImage"
      >
        分享长图
      </van-button>
    </div>

    <EmptyIllustration
      v-if="selectedSchools.length === 0"
      type="box"
      title="还没有加入对比的院校"
      description="去院校库挑选 2~4 所目标院校，叠加对比历年分数线走势与学科评估等级"
    >
      <van-button round type="primary" style="margin-top: 14px" @click="router.push('/schools')">
        去选学校
      </van-button>
    </EmptyIllustration>

    <div v-else ref="captureRef" class="capture-area">
      <div class="chip-bar">
        <div v-for="s in selectedSchools" :key="s.id" class="glass-chip active">
          <span @click="router.push(`/schools/${s.id}`)">{{ s.name }}</span>
          <van-icon name="cross" size="12" @click="store.toggleCompare(s.id)" />
        </div>
      </div>

      <div class="surface-card chart-box">
        <div class="card-title">历年分数线叠加对比</div>
        <ScoreTrendChart :years="years" :series="series" height="240px" />
      </div>

      <div class="surface-card table-box">
        <div class="card-title">核心维度对比</div>
        <div class="cmp-table-wrap">
          <table class="cmp-table">
            <thead>
              <tr>
                <th>维度</th>
                <th v-for="s in selectedSchools" :key="s.id">{{ s.name }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>省市/区域</td>
                <td v-for="s in selectedSchools" :key="s.id">{{ s.province }} ({{ s.region }}区)</td>
              </tr>
              <tr>
                <td>院校层次</td>
                <td v-for="s in selectedSchools" :key="s.id">{{ formatSchoolLevel(s) }}</td>
              </tr>
              <tr>
                <td>考试科目</td>
                <td v-for="s in selectedSchools" :key="s.id">{{ formatExamType(s) }}</td>
              </tr>
              <tr>
                <td>学科评估</td>
                <td v-for="s in selectedSchools" :key="s.id">{{ s.csRating ?? '-' }}</td>
              </tr>
              <tr>
                <td>自划线</td>
                <td v-for="s in selectedSchools" :key="s.id">{{ s.selfLine ? '是' : '国家线' }}</td>
              </tr>
              <tr>
                <td>最新参考线</td>
                <td v-for="s in selectedSchools" :key="s.id">
                  <template v-if="getLatestSummary(s.id)">
                    <b>{{ getLatestSummary(s.id)!.total }}</b>
                    <div class="sub-cell">{{ getLatestSummary(s.id)!.year }} {{ getLatestSummary(s.id)!.majorCode }}</div>
                  </template>
                  <template v-else>-</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
}
.page-sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.capture-area {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.chip-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.card-title {
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 10px;
}
.cmp-table-wrap {
  overflow-x: auto;
}
.cmp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.cmp-table th,
.cmp-table td {
  padding: 9px 6px;
  border-bottom: 1px solid var(--border-glass);
  text-align: left;
  vertical-align: top;
}
.cmp-table th {
  font-weight: 700;
  color: var(--text-secondary);
}
.sub-cell {
  font-size: 10px;
  color: var(--text-muted);
}
</style>
