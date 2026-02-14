import Phaser from 'phaser';
import {
  COLORS, PLAYER_SIZE, ZOMBIE_SIZE, JOYSTICK_RADIUS,
} from '../constants';

/**
 * BootScene: generates all placeholder textures programmatically,
 * then launches the GameScene.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // Nothing to load from disk — we generate everything.
  }

  create(): void {
    this.generateTextures();
    this.scene.start('GameScene');
  }

  private generateTextures(): void {
    // Player sprite (blue square with direction indicator)
    const pg = this.make.graphics({ x: 0, y: 0 });
    pg.fillStyle(COLORS.player, 1);
    pg.fillRect(0, 0, PLAYER_SIZE, PLAYER_SIZE);
    pg.fillStyle(0xffffff, 0.8);
    pg.fillRect(PLAYER_SIZE - 8, PLAYER_SIZE / 2 - 3, 8, 6); // gun barrel
    pg.generateTexture('player', PLAYER_SIZE, PLAYER_SIZE);
    pg.destroy();

    // Basic zombie sprite (green square)
    const zg = this.make.graphics({ x: 0, y: 0 });
    zg.fillStyle(COLORS.zombie, 1);
    zg.fillRect(0, 0, ZOMBIE_SIZE, ZOMBIE_SIZE);
    zg.fillStyle(0xff0000, 0.6);
    zg.fillCircle(ZOMBIE_SIZE * 0.3, ZOMBIE_SIZE * 0.35, 4);
    zg.fillCircle(ZOMBIE_SIZE * 0.7, ZOMBIE_SIZE * 0.35, 4);
    zg.generateTexture('zombie', ZOMBIE_SIZE, ZOMBIE_SIZE);
    zg.destroy();

    // Runner zombie (orange-red, slightly smaller)
    const rg = this.make.graphics({ x: 0, y: 0 });
    rg.fillStyle(COLORS.runner, 1);
    const runnerSize = ZOMBIE_SIZE - 4;
    rg.fillRect(2, 2, runnerSize, runnerSize);
    rg.fillStyle(0xff0000, 0.8);
    rg.fillCircle(ZOMBIE_SIZE * 0.3, ZOMBIE_SIZE * 0.35, 3);
    rg.fillCircle(ZOMBIE_SIZE * 0.7, ZOMBIE_SIZE * 0.35, 3);
    rg.generateTexture('zombie_runner', ZOMBIE_SIZE, ZOMBIE_SIZE);
    rg.destroy();

    // Bullet (small yellow circle)
    const bg = this.make.graphics({ x: 0, y: 0 });
    bg.fillStyle(COLORS.bullet, 1);
    bg.fillCircle(4, 4, 4);
    bg.generateTexture('bullet', 8, 8);
    bg.destroy();

    // Joystick base
    const jbg = this.make.graphics({ x: 0, y: 0 });
    jbg.fillStyle(0xffffff, 0.25);
    jbg.fillCircle(JOYSTICK_RADIUS, JOYSTICK_RADIUS, JOYSTICK_RADIUS);
    jbg.lineStyle(2, 0xffffff, 0.4);
    jbg.strokeCircle(JOYSTICK_RADIUS, JOYSTICK_RADIUS, JOYSTICK_RADIUS);
    jbg.generateTexture('joystick_base', JOYSTICK_RADIUS * 2, JOYSTICK_RADIUS * 2);
    jbg.destroy();

    // Joystick thumb
    const jtg = this.make.graphics({ x: 0, y: 0 });
    jtg.fillStyle(0xffffff, 0.5);
    jtg.fillCircle(20, 20, 20);
    jtg.generateTexture('joystick_thumb', 40, 40);
    jtg.destroy();

    // Board-up texture (brown plank)
    const bbg = this.make.graphics({ x: 0, y: 0 });
    bbg.fillStyle(COLORS.boardUp, 1);
    bbg.fillRect(0, 0, 48, 64);
    bbg.lineStyle(2, 0x5C3317, 1);
    bbg.strokeRect(0, 0, 48, 64);
    // wood grain lines
    for (let i = 1; i < 4; i++) {
      bbg.lineStyle(1, 0x5C3317, 0.5);
      bbg.lineBetween(0, i * 16, 48, i * 16);
    }
    bbg.generateTexture('board_up', 48, 64);
    bbg.destroy();

    // Particle (small white circle for death effects)
    const ptg = this.make.graphics({ x: 0, y: 0 });
    ptg.fillStyle(0x88ff88, 1);
    ptg.fillCircle(3, 3, 3);
    ptg.generateTexture('particle_green', 6, 6);
    ptg.destroy();

    // Red particle (damage)
    const rpg = this.make.graphics({ x: 0, y: 0 });
    rpg.fillStyle(0xff4444, 1);
    rpg.fillCircle(3, 3, 3);
    rpg.generateTexture('particle_red', 6, 6);
    rpg.destroy();

    // Diner floor tile
    const ftg = this.make.graphics({ x: 0, y: 0 });
    ftg.fillStyle(COLORS.floor, 1);
    ftg.fillRect(0, 0, 64, 64);
    ftg.lineStyle(1, 0x2a2a1a, 0.5);
    ftg.strokeRect(0, 0, 64, 64);
    ftg.generateTexture('floor_tile', 64, 64);
    ftg.destroy();

    // Wall segment
    const wg = this.make.graphics({ x: 0, y: 0 });
    wg.fillStyle(COLORS.wall, 1);
    wg.fillRect(0, 0, 64, 32);
    wg.lineStyle(1, 0x666655, 0.8);
    wg.strokeRect(0, 0, 64, 32);
    wg.generateTexture('wall_segment', 64, 32);
    wg.destroy();

    // Spawn point marker (doorway)
    const sg = this.make.graphics({ x: 0, y: 0 });
    sg.fillStyle(COLORS.spawnPoint, 0.6);
    sg.fillRect(0, 0, 48, 64);
    sg.lineStyle(2, 0x442211, 1);
    sg.strokeRect(0, 0, 48, 64);
    sg.generateTexture('spawn_marker', 48, 64);
    sg.destroy();
  }
}
