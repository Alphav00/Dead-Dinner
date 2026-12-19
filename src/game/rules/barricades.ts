import {
  BOARD_UP_COST,
  BOARD_UP_HEALTH,
  BOARD_UP_INTERACT_RANGE,
  CREDITS_PER_KILL,
  ZOMBIE_SPAWN_POINTS,
  type SpawnPoint,
} from '../constants';

export interface BarricadeState {
  spawnIndex: number;
  hp: number;
  maxHp: number;
}

export type BoardUpRejectReason =
  | 'game_over'
  | 'paused'
  | 'not_between_waves'
  | 'invalid_spawn'
  | 'already_boarded'
  | 'too_far'
  | 'not_enough_credits';

export interface BoardUpInput {
  credits: number;
  betweenWaves: boolean;
  paused: boolean;
  gameOver: boolean;
  playerX: number;
  playerY: number;
  spawnIndex: number;
  barricades: readonly BarricadeState[];
  spawns?: readonly SpawnPoint[];
}

export type BoardUpEvaluation =
  | { ok: true }
  | { ok: false; reason: BoardUpRejectReason };

export type BoardUpResult =
  | {
      ok: true;
      credits: number;
      barricade: BarricadeState;
      barricades: BarricadeState[];
      spawnIndex: number;
    }
  | {
      ok: false;
      reason: BoardUpRejectReason;
      credits: number;
      barricades: BarricadeState[];
    };

export function addKillCredits(credits: number, perKill = CREDITS_PER_KILL): number {
  return credits + perKill;
}

export function isSpawnBoardable(
  spawnIndex: number,
  barricades: readonly BarricadeState[],
): boolean {
  return !barricades.some((barricade) => barricade.spawnIndex === spawnIndex);
}

export function getNearestUnboardedSpawn(
  playerX: number,
  playerY: number,
  barricades: readonly BarricadeState[],
  spawns: readonly SpawnPoint[] = ZOMBIE_SPAWN_POINTS,
  range = BOARD_UP_INTERACT_RANGE,
): number {
  let nearest = -1;
  let nearestDistance = Infinity;
  spawns.forEach((spawn, index) => {
    if (!isSpawnBoardable(index, barricades)) {
      return;
    }
    const distance = Math.hypot(spawn.x - playerX, spawn.y - playerY);
    if (distance <= range && distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
  });
  return nearest;
}

export function evaluateBoardUp(input: BoardUpInput): BoardUpEvaluation {
  const spawns = input.spawns ?? ZOMBIE_SPAWN_POINTS;
  if (input.gameOver) {
    return { ok: false, reason: 'game_over' };
  }
  if (input.paused) {
    return { ok: false, reason: 'paused' };
  }
  if (!input.betweenWaves) {
    return { ok: false, reason: 'not_between_waves' };
  }
  const spawn = spawns[input.spawnIndex];
  if (!spawn) {
    return { ok: false, reason: 'invalid_spawn' };
  }
  if (!isSpawnBoardable(input.spawnIndex, input.barricades)) {
    return { ok: false, reason: 'already_boarded' };
  }
  const distance = Math.hypot(spawn.x - input.playerX, spawn.y - input.playerY);
  if (distance > BOARD_UP_INTERACT_RANGE) {
    return { ok: false, reason: 'too_far' };
  }
  if (input.credits < BOARD_UP_COST) {
    return { ok: false, reason: 'not_enough_credits' };
  }
  return { ok: true };
}

export function buildBarricade(spawnIndex: number): BarricadeState {
  return { spawnIndex, hp: BOARD_UP_HEALTH, maxHp: BOARD_UP_HEALTH };
}

export function tryBuildBarricade(input: BoardUpInput): BoardUpResult {
  const evaluation = evaluateBoardUp(input);
  if (!evaluation.ok) {
    return {
      ok: false,
      reason: evaluation.reason,
      credits: input.credits,
      barricades: [...input.barricades],
    };
  }
  const barricade = buildBarricade(input.spawnIndex);
  return {
    ok: true,
    credits: input.credits - BOARD_UP_COST,
    barricade,
    barricades: [...input.barricades, barricade],
    spawnIndex: input.spawnIndex,
  };
}

export function damageBarricade(
  barricade: BarricadeState,
  amount = 1,
): { barricade: BarricadeState | null; destroyed: boolean } {
  const nextHp = Math.max(0, barricade.hp - Math.max(0, amount));
  if (nextHp <= 0) {
    return { barricade: null, destroyed: true };
  }
  return { barricade: { ...barricade, hp: nextHp }, destroyed: false };
}

/** 1 = intact, 2 = cracked, 3 = nearly broken. */
export function getBarricadeStage(hp: number): 1 | 2 | 3 {
  if (hp <= 1) {
    return 3;
  }
  if (hp <= 3) {
    return 2;
  }
  return 1;
}
