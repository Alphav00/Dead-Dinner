import Phaser from 'phaser';
import type { GameScene, ZombieSpawnOptions } from './scenes/GameScene';
import { HUD_LAYOUT } from './hudLayout';
import type { HudSnapshot, TestGameSnapshot, TestZombieSnapshot } from './hudTypes';
import type { AudioSnapshot, AudioManager } from './audio/AudioManager';
import type { KitAssetsReport } from './kit';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_STEP_DELTA_MS,
  PLAYER_MAX_HP,
  ZOMBIE_SPAWN_POINTS,
  type DirectionName,
} from './constants';
import { getBarricadeStage } from './rules/barricades';
import { setPlayPhase, type InputState, type JoystickInputState, type SessionState } from './rules/session';
import type { WaveDirector } from './rules/waves';

// This module is loaded only in e2e builds (`VITE_E2E=1`). It must not be
// imported by production code. The helpers below reach into GameScene's
// runtime state so the release bundle stays free of test-only methods.

export interface DebugSpawnOptions {
  x?: number;
  y?: number;
  kind?: 'basic' | 'runner';
  hp?: number;
  maxHp?: number;
  speed?: number;
  spawnIndex?: number;
}

interface ZombieRuntime {
  id: number;
  kind: 'basic' | 'runner';
  sprite: Phaser.GameObjects.Sprite;
  hp: number;
  maxHp: number;
  speed: number;
  spawnIndex: number;
  targetBarricade: number | null;
  state: 'move' | 'attack' | 'die';
  dir: DirectionName;
  animKey: string;
  flashUntil: number;
}

interface BarricadeRuntime {
  spawnIndex: number;
  hp: number;
  maxHp: number;
  side: 'left' | 'right';
  frame: string;
  x: number;
  y: number;
}

interface BulletSlot {
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface SceneInternals {
  runReady: boolean;
  registry: Phaser.Data.DataManager;
  events: Phaser.Events.EventEmitter;
  session: SessionState;
  inputState: InputState;
  playerHp: number;
  credits: number;
  aimAngle: number;
  facing: DirectionName;
  elapsedMs: number;
  hurtAnimUntil: number;
  playerDead: boolean;
  playerMoving: boolean;
  playerFiring: boolean;
  shotsFired: number;
  wavesHeld: boolean;
  seedValue: number;
  playerSprite: Phaser.GameObjects.Sprite;
  zombies: ZombieRuntime[];
  barricades: Map<number, BarricadeRuntime>;
  bullets: BulletSlot[];
  director: WaveDirector;
  stickBases: { left: { x: number; y: number }; right: { x: number; y: number } };
  audio: AudioManager;
  createZombie(options: ZombieSpawnOptions): ZombieRuntime | null;
  damagePlayer(amount: number): void;
  damageBarricadeAt(spawnIndex: number): void;
  triggerGameOver(): void;
  syncAudioState(force?: boolean): void;
  isBetweenWavePhase(): boolean;
}

export interface TestErrorRecord {
  type: string;
  message: string;
  at: number;
}

export interface TestCanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
  canvasWidth: number;
  canvasHeight: number;
  dpr: number;
}

export interface TestBridgeSnapshot extends TestGameSnapshot {
  errors: TestErrorRecord[];
  fonts: { bangers: boolean; nunito: boolean };
  renderer: 'webgl' | 'canvas';
  viewport: {
    innerWidth: number;
    innerHeight: number;
    dpr: number;
    canvasRect: TestCanvasRect;
  };
  layout: typeof HUD_LAYOUT;
  hud: HudSnapshot | null;
}

export interface GameTestBridge {
  version: string;
  game: Phaser.Game;
  errors: TestErrorRecord[];
  layout: typeof HUD_LAYOUT;
  snapshot(): TestBridgeSnapshot;
  step(deltaMs?: number, steps?: number): TestBridgeSnapshot;
  wake(): TestBridgeSnapshot;
  toClient(x: number, y: number): { x: number; y: number };
  canvasRect(): TestCanvasRect;
  clearErrors(): void;
  pause(): boolean;
  resume(): boolean;
  restart(seed?: number): TestBridgeSnapshot;
  boardUp(spawnIndex?: number): ReturnType<GameScene['requestBoardUp']>;
  forceWave(wave: number): void;
  holdWaves(held: boolean): void;
  setHp(hp: number): void;
  setCredits(credits: number): void;
  teleportPlayer(x: number, y: number): void;
  spawnZombie(options?: DebugSpawnOptions): number;
  spawnStress(count?: number): number;
  hitBarricade(spawnIndex: number, hits?: number): void;
  damagePlayer(amount?: number): void;
  gameOver(): void;
  command(name: string, payload?: Record<string, unknown>): unknown;
}

