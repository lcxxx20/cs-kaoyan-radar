<script setup lang="ts">
import {
  HOT_MAJORS,
  schoolLevel,
  summarizeHotMajors,
  type HotMajorSummary,
  type MajorCategory,
} from '@cs-kaoyan-radar/shared';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const route = useRoute();

const categoryTab = ref<'all' | MajorCategory>('all');
const selectedCode = ref<string>(
  typeof route.query.code === 'string' && HOT_MAJORS.some((m) => m.code === route.query.code)
    ? route.query.code
    : '085410'
);
const regionFilter = ref<'ALL' | 'A' | 'B'>('ALL');
const tierFilter = ref<'ALL' | '985' | '211' | '双一流' | '双非'>('ALL');
const sortOrder = ref<'desc' | 'asc'>('desc');
const visibleCount = ref(25);

watch(
  () => route.query.code,
  (val) => {
    if (typeof val === 'string' && HOT_MAJORS.some((m) => m.code === val)) {
      selectedCode.value = val;
    }
  }
);

const allSummaries = computed<HotMajorSummary[]>(() =>
  summarizeHotMajors(store.schools, store.allSchoolScoreLines)
);

const visibleSummaries = computed(() => {
  if (categoryTab.value === 'all') return allSummaries.value;
  return allSummaries.value.filter((s) => s.meta.category === categoryTab.value);
});

watch(categoryTab, () => {
  if (!visibleSummaries.value.some((s) => s.meta.code === selectedCode.value)) {
    selectedCode.value = visibleSummaries.value[0]?.meta.code ?? '085410';
  }
});

const activeSummary = computed(
  () =>
    allSummaries.value.find((s) => s.meta.code === selectedCode.value) ??
    allSummaries.value[0] ??
    null
);

const filteredEntries = computed(() => {
  if (!activeSummary.value) return [];
  const list = activeSummary.value.entries.filter(({ school }) => {
    if (regionFilter.value !== 'ALL' && school.region !== regionFilter.value) return false;
    if (tierFilter.value === '985' && !school.tags.includes('985')) return false;
    if (tierFilter.value === '211' && !school.tags.includes('211')) return false;
    if (tierFilter.value === '双一流' && !school.tags.includes('双一流')) return false;
    if (tierFilter.value === '双非' && school.tags.length > 0) return false;
    return true;
  });

  if (sortOrder.value === 'asc') {
    return [...list].sort(
      (a, b) => a.line.total - b.line.total || a.school.name.localeCompare(b.school.name)
    );
  }
  return list;
});

watch([selectedCode, regionFilter, tierFilter, sortOrder], () => {
  visibleCount.value = 25;
});

const displayedEntries = computed(() => filteredEntries.value.slice(0, visibleCount.value));

function levelBadge(s: HotMajorSummary['entries'][number]['school']): string {
  const lv = schoolLevel(s);
  return lv === '一本' ? '公办' : lv;
}

function goSchoolsWithMajor(code: string) {
  router.push({ path: '/schools', query: { major: code } });
}

function goRecommendWithMajor(code: string) {
  router.push({ path: '/recommend', query: { major: code } });
}
</script>

