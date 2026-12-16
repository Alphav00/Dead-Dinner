import {
  AIM_FACE_THRESHOLD,
  AIM_FIRE_THRESHOLD,
  BULLET_BOUNDS_MARGIN,
  BULLET_DAMAGE,
  BULLET_POOL_SIZE,
  BULLET_SPEED,
  DIRECTIONS,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_SHOOT_COOLDOWN,
  PLAYER_SPEED,
  ZOMBIE_ATTACK_COOLDOWN,
  ZOMBIE_BARRICADE_ATTACK_RANGE,
  ZOMBIE_BARRICADE_DETECT_RANGE,
  ZOMBIE_DAMAGE,
  type DirectionName,
} from '../constants';

export interface Vec2 {
  x: number;
  y: number;
}

export interface AimState {
  magnitude: number;
  angle: number | null;
  firing: boolean;
  facing: boolean;
}

export interface PointTarget {
  x: number;
  y: number;
}

/**
 * Offsets from the hero's feet to the blaster muzzle, one per facing.
 * These values are mirrored in public/assets/kit/manifest.json and tested.
 */
export const HERO_MUZZLE_POINTS: Record<DirectionName, Vec2> = {
  down: { x: 8, y: -8 },
  down_right: { x: 24, y: -16 },
  right: { x: 28, y: -34 },
  up_right: { x: 22, y: -42 },
  up: { x: 12, y: -44 },
  up_left: { x: -12, y: -44 },
  left: { x: -28, y: -34 },
  down_left: { x: -24, y: -16 },
};

export const DIRECTION_VECTORS: Record<DirectionName, Vec2> = {
  down: { x: 0, y: 1 },
  down_right: { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  right: { x: 1, y: 0 },
  up_right: { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
  up: { x: 0, y: -1 },
  up_left: { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
  left: { x: -1, y: 0 },
  down_left: { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
};

/** Turn joystick input into a velocity. Length is clamped to 1 and scaled to speed. */
export function getPlayerVelocity(
  inputX: number,
  inputY: number,
  speed = PLAYER_SPEED,
): Vec2 {
  const magnitude = Math.hypot(inputX, inputY);
  if (magnitude === 0) {
    return { x: 0, y: 0 };
  }
  const scale = Math.min(1, magnitude) / magnitude;
  return {
    x: inputX * scale * speed,
    y: inputY * scale * speed,
  };
}

export function getAimState(x: number, y: number): AimState {
  const magnitude = Math.hypot(x, y);
  return {
    magnitude,
    angle: magnitude > 0 ? Math.atan2(y, x) : null,
    firing: magnitude > AIM_FIRE_THRESHOLD,
    facing: magnitude > AIM_FACE_THRESHOLD,
  };
}

/** Map a movement or aim vector to one of the eight kit facings. */
export function directionFromVector(dx: number, dy: number): DirectionName {
  if (dx === 0 && dy === 0) {
    return 'down';
  }
  const angle = Math.atan2(dy, dx);
  return directionFromAngle(angle);
}

export function directionFromAngle(angle: number): DirectionName {
  const index = Math.round((Math.PI / 2 - angle) / (Math.PI / 4));
  const wrapped = ((index % DIRECTIONS.length) + DIRECTIONS.length) % DIRECTIONS.length;
  return DIRECTIONS[wrapped];
}

export function canFire(
  lastShotTime: number | null,
  now: number,
  cooldown = PLAYER_SHOOT_COOLDOWN,
): boolean {
  return lastShotTime === null || now - lastShotTime >= cooldown;
}

export function getShotVelocity(angle: number, speed = BULLET_SPEED): Vec2 {
  return {
    x: Math.cos(angle) * speed,
    y: Math.sin(angle) * speed,
  };
}

export function getMuzzlePosition(feetX: number, feetY: number, facing: DirectionName): Vec2 {
  const offset = HERO_MUZZLE_POINTS[facing];
  return { x: feetX + offset.x, y: feetY + offset.y };
}

export function getBulletPoolLimit(): number {
  return BULLET_POOL_SIZE;
}

export function isBulletOutOfBounds(
  x: number,
  y: number,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
  margin = BULLET_BOUNDS_MARGIN,
): boolean {
  return x < -margin || x > width + margin || y < -margin || y > height + margin;
}

export function hitsToKill(maxHp: number, damage = BULLET_DAMAGE): number {
  return Math.max(1, Math.ceil(maxHp / damage));
}

export function resolveBulletHit(
  hp: number,
  damage = BULLET_DAMAGE,
): { hp: number; killed: boolean } {
  const next = hp - damage;
  if (next <= 0) {
    return { hp: 0, killed: true };
  }
  return { hp: next, killed: false };
}

export function applyPlayerDamage(
  hp: number,
  damage = ZOMBIE_DAMAGE,
): { hp: number; dead: boolean } {
  const next = Math.max(0, hp - damage);
  return { hp: next, dead: next <= 0 };
}

export function canZombieAttack(
  lastAttackTime: number | null,
  now: number,
  cooldown = ZOMBIE_ATTACK_COOLDOWN,
): boolean {
  return lastAttackTime === null || now - lastAttackTime >= cooldown;
}

export function isBarricadeWithinDetectRange(distance: number): boolean {
  return distance <= ZOMBIE_BARRICADE_DETECT_RANGE;
}

export function isBarricadeWithinAttackRange(distance: number): boolean {
  return distance <= ZOMBIE_BARRICADE_ATTACK_RANGE;
}

export function findNearestBarricadeInRange<T extends PointTarget>(
  x: number,
  y: number,
  targets: readonly T[],
  range = ZOMBIE_BARRICADE_DETECT_RANGE,
): T | null {
  let nearest: T | null = null;
  let nearestDistance = Infinity;
  for (const target of targets) {
    const distance = Math.hypot(target.x - x, target.y - y);
    if (distance <= range && distance < nearestDistance) {
      nearest = target;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** Normalized direction from one point to another, or zero when they coincide. */
export function getChaseDirection(from: PointTarget, to: PointTarget): Vec2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) {
    return { x: 0, y: 0 };
  }
  return { x: dx / distance, y: dy / distance };
}

export function getChaseVelocity(
  from: PointTarget,
  to: PointTarget,
  speed: number,
): Vec2 {
  const direction = getChaseDirection(from, to);
  return { x: direction.x * speed, y: direction.y * speed };
}
