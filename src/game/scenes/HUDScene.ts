import Phaser from 'phaser';
import { HUD_LAYOUT, pointInRect } from '../hudLayout';
import { formatStatusCopy } from '../hudCopy';
import { isTouchDevice } from '../platform';
import { BANGERS, COLORS, NUNITO, type KitManifest } from '../kit';
import type { GameScene } from './GameScene';

type HealthColor = 'green' | 'yellow' | 'red';

const HEALTH_FILL_LEFT = HUD_LAYOUT.health.fill.x;
const HEALTH_FILL_TOP = HUD_LAYOUT.health.fill.y;
const HEALTH_FILL_HEIGHT = HUD_LAYOUT.health.fill.h;
const HEALTH_FILL_WIDTH = HUD_LAYOUT.health.fill.w;
const HEALTH_FILL_CENTER_Y = HEALTH_FILL_TOP + HEALTH_FILL_HEIGHT / 2;

function buttonRect(button: { cx: number; cy: number; w: number; h: number }): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  return { x: button.cx - button.w / 2, y: button.cy - button.h / 2, w: button.w, h: button.h };
}

const RESUME_RECT = buttonRect(HUD_LAYOUT.pauseOverlay.resume);
const RESTART_RECT = buttonRect(HUD_LAYOUT.pauseOverlay.restart);

/**
 * HUDScene draws the 1280x720 overlay and routes its buttons to GameScene.
 * All game rules (including Board Up gating) live in GameScene/rules; this
 * scene only reads getHudSnapshot() and draws it. State is polled, so a pause,
 * restart, or wake from sleep can never leave stale or duplicate listeners.
 */
export class HUDScene extends Phaser.Scene {
  private gameScene!: GameScene;
  private manifest!: KitManifest;
  private touch = false;

  private hpFills: Record<HealthColor, Phaser.GameObjects.NineSlice> | null = null;
  private hpText!: Phaser.GameObjects.Text;
  private creditsText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private statusPill!: Phaser.GameObjects.Graphics;

  private pauseIdle!: Phaser.GameObjects.Image;
  private pausePressed!: Phaser.GameObjects.Image;

  private boardIdle!: Phaser.GameObjects.NineSlice;
  private boardPressed!: Phaser.GameObjects.NineSlice;
  private boardDisabled!: Phaser.GameObjects.NineSlice;
  private boardTitle!: Phaser.GameObjects.Text;
  private boardCost!: Phaser.GameObjects.Text;
  private boardHammer!: Phaser.GameObjects.Image;
  private boardCoin!: Phaser.GameObjects.Image;

  private pauseOverlay!: Phaser.GameObjects.Container;
  private pauseSubtitle!: Phaser.GameObjects.Text;
  private resumeBg!: Phaser.GameObjects.NineSlice;
  private restartGraphics!: Phaser.GameObjects.Graphics;
  private resumeText!: Phaser.GameObjects.Text;
  private restartText!: Phaser.GameObjects.Text;
  private restartArmed = false;
  private restartPressed = false;

  constructor() {
    super({ key: 'HUDScene' });
  }

  init(data?: { gameScene?: GameScene }): void {
    if (data?.gameScene) {
      this.gameScene = data.gameScene;
    } else {
      this.gameScene = this.scene.get('GameScene') as GameScene;
    }
  }

