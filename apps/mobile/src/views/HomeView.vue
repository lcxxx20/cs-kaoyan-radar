<script setup lang="ts">
import { summarizeHotMajors } from '@cs-kaoyan-radar/shared';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showToast } from 'vant';
import ContributeSheet from '@/components/ContributeSheet.vue';
import ScoreTrendChart from '@/components/ScoreTrendChart.vue';
import ShareAppSheet from '@/components/ShareAppSheet.vue';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const regionTab = ref<'A' | 'B'>('A');
const showTimelinePopup = ref(false);
const showContribute = ref(false);
const showShare = ref(false);

const nextEvent = computed(() => {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = store.timeline
    .filter((e) => e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  return upcoming[0] ?? store.timeline[0] ?? null;
});

const daysLeft = computed(() => {
  if (!nextEvent.value) return 0;
  const target = Date.parse(`${nextEvent.value.date}T00:00:00+08:00`);
  const diff = Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000));
  return Math.max(0, diff);
});

const filteredNational = computed(() =>
  store.nationalLines
    .filter((l) => l.region === regionTab.value && l.majorCode === '08')
    .sort((a, b) => a.year - b.year)
);

const latestNational = computed(() => {
  const arr = filteredNational.value;
  return arr[arr.length - 1] ?? null;
});

const nationalYears = computed(() => filteredNational.value.map((l) => l.year));
const nationalSeries = computed(() => [
  {
    name: `工学/电子信息(${regionTab.value}区)`,
    data: filteredNational.value.map((l) => l.total),
  },
]);

const hotMajorCards = computed(() =>
  summarizeHotMajors(store.schools, store.allSchoolScoreLines)
);

async function onRefresh() {
  try {
    const res = await store.refreshRemote(true);
    showToast(res.updated ? `已更新 ${res.downloadedCount} 个文件` : '已是最新数据');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '更新失败，使用本地缓存');
  }
}
</script>

