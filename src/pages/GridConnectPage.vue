<template>
  <q-page class="gc-page flex flex-center select-none">
    <div
      class="gc-shell column no-wrap"
      :class="{ 'is-ad-locked': gamePix.isAdPlaying.value }"
      :inert="gamePix.isAdPlaying.value"
    >
      <!-- Top Header -->
      <header class="gc-header row items-center justify-between no-wrap">
        <div class="col min-w-0">
          <h1 class="gc-title text-amber-4 ellipsis q-ma-none">{{ t.title }}</h1>
          <p class="gc-subtitle text-grey-3 ellipsis q-ma-none" :title="currentStatus">
            {{ currentStatus }}
          </p>
        </div>

        <div class="gc-actions row items-center no-wrap shrink-0">
          <q-btn
            round
            dense
            unelevated
            class="gc-icon-btn"
            :icon="muted ? 'volume_off' : 'volume_up'"
            @click="onToggleMute"
          >
            <q-tooltip>{{ muted ? t.unmute : t.mute }}</q-tooltip>
          </q-btn>

          <q-btn
            unelevated
            no-caps
            dense
            class="gc-start-btn"
            color="amber-5"
            text-color="grey-10"
            icon="play_arrow"
            :label="t.newGame"
            :disable="gamePix.isAdPlaying.value"
            @click="onStartGame"
          />

          <q-btn
            round
            dense
            unelevated
            class="gc-icon-btn"
            icon="restart_alt"
            :disable="gamePix.isAdPlaying.value"
            @click="onResetScore"
          >
            <q-tooltip>{{ t.resetScore }}</q-tooltip>
          </q-btn>
        </div>
      </header>

      <!-- Mode & Board Selector -->
      <section class="gc-toolbar">
        <div class="gc-segment-row cols-2">
          <button
            type="button"
            class="gc-seg-btn"
            :disabled="gamePix.isAdPlaying.value"
            :class="{ 'is-selected': state.variant === 'grid4' }"
            @click="onSelectVariant('grid4')"
          >
            {{ t.grid4 }}
          </button>
          <button
            type="button"
            class="gc-seg-btn"
            :disabled="gamePix.isAdPlaying.value"
            :class="{ 'is-selected': state.variant === 'grid5' }"
            @click="onSelectVariant('grid5')"
          >
            {{ t.grid5 }}
          </button>
        </div>

        <div class="gc-segment-row cols-3">
          <button
            type="button"
            class="gc-seg-btn"
            :disabled="gamePix.isAdPlaying.value"
            :class="{ 'is-selected-mode': state.mode === 1 }"
            @click="onSelectMode(1)"
          >
            {{ t.modeHuman }}
          </button>
          <button
            type="button"
            class="gc-seg-btn"
            :disabled="gamePix.isAdPlaying.value"
            :class="{ 'is-selected-mode': state.mode === 2 }"
            @click="onSelectMode(2)"
          >
            {{ t.modeEasyAi }}
          </button>
          <button
            type="button"
            class="gc-seg-btn"
            :disabled="gamePix.isAdPlaying.value"
            :class="{ 'is-selected-mode': state.mode === 3 }"
            @click="onSelectMode(3)"
          >
            {{ t.modeHardAi }}
          </button>
        </div>
      </section>

      <!-- Scoreboard -->
      <section class="gc-scoreboard row items-center justify-between no-wrap">
        <div class="gc-score-cell row items-center no-wrap min-w-0">
          <span class="gc-token gc-token-p1 shrink-0" />
          <span class="gc-score-text ellipsis">{{ t.p1 }}</span>
          <strong class="gc-score-number">{{ state.score.p1 }}</strong>
        </div>

        <span class="gc-score-sep" />

        <div class="gc-score-cell row items-center no-wrap min-w-0">
          <span class="gc-token gc-token-p2 shrink-0" />
          <span class="gc-score-text ellipsis">{{ t.p2 }}</span>
          <strong class="gc-score-number">{{ state.score.p2 }}</strong>
        </div>

        <span class="gc-score-sep" />

        <div class="gc-score-cell row items-center no-wrap min-w-0">
          <span class="gc-score-text ellipsis">{{ t.draws }}</span>
          <strong class="gc-score-number">{{ state.score.draws }}</strong>
        </div>
      </section>

      <!-- Board Viewport -->
      <div ref="wrapperRef" class="gc-board-area">
        <div class="gc-board-box" :style="canvasBoxStyle">
          <canvas
            ref="canvasRef"
            class="gc-canvas"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerleave="onPointerLeave"
            @click="onCanvasClick"
          />
        </div>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useGamePix } from '../composables/useGamePix';
