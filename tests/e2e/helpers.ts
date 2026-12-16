import fs from 'node:fs';
import path from 'node:path';
import type { CDPSession, Page } from '@playwright/test';
import { expect } from './fixtures';
import type { TestBridgeSnapshot } from '../../src/game/testBridge';

export type Snapshot = TestBridgeSnapshot;

export interface LogicalPoint {
  x: number;
  y: number;
}

export interface TouchPointInput extends LogicalPoint {
  id: number;
}

export async function waitForGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(
    () => {
      const bridge = (window as unknown as { __GAME_TEST__?: { snapshot: () => { ready: boolean } } }).__GAME_TEST__;
      return Boolean(bridge && bridge.snapshot().ready);
    },
    undefined,
    { timeout: 30_000 },
  );
  await expect(page.locator('#boot-overlay')).toBeHidden();
}

export async function snap(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const bridge = (window as unknown as { __GAME_TEST__: { snapshot: () => Snapshot } }).__GAME_TEST__;
    return bridge.snapshot();
  });
}

export async function step(page: Page, delta = 16, steps = 1): Promise<Snapshot> {
  return page.evaluate(
    ({ deltaMs, count }) => {
      const bridge = (window as unknown as { __GAME_TEST__: { step: (d: number, s: number) => Snapshot } }).__GAME_TEST__;
      return bridge.step(deltaMs, count);
    },
    { deltaMs: delta, count: steps },
  );
}

export async function command(
  page: Page,
  name: string,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return page.evaluate(
    ({ commandName, args }) => {
      const bridge = (window as unknown as { __GAME_TEST__: { command: (n: string, p: Record<string, unknown>) => unknown } }).__GAME_TEST__;
      return bridge.command(commandName, args);
    },
    { commandName: name, args: payload },
  );
}

export async function startManual(page: Page, seed: number, holdWaves = true): Promise<Snapshot> {
  const result = await page.evaluate(
    ({ seedValue, hold }) => {
      const bridge = (window as unknown as {
        __GAME_TEST__: {
          restart: (s?: number) => Snapshot;
          holdWaves: (h: boolean) => void;
          snapshot: () => Snapshot;
        };
      }).__GAME_TEST__;
      bridge.restart(seedValue);
      bridge.holdWaves(hold);
      return bridge.snapshot();
    },
    { seedValue: seed, hold: holdWaves },
  );
  return result;
}

export async function toClient(page: Page, x: number, y: number): Promise<LogicalPoint> {
  return page.evaluate(
    ({ lx, ly }) => {
      const bridge = (window as unknown as { __GAME_TEST__: { toClient: (x: number, y: number) => LogicalPoint } }).__GAME_TEST__;
      return bridge.toClient(lx, ly);
    },
    { lx: x, ly: y },
  );
}

export async function tapLogical(page: Page, x: number, y: number): Promise<void> {
  const point = await toClient(page, x, y);
  await page.touchscreen.tap(point.x, point.y);
}

export async function newTouchSession(page: Page): Promise<CDPSession> {
  return page.context().newCDPSession(page);
}

function toCdpPoints(points: Array<LogicalPoint & { id: number }>): Array<Record<string, number>> {
  return points.map((point) => ({
    x: point.x,
    y: point.y,
    id: point.id,
    radiusX: 8,
    radiusY: 8,
    force: 1,
  }));
}

export async function dispatchTouch(
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
  points: Array<LogicalPoint & { id: number }>,
): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : toCdpPoints(points),
  });
}

export async function touchStartLogical(
  page: Page,
  cdp: CDPSession,
  points: TouchPointInput[],
): Promise<void> {
  const clientPoints = await Promise.all(
    points.map(async (point) => ({ ...(await toClient(page, point.x, point.y)), id: point.id })),
  );
  await dispatchTouch(cdp, 'touchStart', clientPoints);
}

export async function touchMoveLogical(
  page: Page,
  cdp: CDPSession,
  points: TouchPointInput[],
): Promise<void> {
  const clientPoints = await Promise.all(
    points.map(async (point) => ({ ...(await toClient(page, point.x, point.y)), id: point.id })),
  );
  await dispatchTouch(cdp, 'touchMove', clientPoints);
}

export async function touchEnd(cdp: CDPSession): Promise<void> {
  await dispatchTouch(cdp, 'touchEnd', []);
}

export async function saveShot(page: Page, name: string): Promise<void> {
  const dir = path.resolve('docs/screenshots');
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, name) });
}

export function expectNoBridgeErrors(snapshot: Snapshot): void {
  expect(snapshot.errors, `Bridge errors:\n${snapshot.errors.map((e) => `${e.type}: ${e.message}`).join('\n')}`).toEqual([]);
}
