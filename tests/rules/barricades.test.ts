import { describe, expect, it } from 'vitest';
import {
  BOARD_UP_COST,
  BOARD_UP_HEALTH,
  BOARD_UP_INTERACT_RANGE,
  ZOMBIE_SPAWN_POINTS,
} from '../../src/game/constants';
import {
  addKillCredits,
  buildBarricade,
  damageBarricade,
  evaluateBoardUp,
  getBarricadeStage,
  getNearestUnboardedSpawn,
  tryBuildBarricade,
  type BarricadeState,
  type BoardUpInput,
} from '../../src/game/rules/barricades';

const baseInput = (overrides: Partial<BoardUpInput> = {}): BoardUpInput => ({
  credits: 500,
  betweenWaves: true,
  paused: false,
  gameOver: false,
  playerX: 100,
  playerY: 200,
  spawnIndex: 0,
  barricades: [],
  ...overrides,
});

describe('credits and entry helpers', () => {
  it('starts at zero in a reset and adds 100 per kill', () => {
    expect(addKillCredits(0)).toBe(100);
    expect(addKillCredits(100)).toBe(200);
    expect(BOARD_UP_COST).toBe(500);
    expect(BOARD_UP_INTERACT_RANGE).toBe(64);
  });

  it('finds the nearest unboarded entry within 64 px', () => {
    const spawn = ZOMBIE_SPAWN_POINTS[0];
    expect(getNearestUnboardedSpawn(spawn.x + 64, spawn.y, [])).toBe(0);
    expect(getNearestUnboardedSpawn(spawn.x + 64.01, spawn.y, [])).toBe(-1);
    expect(getNearestUnboardedSpawn(spawn.x, spawn.y, [buildBarricade(0)])).toBe(-1);
    expect(getNearestUnboardedSpawn(640, 360, [])).toBe(-1);
  });

  it('picks the closest of two nearby entries', () => {
    const spawns = [
      { x: 0, y: 0, label: 'left' },
      { x: 20, y: 0, label: 'right' },
    ];
    expect(getNearestUnboardedSpawn(14, 0, [], spawns)).toBe(1);
    expect(getNearestUnboardedSpawn(6, 0, [], spawns)).toBe(0);
    expect(getNearestUnboardedSpawn(6, 0, [buildBarricade(0)], spawns)).toBe(1);
  });
});

describe('board-up gating', () => {
  it('allows a valid build at exactly 64 px and 500 credits', () => {
    const spawn = ZOMBIE_SPAWN_POINTS[0];
    const result = tryBuildBarricade(
      baseInput({ playerX: spawn.x + 64, credits: 500 }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.credits).toBe(0);
      expect(result.barricade).toEqual({ spawnIndex: 0, hp: 5, maxHp: 5 });
      expect(result.barricades).toHaveLength(1);
      expect(result.spawnIndex).toBe(0);
    }
  });

  it('rejects mid-wave builds', () => {
    const evaluation = evaluateBoardUp(baseInput({ betweenWaves: false }));
    expect(evaluation).toEqual({ ok: false, reason: 'not_between_waves' });
    const result = tryBuildBarricade(baseInput({ betweenWaves: false, credits: 900 }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('not_between_waves');
      expect(result.credits).toBe(900);
      expect(result.barricades).toEqual([]);
    }
  });

  it('rejects pause and game-over states first', () => {
    expect(evaluateBoardUp(baseInput({ paused: true }))).toEqual({
      ok: false,
      reason: 'paused',
    });
    expect(evaluateBoardUp(baseInput({ gameOver: true }))).toEqual({
      ok: false,
      reason: 'game_over',
    });
  });

  it('rejects when the player is more than 64 px away', () => {
    const spawn = ZOMBIE_SPAWN_POINTS[0];
    expect(
      evaluateBoardUp(
        baseInput({ playerX: spawn.x + 64.01, playerY: spawn.y }),
      ),
    ).toEqual({ ok: false, reason: 'too_far' });
  });

  it('rejects fewer than 500 credits', () => {
    const evaluation = evaluateBoardUp(baseInput({ credits: 499 }));
    expect(evaluation).toEqual({ ok: false, reason: 'not_enough_credits' });
    const result = tryBuildBarricade(baseInput({ credits: 499 }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.credits).toBe(499);
      expect(result.barricades).toEqual([]);
    }
  });

  it('rejects an invalid or already boarded entry', () => {
    expect(evaluateBoardUp(baseInput({ spawnIndex: -1 }))).toEqual({
      ok: false,
      reason: 'invalid_spawn',
    });
    expect(evaluateBoardUp(baseInput({ spawnIndex: 4 }))).toEqual({
      ok: false,
      reason: 'invalid_spawn',
    });
    const first = tryBuildBarricade(baseInput({ credits: 1000 }));
    expect(first.ok).toBe(true);
    if (first.ok) {
      const second = tryBuildBarricade(
        baseInput({
          credits: first.credits,
          barricades: first.barricades,
        }),
      );
      expect(second.ok).toBe(false);
      if (!second.ok) {
        expect(second.reason).toBe('already_boarded');
        expect(second.credits).toBe(500);
        expect(second.barricades).toHaveLength(1);
      }
    }
  });

  it('allows one barricade per entry', () => {
    const first = tryBuildBarricade(baseInput({ credits: 1000, spawnIndex: 0 }));
    expect(first.ok).toBe(true);
    if (first.ok) {
      const second = tryBuildBarricade(
        baseInput({
          credits: first.credits,
          spawnIndex: 1,
          playerX: ZOMBIE_SPAWN_POINTS[1].x - 20,
          playerY: ZOMBIE_SPAWN_POINTS[1].y,
          barricades: first.barricades,
        }),
      );
      expect(second.ok).toBe(true);
      if (second.ok) {
        expect(second.credits).toBe(0);
        expect(second.barricades.map((item) => item.spawnIndex)).toEqual([0, 1]);
      }
    }
  });

  it('does not change the input barricade list', () => {
    const existing: BarricadeState[] = [buildBarricade(2)];
    const result = tryBuildBarricade(baseInput({ barricades: existing }));
    expect(result.ok).toBe(true);
    expect(existing).toHaveLength(1);
  });
});

describe('barricade damage', () => {
  it('gives 5 HP and damages one point at a time', () => {
    let barricade = buildBarricade(0);
    expect(BOARD_UP_HEALTH).toBe(5);
    for (let hp = 4; hp >= 1; hp -= 1) {
      const result = damageBarricade(barricade);
      expect(result.destroyed).toBe(false);
      expect(result.barricade?.hp).toBe(hp);
      barricade = result.barricade!;
    }
    const broken = damageBarricade(barricade);
    expect(broken).toEqual({ barricade: null, destroyed: true });
  });

  it('maps HP to three visual stages', () => {
    expect([5, 4, 3, 2, 1, 0].map(getBarricadeStage)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});