<template>
  <div class="majors-page">
    <van-nav-bar
      title="热门专业方向榜"
      left-arrow
      fixed
      placeholder
      @click-left="router.back()"
    />

    <div class="page-container" style="padding-top: 12px">
      <!-- Category Tabs -->
      <div class="cat-row">
        <button
          class="glass-chip"
          :class="{ active: categoryTab === 'all' }"
          @click="categoryTab = 'all'"
        >
          全部 8 大热门
        </button>
        <button
          class="glass-chip"
          :class="{ active: categoryTab === 'cs' }"
          @click="categoryTab = 'cs'"
        >
          计算机细分 (6)
        </button>
        <button
          class="glass-chip"
          :class="{ active: categoryTab === 'ee' }"
          @click="categoryTab = 'ee'"
        >
          泛工科通信/控制 (2)
        </button>
      </div>

      <!-- 8 Hot Majors Overview Grid -->
      <div class="major-grid">
        <div
          v-for="item in visibleSummaries"
          :key="item.meta.code"
          class="vibrant-card major-tile"
          :class="{ selected: item.meta.code === activeSummary?.meta.code }"
          :style="{ background: item.meta.gradient }"
          @click="selectedCode = item.meta.code"
        >
          <div class="tile-top">
            <span class="tile-code">{{ item.meta.code }}</span>
            <span class="tile-tag">{{ item.meta.tag }}</span>
          </div>
          <div class="tile-name">{{ item.meta.name }}</div>
          <div class="tile-stats">
            <div>
              <div class="ts-val">{{ item.schoolCount }}所</div>
              <div class="ts-lbl">收录院校</div>
            </div>
            <div>
              <div class="ts-val">{{ item.avgScore ?? '-' }}</div>
              <div class="ts-lbl">全国均分</div>
            </div>
            <div>
              <div class="ts-val">
                {{ item.meta.category === 'ee' ? '自命题' : `${item.exam408Count}校` }}
              </div>
              <div class="ts-lbl">
                {{ item.meta.category === 'ee' ? '不考408' : '已核408' }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Active Major Detail & Action Card -->
      <div v-if="activeSummary" class="surface-card active-card">
        <div class="ac-head">
          <div>
            <div class="ac-title">
              {{ activeSummary.meta.code }} {{ activeSummary.meta.name }}
            </div>
            <div class="ac-sub">{{ activeSummary.meta.examHint }}</div>
          </div>
          <span class="ac-deg">
            {{ activeSummary.meta.degreeType === 'academic' ? '学硕' : '专硕' }}
          </span>
        </div>

        <p class="ac-desc">{{ activeSummary.meta.desc }}</p>

        <div class="range-bar">
          <div class="rb-cell">
            <div class="rb-lbl">最低复试线</div>
            <div class="rb-num low">{{ activeSummary.minScore ?? '-' }}</div>
          </div>
          <div class="rb-cell">
            <div class="rb-lbl">全国中位数</div>
            <div class="rb-num mid">{{ activeSummary.medianScore ?? '-' }}</div>
          </div>
          <div class="rb-cell">
            <div class="rb-lbl">全国均分</div>
            <div class="rb-num mid">{{ activeSummary.avgScore ?? '-' }}</div>
          </div>
          <div class="rb-cell">
            <div class="rb-lbl">最高复试线</div>
            <div class="rb-num high">{{ activeSummary.maxScore ?? '-' }}</div>
          </div>
        </div>

        <div class="ac-actions">
          <van-button
            size="small"
            round
            type="primary"
            style="flex: 1"
            @click="goSchoolsWithMajor(activeSummary.meta.code)"
          >
            院校库按此专业筛选
          </van-button>
          <van-button
            size="small"
            round
            plain
            type="primary"
            style="flex: 1"
            @click="goRecommendWithMajor(activeSummary.meta.code)"
          >
            测此专业冲稳保
          </van-button>
        </div>
      </div>

      <!-- School Score Ladder for Selected Major -->
      <div v-if="activeSummary" class="surface-card ladder-card">
        <div class="ladder-head">
          <div class="card-title">
            {{ activeSummary.meta.shortName }} · 全国院校分数阶梯榜 ({{ filteredEntries.length }})
          </div>
          <button
            class="sort-btn"
            @click="sortOrder = sortOrder === 'desc' ? 'asc' : 'desc'"
          >
            {{ sortOrder === 'desc' ? '高分优先 ↓' : '低分捡漏 ↑' }}
          </button>
        </div>

        <div class="ladder-filters">
          <button
            v-for="r in (['ALL', 'A', 'B'] as const)"
            :key="r"
            class="glass-chip"
            :class="{ active: regionFilter === r }"
            @click="regionFilter = r"
          >
            {{ r === 'ALL' ? '全国' : `${r}区` }}
          </button>
          <button
            v-for="t in (['ALL', '985', '211', '双一流', '双非'] as const)"
            :key="t"
            class="glass-chip"
            :class="{ active: tierFilter === t }"
            @click="tierFilter = t"
          >
            {{ t === 'ALL' ? '全层次' : t }}
          </button>
        </div>

        <EmptyIllustration
          v-if="filteredEntries.length === 0"
          type="telescope"
          title="暂无符合条件的院校"
          description="放宽 A/B 区或院校层次筛选再试"
        />

        <div v-else class="ladder-list">
          <div
            v-for="(entry, idx) in displayedEntries"
            :key="entry.school.id"
            class="ladder-row"
            @click="router.push(`/schools/${entry.school.id}`)"
          >
            <div class="lr-rank" :class="{ top3: idx < 3 }">{{ idx + 1 }}</div>
            <div class="lr-info">
              <div class="lr-name">
                {{ entry.school.name }}
                <span class="lr-lv">{{ levelBadge(entry.school) }}</span>
              </div>
              <div class="lr-meta">
                {{ entry.school.province }} · {{ entry.school.region }}区 ·
                {{ entry.line.year }}年 ·
                {{ entry.line.examType === 'unknown' ? '科目待查目录' : entry.line.examType }}
              </div>
            </div>
            <div class="lr-score">
              <div class="lr-num">{{ entry.line.total }}分</div>
              <span v-if="entry.line.confidence === 'unverified'" class="lr-ref">参考值</span>
              <span v-else class="lr-ok">实测</span>
            </div>
          </div>

          <van-button
            v-if="visibleCount < filteredEntries.length"
            block
            round
            plain
            size="small"
            type="primary"
            style="margin-top: 10px"
            @click="visibleCount += 30"
          >
            加载更多（还有 {{ filteredEntries.length - visibleCount }} 所）
          </van-button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.majors-page {
  min-height: 100vh;
}
.cat-row {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
  margin-bottom: 12px;
}
.cat-row::-webkit-scrollbar {
  display: none;
}
.major-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-bottom: 14px;
}
.major-tile {
  padding: 12px;
  color: #fff;
  cursor: pointer;
  opacity: 0.84;
  transition: transform 0.16s ease, opacity 0.16s ease, box-shadow 0.16s ease;
  border: 2px solid transparent;
}
.major-tile.selected {
  opacity: 1;
  transform: translateY(-2px);
  border-color: rgba(255, 255, 255, 0.92);
  box-shadow: 0 12px 26px -8px rgba(124, 58, 237, 0.45);
}
.tile-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
}
.tile-code {
  font-size: 11px;
  font-weight: 800;
  opacity: 0.92;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}
