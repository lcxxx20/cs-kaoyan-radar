<script setup lang="ts">
import {
  effectiveExamType,
  matchMajorCode,
  schoolLevel,
  type School,
  type ScoreLine,
} from '@cs-kaoyan-radar/shared';
import { computed } from 'vue';

const props = defineProps<{
  school: School;
  lines: ScoreLine[];
  isFav: boolean;
  inCompare: boolean;
  preferredMajorCode?: string;
}>();

const emit = defineEmits<{
  open: [id: string];
  toggleFav: [id: string];
  toggleCompare: [id: string];
}>();

const level = computed(() => schoolLevel(props.school));

const gradientStyle = computed(() => {
  if (level.value === '985') return { background: 'var(--grad-985)' };
  if (props.school.selfLine) return { background: 'var(--grad-selfline)' };
  if (level.value === '211') return { background: 'var(--grad-211)' };
  if (level.value === '双一流') return { background: 'var(--grad-double)' };
  if (level.value === '省重点') return { background: 'var(--grad-provincial)' };
  return { background: 'var(--grad-tier1)' };
});

const examLabel = computed(() => {
  const t = effectiveExamType(props.school, props.lines);
  return t === 'unknown' ? '科目待查目录' : t;
});

const latestLine = computed(() => {
  if (props.lines.length === 0) return null;
  let pool = props.lines;
  if (props.preferredMajorCode && props.preferredMajorCode !== 'ALL') {
    const matched = props.lines.filter((l) => matchMajorCode(l.majorCode, props.preferredMajorCode!));
    if (matched.length > 0) pool = matched;
  }
  return [...pool].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if (a.majorCode === '081200' && b.majorCode !== '081200') return -1;
    if (b.majorCode === '081200' && a.majorCode !== '081200') return 1;
    return 0;
  })[0];
});
</script>

<template>
  <div class="vibrant-card school-card" :style="gradientStyle" @click="emit('open', school.id)">
    <div class="card-top">
      <div>
        <div class="school-name">{{ school.name }}</div>
        <div class="school-loc">
          {{ school.province }} · {{ school.city }} · {{ school.region }}区
        </div>
      </div>
      <div class="card-actions" @click.stop>
        <button class="icon-btn" :aria-label="isFav ? '取消收藏' : '收藏'" @click="emit('toggleFav', school.id)">
          <van-icon :name="isFav ? 'star' : 'star-o'" size="18" />
        </button>
        <button class="icon-btn" :class="{ active: inCompare }" aria-label="加入对比" @click="emit('toggleCompare', school.id)">
          <van-icon :name="inCompare ? 'passed' : 'balance-o'" size="18" />
        </button>
      </div>
    </div>

    <div class="chip-row">
      <span v-for="tag in school.tags" :key="tag" class="chip-on-grad">{{ tag }}</span>
      <span v-if="school.tags.length === 0" class="chip-on-grad">公办本科</span>
      <span v-for="lbl in (school.labels ?? [])" :key="lbl" class="chip-on-grad">{{ lbl }}</span>
      <span v-if="school.schoolType" class="chip-on-grad">{{ school.schoolType }}</span>
      <span v-if="school.selfLine" class="chip-on-grad">自划线</span>
      <span v-if="school.csRating" class="chip-on-grad">学科评估 {{ school.csRating }}</span>
      <span v-if="examLabel" class="chip-on-grad">{{ examLabel }}</span>
    </div>

    <div class="card-bottom">
      <template v-if="latestLine">
        <div class="score-pill">
          <span class="score-yr">{{ latestLine.year }} {{ latestLine.majorName }}</span>
          <span class="score-val">{{ latestLine.total }}分</span>
          <span v-if="latestLine.confidence === 'unverified'" class="unverified-pill">参考值</span>
          <span v-else class="verified-pill">官网实测</span>
        </div>
      </template>
      <template v-else>
        <div class="score-pill muted">暂无数据，欢迎贡献 · 点击查看官网</div>
      </template>
      <span class="arrow-hint">详情 →</span>
    </div>
  </div>
</template>

<style scoped>
.school-card {
  padding: 16px;
  color: #fff;
  cursor: pointer;
}
.card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}
.school-name {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.2px;
}
.school-loc {
  font-size: 12px;
  opacity: 0.88;
  margin-top: 2px;
}
.card-actions {
  display: flex;
  gap: 6px;
}
.icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.icon-btn.active {
  background: #fff;
  color: #7c3aed;
}
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.card-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.22);
}
.score-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
}
.score-pill.muted {
  opacity: 0.85;
}
.score-val {
  font-size: 16px;
  font-weight: 800;
}
.unverified-pill {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.24);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #fff;
  font-size: 10px;
}
.verified-pill {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.85);
  color: #fff;
  font-size: 10px;
}
.arrow-hint {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.9;
}
</style>
