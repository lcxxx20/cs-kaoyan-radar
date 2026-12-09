<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import { openExternalUrl } from '@/services/updateService';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const keyword = ref('');

const filteredNotices = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  const list = [...store.tiaoji].sort((a, b) => {
    const da = a.publishedAt ?? a.fetchedAt;
    const db = b.publishedAt ?? b.fetchedAt;
    return db.localeCompare(da);
  });

  if (!q) return list;
  return list.filter((n) => {
    const schoolName = store.schoolsMap.get(n.schoolId)?.name ?? '';
    return n.title.toLowerCase().includes(q) || schoolName.toLowerCase().includes(q);
  });
});
</script>

<template>
  <div class="tiaoji-page">
    <van-nav-bar title="计算机考研调剂公告" left-arrow fixed placeholder @click-left="router.back()" />

    <div class="page-container" style="padding-top: 10px">
      <div class="vibrant-card info-banner">
        <div class="b-title">公开调剂公告聚合</div>
        <div class="b-desc">
          合规采集各校研究生院公开调剂通知，不爬取需登录的研招网调剂系统。点击条目可直达高校官网原文核实。
        </div>
      </div>

      <van-search v-model="keyword" shape="round" background="transparent" placeholder="按学校或公告标题搜索..." />

      <EmptyIllustration
        v-if="filteredNotices.length === 0"
        type="offline"
        title="暂无公开调剂公告"
        description="调剂高峰期（3–4月）各校研究生院发布调剂通知后，云端爬虫会自动同步至此；也可前往「院校库」直接打开目标高校研招官网。"
      >
        <van-button round type="primary" style="margin-top: 12px" @click="router.push('/schools')">
          浏览院校官网入口
        </van-button>
      </EmptyIllustration>

      <div v-else class="notice-list">
        <div
          v-for="item in filteredNotices"
          :key="item.url"
          class="surface-card notice-item"
          @click="openExternalUrl(item.url)"
        >
          <div class="n-head">
            <span class="n-school">{{ store.schoolsMap.get(item.schoolId)?.name ?? item.schoolId }}</span>
            <span class="n-date">{{ item.publishedAt ?? item.fetchedAt.slice(0, 10) }}</span>
          </div>
          <div class="n-title">{{ item.title }}</div>
          <div class="n-foot">点击在浏览器中打开原文 ↗</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.info-banner {
  background: var(--grad-211);
  color: #fff;
  padding: 15px 16px;
  margin-bottom: 10px;
}
.b-title {
  font-size: 16px;
  font-weight: 800;
}
.b-desc {
  font-size: 12px;
  opacity: 0.9;
  margin-top: 4px;
  line-height: 1.45;
}
.notice-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 6px;
}
.notice-item {
  cursor: pointer;
}
.n-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.n-school {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-glass-chip);
  color: var(--accent-primary);
  font-size: 11px;
  font-weight: 700;
}
.n-date {
  font-size: 11px;
  color: var(--text-muted);
}
.n-title {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.45;
}
.n-foot {
  font-size: 11px;
  color: var(--accent-primary);
  margin-top: 8px;
  font-weight: 600;
}
</style>
