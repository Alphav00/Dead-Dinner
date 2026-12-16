import { describe, expect, it } from 'vitest';
import {
  AIM_FACE_THRESHOLD,
  AIM_FIRE_THRESHOLD,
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
} from '../../src/game/constants';
import {
  HERO_MUZZLE_POINTS,
  applyPlayerDamage,
  canFire,
  canZombieAttack,
  directionFromAngle,
  directionFromVector,
  findNearestBarricadeInRange,
  getAimState,
  getBulletPoolLimit,
  getChaseDirection,
  getChaseVelocity,
  getMuzzlePosition,
  getPlayerVelocity,
  getShotVelocity,
  hitsToKill,
  isBarricadeWithinAttackRange,
  isBarricadeWithinDetectRange,
  isBulletOutOfBounds,
  resolveBulletHit,
} from '../../src/game/rules/combat';

describe('player movement', () => {
  it('moves at 300 px/s on a cardinal direction', () => {
    expect(getPlayerVelocity(1, 0)).toEqual({ x: 300, y: 0 });
    expect(getPlayerVelocity(0, -1)).toEqual({ x: 0, y: -300 });
  });

  it('normalizes diagonal input to 300 px/s', () => {
    const velocity = getPlayerVelocity(1, 1);
    expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(PLAYER_SPEED, 6);
    expect(velocity.x).toBeCloseTo(300 / Math.sqrt(2), 6);
    expect(velocity.y).toBeCloseTo(300 / Math.sqrt(2), 6);
  });

  it('scales analog input without exceeding top speed', () => {
    expect(getPlayerVelocity(0.5, 0)).toEqual({ x: 150, y: 0 });
    expect(getPlayerVelocity(0, 0)).toEqual({ x: 0, y: 0 });
    const wild = getPlayerVelocity(10, 0);
    expect(Math.hypot(wild.x, wild.y)).toBeCloseTo(300, 6);
  });
});

describe('aim thresholds', () => {
  it('fires only above 0.3 and faces above 0.1', () => {
    expect(getAimState(AIM_FIRE_THRESHOLD, 0).firing).toBe(false);
    expect(getAimState(AIM_FIRE_THRESHOLD + 0.001, 0).firing).toBe(true);
    expect(getAimState(AIM_FACE_THRESHOLD, 0).facing).toBe(false);
    expect(getAimState(AIM_FACE_THRESHOLD + 0.001, 0).facing).toBe(true);
  });

  it('returns an aim angle and null when there is no input', () => {
    const aim = getAimState(1, 1);
    expect(aim.angle).toBeCloseTo(Math.PI / 4, 6);
    expect(aim.facing).toBe(true);
    expect(aim.firing).toBe(true);
    expect(getAimState(0, 0)).toEqual({
      magnitude: 0,
      angle: null,
      firing: false,
      facing: false,
    });
  });
});

describe('eight-direction facing', () => {
  it('maps vectors clockwise from down', () => {
    expect(directionFromVector(0, 1)).toBe('down');
    expect(directionFromVector(1, 1)).toBe('down_right');
    expect(directionFromVector(1, 0)).toBe('right');
    expect(directionFromVector(1, -1)).toBe('up_right');
    expect(directionFromVector(0, -1)).toBe('up');
    expect(directionFromVector(-1, -1)).toBe('up_left');
    expect(directionFromVector(-1, 0)).toBe('left');
    expect(directionFromVector(-1, 1)).toBe('down_left');
  });

  it('covers all eight angles and defaults zero to down', () => {
    const angles = [
      Math.PI / 2,
      Math.PI / 4,
      0,
      -Math.PI / 4,
      -Math.PI / 2,
      (-3 * Math.PI) / 4,
      Math.PI,
      (3 * Math.PI) / 4,
    ];
    expect(angles.map(directionFromAngle)).toEqual([...DIRECTIONS]);
    expect(directionFromAngle(Math.PI * 4)).toBe('right');
    expect(directionFromVector(0, 0)).toBe('down');
  });
});

