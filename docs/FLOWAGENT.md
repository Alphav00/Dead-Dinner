# FlowAgent Delegation Map
## ZOMBIE DINER - MIDNIGHT SHIFT

**Protocol:** ZeroChi // Nexus-Synthesizer
**Version:** 1.0
**Branch:** `claude/zombie-diner-sprint-init-g4pRd`

---

## Agent Roster

```
┌─────────────────────────────────────────────────────────────────────┐
│                     NEXUS-SYNTHESIZER (Orchestrator)                │
│                                                                     │
│  Coordinates task flow, resolves dependencies, reviews deliverables │
│  Owns: Sprint planning, architecture decisions, merge authority     │
│                                                                     │
│         ┌──────────────┬──────────────┬──────────────┐             │
│         │              │              │              │             │
│         ▼              ▼              ▼              │             │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐   │             │
│  │  ZOIDBERG   │ │  AGENT K    │ │  AGENT O    │   │             │
│  │  (Claude)   │ │  (DeepSeek) │ │ (Gemini Pro)│   │             │
│  │             │ │             │ │             │   │             │
│  │ Architect   │ │ Implementer │ │ Asset &     │   │             │
│  │ Balancer    │ │ Builder     │ │ Sensory     │   │             │
│  │ AI Logic    │ │ Core Code   │ │ Specialist  │   │             │
│  └─────────────┘ └─────────────┘ └─────────────┘   │             │
│                                                      │             │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Agent Specializations

### Zoidberg (Claude) — Architect & Balancer
**Role:** System architect, AI logic oversight, game balancing, code review
**Owns:**
- Architecture decisions and system design
- Zombie AI behavior trees and decision logic
- Wave balancing formulas and difficulty curves
- Scoring/economy tuning
- Board Up mechanic design
- Code quality and integration review

**Delegates TO:** Agent K (implementation), Agent O (asset specs)
**Receives FROM:** Agent K (code for review), Agent O (asset compatibility checks)

**Key Files:**
- `src/game/constants.ts` — balancing parameters (authoritative)
- `src/game/scenes/GameScene.ts` — AI logic sections
- `docs/GDD.md` — design authority

### Agent K (DeepSeek) — Primary Implementer
**Role:** Core gameplay code, physics, systems programming
**Owns:**
- All `src/game/scenes/*.ts` implementation
- Physics and collision systems
- Input handling (joystick, keyboard)
- Wave spawning mechanics
- Bullet system
- Barricade system code
- Build pipeline (`vite.config.ts`, `tsconfig.json`)

**Delegates TO:** Agent O (asset requests), Zoidberg (design questions)
**Receives FROM:** Zoidberg (design specs, formula approvals), Agent O (texture keys, asset specs)

**Key Files:**
- `src/game/scenes/GameScene.ts` — primary workspace
- `src/game/scenes/HUDScene.ts` — UI implementation
- `src/game/scenes/GameOverScene.ts` — game over flow
- `src/game/config.ts` — Phaser configuration

### Agent O (Gemini Pro) — Asset & Sensory Specialist
**Role:** Visual assets, audio, particles, feedback systems, UX
**Owns:**
- `src/game/scenes/BootScene.ts` — all texture generation
- Particle effect design and tuning
- Screen shake / camera effect parameters
- Sound system (when implemented)
- UI/UX design and layout
- Color palette and visual identity
- Future: sprite replacements, tilemap design, audio integration

**Delegates TO:** Agent K (integration of assets into game systems)
**Receives FROM:** Zoidberg (visual requirements), Agent K (texture key contracts)

**Key Files:**
- `src/game/scenes/BootScene.ts` — primary workspace
- `src/game/scenes/HUDScene.ts` — HUD visual design
- `src/game/constants.ts` — COLORS section, particle parameters

---

## Dependency & Communication Protocol

### Task Dependencies (Sprint-Aware)

```
S1.1 (Setup) ─────────┬──> S1.2 (Movement) ──┬──> S1.4 (Health/GameOver)
   [Agent K]           │     [Agent K]         │     [Agent K]
                       │                       │
                       ├──> S1.3 (Zombies) ────┤
                       │   [Agent K + Zoidberg]│
                       │                       │
S1.5 (Assets) ────────┘                       │
   [Agent O]                                   │
                                               │
S2.1 (Shooting) ──────────────────────────────>│──> S2.2 (Death/Score)
   [Agent K]                                        [Agent K + Zoidberg]
          │                                              │
          └──> S2.3 (Feedback) <─────────────────────────┘
               [Agent O + Agent K]
                                                         │
S3.1 (Waves) <───────────────────────────────────────────┘
   [Agent K + Zoidberg]                          │
          │                                      │
          ├──> S3.3 (Runner) ────────────────────┘
          │   [Agent K + Agent O]
          │
S3.2 (Board Up) <───────────────────────────────
   [Agent K + Zoidberg]
```

### Communication Events

| Event | From | To | Payload |
|-------|------|----|---------|
| `task:log` | Any Agent | Nexus-Synthesizer | Progress update, blockers |
| `design:request` | Agent K | Zoidberg | Need formula/spec clarification |
| `design:approve` | Zoidberg | Agent K | Approved spec with parameters |
| `asset:request` | Agent K | Agent O | Texture key, dimensions, purpose |
| `asset:ready` | Agent O | Agent K | Texture key registered in BootScene |
| `review:submit` | Agent K | Zoidberg | Code ready for review |
| `review:approved` | Zoidberg | Nexus-Synthesizer | Code passes review |
| `balance:update` | Zoidberg | Agent K | Updated constants.ts values |

### Texture Key Contract

Agents must agree on texture keys before implementation. Current contract:

```typescript
// Agent O generates these in BootScene — Agent K references them in GameScene
const TEXTURE_CONTRACT = {
  player: 'player',           // 32×32
  zombie: 'zombie',           // 32×32
  runner: 'zombie_runner',    // 32×32
  bullet: 'bullet',           // 8×8
  joystickBase: 'joystick_base',  // 100×100
  joystickThumb: 'joystick_thumb', // 40×40
  barricade: 'board_up',      // 48×64
  deathParticle: 'particle_green', // 6×6
  damageParticle: 'particle_red',  // 6×6
  floorTile: 'floor_tile',    // 64×64
  wall: 'wall_segment',       // 64×32
  spawnMarker: 'spawn_marker', // 48×64
};
```

---

## Decision Authority Matrix

| Decision Type | Primary | Consult | Inform |
|---------------|---------|---------|--------|
| Architecture changes | Zoidberg | Agent K | Agent O |
| New game mechanic | Zoidberg | Agent K, Agent O | — |
| Balancing numbers | Zoidberg | — | Agent K |
| New texture/asset | Agent O | Agent K (key name) | Zoidberg |
| Physics behavior | Agent K | Zoidberg | Agent O |
| UI layout | Agent O | Zoidberg | Agent K |
| Build/tooling | Agent K | — | All |
| Bug fix (gameplay) | Agent K | Zoidberg | — |
| Bug fix (visual) | Agent O | Agent K | — |

---

## Sprint Execution Protocol

### For Each Task:

```
1. CLAIM    → Agent picks up task, sets status to in_progress
2. DESIGN   → If multi-agent: lead agent proposes approach, consulted agent approves
3. IMPLEMENT → Primary agent writes code
4. VERIFY   → TypeScript compiles (`npx tsc --noEmit`), Vite builds
5. REVIEW   → Cross-agent review if task involves multiple owners
6. COMPLETE → Mark task completed, log summary
```

### Conflict Resolution:
1. **Code conflict:** Agent K's implementation takes precedence; Zoidberg adjusts constants
2. **Design conflict:** Zoidberg has final say on gameplay; Agent O has final say on aesthetics
3. **Deadlock:** Nexus-Synthesizer decides

---

## Current State

**Completed Sprints:** 1, 2, 3
**Next Sprint:** 4 (pending assignment)
**Branch:** `claude/zombie-diner-sprint-init-g4pRd`
**Last Commit:** `cd62998 - feat: implement Sprints 1-3 for Zombie Diner MVP`
**Build Status:** Passing (TypeScript + Vite clean)
