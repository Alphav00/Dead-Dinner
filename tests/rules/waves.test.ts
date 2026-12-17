import { describe, expect, it } from 'vitest';
import {
  BETWEEN_WAVE_DELAY,
  INITIAL_WAVE_DELAY,
  RUNNER_INTRODUCE_WAVE,
  SPAWN_JITTER,
  ZOMBIE_SPAWN_POINTS,
  getWaveSpawnInterval,
  getWaveZombieCount,
  getWaveZombieSpeed,
} from '../../src/game/constants';
import { createRng } from '../../src/game/rules/rng';
import {
  WaveDirector,
  createSpawnInstruction,
  getRunnerChance,
  getZombieStats,
  rollZombieType,
} from '../../src/game/rules/waves';

describe('wave formulas', () => {
  it('pins waves 1, 3, 5, and 10', () => {
    expect([
      getWaveZombieCount(1),
      getWaveZombieSpeed(1),
      getWaveSpawnInterval(1),
    ]).toEqual([7, 108, 1850]);
    expect([
      getWaveZombieCount(3),
      getWaveZombieSpeed(3),
      getWaveSpawnInterval(3),
    ]).toEqual([11, 124, 1550]);
    expect([
      getWaveZombieCount(5),
      getWaveZombieSpeed(5),
      getWaveSpawnInterval(5),
    ]).toEqual([15, 140, 1250]);
    expect([
      getWaveZombieCount(10),
      getWaveZombieSpeed(10),
      getWaveSpawnInterval(10),
    ]).toEqual([25, 180, 500]);
  });

  it('caps the spawn interval at 500 ms', () => {
    expect(getWaveSpawnInterval(11)).toBe(500);
    expect(getWaveSpawnInterval(50)).toBe(500);
  });
});

describe('zombie type rolls', () => {
  it('never rolls a runner before wave 3', () => {
    for (let wave = 1; wave < RUNNER_INTRODUCE_WAVE; wave += 1) {
      expect(getRunnerChance(wave)).toBe(0);
      const rng = createRng(123);
      for (let i = 0; i < 50; i += 1) {
        expect(rollZombieType(wave, rng)).toBe('basic');
      }
    }
  });

  it('rolls about 30% runners from wave 3 with a seeded source', () => {
    const rng = createRng(2026);
    const rolls = 4000;
    let runners = 0;
    for (let i = 0; i < rolls; i += 1) {
      if (rollZombieType(3, rng) === 'runner') {
        runners += 1;
      }
    }
    const rate = runners / rolls;
    expect(rate).toBeGreaterThan(0.27);
    expect(rate).toBeLessThan(0.33);
  });

  it('is deterministic for a given seed', () => {
    const a = createRng(77);
    const b = createRng(77);
    const sequenceA = Array.from({ length: 20 }, () => rollZombieType(4, a));
    const sequenceB = Array.from({ length: 20 }, () => rollZombieType(4, b));
    expect(sequenceA).toEqual(sequenceB);
  });

  it('gives runners 50 HP and 1.8x the wave speed', () => {
    expect(getZombieStats('basic', 3)).toEqual({ hp: 100, speed: 124 });
    const runner = getZombieStats('runner', 3);
    expect(runner.hp).toBe(50);
    expect(runner.speed).toBeCloseTo(124 * 1.8, 10);
  });
});

describe('spawn instructions', () => {
  it('uses one of the four entries and stays within the jitter box', () => {
    const rng = createRng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i += 1) {
      const spawnIndex = i % ZOMBIE_SPAWN_POINTS.length;
      seen.add(spawnIndex);
      const spawn = createSpawnInstruction(4, spawnIndex, rng);
      const point = ZOMBIE_SPAWN_POINTS[spawnIndex];
      expect(spawn.spawnIndex).toBe(spawnIndex);
      expect(Math.abs(spawn.x - point.x)).toBeLessThanOrEqual(SPAWN_JITTER);
      expect(Math.abs(spawn.y - point.y)).toBeLessThanOrEqual(SPAWN_JITTER);
      expect(['basic', 'runner']).toContain(spawn.type);
      expect(spawn.maxHp).toBe(spawn.hp);
    }
    expect(seen.size).toBe(4);
  });

  it('rejects an invalid entry index', () => {
    expect(() => createSpawnInstruction(1, 9, createRng(1))).toThrow(/Invalid spawn/);
  });
});

