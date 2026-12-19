import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { HERO_MUZZLE_POINTS } from '../../src/game/rules/combat';
import { DIRECTIONS } from '../../src/game/constants';

const ROOT = process.cwd();
const KIT = path.join(ROOT, 'public', 'assets', 'kit');
const MASTERS = path.join(ROOT, 'art-source', 'kit');
const manifest = JSON.parse(fs.readFileSync(path.join(KIT, 'manifest.json'), 'utf8'));
const audio = JSON.parse(fs.readFileSync(path.join(KIT, 'audio', 'audio.json'), 'utf8'));

const read = (rel: string) => fs.readFileSync(path.join(KIT, rel));
const exists = (rel: string) => fs.existsSync(path.join(KIT, rel));

function pngInfo(rel: string): { width: number; height: number; bytes: number } {
  const buf = read(rel);
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

function wavInfo(rel: string) {
  const buf = read(rel);
  expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(buf.subarray(8, 12).toString('ascii')).toBe('WAVE');
  let pos = 12;
  let fmt: { format: number; channels: number; sampleRate: number; bits: number } | null = null;
  let dataBytes = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.subarray(pos, pos + 4).toString('ascii');
    const size = buf.readUInt32LE(pos + 4);
    const start = pos + 8;
    if (id === 'fmt ') {
      fmt = {
        format: buf.readUInt16LE(start),
        channels: buf.readUInt16LE(start + 2),
        sampleRate: buf.readUInt32LE(start + 4),
        bits: buf.readUInt16LE(start + 14),
      };
    } else if (id === 'data') {
      dataBytes = size;
    }
    pos = start + size + (size % 2);
  }
  expect(fmt).not.toBeNull();
  const f = fmt!;
  return {
    ...f,
    dataBytes,
    durationSeconds: dataBytes / (f.sampleRate * f.channels * (f.bits / 8)),
  };
}

const TILE_NAMES = [
  'floor_check_a',
  'floor_check_b',
  'floor_worn',
  'floor_cracked',
  'floor_spill',
  'floor_mat',
  'wall_top',
  'wall_bottom',
  'wall_left',
  'wall_right',
  'wall_corner_tl',
  'wall_corner_tr',
  'wall_corner_bl',
  'wall_corner_br',
  'door_left',
  'door_right',
  'window_left',
  'window_right',
  'decal_slime',
  'decal_footprints',
  'decal_fries',
  'poster_a',
  'poster_b',
];

const PROP_NAMES = [
  'counter_left',
  'counter_mid',
  'counter_right',
  'table_a',
  'table_b',
  'jukebox',
  'pie_case',
  'neon_sign_a',
  'neon_sign_b',
  'neon_sign_c',
  'neon_sign_d',
];

const FX_NAMES = [
  'bolt',
  ...Array.from({ length: 4 }, (_, i) => `muzzle_flash_${i}`),
  ...Array.from({ length: 4 }, (_, i) => `hit_splat_${i}`),
  ...Array.from({ length: 4 }, (_, i) => `hit_stars_${i}`),
  ...Array.from({ length: 4 }, (_, i) => `footstep_dust_${i}`),
  ...Array.from({ length: 8 }, (_, i) => `goo_burst_${i}`),
  ...Array.from({ length: 5 }, (_, i) => `spawn_puff_${i}`),
  ...Array.from({ length: 6 }, (_, i) => `board_splinters_${i}`),
  ...Array.from({ length: 3 }, (_, i) => `goo_bit_${i}`),
  ...Array.from({ length: 3 }, (_, i) => `star_bit_${i}`),
];

const UI_NAMES = [
  'panel_cream',
  'panel_dark',
  'button_idle',
  'button_pressed',
  'button_disabled',
  'health_frame',
  'health_fill_green',
  'health_fill_yellow',
  'health_fill_red',
  'credit_badge',
  'wave_banner',
  'joystick_base',
  'joystick_thumb',
  'round_button_idle',
  'round_button_pressed',
  'icon_coin',
  'icon_heart',
  'icon_hammer',
  'icon_pause',
  'icon_restart',
];

const BARRICADE_NAMES = ['left', 'right'].flatMap((side) =>
  ['intact', 'cracked', 'nearly_broken'].map((state) => `barricade_${side}_${state}`),
);

