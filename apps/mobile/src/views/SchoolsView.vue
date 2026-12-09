<script setup lang="ts">
import { pinyin } from 'pinyin-pro';
import { showToast } from 'vant';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import SchoolCard from '@/components/SchoolCard.vue';
import SkeletonCards from '@/components/SkeletonCards.vue';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();

const query = ref('');
const regionFilter = ref<'ALL' | 'A' | 'B'>('ALL');
const tagFilter = ref<'ALL' | '985' | '211' | '双一流' | '自划线'>('ALL');
const degreeFilter = ref<'ALL' | 'academic' | 'professional'>('ALL');
const examFilter = ref<'ALL' | '408' | '自命题'>('ALL');
const ratingFilter = ref<'ALL' | 'A+' | 'A' | 'A-' | 'B+'>('ALL');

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
    if (regionFilter.value !== 'ALL' && s.region !== regionFilter.value) return false;
    if (tagFilter.value === '自划线' && !s.selfLine) return false;
    if (
      tagFilter.value !== 'ALL' &&
      tagFilter.value !== '自划线' &&
      !s.tags.includes(tagFilter.value)
    ) {
      return false;
    }
    if (ratingFilter.value !== 'ALL' && s.csRating !== ratingFilter.value) return false;

    const lines = store.scoresBySchool[s.id] ?? [];
    if (degreeFilter.value !== 'ALL') {
      if (lines.length > 0 && !lines.some((l) => l.degreeType === degreeFilter.value)) {
        return false;
      }
    }
    if (examFilter.value !== 'ALL') {
      if (lines.length === 0 || !lines.some((l) => l.examType === examFilter.value)) {
        return false;
      }
    }
    return true;
  });
});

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
      <van-search
        v-model="query"
        shape="round"
        background="transparent"
        placeholder="搜索学校名、城市或拼音首字母（如 tsinghua / qhdx）"
      />

      <div class="filter-scroll">
        <button
          v-for="item in (['ALL', '985', '211', '双一流', '自划线'] as const)"
          :key="item"
          class="glass-chip"
          :class="{ active: tagFilter === item }"
          @click="tagFilter = item"
        >
          {{ item === 'ALL' ? '全部层次' : item }}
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
          {{ d === 'ALL' ? '学硕/专硕' : d === 'academic' ? '学硕' : '专硕' }}
        </button>

        <button
          v-for="ex in (['ALL', '408', '自命题'] as const)"
          :key="'ex-' + ex"
          class="glass-chip"
          :class="{ active: examFilter === ex }"
          @click="examFilter = ex"
        >
          {{ ex === 'ALL' ? '科目不限' : ex }}
        </button>

        <button
          v-for="rt in (['ALL', 'A+', 'A', 'A-', 'B+'] as const)"
          :key="'rt-' + rt"
          class="glass-chip"
          :class="{ active: ratingFilter === rt }"
          @click="ratingFilter = rt"
        >
          {{ rt === 'ALL' ? '评估不限' : '评估 ' + rt }}
        </button>
      </div>
    </div>

    <div class="result-count">共找到 {{ filteredSchools.length }} 所院校</div>

    <SkeletonCards v-if="store.loading" />

    <EmptyIllustration
      v-else-if="filteredSchools.length === 0"
      type="telescope"
      title="没有匹配的院校"
      description="换个关键词或放宽筛选条件再试试吧"
    />

    <div v-else class="card-list">
      <SchoolCard
        v-for="s in filteredSchools"
        :key="s.id"
        :school="s"
        :lines="store.scoresBySchool[s.id] ?? []"
        :is-fav="store.isFavorite(s.id)"
        :in-compare="store.isInCompare(s.id)"
        @open="(id) => router.push(`/schools/${id}`)"
        @toggle-fav="(id) => store.toggleFavorite(id)"
        @toggle-compare="onToggleCompare"
      />
    </div>
  </div>
</template>

<style scoped>
.search-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--bg-page);
  padding-bottom: 8px;
}
.filter-scroll {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 4px 2px 6px;
  scrollbar-width: none;
}
.filter-scroll::-webkit-scrollbar {
  display: none;
}
.glass-chip {
  flex-shrink: 0;
}
.result-count {
  font-size: 12px;
  color: var(--text-secondary);
  margin: 4px 2px 10px;
}
.card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
