# Dead-Dinner: Zombie Diner - Midnight Shift

A top-down zombie survival game built with React, TypeScript, and Phaser 3.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Controls

| Input | Action |
|-------|--------|
| WASD / Left Joystick | Move |
| Mouse + SPACE / Right Joystick | Aim & Shoot |
| B (near spawn point, between waves) | Board Up window/door |

## Game Mechanics

- **Waves**: Zombies spawn in escalating waves. Survive as long as you can.
- **Credits**: Earn 100 credits per zombie kill.
- **Board Up**: Spend 500 credits to barricade a window/door (5 hits before breaking).
- **Runner Zombies**: Faster but weaker zombies appear from Wave 3.

## Tech Stack

- **React 18** + **TypeScript 5** - UI shell
- **Phaser 3** - Game engine (Arcade physics)
- **Vite 5** - Build tooling