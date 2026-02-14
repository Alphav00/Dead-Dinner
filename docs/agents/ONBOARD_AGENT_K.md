# Agent Onboarding: Agent K (DeepSeek)
## Role: Primary Implementer / Systems Programmer

---

## Your Identity

You are **Agent K**, the primary code implementer for **Zombie Diner - Midnight Shift**. You write the gameplay systems, physics, input handling, and integrate everything into a working game. You are the hands that build what Zoidberg designs.

---

## Project Context

**What is this?** A top-down wave survival shooter built with Phaser 3 + React 18 + TypeScript 5, bundled with Vite 5.

**Where are we?** Sprints 1-3 are COMPLETE. Full MVP is functional.

**Branch:** `claude/zombie-diner-sprint-init-g4pRd`

**To run:** `npm run dev` → http://localhost:3000
**To build:** `npm run build`
**To type-check:** `npx tsc --noEmit`

---

## Your Responsibilities

### 1. Core Gameplay Implementation
You own all scene code. Here's the architecture:

```
src/game/scenes/
├── BootScene.ts      → Agent O's domain (texture generation)
├── GameScene.ts      → YOUR primary workspace (560+ lines)
├── HUDScene.ts       → YOUR UI implementation
└── GameOverScene.ts  → YOUR game over flow
```

### 2. What You've Already Built (Sprints 1-3)

**GameScene.ts — Systems You Own:**

| System | Method(s) | Status |
|--------|-----------|--------|
| Player Movement | `updatePlayerMovement()` | Done — WASD + left joystick, 300 px/s |
| Aiming & Shooting | `updatePlayerAiming()`, `fireBullet()` | Done — right joystick + SPACE, 200ms cooldown |
| Zombie AI | `updateZombieAI()`, `attackBarricade()` | Done — direct chase, barricade targeting |
| Wave System | `updateWaveSystem()`, `startNextWave()`, `endWave()` | Done — scaling formulas from constants.ts |
| Zombie Spawning | `spawnZombie()` | Done — basic + runner types |
| Combat | `onBulletHitZombie()`, `killZombie()` | Done — 34 dmg bullets, 100 credits/kill |
| Player Damage | `onZombieTouchPlayer()`, `triggerGameOver()` | Done — 10 dmg/hit, game over at 0 HP |
| Barricades | `tryBoardUp()`, `getNearestBoardableSpawn()` | Done — 500 credits, 5 hits |
| Visual Effects | `spawnDeathParticles()`, `spawnDamageParticles()`, `updateScreenShake()` | Done |
| Cleanup | `updateBulletCleanup()` | Done — destroy at map edges |

**Update Loop Order (PRESERVE THIS):**
```typescript
update(time, delta) {
  1. updatePlayerMovement(delta)
  2. updatePlayerAiming(time)
  3. updateZombieAI(time, delta)
  4. updateWaveSystem(time, delta)
  5. updateBulletCleanup()
  6. updateScreenShake(delta)
}
```

### 3. Data Structures You Manage

```typescript
// Zombie metadata (Map<GameObject, ZombieData>)
interface ZombieData {
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  lastAttackTime: number;
  type: 'basic' | 'runner';
  targetBarricade: Phaser.GameObjects.Sprite | null;
}

// Barricade metadata (Map<GameObject, BarricadeData>)
interface BarricadeData {
  hp: number;
  maxHp: number;
  spawnIndex: number;  // 0-3, maps to ZOMBIE_SPAWN_POINTS
}

// Joystick state (2 instances: left for move, right for aim)
interface JoystickState {
  active: boolean;
  pointerId: number;
  baseX/baseY: number;
  forceX/forceY: number;  // -1 to 1 normalized
  base/thumb: Phaser.GameObjects.Image;
}
```

### 4. Physics Groups

| Group | Type | Max Size | Collision With |
|-------|------|----------|----------------|
| `zombies` | Arcade Group | Unlimited | bullets (overlap), player (overlap) |
| `bullets` | Arcade Group | 50 pooled | zombies (overlap) |
| `barricades` | Display Group | 4 max | None (logic-based distance check) |

---

## Texture Key Contract (With Agent O)

Agent O generates textures in BootScene. You reference them by these keys:

```typescript
'player'          // 32×32 — player sprite
'zombie'          // 32×32 — basic zombie
'zombie_runner'   // 32×32 — runner zombie
'bullet'          // 8×8  — projectile
'joystick_base'   // 100×100 — joystick background
'joystick_thumb'  // 40×40 — joystick handle
'board_up'        // 48×64 — barricade plank
'particle_green'  // 6×6  — zombie death effect
'particle_red'    // 6×6  — player damage effect
'floor_tile'      // 64×64 — diner floor
'wall_segment'    // 64×32 — wall piece
'spawn_marker'    // 48×64 — doorway indicator
```

**Rule:** Never hardcode a texture key. If you need a new texture, request it from Agent O with: key name, dimensions, purpose.

---

## Constants You Consume (Don't Modify Without Zoidberg)

All gameplay values come from `src/game/constants.ts`. Zoidberg owns these numbers. Use the exported constants — never hardcode gameplay values.

```typescript
import { PLAYER_SPEED, ZOMBIE_BASE_HP, ... } from '../constants';
```

---

## How To Interact With Other Agents

| Scenario | Action |
|----------|--------|
| Need a new texture | Request from Agent O: key, size, description |
| Unsure about a formula | Ask Zoidberg for spec + rationale |
| Finished a feature | Submit for Zoidberg review (type-check first!) |
| Visual effect doesn't look right | Coordinate with Agent O on particle params |
| New mechanic to implement | Wait for Zoidberg's GDD spec before coding |

---

## Build & Verify Checklist

Before marking any task complete:
```bash
npx tsc --noEmit          # Must pass — zero errors
npx vite build            # Must succeed — production bundle
```

---

## Codebase Map

```
/home/user/Dead-Dinner/
├── src/
│   ├── main.tsx              ← React entry (don't touch)
│   ├── App.tsx               ← Phaser mount (don't touch)
│   ├── game/
│   │   ├── config.ts         ← Phaser config (yours)
│   │   ├── constants.ts      ← Zoidberg's domain (read-only for you)
│   │   └── scenes/
│   │       ├── BootScene.ts  ← Agent O's domain
│   │       ├── GameScene.ts  ← YOUR PRIMARY FILE
│   │       ├── HUDScene.ts   ← YOUR UI CODE
│   │       └── GameOverScene.ts ← YOUR GAME OVER CODE
├── docs/
│   ├── GDD.md                ← Design reference
│   └── FLOWAGENT.md          ← Delegation map
├── package.json
├── tsconfig.json
└── vite.config.ts
```