describe('WaveDirector', () => {
  it('waits 2 seconds before wave 1 and then starts it', () => {
    const director = new WaveDirector(createRng(1));
    expect(director.phase).toBe('initial');
    expect(director.update(INITIAL_WAVE_DELAY - 1).startedWave).toBeNull();
    const result = director.update(1);
    expect(result.startedWave).toBe(1);
    expect(director.wave).toBe(1);
    expect(director.total).toBe(7);
    expect(director.phase).toBe('active');
    expect(result.spawns).toHaveLength(0);
  });

  it('spawns one zombie at a time using the wave interval', () => {
    const director = new WaveDirector(createRng(5));
    director.forceWave(2);
    expect(director.update(0).spawns).toHaveLength(1);
    expect(director.spawned).toBe(1);

    // Wave 2 interval is 1700 ms.
    expect(director.update(1699).spawns).toHaveLength(0);
    expect(director.update(1).spawns).toHaveLength(1);
    expect(director.spawned).toBe(2);
  });

  it('keeps the leftover time after a spawn to avoid drift', () => {
    const director = new WaveDirector(createRng(5));
    director.forceWave(1); // Wave 1 interval is 1850 ms.
    expect(director.update(0).spawns).toHaveLength(1);
    expect(director.spawnTimer).toBe(1850);
    // A frame 10 ms late keeps the 10 ms overrun for the next spawn.
    expect(director.update(1860).spawns).toHaveLength(1);
    expect(director.spawnTimer).toBe(1840);
    // A very long frame does not bank extra spawns.
    expect(director.update(10_000).spawns).toHaveLength(1);
    expect(director.spawnTimer).toBe(1850);
  });

  it('ends a wave only after all zombies have spawned and died', () => {
    const director = new WaveDirector(createRng(11));
    director.forceWave(1);
    const total = director.total;

    for (let i = 0; i < total; i += 1) {
      const result = director.update(5000);
      expect(result.spawns).toHaveLength(1);
      expect(director.update(0).endedWave).toBeNull();
    }
    expect(director.spawned).toBe(total);
    expect(director.killed).toBe(0);
    expect(director.update(16).endedWave).toBeNull();

    for (let i = 0; i < total - 1; i += 1) {
      director.onZombieKilled();
    }
    expect(director.update(16).endedWave).toBeNull();
    expect(director.remaining).toBe(1);

    director.onZombieKilled();
    const ended = director.update(16);
    expect(ended.endedWave).toBe(1);
    expect(director.phase).toBe('between');
    expect(director.betweenTimer).toBe(BETWEEN_WAVE_DELAY);
    expect(director.remaining).toBe(0);
    expect(director.active).toBe(0);
  });

  it('starts the next wave after the 5 second break', () => {
    const director = new WaveDirector(createRng(3));
    director.forceWave(1);
    director.onZombieKilled(); // no spawns yet, so killed stays at 0
    expect(director.killed).toBe(0);

    director.forceBetween();
    expect(director.phase).toBe('between');
    expect(director.update(4999).startedWave).toBeNull();
    expect(director.update(1).startedWave).toBe(2);
    expect(director.total).toBe(9);
  });

  it('forceWave jumps to a requested wave', () => {
    const director = new WaveDirector(createRng(1));
    director.forceWave(10);
    expect(director.wave).toBe(10);
    expect(director.total).toBe(25);
    expect(director.phase).toBe('active');
  });

  it('reset clears wave counters, timers, and phase', () => {
    const director = new WaveDirector(createRng(2));
    director.forceWave(5);
    director.update(5000);
    director.onZombieKilled();
    director.reset();
    expect(director.snapshot()).toMatchObject({
      wave: 0,
      phase: 'initial',
      total: 0,
      spawned: 0,
      killed: 0,
      active: 0,
      remaining: 0,
      betweenWaves: true,
      waveActive: false,
      betweenTimer: INITIAL_WAVE_DELAY,
      spawnTimer: 0,
    });
  });

  it('does not spawn or advance after game over', () => {
    const director = new WaveDirector(createRng(2));
    director.forceWave(1);
    director.phase = 'gameOver';
    const result = director.update(10_000);
    expect(result).toEqual({ startedWave: null, endedWave: null, spawns: [] });
    expect(director.spawned).toBe(0);
  });
});
