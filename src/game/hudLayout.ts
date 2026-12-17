import { BOARD_UP_COST, JOYSTICK_MOVE_RADIUS } from './constants';

/**
 * Shared HUD geometry in 1280x720 game units. GameScene uses the button rects
 * to keep touch sticks out of UI targets, and the HUD/test bridge read the
 * same rectangles so the layout stays testable.
 */
export const HUD_LAYOUT = {
  topStripHeight: 92,
  health: {
    heart: { x: 20, y: 20, w: 36, h: 36 },
    frame: { x: 64, y: 14, w: 320, h: 48 },
    fill: { x: 72, y: 26, w: 304, h: 24 },
  },
  waveBanner: { x: 470, y: 4, w: 340, h: 64, cx: 640, cy: 36 },
  waveStatus: { cx: 640, cy: 80, pillW: 540, pillH: 34 },
  credits: { x: 1048, y: 14, w: 208, h: 48, icon: { x: 1056, y: 23, w: 30, h: 30 }, textX: 1096, textY: 38 },
  pause: {
    cx: 1204,
    cy: 122,
    visual: 104,
    hit: { x: 1146, y: 64, w: 116, h: 116 },
    iconSize: 50,
  },
  boardUp: {
    x: 1004,
    y: 390,
    w: 236,
    h: 96,
    cx: 1122,
    cy: 438,
    cost: BOARD_UP_COST,
  },
  joysticks: {
    baseSize: 160,
    thumbSize: 72,
    moveRadius: JOYSTICK_MOVE_RADIUS,
    // Resting sticks sit inward and above the lower barricades so the rings
    // never cover a barricade or the wall trim; active bases clamp to the same
    // horizontal margins.
    left: { x: 156, y: 548 },
    right: { x: 1124, y: 548 },
    activeClamp: {
      left: { minX: 156, maxX: 560, minY: 120, maxY: 636 },
      right: { minX: 720, maxX: 1124, minY: 120, maxY: 636 },
    },
  },
  stickZones: {
    left: { x0: 0, x1: 640, y0: 92, y1: 720 },
    right: { x0: 640, x1: 1280, y0: 92, y1: 720 },
  },
  pauseOverlay: {
    panel: { x: 640, y: 360, w: 456, h: 404 },
    resume: { cx: 640, cy: 378, w: 320, h: 100 },
    restart: { cx: 640, cy: 496, w: 240, h: 96 },
  },
} as const;

export function pointInRect(x: number, y: number, rect: { x: number; y: number; w: number; h: number }): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function isUiPointerBlocked(x: number, y: number): boolean {
  if (y < HUD_LAYOUT.topStripHeight) {
    return true;
  }
  if (pointInRect(x, y, HUD_LAYOUT.pause.hit)) {
    return true;
  }
  if (pointInRect(x, y, HUD_LAYOUT.boardUp)) {
    return true;
  }
  return false;
}
