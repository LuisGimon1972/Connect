import {
  formatStatusMessage,
  type StatusContext,
  type StatusEventKey,
  type SupportedGameLocale,
} from '../../i18n/gridConnectLocale';
import { GridConnectAudio } from './GridConnectAudio';
import { GridConnectCanvasRenderer } from './GridConnectCanvasRenderer';
import {
  BOARD_CONFIGS,
  type BoardConfig,
  type BoardVariant,
  type CellValue,
  type GameMode,
  type GamePhase,
  type GridConnectSnapshot,
  type MatchWinner,
  type PlayerId,
  type Scoreboard,
} from './gridConnectTypes';

export type { SupportedGameLocale as GridConnectLocale } from '../../i18n/gridConnectLocale';

const SCORE_STORAGE_PREFIX = 'grid_connect_game_score_v1_';

export class GridConnectEngine {
  private readonly audio = new GridConnectAudio();
  private readonly renderer = new GridConnectCanvasRenderer();

  private locale: SupportedGameLocale = 'en';
  private lastStatusKey: StatusEventKey = 'default_idle';
  private lastStatusContext: StatusContext = {};

  private sessionId = 0;
  private variant: BoardVariant = 'grid4';
  private board: CellValue[] = [];
  private turn: PlayerId = 1;
  private mode: GameMode = 1;
  private gameStarted = false;
  private gameOver = false;
  private winner: MatchWinner = null;
  private aiPending = false;
  private animatingMove = false;
  private adPaused = false;
  private aiTimerId: number | null = null;
  private winningCells: number[] = [];
  private lastMoveIndex: number | null = null;
  private statusMessage = formatStatusMessage('en', 'default_idle');

  private scoresByVariant: Record<BoardVariant, Scoreboard> = {
    grid4: { p1: 0, p2: 0, draws: 0 },
    grid5: { p1: 0, p2: 0, draws: 0 },
  };

  private onChange?: ((snapshot: GridConnectSnapshot) => void) | undefined;

  constructor(onChange?: (snapshot: GridConnectSnapshot) => void) {
    this.onChange = onChange;
    this.loadScore('grid4');
    this.loadScore('grid5');
    this.initEmptyBoard();
    this.setStatus('default_idle');
    this.emit();
  }

  private get config(): BoardConfig {
    return BOARD_CONFIGS[this.variant];
  }

  public setLocale(locale: SupportedGameLocale): void {
    if (this.locale === locale) return;
    this.locale = locale;
    this.refreshStatusMessage();
    this.emit();
  }

  private setStatus(key: StatusEventKey, ctx: StatusContext = {}): void {
    this.lastStatusKey = key;
    this.lastStatusContext = ctx;
    this.refreshStatusMessage();
  }

  private refreshStatusMessage(): void {
    this.statusMessage = formatStatusMessage(this.locale, this.lastStatusKey, {
      cols: this.config.cols,
      rows: this.config.rows,
      winLength: this.config.winLength,
      mode: this.mode,
      label: this.config.label,
      ...this.lastStatusContext,
    });
  }

  public attachCanvas(canvas: HTMLCanvasElement): void {
    this.renderer.attach(canvas);
    this.renderer.setSnapshot(this.getSnapshot());
  }

  public detachCanvas(): void {
    this.renderer.detach();
  }

  public resizeCanvas(): void {
    this.renderer.resize();
  }

  public dispose(): void {
    this.sessionId++;
    this.adPaused = false;
    this.clearAiTimer();
    this.renderer.detach();
    this.audio.dispose();
  }

  /** Integração GamePix: pausa IA, renderer e áudio durante anúncios ou evento pause */
  public setPausedForAd(paused: boolean): void {
    if (this.adPaused === paused) return;
    this.adPaused = paused;

    if (paused) {
      this.clearAiTimer();
      this.audio.suspendForAd();
      this.renderer.setPaused(true);
      return;
    }

    this.renderer.setPaused(false);
    this.audio.resumeAfterAd();

    if (this.gameStarted && !this.gameOver && !this.animatingMove && this.aiPending) {
      this.scheduleAiTurn();
    }
  }

