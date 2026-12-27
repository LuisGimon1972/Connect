<template>
  <q-layout view="lHh Lpr lFf" class="gc-layout">
    <q-page-container class="gc-page-container">
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
// Layout mínimo para iframe GamePix: sem barra externa para preservar altura útil.
</script>

<style scoped>
.gc-layout {
  width: 100%;
  height: 100%;
  min-height: 100% !important;
  overflow: hidden;
}

.gc-page-container {
  width: 100%;
  height: 100%;
  min-height: 0;
  padding-top: 0 !important;
  overflow: hidden;
}

.gc-page-container :deep(.q-page) {
  width: 100%;
  height: 100%;
  min-height: 0 !important;
}
</style>