import { GridConnectEngine } from '../game/gridconnect/GridConnectEngine';
import {
  BOARD_CONFIGS,
  type BoardVariant,
  type GameMode,
  type GridConnectSnapshot,
} from '../game/gridconnect/gridConnectTypes';
import {
  LOCALE_STRINGS,
  resolveSupportedLocale,
  type SupportedGameLocale,
} from '../i18n/gridConnectLocale';

const initialLocale: SupportedGameLocale = resolveSupportedLocale(
  typeof navigator !== 'undefined' ? navigator.language : undefined,
  'en',
);

const locale = ref<SupportedGameLocale>(initialLocale);
const t = computed(() => LOCALE_STRINGS[locale.value]);

const wrapperRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const engine = ref<GridConnectEngine | null>(null);
const muted = ref(false);
const stageSize = ref<{ width: number; height: number }>({
  width: 520,
  height: 360,
});

let resizeObserver: ResizeObserver | null = null;
let rafId: number | null = null;
let previousGameOver = false;
let isUnmounted = false;

const gamePix = useGamePix({
  interstitialCooldownMs: 45_000,
  minRoundsBeforeInterstitial: 1,
  devMockAds: import.meta.env.DEV,
  onPause: () => {
    engine.value?.setPausedForAd(true);
    muted.value = true;
  },
  onResume: () => {
    engine.value?.setPausedForAd(false);
    if (engine.value) {
      muted.value = engine.value.isMuted();
    }
    if (!document.hidden && state.value.gameStarted && !state.value.gameOver) {
      gamePix.gameplayStart();
    }
  },
});

const initialCfg = BOARD_CONFIGS.grid4;
const state = ref<GridConnectSnapshot>({
  variant: 'grid4',
  cols: initialCfg.cols,
  rows: initialCfg.rows,
  winLength: initialCfg.winLength,
  board: Array(initialCfg.cols * initialCfg.rows).fill(0),
  turn: 1,
  mode: 1,
  phase: 'idle',
  gameStarted: false,
  gameOver: false,
  score: { p1: 0, p2: 0, draws: 0 },
  winningCells: [],
  lastMoveIndex: null,
  statusMessage: LOCALE_STRINGS[initialLocale].defaultStatus,
});

const currentStatus = computed<string>(() => {
  return state.value.statusMessage || t.value.defaultStatus;
});

const canvasBoxStyle = computed<Record<string, string>>(() => {
  const availW = Math.max(120, stageSize.value.width);
  const availH = Math.max(80, stageSize.value.height);
  const cols = Math.max(1, state.value.cols);
  const effectiveRows = Math.max(1, state.value.rows + 0.85);
  const ratio = cols / effectiveRows;

  // Escala uniforme: largura e altura reduzem juntas preservando a proporção
  const scale = Math.min(availW / ratio, availH);
  const h = Math.max(76, Math.floor(scale));
  const w = Math.max(96, Math.floor(h * ratio));

  return {
    width: `${w}px`,
    height: `${h}px`,
  };
});

function updateStageSize(): void {
  const el = wrapperRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const innerW = Math.max(0, Math.min(el.clientWidth || rect.width, rect.width) - 12);
  const innerH = Math.max(0, Math.min(el.clientHeight || rect.height, rect.height) - 12);
  if (innerW > 0 && innerH > 0) {
    stageSize.value = {
      width: innerW,
      height: innerH,
    };
  }
}

function scheduleCanvasSync(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  void nextTick(() => {
    if (isUnmounted) return;
    updateStageSize();
    rafId = requestAnimationFrame(() => {
      rafId = null;
      if (isUnmounted) return;
      updateStageSize();
      engine.value?.resizeCanvas();
    });
  });
}

function syncGameplayState(snapshot: GridConnectSnapshot): void {
  const totalWins = snapshot.score.p1 + snapshot.score.p2;
  const levelNum = snapshot.variant === 'grid5' ? 2 : 1;
  gamePix.updateLevel(levelNum);
  gamePix.updateScore(snapshot.score.p1 * 100 + totalWins * 10);

  const justFinished = snapshot.gameOver && !previousGameOver;
  previousGameOver = snapshot.gameOver;

  if (justFinished && (snapshot.gameStarted || snapshot.lastMoveIndex !== null)) {
    gamePix.gameplayStop();
    gamePix.recordRoundComplete();
    if (snapshot.winner === 1 && snapshot.score.p1 > 0) {
      gamePix.happyMoment();
    }
    void gamePix.showInterstitial();
  }
}