describe('shooting rules', () => {
  it('enforces a 200 ms gap and allows the first shot', () => {
    expect(canFire(null, 0)).toBe(true);
    expect(canFire(1000, 1000 + PLAYER_SHOOT_COOLDOWN - 1)).toBe(false);
    expect(canFire(1000, 1000 + PLAYER_SHOOT_COOLDOWN)).toBe(true);
  });

  it('fires at 800 px/s in the aim direction', () => {
    expect(getShotVelocity(0)).toEqual({ x: BULLET_SPEED, y: 0 });
    const down = getShotVelocity(Math.PI / 2);
    expect(down.x).toBeCloseTo(0, 6);
    expect(down.y).toBeCloseTo(BULLET_SPEED, 6);
  });

  it('takes the muzzle point from the hero feet', () => {
    expect(getMuzzlePosition(640, 360, 'right')).toEqual({
      x: 640 + HERO_MUZZLE_POINTS.right.x,
      y: 360 + HERO_MUZZLE_POINTS.right.y,
    });
    expect(getMuzzlePosition(640, 360, 'up')).toEqual({ x: 652, y: 316 });
    expect(Object.keys(HERO_MUZZLE_POINTS)).toEqual([...DIRECTIONS]);
  });

  it('exposes a 50-bullet pool and map cleanup', () => {
    expect(getBulletPoolLimit()).toBe(50);
    expect(BULLET_POOL_SIZE).toBe(50);
    expect(isBulletOutOfBounds(-10, 100)).toBe(false);
    expect(isBulletOutOfBounds(-11, 100)).toBe(true);
    expect(isBulletOutOfBounds(MAP_WIDTH + 10, 100)).toBe(false);
    expect(isBulletOutOfBounds(MAP_WIDTH + 11, 100)).toBe(true);
    expect(isBulletOutOfBounds(100, MAP_HEIGHT + 11)).toBe(true);
    expect(isBulletOutOfBounds(100, -11)).toBe(true);
  });
});

describe('damage rules', () => {
  it('kills a basic zombie in 3 hits and a runner in 2', () => {
    expect(hitsToKill(100)).toBe(3);
    expect(hitsToKill(50)).toBe(2);

    let basic = 100;
    let result = resolveBulletHit(basic);
    expect(result).toEqual({ hp: 66, killed: false });
    basic = result.hp;
    result = resolveBulletHit(basic);
    expect(result).toEqual({ hp: 32, killed: false });
    basic = result.hp;
    result = resolveBulletHit(basic);
    expect(result).toEqual({ hp: 0, killed: true });

    let runner = 50;
    runner = resolveBulletHit(runner).hp;
    expect(runner).toBe(16);
    expect(resolveBulletHit(runner)).toEqual({ hp: 0, killed: true });
    expect(BULLET_DAMAGE).toBe(34);
  });

  it('applies 10 player damage per hit and stops at zero', () => {
    expect(applyPlayerDamage(100)).toEqual({ hp: 90, dead: false });
    expect(applyPlayerDamage(10)).toEqual({ hp: 0, dead: true });
    expect(applyPlayerDamage(5)).toEqual({ hp: 0, dead: true });
  });

  it('uses a 1000 ms cooldown for zombie attacks', () => {
    expect(canZombieAttack(null, 0)).toBe(true);
    expect(canZombieAttack(500, 500 + ZOMBIE_ATTACK_COOLDOWN - 1)).toBe(false);
    expect(canZombieAttack(500, 500 + ZOMBIE_ATTACK_COOLDOWN)).toBe(true);
  });
});

describe('zombie targeting and movement', () => {
  const barricades = [
    { id: 0, x: 0, y: 0, hp: 5 },
    { id: 1, x: 120, y: 0, hp: 5 },
    { id: 2, x: 300, y: 0, hp: 5 },
  ];

  it('detects a barricade within 120 px and attacks within 40 px', () => {
    expect(ZOMBIE_BARRICADE_DETECT_RANGE).toBe(120);
    expect(ZOMBIE_BARRICADE_ATTACK_RANGE).toBe(40);
    expect(isBarricadeWithinDetectRange(120)).toBe(true);
    expect(isBarricadeWithinDetectRange(120.1)).toBe(false);
    expect(isBarricadeWithinAttackRange(40)).toBe(true);
    expect(isBarricadeWithinAttackRange(40.1)).toBe(false);
  });

  it('picks the nearest barricade inside range', () => {
    expect(findNearestBarricadeInRange(-10, 0, barricades)?.id).toBe(0);
    expect(findNearestBarricadeInRange(280, 0, barricades)?.id).toBe(2);
    expect(findNearestBarricadeInRange(500, 500, barricades)).toBeNull();
  });

  it('chases the player with a normalized direction', () => {
    expect(getChaseDirection({ x: 0, y: 0 }, { x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
    expect(getChaseDirection({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: 0, y: 0 });
    const velocity = getChaseVelocity({ x: 0, y: 0 }, { x: 3, y: 4 }, 100);
    expect(velocity.x).toBeCloseTo(60, 6);
    expect(velocity.y).toBeCloseTo(80, 6);
  });
});
