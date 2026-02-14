import Phaser from 'phaser';
import {
  MAP_WIDTH, PLAYER_MAX_HP, BOARD_UP_COST,
} from '../constants';
import { GameScene } from './GameScene';

export class HUDScene extends Phaser.Scene {
  private gameScene!: GameScene;

  // HUD elements
  private healthBarBg!: Phaser.GameObjects.Rectangle;
  private healthBarFill!: Phaser.GameObjects.Rectangle;
  private healthText!: Phaser.GameObjects.Text;
  private creditsText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private centerText!: Phaser.GameObjects.Text;
  private boardUpPrompt!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'HUDScene' });
  }

  create(data: { gameScene: GameScene }): void {
    this.gameScene = data.gameScene;
    this.createHealthBar();
    this.createCreditsDisplay();
    this.createWaveDisplay();
    this.createCenterText();
    this.createBoardUpPrompt();
    this.registerEvents();
  }

  private createHealthBar(): void {
    // Health bar background
    this.healthBarBg = this.add.rectangle(20, 20, 200, 20, 0x333333)
      .setOrigin(0, 0).setDepth(200);

    // Health bar fill
    this.healthBarFill = this.add.rectangle(20, 20, 200, 20, 0xff0000)
      .setOrigin(0, 0).setDepth(201);

    // HP text
    this.healthText = this.add.text(22, 22, `HP: ${PLAYER_MAX_HP}/${PLAYER_MAX_HP}`, {
      fontSize: '14px',
      color: '#ffffff',
      fontFamily: 'monospace',
    }).setDepth(202);
  }

  private createCreditsDisplay(): void {
    this.creditsText = this.add.text(MAP_WIDTH - 20, 20, 'Credits: 0', {
      fontSize: '18px',
      color: '#ffdd44',
      fontFamily: 'monospace',
      fontStyle: 'bold',
    }).setOrigin(1, 0).setDepth(200);
  }

  private createWaveDisplay(): void {
    this.waveText = this.add.text(MAP_WIDTH / 2, 20, 'Wave 0', {
      fontSize: '20px',
      color: '#ffffff',
      fontFamily: 'monospace',
      fontStyle: 'bold',
    }).setOrigin(0.5, 0).setDepth(200);
  }

  private createCenterText(): void {
    this.centerText = this.add.text(MAP_WIDTH / 2, 100, '', {
      fontSize: '28px',
      color: '#ff4444',
      fontFamily: 'monospace',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(200).setAlpha(0);
  }

  private createBoardUpPrompt(): void {
    this.boardUpPrompt = this.add.text(MAP_WIDTH / 2, 680, '', {
      fontSize: '14px',
      color: '#ccaa55',
      fontFamily: 'monospace',
      backgroundColor: '#00000088',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5).setDepth(200).setAlpha(0);
  }

  private registerEvents(): void {
    const gs = this.gameScene;

    gs.events.on('playerDamaged', (hp: number) => {
      this.updateHealthBar(hp);
    });

    gs.events.on('scoreChanged', (credits: number) => {
      this.creditsText.setText(`Credits: ${credits}`);
      // Pop animation
      this.tweens.add({
        targets: this.creditsText,
        scale: 1.2,
        duration: 100,
        yoyo: true,
      });
    });

    gs.events.on('waveStart', (wave: number) => {
      this.waveText.setText(`Wave ${wave}`);
      this.showCenterText(`WAVE ${wave}`, '#ff4444');
    });

    gs.events.on('waveEnd', (wave: number) => {
      this.showCenterText(`WAVE ${wave} COMPLETE`, '#44ff44');
    });

    gs.events.on('gameOver', () => {
      this.showCenterText('GAME OVER', '#ff0000');
    });

    gs.events.on('zombieKilled', () => {
      // Could add kill counter here
    });
  }

  private updateHealthBar(hp: number): void {
    const ratio = Math.max(0, hp / PLAYER_MAX_HP);
    this.healthBarFill.setSize(200 * ratio, 20);

    // Color transitions: green > yellow > red
    let color = 0xff0000;
    if (ratio > 0.6) color = 0x44ff44;
    else if (ratio > 0.3) color = 0xffff00;
    this.healthBarFill.setFillStyle(color);

    this.healthText.setText(`HP: ${Math.max(0, hp)}/${PLAYER_MAX_HP}`);
  }

  private showCenterText(text: string, color: string): void {
    this.centerText.setText(text);
    this.centerText.setColor(color);
    this.centerText.setAlpha(1);

    this.tweens.add({
      targets: this.centerText,
      alpha: 0,
      duration: 2000,
      delay: 1000,
      ease: 'Power2',
    });
  }

  update(): void {
    if (this.gameScene.isGameOver()) return;

    // Update board-up prompt
    const nearestSpawn = this.gameScene.getNearestBoardableSpawn();
    if (nearestSpawn >= 0 && this.gameScene.isBetweenWaves()) {
      const cost = BOARD_UP_COST;
      const canAfford = this.gameScene.getCredits() >= cost;
      this.boardUpPrompt.setText(
        canAfford
          ? `Press [B] to Board Up (${cost} credits)`
          : `Board Up: Need ${cost} credits (have ${this.gameScene.getCredits()})`
      );
      this.boardUpPrompt.setAlpha(1);

      // Check for B key press
      const bKey = this.input.keyboard?.addKey('B', false, false);
      if (bKey?.isDown && canAfford) {
        this.gameScene.tryBoardUp(nearestSpawn);
      }
    } else {
      this.boardUpPrompt.setAlpha(0);
    }

    // Keep wave text updated with remaining zombies
    if (!this.gameScene.isBetweenWaves()) {
      const remaining = this.gameScene.getZombiesRemaining();
      this.waveText.setText(`Wave ${this.gameScene.getCurrentWave()} - ${remaining} remaining`);
    }
  }
}