function onToggleMute(): void {
  if (!engine.value) return;
  muted.value = engine.value.toggleMute();
}

function onStartGame(): void {
  if (gamePix.isAdPlaying.value) return;
  engine.value?.startGame();
  if (!document.hidden) gamePix.gameplayStart();
}

function onSelectVariant(variant: BoardVariant): void {
  if (gamePix.isAdPlaying.value) return;
  engine.value?.setVariantAndStart(variant);
  scheduleCanvasSync();
  if (!document.hidden) gamePix.gameplayStart();
}

function onSelectMode(mode: GameMode): void {
  if (gamePix.isAdPlaying.value) return;
  engine.value?.setModeAndStart(mode);
  if (!document.hidden) gamePix.gameplayStart();
}

function onResetScore(): void {
  if (gamePix.isAdPlaying.value) return;
  engine.value?.resetScore();
  gamePix.resetProgressTracking();
}

function onPointerDown(e: PointerEvent): void {
  if (gamePix.isAdPlaying.value) return;
  if (e.pointerType !== 'mouse') return;
  engine.value?.handlePointerMove(e.clientX);
}

function onPointerMove(e: PointerEvent): void {
  if (gamePix.isAdPlaying.value) return;
  engine.value?.handlePointerMove(e.clientX);
}

function onPointerLeave(): void {
  engine.value?.handlePointerLeave();
}

function onCanvasClick(e: MouseEvent): void {
  if (gamePix.isAdPlaying.value) return;
  engine.value?.handleCanvasClick(e.clientX);
}

function onWindowResize(): void {
  scheduleCanvasSync();
}

function onVisibilityChange(): void {
  if (gamePix.isAdPlaying.value) return;
  if (document.hidden) {
    engine.value?.setPausedForAd(true);
    gamePix.gameplayStop();
  } else {
    engine.value?.setPausedForAd(false);
    if (state.value.gameStarted && !state.value.gameOver) {
      gamePix.gameplayStart();
    }
  }
}

onMounted(() => {
  isUnmounted = false;
  gamePix.reportLoading(25);

  const instance = new GridConnectEngine((snapshot) => {
    if (isUnmounted) return;
    state.value = snapshot;
    syncGameplayState(snapshot);
    scheduleCanvasSync();
  });

  engine.value = instance;
  instance.setLocale(locale.value);

  const initialSnapshot = instance.getSnapshot();
  state.value = initialSnapshot;
  muted.value = instance.isMuted();
  previousGameOver = initialSnapshot.gameOver;

  if (canvasRef.value) {
    instance.attachCanvas(canvasRef.value);
  }

  scheduleCanvasSync();

  if (typeof ResizeObserver !== 'undefined' && wrapperRef.value) {
    resizeObserver = new ResizeObserver(() => {
      if (isUnmounted) return;
      updateStageSize();
      engine.value?.resizeCanvas();
    });
    resizeObserver.observe(wrapperRef.value);
  }

  window.addEventListener('resize', onWindowResize);
  document.addEventListener('visibilitychange', onVisibilityChange);

  gamePix.reportLoading(100);
  void gamePix.init().then(() => {
    if (isUnmounted) return;
    if (initialSnapshot.gameStarted && !initialSnapshot.gameOver) {
      gamePix.notifyGameStart();
    }
  });
});

onUnmounted(() => {
  isUnmounted = true;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
  window.removeEventListener('resize', onWindowResize);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  gamePix.dispose();
  engine.value?.dispose();
  engine.value = null;
});
</script>

