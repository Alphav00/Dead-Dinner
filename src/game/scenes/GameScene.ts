import Phaser from 'phaser';
import {
  MAP_WIDTH, MAP_HEIGHT, PLAYER_SPEED, PLAYER_MAX_HP, PLAYER_SIZE,
  PLAYER_SHOOT_COOLDOWN, BULLET_SPEED, BULLET_DAMAGE,
  ZOMBIE_BASE_SPEED, ZOMBIE_BASE_HP, ZOMBIE_SIZE, ZOMBIE_DAMAGE,
  ZOMBIE_ATTACK_COOLDOWN, ZOMBIE_SPAWN_POINTS,
  CREDITS_PER_KILL, BOARD_UP_COST, BOARD_UP_HEALTH, BOARD_UP_INTERACT_RANGE,
  RUNNER_SPEED_MULTIPLIER, RUNNER_HP_MULTIPLIER, RUNNER_INTRODUCE_WAVE,
  JOYSTICK_RADIUS, JOYSTICK_BASE_ALPHA,
  getWaveZombieCount, getWaveZombieSpeed, getWaveSpawnInterval,
} from '../constants';

interface ZombieData {
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  lastAttackTime: number;
  type: 'basic' | 'runner';
  targetBarricade: Phaser.GameObjects.Sprite | null;
}

interface BarricadeData {
  hp: number;
  maxHp: number;
  spawnIndex: number;
}

interface JoystickState {
  active: boolean;
  pointerId: number;
  baseX: number;
  baseY: number;
  forceX: number;
  forceY: number;
  base: Phaser.GameObjects.Image;
  thumb: Phaser.GameObjects.Image;
}

export class GameScene extends Phaser.Scene {
  // Player
  private player!: Phaser.Physics.Arcade.Sprite;
  private playerHp = PLAYER_MAX_HP;
  private lastDamageTime = 0;

  // Groups
  private zombies!: Phaser.Physics.Arcade.Group;
  private bullets!: Phaser.Physics.Arcade.Group;
  private barricades!: Phaser.GameObjects.Group;

  // Data maps
  private zombieData = new Map<Phaser.GameObjects.GameObject, ZombieData>();
  private barricadeData = new Map<Phaser.GameObjects.GameObject, BarricadeData>();

  // Wave system
  private currentWave = 0;
  private zombiesSpawnedThisWave = 0;
  private zombiesKilledThisWave = 0;
  private totalZombiesThisWave = 0;
  private waveActive = false;
  private betweenWaves = true;
  private betweenWaveTimer = 0;
  private spawnTimer = 0;

  // Scoring
  private credits = 0;

  // Input - dual joysticks
  private leftJoystick!: JoystickState;
  private rightJoystick!: JoystickState;

  // Shooting
  private lastShootTime = 0;
  private aimAngle = 0;

  // Feedback
  private shakeIntensity = 0;

  // Game state
  private gameOver = false;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    this.resetState();
    this.createDinerMap();
    this.createPlayer();
    this.createGroups();
    this.createBarricadesInitial();
    this.createJoysticks();
    this.setupCollisions();
    this.scene.launch('HUDScene', { gameScene: this });