  public toggleMute(): boolean {
    const next = this.audio.toggleMute();
    return next;
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public isSuspendedByAd(): boolean {
    return this.audio.isSuspendedByAd();
  }

  public handlePointerMove(clientX: number): void {
    if (this.adPaused) return;
    const col = this.renderer.getColFromClientX(clientX);
    this.renderer.setHoverCol(col);
  }

  public handlePointerLeave(): void {
    this.renderer.setHoverCol(null);
  }

  public handleCanvasClick(clientX: number): void {
    if (this.adPaused) return;
    const col = this.renderer.getColFromClientX(clientX);
    if (col === null) return;
    this.handleColumnClick(col);
  }

  public getSnapshot(): GridConnectSnapshot {
    const { cols, rows, winLength } = this.config;
    const phase: GamePhase = !this.gameStarted
      ? 'idle'
      : this.gameOver
        ? 'game_over'
        : this.aiPending || this.animatingMove
          ? 'ai_thinking'
          : 'playing';

    return {
      variant: this.variant,
      cols,
      rows,
      winLength,
      board: [...this.board],
      turn: this.turn,
      mode: this.mode,
      phase,
      gameStarted: this.gameStarted,
      gameOver: this.gameOver,
      winner: this.winner,
      score: { ...this.scoresByVariant[this.variant] },
      winningCells: [...this.winningCells],
      lastMoveIndex: this.lastMoveIndex,
      statusMessage: this.statusMessage,
    };
  }

  public setVariantAndStart(variant: BoardVariant): void {
    if (this.adPaused) return;
    this.variant = variant;
    this.startGame();
  }

  public setModeAndStart(mode: GameMode): void {
    if (this.adPaused) return;
    this.mode = mode;
    this.startGame();
  }

  public startGame(): void {
    if (this.adPaused) return;
    this.sessionId++;
    this.clearAiTimer();
    this.initEmptyBoard();
    this.turn = 1;
    this.gameStarted = true;
    this.gameOver = false;
    this.winner = null;
    this.aiPending = false;
    this.animatingMove = false;
    this.winningCells = [];
    this.lastMoveIndex = null;

    this.setStatus(this.mode === 1 ? 'turn_p1_human' : 'turn_p1_ai');
    this.emit();
  }

  public resetScore(): void {
    if (this.adPaused) return;
    this.scoresByVariant[this.variant] = { p1: 0, p2: 0, draws: 0 };
    this.saveScore(this.variant);
    this.audio.playInvalid();
    this.setStatus('score_reset');
    this.emit();
  }

  public handleColumnClick(col: number): void {
    if (this.adPaused || this.animatingMove) return;

    if (!this.gameStarted || this.gameOver) {
      this.startGame();
      if (this.gameOver) return;
    }

    if (this.mode > 1 && this.turn === 2) {
      this.setStatus('wait_ai');
      this.emit();
      return;
    }

    this.dropPiece(col);
  }

  private initEmptyBoard(): void {
    this.board = Array<CellValue>(this.config.cols * this.config.rows).fill(0);
  }

  private clearAiTimer(): void {
    if (this.aiTimerId !== null) {
      window.clearTimeout(this.aiTimerId);
      this.aiTimerId = null;
    }
  }

  private loadScore(variant: BoardVariant): void {
    try {
      const raw = window.localStorage.getItem(`${SCORE_STORAGE_PREFIX}${variant}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Scoreboard>;
      this.scoresByVariant[variant] = {
        p1: Number.isFinite(parsed.p1) ? Math.max(0, Number(parsed.p1)) : 0,
        p2: Number.isFinite(parsed.p2) ? Math.max(0, Number(parsed.p2)) : 0,
        draws: Number.isFinite(parsed.draws) ? Math.max(0, Number(parsed.draws)) : 0,
      };
    } catch {
      // Ignora falhas de acesso ao localStorage
    }
  }

  private saveScore(variant: BoardVariant): void {
    try {
      window.localStorage.setItem(
        `${SCORE_STORAGE_PREFIX}${variant}`,
        JSON.stringify(this.scoresByVariant[variant]),
      );
    } catch {
      // Ignora falhas de acesso ao localStorage
    }
  }

  private getCell(col: number, row: number): CellValue {
    return this.board[row * this.config.cols + col] ?? 0;
  }

  private setCell(col: number, row: number, val: CellValue): void {
    this.board[row * this.config.cols + col] = val;
  }

  private getNextOpenRow(col: number): number {
    for (let r = 0; r < this.config.rows; r++) {
      if (this.getCell(col, r) === 0) return r;
    }
    return -1;
  }

  private isBoardFull(): boolean {
    const topRow = this.config.rows - 1;
    for (let c = 0; c < this.config.cols; c++) {
      if (this.getCell(c, topRow) === 0) return false;
    }
    return true;
  }

  private findWinningLine(col: number, row: number, player: PlayerId): number[] {
    const { cols, rows, winLength } = this.config;
    const dirs: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ];

    for (const [dx, dy] of dirs) {
      const line: number[] = [row * cols + col];

      let step = 1;
      while (true) {
        const cx = col + dx * step;
        const cy = row + dy * step;
        if (cx >= 0 && cx < cols && cy >= 0 && cy < rows && this.getCell(cx, cy) === player) {
          line.push(cy * cols + cx);
          step++;
        } else {
          break;
        }
      }

      step = 1;
      while (true) {
        const cx = col - dx * step;
        const cy = row - dy * step;
        if (cx >= 0 && cx < cols && cy >= 0 && cy < rows && this.getCell(cx, cy) === player) {
          line.push(cy * cols + cx);
          step++;
        } else {
          break;
        }
      }

      if (line.length >= winLength) {
        return line;
      }
    }

    return [];
  }

  private simulateWin(col: number, player: PlayerId): boolean {
    const targetRow = this.getNextOpenRow(col);
    if (targetRow === -1) return false;

    this.setCell(col, targetRow, player);
    const won = this.findWinningLine(col, targetRow, player).length >= this.config.winLength;
    this.setCell(col, targetRow, 0);
    return won;
  }

  private countWinningMoves(player: PlayerId): number {
    let count = 0;
    for (let c = 0; c < this.config.cols; c++) {
      if (this.simulateWin(c, player)) count++;
    }
    return count;
  }

  private scheduleAiTurn(): void {
    const activeSession = this.sessionId;
    this.clearAiTimer();
    this.aiPending = true;
    this.setStatus('ai_thinking');
    this.emit();

    if (this.adPaused) return;

    this.aiTimerId = window.setTimeout(() => {
      this.aiTimerId = null;
      if (
        this.adPaused ||
        activeSession !== this.sessionId ||
        !this.gameStarted ||
        this.gameOver ||
        !this.aiPending
      ) {
        return;
      }
      this.aiPending = false;
      this.doAiTurn();
    }, 550);
  }

  private doAiTurn(): void {
    const { cols, rows, colPrefs } = this.config;
    const topRow = rows - 1;

    if (this.mode === 2) {
      const validCols: number[] = [];
      for (let c = 0; c < cols; c++) {
        if (this.getCell(c, topRow) === 0) {
          validCols.push(c);
        }
      }
      if (validCols.length > 0) {
        const randomIndex = Math.floor(Math.random() * validCols.length);
        const chosenCol = validCols[randomIndex];
        if (chosenCol !== undefined) {
          this.dropPiece(chosenCol);
        }
      }
      return;
    }

    if (this.mode === 3) {
      for (let c = 0; c < cols; c++) {
        if (this.simulateWin(c, 2)) {
          this.dropPiece(c);
          return;
        }
      }

      for (let c = 0; c < cols; c++) {
        if (this.simulateWin(c, 1)) {
          this.dropPiece(c);
          return;
        }
      }

      let bestCol = -1;
      let bestScore = -1_000_000;
      const centerCol = Math.floor(cols / 2);

      for (const c of colPrefs) {
        const r = this.getNextOpenRow(c);
        if (r === -1) continue;

        this.setCell(c, r, 2);

        let suicide = false;
        for (let hc = 0; hc < cols; hc++) {
          if (this.simulateWin(hc, 1)) {
            suicide = true;
            break;
          }
        }

        if (!suicide) {
          let score = 0;
          const distFromCenter = Math.abs(c - centerCol);
          score += Math.max(0, (centerCol - distFromCenter) * 14);

          const aiThreats = this.countWinningMoves(2);
          if (aiThreats > 1) score += 1200;
          else score += aiThreats * 120;

          let maxHumanThreats = 0;
          for (let hc = 0; hc < cols; hc++) {
            const hr = this.getNextOpenRow(hc);
            if (hr !== -1) {
              this.setCell(hc, hr, 1);
              const ht = this.countWinningMoves(1);
              if (ht > maxHumanThreats) maxHumanThreats = ht;
              this.setCell(hc, hr, 0);
            }
          }

          if (maxHumanThreats > 1) score -= 2200;
          else score -= maxHumanThreats * 60;

          if (score > bestScore) {
            bestScore = score;
            bestCol = c;
          }
        }

        this.setCell(c, r, 0);
      }

      if (bestCol !== -1) {
        this.dropPiece(bestCol);
        return;
      }

      for (const c of colPrefs) {
        if (this.getCell(c, topRow) === 0) {
          this.dropPiece(c);
          return;
        }
      }
    }
  }

  private dropPiece(col: number): void {
    if (this.adPaused || !this.gameStarted || this.gameOver || this.animatingMove) return;
    if (col < 0 || col >= this.config.cols) return;

    const targetRow = this.getNextOpenRow(col);
    if (targetRow === -1) {
      if (this.mode === 1 || this.turn === 1) {
        this.audio.playInvalid();
        this.setStatus('column_full', { col });
        this.emit();
      }
      return;
    }

    const activeSession = this.sessionId;
    const activePlayer = this.turn;
    const activeVariant = this.variant;
    this.setCell(col, targetRow, activePlayer);
    this.lastMoveIndex = targetRow * this.config.cols + col;
    this.animatingMove = true;

    this.audio.playDrop(activePlayer);
    this.emit();

    this.renderer.startFallingPiece(col, targetRow, activePlayer, () => {
      if (activeSession !== this.sessionId) return;
      this.animatingMove = false;
      if (!this.adPaused) {
        this.audio.playLand();
      }

      const winLine = this.findWinningLine(col, targetRow, activePlayer);
      if (winLine.length >= this.config.winLength) {
        this.gameOver = true;
        this.winner = activePlayer;
        this.winningCells = winLine;

        if (activePlayer === 1) {
          this.scoresByVariant[activeVariant].p1++;
        } else {
          this.scoresByVariant[activeVariant].p2++;
        }
        this.saveScore(activeVariant);

        if (!this.adPaused) {
          this.audio.playWin();
        }
        this.renderer.spawnVictoryConfetti();

        if (this.mode > 1 && activePlayer === 2) {
          this.setStatus('win_ai');
        } else {
          this.setStatus('win_player', { player: activePlayer });
        }

        this.emit();
        return;
      }

      if (this.isBoardFull()) {
        this.gameOver = true;
        this.winner = 'draw';
        this.scoresByVariant[activeVariant].draws++;
        this.saveScore(activeVariant);
        if (!this.adPaused) {
          this.audio.playDraw();
        }
        this.setStatus('draw');
        this.emit();
        return;
      }

      if (activePlayer === 1) {
        this.turn = 2;
        if (this.mode > 1) {
          this.scheduleAiTurn();
        } else {
          this.setStatus('turn_p2_human');
          this.emit();
        }
      } else {
        this.turn = 1;
        this.setStatus(this.mode === 1 ? 'turn_p1_human' : 'turn_p1_ai');
        this.emit();
      }
    });
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.renderer.setSnapshot(snap);
    this.onChange?.(snap);
  }
}