<style scoped>
.gc-page {
  width: 100%;
  height: 100%;
  min-height: 0 !important;
  max-height: 100%;
  padding: clamp(4px, 0.9vh, 12px);
  background:
    radial-gradient(circle at 50% 0%, rgba(37, 99, 235, 0.24), transparent 55%),
    radial-gradient(circle at top, #131c36, #050814 75%);
  overflow: hidden;
  box-sizing: border-box;
}

.gc-shell {
  width: 100%;
  max-width: min(640px, 100%);
  height: 100%;
  min-height: 0;
  max-height: 100%;
  padding: clamp(6px, 1vh, 14px);
  gap: clamp(4px, 0.7vh, 8px);
  background: linear-gradient(180deg, rgba(14, 23, 47, 0.97), rgba(7, 11, 24, 0.99));
  border: 1px solid rgba(251, 191, 36, 0.3);
  border-radius: 16px;
  box-shadow:
    0 20px 50px rgba(0, 0, 0, 0.58),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
  overflow: hidden;
  box-sizing: border-box;
}

.gc-shell.is-ad-locked {
  pointer-events: none;
  user-select: none;
}

.min-w-0 {
  min-width: 0;
}

.shrink-0 {
  flex-shrink: 0;
}

.gc-header {
  gap: 8px;
  flex-shrink: 0;
}

.gc-title {
  font-size: clamp(0.95rem, 2vh, 1.32rem);
  font-weight: 700;
  line-height: 1.15;
}

.gc-subtitle {
  margin-top: 1px;
  font-size: clamp(0.66rem, 1.2vh, 0.82rem);
  line-height: 1.2;
}

.gc-actions {
  gap: 6px;
}

.gc-icon-btn {
  width: 30px;
  height: 30px;
  background: rgba(15, 23, 42, 0.95);
  color: #e2e8f0;
  border: 1px solid rgba(148, 163, 184, 0.25);
}

.gc-start-btn {
  height: 30px;
  padding: 0 11px;
  font-size: 0.76rem;
  font-weight: 700;
  border-radius: 999px;
}

.gc-toolbar {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px;
  flex-shrink: 0;
  background: rgba(9, 15, 32, 0.88);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 12px;
}

.gc-segment-row {
  display: grid;
  gap: 5px;
}

.gc-segment-row.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.gc-segment-row.cols-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.gc-seg-btn {
  appearance: none;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(19, 29, 56, 0.95);
  color: #e2e8f0;
  border-radius: 8px;
  padding: clamp(4px, 0.55vh, 7px) 6px;
  font-size: clamp(0.65rem, 1.15vh, 0.78rem);
  font-weight: 600;
  line-height: 1.15;
  cursor: pointer;
  overflow-wrap: anywhere;
  text-align: center;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;
}

.gc-seg-btn:hover:not(:disabled) {
  border-color: rgba(251, 191, 36, 0.5);
  color: #ffffff;
}

.gc-seg-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gc-seg-btn.is-selected,
.gc-seg-btn.is-selected-mode {
  background: linear-gradient(180deg, #fbbf24, #f59e0b);
  border-color: #fde68a;
  color: #090d16;
  font-weight: 700;
}

.gc-scoreboard {
  padding: clamp(4px, 0.65vh, 8px) 10px;
  gap: 6px;
  flex-shrink: 0;
  background: rgba(15, 23, 42, 0.94);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 12px;
}

.gc-score-cell {
  flex: 1 1 0;
  justify-content: center;
  gap: 5px;
}

.gc-score-text {
  font-size: clamp(0.66rem, 1.15vh, 0.8rem);
  color: #cbd5e1;
}

.gc-score-number {
  font-size: clamp(0.76rem, 1.3vh, 0.92rem);
  color: #fbbf24;
  font-variant-numeric: tabular-nums;
}

.gc-score-sep {
  width: 1px;
  height: 14px;
  background: rgba(148, 163, 184, 0.22);
  flex-shrink: 0;
}

.gc-token {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.gc-token-p1 {
  background: radial-gradient(circle at 32% 30%, #ff7b7b, #dc2626 65%, #7f1d1d);
  box-shadow: 0 0 8px rgba(239, 68, 68, 0.45);
}

.gc-token-p2 {
  background: radial-gradient(circle at 32% 30%, #fef08a, #eab308 65%, #854d0e);
  box-shadow: 0 0 8px rgba(234, 179, 8, 0.4);
}

.gc-board-area {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(4, 7, 16, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 14px;
  padding: 6px;
  overflow: hidden;
  box-sizing: border-box;
}

.gc-board-box {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  max-height: 100%;
}

.gc-canvas {
  width: 100%;
  height: 100%;
  display: block;
  cursor: pointer;
  touch-action: none;
}

@media (max-width: 440px) {
  .gc-start-btn {
    padding: 0 9px;
    font-size: 0.72rem;
  }

  .gc-icon-btn {
    width: 28px;
    height: 28px;
  }
}
</style>