function expectedCharacterFrames(kind: 'hero' | 'basic' | 'runner'): string[] {
  if (kind === 'hero') {
    const names: string[] = [];
    for (const dir of DIRECTIONS) {
      for (const [state, count] of [
        ['idle', 2],
        ['run', 6],
        ['hurt', 1],
      ] as const) {
        for (let i = 0; i < count; i += 1) names.push(`hero_${state}_${dir}_${i}`);
      }
    }
    for (let i = 0; i < 4; i += 1) names.push(`hero_down_${i}`);
    return names;
  }
  const move = kind === 'basic' ? 'walk' : 'run';
  const names: string[] = [];
  for (const dir of DIRECTIONS) {
    for (let i = 0; i < 6; i += 1) names.push(`zombie_${kind}_${move}_${dir}_${i}`);
    for (let i = 0; i < 4; i += 1) names.push(`zombie_${kind}_attack_${dir}_${i}`);
  }
  for (let i = 0; i < 6; i += 1) names.push(`zombie_${kind}_die_${i}`);
  return names;
}

describe('kit manifest and atlases', () => {
  it('indexes every atlas with the approved pages and frame counts', () => {
    const expected: Record<string, { count: number; page: [number, number] }> = {
      hero: { count: 76, page: [1024, 1024] },
      zombie_basic: { count: 86, page: [1024, 1024] },
      zombie_runner: { count: 86, page: [1024, 1024] },
      tiles: { count: 23, page: [512, 512] },
      props: { count: 11, page: [1024, 512] },
      barricades: { count: 6, page: [512, 512] },
      fx: { count: 42, page: [512, 512] },
      ui: { count: 20, page: [512, 512] },
    };
    expect(Object.keys(manifest.atlases).sort()).toEqual(Object.keys(expected).sort());
    for (const [key, spec] of Object.entries(expected)) {
      const atlas = manifest.atlases[key];
      expect(atlas.frameCount).toBe(spec.count);
      expect(atlas.page).toEqual({ w: spec.page[0], h: spec.page[1] });
      expect(atlas.page.w).toBeLessThanOrEqual(2048);
      expect(atlas.page.h).toBeLessThanOrEqual(2048);
      expect(exists(atlas.image)).toBe(true);
      expect(exists(atlas.json)).toBe(true);
      const info = pngInfo(atlas.image);
      expect([info.width, info.height]).toEqual(spec.page);
      expect(info.bytes).toBeLessThanOrEqual(12 * 1024 * 1024);
      const json = JSON.parse(read(atlas.json));
      expect(json.meta.image).toBe(path.basename(atlas.image));
      expect(json.meta.size).toEqual({ w: spec.page[0], h: spec.page[1] });
      const rects = Object.values(json.frames) as Array<{ frame: { x: number; y: number; w: number; h: number } }>;
      expect(rects).toHaveLength(spec.count);
      for (const entry of rects) {
        const f = entry.frame;
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.x + f.w).toBeLessThanOrEqual(spec.page[0]);
        expect(f.y + f.h).toBeLessThanOrEqual(spec.page[1]);
        expect(f.w).toBeGreaterThan(0);
        expect(f.h).toBeGreaterThan(0);
      }
      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) {
          const a = rects[i].frame;
          const b = rects[j].frame;
          const separated = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(separated).toBe(true);
        }
      }
    }
  });

  it('stays inside the disk and texture-memory budgets', () => {
    let imageBytes = 0;
    let textureBytes = 0;
    let textureBytesWithMips = 0;
    for (const atlas of Object.values(manifest.atlases) as Array<{ image: string; page: { w: number; h: number } }>) {
      const info = pngInfo(atlas.image);
      imageBytes += info.bytes;
      const raw = atlas.page.w * atlas.page.h * 4;
      textureBytes += raw;
      textureBytesWithMips += raw * (4 / 3);
    }
    expect(imageBytes).toBeLessThanOrEqual(12 * 1024 * 1024);
    expect(textureBytes).toBeLessThanOrEqual(32 * 1024 * 1024);
    expect(textureBytesWithMips).toBeLessThanOrEqual(32 * 1024 * 1024);
  });

  it('pins grid, anchor, hit radius, fps and eight directions', () => {
    expect(manifest.grid).toMatchObject({
      tilePx: 64,
      characterCellPx: 96,
      feetAnchor: { x: 48, y: 80 },
      hitRadius: 14,
      directions: DIRECTIONS,
    });
    expect(DIRECTIONS).toHaveLength(8);
    expect(manifest.fps).toEqual({ idle: 4, walk: 8, run: 12, attack: 12, hurt: 12, die: 12 });
  });
});