  create(): void {
    const manifest = this.registry.get('kit-manifest') as KitManifest | undefined;
    if (!manifest) return;
    this.manifest = manifest;
    this.hpFills = null;
    this.touch = isTouchDevice();
    this.restartArmed = false;
    this.restartPressed = false;

    this.buildTopBar();
    this.buildButtons();
    this.buildPauseOverlay();

    this.input.on('pointerdown', this.onPointerDown, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.refresh();
  }

  private onShutdown(): void {
    this.input.off('pointerdown', this.onPointerDown, this);
  }

  private textStyle(
    family: string,
    size: number,
    colorCss: string,
    strokeThickness: number,
    strokeCss: string = COLORS.plumCss,
    fontStyle: 'normal' | 'bold' = 'normal',
  ): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: family,
      fontSize: `${size}px`,
      fontStyle,
      color: colorCss,
      stroke: strokeCss,
      strokeThickness,
      align: 'center',
    };
  }

  private sliceFrame(frameName: string): { left: number; right: number; top: number; bottom: number } {
    const meta = this.manifest.ui.frames[frameName];
    const slice = meta?.nineSlice;
    return slice ?? { left: 20, right: 20, top: 20, bottom: 20 };
  }

  private makeNineSlice(
    x: number,
    y: number,
    frame: string,
    width: number,
    height: number,
    depth: number,
  ): Phaser.GameObjects.NineSlice {
    const m = this.sliceFrame(frame);
    return this.add
      .nineslice(x, y, 'ui', frame, width, height, m.left, m.right, m.top, m.bottom)
      .setOrigin(0.5)
      .setDepth(depth);
  }

  private setTextIfChanged(target: Phaser.GameObjects.Text, value: string): void {
    if (target.text !== value) target.setText(value);
  }

  private buildTopBar(): void {
    // Health frame.
    const h = HUD_LAYOUT.health;
    const hf = this.makeNineSlice(h.frame.x + h.frame.w / 2, h.frame.y + h.frame.h / 2, 'health_frame', h.frame.w, h.frame.h, 10);
    hf.setAlpha(0.98);
    this.add
      .image(h.heart.x + h.heart.w / 2, h.heart.y + h.heart.h / 2, 'ui', 'icon_heart')
      .setDisplaySize(h.heart.w, h.heart.h)
      .setDepth(12);

    const fillFrames: Record<HealthColor, string> = {
      green: 'health_fill_green',
      yellow: 'health_fill_yellow',
      red: 'health_fill_red',
    };
    const fills = {} as Record<HealthColor, Phaser.GameObjects.NineSlice>;
    (Object.keys(fillFrames) as HealthColor[]).forEach((color) => {
      const frame = fillFrames[color];
      const fill = this.makeNineSlice(
        HEALTH_FILL_LEFT + HEALTH_FILL_WIDTH / 2,
        HEALTH_FILL_CENTER_Y,
        frame,
        HEALTH_FILL_WIDTH,
        HEALTH_FILL_HEIGHT,
        11,
      );
      fill.setVisible(false);
      fills[color] = fill;
    });
    this.hpFills = fills;

    this.hpText = this.add
      .text(
        h.fill.x + h.fill.w / 2,
        HEALTH_FILL_CENTER_Y,
        '100',
        this.textStyle(NUNITO, 18, COLORS.creamCss, 4, COLORS.plumCss, 'bold'),
      )
      .setOrigin(0.5)
      .setDepth(14);

    // Credits badge. Nunito digits stay open and tabular on the yellow badge.
    const c = HUD_LAYOUT.credits;
    this.makeNineSlice(c.x + c.w / 2, c.y + c.h / 2, 'credit_badge', c.w, c.h, 10);
    this.add
      .image(c.icon.x + c.icon.w / 2, c.icon.y + c.icon.h / 2, 'ui', 'icon_coin')
      .setDisplaySize(c.icon.w, c.icon.h)
      .setDepth(12);
    this.creditsText = this.add
      .text(c.textX, c.textY, '0', {
        fontFamily: NUNITO,
        fontSize: '30px',
        fontStyle: 'bold',
        color: COLORS.plumCss,
        align: 'left',
      })
      .setOrigin(0, 0.5)
      .setDepth(13);

    // Wave banner.
    const wb = HUD_LAYOUT.waveBanner;
    this.makeNineSlice(wb.cx, wb.cy, 'wave_banner', wb.w, wb.h, 10);
    this.waveText = this.add
      .text(wb.cx, wb.cy - 1, 'GET READY', this.textStyle(BANGERS, 32, COLORS.creamCss, 5))
      .setOrigin(0.5)
      .setDepth(13);

    // Status line under the banner: rounded pill with larger, bolder copy.
    const ws = HUD_LAYOUT.waveStatus;
    this.statusPill = this.add.graphics().setDepth(8);
    this.statusPill.fillStyle(COLORS.plumDark, 0.82);
    this.statusPill.fillRoundedRect(
      ws.cx - ws.pillW / 2,
      ws.cy - ws.pillH / 2,
      ws.pillW,
      ws.pillH,
      ws.pillH / 2,
    );
    this.statusPill.lineStyle(2, COLORS.cream, 0.35);
    this.statusPill.strokeRoundedRect(
      ws.cx - ws.pillW / 2,
      ws.cy - ws.pillH / 2,
      ws.pillW,
      ws.pillH,
      ws.pillH / 2,
    );
    this.statusText = this.add
      .text(
        ws.cx,
        ws.cy,
        '',
        this.textStyle(NUNITO, 21, COLORS.creamCss, 4, COLORS.plumCss, 'bold'),
      )
      .setOrigin(0.5)
      .setDepth(14);
  }

  private buildButtons(): void {
    // Pause round button (116x116 hit target, 104 visual).
    const p = HUD_LAYOUT.pause;
    this.pauseIdle = this.add
      .image(p.cx, p.cy, 'ui', 'round_button_idle')
      .setDisplaySize(p.visual, p.visual)
      .setDepth(12);
    this.pausePressed = this.add
      .image(p.cx, p.cy, 'ui', 'round_button_pressed')
      .setDisplaySize(p.visual, p.visual)
      .setDepth(12)
      .setVisible(false);
    this.add
      .image(p.cx, p.cy, 'ui', 'icon_pause')
      .setDisplaySize(p.iconSize, p.iconSize)
      .setDepth(13);

    // Board Up button with idle / pressed / disabled visuals.
    const b = HUD_LAYOUT.boardUp;
    this.boardIdle = this.makeNineSlice(b.cx, b.cy, 'button_idle', b.w, b.h, 11);
    this.boardPressed = this.makeNineSlice(b.cx, b.cy, 'button_pressed', b.w, b.h, 11).setVisible(false);
    this.boardDisabled = this.makeNineSlice(b.cx, b.cy, 'button_disabled', b.w, b.h, 11).setVisible(false);
    this.boardHammer = this.add
      .image(b.x + 36, b.cy, 'ui', 'icon_hammer')
      .setDisplaySize(38, 38)
      .setDepth(13);
    this.boardTitle = this.add
      .text(b.cx + 18, b.cy - 15, 'BOARD UP', this.textStyle(BANGERS, 27, COLORS.creamCss, 5))
      .setOrigin(0.5)
      .setDepth(13);
    this.boardCoin = this.add
      .image(b.cx - 26, b.cy + 20, 'ui', 'icon_coin')
      .setDisplaySize(22, 22)
      .setDepth(13);
    this.boardCost = this.add
      .text(
        b.cx - 11,
        b.cy + 20,
        `${b.cost}`,
        this.textStyle(NUNITO, 24, COLORS.yellowCss, 4, COLORS.plumCss, 'bold'),
      )
      .setOrigin(0, 0.5)
      .setDepth(13);
  }

  private buildPauseOverlay(): void {
    const overlay = HUD_LAYOUT.pauseOverlay;
    this.pauseOverlay = this.add.container(0, 0).setDepth(60).setVisible(false);
    const dim = this.add.rectangle(0, 0, 1280, 720, COLORS.plumDark, 0.62).setOrigin(0, 0);
    const panel = this.makeNineSlice(
      overlay.panel.x,
      overlay.panel.y,
      'panel_cream',
      overlay.panel.w,
      overlay.panel.h,
      1,
    );
    const title = this.add
      .text(overlay.panel.x, overlay.panel.y - 116, 'PAUSED', {
        ...this.textStyle(BANGERS, 56, COLORS.plumCss, 0, COLORS.plumCss),
      })
      .setOrigin(0.5)
      .setDepth(2);
    this.pauseSubtitle = this.add
      .text(overlay.panel.x, overlay.panel.y - 58, 'The zombies will wait. Take your time.', {
        ...this.textStyle(NUNITO, 18, '#4A3566', 0, COLORS.plumCss, 'bold'),
        color: '#4A3566',
      })
      .setOrigin(0.5)
      .setDepth(2);

    const resume = overlay.resume;
    const restart = overlay.restart;
    this.resumeBg = this.makeNineSlice(resume.cx, resume.cy, 'button_idle', resume.w, resume.h, 2);
    this.resumeText = this.add
      .text(resume.cx, resume.cy - 2, 'RESUME', this.textStyle(BANGERS, 38, COLORS.creamCss, 5))
      .setOrigin(0.5)
      .setDepth(3);
    this.restartGraphics = this.add.graphics().setDepth(2);
    this.restartText = this.add
      .text(restart.cx, restart.cy - 1, 'RESTART', this.textStyle(BANGERS, 28, '#FFE9DF', 4))
      .setOrigin(0.5)
      .setDepth(3);
    this.pauseOverlay.add([
      dim,
      panel,
      title,
      this.pauseSubtitle,
      this.resumeBg,
      this.resumeText,
      this.restartGraphics,
      this.restartText,
    ]);
    this.drawRestartButton(false);
  }

  private drawRestartButton(pressed: boolean): void {
    if (!this.restartGraphics) return;
    this.restartPressed = pressed;
    const r = HUD_LAYOUT.pauseOverlay.restart;
    const g = this.restartGraphics;
    const x = r.cx - r.w / 2;
    const y = r.cy - r.h / 2;
    const fill = pressed ? 0x7f2937 : this.restartArmed ? COLORS.cherry : 0x9d3d4d;
    g.clear();
    g.fillStyle(fill, 1);
    g.fillRoundedRect(x, y, r.w, r.h, 20);
    g.lineStyle(5, COLORS.plum, 1);
    g.strokeRoundedRect(x + 2, y + 2, r.w - 4, r.h - 4, 18);
    g.lineStyle(3, 0xffd9cf, pressed ? 0.18 : 0.45);
    g.beginPath();
    g.moveTo(x + 24, y + 11);
    g.lineTo(x + r.w - 24, y + 11);
    g.strokePath();
  }

  private setRestartArmed(armed: boolean): void {
    if (this.restartArmed === armed) return;
    this.restartArmed = armed;
    this.pauseSubtitle.setText(armed ? 'Restart this run? Progress will be lost.' : 'The zombies will wait. Take your time.');
    this.resumeText.setText(armed ? 'KEEP PLAYING' : 'RESUME');
    this.restartText.setText(armed ? 'YES, RESTART' : 'RESTART');
    this.restartText.setFontSize(armed ? 26 : 28);
    this.drawRestartButton(false);
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.gameScene || !this.manifest) return;
    const snap = this.gameScene.getHudSnapshot();
    if (snap.gameOver) return;
    if (snap.paused) {
      if (pointInRect(pointer.x, pointer.y, RESUME_RECT)) {
        this.gameScene.playUiSfx('ui_tap');
        this.setRestartArmed(false);
        this.gameScene.resumeGame();
        this.refresh();
      } else if (pointInRect(pointer.x, pointer.y, RESTART_RECT)) {
        this.gameScene.playUiSfx('ui_tap');
        if (!this.restartArmed) {
          this.setRestartArmed(true);
          this.refresh();
        } else {
          this.setRestartArmed(false);
          this.gameScene.restartGame();
        }
      } else if (this.restartArmed) {
        this.setRestartArmed(false);
        this.refresh();
      }
      return;
    }
    if (pointInRect(pointer.x, pointer.y, HUD_LAYOUT.pause.hit)) {
      this.gameScene.playUiSfx('ui_tap');
      this.gameScene.pauseGame();
      this.refresh();
      return;
    }
    if (pointInRect(pointer.x, pointer.y, HUD_LAYOUT.boardUp)) {
      this.gameScene.playUiSfx('ui_tap');
      this.gameScene.requestBoardUp();
      this.refresh();
    }
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  update(): void {
    this.refresh();
  }

  private refresh(): void {
    if (!this.manifest || !this.hpFills || !this.gameScene) return;
    const snap = this.gameScene.getHudSnapshot();

    // Health bar.
    const ratio = Math.max(0, Math.min(1, snap.hp / snap.maxHp));
    const width = Math.max(18, Math.round(HEALTH_FILL_WIDTH * ratio));
    const color: HealthColor = ratio > 0.6 ? 'green' : ratio > 0.3 ? 'yellow' : 'red';
    (Object.keys(this.hpFills) as HealthColor[]).forEach((key) => {
      const fill = this.hpFills![key];
      const visible = snap.hp > 0 && key === color;
      fill.setVisible(visible);
      if (visible) {
        fill.setSize(width, HEALTH_FILL_HEIGHT);
        fill.setPosition(HEALTH_FILL_LEFT + width / 2, HEALTH_FILL_CENTER_Y);
      }
    });
    this.setTextIfChanged(this.hpText, `${snap.hp}`);
    this.setTextIfChanged(this.creditsText, `${snap.credits}`);
    this.setTextIfChanged(this.waveText, snap.wave > 0 ? `WAVE ${snap.wave}` : 'GET READY');
    const statusCopy = formatStatusCopy(snap, this.touch);
    if (this.statusText.text !== statusCopy) {
      this.statusText.setText(statusCopy);
      const show = statusCopy.length > 0;
      this.statusText.setVisible(show);
      this.statusPill.setVisible(show);
    }

    const pointer = this.input.activePointer;
    const paused = snap.paused;

    // Pause button.
    const pauseDown = !paused && pointer.isDown && pointInRect(pointer.x, pointer.y, HUD_LAYOUT.pause.hit);
    this.pauseIdle.setVisible(!paused && !pauseDown);
    this.pausePressed.setVisible(pauseDown);

    // Board Up button.
    const board = HUD_LAYOUT.boardUp;
    const disabled = !snap.canBoardUp;
    const boardDown = !disabled && !paused && pointer.isDown && pointInRect(pointer.x, pointer.y, board);
    this.boardIdle.setVisible(!disabled && !boardDown);
    this.boardPressed.setVisible(!disabled && boardDown);
    this.boardDisabled.setVisible(disabled);
    const textAlpha = disabled ? 0.7 : 1;
    this.boardTitle.setAlpha(textAlpha);
    this.boardCost.setAlpha(textAlpha);
    this.boardHammer.setAlpha(textAlpha);
    this.boardCoin.setAlpha(textAlpha);
    this.setTextIfChanged(this.boardCost, `${snap.boardUpCost}`);

    // Pause overlay.
    if (this.pauseOverlay.visible !== paused) {
      this.pauseOverlay.setVisible(paused);
      if (!paused) this.setRestartArmed(false);
    }
    if (paused) {
      const resumeDown = pointer.isDown && pointInRect(pointer.x, pointer.y, RESUME_RECT);
      const restartDown = pointer.isDown && pointInRect(pointer.x, pointer.y, RESTART_RECT);
      this.resumeBg.setScale(resumeDown ? 0.98 : 1);
      this.resumeText.setAlpha(resumeDown ? 0.85 : 1);
      this.restartText.setAlpha(restartDown ? 0.8 : 1);
      if (this.restartPressed !== restartDown) this.drawRestartButton(restartDown);
    }
  }
}
