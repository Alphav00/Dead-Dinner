export interface KitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface KitAtlasInfo {
  image: string;
  json: string;
  frameCount: number;
  page: { w: number; h: number };
}

export interface KitAnimation {
  key: string;
  sheet: string;
  frames: string[];
  frameRate: number;
  repeat: number;
}

export interface KitCharacterInfo {
  atlas: string;
  frameSize: { w: number; h: number };
  feetAnchor: { x: number; y: number };
  hitRadius: number;
  frameCount: number;
  hurtFrames: boolean;
  fillFlash: string;
  directions: string[];
  animationKeys: string[];
  muzzlePoints?: Record<string, { x: number; y: number }>;
}

export interface KitPropFrame {
  w: number;
  h: number;
  size: { w: number; h: number };
  blocks: boolean;
  footprint: KitRect;
}

export interface KitNineSlice {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface KitUIFrame {
  w: number;
  h: number;
  nineSlice: KitNineSlice | null;
  contentRect: KitRect | null;
}

export interface KitFxAnimation {
  frames: string[];
  fps: number;
  repeat: number;
}

export interface KitManifest {
  name: string;
  version: string;
  runtimeRoot: string;
  mastersRoot: string;
  grid: {
    tilePx: number;
    characterCellPx: number;
    feetAnchor: { x: number; y: number };
    hitRadius: number;
    directions: string[];
  };
  fps: Record<string, number>;
  atlases: Record<string, KitAtlasInfo>;
  characters: Record<string, KitCharacterInfo>;
  animations: KitAnimation[];
  tiles: { atlas: string; tileSize: number; frames: Record<string, { w: number; h: number }> };
  props: { atlas: string; frames: Record<string, KitPropFrame> };
  barricades: {
    atlas: string;
    frameSize: { w: number; h: number };
    frames: Record<string, { w: number; h: number }>;
    states: string[];
    sides: string[];
  };
  fx: { atlas: string; frames: Record<string, { w: number; h: number }>; animations: Record<string, KitFxAnimation> };
  ui: { atlas: string; frames: Record<string, KitUIFrame> };
  fonts: Record<string, { family: string; file: string; license: string; weight?: number }>;
  audio: { index: string };
  legacyKeys: Record<string, unknown>;
}

export interface AudioSfxEntry {
  file: string;
  group: string;
  durationSeconds: number;
  peak: number;
  rms: number;
  bytes: number;
}

export interface AudioMusicEntry {
  file: string;
  loop: boolean;
  durationSeconds: number;
  gain: number;
  bpm?: number;
  bars?: number;
  peak: number;
  rms: number;
}

export interface AudioIndex {
  version: string;
  format: Record<string, string>;
  unlock: string;
  sfxCount: number;
  sfx: Record<string, AudioSfxEntry>;
  groups: Record<string, string[]>;
  loops: {
    lowHealth: {
      file: string;
      loop: boolean;
      durationSeconds: number;
      gain: number;
      threshold: number;
      peak: number;
      rms: number;
    };
  };
  music: {
    base: AudioMusicEntry;
    chase: AudioMusicEntry;
    gameOver: AudioMusicEntry;
  };
  ambience: {
    diner: AudioMusicEntry & { threshold?: number };
  };
}

export interface KitAssetsReport {
  manifestLoaded: boolean;
  atlasesExpected: number;
  atlasesLoaded: number;
  framesBySheet: Record<string, number>;
  animationsCreated: number;
  fxAnimationsCreated: number;
  loadErrors: string[];
  fonts: { bangers: boolean; nunito: boolean };
}

export const KIT_BASE = `${import.meta.env.BASE_URL}assets/kit/`;

export const BANGERS = '"Bangers", "Arial Black", sans-serif';
export const NUNITO = '"Nunito", "Arial", sans-serif';

export const COLORS = {
  plum: 0x2a1b3d,
  plumDark: 0x1b1533,
  plumSoft: 0x4a3566,
  cream: 0xf6e7c8,
  creamCss: '#F6E7C8',
  teal: 0x2f8f8a,
  tealLight: '#6CC9C2',
  lime: 0x9be564,
  pumpkin: 0xf28c28,
  cyan: 0x38c6d9,
  cherry: 0xe5484d,
  cherryCss: '#E5484D',
  yellow: 0xffd166,
  yellowCss: '#FFD166',
  plumCss: '#2A1B3D',
  navy: 0x141b3d,
  white: 0xfff9ed,
} as const;

export type CharacterState = 'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'die' | 'down';
