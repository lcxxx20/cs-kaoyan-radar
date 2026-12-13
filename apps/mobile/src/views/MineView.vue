<script setup lang="ts">
import { showConfirmDialog, showToast } from 'vant';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import ContributeSheet from '@/components/ContributeSheet.vue';
import EmptyIllustration from '@/components/EmptyIllustration.vue';
import ShareAppSheet from '@/components/ShareAppSheet.vue';
import { DATA_MIRRORS } from '@/services/dataService';
import { exportFavoritesCsv, shareElementAsImage } from '@/services/exportService';
import type { ThemeMode } from '@/services/storageService';
import { APP_VERSION, checkAppUpdate, GITHUB_REPO, openExternalUrl } from '@/services/updateService';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();
const router = useRouter();
const favCardRef = ref<HTMLElement | null>(null);
const showHealthPopup = ref(false);
const showMirrorSheet = ref(false);
const showThemeSheet = ref(false);
const showContributeSheet = ref(false);
const showShareSheet = ref(false);
const checkingUpdate = ref(false);

const favoriteSchools = computed(() =>
  store.favorites
    .map((f) => ({
      fav: f,
      school: store.schoolsMap.get(f.schoolId),
      latest: [...(store.scoresBySchool[f.schoolId] ?? [])].sort((a, b) => b.year - a.year)[0],
    }))
    .filter((x) => Boolean(x.school))
);

const themeLabel = computed(() => {
  if (store.themeMode === 'light') return '浅色';
  if (store.themeMode === 'dark') return '深色';
  return '跟随系统';
});

const mirrorActions = DATA_MIRRORS.map((m, idx) => ({ name: m.name, index: idx }));
const themeActions: Array<{ name: string; mode: ThemeMode }> = [
  { name: '跟随系统', mode: 'system' },
  { name: '浅色模式', mode: 'light' },
  { name: '深色模式', mode: 'dark' },
];

async function onExportCsv() {
  if (favoriteSchools.value.length === 0) {
    showToast('暂无收藏院校可导出');
    return;
  }
  try {
    await exportFavoritesCsv(store.favorites, store.schoolsMap, store.scoresBySchool);
    showToast('CSV 导出已就绪');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '导出失败');
  }
}

async function onShareFavImage() {
  if (!favCardRef.value) return;
  try {
    await shareElementAsImage(favCardRef.value, 'cs-kaoyan-favorites');
    showToast('已生成备考清单长图');
  } catch (err) {
    showToast(err instanceof Error ? err.message : '生成失败');
  }
}

async function onToggleNotify(val: boolean) {
  const res = await store.toggleNotifications(val);
  if (val && !res.granted) {
    showToast('未获得通知权限（或当前在网页端运行）');
  } else if (val) {
    showToast(`已预约 ${res.count} 个考研日程提醒`);
  } else {
    showToast('已关闭日程提醒');
  }
}

async function onCheckUpdate() {
  checkingUpdate.value = true;
  try {
    const res = await checkAppUpdate();
    if (!res.hasUpdate) {
      showToast(`当前已是最新版本 v${res.currentVersion}`);
    } else {
      await showConfirmDialog({
        title: `发现新版本 v${res.latestVersion}`,
        message: `当前版本 v${res.currentVersion}。是否前往下载新安装包？`,
        confirmButtonText: '前往下载',
        cancelButtonText: '稍后再说',
      });
      await openExternalUrl(res.apkUrl ?? res.releaseUrl);
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : '检查更新失败');
  } finally {
    checkingUpdate.value = false;
  }
}

const healthList = computed(() => store.manifest?.sourceHealth ?? []);
</script>

