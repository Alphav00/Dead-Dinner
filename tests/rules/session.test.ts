import { describe, expect, it } from 'vitest';
import { BOARD_UP_COST, PLAYER_MAX_HP } from '../../src/game/constants';
import {
  canAffordBoardUp,
  canProcessGameplay,
  createInputState,
  createResetState,
  createSessionState,
  endSession,
  isBetweenWaves,
  isPaused,
  pauseSession,
  resumeSession,
  setPlayPhase,
} from '../../src/game/rules/session';

describe('clean reset state', () => {
  it('resets HP, credits, timers, aiming, facing, and input', () => {
    const state = createResetState();
    expect(state.hp).toBe(PLAYER_MAX_HP);
    expect(state.credits).toBe(0);
    expect(state.lastShotTime).toBeNull();
    expect(state.aimAngle).toBe(0);
    expect(state.facing).toBe('down');
    expect(state.shakeIntensity).toBe(0);
    expect(state.session).toEqual({ phase: 'initial', pausedFrom: null, gameOver: false });
    expect(state.input).toEqual({
      left: { active: false, pointerId: -1, forceX: 0, forceY: 0 },
      right: { active: false, pointerId: -1, forceX: 0, forceY: 0 },
    });
    expect(state.input.left).not.toBe(state.input.right);
  });

  it('creates fresh input objects per call', () => {
    const a = createInputState();
    const b = createInputState();
    expect(a).not.toBe(b);
    expect(a.left).not.toBe(b.left);
    a.left.forceX = 1;
    expect(b.left.forceX).toBe(0);
  });
});

describe('session phases and pause', () => {
  it('starts initial and moves to active', () => {
    const initial = createSessionState();
    expect(initial.phase).toBe('initial');
    expect(isBetweenWaves(initial)).toBe(true);
    const active = setPlayPhase(initial, 'active');
    expect(active.phase).toBe('active');
    expect(isBetweenWaves(active)).toBe(false);
    expect(canProcessGameplay(active)).toBe(true);
  });

  it('pauses from initial, between, or active and resumes to the same phase', () => {
    for (const phase of ['initial', 'between', 'active'] as const) {
      const state = { phase, pausedFrom: null, gameOver: false };
      const paused = pauseSession(state);
      expect(paused).toEqual({ phase: 'paused', pausedFrom: phase, gameOver: false });
      expect(isPaused(paused)).toBe(true);
      expect(canProcessGameplay(paused)).toBe(false);
      expect(pauseSession(paused)).toBe(paused);
      expect(setPlayPhase(paused, 'active')).toBe(paused);
      const resumed = resumeSession(paused);
      expect(resumed).toEqual({ phase, pausedFrom: null, gameOver: false });
    }
  });

  it('game over ends the session and blocks pause/resume', () => {
    const state = createSessionState();
    const over = endSession(state);
    expect(over).toEqual({ phase: 'gameOver', pausedFrom: null, gameOver: true });
    expect(canProcessGameplay(over)).toBe(false);
    expect(isBetweenWaves(over)).toBe(false);
    expect(pauseSession(over)).toBe(over);
    expect(resumeSession(over)).toBe(over);
    expect(setPlayPhase(over, 'active')).toBe(over);
    expect(endSession(over)).toBe(over);
  });

  it('resume without a pause is a no-op', () => {
    const active = setPlayPhase(createSessionState(), 'active');
    expect(resumeSession(active)).toBe(active);
  });

  it('knows whether board-up can be afforded', () => {
    expect(canAffordBoardUp(BOARD_UP_COST - 1)).toBe(false);
    expect(canAffordBoardUp(BOARD_UP_COST)).toBe(true);
  });
});
