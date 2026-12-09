<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, LegendComponent]);

export interface TrendSeries {
  name: string;
  data: Array<number | null>;
  color?: string;
}

const props = defineProps<{
  years: number[];
  series: TrendSeries[];
  height?: string;
}>();

const palette = ['#7c3aed', '#ec4899', '#06b6d4', '#f97316'];

const option = computed(() => ({
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(22, 25, 44, 0.9)',
    borderWidth: 0,
    textStyle: { color: '#fff', fontSize: 12 },
  },
  legend: {
    show: props.series.length > 1,
    bottom: 0,
    textStyle: { color: '#8f95b2', fontSize: 11 },
  },
  grid: {
    left: 38,
    right: 16,
    top: 20,
    bottom: props.series.length > 1 ? 36 : 24,
  },
  xAxis: {
    type: 'category',
    data: props.years.map(String),
    axisLine: { lineStyle: { color: 'rgba(148,163,184,0.35)' } },
    axisLabel: { color: '#8f95b2', fontSize: 11 },
  },
  yAxis: {
    type: 'value',
    scale: true,
    splitLine: { lineStyle: { color: 'rgba(148,163,184,0.16)', type: 'dashed' } },
    axisLabel: { color: '#8f95b2', fontSize: 11 },
  },
  series: props.series.map((s, idx) => {
    const color = s.color ?? palette[idx % palette.length];
    return {
      name: s.name,
      type: 'line',
      smooth: true,
      connectNulls: true,
      symbolSize: 8,
      data: s.data,
      itemStyle: { color },
      lineStyle: { width: 3, color },
      areaStyle:
        props.series.length === 1
          ? {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: 'rgba(124, 58, 237, 0.35)' },
                  { offset: 1, color: 'rgba(236, 72, 153, 0.02)' },
                ],
              },
            }
          : undefined,
    };
  }),
}));
</script>

<template>
  <div class="chart-wrap" :style="{ height: height ?? '220px' }">
    <v-chart :option="option" autoresize />
  </div>
</template>

<style scoped>
.chart-wrap {
  width: 100%;
}
</style>
