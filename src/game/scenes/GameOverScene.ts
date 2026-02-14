import Phaser from 'phaser';
import { MAP_WIDTH, MAP_HEIGHT } from '../constants';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  create(data: { wave: number; credits: number }): void {
    const { wave, credits } = data;

    // Dark overlay
    this.add.rectangle(MAP_WIDTH / 2, MAP_HEIGHT / 2, MAP_WIDTH, MAP_HEIGHT, 0x000000, 0.7);

    // Title
    this.add.text(MAP_WIDTH / 2, MAP_HEIGHT / 2 - 100, 'GAME OVER', {
      fontSize: '48px',
      color: '#ff2222',
      fontFamily: 'monospace',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5);

    // Stats
    this.add.text(MAP_WIDTH / 2, MAP_HEIGHT / 2 - 20, `Survived to Wave ${wave}`, {
      fontSize: '24px',
      color: '#ffffff',
      fontFamily: 'monospace',
    }).setOrigin(0.5);

    this.add.text(MAP_WIDTH / 2, MAP_HEIGHT / 2 + 20, `Final Credits: ${credits}`, {
      fontSize: '20px',
      color: '#ffdd44',
      fontFamily: 'monospace',
    }).setOrigin(0.5);

    // Restart prompt
    const restartText = this.add.text(MAP_WIDTH / 2, MAP_HEIGHT / 2 + 100, 'Click or Press SPACE to Restart', {
      fontSize: '18px',
      color: '#aaaaaa',
      fontFamily: 'monospace',
    }).setOrigin(0.5);

    // Blink restart text
    this.tweens.add({
      targets: restartText,
      alpha: 0.3,
      duration: 800,
      yoyo: true,
      repeat: -1,
    });

    // Restart handlers
    this.input.once('pointerdown', () => this.restartGame());
    this.input.keyboard?.once('keydown-SPACE', () => this.restartGame());
  }

  private restartGame(): void {
    this.scene.start('GameScene');
  }
}
