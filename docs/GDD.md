# ZOMBIE DINER - MIDNIGHT SHIFT
## Game Design Document (GDD) v1.0

**Project Codename:** Dead-Dinner
**Genre:** Top-Down Survival Shooter
**Platform:** Web (Desktop + Mobile Touch)
**Engine:** Phaser 3.80 / React 18 / TypeScript 5
**Target:** 60 FPS @ 1280x720 fixed viewport

---

## 1. HIGH CONCEPT

You are the last employee at an all-night diner when the zombie apocalypse hits. Armed with whatever you can find, you must survive wave after wave of undead while barricading the windows and doors. How long can you last on the **Midnight Shift**?

**Core Fantasy:** Frantic, arcadey zombie defense in a confined space.
**Player Motivation:** High score chasing, wave survival, resource management.

---

## 2. GAME LOOP

```
┌───────────────────────────────────────────────────────┐
│                    GAME LOOP                          │
│                                                       │
│   ┌──────────┐    ┌──────────┐    ┌──────────────┐   │
│   │  BETWEEN │───>│   WAVE   │───>│  WAVE END    │   │
│   │  WAVES   │    │  ACTIVE  │    │  (all dead)  │──┐│
│   │ (5 sec)  │    │          │    └──────────────┘  ││
│   │ Board Up │    │ Shoot    │            │          ││
│   │ Regroup  │    │ Dodge    │            ▼          ││
│   └──────────┘    │ Survive  │    ┌──────────────┐  ││
│        ▲          └──────────┘    │  HP <= 0?    │  ││
│        │                          │  ┌─YES──────┐│  ││
│        │                          │  │ GAME OVER││  ││
│        │                          │  └──────────┘│  ││
│        │                          │  ┌─NO───────┐│  ││
│        └──────────────────────────┤  │ NEXT WAVE││  ││
│                                   │  └──────────┘│  ││
│                                   └──────────────┘  ││
│                                                      ││
└──────────────────────────────────────────────────────┘│
```

**Per-Frame Update Order:**
1. Process player input (movement + aiming)
2. Update bullet positions
3. Update zombie AI (target selection → pathfinding → movement)
4. Resolve collisions (bullet↔zombie, zombie↔player, zombie↔barricade)
5. Update wave state machine
6. Update visual effects (particles, shake decay)
7. Update HUD

---

## 3. PLAYER

### 3.1 Movement
| Parameter | Value |
|-----------|-------|
| Speed | 300 px/s |
| Size | 32x32 px |
| Spawn | Map center (640, 360) |
| Collision | World bounds only |

**Input Methods:**
- **Touch/Mouse:** Left virtual joystick (bottom-left, radius 50px)
- **Keyboard:** WASD or Arrow Keys
- Diagonal movement normalized to prevent speed boost

### 3.2 Health
| Parameter | Value |
|-----------|-------|
| Max HP | 100 |
| Death | HP <= 0 → Game Over |

**Damage Sources:**
- Zombie melee: 10 HP per hit (1s cooldown per zombie)

### 3.3 Shooting
| Parameter | Value |
|-----------|-------|
| Fire Rate | 200ms cooldown (5 shots/sec) |
| Bullet Speed | 800 px/s |
| Bullet Damage | 34 HP per hit |
| Bullet Pool | Max 50 active |
| Auto-cleanup | Bullets destroyed at map edges |

**Input Methods:**
- **Touch/Mouse:** Right virtual joystick (bottom-right, radius 50px) — auto-fires when deflected > 30%
- **Keyboard:** SPACE to fire, mouse position for aim direction
- Player sprite rotates toward aim direction

---

## 4. ZOMBIES

### 4.1 Basic Zombie
| Parameter | Base Value | Wave Scaling |
|-----------|-----------|--------------|
| HP | 100 | — |
| Speed | 100 px/s | ×(1 + wave × 0.08) |
| Size | 32x32 px | — |
| Damage | 10 per hit | — |
| Attack Cooldown | 1000ms | — |

### 4.2 Runner Zombie (introduced Wave 3)
| Parameter | Value |
|-----------|-------|
| HP | 50 (0.5× base) |
| Speed | 180 px/s (1.8× wave speed) |
| Spawn Chance | 30% per spawn from Wave 3+ |
| Appearance | Orange-red, slightly smaller |

### 4.3 AI Behavior
```
ZOMBIE AI DECISION TREE:
│
├─ Is barricade within 120px of me?
│  ├─ YES → Set barricade as target
│  │        ├─ Within 40px? → ATTACK barricade (1 dmg/hit, 1s cooldown)
│  │        └─ Farther? → CHASE barricade
│  └─ NO → Continue...
│
└─ CHASE player (direct line, constant speed)
```