<template>
  <van-pull-refresh :model-value="store.syncing" @refresh="onRefresh">
    <div class="page-container">
      <!-- Hero Countdown Card -->
      <div class="vibrant-card hero-card">
        <div class="hero-header">
          <div>
            <div class="app-badge">计研雷达 · CS Kaoyan Radar</div>
            <h1 class="hero-title">{{ nextEvent ? nextEvent.title : '2027 计算机考研' }}</h1>
          </div>
          <div class="hero-btns">
            <button class="refresh-btn" title="分享软件" @click="showShare = true">
              <van-icon name="share-o" size="18" />
            </button>
            <button class="refresh-btn" :disabled="store.syncing" title="同步数据" @click="onRefresh">
              <van-icon name="replay" :class="{ spinning: store.syncing }" size="18" />
            </button>
          </div>
        </div>

        <div class="countdown-row">
          <div class="countdown-num">{{ daysLeft }}<span class="countdown-unit">天</span></div>
          <div class="countdown-meta">
            <div v-if="nextEvent">{{ nextEvent.date }} <span v-if="nextEvent.estimated" class="est-tag">预计</span></div>
            <div class="countdown-note" @click="showTimelinePopup = true">查看全部备考日程 →</div>
          </div>
        </div>

        <div class="freshness-bar">
          <span>{{ store.freshness.label }}</span>
          <span v-if="store.freshness.isStale" class="warn-pill">已超30天未更新</span>
          <span v-else-if="store.freshness.missingCurrentYearInSeason" class="warn-pill">今年分数线尚未收录</span>
          <span v-else class="ok-pill">{{ store.manifest?.datasetVersion ?? '本地快照' }}</span>
        </div>
      </div>

      <!-- Quick Action Grid -->
      <div class="quick-grid">
        <div class="vibrant-card quick-item g-purple" @click="router.push('/schools')">
          <van-icon name="search" size="22" />
          <div class="q-title">院校库</div>
          <div class="q-sub">{{ store.schools.length }} 所公办高校</div>
        </div>
        <div class="vibrant-card quick-item g-hot" @click="router.push('/majors')">
          <van-icon name="fire-o" size="22" />
          <div class="q-title">热门专业榜</div>
          <div class="q-sub">8 大 IT/泛工科方向</div>
        </div>
        <div class="vibrant-card quick-item g-prov" @click="router.push('/provinces')">
          <van-icon name="location-o" size="22" />
          <div class="q-title">省份地图</div>
          <div class="q-sub">按 31 省市浏览</div>
        </div>
        <div class="vibrant-card quick-item g-blue" @click="router.push('/recommend')">
          <van-icon name="aim" size="22" />
          <div class="q-title">冲稳保推荐</div>
          <div class="q-sub">智能估分 & 雷达</div>
        </div>
        <div class="vibrant-card quick-item g-green" @click="router.push('/compare')">
          <van-icon name="chart-trending-o" size="22" />
          <div class="q-title">多校对比</div>
          <div class="q-sub">已选 {{ store.compareIds.length }}/4</div>
        </div>
        <div class="vibrant-card quick-item g-pink" @click="showContribute = true">
          <van-icon name="edit" size="22" />
          <div class="q-title">贡献与纠错</div>
          <div class="q-sub">补分数线 / 报 408 变动</div>
        </div>
      </div>

      <!-- Hot Majors Horizontal Strip -->
      <div class="surface-card majors-strip-card">
        <div class="section-head" style="margin-bottom: 10px">
          <div>
            <div class="section-title">热门专业方向速览</div>
            <div class="section-sub">计算机细分 + 通信/控制泛工科均分与热度</div>
          </div>
          <button class="more-link" @click="router.push('/majors')">全部 8 方向 →</button>
        </div>
        <div class="majors-scroll">
          <div
            v-for="m in hotMajorCards"
            :key="m.meta.code"
            class="major-mini"
            :style="{ background: m.meta.gradient }"
            @click="router.push({ path: '/majors', query: { code: m.meta.code } })"
          >
            <div class="mm-code">{{ m.meta.code }}</div>
            <div class="mm-name">{{ m.meta.shortName }}</div>
            <div class="mm-meta">{{ m.schoolCount }}校 · 均{{ m.avgScore ?? '-' }}分</div>
          </div>
        </div>
      </div>

      <!-- National Line Card -->
      <div class="surface-card national-card">
        <div class="section-head">
          <div>
            <div class="section-title">工学 / 电子信息国家线</div>
            <div class="section-sub">08 工学学硕 & 0854 电子信息专硕</div>
          </div>
          <div class="seg-tabs">
            <button class="glass-chip" :class="{ active: regionTab === 'A' }" @click="regionTab = 'A'">A区</button>
            <button class="glass-chip" :class="{ active: regionTab === 'B' }" @click="regionTab = 'B'">B区</button>
          </div>
        </div>

        <div v-if="latestNational" class="nat-highlight">
          <div class="nat-stat">
            <div class="nat-lbl">{{ latestNational.year }} 总分线</div>
            <div class="nat-val">{{ latestNational.total }}</div>
          </div>
          <div class="nat-stat">
            <div class="nat-lbl">单科(满分=100)</div>
            <div class="nat-val">{{ latestNational.politics ?? '-' }}</div>
          </div>
          <div class="nat-stat">
            <div class="nat-lbl">单科(满分&gt;100)</div>
            <div class="nat-val">{{ latestNational.subject1 ?? '-' }}</div>
          </div>
        </div>

        <ScoreTrendChart
          v-if="nationalYears.length > 0"
          :years="nationalYears"
          :series="nationalSeries"
          height="190px"
        />
      </div>

      <!-- Tiaoji Entry Banner -->
      <div class="vibrant-card tiaoji-banner" @click="router.push('/tiaoji')">
        <div>
          <div class="tj-title">各校计算机调剂公告直达</div>
          <div class="tj-desc">汇总研招公开栏目通知，避免爬需登录的调剂系统，点击前往官网核实</div>
        </div>
        <van-icon name="arrow" size="20" color="#fff" />
      </div>
    </div>

    <van-popup v-model:show="showTimelinePopup" position="bottom" round :style="{ padding: '18px', maxHeight: '70vh' }">
      <div class="popup-title">考研关键日程</div>
      <div class="tl-list">
        <div v-for="ev in store.timeline" :key="ev.id" class="tl-item">
          <div class="tl-date">
            {{ ev.date }}
            <span v-if="ev.estimated" class="badge-unverified">预计</span>
          </div>
          <div class="tl-title">{{ ev.title }}</div>
          <div class="tl-note">{{ ev.note }}</div>
        </div>
      </div>
    </van-popup>

    <ContributeSheet v-model:show="showContribute" />
    <ShareAppSheet v-model:show="showShare" />
  </van-pull-refresh>
