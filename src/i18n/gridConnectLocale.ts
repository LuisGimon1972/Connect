import type { GameMode, PlayerId } from '../game/gridconnect/gridConnectTypes';

export type SupportedGameLocale = 'pt' | 'en' | 'es' | 'de';

export interface UiLocaleStrings {
  title: string;
  defaultStatus: string;
  mute: string;
  unmute: string;
  newGame: string;
  resetScore: string;
  grid4: string;
  grid5: string;
  modeHuman: string;
  modeEasyAi: string;
  modeHardAi: string;
  p1: string;
  p2: string;
  draws: string;
}

export type StatusEventKey =
  | 'default_idle'
  | 'turn_p1_human'
  | 'turn_p1_ai'
  | 'turn_p2_human'
  | 'ai_thinking'
  | 'wait_ai'
  | 'ad_paused'
  | 'column_full'
  | 'score_reset'
  | 'win_ai'
  | 'win_player'
  | 'draw';

export interface StatusContext {
  col?: number;
  player?: PlayerId;
  winLength?: number;
  cols?: number;
  rows?: number;
  mode?: GameMode;
  label?: string;
}

export const LOCALE_STRINGS: Record<SupportedGameLocale, UiLocaleStrings> = {
  pt: {
    title: 'Grid Connect Game',
    defaultStatus: 'Escolha o tabuleiro (4 ou 5 em linha) e um modo para iniciar.',
    mute: 'Silenciar',
    unmute: 'Ativar Som',
    newGame: 'Novo Jogo',
    resetScore: 'Zerar Placar',
    grid4: '4 em Linha (7×6)',
    grid5: '5 em Linha (9×7)',
    modeHuman: 'Hum vs Hum',
    modeEasyAi: 'Easy AI',
    modeHardAi: 'Hard AI',
    p1: 'Vermelho (P1)',
    p2: 'Amarelo (P2/IA)',
    draws: 'Empates',
  },
  en: {
    title: 'Grid Connect Game',
    defaultStatus: 'Choose a board (4 or 5 in a row) and a mode to start.',
    mute: 'Mute',
    unmute: 'Unmute',
    newGame: 'New Game',
    resetScore: 'Reset Score',
    grid4: '4 in a Row (7×6)',
    grid5: '5 in a Row (9×7)',
    modeHuman: 'Human vs Human',
    modeEasyAi: 'Easy AI',
    modeHardAi: 'Hard AI',
    p1: 'Red (P1)',
    p2: 'Yellow (P2/AI)',
    draws: 'Draws',
  },
  es: {
    title: 'Grid Connect Game',
    defaultStatus: 'Elige el tablero (4 o 5 en línea) y un modo para empezar.',
    mute: 'Silenciar',
    unmute: 'Activar Sonido',
    newGame: 'Nuevo Juego',
    resetScore: 'Reiniciar Marcador',
    grid4: '4 en Línea (7×6)',
    grid5: '5 en Línea (9×7)',
    modeHuman: 'Humano vs Humano',
    modeEasyAi: 'Easy AI',
    modeHardAi: 'Hard AI',
    p1: 'Rojo (P1)',
    p2: 'Amarillo (P2/IA)',
    draws: 'Empates',
  },
  de: {
    title: 'Grid Connect Game',
    defaultStatus: 'Wähle ein Brett (4 oder 5 in einer Reihe) und einen Modus zum Starten.',
    mute: 'Stummschalten',
    unmute: 'Ton aktivieren',
    newGame: 'Neues Spiel',
    resetScore: 'Punktestand zurücksetzen',
    grid4: '4 Gewinnt (7×6)',
    grid5: '5 Gewinnt (9×7)',
    modeHuman: 'Mensch vs Mensch',
    modeEasyAi: 'Easy AI',
    modeHardAi: 'Hard AI',
    p1: 'Rot (P1)',
    p2: 'Gelb (P2/KI)',
    draws: 'Unentschieden',
  },
};

export function resolveSupportedLocale(
  rawLocale?: string,
  fallback: SupportedGameLocale = 'en',
): SupportedGameLocale {
  const normalized = (rawLocale ?? '').toLowerCase().trim();
  if (!normalized) return fallback;
  if (normalized.startsWith('pt')) return 'pt';
  if (normalized.startsWith('es')) return 'es';
  if (normalized.startsWith('de')) return 'de';
  if (normalized.startsWith('en')) return 'en';
  return fallback;
}

function getDefaultBoardLabel(
  locale: SupportedGameLocale,
  winLen: number,
  cols: number,
  rows: number,
): string {
  switch (locale) {
    case 'en':
      return `${winLen} in a Row (${cols}×${rows})`;
    case 'es':
      return `${winLen} en Línea (${cols}×${rows})`;
    case 'de':
      return `${winLen} Gewinnt (${cols}×${rows})`;
    case 'pt':
    default:
      return `${winLen} em Linha (${cols}×${rows})`;
  }
}

