import { BOARD_UP_COST, PLAYER_MAX_HP, type DirectionName } from '../constants';

export type PlayPhase = 'initial' | 'between' | 'active';
export type GamePhase = PlayPhase | 'paused' | 'gameOver';

export interface SessionState {
  phase: GamePhase;
  pausedFrom: PlayPhase | null;
  gameOver: boolean;
}

export interface JoystickInputState {
  active: boolean;
  pointerId: number;
  forceX: number;
  forceY: number;
}

export interface InputState {
  left: JoystickInputState;
  right: JoystickInputState;
}

export interface RunResetState {
  session: SessionState;
  input: InputState;
  hp: number;
  credits: number;
  lastShotTime: number | null;
  aimAngle: number;
  facing: DirectionName;
  shakeIntensity: number;
}

export function createSessionState(): SessionState {
  return { phase: 'initial', pausedFrom: null, gameOver: false };
}

export function createJoystickInputState(): JoystickInputState {
  return { active: false, pointerId: -1, forceX: 0, forceY: 0 };
}

export function createInputState(): InputState {
  return {
    left: createJoystickInputState(),
    right: createJoystickInputState(),
  };
}

export function isBetweenWaves(state: SessionState): boolean {
  return state.phase === 'initial' || state.phase === 'between';
}

export function isPaused(state: SessionState): boolean {
  return state.phase === 'paused';
}

export function canProcessGameplay(state: SessionState): boolean {
  return state.phase !== 'paused' && state.phase !== 'gameOver';
}

export function setPlayPhase(state: SessionState, phase: PlayPhase): SessionState {
  if (state.gameOver || state.phase === 'paused') {
    return state;
  }
  return { phase, pausedFrom: null, gameOver: false };
}

export function pauseSession(state: SessionState): SessionState {
  if (state.phase === 'paused' || state.phase === 'gameOver') {
    return state;
  }
  return { phase: 'paused', pausedFrom: state.phase, gameOver: false };
}

export function resumeSession(state: SessionState): SessionState {
  if (state.phase !== 'paused' || state.pausedFrom === null) {
    return state;
  }
  return { phase: state.pausedFrom, pausedFrom: null, gameOver: false };
}

export function endSession(state: SessionState): SessionState {
  if (state.gameOver) {
    return state;
  }
  return { phase: 'gameOver', pausedFrom: null, gameOver: true };
}

export function createResetState(): RunResetState {
  return {
    session: createSessionState(),
    input: createInputState(),
    hp: PLAYER_MAX_HP,
    credits: 0,
    lastShotTime: null,
    aimAngle: 0,
    facing: 'down',
    shakeIntensity: 0,
  };
}

export function canAffordBoardUp(credits: number): boolean {
  return credits >= BOARD_UP_COST;
}
