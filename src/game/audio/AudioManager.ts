import type { AudioIndex } from '../kit';

export interface GameplayAudioState {
  phase: string;
  waveActive: boolean;
  lowHealth: boolean;
  gameOver: boolean;
}

export interface AudioSnapshot {
  unlocked: boolean;
  ctxState: string;
  decodedCount: number;
  expectedCount: number;
  decodeErrors: string[];
  loopsStarted: boolean;
  paused: boolean;
  baseGain: number;
  chaseGain: number;
  lowHealthGain: number;
  ambienceGain: number;
  gameOverStingCount: number;
  lastSfx: string | null;
  sfxPlayedCount: number;
  state: GameplayAudioState;
}

type LoopKey = 'base' | 'chase' | 'ambience' | 'lowHealth';

const SFX_GAINS: Record<string, number> = {
  playerStep: 0.2,
  blaster: 0.34,
  bulletImpact: 0.26,
  zombieGroan: 0.2,
  runnerSqueal: 0.24,
  zombieHit: 0.3,
  zombieDie: 0.32,
  boardHit: 0.36,
  player_hurt: 0.46,
  player_death: 0.5,
  zombie_spawn: 0.26,
  board_build: 0.42,
  board_break: 0.46,
  credit_tick: 0.28,
  wave_start: 0.4,
  wave_clear: 0.44,
  ui_tap: 0.3,
  ui_denied: 0.32,
};

const MASTER_GAIN = 0.85;

export class AudioManager {
  private readonly index: AudioIndex;
  private readonly baseUrl: string;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private files = new Map<string, string>();
  private unlocked = false;
  private loopsStarted = false;
  private paused = false;
  private sources: Partial<Record<LoopKey, AudioBufferSourceNode>> = {};
  private gains: Partial<Record<LoopKey, GainNode>> = {};
  private targetGains: Record<LoopKey, number> = { base: 0, chase: 0, ambience: 0, lowHealth: 0 };
  private decodeErrors: string[] = [];
  private state: GameplayAudioState = { phase: 'initial', waveActive: false, lowHealth: false, gameOver: false };
  private groupCounters: Record<string, number> = {};
  private lastSfx: string | null = null;
  private sfxPlayedCount = 0;
  private gameOverStingCount = 0;
  private disposed = false;

  constructor(index: AudioIndex, baseUrl: string) {
    this.index = index;
    this.baseUrl = baseUrl;
    this.collectFiles();
    window.addEventListener('pointerdown', this.handleGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', this.handleGesture, { capture: true, passive: true });
    window.addEventListener('keydown', this.handleGesture, { capture: true });
  }

  private collectFiles(): void {
    for (const [name, entry] of Object.entries(this.index.sfx)) {
      this.files.set(`sfx:${name}`, entry.file);
    }
    this.files.set('loop:lowHealth', this.index.loops.lowHealth.file);
    this.files.set('music:base', this.index.music.base.file);
    this.files.set('music:chase', this.index.music.chase.file);
    this.files.set('music:gameOver', this.index.music.gameOver.file);
    this.files.set('ambience:diner', this.index.ambience.diner.file);
  }

  private handleGesture = (): void => {
    if (this.disposed) return;
    if (!this.unlocked) {
      this.unlock();
      return;
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this.paused && !this.state.gameOver) {
      void this.ctx.resume().catch(() => undefined);
    }
  };

  private unlock(): void {
    if (this.unlocked || this.disposed) return;
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
      return;
    }
    this.unlocked = true;
    this.buildGraph();
    void this.ctx.resume().catch(() => undefined);
    void this.decodeAll();
  }

  private buildGraph(): void {
    if (!this.ctx) return;
    this.master = this.ctx.createGain();
    this.master.gain.value = MASTER_GAIN;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.92;
    this.sfxBus.connect(this.master);
  }