- **Pathfinding:** Direct line-of-sight chase (no obstacle avoidance)
- **Spawn Jitter:** ±20px random offset from spawn point
- **Collision:** Bounces off world bounds (0.1 bounce factor)

---

## 5. WAVE SYSTEM

### 5.1 Progression Formulas

| Parameter | Formula | Example (Wave 5) |
|-----------|---------|-------------------|
| Zombie Count | `floor(5 + wave × 2)` | 15 zombies |
| Zombie Speed | `100 × (1 + wave × 0.08)` | 140 px/s |
| Spawn Interval | `max(500, 2000 - wave × 150)` | 1250ms |
| Runner Chance | 30% if wave >= 3, else 0% | 30% |

### 5.2 Wave State Machine
```
IDLE → (2s initial delay) → WAVE_ACTIVE → (all dead) → BETWEEN_WAVES → (5s) → WAVE_ACTIVE → ...
                                              │
                                              └─ Player HP <= 0 → GAME_OVER
```

### 5.3 Sample Wave Progression

| Wave | Zombies | Speed (px/s) | Spawn Interval | Runners? |
|------|---------|-------------|----------------|----------|
| 1 | 7 | 108 | 1850ms | No |
| 2 | 9 | 116 | 1700ms | No |
| 3 | 11 | 124 | 1550ms | Yes (30%) |
| 5 | 15 | 140 | 1250ms | Yes (30%) |
| 10 | 25 | 180 | 500ms | Yes (30%) |

---

## 6. ECONOMY & DEFENSES

### 6.1 Credits
| Event | Reward |
|-------|--------|
| Zombie Kill (any type) | +100 credits |
| Starting credits | 0 |

### 6.2 Board Up (Barricade)
| Parameter | Value |
|-----------|-------|
| Cost | 500 credits (5 kills) |
| Health | 5 zombie hits |
| Interact Range | 64 px from spawn point |
| Availability | Between waves only |
| Max Barricades | 4 (one per spawn point) |
| Input | [B] key when near spawn point |

**Behavior:**
- Placed directly on spawn point doorway/window
- Zombies spawning at that point will attack the barricade before chasing the player
- Barricade flashes red when hit
- Destroyed at 0 HP (zombies pass through freely)

---

## 7. MAP LAYOUT

```
 1280px
┌────────────────────────────────────────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ WALL ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│                                                        │ 720px
│ [SPAWN A]              COUNTER              [SPAWN B]  │
│ door-left     ┌──────────────────────┐    window-right │
│ (64,200)      │     ══════════       │    (1216,200)   │
│               └──────────────────────┘                 │
│                                                        │
│            ┌──────┐              ┌──────┐              │
│            │TABLE │              │TABLE │              │
│            └──────┘              └──────┘              │
│                  (400,450)            (880,450)         │
│                        ┌──────┐                        │
│                  (P)   │TABLE │                        │
│               (640,360)└──────┘                        │
│                        (640,550)                       │
│                                                        │
│ [SPAWN C]                                   [SPAWN D]  │
│ window-left                                door-right  │
│ (64,620)                                   (1216,620)  │
│                                                        │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ WALL ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
└────────────────────────────────────────────────────────┘

Spawn Points:
  A = (64, 200)    — door-left
  B = (1216, 200)  — window-right
  C = (64, 620)    — window-left
  D = (1216, 620)  — door-right

Player Start: (640, 360) — center
```

---

## 8. UI / HUD LAYOUT

```
┌────────────────────────────────────────────────────────┐
│ [████████░░] HP: 70/100          Wave 3 - 8 remaining  │
│                                           Credits: 1200 │
│                                                         │
│                      ╔═══════════╗                      │
│                      ║  WAVE 3   ║  ← fades after 3s   │
│                      ╚═══════════╝                      │
│                                                         │
│                    < GAME AREA >                         │
│                                                         │
│                                                         │
│                                                         │
│   ┌─────┐                                    ┌─────┐   │
│   │  ○  │  ← Left Joystick       Right →     │  ○  │   │
│   │(MOVE)│    (120, 600)     Joystick         │(AIM)│   │
│   └─────┘                    (1160, 600)      └─────┘   │
│          Press [B] to Board Up (500 credits)            │
└────────────────────────────────────────────────────────┘
```

**Health Bar Color Transitions:**
- `> 60% HP` → Green (0x44ff44)
- `30-60% HP` → Yellow (0xffff00)
- `< 30% HP` → Red (0xff0000)

