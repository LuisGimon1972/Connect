export type BoardVariant = 'grid4' | 'grid5';
export type PlayerId = 1 | 2;
export type CellValue = 0 | PlayerId;
export type GameMode = 1 | 2 | 3;
export type GamePhase = 'idle' | 'playing' | 'ai_thinking' | 'ad_paused' | 'game_over';
export type MatchWinner = PlayerId | 'draw' | null;

export interface BoardConfig {
  variant: BoardVariant;
  label: string;
  cols: number;
  rows: number;
  winLength: number;
  colPrefs: number[];
}

export const BOARD_CONFIGS: Record<BoardVariant, BoardConfig> = {
  grid4: {
    variant: 'grid4',
    label: '4 em Linha (7×6)',
    cols: 7,
    rows: 6,
    winLength: 4,
    colPrefs: [3, 2, 4, 1, 5, 0, 6],
  },
  grid5: {
    variant: 'grid5',
    label: '5 em Linha (9×7)',
    cols: 9,
    rows: 7,
    winLength: 5,
    colPrefs: [4, 3, 5, 2, 6, 1, 7, 0, 8],
  },
};

export interface Scoreboard {
  p1: number;
  p2: number;
  draws: number;
}

export interface GridConnectSnapshot {
  variant: BoardVariant;
  cols: number;
  rows: number;
  winLength: number;
  board: CellValue[];
  turn: PlayerId;
  mode: GameMode;
  phase: GamePhase;
  gameStarted: boolean;
  gameOver: boolean;
  winner?: MatchWinner;
  score: Scoreboard;
  winningCells: number[];
  lastMoveIndex: number | null;
  statusMessage: string;
}