declare global {
  interface Window {
    __GAME_TEST__?: GameTestBridge;
  }
}

const PLAYER_MIN_X = 78;
const PLAYER_MAX_X = MAP_WIDTH - 78;
const PLAYER_MIN_Y = 88;
const PLAYER_MAX_Y = MAP_HEIGHT - 72;

function clampValue(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function internals(scene: GameScene): SceneInternals {
  return scene as unknown as SceneInternals;
}

function joystickSnapshot(state: JoystickInputState, baseX: number, baseY: number) {
  return {
    active: state.active,
    pointerId: state.pointerId,
    forceX: state.forceX,
    forceY: state.forceY,
    baseX,
    baseY,
  };
}

function debugForceWave(scene: GameScene, wave: number): void {
  const s = internals(scene);
  if (!s.runReady || s.session.gameOver) return;
  s.director.forceWave(Math.max(1, Math.floor(wave)));
  s.wavesHeld = false;
  s.session = setPlayPhase(s.session, 'active');
  s.events.emit('waveStart', s.director.wave);
  s.audio.playSfx('wave_start');
  s.syncAudioState(true);
}

function debugHoldWaves(scene: GameScene, held: boolean): void {
  internals(scene).wavesHeld = held;
}

function debugSetHp(scene: GameScene, hp: number): void {
  const s = internals(scene);
  if (!s.runReady || s.session.gameOver) return;
  s.playerHp = clampValue(Math.floor(hp), 0, PLAYER_MAX_HP);
  s.events.emit('playerDamaged', s.playerHp);
  s.syncAudioState(true);
  if (s.playerHp <= 0) {
    s.triggerGameOver();
  }
}

function debugSetCredits(scene: GameScene, credits: number): void {
  const s = internals(scene);
  if (!s.runReady) return;
  s.credits = Math.max(0, Math.floor(credits));
  s.events.emit('scoreChanged', s.credits);
}

function debugTeleportPlayer(scene: GameScene, x: number, y: number): void {
  const s = internals(scene);
  if (!s.runReady || !s.playerSprite) return;
  s.playerSprite.x = clampValue(x, PLAYER_MIN_X, PLAYER_MAX_X);
  s.playerSprite.y = clampValue(y, PLAYER_MIN_Y, PLAYER_MAX_Y);
  s.playerSprite.setDepth(s.playerSprite.y);
}

function debugDamagePlayer(scene: GameScene, amount: number): void {
  const s = internals(scene);
  if (!s.runReady) return;
  s.damagePlayer(amount);
}

function debugSpawnZombie(scene: GameScene, options: DebugSpawnOptions = {}): number {
  const s = internals(scene);
  if (!s.runReady) return -1;
  const spawnIndex = options.spawnIndex;
  const spawnPoint =
    spawnIndex !== undefined && ZOMBIE_SPAWN_POINTS[spawnIndex] ? ZOMBIE_SPAWN_POINTS[spawnIndex] : null;
  const x = options.x ?? (spawnPoint ? spawnPoint.x : 200);
  const y = options.y ?? (spawnPoint ? spawnPoint.y : 360);
  const zombie = s.createZombie({ ...options, x, y });
  return zombie ? zombie.id : -1;
}

function debugSpawnStress(scene: GameScene, count = 25): number {
  const s = internals(scene);
  if (!s.runReady || s.session.gameOver) return 0;
  const total = clampValue(Math.floor(count), 1, 60);
  let created = 0;
  for (let i = 0; i < total; i += 1) {
    const angle = (i / total) * Math.PI * 2 + 0.35;
    const radius = i % 3 === 0 ? 0.72 : 0.96;
    const x = clampValue(640 + Math.cos(angle) * 430 * radius, 90, MAP_WIDTH - 90);
    const y = clampValue(380 + Math.sin(angle) * 255 * radius, 105, MAP_HEIGHT - 100);
    const zombie = s.createZombie({
      kind: i % 4 === 0 ? 'runner' : 'basic',
      x,
      y,
    });
    if (zombie) created += 1;
  }
  if (created > 0) {
    // The stress fixture replaces the wave's pending spawns so the HUD count
    // matches the zombies that are actually on screen.
    const living = s.zombies.filter((zombie) => zombie.state !== 'die').length;
    s.director.total = living;
    s.director.spawned = living;
    s.director.killed = 0;
  }
  return created;
}

function debugHitBarricade(scene: GameScene, spawnIndex: number, hits = 1): void {
  const s = internals(scene);
  if (!s.runReady) return;
  const count = clampValue(Math.floor(hits), 1, 10);
  for (let i = 0; i < count; i += 1) {
    if (!s.barricades.has(spawnIndex)) break;
    s.damageBarricadeAt(spawnIndex);
  }
}

function getTestSnapshot(scene: GameScene): TestGameSnapshot {
  const s = internals(scene);
  const hud = scene.getHudSnapshot();
  const zombiesSnapshot: TestZombieSnapshot[] = s.zombies.map((zombie) => ({
    id: zombie.id,
    kind: zombie.kind,
    x: Number(zombie.sprite.x.toFixed(2)),
    y: Number(zombie.sprite.y.toFixed(2)),
    hp: zombie.hp,
    maxHp: zombie.maxHp,
    speed: zombie.speed,
    state: zombie.state,
    dir: zombie.dir,
    anim: zombie.animKey || zombie.sprite.anims.currentAnim?.key || '',
    spawnIndex: zombie.spawnIndex,
    targetBarricade: zombie.targetBarricade,
    flash: zombie.flashUntil > 0 && s.elapsedMs < zombie.flashUntil,
  }));
  const activeZombies = zombiesSnapshot.filter((zombie) => zombie.state !== 'die');
  const activeBullets = s.bullets.filter((bullet) => bullet.active);
  const report = (s.registry.get('kit-report') as KitAssetsReport | undefined) ?? null;
  return {
    ready: s.runReady,
    seed: s.seedValue,
    elapsedMs: Number(s.elapsedMs.toFixed(2)),
    phase: s.session.phase,
    gamePhase: s.session.phase === 'paused' ? 'paused' : s.session.gameOver ? 'gameOver' : s.director.phase,
    paused: s.session.phase === 'paused',
    gameOver: s.session.gameOver,
    wave: s.director.wave,
    wavePhase: s.director.phase,
    waveActive: s.director.waveActive,
    betweenWaves: s.isBetweenWavePhase(),
    betweenTimer: Number(s.director.betweenTimer.toFixed(2)),
    spawnTimer: Number(s.director.spawnTimer.toFixed(2)),
    total: s.director.total,
    spawned: s.director.spawned,
    killed: s.director.killed,
    remaining: s.director.remaining,
    credits: s.credits,
    hp: s.playerHp,
    maxHp: PLAYER_MAX_HP,
    player: {
      x: Number(s.playerSprite.x.toFixed(2)),
      y: Number(s.playerSprite.y.toFixed(2)),
      facing: s.facing,
      anim: s.playerSprite.anims.currentAnim?.key ?? '',
      moving: s.playerMoving,
      firing: s.playerFiring,
      aimAngle: Number(s.aimAngle.toFixed(4)),
      hurt: s.elapsedMs < s.hurtAnimUntil,
      dead: s.playerDead,
      shotsFired: s.shotsFired,
    },
    zombies: zombiesSnapshot,
    activeZombieCount: activeZombies.length,
    barricades: [...s.barricades.values()].map((barricade) => ({
      spawnIndex: barricade.spawnIndex,
      side: barricade.side,
      hp: barricade.hp,
      maxHp: barricade.maxHp,
      stage: getBarricadeStage(barricade.hp),
      frame: barricade.frame,
      x: barricade.x,
      y: barricade.y,
    })),
    bullets: {
      activeCount: activeBullets.length,
      poolSize: s.bullets.length,
      items: activeBullets.map((bullet) => ({
        x: Number(bullet.x.toFixed(2)),
        y: Number(bullet.y.toFixed(2)),
        vx: Number(bullet.vx.toFixed(2)),
        vy: Number(bullet.vy.toFixed(2)),
        scale: Number(bullet.sprite.scaleX.toFixed(2)),
        glowScale: Number(bullet.glow.scaleX.toFixed(2)),
        glowVisible: bullet.glow.visible,
      })),
    },
    input: {
      left: joystickSnapshot(s.inputState.left, s.stickBases.left.x, s.stickBases.left.y),
      right: joystickSnapshot(s.inputState.right, s.stickBases.right.x, s.stickBases.right.y),
    },
    field: {
      nearestSpawn: hud.nearestSpawn,
      canBoardUp: hud.canBoardUp,
      reason: hud.boardUpReason,
      boardCost: hud.boardUpCost,
    },
    wavesHeld: s.wavesHeld,
    audio: s.audio.snapshot(),
    assets: report ? { ...report, loadErrors: [...report.loadErrors] } : null,
    scenes: {
      boot: scene.scene.isActive('BootScene'),
      game: scene.scene.isActive('GameScene'),
      hud: scene.scene.isActive('HUDScene'),
      gameOver: scene.scene.isActive('GameOverScene'),
    },
  };
}

function emptyAudioSnapshot(): AudioSnapshot {
  return {
    unlocked: false,
    ctxState: 'none',
    decodedCount: 0,
    expectedCount: 0,
    decodeErrors: [],
    loopsStarted: false,
    paused: false,
    baseGain: 0,
    chaseGain: 0,
    lowHealthGain: 0,
    ambienceGain: 0,
    gameOverStingCount: 0,
    lastSfx: null,
    sfxPlayedCount: 0,
    state: { phase: 'initial', waveActive: false, lowHealth: false, gameOver: false },
  };
}

function fallbackSnapshot(game: Phaser.Game, errors: TestErrorRecord[]): TestBridgeSnapshot {
  const registry = game.registry;
  const report = (registry.get('kit-report') as KitAssetsReport | undefined) ?? null;
  const audioManager = registry.get('audio') as { snapshot?: () => AudioSnapshot } | undefined;
  const audio = audioManager?.snapshot ? audioManager.snapshot() : emptyAudioSnapshot();
  const canvas = game.canvas;
  const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
  const canvasRect: TestCanvasRect = {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
    canvasWidth: canvas?.width ?? 0,
    canvasHeight: canvas?.height ?? 0,
    dpr: window.devicePixelRatio || 1,
  };
  const scenes = game.scene.keys as Record<string, Phaser.Scene | undefined>;
  return {
    ready: false,
    seed: 0,
    elapsedMs: 0,
    phase: 'initial',
    gamePhase: 'initial',
    paused: false,
    gameOver: false,
    wave: 0,
    wavePhase: 'initial',
    waveActive: false,
    betweenWaves: true,
    betweenTimer: 0,
    spawnTimer: 0,
    total: 0,
    spawned: 0,
    killed: 0,
    remaining: 0,
    credits: 0,
    hp: 100,
    maxHp: 100,
    player: {
      x: 640,
      y: 388,
      facing: 'down',
      anim: '',
      moving: false,
      firing: false,
      aimAngle: 0,
      hurt: false,
      dead: false,
      shotsFired: 0,
    },
    zombies: [],
    activeZombieCount: 0,
    barricades: [],
    bullets: { activeCount: 0, poolSize: 50, items: [] },
    input: {
      left: { active: false, pointerId: -1, forceX: 0, forceY: 0, baseX: HUD_LAYOUT.joysticks.left.x, baseY: HUD_LAYOUT.joysticks.left.y },
      right: { active: false, pointerId: -1, forceX: 0, forceY: 0, baseX: HUD_LAYOUT.joysticks.right.x, baseY: HUD_LAYOUT.joysticks.right.y },
    },
    field: { nearestSpawn: -1, canBoardUp: false, reason: '', boardCost: 500 },
    wavesHeld: false,
    audio,
    assets: report,
    scenes: {
      boot: Boolean(scenes.BootScene?.scene.isActive()),
      game: Boolean(scenes.GameScene?.scene.isActive()),
      hud: Boolean(scenes.HUDScene?.scene.isActive()),
      gameOver: Boolean(scenes.GameOverScene?.scene.isActive()),
    },
    errors: [...errors],
    fonts: {
      bangers: document.fonts.check('32px Bangers'),
      nunito: document.fonts.check('700 20px Nunito'),
    },
    renderer: (game.renderer as { type?: number }).type === Phaser.WEBGL ? 'webgl' : 'canvas',
    viewport: {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      canvasRect,
    },
    layout: HUD_LAYOUT,
    hud: null,
  };
}

export function installTestBridge(game: Phaser.Game): GameTestBridge {
  const errors: TestErrorRecord[] = [];
  const record = (type: string, message: string): void => {
    errors.push({ type, message, at: Date.now() });
  };

  window.addEventListener('error', (event) => {
    record('error', event.message || String(event.error ?? 'unknown error'));
  });
  window.addEventListener('unhandledrejection', (event) => {
    record('unhandledrejection', String(event.reason ?? 'unknown rejection'));
  });
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]): void => {
    record('console.error', args.map((arg) => (typeof arg === 'string' ? arg : String(arg))).join(' '));
    originalConsoleError(...args);
  };

  let manualClock = performance.now();

  const getScene = (): GameScene | null => {
    const keys = game.scene.keys as Record<string, Phaser.Scene | undefined>;
    const scene = keys.GameScene as GameScene | undefined;
    if (!scene || !scene.scene.isActive()) return null;
    return internals(scene).runReady ? scene : null;
  };

  const canvasRect = (): TestCanvasRect => {
    const canvas = game.canvas;
    const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
    return {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
      canvasWidth: canvas?.width ?? 0,
      canvasHeight: canvas?.height ?? 0,
      dpr: window.devicePixelRatio || 1,
    };
  };

  const snapshot = (): TestBridgeSnapshot => {
    const scene = getScene();
    if (!scene) {
      return fallbackSnapshot(game, errors);
    }
    const base = getTestSnapshot(scene);
    const rect = canvasRect();
    return {
      ...base,
      errors: [...errors],
      fonts: {
        bangers: document.fonts.check('32px Bangers'),
        nunito: document.fonts.check('700 20px Nunito'),
      },
      renderer: (game.renderer as { type?: number }).type === Phaser.WEBGL ? 'webgl' : 'canvas',
      viewport: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        dpr: window.devicePixelRatio || 1,
        canvasRect: rect,
      },
      layout: HUD_LAYOUT,
      hud: scene.getHudSnapshot(),
    };
  };

  const step = (deltaMs = 16, steps = 1): TestBridgeSnapshot => {
    // Match the live loop clamp so a manual step never advances more than the game can.
    const delta = Math.max(1, Math.min(MAX_STEP_DELTA_MS, deltaMs));
    const count = Math.max(1, Math.min(20000, Math.floor(steps)));
    game.loop.sleep();
    for (let i = 0; i < count; i += 1) {
      manualClock += delta;
      game.step(manualClock, delta);
    }
    return snapshot();
  };

  const wake = (): TestBridgeSnapshot => {
    game.loop.wake(true);
    return snapshot();
  };

  const restart = (seed?: number): TestBridgeSnapshot => {
    const scene = getScene();
    if (!scene) return snapshot();
    scene.restartGame(seed);
    // Let the SceneManager process the restart and launch the HUD.
    step(16, 4);
    return snapshot();
  };

  const bridge: GameTestBridge = {
    version: '1.0.0',
    game,
    errors,
    layout: HUD_LAYOUT,
    snapshot,
    step,
    wake,
    canvasRect,
    toClient(x: number, y: number): { x: number; y: number } {
      const rect = canvasRect();
      const scaleX = rect.width > 0 ? rect.width / 1280 : 1;
      const scaleY = rect.height > 0 ? rect.height / 720 : 1;
      return { x: rect.x + x * scaleX, y: rect.y + y * scaleY };
    },
    clearErrors(): void {
      errors.length = 0;
    },
    pause(): boolean {
      const scene = getScene();
      return scene ? scene.pauseGame() : false;
    },
    resume(): boolean {
      const scene = getScene();
      return scene ? scene.resumeGame() : false;
    },
    restart,
    boardUp(spawnIndex?: number) {
      const scene = getScene();
      return scene ? scene.requestBoardUp(spawnIndex) : { ok: false, reason: 'game_over' as const };
    },
    forceWave(wave: number): void {
      const scene = getScene();
      if (scene) debugForceWave(scene, wave);
    },
    holdWaves(held: boolean): void {
      const scene = getScene();
      if (scene) debugHoldWaves(scene, held);
    },
    setHp(hp: number): void {
      const scene = getScene();
      if (scene) debugSetHp(scene, hp);
    },
    setCredits(credits: number): void {
      const scene = getScene();
      if (scene) debugSetCredits(scene, credits);
    },
    teleportPlayer(x: number, y: number): void {
      const scene = getScene();
      if (scene) debugTeleportPlayer(scene, x, y);
    },
    spawnZombie(options: DebugSpawnOptions = {}): number {
      const scene = getScene();
      return scene ? debugSpawnZombie(scene, options) : -1;
    },
    spawnStress(count = 25): number {
      const scene = getScene();
      return scene ? debugSpawnStress(scene, count) : 0;
    },
    hitBarricade(spawnIndex: number, hits = 1): void {
      const scene = getScene();
      if (scene) debugHitBarricade(scene, spawnIndex, hits);
    },
    damagePlayer(amount = 10): void {
      const scene = getScene();
      if (scene) debugDamagePlayer(scene, amount);
    },
    gameOver(): void {
      const scene = getScene();
      if (scene) debugSetHp(scene, 0);
    },
    command(name: string, payload: Record<string, unknown> = {}): unknown {
      const scene = getScene();
      const num = (key: string, fallback: number): number => {
        const value = payload[key];
        return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
      };
      switch (name) {
        case 'snapshot':
          return snapshot();
        case 'step':
          return step(num('delta', 16), num('steps', 1));
        case 'wake':
          return wake();
        case 'pause':
          return bridge.pause();
        case 'resume':
          return bridge.resume();
        case 'restart':
          return restart(typeof payload.seed === 'number' ? payload.seed : undefined);
        case 'board_up':
          return bridge.boardUp(typeof payload.spawnIndex === 'number' ? payload.spawnIndex : undefined);
        case 'force_wave':
          bridge.forceWave(num('wave', 1));
          return snapshot();
        case 'hold_waves':
          bridge.holdWaves(Boolean(payload.held));
          return snapshot();
        case 'set_hp':
          bridge.setHp(num('hp', 100));
          return snapshot();
        case 'set_credits':
          bridge.setCredits(num('credits', 0));
          return snapshot();
        case 'teleport_player':
          bridge.teleportPlayer(num('x', 640), num('y', 388));
          return snapshot();
        case 'spawn_zombie':
          return bridge.spawnZombie({
            x: typeof payload.x === 'number' ? payload.x : undefined,
            y: typeof payload.y === 'number' ? payload.y : undefined,
            kind: payload.kind === 'runner' ? 'runner' : payload.kind === 'basic' ? 'basic' : undefined,
            hp: typeof payload.hp === 'number' ? payload.hp : undefined,
            speed: typeof payload.speed === 'number' ? payload.speed : undefined,
            spawnIndex: typeof payload.spawnIndex === 'number' ? payload.spawnIndex : undefined,
          });
        case 'spawn_stress':
          return bridge.spawnStress(num('count', 25));
        case 'hit_barricade':
          bridge.hitBarricade(num('spawnIndex', 0), num('hits', 1));
          return snapshot();
        case 'damage_player':
          bridge.damagePlayer(num('amount', 10));
          return snapshot();
        case 'game_over':
          bridge.gameOver();
          return snapshot();
        case 'clear_errors':
          errors.length = 0;
          return true;
        case 'scene':
          return scene ? scene.scene.key : null;
        default:
          throw new Error(`Unknown test bridge command: ${name}`);
      }
    },
  };

  window.__GAME_TEST__ = bridge;
  return bridge;
}