export function formatStatusMessage(
  locale: SupportedGameLocale,
  key: StatusEventKey,
  ctx: StatusContext = {},
): string {
  const winLen = ctx.winLength ?? 4;
  const cols = ctx.cols ?? 7;
  const rows = ctx.rows ?? 6;
  const colNum = (ctx.col ?? 0) + 1;
  const player = ctx.player ?? 1;
  const mode = ctx.mode ?? 1;
  const boardLabel = ctx.label ?? getDefaultBoardLabel(locale, winLen, cols, rows);

  if (locale === 'en') {
    const modeName = mode === 2 ? 'Easy AI' : mode === 3 ? 'Hard AI' : 'Human vs Human';
    const rule = `${winLen} in a row (${cols}×${rows}) • [${modeName}]`;
    switch (key) {
      case 'default_idle':
        return LOCALE_STRINGS.en.defaultStatus;
      case 'turn_p1_human':
        return `${rule} — Player 1's turn (Red).`;
      case 'turn_p1_ai':
        return `${rule} — Your turn (Red).`;
      case 'turn_p2_human':
        return "Player 2's turn (Yellow).";
      case 'ai_thinking':
        return 'AI (Yellow) is thinking...';
      case 'wait_ai':
        return "Please wait, it's the AI's turn...";
      case 'ad_paused':
        return 'Paused for ad...';
      case 'column_full':
        return `Column ${colNum} is full!`;
      case 'score_reset':
        return `${boardLabel} score reset!`;
      case 'win_ai':
        return 'AI (Yellow) wins!';
      case 'win_player':
        return `Congrats! Player ${player} (${player === 1 ? 'Red' : 'Yellow'}) won with ${winLen} in a row!`;
      case 'draw':
        return 'Draw! The board is completely full.';
    }
  }

  if (locale === 'es') {
    const modeName = mode === 2 ? 'Easy AI' : mode === 3 ? 'Hard AI' : 'Humano vs Humano';
    const rule = `${winLen} en línea (${cols}×${rows}) • [${modeName}]`;
    switch (key) {
      case 'default_idle':
        return LOCALE_STRINGS.es.defaultStatus;
      case 'turn_p1_human':
        return `${rule} — Turno del Jugador 1 (Rojo).`;
      case 'turn_p1_ai':
        return `${rule} — Tu turno (Rojo).`;
      case 'turn_p2_human':
        return 'Turno del Jugador 2 (Amarillo).';
      case 'ai_thinking':
        return 'La IA (Amarillo) está pensando...';
      case 'wait_ai':
        return 'Espera, es el turno de la IA...';
      case 'ad_paused':
        return 'Pausado por anuncio...';
      case 'column_full':
        return `¡La columna ${colNum} está llena!`;
      case 'score_reset':
        return `¡Marcador de ${boardLabel} reiniciado!`;
      case 'win_ai':
        return '¡La Inteligencia Artificial (Amarillo) ganó!';
      case 'win_player':
        return `¡Felicidades! ¡Jugador ${player} (${player === 1 ? 'Rojo' : 'Amarillo'}) ganó con ${winLen} en línea!`;
      case 'draw':
        return '¡Empate! El tablero está completamente lleno.';
    }
  }

  if (locale === 'de') {
    const modeName = mode === 2 ? 'Easy AI' : mode === 3 ? 'Hard AI' : 'Mensch vs Mensch';
    const rule = `${winLen} in einer Reihe (${cols}×${rows}) • [${modeName}]`;
    switch (key) {
      case 'default_idle':
        return LOCALE_STRINGS.de.defaultStatus;
      case 'turn_p1_human':
        return `${rule} — Spieler 1 ist am Zug (Rot).`;
      case 'turn_p1_ai':
        return `${rule} — Du bist am Zug (Rot).`;
      case 'turn_p2_human':
        return 'Spieler 2 ist am Zug (Gelb).';
      case 'ai_thinking':
        return 'Die KI (Gelb) denkt nach...';
      case 'wait_ai':
        return 'Bitte warten, die KI ist am Zug...';
      case 'ad_paused':
        return 'Für Werbung pausiert...';
      case 'column_full':
        return `Spalte ${colNum} ist voll!`;
      case 'score_reset':
        return `Punktestand für ${boardLabel} zurückgesetzt!`;
      case 'win_ai':
        return 'Die KI (Gelb) hat gewonnen!';
      case 'win_player':
        return `Glückwunsch! Spieler ${player} (${player === 1 ? 'Rot' : 'Gelb'}) hat mit ${winLen} in einer Reihe gewonnen!`;
      case 'draw':
        return 'Unentschieden! Das Spielfeld ist komplett voll.';
    }
  }

  const modeName = mode === 2 ? 'Easy AI' : mode === 3 ? 'Hard AI' : 'Hum vs Hum';
  const rule = `${winLen} em linha (${cols}×${rows}) • [${modeName}]`;
  switch (key) {
    case 'default_idle':
      return LOCALE_STRINGS.pt.defaultStatus;
    case 'turn_p1_human':
      return `${rule} — Vez do Jogador 1 (Vermelho).`;
    case 'turn_p1_ai':
      return `${rule} — Sua vez (Vermelho).`;
    case 'turn_p2_human':
      return 'Vez do Jogador 2 (Amarelo).';
    case 'ai_thinking':
      return 'A IA (Amarelo) está pensando...';
    case 'wait_ai':
      return 'Aguarde, é a vez da IA...';
    case 'ad_paused':
      return 'Pausado para anúncio...';
    case 'column_full':
      return `Coluna ${colNum} está cheia!`;
    case 'score_reset':
      return `Placar de ${boardLabel} zerado!`;
    case 'win_ai':
      return 'A Inteligência Artificial (Amarelo) venceu!';
    case 'win_player':
      return `Parabéns! Jogador ${player} (${player === 1 ? 'Vermelho' : 'Amarelo'}) venceu com ${winLen} em linha!`;
    case 'draw':
      return 'Empate! O tabuleiro ficou completamente cheio.';
  }
}