<template>
  <div class="page-container">
    <div class="vibrant-card profile-hero">
      <div class="p-title">计研雷达</div>
      <div class="p-sub">版本 v{{ APP_VERSION }} · 数据集 {{ store.manifest?.datasetVersion ?? '本地快照' }}</div>
      <div class="p-stats">
        <div>
          <div class="ps-num">{{ store.favorites.length }}</div>
          <div class="ps-lbl">收藏院校</div>
        </div>
        <div>
          <div class="ps-num">{{ store.compareIds.length }}</div>
          <div class="ps-lbl">对比槽位</div>
        </div>
        <div>
          <div class="ps-num">{{ store.schools.length }}</div>
          <div class="ps-lbl">覆盖高校</div>
        </div>
      </div>
    </div>

    <!-- Favorites Section -->
    <div ref="favCardRef" class="surface-card section-card">
      <div class="sec-head">
        <div class="sec-title">我的目标院校清单</div>
        <div v-if="favoriteSchools.length > 0" class="sec-actions">
          <button class="glass-chip" @click="onExportCsv">导出CSV</button>
          <button class="glass-chip" @click="onShareFavImage">分享图片</button>
        </div>
      </div>

      <EmptyIllustration
        v-if="favoriteSchools.length === 0"
        type="box"
        title="收藏夹还是空的"
        description="在院校列表或详情页点亮星星，记录你的冲/稳/保目标院校与备注"
      />

      <div v-else class="fav-list">
        <div
          v-for="item in favoriteSchools"
          :key="item.fav.schoolId"
          class="fav-item"
          @click="router.push(`/schools/${item.fav.schoolId}`)"
        >
          <div>
            <div class="fav-name">{{ item.school!.name }}</div>
            <div class="fav-note">{{ item.fav.note || '暂无备考备注' }}</div>
          </div>
          <div class="fav-right">
            <span v-if="item.latest" class="fav-score">{{ item.latest.total }}分</span>
            <van-icon name="arrow" color="var(--text-muted)" />
          </div>
        </div>
      </div>
    </div>

    <!-- Settings Cell Group -->
    <van-cell-group inset style="margin: 0 0 14px; border-radius: 20px; overflow: hidden">
      <van-cell title="外观主题" :value="themeLabel" is-link @click="showThemeSheet = true" />
      <van-cell
        title="数据镜像节点"
        :value="DATA_MIRRORS[store.mirrorIndex]?.name"
        is-link
        @click="showMirrorSheet = true"
      />
      <van-cell
        title="数据来源健康状态"
        :value="`${healthList.filter((h) => h.status === 'ok').length}/${healthList.length} 正常`"
        is-link
        @click="showHealthPopup = true"
      />
      <van-cell title="考研日程本地通知">
        <template #right-icon>
          <van-switch :model-value="store.notifyEnabled" size="22" @update:model-value="onToggleNotify" />
        </template>
      </van-cell>
      <van-cell
        title="分享软件给研友"
        value="短网址 / 二维码"
        is-link
        @click="showShareSheet = true"
      />
      <van-cell
        title="检查新版本"
        :value="checkingUpdate ? '检查中...' : `v${APP_VERSION}`"
        is-link
        @click="onCheckUpdate"
      />
      <van-cell
        title="贡献数据 / 纠错向导"
        value="生成 YAML"
        is-link
        @click="showContributeSheet = true"
      />
      <van-cell
        title="开源仓库与数据纠错"
        value="GitHub"
        is-link
        @click="openExternalUrl(`https://github.com/${GITHUB_REPO}`)"
      />
    </van-cell-group>

    <div class="surface-card disclaimer">
      <div class="d-title">免责与合规声明</div>
      <div class="d-text">
        本应用聚合教育部研招网及各高校研究生院公开发布的招生通知，并遵守 robots.txt 与低频限速采集规范。标有「参考值」的数据基于公开信息与学科档次综合整理，仅供择校参考，报考前请以各招生单位官网最新公告为准。
      </div>
    </div>

    <van-action-sheet
      v-model:show="showThemeSheet"
      :actions="themeActions"
      cancel-text="取消"
      @select="(item: any) => { store.setTheme(item.mode); showThemeSheet = false; }"
    />

    <van-action-sheet
      v-model:show="showMirrorSheet"
      :actions="mirrorActions"
      cancel-text="取消"
      @select="(item: any) => { store.setMirror(item.index); showMirrorSheet = false; showToast('已切换镜像，可下拉刷新'); }"
    />

    <van-popup v-model:show="showHealthPopup" position="bottom" round :style="{ padding: '18px', maxHeight: '72vh' }">
      <div class="sec-title" style="margin-bottom: 12px">爬虫数据源健康报告</div>
      <div class="health-list">
        <div v-for="h in healthList" :key="h.sourceId" class="health-item">
          <div class="h-top">
            <span class="h-id">{{ h.sourceId }}</span>
            <span class="h-status" :class="h.status">{{ h.status }}</span>
          </div>
          <div class="h-msg">{{ h.message }}</div>
        </div>
      </div>
    </van-popup>

    <ContributeSheet v-model:show="showContributeSheet" />
    <ShareAppSheet v-model:show="showShareSheet" />
  </div>
</template>

<style scoped>
.profile-hero {
  background: var(--grad-hero);
  color: #fff;
  padding: 20px 18px;
  margin-bottom: 14px;
}
.p-title {
  font-size: 22px;
  font-weight: 900;
}
.p-sub {
  font-size: 12px;
  opacity: 0.9;
  margin-top: 4px;
}
.p-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.24);
  text-align: center;
}
.ps-num {
  font-size: 22px;
  font-weight: 900;
}
.ps-lbl {
  font-size: 11px;
  opacity: 0.88;
}

.section-card {
  margin-bottom: 14px;
}
.sec-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.sec-title {
  font-size: 15px;
  font-weight: 800;
}
.sec-actions {
  display: flex;
  gap: 6px;
}
.fav-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.fav-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--bg-glass-chip);
  cursor: pointer;
}
.fav-name {
  font-size: 14px;
  font-weight: 700;
}
.fav-note {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.fav-right {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fav-score {
  font-size: 14px;
  font-weight: 800;
  color: var(--accent-primary);
}
.disclaimer {
  margin-bottom: 14px;
}
.d-title {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 4px;
}
.d-text {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.55;
}
.health-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.health-item {
  padding: 10px;
  border-radius: 12px;
  background: var(--bg-glass-chip);
}
.h-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.h-id {
  font-size: 13px;
  font-weight: 700;
}
.h-status {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
}
.h-status.ok {
  background: #10b981;
}
.h-status.stale {
  background: #f59e0b;
}
.h-status.failed {
  background: #ef4444;
}
.h-status.disabled {
  background: #64748b;
}
.h-msg {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 4px;
}
</style>
