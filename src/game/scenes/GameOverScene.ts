import Phaser from 'phaser';
import { BANGERS, COLORS, NUNITO, type KitManifest } from '../kit';
import type { AudioManager } from '../audio/AudioManager';
import { gameOverHint } from '../hudCopy';
import { isTouchDevice } from '../platform';

const RETRY_RECT = { x: 640 - 160, y: 484 - 48, w: 320, h: 96 };

export class GameOverScene extends Phaser.Scene {
  private wave = 0;
  private credits = 0;
  private retried = false;
  private audio: AudioManager | null = null;

  constructor() {
    super({ key: 'GameOverScene' });
  }

  init(data?: { wave?: number; credits?: number; seed?: number }): void {
    this.wave = typeof data?.wave === 'number' ? data.wave : 0;
    this.credits = typeof data?.credits === 'number' ? data.credits : 0;
    this.retried = false;
  }

  create(): void {
    const manifest = this.registry.get('kit-manifest') as KitManifest | undefined;
    const audio = this.registry.get('audio') as AudioManager | undefined;
    if (!manifest) return;
    this.audio = audio ?? null;

    const slice = manifest.ui.frames.panel_cream?.nineSlice ?? { left: 24, right: 24, top: 24, bottom: 24 };
    const buttonSlice = manifest.ui.frames.button_idle?.nineSlice ?? { left: 20, right: 20, top: 20, bottom: 20 };

    // Dimmed diner checker behind the card so the end screen is not a bare field.
    const backdrop = this.add.graphics().setDepth(0);
    for (let row = 0; row < 12; row += 1) {
      for (let col = 0; col < 20; col += 1) {
        backdrop.fillStyle((col + row) % 2 === 0 ? 0x233c4c : 0x2b2444, 1);
        backdrop.fillRect(col * 64, row * 64, 64, 64);
      }
    }
    this.add.rectangle(0, 0, 1280, 720, COLORS.plumDark, 0.6).setOrigin(0, 0).setDepth(1);
    this.add
      .nineslice(640, 360, 'ui', 'panel_cream', 560, 440, slice.left, slice.right, slice.top, slice.bottom)
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(640, 204, 'GAME OVER', {
        fontFamily: BANGERS,
        fontSize: '80px',
        color: COLORS.cherryCss,
        stroke: COLORS.plumCss,
        strokeThickness: 8,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.add
      .text(640, 274, 'The diner is closed… for now.', {
        fontFamily: NUNITO,
        fontSize: '22px',
        color: '#4A3566',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);

    this.add
      .text(520, 342, 'WAVE REACHED', {
        fontFamily: NUNITO,
        fontSize: '16px',
        color: '#4A3566',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.add
      .text(520, 376, `${Math.max(1, this.wave)}`, {
        fontFamily: NUNITO,
        fontSize: '42px',
        fontStyle: 'bold',
        color: COLORS.plumCss,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.add
      .text(760, 342, 'CREDITS EARNED', {
        fontFamily: NUNITO,
        fontSize: '16px',
        color: '#4A3566',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.add
      .text(760, 376, `${this.credits}`, {
        fontFamily: NUNITO,
        fontSize: '42px',
        fontStyle: 'bold',
        color: COLORS.plumCss,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);

    this.add
      .nineslice(640, 484, 'ui', 'button_idle', 320, 96, buttonSlice.left, buttonSlice.right, buttonSlice.top, buttonSlice.bottom)
      .setOrigin(0.5)
      .setDepth(3);
    this.add
      .text(640, 481, 'RETRY', {
        fontFamily: BANGERS,
        fontSize: '40px',
        color: COLORS.creamCss,
        stroke: COLORS.plumCss,
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.add
      .text(640, 552, gameOverHint(isTouchDevice()), {
        fontFamily: NUNITO,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#3B2755',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(4);

    this.input.on('pointerdown', this.onPointerDown, this);
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on('keydown-ENTER', this.onRetryKey, this);
      keyboard.on('keydown-SPACE', this.onRetryKey, this);
      keyboard.on('keydown-R', this.onRetryKey, this);
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  private onShutdown(): void {
    this.input.off('pointerdown', this.onPointerDown, this);
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.off('keydown-ENTER', this.onRetryKey, this);
      keyboard.off('keydown-SPACE', this.onRetryKey, this);
      keyboard.off('keydown-R', this.onRetryKey, this);
    }
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (
      pointer.x >= RETRY_RECT.x &&
      pointer.x <= RETRY_RECT.x + RETRY_RECT.w &&
      pointer.y >= RETRY_RECT.y &&
      pointer.y <= RETRY_RECT.y + RETRY_RECT.h
    ) {
      this.retry();
    }
  }

  private onRetryKey(): void {
    this.retry();
  }

  private retry(): void {
    if (this.retried) return;
    this.retried = true;
    this.audio?.playSfx('ui_tap');
    const nextSeed = ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
    this.scene.start('GameScene', { seed: nextSeed });
  }
}
