<script setup lang="ts">
import { RadarChart } from 'echarts/charts';
import {
  LegendComponent,
  RadarComponent,
  TooltipComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';

use([CanvasRenderer, RadarChart, RadarComponent, TooltipComponent, LegendComponent]);

export interface RadarScoreTuple {
  politics: number;
  foreign: number;
  subject1: number;
  subject2: number;
  total: number;
}

const props = defineProps<{
  myScores: RadarScoreTuple;
  targetScores: RadarScoreTuple;
  targetLabel: string;
  height?: string;
}>();

const option = computed(() => ({
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(22, 25, 44, 0.9)',
    borderWidth: 0,
    textStyle: { color: '#fff', fontSize: 12 },
  },
  legend: {
    bottom: 0,
    data: ['我的分数', props.targetLabel],
    textStyle: { color: '#8f95b2', fontSize: 11 },
  },
  radar: {
    radius: '64%',
    center: ['50%', '46%'],
    indicator: [
      { name: '政治/100', max: 100 },
      { name: '外语/100', max: 100 },
      { name: '业务一/150', max: 150 },
      { name: '业务二/150', max: 150 },
      { name: '总分/500', max: 500 },
    ],
    axisName: {
      color: '#8f95b2',
      fontSize: 11,
    },
    splitArea: {
      areaStyle: {
        color: ['rgba(124, 58, 237, 0.04)', 'rgba(236, 72, 153, 0.04)'],
      },
    },
    splitLine: {
      lineStyle: { color: 'rgba(148, 163, 184, 0.25)' },
    },
    axisLine: {
      lineStyle: { color: 'rgba(148, 163, 184, 0.25)' },
    },
  },
  series: [
    {
      type: 'radar',
      data: [
        {
          value: [
            props.myScores.politics,
            props.myScores.foreign,
            props.myScores.subject1,
            props.myScores.subject2,
            props.myScores.total,
          ],
          name: '我的分数',
          symbolSize: 6,
          itemStyle: { color: '#7c3aed' },
          lineStyle: { width: 2.5, color: '#7c3aed' },
          areaStyle: { color: 'rgba(124, 58, 237, 0.26)' },
        },
        {
          value: [
            props.targetScores.politics,
            props.targetScores.foreign,
            props.targetScores.subject1,
            props.targetScores.subject2,
            props.targetScores.total,
          ],
          name: props.targetLabel,
          symbolSize: 6,
          itemStyle: { color: '#06b6d4' },
          lineStyle: { width: 2, type: 'dashed', color: '#06b6d4' },
          areaStyle: { color: 'rgba(6, 182, 212, 0.16)' },
        },
      ],
    },
  ],
}));
</script>

<template>
  <div class="radar-wrap" :style="{ height: height ?? '265px' }">
    <v-chart :option="option" autoresize />
  </div>
</template>

<style scoped>
.radar-wrap {
  width: 100%;
}
</style>
