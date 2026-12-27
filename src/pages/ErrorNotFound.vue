<template>
  <div class="fullscreen bg-blue text-white text-center q-pa-md flex flex-center">
    <div>
      <div style="font-size: 30vh">404</div>

      <div class="text-h2" style="opacity: 0.4">{{ currentCopy.message }}</div>

      <q-btn
        class="q-mt-xl"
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
import { computed, onMounted } from 'vue';
import { useGamePix } from '../composables/useGamePix';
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

const gamePix = useGamePix({
  devMockAds: import.meta.env.DEV,
});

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

onMounted(() => {
  gamePix.reportLoading(100);
  void gamePix.init();
});
</script>
