import type { KitAssetsReport } from './kit';
import type { AudioSnapshot } from './audio/AudioManager';
import type { DirectionName } from './constants';

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  credits: number;
  wave: number;
  wavePhase: string;
  sessionPhase: string;
  paused: boolean;
  gameOver: boolean;
  betweenWaves: boolean;
  waveActive: boolean;
  total: number;
  remaining: number;
  betweenTimer: number;
  nearestSpawn: number;
  canBoardUp: boolean;
  boardUpReason: string;
  boardUpCost: number;
  lowHealthThreshold: number;
  lowHealth: boolean;
  barricadeCount: number;
}

export interface TestPlayerSnapshot {
  x: number;
  y: number;
  facing: DirectionName;
  anim: string;
  moving: boolean;
  firing: boolean;
  aimAngle: number;
  hurt: boolean;
  dead: boolean;
  shotsFired: number;
}

export interface TestZombieSnapshot {
  id: number;
  kind: 'basic' | 'runner';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  state: 'move' | 'attack' | 'die';
  dir: DirectionName;
  anim: string;
  spawnIndex: number;
  targetBarricade: number | null;
  flash: boolean;
}

export interface TestBarricadeSnapshot {
  spawnIndex: number;
  side: 'left' | 'right';
  hp: number;
  maxHp: number;
  stage: 1 | 2 | 3;
  frame: string;
  x: number;
  y: number;
}

export interface TestBulletSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  glowScale: number;
  glowVisible: boolean;
}

export interface TestJoystickSnapshot {
  active: boolean;
  pointerId: number;
  forceX: number;
  forceY: number;
  baseX: number;
  baseY: number;
}

export interface TestGameSnapshot {
  ready: boolean;
  seed: number;
  elapsedMs: number;
  phase: string;
  gamePhase: string;
  paused: boolean;
  gameOver: boolean;
  wave: number;
  wavePhase: string;
  waveActive: boolean;
  betweenWaves: boolean;
  betweenTimer: number;
  spawnTimer: number;
  total: number;
  spawned: number;
  killed: number;
  remaining: number;
  credits: number;
  hp: number;
  maxHp: number;
  player: TestPlayerSnapshot;
  zombies: TestZombieSnapshot[];
  activeZombieCount: number;
  barricades: TestBarricadeSnapshot[];
  bullets: {
    activeCount: number;
    poolSize: number;
    items: TestBulletSnapshot[];
  };
  input: {
    left: TestJoystickSnapshot;
    right: TestJoystickSnapshot;
  };
  field: {
    nearestSpawn: number;
    canBoardUp: boolean;
    reason: string;
    boardCost: number;
  };
  wavesHeld: boolean;
  audio: AudioSnapshot;
  assets: KitAssetsReport | null;
  scenes: {
    boot: boolean;
    game: boolean;
    hud: boolean;
    gameOver: boolean;
  };
}
