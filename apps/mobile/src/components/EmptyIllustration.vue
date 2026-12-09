<script setup lang="ts">
defineProps<{
  type: 'telescope' | 'box' | 'offline' | 'radar';
  title: string;
  description?: string;
}>();
</script>

<template>
  <div class="empty-illu">
    <!-- Telescope SVG -->
    <svg v-if="type === 'telescope'" viewBox="0 0 180 140" class="illu-svg">
      <defs>
        <linearGradient id="gTel" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#7c3aed" />
          <stop offset="100%" stop-color="#ec4899" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="70" r="54" fill="url(#gTel)" opacity="0.12" />
      <path d="M55 112 L84 68 L112 112" stroke="#7c3aed" stroke-width="5" stroke-linecap="round" fill="none" />
      <line x1="84" y1="68" x2="84" y2="115" stroke="#ec4899" stroke-width="4" stroke-linecap="round" />
      <g transform="rotate(-24 90 62)">
        <rect x="44" y="48" width="84" height="22" rx="11" fill="url(#gTel)" />
        <rect x="116" y="45" width="18" height="28" rx="6" fill="#06b6d4" />
        <circle cx="128" cy="59" r="5" fill="#fff" opacity="0.7" />
      </g>
      <circle cx="145" cy="30" r="5" fill="#facc15" />
      <circle cx="38" cy="40" r="3.5" fill="#06b6d4" />
    </svg>

    <!-- Empty Box SVG -->
    <svg v-else-if="type === 'box'" viewBox="0 0 180 140" class="illu-svg">
      <defs>
        <linearGradient id="gBox" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#2563eb" />
          <stop offset="100%" stop-color="#06b6d4" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="72" r="52" fill="url(#gBox)" opacity="0.12" />
      <path d="M46 58 L90 38 L134 58 L90 78 Z" fill="#60a5fa" opacity="0.85" />
      <path d="M46 58 L90 78 L90 112 L46 92 Z" fill="url(#gBox)" />
      <path d="M134 58 L90 78 L90 112 L134 92 Z" fill="#0891b2" />
      <path d="M36 46 L46 58 L90 38 L78 28 Z" fill="#a78bfa" opacity="0.8" />
      <path d="M144 46 L134 58 L90 38 L102 28 Z" fill="#f472b6" opacity="0.8" />
      <circle cx="138" cy="34" r="4" fill="#f97316" />
    </svg>

    <!-- Offline Cloud SVG -->
    <svg v-else-if="type === 'offline'" viewBox="0 0 180 140" class="illu-svg">
      <defs>
        <linearGradient id="gCloud" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f97316" />
          <stop offset="100%" stop-color="#facc15" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="70" r="52" fill="url(#gCloud)" opacity="0.14" />
      <path
        d="M52 94 H128 A18 18 0 0 0 130 58 A26 26 0 0 0 80 48 A22 22 0 0 0 46 66 A15 15 0 0 0 52 94 Z"
        fill="url(#gCloud)"
      />
      <line x1="78" y1="68" x2="102" y2="92" stroke="#fff" stroke-width="5" stroke-linecap="round" />
      <line x1="102" y1="68" x2="78" y2="92" stroke="#fff" stroke-width="5" stroke-linecap="round" />
    </svg>

    <!-- Radar SVG -->
    <svg v-else viewBox="0 0 180 140" class="illu-svg">
      <defs>
        <linearGradient id="gRad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#10b981" />
          <stop offset="100%" stop-color="#06b6d4" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="70" r="50" fill="none" stroke="url(#gRad)" stroke-width="3" opacity="0.25" />
      <circle cx="90" cy="70" r="34" fill="none" stroke="url(#gRad)" stroke-width="3" opacity="0.45" />
      <circle cx="90" cy="70" r="18" fill="none" stroke="url(#gRad)" stroke-width="3" opacity="0.7" />
      <path d="M90 70 L126 36" stroke="#10b981" stroke-width="4" stroke-linecap="round" />
      <circle cx="90" cy="70" r="6" fill="url(#gRad)" />
      <circle cx="116" cy="48" r="5" fill="#ec4899" />
    </svg>

    <div class="empty-title">{{ title }}</div>
    <div v-if="description" class="empty-desc">{{ description }}</div>
    <slot />
  </div>
</template>

<style scoped>
.empty-illu {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 28px 18px;
}
.illu-svg {
  width: 150px;
  height: 118px;
  margin-bottom: 10px;
}
.empty-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 6px;
}
.empty-desc {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
  max-width: 280px;
}
</style>