describe('characters', () => {
  it('has the exact hero frames, 8 muzzle points and directional animations', () => {
    const atlasFrames = Object.keys(JSON.parse(read('characters/hero.json')).frames).sort();
    expect(atlasFrames).toEqual(expectedCharacterFrames('hero').sort());
    expect(manifest.characters.hero.frameCount).toBe(76);
    expect(manifest.characters.hero.frameSize).toEqual({ w: 96, h: 96 });
    expect(manifest.characters.hero.feetAnchor).toEqual({ x: 48, y: 80 });
    expect(manifest.characters.hero.hitRadius).toBe(14);
    expect(manifest.characters.hero.hurtFrames).toBe(true);
    expect(manifest.characters.hero.muzzlePoints).toEqual(HERO_MUZZLE_POINTS);
    expect(Object.keys(manifest.characters.hero.muzzlePoints)).toEqual([...DIRECTIONS]);
    const info = pngInfo(manifest.atlases.hero.image);
    expect([info.width, info.height]).toEqual([1024, 1024]);

    const anims = manifest.animations.filter((a: { sheet: string }) => a.sheet === 'hero');
    for (const dir of DIRECTIONS) {
      for (const [state, fps, count] of [
        ['idle', 4, 2],
        ['run', 12, 6],
        ['hurt', 12, 1],
      ] as const) {
        const anim = anims.find((a: { key: string }) => a.key === `hero_${state}_${dir}`);
        expect(anim, `hero_${state}_${dir}`).toBeTruthy();
        expect(anim.frameRate).toBe(fps);
        expect(anim.frames).toHaveLength(count);
        expect(anim.frames[0]).toBe(`hero_${state}_${dir}_0`);
      }
    }
    const down = anims.find((a: { key: string }) => a.key === 'hero_down');
    expect(down.frames).toEqual(['hero_down_0', 'hero_down_1', 'hero_down_2', 'hero_down_3']);
    expect(down.frameRate).toBe(12);
    // Every muzzle point must sit inside the 96x96 cell when anchored at the feet.
    for (const [dir, point] of Object.entries(HERO_MUZZLE_POINTS)) {
      expect(point, dir).toEqual(manifest.characters.hero.muzzlePoints[dir]);
      expect(48 + point.x).toBeGreaterThan(0);
      expect(48 + point.x).toBeLessThan(96);
      expect(80 + point.y).toBeGreaterThan(0);
      expect(80 + point.y).toBeLessThan(96);
    }
  });

  it('has exact zombie_basic and zombie_runner frames with no hurt frames', () => {
    for (const kind of ['basic', 'runner'] as const) {
      const key = `zombie_${kind}`;
      const move = kind === 'basic' ? 'walk' : 'run';
      const moveFps = kind === 'basic' ? 8 : 12;
      const frames = Object.keys(JSON.parse(read(`characters/${key}.json`)).frames).sort();
      expect(frames).toEqual(expectedCharacterFrames(kind).sort());
      expect(frames).toHaveLength(86);
      expect(frames.some((n) => n.includes('hurt'))).toBe(false);
      const meta = manifest.characters[key];
      expect(meta.frameCount).toBe(86);
      expect(meta.hurtFrames).toBe(false);
      expect(meta.fillFlash).toBe('0xffffff');
      expect(meta.feetAnchor).toEqual({ x: 48, y: 80 });
      expect(meta.hitRadius).toBe(14);
      const anims = manifest.animations.filter((a: { sheet: string }) => a.sheet === key);
      for (const dir of DIRECTIONS) {
        const m = anims.find((a: { key: string }) => a.key === `zombie_${kind}_${move}_${dir}`);
        expect(m.frameRate).toBe(moveFps);
        expect(m.frames).toHaveLength(6);
        const attack = anims.find((a: { key: string }) => a.key === `zombie_${kind}_attack_${dir}`);
        expect(attack.frameRate).toBe(12);
        expect(attack.frames).toHaveLength(4);
      }
      const die = anims.find((a: { key: string }) => a.key === `zombie_${kind}_die`);
      expect(die.frameRate).toBe(12);
      expect(die.frames).toHaveLength(6);
      expect(die.repeat).toBe(0);
    }
  });
});

