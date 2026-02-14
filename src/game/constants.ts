// === MAP ===
export const MAP_WIDTH = 1280;
export const MAP_HEIGHT = 720;

// === PLAYER ===
export const PLAYER_SPEED = 300; // px/s
export const PLAYER_MAX_HP = 100;
export const PLAYER_SIZE = 32;
export const PLAYER_SHOOT_COOLDOWN = 200; // ms between shots
export const BULLET_SPEED = 800; // px/s
export const BULLET_DAMAGE = 34; // ~3 shots to kill basic zombie (100 HP)

// === ZOMBIES ===
export const ZOMBIE_BASE_SPEED = 100; // px/s
export const ZOMBIE_BASE_HP = 100;
export const ZOMBIE_SIZE = 32;
export const ZOMBIE_DAMAGE = 10; // damage per hit
export const ZOMBIE_ATTACK_COOLDOWN = 1000; // ms between attacks
export const ZOMBIE_SPAWN_INTERVAL = 2000; // ms between spawns
export const ZOMBIES_PER_WAVE_BASE = 5;

// === RUNNER ZOMBIE ===
export const RUNNER_SPEED_MULTIPLIER = 1.8;
export const RUNNER_HP_MULTIPLIER = 0.5;
export const RUNNER_INTRODUCE_WAVE = 3;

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

// === SPAWN POINTS (4 windows/doors around the diner) ===
export const ZOMBIE_SPAWN_POINTS = [
  { x: 64, y: 200, label: 'door-left' },
  { x: MAP_WIDTH - 64, y: 200, label: 'window-right' },
  { x: 64, y: MAP_HEIGHT - 100, label: 'window-left' },
  { x: MAP_WIDTH - 64, y: MAP_HEIGHT - 100, label: 'door-right' },
];

// === COLORS (for placeholder rendering) ===
export const COLORS = {
  player: 0x44aaff,
  zombie: 0x44cc44,
  runner: 0xff6644,
  bullet: 0xffff00,
  healthBar: 0xff0000,
  healthBarBg: 0x333333,
  boardUp: 0x8B4513,
  boardUpDamaged: 0xA0522D,
  floor: 0x3a3a2a,
  wall: 0x555544,
  spawnPoint: 0x664422,
};

// === JOYSTICK ===
export const JOYSTICK_RADIUS = 50;
export const JOYSTICK_BASE_ALPHA = 0.3;
