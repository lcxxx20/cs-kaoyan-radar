import { createRouter, createWebHashHistory } from 'vue-router';
import CompareView from '@/views/CompareView.vue';
import HomeView from '@/views/HomeView.vue';
import HotMajorsView from '@/views/HotMajorsView.vue';
import MineView from '@/views/MineView.vue';
import ProvinceGridView from '@/views/ProvinceGridView.vue';
import RecommendView from '@/views/RecommendView.vue';
import SchoolDetailView from '@/views/SchoolDetailView.vue';
import SchoolsView from '@/views/SchoolsView.vue';
import TiaojiView from '@/views/TiaojiView.vue';

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { tab: true } },
    { path: '/schools', name: 'schools', component: SchoolsView, meta: { tab: true } },
    { path: '/majors', name: 'majors', component: HotMajorsView },
    { path: '/provinces', name: 'provinces', component: ProvinceGridView },
    { path: '/schools/:id', name: 'school-detail', component: SchoolDetailView },
    { path: '/recommend', name: 'recommend', component: RecommendView, meta: { tab: true } },
    { path: '/compare', name: 'compare', component: CompareView, meta: { tab: true } },
    { path: '/mine', name: 'mine', component: MineView, meta: { tab: true } },
    { path: '/tiaoji', name: 'tiaoji', component: TiaojiView },
  ],
});
