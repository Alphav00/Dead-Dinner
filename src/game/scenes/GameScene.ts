import Phaser from 'phaser';
import {
  BOARD_UP_COST,
  BOARD_UP_INTERACT_RANGE,
  BULLET_DAMAGE,
  BULLET_BOUNDS_MARGIN,
  BULLET_POOL_SIZE,
  BULLET_SPEED,
  CHARACTER_FEET_ANCHOR,
  CHARACTER_HIT_RADIUS,
  COUNTER_AVOID_MARGIN,
  COUNTER_BLOCKER,
  CREDITS_PER_KILL,
  INITIAL_WAVE_DELAY,
  JOYSTICK_MOVE_RADIUS,
  MAX_STEP_DELTA_MS,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_MAX_HP,
  PLAYER_SHOOT_COOLDOWN,
  PLAYER_SPEED,
  ZOMBIE_ATTACK_COOLDOWN,
  ZOMBIE_BARRICADE_ATTACK_RANGE,
  ZOMBIE_BARRICADE_DETECT_RANGE,
  ZOMBIE_DAMAGE,
  ZOMBIE_SPAWN_POINTS,
  type DirectionName,
} from '../constants';
import {
  applyPlayerDamage,
  canFire,
  canZombieAttack,
  directionFromAngle,
  directionFromVector,
  findNearestBarricadeInRange,
  getAimState,
  getMuzzlePosition,
  getPlayerVelocity,
  getShotVelocity,
  isBulletOutOfBounds,
  resolveBulletHit,
} from '../rules/combat';
import {
  addKillCredits,
  damageBarricade,
  evaluateBoardUp,
  getBarricadeStage,
  getNearestUnboardedSpawn,
  tryBuildBarricade,
  type BarricadeState,
  type BoardUpInput,
  type BoardUpRejectReason,
} from '../rules/barricades';
import {
  createInputState,
  createResetState,
  createSessionState,
  endSession,
  isBetweenWaves,
  pauseSession,
  resumeSession,
  setPlayPhase,
  type InputState,
  type SessionState,
} from '../rules/session';
import { WaveDirector, getZombieStats, type SpawnInstruction } from '../rules/waves';
import { createRng, randomInt, type Rng } from '../rules/rng';
import type { AudioIndex, KitManifest } from '../kit';
import type { AudioManager } from '../audio/AudioManager';
import { HUD_LAYOUT, isUiPointerBlocked } from '../hudLayout';
import type { HudSnapshot } from '../hudTypes';

type ZombieKind = 'basic' | 'runner';
type ZombieState = 'move' | 'attack' | 'die';

interface ZombieRuntime {
  id: number;
  kind: ZombieKind;
  sprite: Phaser.GameObjects.Sprite;
  hp: number;
  maxHp: number;
  speed: number;
  spawnIndex: number;
  lastAttackTime: number | null;
  targetBarricade: number | null;
  state: ZombieState;
  dir: DirectionName;
  animKey: string;
  flashUntil: number;
  dyingSince: number | null;
  groanAt: number;
}

interface BarricadeRuntime {
  spawnIndex: number;
  hp: number;
  maxHp: number;
  side: 'left' | 'right';
  frame: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  flashUntil: number;
}

interface BulletSlot {
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
}

export interface ZombieSpawnOptions {
  x?: number;
  y?: number;
  kind?: ZombieKind;
  hp?: number;
  maxHp?: number;
  speed?: number;
  spawnIndex?: number;
}

const PLAYER_MIN_X = 78;
const PLAYER_MAX_X = MAP_WIDTH - 78;
const PLAYER_MIN_Y = 88;
const PLAYER_MAX_Y = MAP_HEIGHT - 72;
const ZOMBIE_MIN_X = 56;
const ZOMBIE_MAX_X = MAP_WIDTH - 56;
const ZOMBIE_MIN_Y = 74;
const ZOMBIE_MAX_Y = MAP_HEIGHT - 68;
const PLAYER_TOUCH_RANGE = CHARACTER_HIT_RADIUS * 2;
const PLAYER_SPAWN_X = 640;
const PLAYER_SPAWN_Y = 388;
const PLAYER_FEET_ORIGIN_Y = CHARACTER_FEET_ANCHOR.y / 96;
const FOOTSTEP_INTERVAL = 260;
const GAME_OVER_DELAY = 1100;

const FLOOR_SPECIALS: Record<string, string> = {
  '3,6': 'floor_worn',
  '15,4': 'floor_cracked',
  '12,7': 'floor_spill',
  '1,4': 'floor_mat',
};

const FLOOR_DECALS: Array<[string, number, number]> = [
  ['decal_slime', 11, 5],
  ['decal_footprints', 7, 8],
  ['decal_fries', 14, 9],
];

// Top wall row is 64px tall. The HUD sits over most of it, so only the windows
// and doors live here; the neon signs and posters decorate the bottom wall.
const TOP_WALL_OVERLAYS: Array<{ frame: string; x: number; y: number; box: string }> = [
  { frame: 'window_left', x: 96, y: 32, box: 'tiles' },
  { frame: 'window_right', x: 160, y: 32, box: 'tiles' },
  { frame: 'door_left', x: 608, y: 32, box: 'tiles' },
  { frame: 'door_right', x: 672, y: 32, box: 'tiles' },
];

// Bottom wall row (y=656..720) stays visible under the HUD and joysticks.
const BOTTOM_WALL_OVERLAYS: Array<{ frame: string; x: number; y: number; box: string }> = [
  { frame: 'neon_sign_c', x: 292, y: 688, box: 'props' },
  { frame: 'neon_sign_b', x: 496, y: 688, box: 'props' },
  { frame: 'poster_a', x: 608, y: 688, box: 'tiles' },
  { frame: 'poster_b', x: 688, y: 688, box: 'tiles' },
  { frame: 'neon_sign_d', x: 800, y: 688, box: 'props' },
  { frame: 'neon_sign_a', x: 980, y: 688, box: 'props' },
];

const PROP_PLACEMENTS: Array<{ frame: string; left: number; top: number }> = [
  { frame: 'counter_left', left: 416, top: 120 },
  { frame: 'counter_mid', left: 480, top: 120 },
  { frame: 'counter_mid', left: 608, top: 120 },
  { frame: 'counter_right', left: 736, top: 120 },
  { frame: 'pie_case', left: 592, top: 84 },
  { frame: 'jukebox', left: 1096, top: 96 },
  { frame: 'table_a', left: 300, top: 372 },
  { frame: 'table_b', left: 820, top: 372 },
  { frame: 'table_a', left: 568, top: 498 },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isInCounterBlocker(x: number, y: number, margin = COUNTER_AVOID_MARGIN): boolean {
  return (
    x > COUNTER_BLOCKER.x - margin &&
    x < COUNTER_BLOCKER.x + COUNTER_BLOCKER.w + margin &&
    y > COUNTER_BLOCKER.y - margin &&
    y < COUNTER_BLOCKER.y + COUNTER_BLOCKER.h + margin
  );
}

function resolveCounterOverlap(x: number, y: number): { x: number; y: number } {
  if (!isInCounterBlocker(x, y)) return { x, y };
  const left = COUNTER_BLOCKER.x - COUNTER_AVOID_MARGIN;
  const right = COUNTER_BLOCKER.x + COUNTER_BLOCKER.w + COUNTER_AVOID_MARGIN;
  const bottom = COUNTER_BLOCKER.y + COUNTER_BLOCKER.h + COUNTER_AVOID_MARGIN;
  const dl = x - left;
  const dr = right - x;
  const db = bottom - y;
  if (dl <= dr && dl <= db) return { x: left, y };
  if (dr <= db) return { x: right, y };
  return { x, y: bottom };
}

function segmentIntersectsRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  if (x0 > left && x0 < right && y0 > top && y0 < bottom) return true;
  if (x1 > left && x1 < right && y1 > top && y1 < bottom) return true;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-9) return q > 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (!clip(-dx, x0 - left)) return false;
  if (!clip(dx, right - x0)) return false;
  if (!clip(-dy, y0 - top)) return false;
  if (!clip(dy, bottom - y0)) return false;
  return t0 < t1;
}