**Credits Text:** Gold (0xffdd44), pops to 1.2× scale on earn

---

## 9. VISUAL FEEDBACK

### 9.1 Particle Effects
| Event | Particles | Color | Count | Speed | Duration |
|-------|-----------|-------|-------|-------|----------|
| Zombie Death | particle_green | 0x88ff88 | 8 | 50-150 px/s | 400-600ms |
| Player Damage | particle_red | 0xff4444 | 5 | 30-90 px/s | 300ms |

### 9.2 Flash / Tint Effects
| Event | Target | Color | Duration |
|-------|--------|-------|----------|
| Zombie Hit | Zombie sprite | White (0xffffff) | 60ms |
| Barricade Hit | Barricade sprite | Red (0xff8888) | 100ms |
| Player Hit | Player sprite | Red (0xff4444) | 150ms |
| Player Death | Player sprite | Gray (0x666666) | Permanent |

### 9.3 Camera Shake
| Event | Intensity | Duration | Decay |
|-------|-----------|----------|-------|
| Muzzle Flash | 0.002 | 30ms | Instant |
| Player Damage | 8.0 | — | delta × 0.02 per frame |

---

## 10. SCENES & ARCHITECTURE

```
┌──────────┐     ┌──────────┐     ┌──────────┐     ┌──────────────┐
│BootScene │────>│GameScene  │────>│GameOver  │────>│  GameScene   │
│          │     │          │     │  Scene    │     │  (restart)   │
│ Generate │     │ Core Loop │     │          │     │              │
│ Textures │     │ Physics   │     │ Stats    │     └──────────────┘
└──────────┘     │ Input     │     │ Restart  │
                 │ Waves     │     └──────────┘
                 │           │
                 │ launches: │
                 │ ┌────────┐│
                 │ │HUDScene││  ← runs in parallel
                 │ └────────┘│
                 └──────────┘

Communication: GameScene → HUDScene via Phaser Events
  Events: playerDamaged, scoreChanged, waveStart, waveEnd, gameOver, zombieKilled
```

---

## 11. PLACEHOLDER ASSET REGISTRY

All assets are generated programmatically in `BootScene.ts`. No external files.

| Texture Key | Description | Size | Color |
|-------------|-------------|------|-------|
| `player` | Blue square + white gun barrel | 32×32 | 0x44aaff |
| `zombie` | Green square + red eyes | 32×32 | 0x44cc44 |
| `zombie_runner` | Orange-red, slightly smaller | 32×32 | 0xff6644 |
| `bullet` | Small yellow circle | 8×8 | 0xffff00 |
| `joystick_base` | Semi-transparent circle | 100×100 | 0xffffff @25% |
| `joystick_thumb` | Smaller opaque circle | 40×40 | 0xffffff @50% |
| `board_up` | Brown plank + wood grain | 48×64 | 0x8B4513 |
| `particle_green` | Zombie death effect | 6×6 | 0x88ff88 |
| `particle_red` | Player damage effect | 6×6 | 0xff4444 |
| `floor_tile` | Diner floor grid | 64×64 | 0x3a3a2a |
| `wall_segment` | Edge wall piece | 64×32 | 0x555544 |
| `spawn_marker` | Doorway indicator | 48×64 | 0x664422 |

---

## 12. FUTURE SPRINT TARGETS (NOT YET IMPLEMENTED)

### Sprint 4-5 Candidates
- **Weapon System:** Multiple weapons (shotgun, SMG), ammo management
- **Power-Ups:** Health packs, damage boost, speed boost, slow-time
- **More Zombie Types:** Tank (slow, high HP), Spitter (ranged), Exploder
- **Boss Waves:** Every 5th wave, special boss zombie
- **Sound System:** SFX (shoot, hit, ambient), dynamic music
- **Real Sprites:** Replace procedural textures with pixel art
- **Obstacle Collision:** Make furniture block movement/bullets
- **Menu Screen:** Title, settings, high scores
- **Pause System:** Pause/resume gameplay
- **Mobile Optimization:** Haptic feedback, adaptive UI scaling

---

## 13. TECHNICAL SPECIFICATIONS

| Spec | Value |
|------|-------|
| Target FPS | 60 |
| Resolution | 1280×720 (fixed, CSS-scaled to fit) |
| Physics | Arcade (no rotation physics) |
| Max Bullets | 50 pooled |
| Max Zombies | Unlimited (wave-dependent) |
| State Sync | Event-driven (GameScene → HUDScene) |
| Build Tool | Vite 5 |
| Bundle Size | ~1.6 MB (Phaser dominates) |
