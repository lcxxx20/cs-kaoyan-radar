<script setup lang="ts">
import { Share } from '@capacitor/share';
import QRCode from 'qrcode';
import { showToast } from 'vant';
import { onMounted, ref, watch } from 'vue';
import {
  APP_VERSION,
  SHARE_DIRECT_APK_URL,
  SHARE_LANDING_URL,
} from '@/services/updateService';
import { useRadarStore } from '@/stores/radar';

const store = useRadarStore();

const props = defineProps<{
  show: boolean;
}>();

const emit = defineEmits<{
  'update:show': [val: boolean];
}>();

const qrSvg = ref<string>('');

async function renderQr() {
  try {
    qrSvg.value = await QRCode.toString(SHARE_LANDING_URL, {
      type: 'svg',
      margin: 1,
      width: 176,
      color: {
        dark: '#4c1d95',
        light: '#ffffff',
      },
    });
  } catch {
    qrSvg.value = '';
  }
}

onMounted(renderQr);
watch(
  () => props.show,
  (v) => {
    if (v && !qrSvg.value) renderQr();
  }
);

async function copyText(text: string, msg: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(msg);
  } catch {
    showToast('复制失败，请长按下方短链接复制');
  }
}

function copyShortUrl() {
  copyText(SHARE_LANDING_URL, '已复制 43 字符永久短链');
}

function copyDirectApkUrl() {
  copyText(SHARE_DIRECT_APK_URL, '已复制 APK 永久直链');
}

async function systemShare() {
  const count = store.schools.length || 340;
  const shareText = `计研雷达 v${APP_VERSION} · 全国 ${count} 所高校 8 大 IT/泛工科热门专业考研复试线与智能冲稳保择校（支持安卓下载 & 网页免安装体验）：${SHARE_LANDING_URL}`;
  try {
    await Share.share({
      title: '计研雷达 - 计算机考研分数线与择校工具',
      text: shareText,
      url: SHARE_LANDING_URL,
      dialogTitle: '分享给研友',
    });
  } catch {
    await copyText(shareText, '已复制分享口令与短网址');
  }
}
</script>

<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    closeable
    :style="{ padding: '20px 16px 26px', maxHeight: '85vh', overflowY: 'auto' }"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <div class="share-head">
      <div class="s-title">分享计研雷达给研友</div>
      <div class="s-sub">永久短网址（不带临时令牌、永不过期，支持安卓安装包下载与网页在线体验）</div>
    </div>

    <div class="qr-card">
      <div v-if="qrSvg" class="qr-box" v-html="qrSvg"></div>
      <div class="qr-tip">面对面扫码直达下载页 / 网页版</div>
    </div>

    <div class="url-box" @click="copyShortUrl">
      <div class="u-lbl">推荐分享主页（仅 43 字符 · 点击复制）</div>
      <div class="u-val">{{ SHARE_LANDING_URL }}</div>
    </div>

    <div class="url-box" @click="copyDirectApkUrl">
      <div class="u-lbl">安卓 APK 固定直链（53 字符 · 点击复制）</div>
      <div class="u-val">{{ SHARE_DIRECT_APK_URL }}</div>
    </div>

    <div class="btn-group">
      <van-button block round plain type="primary" icon="description" @click="copyShortUrl">
        复制短链
      </van-button>
      <van-button block round type="primary" icon="share-o" @click="systemShare">
        一键分享口令
      </van-button>
    </div>
  </van-popup>
</template>

<style scoped>
.share-head {
  margin-bottom: 14px;
  padding-right: 24px;
}
.s-title {
  font-size: 17px;
  font-weight: 800;
}
.s-sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 3px;
  line-height: 1.45;
}
.qr-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px;
  border-radius: 16px;
  background: var(--bg-glass-chip);
  margin-bottom: 12px;
}
.qr-box {
  width: 164px;
  height: 164px;
  padding: 8px;
  background: #ffffff;
  border-radius: 14px;
  box-shadow: 0 4px 14px rgba(76, 29, 149, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
}
.qr-box :deep(svg) {
  width: 100%;
  height: 100%;
}
.qr-tip {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-top: 8px;
}
.url-box {
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bg-glass-chip);
  border: 1px solid var(--border-glass);
  margin-bottom: 10px;
  cursor: pointer;
}
.u-lbl {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
}
.u-val {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-primary);
  margin-top: 3px;
  word-break: break-all;
  user-select: all;
}
.btn-group {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: 10px;
  margin-top: 14px;
}
</style>
