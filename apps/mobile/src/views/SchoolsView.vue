<script setup lang="ts">
import {
  effectiveExamType,
  getHotMajorByCode,
  HOT_MAJORS,
  matchMajorCode,
  type SchoolType,
} from '@cs-kaoyan-radar/shared';
import { pinyin } from 'pinyin-pro';
import { showToast } from 'vant';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import SchoolCard from '@/components/SchoolCard.vue';
import SkeletonCards from '@/components/SkeletonCards.vue';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const route = useRoute();

const query = ref('');
const searchFocused = ref(false);
const regionFilter = ref<'ALL' | 'A' | 'B'>('ALL');
const tagFilter = ref<
  'ALL' | '985' | '211' | '双一流' | '自划线' | '省重点' | '行业特色' | '公办双非'
>('ALL');
const provinceFilter = ref<string>(
  typeof route.query.province === 'string' && route.query.province ? route.query.province : 'ALL'
);
const majorFilter = ref<string>(
  typeof route.query.major === 'string' && route.query.major ? route.query.major : 'ALL'
);
const typeFilter = ref<'ALL' | SchoolType>('ALL');
const degreeFilter = ref<'ALL' | 'academic' | 'professional'>('ALL');
const examFilter = ref<'ALL' | '408' | '自命题' | 'unknown'>('ALL');
const ratingFilter = ref<
  'ALL' | 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+及以上' | '无评级'
>('ALL');

const showProvincePopup = ref(false);
const showMajorPopup = ref(false);
const showTypePopup = ref(false);
const showRatingPopup = ref(false);

const visibleCount = ref(30);
const listLoading = ref(false);

watch(
  () => route.query.province,
  (val) => {
    if (typeof val === 'string' && val) {
      provinceFilter.value = val;
    }
  }
);

watch(
  () => route.query.major,
  (val) => {
    if (typeof val === 'string' && val) {
      majorFilter.value = val;
    }
  }
);

const activeMajorLabel = computed(() => {
  if (majorFilter.value === 'ALL') return '热门专业 ▾';
  const meta = getHotMajorByCode(majorFilter.value);
  return `${meta?.shortName ?? majorFilter.value} ▾`;
});