  private async decodeAll(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const entries = [...this.files.entries()];
    let cursor = 0;
    const worker = async (): Promise<void> => {
      while (cursor < entries.length) {
        const [key, rel] = entries[cursor];
        cursor += 1;
        try {
          const res = await fetch(`${this.baseUrl}${rel}`);
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = await res.arrayBuffer();
          const buffer = await ctx.decodeAudioData(data);
          this.buffers.set(key, buffer);
        } catch (error) {
          this.decodeErrors.push(`${rel}: ${String(error)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: 5 }, () => worker()));
    if (this.disposed) return;
    if (this.decodeErrors.length === 0) {
      this.startLoops();
    }
  }

  private startLoops(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.loopsStarted) return;
    const needed: Array<[LoopKey, string]> = [
      ['base', 'music:base'],
      ['chase', 'music:chase'],
      ['ambience', 'ambience:diner'],
      ['lowHealth', 'loop:lowHealth'],
    ];
    for (const [, key] of needed) {
      if (!this.buffers.has(key)) return;
    }
    const startAt = ctx.currentTime + 0.05;
    for (const [loopKey, bufferKey] of needed) {
      const src = ctx.createBufferSource();
      src.buffer = this.buffers.get(bufferKey)!;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(master);
      src.start(startAt);
      this.sources[loopKey] = src;
      this.gains[loopKey] = gain;
    }
    this.loopsStarted = true;
    this.applyState(true);
  }

  private stopLoops(): void {
    for (const key of Object.keys(this.sources) as LoopKey[]) {
      const src = this.sources[key];
      if (src) {
        try {
          src.stop();
        } catch {
          // already stopped
        }
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      }
      const gain = this.gains[key];
      if (gain) {
        try {
          gain.disconnect();
        } catch {
          // ignore
        }
      }
    }
    this.sources = {};
    this.gains = {};
    this.targetGains = { base: 0, chase: 0, ambience: 0, lowHealth: 0 };
    this.loopsStarted = false;
  }

  private setLoopGain(key: LoopKey, target: number, immediate = false): void {
    const ctx = this.ctx;
    const gain = this.gains[key];
    if (!ctx || !gain) return;
    this.targetGains[key] = target;
    const now = ctx.currentTime;
    const param = gain.gain;
    if (immediate) {
      param.cancelScheduledValues(now);
      param.setValueAtTime(target, now);
      return;
    }
    param.cancelScheduledValues(now);
    param.setTargetAtTime(target, now, 0.12);
  }

  private applyState(immediate = false): void {
    if (!this.loopsStarted || !this.ctx) return;
    const active = !this.state.gameOver && this.state.phase !== 'gameOver';
    const music = this.index.music;
    this.setLoopGain('base', active ? music.base.gain : 0, immediate);
    this.setLoopGain('chase', active && this.state.waveActive ? music.chase.gain : 0, immediate);
    this.setLoopGain('ambience', active ? this.index.ambience.diner.gain : 0, immediate);
    this.setLoopGain(
      'lowHealth',
      active && this.state.lowHealth ? this.index.loops.lowHealth.gain : 0,
      immediate,
    );
  }

  setGameplayState(next: GameplayAudioState): void {
    const previous = this.state;
    this.state = { ...next };
    if (next.gameOver && !previous.gameOver) {
      this.onGameOver();
      return;
    }
    this.applyState();
  }

  private onGameOver(): void {
    this.applyState();
    this.playGameOverSting();
  }

  startNewRun(): void {
    this.groupCounters = {};
    this.state = { phase: 'initial', waveActive: false, lowHealth: false, gameOver: false };
    if (!this.ctx) return;
    this.stopLoops();
    this.startLoops();
    this.applyState(true);
  }

  private playGameOverSting(): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.paused) return;
    const buffer = this.buffers.get('music:gameOver');
    if (!buffer) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = this.index.music.gameOver.gain;
      src.connect(gain);
      gain.connect(bus);
      src.start();
      this.gameOverStingCount += 1;
      this.lastSfx = 'game_over_sting';
    } catch {
      // ignore playback failure
    }
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    const ctx = this.ctx;
    if (!ctx) return;
    if (paused) {
      void ctx.suspend().catch(() => undefined);
    } else {
      void ctx.resume().catch(() => undefined);
      this.applyState();
    }
  }

  /** Play a one-shot SFX by exact name or by one of audio.json's groups. */
  playSfx(nameOrGroup: string): boolean {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || !this.unlocked || this.paused) return false;
    if (this.state.gameOver && !nameOrGroup.startsWith('ui_')) return false;
    let name = nameOrGroup;
    let gainKey = nameOrGroup;
    const group = this.index.groups[nameOrGroup];
    if (group && group.length > 0) {
      const index = (this.groupCounters[nameOrGroup] ?? 0) % group.length;
      this.groupCounters[nameOrGroup] = index + 1;
      name = group[index];
      gainKey = nameOrGroup;
    }
    if (!this.index.sfx[name]) return false;
    const buffer = this.buffers.get(`sfx:${name}`);
    if (!buffer) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    const gainValue = SFX_GAINS[gainKey] ?? SFX_GAINS[name] ?? 0.3;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      src.connect(gain);
      gain.connect(bus);
      src.start();
      this.lastSfx = name;
      this.sfxPlayedCount += 1;
      return true;
    } catch {
      return false;
    }
  }

  private gainValue(key: LoopKey): number {
    return Number((this.targetGains[key] ?? 0).toFixed(3));
  }

  snapshot(): AudioSnapshot {
    return {
      unlocked: this.unlocked,
      ctxState: this.ctx ? this.ctx.state : 'none',
      decodedCount: this.buffers.size,
      expectedCount: this.files.size,
      decodeErrors: [...this.decodeErrors],
      loopsStarted: this.loopsStarted,
      paused: this.paused,
      baseGain: this.gainValue('base'),
      chaseGain: this.gainValue('chase'),
      lowHealthGain: this.gainValue('lowHealth'),
      ambienceGain: this.gainValue('ambience'),
      gameOverStingCount: this.gameOverStingCount,
      lastSfx: this.lastSfx,
      sfxPlayedCount: this.sfxPlayedCount,
      state: { ...this.state },
    };
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('pointerdown', this.handleGesture, { capture: true });
    window.removeEventListener('touchstart', this.handleGesture, { capture: true });
    window.removeEventListener('keydown', this.handleGesture, { capture: true });
    this.stopLoops();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
