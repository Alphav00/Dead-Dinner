import Phaser from 'phaser';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { HUDScene } from './scenes/HUDScene';
import { GameOverScene } from './scenes/GameOverScene';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#1B1533',
  width: MAP_WIDTH,
  height: MAP_HEIGHT,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
  },
  render: {
    antialias: true,
    roundPixels: false,
    powerPreference: 'high-performance',
  },
  input: {
    activePointers: 4,
    touch: { capture: true },
  },
  fps: {
    target: 60,
    forceSetTimeOut: false,
  },
  scene: [BootScene, GameScene, HUDScene, GameOverScene],
};

export { BootScene, GameScene, HUDScene, GameOverScene };