function segmentCircle(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  radius: number,
): { t: number; x: number; y: number } | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const a = dx * dx + dy * dy;
  const c = fx * fx + fy * fy - radius * radius;
  if (a < 1e-9) {
    return c <= 0 ? { t: 0, x: x0, y: y0 } : null;
  }
  const b = 2 * (fx * dx + fy * dy);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  let t = (-b - root) / (2 * a);
  if (t < 0) {
    t = 0;
  }
  if (t > 1) return null;
  if (c > 0 && (-b + root) / (2 * a) < 0) return null;
  return { t, x: x0 + dx * t, y: y0 + dy * t };
}

export class GameScene extends Phaser.Scene {
  private manifest!: KitManifest;
  private audioIndex!: AudioIndex;
  private audio!: AudioManager;

  private seedValue = 1;
  private rng!: Rng;
  private director!: WaveDirector;

  private session: SessionState = createSessionState();
  private inputState: InputState = createInputState();
  private playerHp = PLAYER_MAX_HP;
  private credits = 0;
  private lastShotTime: number | null = null;
  private aimAngle = 0;
  private facing: DirectionName = 'down';
  private elapsedMs = 0;
  private hurtAnimUntil = 0;
  private playerDead = false;
  private playerMoving = false;
  // Read by the e2e snapshot; gameplay code does not need it.
  playerFiring = false;
  private stepTimer = 0;
  private shotsFired = 0;
  private wavesHeld = false;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private zombies: ZombieRuntime[] = [];
  private nextZombieId = 1;
  private barricades = new Map<number, BarricadeRuntime>();
  private bullets: BulletSlot[] = [];

  private stickBases: { left: { x: number; y: number }; right: { x: number; y: number } } = {
    left: { x: HUD_LAYOUT.joysticks.left.x, y: HUD_LAYOUT.joysticks.left.y },
    right: { x: HUD_LAYOUT.joysticks.right.x, y: HUD_LAYOUT.joysticks.right.y },
  };
  private joyBaseL!: Phaser.GameObjects.Image;
  private joyThumbL!: Phaser.GameObjects.Image;
  private joyBaseR!: Phaser.GameObjects.Image;
  private joyThumbR!: Phaser.GameObjects.Image;
  private joysticksVisible = true;