describe('world, FX and UI frames', () => {
  it('has the exact tile frames at 64x64', () => {
    expect(Object.keys(manifest.tiles.frames).sort()).toEqual([...TILE_NAMES].sort());
    expect(manifest.tiles.tileSize).toBe(64);
    const atlasFrames = JSON.parse(read('diner/diner_tiles.json')).frames;
    for (const name of TILE_NAMES) {
      expect(atlasFrames[name], name).toBeTruthy();
      expect(atlasFrames[name].frame.w).toBe(64);
      expect(atlasFrames[name].frame.h).toBe(64);
      expect(manifest.tiles.frames[name]).toEqual({ w: 64, h: 64 });
    }
  });

  it('has the exact prop frames, sizes and footprints', () => {
    expect(Object.keys(manifest.props.frames).sort()).toEqual([...PROP_NAMES].sort());
    const expectedSizes: Record<string, { w: number; h: number }> = {
      counter_left: { w: 64, h: 96 },
      counter_mid: { w: 128, h: 96 },
      counter_right: { w: 64, h: 96 },
      table_a: { w: 128, h: 96 },
      table_b: { w: 128, h: 96 },
      jukebox: { w: 80, h: 112 },
      pie_case: { w: 96, h: 64 },
      neon_sign_a: { w: 160, h: 64 },
      neon_sign_b: { w: 160, h: 64 },
      neon_sign_c: { w: 160, h: 64 },
      neon_sign_d: { w: 160, h: 64 },
    };
    const atlasFrames = JSON.parse(read('diner/diner_props.json')).frames;
    for (const name of PROP_NAMES) {
      const meta = manifest.props.frames[name];
      expect(meta.size).toEqual(expectedSizes[name]);
      expect(meta.footprint.w).toBeGreaterThan(0);
      expect(meta.footprint.h).toBeGreaterThan(0);
      expect(meta.footprint.x).toBeGreaterThanOrEqual(0);
      expect(meta.footprint.y).toBeGreaterThanOrEqual(0);
      expect(meta.footprint.x + meta.footprint.w).toBeLessThanOrEqual(meta.size.w);
      expect(meta.footprint.y + meta.footprint.h).toBeLessThanOrEqual(meta.size.h);
      expect(atlasFrames[name].frame.w).toBe(expectedSizes[name].w);
      expect(atlasFrames[name].frame.h).toBe(expectedSizes[name].h);
    }
  });

  it('has six 64x96 barricades for left/right and all three states', () => {
    expect(Object.keys(manifest.barricades.frames).sort()).toEqual([...BARRICADE_NAMES].sort());
    const atlasFrames = JSON.parse(read('diner/barricades.json')).frames;
    for (const name of BARRICADE_NAMES) {
      expect(atlasFrames[name].frame.w).toBe(64);
      expect(atlasFrames[name].frame.h).toBe(96);
    }
    expect(manifest.barricades.states).toEqual(['intact', 'cracked', 'nearly_broken']);
    expect(manifest.barricades.sides).toEqual(['left', 'right']);
  });

  it('has all 42 FX frames with the exact group sizes', () => {
    expect(FX_NAMES).toHaveLength(42);
    expect(Object.keys(manifest.fx.frames).sort()).toEqual([...FX_NAMES].sort());
    const atlasFrames = JSON.parse(read('fx/fx_gameplay.json')).frames;
    const sizes: Record<string, [number, number]> = {
      bolt: [24, 24],
      muzzle_flash: [48, 48],
      hit_splat: [48, 48],
      goo_burst: [64, 64],
      hit_stars: [32, 32],
      footstep_dust: [32, 32],
      spawn_puff: [64, 64],
      board_splinters: [64, 64],
      goo_bit: [12, 12],
      star_bit: [12, 12],
    };
    for (const name of FX_NAMES) {
      const prefix = Object.keys(sizes).find((p) => name === p || name.startsWith(`${p}_`))!;
      expect([atlasFrames[name].frame.w, atlasFrames[name].frame.h], name).toEqual(sizes[prefix]);
    }
    const anims = manifest.fx.animations;
    expect(anims.muzzle_flash.frames).toHaveLength(4);
    expect(anims.goo_burst.frames).toHaveLength(8);
    expect(anims.spawn_puff.frames).toHaveLength(5);
    expect(anims.board_splinters.frames).toHaveLength(6);
    expect(anims.footstep_dust.frames).toHaveLength(4);
    expect(anims.hit_stars.frames).toHaveLength(4);
    expect(anims.goo_bit.frames).toHaveLength(3);
    expect(anims.star_bit.frames).toHaveLength(3);
  });

  it('has the 20 UI frames with stretch margins for panels, buttons, bars and banners', () => {
    expect(Object.keys(manifest.ui.frames).sort()).toEqual([...UI_NAMES].sort());
    const atlasFrames = JSON.parse(read('ui/ui_hud.json')).frames;
    const sizes: Record<string, [number, number]> = {
      panel_cream: [64, 64],
      panel_dark: [64, 64],
      button_idle: [64, 64],
      button_pressed: [64, 64],
      button_disabled: [64, 64],
      health_frame: [128, 32],
      health_fill_green: [64, 16],
      health_fill_yellow: [64, 16],
      health_fill_red: [64, 16],
      credit_badge: [128, 40],
      wave_banner: [256, 64],
      joystick_base: [160, 160],
      joystick_thumb: [72, 72],
      round_button_idle: [88, 88],
      round_button_pressed: [88, 88],
      icon_coin: [24, 24],
      icon_heart: [24, 24],
      icon_hammer: [24, 24],
      icon_pause: [40, 40],
      icon_restart: [40, 40],
    };
    for (const name of UI_NAMES) {
      expect(manifest.ui.frames[name].w, name).toBe(sizes[name][0]);
      expect(manifest.ui.frames[name].h, name).toBe(sizes[name][1]);
      expect([atlasFrames[name].frame.w, atlasFrames[name].frame.h]).toEqual(sizes[name]);
    }
    for (const name of ['panel_cream', 'panel_dark']) {
      expect(manifest.ui.frames[name].nineSlice).toEqual({ left: 24, right: 24, top: 24, bottom: 24 });
    }
    for (const name of ['button_idle', 'button_pressed', 'button_disabled']) {
      expect(manifest.ui.frames[name].nineSlice).toEqual({ left: 20, right: 20, top: 20, bottom: 20 });
    }
    const frame = manifest.ui.frames.health_frame;
    const fill = manifest.ui.frames.health_fill_green;
    expect(frame.nineSlice).toBeTruthy();
    expect(frame.contentRect).toEqual({ x: 8, y: 8, w: 112, h: 16 });
    expect(fill.nineSlice).toBeTruthy();
    expect(manifest.ui.frames.wave_banner.nineSlice).toBeTruthy();
    expect(manifest.ui.frames.credit_badge.nineSlice).toBeTruthy();
    const banner = manifest.ui.frames.wave_banner;
    const area = banner.contentRect;
    expect(area.x).toBeGreaterThanOrEqual(banner.nineSlice.left);
    expect(area.x + area.w).toBeLessThanOrEqual(banner.w - banner.nineSlice.right);
  });
});