const availableProvinces = computed(() => {
  const counts = new Map<string, number>();
  for (const s of store.schools) {
    counts.set(s.province, (counts.get(s.province) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));
});

const SCHOOL_TYPES: Array<'ALL' | SchoolType> = [
  'ALL',
  '综合',
  '理工',
  '师范',
  '财经',
  '医药',
  '农林',
  '政法',
  '语言',
  '民族',
  '其他',
];

const RATING_OPTIONS: Array<
  'ALL' | 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+及以上' | '无评级'
> = ['ALL', 'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+及以上', '无评级'];

const C_PLUS_OR_ABOVE = new Set(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+']);

const pinyinIndex = computed(() => {
  const idx = new Map<string, string>();
  for (const s of store.schools) {
    const full = pinyin(s.name, { toneType: 'none', type: 'array' }).join('').toLowerCase();
    const initials = pinyin(s.name, { pattern: 'first', toneType: 'none', type: 'array' })
      .join('')
      .toLowerCase();
    idx.set(s.id, `${s.name.toLowerCase()} ${s.province} ${s.city} ${full} ${initials}`);
  }
  return idx;
});

const filteredSchools = computed(() => {
  const q = query.value.trim().toLowerCase();
  return store.schools.filter((s) => {
    if (q) {
      const hay = pinyinIndex.value.get(s.id) ?? s.name.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (provinceFilter.value !== 'ALL' && s.province !== provinceFilter.value) return false;
    if (regionFilter.value !== 'ALL' && s.region !== regionFilter.value) return false;
    if (typeFilter.value !== 'ALL' && s.schoolType !== typeFilter.value) return false;

    if (tagFilter.value === '自划线' && !s.selfLine) return false;
    else if (tagFilter.value === '省重点' && !s.labels?.includes('省重点')) return false;
    else if (tagFilter.value === '行业特色' && !s.labels?.includes('行业特色')) return false;
    else if (
      tagFilter.value === '公办双非' &&
      (s.tags.includes('985') || s.tags.includes('211') || s.tags.includes('双一流'))
    ) {
      return false;
    } else if (
      (tagFilter.value === '985' || tagFilter.value === '211' || tagFilter.value === '双一流') &&
      !s.tags.includes(tagFilter.value)
    ) {
      return false;
    }

    if (ratingFilter.value === '无评级') {
      if (s.csRating) return false;
    } else if (ratingFilter.value === 'C+及以上') {
      if (!s.csRating || !C_PLUS_OR_ABOVE.has(s.csRating)) return false;
    } else if (ratingFilter.value !== 'ALL' && s.csRating !== ratingFilter.value) {
      return false;
    }

    const lines = store.scoresBySchool[s.id] ?? [];
    if (majorFilter.value !== 'ALL') {
      if (!lines.some((l) => matchMajorCode(l.majorCode, majorFilter.value))) {
        return false;
      }
    }
    if (degreeFilter.value !== 'ALL') {
      if (lines.length > 0 && !lines.some((l) => l.degreeType === degreeFilter.value)) {
        return false;
      }
    }
    if (examFilter.value !== 'ALL') {
      if (effectiveExamType(s, lines) !== examFilter.value) {
        return false;
      }
    }
    return true;
  });
});

watch(filteredSchools, () => {
  visibleCount.value = 30;
});

const displayedSchools = computed(() => filteredSchools.value.slice(0, visibleCount.value));
const listFinished = computed(() => visibleCount.value >= filteredSchools.value.length);

function onLoadMore() {
  visibleCount.value = Math.min(filteredSchools.value.length, visibleCount.value + 30);
  listLoading.value = false;
}

const showSuggestPanel = computed(() => searchFocused.value && query.value.trim() === '');

function onSearchSubmit() {
  if (query.value.trim()) {
    store.addSearchHistory(query.value.trim());
  }
  searchFocused.value = false;
}

function onBlurSearch() {
  setTimeout(() => {
    searchFocused.value = false;
  }, 180);
}

function applyHistoryTerm(term: string) {
  query.value = term;
  store.addSearchHistory(term);
  searchFocused.value = false;
}

function openSchool(id: string) {
  if (query.value.trim()) {
    store.addSearchHistory(query.value.trim());
  }
  router.push(`/schools/${id}`);
}

function resetFilters() {
  query.value = '';
  regionFilter.value = 'ALL';
  tagFilter.value = 'ALL';
  provinceFilter.value = 'ALL';
  majorFilter.value = 'ALL';
  typeFilter.value = 'ALL';
  degreeFilter.value = 'ALL';
  examFilter.value = 'ALL';
  ratingFilter.value = 'ALL';
  if (route.query.province || route.query.major) {
    router.replace({ path: '/schools' });
  }
}

async function onToggleCompare(id: string) {
  const res = await store.toggleCompare(id);
  if (res === 'full') showToast('最多对比 4 所院校');
  else if (res === 'added') showToast('已加入对比');
  else showToast('已移出对比');
}
</script>

<template>
  <div class="page-container">
    <div class="search-header">
      <div class="search-top-row">
        <van-search
          v-model="query"
          shape="round"
          background="transparent"
          placeholder="搜索学校名、城市或拼音首字母（如 hdu / qhdx）"
          style="flex: 1; padding-right: 4px"
          @focus="searchFocused = true"
          @blur="onBlurSearch"
          @search="onSearchSubmit"
        />
        <button class="prov-nav-btn" @click="router.push('/provinces')">
          <van-icon name="location-o" size="14" />
          <span>按省份</span>
        </button>
      </div>

      <div class="filter-scroll">
        <button
          v-for="item in ([
            'ALL',
            '985',
            '211',
            '双一流',
            '自划线',
            '省重点',
            '行业特色',
            '公办双非',
          ] as const)"
          :key="item"
          class="glass-chip"
          :class="{ active: tagFilter === item }"
          @click="tagFilter = item"
        >
          {{ item === 'ALL' ? '全部层次' : item }}
        </button>
      </div>

      <div class="filter-scroll">
        <button
          class="glass-chip"
          :class="{ active: majorFilter !== 'ALL' }"
          @click="showMajorPopup = true"
        >
          {{ activeMajorLabel }}
        </button>

        <button
          class="glass-chip"
          :class="{ active: provinceFilter !== 'ALL' }"
          @click="showProvincePopup = true"
        >
          {{ provinceFilter === 'ALL' ? '全部省份 ▾' : provinceFilter + ' ▾' }}
        </button>

        <button
          class="glass-chip"
          :class="{ active: typeFilter !== 'ALL' }"
          @click="showTypePopup = true"
        >
          {{ typeFilter === 'ALL' ? '院校类型 ▾' : typeFilter + ' ▾' }}
        </button>

        <button
          class="glass-chip"
          :class="{ active: ratingFilter !== 'ALL' }"
          @click="showRatingPopup = true"
        >
          {{ ratingFilter === 'ALL' ? '学科评估 ▾' : '评估 ' + ratingFilter + ' ▾' }}
        </button>

        <button
          v-for="ex in (['ALL', '408', '自命题', 'unknown'] as const)"
          :key="'ex-' + ex"
          class="glass-chip"
          :class="{ active: examFilter === ex }"
          @click="examFilter = ex"
        >
          {{ ex === 'ALL' ? '科目不限' : ex === 'unknown' ? '待查目录' : ex }}
        </button>

        <button
          v-for="r in (['ALL', 'A', 'B'] as const)"
          :key="'r-' + r"
          class="glass-chip"
          :class="{ active: regionFilter === r }"
          @click="regionFilter = r"
        >
          {{ r === 'ALL' ? 'A/B区' : r + '区' }}
        </button>

        <button
          v-for="d in (['ALL', 'academic', 'professional'] as const)"
          :key="'d-' + d"
          class="glass-chip"
          :class="{ active: degreeFilter === d }"
          @click="degreeFilter = d"
        >
          {{ d === 'ALL' ? '学/专硕' : d === 'academic' ? '学硕' : '专硕' }}
        </button>
      </div>
    </div>

    <!-- Search History & Hot Schools Panel -->
    <div v-if="showSuggestPanel" class="surface-card suggest-panel">
      <div v-if="store.searchHistory.length > 0" class="sug-section">
        <div class="sug-head">
          <span>搜索历史</span>
          <button class="sug-clear" @mousedown.prevent="store.clearSearchHistory()">清空</button>
        </div>
        <div class="sug-chips">
          <button
            v-for="term in store.searchHistory"
            :key="term"
            class="glass-chip"
            @mousedown.prevent="applyHistoryTerm(term)"
          >
            {{ term }}
          </button>
        </div>
      </div>

      <div class="sug-section">
        <div class="sug-head">
          <span>热门高关注院校</span>
          <span class="sug-note">按学科评估与收录明细排序</span>
        </div>
        <div class="sug-chips">
          <button
            v-for="hs in store.hotSchools"
            :key="hs.id"
            class="glass-chip hot-chip"
            @mousedown.prevent="openSchool(hs.id)"
          >
            {{ hs.name }}
            <span v-if="hs.csRating" class="hot-rate">{{ hs.csRating }}</span>
          </button>
        </div>
      </div>
    </div>

    <div class="result-bar">
      <span>共找到 {{ filteredSchools.length }} 所院校</span>
      <button
        v-if="
          provinceFilter !== 'ALL' ||
          majorFilter !== 'ALL' ||
          tagFilter !== 'ALL' ||
          typeFilter !== 'ALL' ||
          ratingFilter !== 'ALL' ||
          examFilter !== 'ALL' ||
          regionFilter !== 'ALL' ||
          degreeFilter !== 'ALL' ||
          query
        "
        class="reset-link"
        @click="resetFilters"
      >
        重置筛选
      </button>
    </div>

    <SkeletonCards v-if="store.loading" />

    <EmptyIllustration
      v-else-if="filteredSchools.length === 0"
      type="telescope"
      title="没有匹配的院校"
      description="换个关键词或放宽筛选条件再试试吧"
    />

    <van-list
      v-else
      v-model:loading="listLoading"
      :finished="listFinished"
      finished-text="已展示全部匹配院校"
      :offset="120"
      @load="onLoadMore"
    >
      <div class="card-list">
        <SchoolCard
          v-for="s in displayedSchools"
          :key="s.id"
          :school="s"
          :lines="store.scoresBySchool[s.id] ?? []"
          :preferred-major-code="majorFilter"
          :is-fav="store.isFavorite(s.id)"
          :in-compare="store.isInCompare(s.id)"
          @open="openSchool"
          @toggle-fav="(id) => store.toggleFavorite(id)"
          @toggle-compare="onToggleCompare"
        />
      </div>
    </van-list>

    <!-- Hot Major Picker Popup -->
    <van-popup v-model:show="showMajorPopup" position="bottom" round :style="{ padding: '16px', maxHeight: '72vh', overflowY: 'auto' }">
      <div class="pop-title">选择热门专业方向</div>
      <div class="pop-grid">
        <button
          class="glass-chip"
          :class="{ active: majorFilter === 'ALL' }"
          @click="majorFilter = 'ALL'; showMajorPopup = false"
        >
          全部专业
        </button>
        <button
          v-for="m in HOT_MAJORS"
          :key="m.code"
          class="glass-chip"
          :class="{ active: majorFilter === m.code }"
          @click="majorFilter = m.code; showMajorPopup = false"
        >
          {{ m.code }} {{ m.shortName }}
        </button>
      </div>
    </van-popup>

    <!-- Province Picker Popup -->
    <van-popup v-model:show="showProvincePopup" position="bottom" round :style="{ padding: '16px', maxHeight: '72vh', overflowY: 'auto' }">
      <div class="pop-title">选择省份 / 直辖市</div>
      <div class="pop-grid">
        <button
          class="glass-chip"
          :class="{ active: provinceFilter === 'ALL' }"
          @click="provinceFilter = 'ALL'; showProvincePopup = false"
        >
          全部 ({{ store.schools.length }})
        </button>
        <button
          v-for="p in availableProvinces"
          :key="p.name"
          class="glass-chip"
          :class="{ active: provinceFilter === p.name }"
          @click="provinceFilter = p.name; showProvincePopup = false"
        >
          {{ p.name }} ({{ p.count }})
        </button>
      </div>
    </van-popup>

    <!-- School Type Picker Popup -->
    <van-popup v-model:show="showTypePopup" position="bottom" round :style="{ padding: '16px' }">
      <div class="pop-title">选择院校类型</div>
      <div class="pop-grid">
        <button
          v-for="tp in SCHOOL_TYPES"
          :key="tp"
          class="glass-chip"
          :class="{ active: typeFilter === tp }"
          @click="typeFilter = tp; showTypePopup = false"
        >
          {{ tp === 'ALL' ? '全部类型' : tp + '类' }}
        </button>
      </div>
    </van-popup>

    <!-- Rating Picker Popup -->
    <van-popup v-model:show="showRatingPopup" position="bottom" round :style="{ padding: '16px' }">
      <div class="pop-title">选择计算机学科评估等级</div>
      <div class="pop-grid">
        <button
          v-for="rt in RATING_OPTIONS"
          :key="rt"
          class="glass-chip"
          :class="{ active: ratingFilter === rt }"
          @click="ratingFilter = rt; showRatingPopup = false"
        >
          {{ rt === 'ALL' ? '不限等级' : rt }}
        </button>
      </div>
    </van-popup>
  </div>
</template>

<style scoped>
.search-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--bg-page);
  padding-bottom: 6px;
}
.search-top-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.prov-nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid var(--border-glass);
  background: var(--grad-provincial);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
  cursor: pointer;
}
.filter-scroll {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 4px 2px 5px;
  scrollbar-width: none;
}
.filter-scroll::-webkit-scrollbar {
  display: none;
}
.glass-chip {
  flex-shrink: 0;
}
.suggest-panel {
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sug-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 8px;
}
.sug-clear {
  border: none;
  background: transparent;
  color: var(--accent-primary);
  font-size: 12px;
  cursor: pointer;
}
.sug-note {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}
.sug-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.hot-rate {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 6px;
  background: var(--accent-primary);
  color: #fff;
}
.result-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--text-secondary);
  margin: 4px 2px 10px;
}
.reset-link {
  border: none;
  background: transparent;
  color: var(--accent-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pop-title {
  font-size: 16px;
  font-weight: 800;
  margin-bottom: 12px;
}
.pop-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