  private keys: Record<string, Phaser.Input.Keyboard.Key> | null = null;
  private runReady = false;
  private gameOverAt: number | null = null;
  private gameOverLaunched = false;
  private nextGroanAt = 0;
  private lastAudioKey = '';

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data?: { seed?: number }): void {
    const supplied = data && typeof data.seed === 'number' && Number.isFinite(data.seed) ? data.seed >>> 0 : 0;
    const fresh = supplied !== 0 ? supplied : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
    this.seedValue = fresh;
  }

  create(): void {
    const manifest = this.registry.get('kit-manifest') as KitManifest | undefined;
    const audioIndex = this.registry.get('kit-audio-index') as AudioIndex | undefined;
    const audio = this.registry.get('audio') as AudioManager | undefined;
    if (!manifest || !audioIndex || !audio) {
      // eslint-disable-next-line no-console
      console.error('GameScene cannot start: kit not loaded');
      return;
    }
    this.manifest = manifest;
    this.audioIndex = audioIndex;
    this.audio = audio;

    // Reset fields owned by the session rules, then the scene-only fields.
    const reset = createResetState();
    this.session = reset.session;
    this.inputState = reset.input;
    this.playerHp = reset.hp;
    this.credits = reset.credits;
    this.lastShotTime = reset.lastShotTime;
    this.aimAngle = reset.aimAngle;
    this.facing = reset.facing;
    this.elapsedMs = 0;
    this.hurtAnimUntil = 0;
    this.playerDead = false;
    this.playerMoving = false;
    this.playerFiring = false;
    this.stepTimer = 0;
    this.shotsFired = 0;
    this.wavesHeld = false;
    this.zombies = [];
    this.nextZombieId = 1;
    this.barricades.clear();
    this.bullets = [];
    this.stickBases = {
      left: { x: HUD_LAYOUT.joysticks.left.x, y: HUD_LAYOUT.joysticks.left.y },
      right: { x: HUD_LAYOUT.joysticks.right.x, y: HUD_LAYOUT.joysticks.right.y },
    };
    this.joysticksVisible = true;
    this.gameOverAt = null;
    this.gameOverLaunched = false;
    this.nextGroanAt = 0;
    this.lastAudioKey = '';
    this.runReady = false;

    this.rng = createRng((this.seedValue ^ 0x9e3779b9) >>> 0);
    this.director = new WaveDirector(createRng(this.seedValue), { initialDelay: INITIAL_WAVE_DELAY });
    this.audio.startNewRun();

    this.createWorld();
    this.createPlayer();
    this.createBulletPool();
    this.createJoysticks();
    this.bindInput();
    this.syncAudioState(true);

    if (this.scene.isActive('HUDScene')) {
      this.scene.stop('HUDScene');
    }
    this.scene.launch('HUDScene', { gameScene: this });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    this.runReady = true;
    this.registry.set('game-ready', true);
    window.dispatchEvent(new CustomEvent('dead-dinner:ready'));
  }

  private onShutdown(): void {
    this.input.off('pointerdown', this.onPointerDown, this);
    this.input.off('pointermove', this.onPointerMove, this);
    this.input.off('pointerup', this.onPointerUp, this);
    this.input.off('pointerupoutside', this.onPointerUp, this);
    const kb = this.input.keyboard;
    if (kb) {
      kb.off('keydown-B', this.onBoardKey, this);
      kb.off('keydown-P', this.onPauseKey, this);
      kb.off('keydown-ESC', this.onPauseKey, this);
    }
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.runReady = false;
    this.keys = null;
  }

  // -------------------------------------------------------------------------
  // World
  // -------------------------------------------------------------------------

  private createWorld(): void {
    // Static diner set dressing is baked once into a single texture. That cuts
    // the per-frame draw list from ~330 images to one quad. Characters, bullets,
    // barricades and controls all use depth > 0 and draw above this layer.
    const world = this.add.renderTexture(0, 0, MAP_WIDTH, MAP_HEIGHT).setOrigin(0, 0).setDepth(0);
    const draw = (key: string, frame: string, x: number, y: number): void => {
      const atlasFrame = this.textures.getFrame(key, frame);
      if (!atlasFrame) return;
      // batchDrawFrame takes the top-left corner, while scene art is placed by centre.
      world.batchDrawFrame(key, frame, x - atlasFrame.width / 2, y - atlasFrame.height / 2);
    };
    world.beginDraw();
    try {
      // Checker floor across the full canvas, then opaque special tiles.
      for (let row = 0; row < 12; row += 1) {
        for (let col = 0; col < 20; col += 1) {
          const special = FLOOR_SPECIALS[`${col},${row}`];
          const frame = special ?? ((col + row) % 2 === 0 ? 'floor_check_a' : 'floor_check_b');
          draw('tiles', frame, col * 64 + 32, row * 64 + 32);
        }
      }
      for (const [frame, col, row] of FLOOR_DECALS) {
        draw('tiles', frame, col * 64 + 32, row * 64 + 32);
      }

      // Side walls with four entry gaps (rows 3 and 9 on both sides).
      for (let row = 1; row <= 10; row += 1) {
        const cy = row * 64 + 32;
        if (row === 3) {
          draw('tiles', 'door_left', 32, cy);
          draw('tiles', 'window_right', MAP_WIDTH - 32, cy);
        } else if (row === 9) {
          draw('tiles', 'window_left', 32, cy);
          draw('tiles', 'door_right', MAP_WIDTH - 32, cy);
        } else {
          draw('tiles', 'wall_left', 32, cy);
          draw('tiles', 'wall_right', MAP_WIDTH - 32, cy);
        }
      }

      // Bottom wall row and corners.
      draw('tiles', 'wall_corner_bl', 32, 688);
      draw('tiles', 'wall_corner_br', MAP_WIDTH - 32, 688);
      for (let col = 1; col <= 18; col += 1) {
        draw('tiles', 'wall_bottom', col * 64 + 32, 688);
      }
      for (const overlay of BOTTOM_WALL_OVERLAYS) {
        draw(overlay.box, overlay.frame, overlay.x, overlay.y);
      }

      // Top wall row and corners.
      draw('tiles', 'wall_corner_tl', 32, 32);
      draw('tiles', 'wall_corner_tr', MAP_WIDTH - 32, 32);
      for (let col = 1; col <= 18; col += 1) {
        draw('tiles', 'wall_top', col * 64 + 32, 32);
      }
      for (const overlay of TOP_WALL_OVERLAYS) {
        draw(overlay.box, overlay.frame, overlay.x, overlay.y);
      }

      // Props.
      for (const prop of PROP_PLACEMENTS) {
        const meta = this.manifest.props.frames[prop.frame];
        if (!meta) continue;
        draw('props', prop.frame, prop.left + meta.size.w / 2, prop.top + meta.size.h / 2);
      }
    } finally {
      world.endDraw();
    }
  }

  private createPlayer(): void {
    this.playerSprite = this.add.sprite(PLAYER_SPAWN_X, PLAYER_SPAWN_Y, 'hero', 'hero_idle_down_0');
    this.playerSprite.setOrigin(0.5, PLAYER_FEET_ORIGIN_Y);
    this.playerSprite.setDepth(PLAYER_SPAWN_Y);
    this.playAnim(this.playerSprite, 'hero_idle_down', true);
  }

  private createBulletPool(): void {
    for (let i = 0; i < BULLET_POOL_SIZE; i += 1) {
      const glow = this.add
        .image(0, 0, 'fx', 'bolt')
        .setActive(false)
        .setVisible(false)
        .setDepth(1099)
        .setScale(2.4)
        .setAlpha(0.32)
        .setTint(0xffd166)
        .setBlendMode(Phaser.BlendModes.ADD);
      const sprite = this.add
        .image(0, 0, 'fx', 'bolt')
        .setActive(false)
        .setVisible(false)
        .setDepth(1100)
        .setScale(1.6);
      this.bullets.push({ sprite, glow, active: false, x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0 });
    }
  }

  private createJoysticks(): void {
    const conf = HUD_LAYOUT.joysticks;
    this.joyBaseL = this.add
      .image(conf.left.x, conf.left.y, 'ui', 'joystick_base')
      .setDepth(2000)
      .setAlpha(0.95);
    this.joyThumbL = this.add
      .image(conf.left.x, conf.left.y, 'ui', 'joystick_thumb')
      .setDepth(2001)
      .setAlpha(0.95);
    this.joyBaseR = this.add
      .image(conf.right.x, conf.right.y, 'ui', 'joystick_base')
      .setDepth(2000)
      .setAlpha(0.95);
    this.joyThumbR = this.add
      .image(conf.right.x, conf.right.y, 'ui', 'joystick_thumb')
      .setDepth(2001)
      .setAlpha(0.95);
    this.updateJoystickVisuals();
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  private bindInput(): void {
    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('pointerupoutside', this.onPointerUp, this);
    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
      kb.on('keydown-B', this.onBoardKey, this);
      kb.on('keydown-P', this.onPauseKey, this);
      kb.on('keydown-ESC', this.onPauseKey, this);
    }
  }

  private isPlayable(): boolean {
    return this.runReady && !this.session.gameOver && this.session.phase !== 'paused';
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.isPlayable()) return;
    if (isUiPointerBlocked(pointer.x, pointer.y)) return;
    const side = pointer.x < MAP_WIDTH / 2 ? 'left' : 'right';
    const stick = this.inputState[side];
    if (stick.active) return;
    const conf = HUD_LAYOUT.joysticks;
    const zone = conf.activeClamp[side];
    const baseX = clamp(pointer.x, zone.minX, zone.maxX);
    const baseY = clamp(pointer.y, zone.minY, zone.maxY);
    this.inputState[side] = {
      active: true,
      pointerId: pointer.id,
      forceX: 0,
      forceY: 0,
    };
    this.stickBases[side] = { x: baseX, y: baseY };
    this.updateJoystickVisuals();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.runReady) return;
    if (this.inputState.left.active && this.inputState.left.pointerId === pointer.id) {
      this.updateStickFromPointer('left', pointer.x, pointer.y);
    }
    if (this.inputState.right.active && this.inputState.right.pointerId === pointer.id) {
      this.updateStickFromPointer('right', pointer.x, pointer.y);
    }
    this.updateJoystickVisuals();
  }

  private updateStickFromPointer(side: 'left' | 'right', px: number, py: number): void {
    const stick = this.inputState[side];
    const base = this.stickBases[side];
    const dx = px - base.x;
    const dy = py - base.y;
    const dist = Math.hypot(dx, dy);
    const maxDist = JOYSTICK_MOVE_RADIUS;
    if (dist > maxDist) {
      stick.forceX = dx / dist;
      stick.forceY = dy / dist;
    } else if (dist > 0.0001) {
      stick.forceX = dx / maxDist;
      stick.forceY = dy / maxDist;
    } else {
      stick.forceX = 0;
      stick.forceY = 0;
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.runReady) return;
    if (this.inputState.left.pointerId === pointer.id && this.inputState.left.active) {
      this.releaseStick('left');
    }
    if (this.inputState.right.pointerId === pointer.id && this.inputState.right.active) {
      this.releaseStick('right');
    }
    this.updateJoystickVisuals();
  }

  private releaseStick(side: 'left' | 'right'): void {
    this.inputState[side] = { active: false, pointerId: -1, forceX: 0, forceY: 0 };
    const defaults = HUD_LAYOUT.joysticks[side];
    this.stickBases[side] = { x: defaults.x, y: defaults.y };
  }

  private releaseAllSticks(): void {
    this.releaseStick('left');
    this.releaseStick('right');
    this.updateJoystickVisuals();
  }

  private setJoysticksVisible(visible: boolean): void {
    this.joysticksVisible = visible;
    this.updateJoystickVisuals();
  }

  private updateJoystickVisuals(): void {
    if (!this.joyBaseL) return;
    const radius = JOYSTICK_MOVE_RADIUS;
    const apply = (
      side: 'left' | 'right',
      baseImg: Phaser.GameObjects.Image,
      thumbImg: Phaser.GameObjects.Image,
    ) => {
      const stick = this.inputState[side];
      const base = this.stickBases[side];
      baseImg.setPosition(base.x, base.y);
      baseImg.setVisible(this.joysticksVisible);
      thumbImg.setVisible(this.joysticksVisible);
      if (!stick.active) {
        thumbImg.setPosition(base.x, base.y);
      } else {
        thumbImg.setPosition(base.x + stick.forceX * radius, base.y + stick.forceY * radius);
      }
    };
    apply('left', this.joyBaseL, this.joyThumbL);
    apply('right', this.joyBaseR, this.joyThumbR);
  }

  private onBoardKey(): void {
    if (!this.isPlayable()) return;
    this.requestBoardUp();
  }

  private onPauseKey(): void {
    if (!this.runReady || this.session.gameOver) return;
    if (this.session.phase === 'paused') {
      this.resumeGame();
    } else {
      this.pauseGame();
    }
  }

  // -------------------------------------------------------------------------
  // Main loop
  // -------------------------------------------------------------------------

  update(_time: number, delta: number): void {
    if (!this.runReady) return;
    const stepDelta = clamp(delta, 0, MAX_STEP_DELTA_MS);
    if (this.session.phase === 'paused') {
      return;
    }
    this.elapsedMs += stepDelta;

    if (this.session.gameOver) {
      this.maybeLaunchGameOver();
      return;
    }

    if (!this.wavesHeld) {
      const waveUpdate = this.director.update(stepDelta);
      if (waveUpdate.startedWave !== null) {
        this.onWaveStarted(waveUpdate.startedWave);
      }
      for (const spawn of waveUpdate.spawns) {
        this.spawnZombieFromWave(spawn);
      }
      if (waveUpdate.endedWave !== null) {
        this.onWaveEnded(waveUpdate.endedWave);
      }
    }
    this.syncSessionWithDirector();

    this.updatePlayer(stepDelta);
    if (this.session.gameOver) {
      this.maybeLaunchGameOver();
      return;
    }
    this.updateBullets(stepDelta);
    this.updateZombies(stepDelta);
    if (this.session.gameOver) {
      this.maybeLaunchGameOver();
      return;
    }
    this.updateBarricadeFlashes();
    this.updateFootsteps(stepDelta);
    this.syncAudioState();
  }

  private onWaveStarted(wave: number): void {
    this.session = setPlayPhase(this.session, 'active');
    this.events.emit('waveStart', wave);
    this.audio.playSfx('wave_start');
    this.syncAudioState();
  }

  private onWaveEnded(wave: number): void {
    this.session = setPlayPhase(this.session, 'between');
    this.events.emit('waveEnd', wave);
    this.audio.playSfx('wave_clear');
    this.syncAudioState();
  }

  private syncSessionWithDirector(): void {
    if (this.session.gameOver || this.session.phase === 'paused') return;
    if (this.director.phase === 'active' && this.session.phase !== 'active') {
      this.session = setPlayPhase(this.session, 'active');
    } else if (this.director.phase === 'between' && this.session.phase !== 'between') {
      this.session = setPlayPhase(this.session, 'between');
    }
  }

  private syncAudioState(force = false): void {
    if (!this.audio) return;
    const ratio = this.playerHp / PLAYER_MAX_HP;
    const lowHealth = this.playerHp > 0 && ratio <= this.audioIndex.loops.lowHealth.threshold;
    const next = {
      phase: this.session.gameOver ? 'gameOver' : this.session.phase,
      waveActive: this.director.waveActive && this.session.phase === 'active' && !this.session.gameOver,
      lowHealth,
      gameOver: this.session.gameOver,
    };
    const key = `${next.phase}|${next.waveActive}|${next.lowHealth}|${next.gameOver}`;
    if (!force && key === this.lastAudioKey) return;
    this.lastAudioKey = key;
    this.audio.setGameplayState(next);
  }

  // -------------------------------------------------------------------------
  // Player
  // -------------------------------------------------------------------------

  private updatePlayer(delta: number): void {
    const dt = delta / 1000;
    const left = this.inputState.left;
    const right = this.inputState.right;
    let moveX = 0;
    let moveY = 0;
    if (left.active) {
      moveX = left.forceX;
      moveY = left.forceY;
    }
    // Keyboard fallback.
    if (this.keys) {
      let kx = 0;
      let ky = 0;
      if (this.keys.A?.isDown || this.keys.LEFT?.isDown) kx -= 1;
      if (this.keys.D?.isDown || this.keys.RIGHT?.isDown) kx += 1;
      if (this.keys.W?.isDown || this.keys.UP?.isDown) ky -= 1;
      if (this.keys.S?.isDown || this.keys.DOWN?.isDown) ky += 1;
      if (kx !== 0 || ky !== 0) {
        moveX = kx;
        moveY = ky;
      }
    }
    const velocity = getPlayerVelocity(moveX, moveY, PLAYER_SPEED);

    // Aim state comes from the right stick or SPACE + pointer.
    let aimFacing = false;
    let firing = false;
    if (right.active) {
      const aim = getAimState(right.forceX, right.forceY);
      if (aim.facing && aim.angle !== null) {
        this.aimAngle = aim.angle;
        aimFacing = true;
      }
      firing = aim.firing;
    }
    if (this.keys?.SPACE?.isDown) {
      const pointer = this.input.activePointer;
      const dx = pointer.x - this.playerSprite.x;
      const dy = pointer.y - this.playerSprite.y;
      if (Math.hypot(dx, dy) > 0.001) {
        this.aimAngle = Math.atan2(dy, dx);
        aimFacing = true;
      }
      firing = true;
    }

    const oldX = this.playerSprite.x;
    const oldY = this.playerSprite.y;
    const nextX = clamp(oldX + velocity.x * dt, PLAYER_MIN_X, PLAYER_MAX_X);
    const nextY = clamp(oldY + velocity.y * dt, PLAYER_MIN_Y, PLAYER_MAX_Y);
    let px = oldX;
    let py = oldY;
    if (isInCounterBlocker(oldX, oldY)) {
      px = nextX;
      py = nextY;
    } else {
      if (!isInCounterBlocker(nextX, py)) px = nextX;
      if (!isInCounterBlocker(px, nextY)) py = nextY;
    }
    this.playerSprite.setPosition(px, py);
    this.playerSprite.setDepth(py);
    const movedX = px - oldX;
    const movedY = py - oldY;
    const moving = Math.hypot(movedX, movedY) > 0.01 && Math.hypot(velocity.x, velocity.y) > 0.01;
    this.playerMoving = moving;

    if (aimFacing) {
      this.facing = directionFromAngle(this.aimAngle);
    } else if (moving) {
      this.facing = directionFromVector(movedX, movedY);
    }

    this.playerFiring = firing && !this.playerDead;
    if (firing && canFire(this.lastShotTime, this.elapsedMs, PLAYER_SHOOT_COOLDOWN)) {
      this.fireBullet();
    }

    if (this.elapsedMs >= this.hurtAnimUntil) {
      const key = moving ? `hero_run_${this.facing}` : `hero_idle_${this.facing}`;
      this.playAnim(this.playerSprite, key, false);
    }
  }

  private updateFootsteps(delta: number): void {
    if (this.playerMoving && !this.playerDead) {
      this.stepTimer += delta;
      if (this.stepTimer >= FOOTSTEP_INTERVAL) {
        this.stepTimer -= FOOTSTEP_INTERVAL;
        this.audio.playSfx('playerStep');
        this.spawnFx('footstep_dust', this.playerSprite.x, this.playerSprite.y - 2, {
          scale: 0.65,
          depth: 1200,
          alpha: 0.9,
        });
      }
    } else {
      this.stepTimer = 0;
    }
  }

  private fireBullet(): boolean {
    const slot = this.bullets.find((bullet) => !bullet.active);
    if (!slot) return false;
    const muzzle = getMuzzlePosition(this.playerSprite.x, this.playerSprite.y, this.facing);
    const velocity = getShotVelocity(this.aimAngle, BULLET_SPEED);
    slot.active = true;
    slot.x = muzzle.x;
    slot.y = muzzle.y;
    slot.prevX = muzzle.x;
    slot.prevY = muzzle.y;
    slot.vx = velocity.x;
    slot.vy = velocity.y;
    slot.sprite
      .setPosition(muzzle.x, muzzle.y)
      .setRotation(this.aimAngle)
      .setActive(true)
      .setVisible(true);
    slot.glow
      .setPosition(muzzle.x, muzzle.y)
      .setRotation(this.aimAngle)
      .setActive(true)
      .setVisible(true);
    this.lastShotTime = this.elapsedMs;
    this.shotsFired += 1;
    this.audio.playSfx('blaster');
    this.spawnFx('muzzle_flash', muzzle.x, muzzle.y, {
      rotation: this.aimAngle,
      scale: 0.8,
      depth: 1300,
    });
    this.cameras.main.shake(30, 0.001);
    return true;
  }

  private deactivateBullet(slot: BulletSlot): void {
    slot.active = false;
    slot.sprite.setActive(false).setVisible(false);
    slot.glow.setActive(false).setVisible(false);
  }

  private updateBullets(delta: number): void {
    const dt = delta / 1000;
    for (const bullet of this.bullets) {
      if (!bullet.active) continue;
      bullet.prevX = bullet.x;
      bullet.prevY = bullet.y;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (isBulletOutOfBounds(bullet.x, bullet.y, MAP_WIDTH, MAP_HEIGHT, BULLET_BOUNDS_MARGIN)) {
        this.deactivateBullet(bullet);
        continue;
      }
      let best: { zombie: ZombieRuntime; t: number; x: number; y: number } | null = null;
      for (const zombie of this.zombies) {
        if (zombie.state === 'die') continue;
        const hit = segmentCircle(
          bullet.prevX,
          bullet.prevY,
          bullet.x,
          bullet.y,
          zombie.sprite.x,
          zombie.sprite.y,
          CHARACTER_HIT_RADIUS,
        );
        if (hit && (!best || hit.t < best.t)) {
          best = { zombie, t: hit.t, x: hit.x, y: hit.y };
        }
      }
      if (best) {
        this.deactivateBullet(bullet);
        this.onBulletHitZombie(best.zombie, best.x, best.y);
        continue;
      }
      bullet.sprite.setPosition(bullet.x, bullet.y);
      bullet.glow.setPosition(bullet.x, bullet.y);
    }
  }

  private onBulletHitZombie(zombie: ZombieRuntime, _hitX: number, _hitY: number): void {
    const result = resolveBulletHit(zombie.hp, BULLET_DAMAGE);
    zombie.hp = result.hp;
    if (result.killed) {
      this.audio.playSfx('bulletImpact');
      this.killZombie(zombie);
      return;
    }
    this.audio.playSfx('zombieHit');
    zombie.flashUntil = this.elapsedMs + 85;
    zombie.sprite.setTintFill(0xffffff);
    this.spawnFx('hit_splat', zombie.sprite.x, zombie.sprite.y - 24, {
      rotation: this.rng() * Math.PI * 2,
      scale: 0.8,
      depth: 1300,
    });
  }

  // -------------------------------------------------------------------------
  // Zombies
  // -------------------------------------------------------------------------

  private playAnim(sprite: Phaser.GameObjects.Sprite, key: string, restart: boolean): void {
    if (!this.anims.exists(key)) return;
    const current = sprite.anims.currentAnim?.key;
    if (!restart && current === key && sprite.anims.isPlaying) {
      return;
    }
    sprite.play(key, true);
  }

  private spawnZombieFromWave(spawn: SpawnInstruction): void {
    const zombie = this.createZombie({
      kind: spawn.type,
      x: spawn.x,
      y: spawn.y,
      hp: spawn.hp,
      maxHp: spawn.maxHp,
      speed: spawn.speed,
      spawnIndex: spawn.spawnIndex,
    });
    if (zombie) {
      this.spawnFx('spawn_puff', spawn.x, spawn.y - 22, { scale: 0.9, depth: 1220 });
      this.audio.playSfx('zombie_spawn');
    }
  }

  private createZombie(options: ZombieSpawnOptions): ZombieRuntime | null {
    const kind: ZombieKind = options.kind ?? 'basic';
    const shape = this.manifest.characters[kind === 'basic' ? 'zombie_basic' : 'zombie_runner'];
    if (!shape) return null;
    const rawX = clamp(options.x ?? ZOMBIE_SPAWN_POINTS[0].x, ZOMBIE_MIN_X, ZOMBIE_MAX_X);
    const rawY = clamp(options.y ?? ZOMBIE_SPAWN_POINTS[0].y, ZOMBIE_MIN_Y, ZOMBIE_MAX_Y);
    const resolved = resolveCounterOverlap(rawX, rawY);
    const x = clamp(resolved.x, ZOMBIE_MIN_X, ZOMBIE_MAX_X);
    const y = clamp(resolved.y, ZOMBIE_MIN_Y, ZOMBIE_MAX_Y);
    const spawnIndex = options.spawnIndex ?? -1;
    const initialFrame =
      kind === 'basic' ? 'zombie_basic_walk_down_0' : 'zombie_runner_run_down_0';
    const sprite = this.add
      .sprite(x, y, kind === 'basic' ? 'zombie_basic' : 'zombie_runner', initialFrame)
      .setOrigin(0.5, PLAYER_FEET_ORIGIN_Y)
      .setDepth(y);
    const dir = directionFromVector(this.playerSprite.x - x, this.playerSprite.y - y);
    const wave = Math.max(1, this.director.wave);
    const stats = getZombieStats(kind, wave);
    const zombie: ZombieRuntime = {
      id: this.nextZombieId,
      kind,
      sprite,
      hp: options.hp ?? stats.hp,
      maxHp: options.maxHp ?? options.hp ?? stats.hp,
      speed: options.speed ?? stats.speed,
      spawnIndex,
      lastAttackTime: null,
      targetBarricade:
        spawnIndex >= 0 && this.barricades.has(spawnIndex) ? spawnIndex : null,
      state: 'move',
      dir,
      animKey: '',
      flashUntil: 0,
      dyingSince: null,
      groanAt: this.elapsedMs + 800 + this.rng() * 2200,
    };
    this.nextZombieId += 1;
    this.zombies.push(zombie);
    this.setZombieAnimation(zombie, 'move', dir);
    return zombie;
  }

  private setZombieAnimation(zombie: ZombieRuntime, state: 'move' | 'attack', dir: DirectionName): void {
    const moveKey = zombie.kind === 'basic' ? `zombie_basic_walk_${dir}` : `zombie_runner_run_${dir}`;
    const key = state === 'attack' ? `zombie_${zombie.kind}_attack_${dir}` : moveKey;
    if (zombie.animKey === key) return;
    zombie.animKey = key;
    zombie.dir = dir;
    this.playAnim(zombie.sprite, key, true);
  }

  private zombieWaypoint(sx: number, sy: number, targetX: number, targetY: number): { x: number; y: number } {
    const left = COUNTER_BLOCKER.x - COUNTER_AVOID_MARGIN;
    const right = COUNTER_BLOCKER.x + COUNTER_BLOCKER.w + COUNTER_AVOID_MARGIN;
    const top = COUNTER_BLOCKER.y - COUNTER_AVOID_MARGIN;
    const bottom = COUNTER_BLOCKER.y + COUNTER_BLOCKER.h + COUNTER_AVOID_MARGIN;
    let tx = targetX;
    let ty = targetY;
    if (tx > left && tx < right && ty > top && ty < bottom) {
      tx = clamp(tx, left, right);
      ty = bottom;
    }
    if (!segmentIntersectsRect(sx, sy, tx, ty, left, top, right, bottom)) {
      return { x: tx, y: ty };
    }
    // The top wall leaves no path above the counter, so route around the bottom.
    if (sy >= bottom) {
      if (tx <= left) return { x: left, y: bottom };
      if (tx >= right) return { x: right, y: bottom };
      return { x: sx < (left + right) / 2 ? left : right, y: bottom };
    }
    if (sx <= left) {
      if (ty >= bottom) return { x: left, y: bottom };
      if (tx >= right) {
        if (Math.abs(sy - bottom) > 4) return { x: left, y: bottom };
        return { x: right, y: bottom };
      }
      return { x: tx, y: ty };
    }
    if (sx >= right) {
      if (ty >= bottom) return { x: right, y: bottom };
      if (tx <= left) {
        if (Math.abs(sy - bottom) > 4) return { x: right, y: bottom };
        return { x: left, y: bottom };
      }
      return { x: tx, y: ty };
    }
    return { x: tx, y: ty };
  }

  private moveZombieToward(zombie: ZombieRuntime, targetX: number, targetY: number, maxMove: number): void {
    if (maxMove <= 0) return;
    const resolved = resolveCounterOverlap(zombie.sprite.x, zombie.sprite.y);
    if (resolved.x !== zombie.sprite.x || resolved.y !== zombie.sprite.y) {
      zombie.sprite.setPosition(resolved.x, resolved.y);
    }
    const sx = zombie.sprite.x;
    const sy = zombie.sprite.y;
    const waypoint = this.zombieWaypoint(sx, sy, targetX, targetY);
    const dx = waypoint.x - sx;
    const dy = waypoint.y - sy;
    const dist = Math.hypot(dx, dy);
    if (dist <= 0.001) return;
    const move = Math.min(maxMove, dist);
    let nx = clamp(sx + (dx / dist) * move, ZOMBIE_MIN_X, ZOMBIE_MAX_X);
    let ny = clamp(sy + (dy / dist) * move, ZOMBIE_MIN_Y, ZOMBIE_MAX_Y);
    if (isInCounterBlocker(nx, ny)) {
      if (!isInCounterBlocker(nx, sy)) ny = sy;
      else if (!isInCounterBlocker(sx, ny)) nx = sx;
      else {
        nx = sx;
        ny = sy;
      }
    }
    zombie.sprite.setPosition(nx, ny);
    zombie.sprite.setDepth(ny);
  }

  private updateZombies(delta: number): void {
    const dt = delta / 1000;
    // Remove zombies whose death animation has finished.
    for (let i = this.zombies.length - 1; i >= 0; i -= 1) {
      const zombie = this.zombies[i];
      if (zombie.state === 'die' && zombie.dyingSince !== null && this.elapsedMs - zombie.dyingSince >= 560) {
        zombie.sprite.destroy();
        this.zombies.splice(i, 1);
      }
    }

    const barricadeTargets = [...this.barricades.values()].map((barricade) => {
      const spawn = ZOMBIE_SPAWN_POINTS[barricade.spawnIndex];
      return { spawnIndex: barricade.spawnIndex, x: spawn.x, y: spawn.y };
    });

    for (const zombie of this.zombies) {
      if (zombie.state === 'die') continue;
      if (zombie.flashUntil > 0 && this.elapsedMs >= zombie.flashUntil) {
        zombie.sprite.clearTint();
        zombie.flashUntil = 0;
      }
      if (zombie.targetBarricade !== null && !this.barricades.has(zombie.targetBarricade)) {
        zombie.targetBarricade = null;
      }
      if (zombie.targetBarricade === null && barricadeTargets.length > 0) {
        const nearest = findNearestBarricadeInRange(
          zombie.sprite.x,
          zombie.sprite.y,
          barricadeTargets,
          ZOMBIE_BARRICADE_DETECT_RANGE,
        );
        if (nearest) {
          zombie.targetBarricade = nearest.spawnIndex;
        }
      }

      if (zombie.targetBarricade !== null) {
        const barricade = this.barricades.get(zombie.targetBarricade);
        if (barricade) {
          const target = ZOMBIE_SPAWN_POINTS[barricade.spawnIndex];
          const dx = target.x - zombie.sprite.x;
          const dy = target.y - zombie.sprite.y;
          const dist = Math.hypot(dx, dy);
          const dir = directionFromVector(dx, dy);
          if (dist <= ZOMBIE_BARRICADE_ATTACK_RANGE) {
            zombie.state = 'attack';
            this.setZombieAnimation(zombie, 'attack', dir);
            if (canZombieAttack(zombie.lastAttackTime, this.elapsedMs, ZOMBIE_ATTACK_COOLDOWN)) {
              zombie.lastAttackTime = this.elapsedMs;
              this.damageBarricadeAt(barricade.spawnIndex);
            }
          } else {
            zombie.state = 'move';
            const move = Math.min(zombie.speed * dt, dist);
            if (move > 0 && dist > 0) {
              this.moveZombieToward(zombie, target.x, target.y, move);
            }
            this.setZombieAnimation(zombie, 'move', dir);
          }
          this.maybeGroan(zombie);
          continue;
        }
      }

      // Chase and hit the player.
      const dx = this.playerSprite.x - zombie.sprite.x;
      const dy = this.playerSprite.y - zombie.sprite.y;
      const dist = Math.hypot(dx, dy);
      const dir = directionFromVector(dx, dy);
      if (dist <= PLAYER_TOUCH_RANGE) {
        zombie.state = 'attack';
        this.setZombieAnimation(zombie, 'attack', dir);
        if (canZombieAttack(zombie.lastAttackTime, this.elapsedMs, ZOMBIE_ATTACK_COOLDOWN)) {
          zombie.lastAttackTime = this.elapsedMs;
          this.damagePlayer(ZOMBIE_DAMAGE);
          if (this.session.gameOver) return;
        }
      } else {
        zombie.state = 'move';
        const remaining = Math.max(0, dist - PLAYER_TOUCH_RANGE + 2);
        const move = Math.min(zombie.speed * dt, remaining);
        if (move > 0 && dist > 0) {
          this.moveZombieToward(zombie, this.playerSprite.x, this.playerSprite.y, move);
        }
        this.setZombieAnimation(zombie, 'move', dir);
      }
      this.maybeGroan(zombie);
    }

    // Soft separation keeps a crowd readable without changing the chase rules.
    const living = this.zombies.filter((zombie) => zombie.state !== 'die');
    for (let i = 0; i < living.length; i += 1) {
      for (let j = i + 1; j < living.length; j += 1) {
        const a = living[i].sprite;
        const b = living[j].sprite;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist >= 26) continue;
        if (dist < 0.001) {
          const angle = ((living[i].id * 31 + living[j].id * 17) % 360) * (Math.PI / 180);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          dist = 1;
        }
        const push = (26 - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x = clamp(a.x - nx * push, ZOMBIE_MIN_X, ZOMBIE_MAX_X);
        a.y = clamp(a.y - ny * push, ZOMBIE_MIN_Y, ZOMBIE_MAX_Y);
        b.x = clamp(b.x + nx * push, ZOMBIE_MIN_X, ZOMBIE_MAX_X);
        b.y = clamp(b.y + ny * push, ZOMBIE_MIN_Y, ZOMBIE_MAX_Y);
        const ra = resolveCounterOverlap(a.x, a.y);
        a.setPosition(ra.x, ra.y).setDepth(ra.y);
        const rb = resolveCounterOverlap(b.x, b.y);
        b.setPosition(rb.x, rb.y).setDepth(rb.y);
      }
    }
  }

  private maybeGroan(zombie: ZombieRuntime): void {
    if (this.elapsedMs < zombie.groanAt) return;
    zombie.groanAt = this.elapsedMs + 1700 + this.rng() * 2300;
    if (this.elapsedMs < this.nextGroanAt) return;
    this.nextGroanAt = this.elapsedMs + 900 + this.rng() * 700;
    this.audio.playSfx(zombie.kind === 'runner' ? 'runnerSqueal' : 'zombieGroan');
  }

  private killZombie(zombie: ZombieRuntime): void {
    if (zombie.state === 'die') return;
    zombie.state = 'die';
    zombie.hp = 0;
    zombie.dyingSince = this.elapsedMs;
    zombie.targetBarricade = null;
    zombie.flashUntil = 0;
    zombie.sprite.clearTint();
    this.playAnim(zombie.sprite, `zombie_${zombie.kind}_die`, true);
    this.credits = addKillCredits(this.credits, CREDITS_PER_KILL);
    this.director.onZombieKilled();
    this.events.emit('scoreChanged', this.credits);
    this.audio.playSfx('zombieDie');
    this.audio.playSfx('credit_tick');
    const cx = zombie.sprite.x;
    const cy = zombie.sprite.y - 24;
    this.spawnFx('goo_burst', cx, cy, { scale: 0.82, depth: 1300 });
    for (let i = 0; i < 6; i += 1) {
      this.spawnBit(i % 2 === 0 ? 'goo_bit_0' : 'goo_bit_1', cx, cy);
    }
    for (let i = 0; i < 2; i += 1) {
      this.spawnBit('star_bit_0', cx, cy);
    }
  }

  private spawnBit(frame: string, x: number, y: number): void {
    if (!this.textures.exists('fx')) return;
    const angle = this.rng() * Math.PI * 2;
    const speed = 24 + this.rng() * 46;
    const image = this.add
      .image(x + randomInt(this.rng, -6, 6), y + randomInt(this.rng, -6, 6), 'fx', frame)
      .setDepth(1290)
      .setScale(0.9 + this.rng() * 0.5);
    this.tweens.add({
      targets: image,
      x: image.x + Math.cos(angle) * speed,
      y: image.y + Math.sin(angle) * speed + 12,
      alpha: 0,
      angle: randomInt(this.rng, -160, 160),
      scale: 0.5,
      duration: 300 + this.rng() * 160,
      ease: 'Quad.easeOut',
      onComplete: () => image.destroy(),
    });
  }

  private spawnFx(
    key: string,
    x: number,
    y: number,
    options: { rotation?: number; scale?: number; depth?: number; alpha?: number } = {},
  ): Phaser.GameObjects.Sprite | null {
    if (!this.anims.exists(key)) return null;
    const def = this.manifest.fx.animations[key];
    const first = def?.frames[0] ?? 'bolt';
    const sprite = this.add
      .sprite(x, y, 'fx', first)
      .setDepth(options.depth ?? 1250)
      .setScale(options.scale ?? 1);
    if (options.rotation !== undefined) sprite.setRotation(options.rotation);
    if (options.alpha !== undefined) sprite.setAlpha(options.alpha);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (sprite.active) sprite.destroy();
    });
    sprite.play(key);
    return sprite;
  }

  // -------------------------------------------------------------------------
  // Player damage and game over
  // -------------------------------------------------------------------------

  private damagePlayer(amount: number): void {
    if (this.session.gameOver) return;
    const result = applyPlayerDamage(this.playerHp, amount);
    this.playerHp = result.hp;
    this.hurtAnimUntil = this.elapsedMs + 190;
    this.playAnim(this.playerSprite, `hero_hurt_${this.facing}`, true);
    this.audio.playSfx('player_hurt');
    this.events.emit('playerDamaged', this.playerHp);
    this.spawnFx('hit_stars', this.playerSprite.x, this.playerSprite.y - 42, {
      scale: 1.0,
      depth: 1320,
    });
    this.cameras.main.shake(110, 0.006);
    this.syncAudioState();
    if (result.dead) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    if (this.session.gameOver) return;
    this.audio.playSfx('player_death');
    this.session = endSession(this.session);
    this.director.phase = 'gameOver';
    this.playerHp = 0;
    this.playerDead = true;
    this.playerMoving = false;
    this.playerFiring = false;
    this.releaseAllSticks();
    this.setJoysticksVisible(false);
    this.playerSprite.clearTint();
    this.playAnim(this.playerSprite, 'hero_down', true);
    for (const zombie of this.zombies) {
      if (zombie.state !== 'die') {
        zombie.sprite.anims.pause();
      }
    }
    this.gameOverAt = this.elapsedMs;
    this.gameOverLaunched = false;
    this.events.emit('gameOver', { wave: this.director.wave, credits: this.credits });
    this.syncAudioState(true);
  }

  private maybeLaunchGameOver(): void {
    if (this.gameOverLaunched || this.gameOverAt === null) return;
    if (this.elapsedMs - this.gameOverAt < GAME_OVER_DELAY) return;
    this.gameOverLaunched = true;
    this.scene.stop('HUDScene');
    this.scene.start('GameOverScene', {
      wave: this.director.wave,
      credits: this.credits,
      seed: this.seedValue,
      hp: this.playerHp,
    });
  }

  // -------------------------------------------------------------------------
  // Barricades
  // -------------------------------------------------------------------------

  private barricadeList(): BarricadeState[] {
    return [...this.barricades.values()].map((barricade) => ({
      spawnIndex: barricade.spawnIndex,
      hp: barricade.hp,
      maxHp: barricade.maxHp,
    }));
  }

  private isBetweenWavePhase(): boolean {
    return isBetweenWaves(this.session) && this.director.betweenWaves && !this.session.gameOver;
  }

  // Single owner for Board Up gating. The HUD and the build action share it.
  private evaluateFieldBoardUp(spawnIndexOverride?: number):
    | { ok: true; spawnIndex: number }
    | { ok: false; reason: BoardUpRejectReason; spawnIndex?: number } {
    if (this.session.gameOver) return { ok: false, reason: 'game_over' };
    if (this.session.phase === 'paused') return { ok: false, reason: 'paused' };
    const betweenWaves = this.isBetweenWavePhase();
    if (!betweenWaves && spawnIndexOverride === undefined) {
      return { ok: false, reason: 'not_between_waves' };
    }
    const barricades = this.barricadeList();
    let spawnIndex = spawnIndexOverride;
    if (spawnIndex === undefined) {
      const nearest = getNearestUnboardedSpawn(
        this.playerSprite.x,
        this.playerSprite.y,
        barricades,
        ZOMBIE_SPAWN_POINTS,
        BOARD_UP_INTERACT_RANGE,
      );
      if (nearest < 0) {
        const nearBoarded = ZOMBIE_SPAWN_POINTS.some((spawn, index) => {
          return (
            this.barricades.has(index) &&
            Math.hypot(spawn.x - this.playerSprite.x, spawn.y - this.playerSprite.y) <= BOARD_UP_INTERACT_RANGE
          );
        });
        return { ok: false, reason: nearBoarded ? 'already_boarded' : 'too_far' };
      }
      spawnIndex = nearest;
    }
    const evaluation = evaluateBoardUp({
      credits: this.credits,
      betweenWaves,
      paused: false,
      gameOver: false,
      playerX: this.playerSprite.x,
      playerY: this.playerSprite.y,
      spawnIndex,
      barricades,
    });
    if (!evaluation.ok) {
      return { ok: false, reason: evaluation.reason, spawnIndex };
    }
    return { ok: true, spawnIndex };
  }

  public requestBoardUp(spawnIndexOverride?: number): {
    ok: boolean;
    reason?: BoardUpRejectReason;
    spawnIndex?: number;
    credits?: number;
  } {
    if (!this.runReady) return { ok: false, reason: 'game_over' };
    const evaluation = this.evaluateFieldBoardUp(spawnIndexOverride);
    if (!evaluation.ok) {
      this.denyBoardUp(evaluation.reason);
      return { ok: false, reason: evaluation.reason };
    }
    const input: BoardUpInput = {
      credits: this.credits,
      betweenWaves: this.isBetweenWavePhase(),
      paused: false,
      gameOver: false,
      playerX: this.playerSprite.x,
      playerY: this.playerSprite.y,
      spawnIndex: evaluation.spawnIndex,
      barricades: this.barricadeList(),
    };
    const result = tryBuildBarricade(input);
    if (!result.ok) {
      this.denyBoardUp(result.reason);
      return { ok: false, reason: result.reason };
    }
    this.credits = result.credits;
    this.addBarricade(result.barricade);
    this.audio.playSfx('board_build');
    this.events.emit('scoreChanged', this.credits);
    this.events.emit('barricadeBuilt', result.spawnIndex);
    this.syncAudioState();
    return { ok: true, spawnIndex: result.spawnIndex, credits: this.credits };
  }

  private denyBoardUp(reason: BoardUpRejectReason): void {
    this.audio.playSfx('ui_denied');
    this.events.emit('boardUpDenied', reason);
  }

  private addBarricade(barricade: BarricadeState): void {
    const side: 'left' | 'right' = barricade.spawnIndex === 0 || barricade.spawnIndex === 2 ? 'left' : 'right';
    const x = side === 'left' ? 32 : MAP_WIDTH - 32;
    const y = barricade.spawnIndex <= 1 ? 224 : 608;
    const frame = `barricade_${side}_intact`;
    const sprite = this.add
      .image(x, y, 'barricades', frame)
      .setOrigin(0.5, 0.5)
      .setDepth(y + 32);
    this.barricades.set(barricade.spawnIndex, {
      spawnIndex: barricade.spawnIndex,
      hp: barricade.hp,
      maxHp: barricade.maxHp,
      side,
      frame,
      x,
      y,
      sprite,
      flashUntil: 0,
    });
  }

  private damageBarricadeAt(spawnIndex: number): void {
    const barricade = this.barricades.get(spawnIndex);
    if (!barricade) return;
    const result = damageBarricade({ spawnIndex, hp: barricade.hp, maxHp: barricade.maxHp }, 1);
    this.audio.playSfx('boardHit');
    this.spawnFx('board_splinters', barricade.x, barricade.y, {
      scale: 0.8,
      rotation: this.rng() * 0.5 - 0.25,
      depth: 1310,
    });
    if (result.destroyed || !result.barricade) {
      barricade.sprite.destroy();
      this.barricades.delete(spawnIndex);
      this.audio.playSfx('board_break');
      for (const zombie of this.zombies) {
        if (zombie.targetBarricade === spawnIndex) zombie.targetBarricade = null;
      }
      this.events.emit('barricadeBroken', spawnIndex);
      this.events.emit('scoreChanged', this.credits);
      return;
    }
    barricade.hp = result.barricade.hp;
    barricade.maxHp = result.barricade.maxHp;
    const stage = getBarricadeStage(barricade.hp);
    const stateName = stage === 1 ? 'intact' : stage === 2 ? 'cracked' : 'nearly_broken';
    barricade.frame = `barricade_${barricade.side}_${stateName}`;
    barricade.sprite.setFrame(barricade.frame);
    barricade.sprite.setTint(0xffc4c4);
    barricade.flashUntil = this.elapsedMs + 110;
    this.events.emit('barricadeDamaged', {
      spawnIndex,
      hp: barricade.hp,
      stage,
    });
  }

  private updateBarricadeFlashes(): void {
    for (const barricade of this.barricades.values()) {
      if (barricade.flashUntil > 0 && this.elapsedMs >= barricade.flashUntil) {
        barricade.sprite.clearTint();
        barricade.flashUntil = 0;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Pause, restart, HUD data
  // -------------------------------------------------------------------------

  public pauseGame(): boolean {
    if (!this.runReady || this.session.gameOver || this.session.phase === 'paused') return false;
    this.session = pauseSession(this.session);
    this.releaseAllSticks();
    this.setJoysticksVisible(false);
    this.anims.pauseAll();
    this.tweens.pauseAll();
    this.audio.setPaused(true);
    this.input.keyboard?.resetKeys();
    this.events.emit('gamePaused');
    return true;
  }

  public resumeGame(): boolean {
    if (!this.runReady || this.session.phase !== 'paused') return false;
    this.session = resumeSession(this.session);
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.audio.setPaused(false);
    this.setJoysticksVisible(true);
    this.events.emit('gameResumed');
    return true;
  }

  public restartGame(seed?: number): void {
    const nextSeed =
      seed !== undefined && Number.isFinite(seed)
        ? seed >>> 0 || 1
        : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
    this.audio.setPaused(false);
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.scene.stop('HUDScene');
    this.scene.restart({ seed: nextSeed });
  }

  public playUiSfx(name: string): void {
    if (this.audio) this.audio.playSfx(name);
  }

  public getHudSnapshot(): HudSnapshot {
    const paused = this.session.phase === 'paused';
    const gameOver = this.session.gameOver;
    const betweenWaves = this.isBetweenWavePhase();
    const evaluation = this.evaluateFieldBoardUp();
    const nearestSpawn = evaluation.spawnIndex ?? -1;
    const canBoardUp = evaluation.ok;
    const reason = evaluation.ok ? 'ok' : evaluation.reason;
    const ratio = this.playerHp / PLAYER_MAX_HP;
    return {
      hp: this.playerHp,
      maxHp: PLAYER_MAX_HP,
      credits: this.credits,
      wave: this.director ? this.director.wave : 0,
      wavePhase: this.director ? this.director.phase : 'initial',
      sessionPhase: this.session.phase,
      paused,
      gameOver,
      betweenWaves,
      waveActive: this.director ? this.director.waveActive : false,
      total: this.director ? this.director.total : 0,
      remaining: this.director ? this.director.remaining : 0,
      betweenTimer: this.director ? Math.max(0, this.director.betweenTimer) : 0,
      nearestSpawn,
      canBoardUp,
      boardUpReason: reason,
      boardUpCost: BOARD_UP_COST,
      lowHealthThreshold: this.audioIndex ? this.audioIndex.loops.lowHealth.threshold : 0.3,
      lowHealth: this.playerHp > 0 && ratio <= (this.audioIndex ? this.audioIndex.loops.lowHealth.threshold : 0.3),
      barricadeCount: this.barricades.size,
    };
  }
}