</template>

<style scoped>
.hero-card {
  background: var(--grad-hero);
  color: #fff;
  padding: 18px;
  margin-bottom: 14px;
}
.hero-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.app-badge {
  font-size: 11px;
  font-weight: 700;
  opacity: 0.88;
  letter-spacing: 0.5px;
}
.hero-title {
  margin: 6px 0 0;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.3;
}
.hero-btns {
  display: flex;
  gap: 8px;
}
.refresh-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.spinning {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.countdown-row {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  margin-top: 14px;
}
.countdown-num {
  font-size: 44px;
  font-weight: 900;
  line-height: 1;
}
.countdown-unit {
  font-size: 16px;
  font-weight: 600;
  margin-left: 4px;
}
.countdown-meta {
  font-size: 13px;
  opacity: 0.94;
}
.est-tag {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.24);
  font-size: 11px;
}
.countdown-note {
  margin-top: 4px;
  text-decoration: underline;
  cursor: pointer;
  font-weight: 600;
}
.freshness-bar {
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.22);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}
.ok-pill,
.warn-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.ok-pill {
  background: rgba(255, 255, 255, 0.22);
}
.warn-pill {
  background: rgba(245, 158, 11, 0.9);
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-bottom: 14px;
}
.quick-item {
  padding: 14px;
  color: #fff;
  cursor: pointer;
}
.g-purple {
  background: var(--grad-985);
}
.g-blue {
  background: var(--grad-211);
}
.g-green {
  background: var(--grad-selfline);
}
.g-orange {
  background: var(--grad-double);
}
.g-prov {
  background: var(--grad-provincial);
}
.g-pink {
  background: var(--grad-tier1);
}
.g-hot {
  background: linear-gradient(135deg, #ec4899 0%, #f97316 100%);
}
.majors-strip-card {
  margin-bottom: 14px;
}
.more-link {
  border: none;
  background: transparent;
  color: var(--accent-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.majors-scroll {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;
}
.majors-scroll::-webkit-scrollbar {
  display: none;
}
.major-mini {
  flex: 0 0 124px;
  padding: 10px;
  border-radius: 14px;
  color: #fff;
  cursor: pointer;
}
.mm-code {
  font-size: 10px;
  opacity: 0.88;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}
.mm-name {
  font-size: 14px;
  font-weight: 800;
  margin-top: 3px;
}
.mm-meta {
  font-size: 11px;
  opacity: 0.92;
  margin-top: 4px;
}
.q-title {
  font-size: 15px;
  font-weight: 800;
  margin-top: 8px;
}
.q-sub {
  font-size: 12px;
  opacity: 0.88;
  margin-top: 2px;
}

.national-card {
  margin-bottom: 14px;
}
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.section-title {
  font-size: 16px;
  font-weight: 800;
}
.section-sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.seg-tabs {
  display: flex;
  gap: 6px;
}
.nat-highlight {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}
.nat-stat {
  background: var(--bg-glass-chip);
  border-radius: 14px;
  padding: 10px 8px;
  text-align: center;
}
.nat-lbl {
  font-size: 11px;
  color: var(--text-secondary);
}
.nat-val {
  font-size: 20px;
  font-weight: 800;
  color: var(--accent-primary);
  margin-top: 4px;
}

.tiaoji-banner {
  background: var(--grad-211);
  color: #fff;
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}
.tj-title {
  font-size: 15px;
  font-weight: 800;
}
.tj-desc {
  font-size: 12px;
  opacity: 0.9;
  margin-top: 4px;
  line-height: 1.4;
}

.popup-title {
  font-size: 17px;
  font-weight: 800;
  margin-bottom: 12px;
}
.tl-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tl-item {
  padding: 12px;
  border-radius: 14px;
  background: var(--bg-glass-chip);
}
.tl-date {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-primary);
  display: flex;
  align-items: center;
  gap: 6px;
}
.tl-title {
  font-size: 14px;
  font-weight: 700;
  margin-top: 4px;
}
.tl-note {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 3px;
}
</style>