describe('fonts, licences and masters', () => {
  it('ships Bangers and Nunito Bold with OFL texts', () => {
    for (const rel of ['ui/fonts/Bangers-Regular.woff2', 'ui/fonts/Nunito-Bold.woff2']) {
      const info = read(rel);
      expect(info.length).toBeGreaterThan(5000);
      expect(info.subarray(0, 4).toString('ascii')).toBe('wOF2');
    }
    for (const rel of ['ui/fonts/OFL-Bangers.txt', 'ui/fonts/OFL-Nunito.txt']) {
      const text = read(rel).toString('utf8');
      expect(text.toLowerCase()).toContain('sil open font license');
      expect(text.toLowerCase()).toContain('version 1.1');
    }
    expect(manifest.fonts.display.family).toBe('Bangers');
    expect(manifest.fonts.body.family).toBe('Nunito');
    expect(manifest.fonts.display.file).toBe('ui/fonts/Bangers-Regular.woff2');
    expect(manifest.fonts.body.file).toBe('ui/fonts/Nunito-Bold.woff2');
  });

  it('keeps editable masters and contact sheets alongside the generator scripts', () => {
    for (const rel of [
      'kit_common.py',
      'kit_characters.py',
      'kit_world.py',
      'generate_art.py',
      'audio/generate_audio.py',
      'fonts/Bangers-Regular.ttf',
      'sources/hero_frames.png',
      'sources/zombie_basic_frames.png',
      'sources/zombie_runner_frames.png',
      'sources/tiles_frames.png',
      'sources/props_frames.png',
      'sources/barricades_frames.png',
      'sources/fx_frames.png',
      'sources/ui_frames.png',
      'contact_sheets/characters_hero_1x.png',
      'contact_sheets/props_1x.png',
      'contact_sheets/ui_nine_slice_preview.png',
      'contact_sheets/tiles_scene_2x.png',
    ]) {
      expect(fs.existsSync(path.join(MASTERS, rel)), rel).toBe(true);
    }
  });
});

