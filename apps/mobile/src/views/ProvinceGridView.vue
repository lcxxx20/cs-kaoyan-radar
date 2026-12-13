<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();

interface ProvinceTile {
  name: string;
  short: string;
  row: number;
  col: number;
  region: 'A' | 'B';
}

const PROVINCE_TILES: ProvinceTile[] = [
  { name: '黑龙江', short: '黑', row: 0, col: 7, region: 'A' },
  { name: '新疆', short: '新', row: 1, col: 1, region: 'B' },
  { name: '内蒙古', short: '蒙', row: 1, col: 4, region: 'B' },
  { name: '吉林', short: '吉', row: 1, col: 7, region: 'A' },
  { name: '甘肃', short: '甘', row: 2, col: 2, region: 'B' },
  { name: '宁夏', short: '宁', row: 2, col: 3, region: 'B' },
  { name: '山西', short: '晋', row: 2, col: 4, region: 'A' },
  { name: '河北', short: '冀', row: 2, col: 5, region: 'A' },
  { name: '北京', short: '京', row: 2, col: 6, region: 'A' },
  { name: '辽宁', short: '辽', row: 2, col: 7, region: 'A' },
  { name: '青海', short: '青', row: 3, col: 1, region: 'B' },
  { name: '陕西', short: '陕', row: 3, col: 3, region: 'A' },
  { name: '河南', short: '豫', row: 3, col: 4, region: 'A' },
  { name: '山东', short: '鲁', row: 3, col: 5, region: 'A' },
  { name: '天津', short: '津', row: 3, col: 6, region: 'A' },
  { name: '西藏', short: '藏', row: 4, col: 1, region: 'B' },
  { name: '四川', short: '川', row: 4, col: 2, region: 'A' },
  { name: '重庆', short: '渝', row: 4, col: 3, region: 'A' },
  { name: '湖北', short: '鄂', row: 4, col: 4, region: 'A' },
  { name: '安徽', short: '皖', row: 4, col: 5, region: 'A' },
  { name: '江苏', short: '苏', row: 4, col: 6, region: 'A' },
  { name: '云南', short: '云', row: 5, col: 2, region: 'B' },
  { name: '贵州', short: '贵', row: 5, col: 3, region: 'B' },
  { name: '湖南', short: '湘', row: 5, col: 4, region: 'A' },
  { name: '江西', short: '赣', row: 5, col: 5, region: 'A' },
  { name: '浙江', short: '浙', row: 5, col: 6, region: 'A' },
  { name: '上海', short: '沪', row: 5, col: 7, region: 'A' },
  { name: '广西', short: '桂', row: 6, col: 3, region: 'B' },
  { name: '广东', short: '粤', row: 6, col: 4, region: 'A' },
  { name: '福建', short: '闽', row: 6, col: 5, region: 'A' },
  { name: '海南', short: '琼', row: 7, col: 4, region: 'B' },
];

const countByProvince = computed(() => {
  const map = new Map<string, number>();
  for (const s of store.schools) {
    map.set(s.province, (map.get(s.province) ?? 0) + 1);
  }
  return map;
});

const maxCount = computed(() => {
  let m = 1;
  for (const v of countByProvince.value.values()) {
    if (v > m) m = v;
  }
  return m;
});

const tilesWithStats = computed(() =>
  PROVINCE_TILES.map((t) => {
    const count = countByProvince.value.get(t.name) ?? 0;
    const ratio = Math.min(1, count / Math.max(4, maxCount.value * 0.65));
    const alpha = (0.42 + ratio * 0.58).toFixed(2);
    const background =
      t.region === 'A'
        ? `linear-gradient(135deg, rgba(124, 58, 237, ${alpha}), rgba(236, 72, 153, ${alpha}))`
        : `linear-gradient(135deg, rgba(16, 185, 129, ${alpha}), rgba(6, 182, 212, ${alpha}))`;

    return {
      ...t,
      count,
      style: {
        gridRow: t.row + 1,
        gridColumn: t.col + 1,
        background,
      },
    };
  })
);

const sortedProvinces = computed(() =>
  [...tilesWithStats.value].sort((a, b) => b.count - a.count)
);

function goProvince(province: string) {
  router.push({ path: '/schools', query: { province } });
}
</script>

<template>
  <div class="prov-page">
    <van-nav-bar
      title="按省份浏览院校"
      left-arrow
      fixed
      placeholder
      @click-left="router.back()"
    />

    <div class="page-container" style="padding-top: 12px">
      <div class="surface-card map-card">
        <div class="map-head">
          <div>
            <div class="card-title">全国 31 省市计算机考研院校分布</div>
            <div class="card-sub">共 {{ store.schools.length }} 所公办高校 · 点击方块进入对应省份</div>
          </div>
          <div class="legend-row">
            <span class="leg-dot a"></span><span>A区</span>
            <span class="leg-dot b"></span><span>B区</span>
          </div>
        </div>

        <div class="tile-grid">
          <button
            v-for="tile in tilesWithStats"
            :key="tile.name"
            class="prov-tile"
            :style="tile.style"
            @click="goProvince(tile.name)"
          >
            <span class="tile-short">{{ tile.short }}</span>
            <span class="tile-cnt">{{ tile.count }}</span>
          </button>
        </div>
      </div>

      <div class="surface-card list-card">
        <div class="card-title" style="margin-bottom: 10px">各省院校数量排行</div>
        <div class="prov-list">
          <div
            v-for="p in sortedProvinces"
            :key="p.name"
            class="prov-row"
            @click="goProvince(p.name)"
          >
            <div class="prov-left">
              <span class="region-pill" :class="p.region">{{ p.region }}区</span>
              <span class="prov-name">{{ p.name }}</span>
            </div>
            <div class="prov-right">
              <span class="prov-num">{{ p.count }} 所</span>
              <van-icon name="arrow" color="var(--text-muted)" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map-card {
  margin-bottom: 14px;
}
.map-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 12px;
}
.card-title {
  font-size: 15px;
  font-weight: 800;
}
.card-sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.legend-row {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-secondary);
  flex-shrink: 0;
}
.leg-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}
.leg-dot.a {
  background: var(--grad-985);
}
.leg-dot.b {
  background: var(--grad-selfline);
}
.tile-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  grid-template-rows: repeat(8, 38px);
  gap: 4px;
}
.prov-tile {
  border: none;
  border-radius: 8px;
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2px;
  cursor: pointer;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.12);
  transition: transform 0.14s ease;
}
.prov-tile:active {
  transform: scale(0.92);
}
.tile-short {
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
}
.tile-cnt {
  font-size: 10px;
  opacity: 0.92;
  line-height: 1;
  margin-top: 2px;
}
.prov-list {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}
.prov-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 9px 10px;
  border-radius: 12px;
  background: var(--bg-glass-chip);
  cursor: pointer;
}
.prov-left {
  display: flex;
  align-items: center;
  gap: 6px;
}
.region-pill {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 6px;
  color: #fff;
}
.region-pill.A {
  background: #7c3aed;
}
.region-pill.B {
  background: #10b981;
}
.prov-name {
  font-size: 13px;
  font-weight: 700;
}
.prov-right {
  display: flex;
  align-items: center;
  gap: 4px;
}
.prov-num {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-primary);
}
</style>
