<template>
  <div class="fullscreen bg-blue text-white text-center q-pa-md flex flex-center">
    <div>
      <div class="gc-404-code">404</div>

      <div class="text-h5 q-mt-sm" style="opacity: 0.85">{{ currentCopy.message }}</div>

      <q-btn
        class="q-mt-lg"
        color="white"
        text-color="blue"
        unelevated
        to="/"
        :label="currentCopy.goHome"
        no-caps
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { resolveSupportedLocale, type SupportedGameLocale } from '../i18n/gridConnectLocale';

defineOptions({
  name: 'ErrorNotFound',
});

interface NotFoundCopy {
  message: string;
  goHome: string;
}

const NOT_FOUND_COPY: Record<SupportedGameLocale, NotFoundCopy> = {
  pt: {
    message: 'Ops. Nada por aqui...',
    goHome: 'Voltar ao Início',
  },
  en: {
    message: 'Oops. Nothing here...',
    goHome: 'Go Home',
  },
  es: {
    message: 'Ups. Nada por aquí...',
    goHome: 'Ir al Inicio',
  },
  de: {
    message: 'Hoppla. Nichts hier...',
    goHome: 'Zur Startseite',
  },
};

const locale = computed<SupportedGameLocale>(() => {
  const raw =
    typeof navigator !== 'undefined'
      ? navigator.language
      : typeof document !== 'undefined'
        ? document.documentElement.lang
        : 'en';
  return resolveSupportedLocale(raw, 'en');
});

const currentCopy = computed<NotFoundCopy>(() => NOT_FOUND_COPY[locale.value]);
</script>

<style scoped>
.gc-404-code {
  font-size: clamp(3.5rem, 18vh, 9rem);
  font-weight: 800;
  line-height: 1;
}
</style>
