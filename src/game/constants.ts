// === MAP ===
export const MAP_WIDTH = 1280;
export const MAP_HEIGHT = 720;

// === SIMULATION ===
// Clamp large frame gaps (for example after resuming from the background).
export const MAX_STEP_DELTA_MS = 100;

// === PLAYER / COMBAT ===
export const PLAYER_SPEED = 300; // px/s
export const PLAYER_MAX_HP = 100;
export const PLAYER_SHOOT_COOLDOWN = 200; // ms between shots
export const BULLET_SPEED = 800; // px/s
export const BULLET_DAMAGE = 34; // 3 hits for a basic zombie, 2 for a runner
export const BULLET_POOL_SIZE = 50;
export const BULLET_BOUNDS_MARGIN = 10;
export const AIM_FIRE_THRESHOLD = 0.3;
export const AIM_FACE_THRESHOLD = 0.1;

// === ZOMBIES ===
export const ZOMBIE_BASE_SPEED = 100; // px/s
export const ZOMBIE_BASE_HP = 100;
export const ZOMBIE_DAMAGE = 10; // damage per hit
export const ZOMBIE_ATTACK_COOLDOWN = 1000; // ms between attacks
export const ZOMBIE_SPAWN_INTERVAL = 2000; // ms between spawns
export const ZOMBIES_PER_WAVE_BASE = 5;
export const ZOMBIE_BARRICADE_DETECT_RANGE = 120;
export const ZOMBIE_BARRICADE_ATTACK_RANGE = 40;

// === RUNNER ZOMBIE ===
export const RUNNER_SPEED_MULTIPLIER = 1.8;
export const RUNNER_HP_MULTIPLIER = 0.5;
export const RUNNER_INTRODUCE_WAVE = 3;
export const RUNNER_SPAWN_CHANCE = 0.3;

// === WAVE TIMING ===
export const INITIAL_WAVE_DELAY = 2000; // ms before wave 1
export const BETWEEN_WAVE_DELAY = 5000; // ms between waves
export const SPAWN_JITTER = 20; // +/- px around a entry point

// === SCORING ===
export const CREDITS_PER_KILL = 100;

// === BOARD UP ===
export const BOARD_UP_COST = 500;
export const BOARD_UP_HEALTH = 5; // hits before breaking
export const BOARD_UP_INTERACT_RANGE = 64;

// === WAVE SCALING ===
export function getWaveZombieCount(wave: number): number {
  return Math.floor(ZOMBIES_PER_WAVE_BASE + wave * 2);
}

export function getWaveZombieSpeed(wave: number): number {
  return ZOMBIE_BASE_SPEED * (1 + wave * 0.08);
}

export function getWaveSpawnInterval(wave: number): number {
  return Math.max(500, ZOMBIE_SPAWN_INTERVAL - wave * 150);
}

// === SPAWN POINTS (four windows/doors around the diner) ===
export interface SpawnPoint {
  x: number;
  y: number;
  label: string;
}

export const ZOMBIE_SPAWN_POINTS: SpawnPoint[] = [
  { x: 64, y: 200, label: 'door-left' },
  { x: MAP_WIDTH - 64, y: 200, label: 'window-right' },
  { x: 64, y: MAP_HEIGHT - 100, label: 'window-left' },
  { x: MAP_WIDTH - 64, y: MAP_HEIGHT - 100, label: 'door-right' },
];

// === TALL FIXTURES ===
// The counter and cloche sit against the top wall. Zombies and the player stay
// out of this zone so enemies never hide behind or stand on the fixture.
export const COUNTER_BLOCKER = { x: 416, y: 64, w: 384, h: 152 } as const;
export const COUNTER_AVOID_MARGIN = 18;

// === CHARACTER GRID (matches public/assets/kit/manifest.json) ===
export const CHARACTER_FRAME_SIZE = 96;
export const CHARACTER_FEET_ANCHOR = { x: 48, y: 80 } as const;
export const CHARACTER_HIT_RADIUS = 14;
export const CHARACTER_HITBOX_SIZE = 28;

// Clockwise from the bottom of the screen. This order is used by the kit.
export const DIRECTIONS = [
  'down',
  'down_right',
  'right',
  'up_right',
  'up',
  'up_left',
  'left',
  'down_left',
] as const;

export type DirectionName = (typeof DIRECTIONS)[number];

// === TOUCH CONTROLS ===
export const JOYSTICK_BASE_SIZE = 160;
export const JOYSTICK_THUMB_SIZE = 72;
export const JOYSTICK_MOVE_RADIUS = 56;
export const JOYSTICK_LEFT_X = 156;
export const JOYSTICK_RIGHT_X = MAP_WIDTH - 156;
export const JOYSTICK_BASE_Y = 548;
