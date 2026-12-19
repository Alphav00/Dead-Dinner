import {
  BETWEEN_WAVE_DELAY,
  INITIAL_WAVE_DELAY,
  RUNNER_HP_MULTIPLIER,
  RUNNER_INTRODUCE_WAVE,
  RUNNER_SPAWN_CHANCE,
  RUNNER_SPEED_MULTIPLIER,
  SPAWN_JITTER,
  ZOMBIE_BASE_HP,
  ZOMBIE_SPAWN_POINTS,
  getWaveSpawnInterval,
  getWaveZombieCount,
  getWaveZombieSpeed,
  type SpawnPoint,
} from '../constants';
import { createRng, randomInt, type Rng } from './rng';

export type ZombieType = 'basic' | 'runner';
export type WavePhase = 'initial' | 'between' | 'active' | 'gameOver';

export interface SpawnInstruction {
  type: ZombieType;
  spawnIndex: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
}

export interface WaveUpdate {
  startedWave: number | null;
  endedWave: number | null;
  spawns: SpawnInstruction[];
}

export interface WaveSnapshot {
  wave: number;
  phase: WavePhase;
  total: number;
  spawned: number;
  killed: number;
  active: number;
  remaining: number;
  betweenWaves: boolean;
  waveActive: boolean;
  betweenTimer: number;
  spawnTimer: number;
}

export { getWaveZombieCount, getWaveZombieSpeed, getWaveSpawnInterval };

export function getRunnerChance(wave: number): number {
  return wave >= RUNNER_INTRODUCE_WAVE ? RUNNER_SPAWN_CHANCE : 0;
}

export function getZombieStats(type: ZombieType, wave: number): { hp: number; speed: number } {
  const waveSpeed = getWaveZombieSpeed(wave);
  if (type === 'runner') {
    return {
      hp: ZOMBIE_BASE_HP * RUNNER_HP_MULTIPLIER,
      speed: waveSpeed * RUNNER_SPEED_MULTIPLIER,
    };
  }
  return { hp: ZOMBIE_BASE_HP, speed: waveSpeed };
}

/**
 * Roll a zombie type. Randomness is consumed only from wave 3 on, which keeps
 * the sequence identical to the original game for waves 1 and 2.
 */
export function rollZombieType(wave: number, rng: Rng): ZombieType {
  if (wave >= RUNNER_INTRODUCE_WAVE && rng() < RUNNER_SPAWN_CHANCE) {
    return 'runner';
  }
  return 'basic';
}

export function createSpawnInstruction(
  wave: number,
  spawnIndex: number,
  rng: Rng,
  spawnPoints: readonly SpawnPoint[] = ZOMBIE_SPAWN_POINTS,
): SpawnInstruction {
  const point = spawnPoints[spawnIndex];
  if (!point) {
    throw new Error(`Invalid spawn index: ${spawnIndex}`);
  }
  const type = rollZombieType(wave, rng);
  const stats = getZombieStats(type, wave);
  const jitterX = randomInt(rng, -SPAWN_JITTER, SPAWN_JITTER);
  const jitterY = randomInt(rng, -SPAWN_JITTER, SPAWN_JITTER);
  return {
    type,
    spawnIndex,
    x: point.x + jitterX,
    y: point.y + jitterY,
    hp: stats.hp,
    maxHp: stats.hp,
    speed: stats.speed,
  };
}

/**
 * Pure wave state machine. It does not know about Phaser, sprites, or sound.
 * Call update(deltaMs) once per frame, create a sprite for each spawn, and
 * call onZombieKilled() when a zombie dies.
 */
export class WaveDirector {
  wave = 0;
  phase: WavePhase = 'initial';
  total = 0;
  spawned = 0;
  killed = 0;
  betweenTimer: number;
  spawnTimer = 0;

  private readonly rng: Rng;
  private readonly spawnPoints: readonly SpawnPoint[];

  constructor(
    rng: Rng = createRng(Date.now()),
    options: { initialDelay?: number; spawnPoints?: readonly SpawnPoint[] } = {},
  ) {
    this.rng = rng;
    this.spawnPoints = options.spawnPoints ?? ZOMBIE_SPAWN_POINTS;
    this.betweenTimer = options.initialDelay ?? INITIAL_WAVE_DELAY;
  }

  get active(): number {
    return Math.max(0, this.spawned - this.killed);
  }

  get remaining(): number {
    return Math.max(0, this.total - this.killed);
  }

  get betweenWaves(): boolean {
    return this.phase === 'initial' || this.phase === 'between';
  }

  get waveActive(): boolean {
    return this.phase === 'active';
  }

  reset(initialDelay = INITIAL_WAVE_DELAY): void {
    this.wave = 0;
    this.phase = 'initial';
    this.total = 0;
    this.spawned = 0;
    this.killed = 0;
    this.betweenTimer = initialDelay;
    this.spawnTimer = 0;
  }

  startNextWave(): { wave: number } {
    this.wave += 1;
    this.total = getWaveZombieCount(this.wave);
    this.spawned = 0;
    this.killed = 0;
    this.phase = 'active';
    this.spawnTimer = 0;
    return { wave: this.wave };
  }

  /** Directly enter an active wave. Used by tests, screenshots, and stress scenes. */
  forceWave(wave: number): { wave: number } {
    this.wave = Math.max(0, wave - 1);
    return this.startNextWave();
  }

  forceBetween(delayMs = BETWEEN_WAVE_DELAY): void {
    this.phase = 'between';
    this.betweenTimer = delayMs;
  }

  /** Advance the wave state. Returns at most one spawn per call, like the game loop. */
  update(deltaMs: number): WaveUpdate {
    const result: WaveUpdate = { startedWave: null, endedWave: null, spawns: [] };
    const delta = Math.max(0, deltaMs);

    if (this.phase === 'gameOver') {
      return result;
    }

    if (this.phase === 'initial' || this.phase === 'between') {
      this.betweenTimer -= delta;
      if (this.betweenTimer <= 0) {
        result.startedWave = this.startNextWave().wave;
      }
      return result;
    }

    if (this.phase !== 'active') {
      return result;
    }

    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0 && this.spawned < this.total) {
      const spawnIndex = Math.floor(this.rng() * this.spawnPoints.length);
      result.spawns.push(createSpawnInstruction(this.wave, spawnIndex, this.rng, this.spawnPoints));
      this.spawned += 1;
      // Keep the leftover time so spawns do not drift by one frame per zombie.
      const interval = getWaveSpawnInterval(this.wave);
      this.spawnTimer += interval;
      if (this.spawnTimer <= 0) {
        // A long frame (for example after a pause) cannot bank extra spawns.
        this.spawnTimer = interval;
      }
    }

    if (this.spawned >= this.total && this.killed >= this.spawned) {
      this.phase = 'between';
      this.betweenTimer = BETWEEN_WAVE_DELAY;
      result.endedWave = this.wave;
    }

    return result;
  }

  onZombieKilled(): void {
    this.killed = Math.min(this.spawned, this.killed + 1);
  }

  snapshot(): WaveSnapshot {
    return {
      wave: this.wave,
      phase: this.phase,
      total: this.total,
      spawned: this.spawned,
      killed: this.killed,
      active: this.active,
      remaining: this.remaining,
      betweenWaves: this.betweenWaves,
      waveActive: this.waveActive,
      betweenTimer: this.betweenTimer,
      spawnTimer: this.spawnTimer,
    };
  }
}
