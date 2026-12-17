import Phaser from 'phaser';
import type { AudioIndex, KitAssetsReport, KitManifest } from '../kit';
import { KIT_BASE } from '../kit';
import { AudioManager } from '../audio/AudioManager';

/**
 * BootScene loads the kit manifest, every atlas, and the audio index.
 * There are no generated placeholder textures: all art comes from
 * public/assets/kit/ through manifest.json.
 */
export class BootScene extends Phaser.Scene {
  private atlasesQueued = false;
  private bootFinished = false;
  private loadErrors: string[] = [];

  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      this.loadErrors.push(`${file.key}: ${file.url}`);
    });
    this.load.json('kit-manifest', `${KIT_BASE}manifest.json`);
    this.load.json('kit-audio', `${KIT_BASE}audio/audio.json`);
  }

  create(): void {
    const manifest = this.cache.json.get('kit-manifest') as KitManifest | undefined;
    if (!manifest) {
      this.failBoot(['kit-manifest: failed to load']);
      return;
    }

    if (!this.atlasesQueued) {
      this.atlasesQueued = true;
      for (const [key, atlas] of Object.entries(manifest.atlases)) {
        this.load.atlas(key, `${KIT_BASE}${atlas.image}`, `${KIT_BASE}${atlas.json}`);
      }
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        void this.finishBoot();
      });
      this.load.start();
      return;
    }
  }

  private async finishBoot(): Promise<void> {
    if (this.bootFinished) return;
    this.bootFinished = true;

    const manifest = this.cache.json.get('kit-manifest') as KitManifest | undefined;
    const audioIndex = this.cache.json.get('kit-audio') as AudioIndex | undefined;
    if (!manifest || !audioIndex) {
      this.failBoot(['kit manifest or audio index missing']);
      return;
    }

    for (const [key, atlas] of Object.entries(manifest.atlases)) {
      if (!this.textures.exists(key)) {
        this.loadErrors.push(`texture missing after load: ${key} (${atlas.frameCount} frames expected)`);
      }
    }
    for (const [key, family] of Object.entries(manifest.fonts)) {
      if (!family.file) {
        this.loadErrors.push(`font metadata missing: ${key}`);
      }
    }
    if (this.loadErrors.length > 0) {
      this.failBoot(this.loadErrors);
      return;
    }

    const animationCount = this.createAnimations(manifest);
    const fxAnimationCount = this.createFxAnimations(manifest);

    const existingAudio = this.registry.get('audio') as AudioManager | undefined;
    existingAudio?.dispose();
    const audio = new AudioManager(audioIndex, `${KIT_BASE}audio/`);
    this.registry.set('audio', audio);
    this.registry.set('audio-index', audioIndex);
    this.registry.set('audio-manager', audio);

    await this.loadFonts();

    const report: KitAssetsReport = {
      manifestLoaded: true,
      atlasesExpected: Object.keys(manifest.atlases).length,
      atlasesLoaded: Object.keys(manifest.atlases).filter((key) => this.textures.exists(key)).length,
      framesBySheet: Object.fromEntries(
        Object.entries(manifest.atlases).map(([key, atlas]) => [key, atlas.frameCount]),
      ),
      animationsCreated: animationCount,
      fxAnimationsCreated: fxAnimationCount,
      loadErrors: [...this.loadErrors],
      fonts: {
        bangers: document.fonts.check('32px Bangers'),
        nunito: document.fonts.check('700 20px Nunito'),
      },
    };
    this.registry.set('kit-manifest', manifest);
    this.registry.set('kit-audio-index', audioIndex);
    this.registry.set('kit-report', report);
    this.registry.set('audio-manager', audio);
    this.scene.start('GameScene');
  }

  private async loadFonts(): Promise<void> {
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('32px Bangers'),
          document.fonts.load('700 20px Nunito'),
        ]),
        new Promise((resolve) => window.setTimeout(resolve, 2500)),
      ]);
    } catch {
      // The game falls back to system fonts if a font cannot load.
    }
  }

  private createAnimations(manifest: KitManifest): number {
    let count = 0;
    for (const animation of manifest.animations) {
      if (this.anims.exists(animation.key)) {
        this.anims.remove(animation.key);
      }
      this.anims.create({
        key: animation.key,
        frames: animation.frames.map((frame) => ({ key: animation.sheet, frame })),
        frameRate: animation.frameRate,
        repeat: animation.repeat,
      });
      count += 1;
    }
    return count;
  }

  private createFxAnimations(manifest: KitManifest): number {
    let count = 0;
    for (const [key, def] of Object.entries(manifest.fx.animations)) {
      if (def.frames.length <= 1 || def.fps <= 0) {
        continue;
      }
      if (this.anims.exists(key)) {
        this.anims.remove(key);
      }
      this.anims.create({
        key,
        frames: def.frames.map((frame) => ({ key: manifest.fx.atlas, frame })),
        frameRate: def.fps,
        repeat: def.repeat,
      });
      count += 1;
    }
    return count;
  }

  private failBoot(errors: string[]): void {
    const report: KitAssetsReport = {
      manifestLoaded: false,
      atlasesExpected: 0,
      atlasesLoaded: 0,
      framesBySheet: {},
      animationsCreated: 0,
      fxAnimationsCreated: 0,
      loadErrors: errors,
      fonts: { bangers: false, nunito: false },
    };
    this.registry.set('kit-report', report);
    window.dispatchEvent(new CustomEvent('dead-dinner:boot-error', { detail: errors }));
    // Keep the console message for automated checks.
    // eslint-disable-next-line no-console
    console.error('Dead Dinner failed to load its kit:', errors);
  }
}
