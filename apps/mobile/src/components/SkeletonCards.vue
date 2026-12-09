<template>
  <div class="skel-list">
    <div v-for="n in 4" :key="n" class="skeleton-box skel-item" />
  </div>
</template>

<style scoped>
.skel-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.skel-item {
  height: 118px;
  width: 100%;
  border-radius: 20px;
}
</style>