describe('legacy placeholder mapping', () => {
  const legacy = manifest.legacyKeys as Record<string, any>;
  const sheetFrames = (sheet: string): string[] => {
    switch (sheet) {
      case 'hero':
      case 'zombie_basic':
      case 'zombie_runner':
        return Object.keys(JSON.parse(read(manifest.atlases[sheet].json)).frames);
      case 'tiles':
        return Object.keys(manifest.tiles.frames);
      case 'props':
        return Object.keys(manifest.props.frames);
      case 'barricades':
        return Object.keys(manifest.barricades.frames);
      case 'fx':
        return Object.keys(manifest.fx.frames);
      case 'ui':
        return Object.keys(manifest.ui.frames);
      default:
        throw new Error(`unknown sheet ${sheet}`);
    }
  };

  it('maps every old placeholder texture key and rectangle prop', () => {
    const oldPlaceholders = [
      'player',
      'zombie',
      'zombie_runner',
      'bullet',
      'joystick_base',
      'joystick_thumb',
      'board_up',
      'particle_green',
      'particle_red',
      'floor_tile',
      'wall_segment',
      'spawn_marker',
    ];
    const rectangleProps = ['rect_counter', 'rect_table'];
    const hudRects = ['hud_health_bg', 'hud_health_fill', 'hud_credits', 'hud_wave', 'hud_prompt'];
    for (const key of [...oldPlaceholders, ...rectangleProps, ...hudRects]) {
      expect(legacy[key], `legacy key ${key}`).toBeTruthy();
    }
    for (const [key, mapping] of Object.entries(legacy)) {
      expect(manifest.atlases[mapping.sheet], `${key} sheet`).toBeTruthy();
      const frames = sheetFrames(mapping.sheet);
      if (typeof mapping.frame === 'string') {
        expect(frames, `${key} -> ${mapping.frame}`).toContain(mapping.frame);
      }
      if (Array.isArray(mapping.frames)) {
        expect(mapping.frames.length).toBeGreaterThan(0);
        for (const frame of mapping.frames) {
          expect(frames, `${key} -> ${frame}`).toContain(frame);
        }
      }
    }
  });

  it('keeps muzzle points aligned with the rules module', () => {
    for (const dir of DIRECTIONS) {
      const rulePoint = HERO_MUZZLE_POINTS[dir];
      const kitPoint = manifest.characters.hero.muzzlePoints[dir];
      expect(kitPoint.x, dir).toBe(rulePoint.x);
      expect(kitPoint.y, dir).toBe(rulePoint.y);
    }
  });
});