    // Start first wave after brief delay
    this.betweenWaves = true;
    this.betweenWaveTimer = 2000;
  }

  private resetState(): void {
    this.playerHp = PLAYER_MAX_HP;
    this.currentWave = 0;
    this.credits = 0;
    this.gameOver = false;
    this.waveActive = false;
    this.betweenWaves = true;
    this.shakeIntensity = 0;
    this.lastDamageTime = 0;
    this.zombieData.clear();
    this.barricadeData.clear();
  }

  private createDinerMap(): void {
    // Floor tiles
    for (let x = 0; x < MAP_WIDTH; x += 64) {
      for (let y = 0; y < MAP_HEIGHT; y += 64) {
        this.add.image(x + 32, y + 32, 'floor_tile');
      }
    }

    // Walls (top and bottom edges)
    for (let x = 0; x < MAP_WIDTH; x += 64) {
      this.add.image(x + 32, 16, 'wall_segment');
      this.add.image(x + 32, MAP_HEIGHT - 16, 'wall_segment');
    }

    // Side walls (left and right edges, with gaps for spawn points)
    for (let y = 32; y < MAP_HEIGHT - 32; y += 64) {
      const skipLeft = ZOMBIE_SPAWN_POINTS.some(
        sp => sp.x < MAP_WIDTH / 2 && Math.abs(sp.y - y) < 40
      );
      const skipRight = ZOMBIE_SPAWN_POINTS.some(
        sp => sp.x > MAP_WIDTH / 2 && Math.abs(sp.y - y) < 40
      );
      if (!skipLeft) this.add.image(16, y, 'wall_segment').setScale(0.5, 1);
      if (!skipRight) this.add.image(MAP_WIDTH - 16, y, 'wall_segment').setScale(0.5, 1);
    }

    // Spawn point markers (doorways)
    for (const sp of ZOMBIE_SPAWN_POINTS) {
      this.add.image(sp.x, sp.y, 'spawn_marker').setAlpha(0.5);
    }

    // Diner furniture placeholders (counters, tables)
    this.add.rectangle(MAP_WIDTH / 2, 180, 300, 24, 0x666655).setAlpha(0.7); // counter
    this.add.rectangle(400, 450, 80, 60, 0x554433).setAlpha(0.5); // table
    this.add.rectangle(880, 450, 80, 60, 0x554433).setAlpha(0.5); // table
    this.add.rectangle(640, 550, 80, 60, 0x554433).setAlpha(0.5); // table
  }

  private createPlayer(): void {
    this.player = this.physics.add.sprite(MAP_WIDTH / 2, MAP_HEIGHT / 2, 'player');
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);
    this.physics.world.setBounds(0, 0, MAP_WIDTH, MAP_HEIGHT);
  }

  private createGroups(): void {
    this.zombies = this.physics.add.group({
      collideWorldBounds: true,
      bounceX: 0.1,
      bounceY: 0.1,
    });

    this.bullets = this.physics.add.group({
      defaultKey: 'bullet',
      maxSize: 50,
    });
  }

  private createBarricadesInitial(): void {
    this.barricades = this.add.group();
    // Barricades start as empty — player builds them with credits
  }

  private createJoysticks(): void {
    // Left joystick (movement) — bottom-left
    const lBase = this.add.image(120, MAP_HEIGHT - 120, 'joystick_base')
      .setScrollFactor(0).setDepth(100).setAlpha(JOYSTICK_BASE_ALPHA);
    const lThumb = this.add.image(120, MAP_HEIGHT - 120, 'joystick_thumb')
      .setScrollFactor(0).setDepth(101).setAlpha(0.4);

    this.leftJoystick = {
      active: false,
      pointerId: -1,
      baseX: 120,
      baseY: MAP_HEIGHT - 120,
      forceX: 0,
      forceY: 0,
      base: lBase,
      thumb: lThumb,
    };

    // Right joystick (aim/shoot) — bottom-right
    const rBase = this.add.image(MAP_WIDTH - 120, MAP_HEIGHT - 120, 'joystick_base')
      .setScrollFactor(0).setDepth(100).setAlpha(JOYSTICK_BASE_ALPHA);
    const rThumb = this.add.image(MAP_WIDTH - 120, MAP_HEIGHT - 120, 'joystick_thumb')
      .setScrollFactor(0).setDepth(101).setAlpha(0.4);

    this.rightJoystick = {
      active: false,
      pointerId: -1,
      baseX: MAP_WIDTH - 120,
      baseY: MAP_HEIGHT - 120,
      forceX: 0,
      forceY: 0,
      base: rBase,
      thumb: rThumb,
    };

    // Pointer events
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver) return;
      if (pointer.x < MAP_WIDTH / 2) {
        this.startJoystick(this.leftJoystick, pointer);
      } else {
        this.startJoystick(this.rightJoystick, pointer);
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver) return;
      if (this.leftJoystick.pointerId === pointer.id) {
        this.moveJoystick(this.leftJoystick, pointer);
      }
      if (this.rightJoystick.pointerId === pointer.id) {
        this.moveJoystick(this.rightJoystick, pointer);
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.leftJoystick.pointerId === pointer.id) {
        this.releaseJoystick(this.leftJoystick);
      }
      if (this.rightJoystick.pointerId === pointer.id) {
        this.releaseJoystick(this.rightJoystick);
      }
    });

    // Keyboard fallback (WASD + arrow keys)
    this.input.keyboard?.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE');
  }

  private startJoystick(joystick: JoystickState, pointer: Phaser.Input.Pointer): void {
    joystick.active = true;
    joystick.pointerId = pointer.id;
    joystick.base.setAlpha(0.5);
    joystick.thumb.setAlpha(0.7);
  }

  private moveJoystick(joystick: JoystickState, pointer: Phaser.Input.Pointer): void {
    if (!joystick.active) return;
    const dx = pointer.x - joystick.baseX;
    const dy = pointer.y - joystick.baseY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = JOYSTICK_RADIUS;

    if (dist > maxDist) {
      joystick.forceX = dx / dist;
      joystick.forceY = dy / dist;
      joystick.thumb.setPosition(
        joystick.baseX + joystick.forceX * maxDist,
        joystick.baseY + joystick.forceY * maxDist
      );
    } else {
      joystick.forceX = dx / maxDist;
      joystick.forceY = dy / maxDist;
      joystick.thumb.setPosition(pointer.x, pointer.y);
    }
  }

  private releaseJoystick(joystick: JoystickState): void {
    joystick.active = false;
    joystick.pointerId = -1;
    joystick.forceX = 0;
    joystick.forceY = 0;
    joystick.base.setAlpha(JOYSTICK_BASE_ALPHA);
    joystick.thumb.setAlpha(0.4);
    joystick.thumb.setPosition(joystick.baseX, joystick.baseY);
  }

  private setupCollisions(): void {
    // Bullet hits zombie
    this.physics.add.overlap(
      this.bullets,
      this.zombies,
      this.onBulletHitZombie as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this
    );

    // Zombie touches player
    this.physics.add.overlap(
      this.player,
      this.zombies,
      this.onZombieTouchPlayer as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this
    );
  }

  update(time: number, delta: number): void {
    if (this.gameOver) return;

    this.updatePlayerMovement(delta);
    this.updatePlayerAiming(time);
    this.updateZombieAI(time, delta);
    this.updateWaveSystem(time, delta);
    this.updateBulletCleanup();
    this.updateScreenShake(delta);
  }

  // ============== PLAYER MOVEMENT (S1.2) ==============

  private updatePlayerMovement(delta: number): void {
    let vx = 0;
    let vy = 0;

    // Touch/mouse joystick input
    if (this.leftJoystick.active) {
      vx = this.leftJoystick.forceX;
      vy = this.leftJoystick.forceY;
    }

    // Keyboard fallback
    const keys = this.input.keyboard;
    if (keys) {
      const keyW = keys.addKey('W', false, false);
      const keyA = keys.addKey('A', false, false);
      const keyS = keys.addKey('S', false, false);
      const keyD = keys.addKey('D', false, false);
      if (keyW.isDown || keys.addKey('UP', false, false).isDown) vy = -1;
      if (keyS.isDown || keys.addKey('DOWN', false, false).isDown) vy = 1;
      if (keyA.isDown || keys.addKey('LEFT', false, false).isDown) vx = -1;
      if (keyD.isDown || keys.addKey('RIGHT', false, false).isDown) vx = 1;
    }

    // Normalize and apply speed
    const mag = Math.sqrt(vx * vx + vy * vy);
    if (mag > 0) {
      this.player.setVelocity(
        (vx / mag) * PLAYER_SPEED,
        (vy / mag) * PLAYER_SPEED
      );
    } else {
      this.player.setVelocity(0, 0);
    }
  }

  // ============== AIMING & SHOOTING (S2.1) ==============

  private updatePlayerAiming(time: number): void {
    let aimX = 0;
    let aimY = 0;
    let shooting = false;

    // Right joystick aiming
    if (this.rightJoystick.active) {
      aimX = this.rightJoystick.forceX;
      aimY = this.rightJoystick.forceY;
      const aimMag = Math.sqrt(aimX * aimX + aimY * aimY);
      if (aimMag > 0.3) {
        shooting = true;
        this.aimAngle = Math.atan2(aimY, aimX);
      }
    }

    // Keyboard: arrow keys for aiming, SPACE to shoot
    const keys = this.input.keyboard;
    if (keys) {
      const space = keys.addKey('SPACE', false, false);
      if (space.isDown) {
        // Aim towards mouse position as fallback
        const pointer = this.input.activePointer;
        const dx = pointer.worldX - this.player.x;
        const dy = pointer.worldY - this.player.y;
        this.aimAngle = Math.atan2(dy, dx);
        shooting = true;
      }
    }

    // Rotate player to face aim direction
    if (shooting || (this.rightJoystick.active && Math.sqrt(aimX * aimX + aimY * aimY) > 0.1)) {
      this.player.setRotation(this.aimAngle);
    }

    // Fire bullets
    if (shooting && time - this.lastShootTime > PLAYER_SHOOT_COOLDOWN) {
      this.fireBullet(time);
    }
  }

  private fireBullet(time: number): void {
    this.lastShootTime = time;

    const bullet = this.bullets.get(this.player.x, this.player.y, 'bullet') as Phaser.Physics.Arcade.Sprite;
    if (!bullet) return;

    bullet.setActive(true).setVisible(true);
    bullet.setDepth(5);
    (bullet.body as Phaser.Physics.Arcade.Body).setEnable(true);

    const vx = Math.cos(this.aimAngle) * BULLET_SPEED;
    const vy = Math.sin(this.aimAngle) * BULLET_SPEED;
    bullet.setVelocity(vx, vy);

    // Muzzle flash effect
    this.cameras.main.shake(30, 0.002);
  }

  // ============== ZOMBIE AI (S1.3) ==============

  private updateZombieAI(time: number, _delta: number): void {
    this.zombies.getChildren().forEach((obj) => {
      const zombie = obj as Phaser.Physics.Arcade.Sprite;
      if (!zombie.active) return;

      const data = this.zombieData.get(zombie);
      if (!data) return;

      // Check if should target a barricade first
      let targetX = this.player.x;
      let targetY = this.player.y;

      // Find nearest barricade blocking the zombie's spawn path
      if (data.targetBarricade && data.targetBarricade.active) {
        targetX = data.targetBarricade.x;
        targetY = data.targetBarricade.y;

        // If close to barricade, attack it
        const distToBarricade = Phaser.Math.Distance.Between(
          zombie.x, zombie.y, targetX, targetY
        );
        if (distToBarricade < 40) {
          this.attackBarricade(zombie, data, time);
          zombie.setVelocity(0, 0);
          return;
        }
      } else {
        data.targetBarricade = null;
        // Check for barricades in the way
        this.barricades.getChildren().forEach((b) => {
          const barricade = b as Phaser.GameObjects.Sprite;
          if (!barricade.active) return;
          const dist = Phaser.Math.Distance.Between(zombie.x, zombie.y, barricade.x, barricade.y);
          if (dist < 120) {
            data.targetBarricade = barricade;
          }
        });
      }

      // Simple A*-like chase: move toward target
      const dx = targetX - zombie.x;
      const dy = targetY - zombie.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > 0) {
        zombie.setVelocity(
          (dx / dist) * data.speed,
          (dy / dist) * data.speed
        );
        zombie.setRotation(Math.atan2(dy, dx));
      }
    });
  }

  private attackBarricade(
    _zombie: Phaser.Physics.Arcade.Sprite,
    data: ZombieData,
    time: number
  ): void {
    if (time - data.lastAttackTime < ZOMBIE_ATTACK_COOLDOWN) return;
    data.lastAttackTime = time;

    if (data.targetBarricade) {
      const bData = this.barricadeData.get(data.targetBarricade);
      if (bData) {
        bData.hp--;
        // Visual feedback — flash barricade
        data.targetBarricade.setTint(0xff8888);
        this.time.delayedCall(100, () => {
          if (data.targetBarricade?.active) {
            data.targetBarricade.clearTint();
          }
        });

        if (bData.hp <= 0) {
          data.targetBarricade.destroy();
          this.barricadeData.delete(data.targetBarricade);
          data.targetBarricade = null;
        }
      }
    }
  }

  // ============== ZOMBIE SPAWNING (S1.3 / S3.1) ==============

  private updateWaveSystem(time: number, delta: number): void {
    if (this.betweenWaves) {
      this.betweenWaveTimer -= delta;
      if (this.betweenWaveTimer <= 0) {
        this.startNextWave();
      }
      return;
    }

    if (!this.waveActive) return;

    // Spawn zombies
    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0 && this.zombiesSpawnedThisWave < this.totalZombiesThisWave) {
      this.spawnZombie(time);
      this.spawnTimer = getWaveSpawnInterval(this.currentWave);
    }

    // Check wave complete
    if (
      this.zombiesSpawnedThisWave >= this.totalZombiesThisWave &&
      this.zombies.countActive() === 0
    ) {
      this.endWave();
    }
  }

  private startNextWave(): void {
    this.currentWave++;
    this.totalZombiesThisWave = getWaveZombieCount(this.currentWave);
    this.zombiesSpawnedThisWave = 0;
    this.zombiesKilledThisWave = 0;
    this.waveActive = true;
    this.betweenWaves = false;
    this.spawnTimer = 0; // Spawn first zombie immediately

    this.events.emit('waveStart', this.currentWave);
  }

  private endWave(): void {
    this.waveActive = false;
    this.betweenWaves = true;
    this.betweenWaveTimer = 5000; // 5 seconds between waves

    this.events.emit('waveEnd', this.currentWave);
  }

  private spawnZombie(_time: number): void {
    // Pick random spawn point
    const spawnPoint = Phaser.Utils.Array.GetRandom(ZOMBIE_SPAWN_POINTS);
    const waveSpeed = getWaveZombieSpeed(this.currentWave);

    // Determine zombie type
    let type: 'basic' | 'runner' = 'basic';
    let textureKey = 'zombie';
    let hp = ZOMBIE_BASE_HP;
    let speed = waveSpeed;

    if (this.currentWave >= RUNNER_INTRODUCE_WAVE && Math.random() < 0.3) {
      type = 'runner';
      textureKey = 'zombie_runner';
      hp = ZOMBIE_BASE_HP * RUNNER_HP_MULTIPLIER;
      speed = waveSpeed * RUNNER_SPEED_MULTIPLIER;
    }

    const zombie = this.zombies.create(
      spawnPoint.x + Phaser.Math.Between(-20, 20),
      spawnPoint.y + Phaser.Math.Between(-20, 20),
      textureKey
    ) as Phaser.Physics.Arcade.Sprite;

    zombie.setDepth(8);
    (zombie.body as Phaser.Physics.Arcade.Body).setSize(ZOMBIE_SIZE * 0.8, ZOMBIE_SIZE * 0.8);

    const data: ZombieData = {
      hp,
      maxHp: hp,
      speed,
      damage: ZOMBIE_DAMAGE,
      lastAttackTime: 0,
      type,
      targetBarricade: null,
    };
    this.zombieData.set(zombie, data);

    // Check if any barricade blocks this spawn
    this.barricades.getChildren().forEach((b) => {
      const barricade = b as Phaser.GameObjects.Sprite;
      const bData = this.barricadeData.get(barricade);
      if (bData && bData.spawnIndex === ZOMBIE_SPAWN_POINTS.indexOf(spawnPoint)) {
        data.targetBarricade = barricade;
      }
    });

    this.zombiesSpawnedThisWave++;
  }

  // ============== COMBAT (S2.1 / S2.2) ==============

  private onBulletHitZombie(
    bulletObj: Phaser.Types.Physics.Arcade.GameObjectWithBody,
    zombieObj: Phaser.Types.Physics.Arcade.GameObjectWithBody
  ): void {
    const bullet = bulletObj as Phaser.Physics.Arcade.Sprite;
    const zombie = zombieObj as Phaser.Physics.Arcade.Sprite;

    // Deactivate bullet
    bullet.setActive(false).setVisible(false);
    (bullet.body as Phaser.Physics.Arcade.Body).setEnable(false);

    const data = this.zombieData.get(zombie);
    if (!data) return;

    data.hp -= BULLET_DAMAGE;

    // Hit feedback — flash white
    zombie.setTint(0xffffff);
    this.time.delayedCall(60, () => {
      if (zombie.active) zombie.clearTint();
    });

    if (data.hp <= 0) {
      this.killZombie(zombie, data);
    }
  }

  private killZombie(zombie: Phaser.Physics.Arcade.Sprite, _data: ZombieData): void {
    // Death particles (S2.3)
    this.spawnDeathParticles(zombie.x, zombie.y);

    // Score
    this.credits += CREDITS_PER_KILL;
    this.zombiesKilledThisWave++;
    this.events.emit('scoreChanged', this.credits);
    this.events.emit('zombieKilled');

    // Remove
    this.zombieData.delete(zombie);
    zombie.destroy();
  }

  // ============== PLAYER DAMAGE (S1.4) ==============

  private onZombieTouchPlayer(
    playerObj: Phaser.Types.Physics.Arcade.GameObjectWithBody,
    zombieObj: Phaser.Types.Physics.Arcade.GameObjectWithBody
  ): void {
    const zombie = zombieObj as Phaser.Physics.Arcade.Sprite;
    const now = this.time.now;

    const data = this.zombieData.get(zombie);
    if (!data) return;

    if (now - data.lastAttackTime < ZOMBIE_ATTACK_COOLDOWN) return;
    data.lastAttackTime = now;

    this.playerHp -= data.damage;
    this.events.emit('playerDamaged', this.playerHp);

    // Damage feedback (S2.3)
    this.shakeIntensity = 8;
    this.spawnDamageParticles(this.player.x, this.player.y);
    this.player.setTint(0xff4444);
    this.time.delayedCall(150, () => {
      if (this.player.active) this.player.clearTint();
    });

    if (this.playerHp <= 0) {
      this.playerHp = 0;
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    this.gameOver = true;
    this.player.setVelocity(0, 0);
    this.player.setTint(0x666666);

    // Stop all zombies
    this.zombies.getChildren().forEach((obj) => {
      (obj as Phaser.Physics.Arcade.Sprite).setVelocity(0, 0);
    });

    this.events.emit('gameOver', {
      wave: this.currentWave,
      credits: this.credits,
    });

    this.time.delayedCall(1500, () => {
      this.scene.stop('HUDScene');
      this.scene.start('GameOverScene', {
        wave: this.currentWave,
        credits: this.credits,
      });
    });
  }

  // ============== VISUAL FEEDBACK (S2.3) ==============

  private spawnDeathParticles(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const p = this.add.image(x, y, 'particle_green').setDepth(15);
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 100;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;

      this.tweens.add({
        targets: p,
        x: x + vx,
        y: y + vy,
        alpha: 0,
        scale: 0.3,
        duration: 400 + Math.random() * 200,
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnDamageParticles(x: number, y: number): void {
    for (let i = 0; i < 5; i++) {
      const p = this.add.image(x, y, 'particle_red').setDepth(15);
      const angle = Math.random() * Math.PI * 2;
      const speed = 30 + Math.random() * 60;

      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        duration: 300,
        onComplete: () => p.destroy(),
      });
    }
  }

  private updateScreenShake(delta: number): void {
    if (this.shakeIntensity > 0) {
      this.cameras.main.setScroll(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity
      );
      this.shakeIntensity = Math.max(0, this.shakeIntensity - delta * 0.02);
    } else {
      this.cameras.main.setScroll(0, 0);
    }
  }

  private updateBulletCleanup(): void {
    this.bullets.getChildren().forEach((obj) => {
      const bullet = obj as Phaser.Physics.Arcade.Sprite;
      if (!bullet.active) return;
      // Remove bullets that leave the map
      if (
        bullet.x < -10 || bullet.x > MAP_WIDTH + 10 ||
        bullet.y < -10 || bullet.y > MAP_HEIGHT + 10
      ) {
        bullet.setActive(false).setVisible(false);
        (bullet.body as Phaser.Physics.Arcade.Body).setEnable(false);
      }
    });
  }

  // ============== BOARD UP MECHANIC (S3.2) ==============

  public tryBoardUp(spawnIndex: number): boolean {
    if (this.credits < BOARD_UP_COST) return false;

    // Check if already boarded
    const existing = this.barricades.getChildren().find((b) => {
      const bData = this.barricadeData.get(b);
      return bData?.spawnIndex === spawnIndex;
    });
    if (existing) return false;

    this.credits -= BOARD_UP_COST;
    this.events.emit('scoreChanged', this.credits);

    const sp = ZOMBIE_SPAWN_POINTS[spawnIndex];
    const barricade = this.add.sprite(sp.x, sp.y, 'board_up').setDepth(6);
    this.barricades.add(barricade);

    const bData: BarricadeData = {
      hp: BOARD_UP_HEALTH,
      maxHp: BOARD_UP_HEALTH,
      spawnIndex,
    };
    this.barricadeData.set(barricade, bData);

    return true;
  }

  public getNearestBoardableSpawn(): number {
    let nearest = -1;
    let nearestDist = Infinity;

    ZOMBIE_SPAWN_POINTS.forEach((sp, index) => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, sp.x, sp.y);
      if (dist < BOARD_UP_INTERACT_RANGE) {
        // Check if not already boarded
        const existing = this.barricades.getChildren().find((b) => {
          const bData = this.barricadeData.get(b);
          return bData?.spawnIndex === index;
        });
        if (!existing && dist < nearestDist) {
          nearest = index;
          nearestDist = dist;
        }
      }
    });

    return nearest;
  }

  // ============== GETTERS FOR HUD ==============

  public getPlayerHp(): number { return this.playerHp; }
  public getCredits(): number { return this.credits; }
  public getCurrentWave(): number { return this.currentWave; }
  public isBetweenWaves(): boolean { return this.betweenWaves; }
  public isGameOver(): boolean { return this.gameOver; }
  public getZombiesRemaining(): number {
    return this.totalZombiesThisWave - this.zombiesKilledThisWave;
  }
}
