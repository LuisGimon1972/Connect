export interface ToneOptions {
  type: OscillatorType;
  startFreq: number;
  endFreq?: number;
  ramp?: 'linear' | 'exponential';
  attackGain?: number;
  attackTime?: number;
  peakGain: number;
  duration: number;
  stopAfter: number;
  offsetSec?: number;
}

export class GridConnectAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private suspendedByAd = false;
  private disposed = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted && !this.suspendedByAd && !this.disposed && this.ctx?.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignora bloqueio de autoplay antes do gesto do usuário
      });
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isSuspendedByAd(): boolean {
    return this.suspendedByAd;
  }

  /** Chamar no onPause do GamePix / antes de exibir interstitial ou reward */
  public suspendForAd(): void {
    if (this.disposed || this.suspendedByAd) return;
    this.suspendedByAd = true;

    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {
        // Ignora falhas ao suspender o AudioContext
      });
    }
  }

  /** Chamar no onResume do GamePix / após fechar o anúncio */
  public resumeAfterAd(): void {
    if (this.disposed || !this.suspendedByAd) return;
    this.suspendedByAd = false;

    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignora bloqueio de autoplay antes do gesto do usuário
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.suspendedByAd = false;
    if (this.ctx) {
      const currentCtx = this.ctx;
      this.ctx = null;
      void currentCtx.close().catch(() => {
        // Ignora falhas ao encerrar o AudioContext
      });
    }
  }

  public playDrop(player: 1 | 2): void {
    const startFreq = player === 1 ? 360 : 420;
    this.playTone({
      type: 'triangle',
      startFreq,
      endFreq: 115,
      ramp: 'exponential',
      peakGain: 0.18,
      duration: 0.15,
      stopAfter: 0.16,
    });
  }

  public playLand(): void {
    this.playTone({
      type: 'sine',
      startFreq: 150,
      endFreq: 68,
      ramp: 'exponential',
      peakGain: 0.22,
      duration: 0.09,
      stopAfter: 0.095,
    });
  }

  public playInvalid(): void {
    this.playTone({
      type: 'sawtooth',
      startFreq: 190,
      endFreq: 130,
      ramp: 'linear',
      peakGain: 0.1,
      duration: 0.13,
      stopAfter: 0.14,
    });
  }

  public playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      this.playTone({
        type: 'triangle',
        startFreq: freq,
        attackGain: 0.0001,
        attackTime: 0.02,
        peakGain: 0.18,
        duration: 0.28,
        stopAfter: 0.3,
        offsetSec: idx * 0.1,
      });
    });
  }

  public playDraw(): void {
    const notes = [392.0, 349.23, 329.63];
    notes.forEach((freq, idx) => {
      this.playTone({
        type: 'sine',
        startFreq: freq,
        peakGain: 0.14,
        duration: 0.22,
        stopAfter: 0.24,
        offsetSec: idx * 0.14,
      });
    });
  }

  private playTone(opts: ToneOptions): void {
    if (this.muted || this.suspendedByAd || this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const duration = Math.max(0.01, opts.duration);
    const stopAfter = Math.max(duration, opts.stopAfter);
    const start = ctx.currentTime + Math.max(0, opts.offsetSec ?? 0);
    const endTime = start + duration;
    const stopTime = start + stopAfter;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(1, opts.startFreq), start);

    if (opts.endFreq !== undefined) {
      const targetFreq = Math.max(1, opts.endFreq);
      if (opts.ramp === 'linear') {
        osc.frequency.linearRampToValueAtTime(targetFreq, endTime);
      } else {
        osc.frequency.exponentialRampToValueAtTime(targetFreq, endTime);
      }
    }

    const peakGain = Math.max(0.0001, opts.peakGain);
    let releaseStart = start;

    if (opts.attackGain !== undefined && opts.attackTime !== undefined) {
      const attackEnd = Math.min(endTime, start + Math.max(0.001, opts.attackTime));
      gain.gain.setValueAtTime(Math.max(0.0001, opts.attackGain), start);
      gain.gain.linearRampToValueAtTime(peakGain, attackEnd);
      releaseStart = attackEnd;
    } else {
      gain.gain.setValueAtTime(peakGain, start);
    }

    if (endTime > releaseStart) {
      gain.gain.exponentialRampToValueAtTime(0.0001, endTime);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(start);
    osc.stop(stopTime);
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || this.suspendedByAd || typeof window === 'undefined') return null;

    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignora bloqueio de autoplay antes do gesto do usuário
      });
    }

    return this.ctx;
  }
}