describe('audio index and files', () => {
  it('ships 29 WAV SFX, low-health loop, aligned music loops, sting and ambience', () => {
    const sfxNames = Object.keys(audio.sfx);
    expect(sfxNames).toHaveLength(29);
    const expectedNames = [
      'player_step_1',
      'player_step_2',
      'player_step_3',
      'player_hurt',
      'player_death',
      'blaster_fire_1',
      'blaster_fire_2',
      'bullet_impact_1',
      'bullet_impact_2',
      'zombie_groan_1',
      'zombie_groan_2',
      'zombie_groan_3',
      'runner_squeal_1',
      'runner_squeal_2',
      'zombie_hit_1',
      'zombie_hit_2',
      'zombie_die_1',
      'zombie_die_2',
      'zombie_die_3',
      'zombie_spawn',
      'board_build',
      'board_hit_1',
      'board_hit_2',
      'board_break',
      'credit_tick',
      'wave_start',
      'wave_clear',
      'ui_tap',
      'ui_denied',
    ];
    expect(sfxNames.sort()).toEqual(expectedNames.sort());
    const wavFiles = fs.readdirSync(path.join(KIT, 'audio', 'sfx')).filter((f) => f.endsWith('.wav'));
    expect(wavFiles).toHaveLength(29);
    for (const name of sfxNames) {
      const entry = audio.sfx[name];
      expect(entry.file).toBe(`sfx/${name}.wav`);
      expect(exists(`audio/${entry.file}`)).toBe(true);
      const wav = wavInfo(`audio/${entry.file}`);
      expect(wav.format).toBe(1);
      expect(wav.channels).toBe(1);
      expect(wav.bits).toBe(16);
      expect(wav.sampleRate).toBe(44100);
      expect(wav.durationSeconds).toBeGreaterThan(0.05);
      expect(wav.durationSeconds).toBeLessThan(2.0);
      expect(Math.abs(wav.durationSeconds - entry.durationSeconds)).toBeLessThan(0.02);
      expect(entry.peak).toBeGreaterThan(0.2);
      expect(entry.peak).toBeLessThanOrEqual(0.95);
    }
    // groups cover the multi-variant sets
    expect(audio.groups.playerStep).toEqual(['player_step_1', 'player_step_2', 'player_step_3']);
    expect(audio.groups.blaster).toEqual(['blaster_fire_1', 'blaster_fire_2']);
    expect(audio.groups.bulletImpact).toEqual(['bullet_impact_1', 'bullet_impact_2']);
    expect(audio.groups.zombieGroan).toHaveLength(3);
    expect(audio.groups.runnerSqueal).toHaveLength(2);
    expect(audio.groups.zombieHit).toHaveLength(2);
    expect(audio.groups.zombieDie).toHaveLength(3);
    expect(audio.groups.boardHit).toEqual(['board_hit_1', 'board_hit_2']);
  });

  it('has decodable OGG containers and aligned, in-range music/ambience durations', () => {
    const oggPaths = [
      'audio/sfx/sfx_low_health_loop.ogg',
      'audio/music/gameplay_base_loop.ogg',
      'audio/music/gameplay_chase_layer.ogg',
      'audio/music/game_over_sting.ogg',
      'audio/ambience/diner_loop.ogg',
    ];
    for (const rel of oggPaths) {
      const buf = read(rel);
      expect(buf.subarray(0, 4).toString('ascii'), rel).toBe('OggS');
      expect(buf.length, rel).toBeGreaterThan(4000);
    }
    const base = audio.music.base;
    const chase = audio.music.chase;
    expect(base.file).toBe('music/gameplay_base_loop.ogg');
    expect(chase.file).toBe('music/gameplay_chase_layer.ogg');
    expect(base.durationSeconds).toBe(chase.durationSeconds);
    expect(base.durationSeconds).toBeGreaterThanOrEqual(64);
    expect(base.durationSeconds).toBeLessThanOrEqual(96);
    expect(base.bpm).toBe(120);
    expect(base.bars).toBeGreaterThan(0);
    expect(base.loop).toBe(true);
    expect(chase.loop).toBe(true);
    const sting = audio.music.gameOver;
    expect(sting.file).toBe('music/game_over_sting.ogg');
    expect(sting.durationSeconds).toBeGreaterThanOrEqual(4);
    expect(sting.durationSeconds).toBeLessThanOrEqual(6);
    expect(sting.loop).toBe(false);
    const ambience = audio.ambience.diner;
    expect(ambience.file).toBe('ambience/diner_loop.ogg');
    expect(ambience.durationSeconds).toBeGreaterThanOrEqual(20);
    expect(ambience.durationSeconds).toBeLessThanOrEqual(30);
    expect(ambience.loop).toBe(true);
    const low = audio.loops.lowHealth;
    expect(low.file).toBe('sfx/sfx_low_health_loop.ogg');
    expect(low.loop).toBe(true);
    expect(low.threshold).toBe(0.3);
    expect(low.durationSeconds).toBeGreaterThanOrEqual(2);
    expect(low.durationSeconds).toBeLessThanOrEqual(8);
  });

  it('keeps the whole audio folder under 10 MB', () => {
    let total = 0;
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else total += fs.statSync(full).size;
      }
    };
    walk(path.join(KIT, 'audio'));
    expect(total).toBeLessThanOrEqual(10 * 1024 * 1024);
    expect(total).toBeGreaterThan(500 * 1024);
  });
});
