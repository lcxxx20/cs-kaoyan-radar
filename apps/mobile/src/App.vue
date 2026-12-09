<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { useRadarStore } from '@/stores/radar';

const route = useRoute();
const store = useRadarStore();

const showTabbar = computed(() => Boolean(route.meta.tab));
const isDark = computed(() => {
  if (store.themeMode === 'dark') return true;
  if (store.themeMode === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
});

onMounted(() => {
  store.init();
});
</script>

<template>
  <van-config-provider :theme="isDark ? 'dark' : 'light'">
    <router-view v-slot="{ Component }">
      <transition name="fade-slide" mode="out-in">
        <component :is="Component" />
      </transition>
    </router-view>

    <van-tabbar v-if="showTabbar" route fixed placeholder active-color="#7c3aed">
      <van-tabbar-item to="/" icon="wap-home-o">首页</van-tabbar-item>
      <van-tabbar-item to="/schools" icon="apps-o">院校</van-tabbar-item>
      <van-tabbar-item to="/recommend" icon="aim">推荐</van-tabbar-item>
      <van-tabbar-item to="/compare" icon="balance-o" :badge="store.compareIds.length || undefined">
        对比
      </van-tabbar-item>
      <van-tabbar-item to="/mine" icon="user-o">我的</van-tabbar-item>
    </van-tabbar>
  </van-config-provider>
</template>
