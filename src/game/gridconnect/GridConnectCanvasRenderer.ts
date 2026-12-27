import type { GridConnectSnapshot, PlayerId } from './gridConnectTypes';

interface FallingPiece {
  col: number;
  targetRow: number;
  player: PlayerId;
  currentY: number;
  velocityY: number;
  bounced: boolean;
  spinPhase: number;
  spinSpeed: number;
  onLand?: (() => void) | undefined;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
}

export class GridConnectCanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private paused = false;

  private hoverCol: number | null = null;
  private fallingPiece: FallingPiece | null = null;
  private particles: Particle[] = [];
  private snapshot: GridConnectSnapshot | null = null;

  private width = 620;
  private height = 540;

  public attach(canvas: HTMLCanvasElement): void {
    this.detach();
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    this.lastTime = performance.now();
    if (!this.paused) {
      this.startLoop();
    }
  }

  public detach(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.paused = false;
    this.fallingPiece = null;
    this.particles = [];
    this.hoverCol = null;
    this.canvas = null;
    this.ctx = null;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      return;
    }

    if (this.canvas && this.ctx && this.rafId === null) {
      this.lastTime = performance.now();
      this.startLoop();
    }
  }

  public resize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = Math.max(120, Math.floor(rect.width || 300));
    this.height = Math.max(100, Math.floor(rect.height || 200));

    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);

    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public setSnapshot(snapshot: GridConnectSnapshot): void {
    const prevSnapshot = this.snapshot;
    this.snapshot = snapshot;

    const boardCleared =
      prevSnapshot !== null &&
      (prevSnapshot.variant !== snapshot.variant ||
        prevSnapshot.cols !== snapshot.cols ||
        prevSnapshot.rows !== snapshot.rows ||
        (prevSnapshot.gameOver && !snapshot.gameOver && snapshot.lastMoveIndex === null));

    if (boardCleared) {
      this.fallingPiece = null;
      this.particles = [];
    } else if (
      this.fallingPiece &&
      (this.fallingPiece.col >= snapshot.cols || this.fallingPiece.targetRow >= snapshot.rows)
    ) {
      this.fallingPiece = null;
    }
  }

  public setHoverCol(col: number | null): void {
    this.hoverCol = col;
  }

  public getColFromClientX(clientX: number): number | null {
    if (!this.canvas || !this.snapshot) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0) return null;

    const scaleX = this.width / rect.width;
    const x = (clientX - rect.left) * scaleX;
    const metrics = this.getBoardMetrics(this.snapshot.cols, this.snapshot.rows);

    if (x < metrics.boardX || x > metrics.boardX + metrics.boardW) {
      return null;
    }

    const col = Math.floor((x - metrics.boardX) / metrics.cellSize);
    return col >= 0 && col < this.snapshot.cols ? col : null;
  }

  public startFallingPiece(
    col: number,
    targetRow: number,
    player: PlayerId,
    onLand?: () => void,
  ): void {
    if (!this.snapshot) return;
    const metrics = this.getBoardMetrics(this.snapshot.cols, this.snapshot.rows);

    const handleLand = (): void => {
      onLand?.();
      this.spawnLandSparks(col, targetRow, player);
    };

    const nextPiece: FallingPiece = {
      col,
      targetRow,
      player,
      currentY: metrics.topPreviewY,
      velocityY: 180,
      bounced: false,
      spinPhase: 0,
      spinSpeed: 10.5,
      onLand: handleLand,
    };

    this.fallingPiece = nextPiece;
  }

  public spawnVictoryConfetti(): void {
    const colors = ['#fbbf24', '#ef4444', '#facc15', '#38bdf8', '#34d399'];
    for (let i = 0; i < 75; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: -15 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 100,
        vy: 90 + Math.random() * 170,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length] ?? '#fbbf24',
        alpha: 1,
      });
    }
  }

  private spawnLandSparks(col: number, row: number, player: PlayerId): void {
    if (!this.snapshot || this.paused) return;
    const metrics = this.getBoardMetrics(this.snapshot.cols, this.snapshot.rows);
    const cx = metrics.boardX + col * metrics.cellSize + metrics.cellSize * 0.5;
    const cy = this.rowToCenterY(row, this.snapshot.rows, metrics);
    const baseColor = player === 1 ? '#fca5a5' : '#fef08a';

    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12;
      const speed = 60 + Math.random() * 80;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: 3 + Math.random() * 3,
        color: baseColor,
        alpha: 0.95,
      });
    }
  }

  private getBoardMetrics(cols: number, rows: number) {
    const padX = Math.max(6, Math.min(24, this.width * 0.04));
    const padBottom = Math.max(4, Math.min(18, this.height * 0.03));
    const topPreviewSpace = Math.max(18, Math.min(44, this.height * 0.12));

    const availW = Math.max(60, this.width - padX * 2);
    const availH = Math.max(60, this.height - topPreviewSpace - padBottom);

    const cellSize = Math.max(10, Math.floor(Math.min(availW / cols, availH / rows)));
    const boardW = cellSize * cols;
    const boardH = cellSize * rows;
    const boardX = Math.floor((this.width - boardW) / 2);
    const boardY = Math.floor(topPreviewSpace + (availH - boardH) / 2);
    const topPreviewY = Math.max(cellSize * 0.36, boardY - cellSize * 0.52);

    return { cellSize, boardW, boardH, boardX, boardY, topPreviewY };
  }

  private rowToCenterY(
    row: number,
    rows: number,
    metrics: ReturnType<GridConnectCanvasRenderer['getBoardMetrics']>,
  ): number {
    const visualRowFromTop = rows - 1 - row;
    return metrics.boardY + visualRowFromTop * metrics.cellSize + metrics.cellSize * 0.5;
  }

  private startLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const tick = (now: number) => {
      if (this.paused) {
        this.rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;

      this.update(dt);
      this.render();

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    if (this.fallingPiece && this.snapshot) {
      const metrics = this.getBoardMetrics(this.snapshot.cols, this.snapshot.rows);
      const targetY = this.rowToCenterY(this.fallingPiece.targetRow, this.snapshot.rows, metrics);
      const gravity = 2500;

      if (this.fallingPiece.currentY < metrics.topPreviewY) {
        this.fallingPiece.currentY = metrics.topPreviewY;
      }

      this.fallingPiece.velocityY += gravity * dt;
      this.fallingPiece.currentY += this.fallingPiece.velocityY * dt;
      this.fallingPiece.spinPhase += this.fallingPiece.spinSpeed * dt;
      this.fallingPiece.spinSpeed = Math.max(2.5, this.fallingPiece.spinSpeed - 6.5 * dt);

      if (this.fallingPiece.currentY >= targetY) {
        this.fallingPiece.currentY = targetY;

        if (!this.fallingPiece.bounced && Math.abs(this.fallingPiece.velocityY) > 220) {
          this.fallingPiece.bounced = true;
          this.fallingPiece.velocityY = -this.fallingPiece.velocityY * 0.28;
        } else {
          this.fallingPiece.spinPhase = 0;
          const finished = this.fallingPiece;
          this.fallingPiece = null;
          if (this.canvas && this.ctx && !this.paused) {
            finished.onLand?.();
          }
        }
      }
    }

    if (this.particles.length > 0) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        if (!p) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 240 * dt;
        p.alpha -= 0.65 * dt;

        if (p.alpha <= 0 || p.y > this.height + 30) {
          this.particles.splice(i, 1);
        }
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const snap = this.snapshot;
    if (!ctx || !snap) return;

    ctx.clearRect(0, 0, this.width, this.height);

    const { cols, rows } = snap;
    const metrics = this.getBoardMetrics(cols, rows);

    if (
      snap.phase === 'playing' &&
      !this.fallingPiece &&
      this.hoverCol !== null &&
      this.hoverCol >= 0 &&
      this.hoverCol < cols
    ) {
      const colX = metrics.boardX + this.hoverCol * metrics.cellSize;
      ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
      ctx.fillRect(colX, metrics.boardY, metrics.cellSize, metrics.boardH);

      const previewX = colX + metrics.cellSize * 0.5;
      this.draw3DDisc(
        ctx,
        previewX,
        metrics.topPreviewY,
        metrics.cellSize * 0.36,
        snap.turn,
        0.82,
        1,
      );
    }

    ctx.save();
    const boardGrad = ctx.createLinearGradient(
      metrics.boardX,
      metrics.boardY,
      metrics.boardX,
      metrics.boardY + metrics.boardH,
    );
    if (snap.variant === 'grid5') {
      boardGrad.addColorStop(0, '#2563eb');
      boardGrad.addColorStop(1, '#172554');
    } else {
      boardGrad.addColorStop(0, '#1d4ed8');
      boardGrad.addColorStop(1, '#1e3a8a');
    }

    ctx.fillStyle = boardGrad;
    this.roundRect(ctx, metrics.boardX, metrics.boardY, metrics.boardW, metrics.boardH, 14);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle =
      snap.variant === 'grid5' ? 'rgba(251, 191, 36, 0.45)' : 'rgba(147, 197, 253, 0.38)';
    ctx.stroke();
    ctx.restore();

    const radius = metrics.cellSize * 0.38;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = metrics.boardX + c * metrics.cellSize + metrics.cellSize * 0.5;
        const cy = this.rowToCenterY(r, rows, metrics);

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#050914';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, radius * 0.09);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.stroke();
        ctx.restore();

        const isCurrentlyFallingIntoSlot =
          this.fallingPiece !== null &&
          this.fallingPiece.col === c &&
          this.fallingPiece.targetRow === r;

        const cellVal = snap.board[idx] ?? 0;
        if (!isCurrentlyFallingIntoSlot && (cellVal === 1 || cellVal === 2)) {
          this.draw3DDisc(ctx, cx, cy, radius * 0.95, cellVal, 1, 1);

          if (snap.lastMoveIndex === idx && !snap.gameOver) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.fill();
            ctx.restore();
          }

          if (snap.winningCells.includes(idx)) {
            const pulse = 0.65 + Math.sin(this.elapsed * 8) * 0.35;
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, radius * 1.05, 0, Math.PI * 2);
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    if (this.fallingPiece) {
      const fx = metrics.boardX + this.fallingPiece.col * metrics.cellSize + metrics.cellSize * 0.5;
      const rawCos = Math.cos(this.fallingPiece.spinPhase);
      const scaleX = Math.max(0.18, Math.abs(rawCos));

      this.draw3DDisc(
        ctx,
        fx,
        this.fallingPiece.currentY,
        radius * 0.95,
        this.fallingPiece.player,
        1,
        scaleX,
      );
    }

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private draw3DDisc(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    player: PlayerId,
    alpha: number,
    scaleX: number,
  ): void {
    const rimThickness = Math.max(2, radius * 0.14);
    const isRed = player === 1;

    const rimColor = isRed ? '#5c1111' : '#6b3e06';
    const faceLight = isRed ? '#ff8a8a' : '#fef08a';
    const faceMid = isRed ? '#dc2626' : '#eab308';
    const faceDark = isRed ? '#881313' : '#92400e';
    const innerRing = isRed ? 'rgba(254, 202, 202, 0.45)' : 'rgba(254, 249, 195, 0.55)';

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);

    ctx.save();
    ctx.translate(radius * 0.08, radius * 0.12);
    ctx.scale(scaleX, 1);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(0, rimThickness * 0.65);
    ctx.scale(scaleX, 1);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = rimColor;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.scale(scaleX, 1);

    const grad = ctx.createRadialGradient(
      -radius * 0.32,
      -radius * 0.32,
      radius * 0.08,
      0,
      0,
      radius,
    );
    grad.addColorStop(0, faceLight);
    grad.addColorStop(0.55, faceMid);
    grad.addColorStop(1, faceDark);

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = Math.max(1.5, radius * 0.07);
    ctx.strokeStyle = innerRing;
    ctx.stroke();

    if (scaleX > 0.35) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.66, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.2, radius * 0.055);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(
      -radius * 0.22,
      -radius * 0.35,
      radius * 0.32,
      radius * 0.16,
      -0.45,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