.tile-tag {
  font-size: 9px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
  white-space: nowrap;
}
.tile-name {
  font-size: 15px;
  font-weight: 900;
  margin-top: 6px;
  line-height: 1.25;
}
.tile-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.24);
  text-align: center;
}
.ts-val {
  font-size: 13px;
  font-weight: 800;
}
.ts-lbl {
  font-size: 10px;
  opacity: 0.86;
}

.active-card,
.ladder-card {
  margin-bottom: 14px;
}
.ac-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}
.ac-title {
  font-size: 16px;
  font-weight: 900;
}
.ac-sub {
  font-size: 12px;
  color: var(--accent-primary);
  font-weight: 600;
  margin-top: 3px;
}
.ac-deg {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-glass-chip);
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
}
.ac-desc {
  margin: 8px 0 12px;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}
.range-bar {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-bottom: 12px;
}
.rb-cell {
  background: var(--bg-glass-chip);
  border-radius: 12px;
  padding: 8px 4px;
  text-align: center;
}
.rb-lbl {
  font-size: 10px;
  color: var(--text-secondary);
}
.rb-num {
  font-size: 16px;
  font-weight: 900;
  margin-top: 3px;
}
.rb-num.low {
  color: #10b981;
}
.rb-num.mid {
  color: var(--accent-primary);
}
.rb-num.high {
  color: #ec4899;
}
.ac-actions {
  display: flex;
  gap: 8px;
}

.ladder-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.card-title {
  font-size: 15px;
  font-weight: 800;
}
.sort-btn {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-glass);
  background: var(--bg-glass-chip);
  color: var(--accent-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.ladder-filters {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
  margin-bottom: 10px;
}
.ladder-filters::-webkit-scrollbar {
  display: none;
}
.ladder-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ladder-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--bg-glass-chip);
  cursor: pointer;
}
.lr-rank {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  background: rgba(124, 58, 237, 0.14);
  color: var(--accent-primary);
  font-size: 12px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.lr-rank.top3 {
  background: var(--grad-985);
  color: #fff;
}
.lr-info {
  flex: 1;
  min-width: 0;
}
.lr-name {
  font-size: 14px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.lr-lv {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(124, 58, 237, 0.12);
  color: var(--accent-primary);
  font-size: 10px;
  font-weight: 700;
}
.lr-meta {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.lr-score {
  text-align: right;
  flex-shrink: 0;
}
.lr-num {
  font-size: 16px;
  font-weight: 900;
  color: var(--accent-primary);
}
.lr-ref {
  font-size: 10px;
  color: var(--text-muted);
}
.lr-ok {
  font-size: 10px;
  color: #10b981;
  font-weight: 700;
}
</style>
