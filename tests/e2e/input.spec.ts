import { test, expect } from './fixtures';
import {
  command,
  dispatchTouch,
  newTouchSession,
  snap,
  startManual,
  step,
  tapLogical,
  toClient,
  touchEnd,
  touchMoveLogical,
  touchStartLogical,
  waitForGame,
} from './helpers';

test.describe('touch controls', () => {
  test('stick zones block the top strip and UI rects and clamp floating bases', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 101, true);
    const cdp = await newTouchSession(page);

    // Top strip is not a stick zone.
    await touchStartLogical(page, cdp, [{ x: 300, y: 40, id: 1 }]);
    let s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(false);
    expect(s.input.right.active).toBe(false);
    await touchEnd(cdp);
    await step(page, 16, 1);

    // Board Up rect is a UI target, not a stick zone.
    await touchStartLogical(page, cdp, [{ x: 1122, y: 438, id: 1 }]);
    s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(false);
    expect(s.input.right.active).toBe(false);
    await touchEnd(cdp);
    await step(page, 16, 1);

    // Pause rect is a UI target and pauses the game instead of starting a stick.
    await touchStartLogical(page, cdp, [{ x: 1204, y: 122, id: 1 }]);
    s = await step(page, 16, 1);
    await touchEnd(cdp);
    s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(false);
    expect(s.input.right.active).toBe(false);
    expect(s.paused).toBe(true);
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { resume: () => boolean } }).__GAME_TEST__.resume();
    });
    s = await step(page, 16, 1);
    expect(s.paused).toBe(false);

    // Left zone floats inside its clamp: x=20,y=700 clamps to 156,636 (clear of the lower barricade).
    await touchStartLogical(page, cdp, [{ x: 20, y: 700, id: 1 }]);
    s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(true);
    expect(s.input.right.active).toBe(false);
    expect(s.input.left.baseX).toBe(156);
    expect(s.input.left.baseY).toBe(636);
    await touchEnd(cdp);
    s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(false);
    expect(s.input.left.baseX).toBe(156);
    expect(s.input.left.baseY).toBe(548);

    // Left zone at x=600 clamps baseX to 560.
    await touchStartLogical(page, cdp, [{ x: 600, y: 200, id: 1 }]);
    s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(true);
    expect(s.input.left.baseX).toBe(560);
    await touchEnd(cdp);
    await step(page, 16, 1);

    // Right zone at x=660 clamps baseX to 720.
    await touchStartLogical(page, cdp, [{ x: 660, y: 200, id: 1 }]);
    s = await step(page, 16, 1);
    expect(s.input.right.active).toBe(true);
    expect(s.input.left.active).toBe(false);
    expect(s.input.right.baseX).toBe(720);
    expect(s.input.right.baseY).toBe(200);
    await touchEnd(cdp);
    s = await step(page, 16, 1);
    expect(s.input.right.active).toBe(false);
    expect(s.input.right.baseX).toBe(1124);
    expect(s.input.right.baseY).toBe(548);
  });

  test('real two-finger touch moves and fires at the same time', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 202, true);
    const cdp = await newTouchSession(page);

    const shotsBefore = (await snap(page)).player.shotsFired;
    const leftStart = await toClient(page, 200, 520);
    const leftMove = await toClient(page, 260, 520);
    const rightStart = await toClient(page, 1000, 520);
    const rightMove = await toClient(page, 1000, 460);
    await dispatchTouch(cdp, 'touchStart', [
      { ...leftStart, id: 1 },
      { ...rightStart, id: 2 },
    ]);
    let s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(true);
    expect(s.input.right.active).toBe(true);
    expect(s.input.left.pointerId).not.toBe(s.input.right.pointerId);
    expect(s.input.left.forceX).toBe(0);
    expect(s.input.right.forceY).toBe(0);

    await dispatchTouch(cdp, 'touchMove', [
      { ...leftMove, id: 1 },
      { ...rightMove, id: 2 },
    ]);
    s = await step(page, 16, 1);
    expect(s.input.left.forceX).toBeGreaterThan(0.95);
    expect(Math.abs(s.input.left.forceY)).toBeLessThan(0.05);
    expect(s.input.right.forceY).toBeLessThan(-0.95);
    expect(Math.abs(s.input.right.forceX)).toBeLessThan(0.05);

    const startX = s.player.x;
    const startY = s.player.y;
    s = await step(page, 16, 30); // 480 ms
    expect(s.player.x).toBeGreaterThan(startX + 80);
    expect(Math.abs(s.player.y - startY)).toBeLessThan(8);
    expect(s.player.facing).toBe('up');
    expect(s.player.anim).toBe('hero_run_up');
    expect(s.player.firing).toBe(true);
    expect(s.player.shotsFired - shotsBefore).toBeGreaterThanOrEqual(3);
    expect(s.bullets.activeCount).toBeGreaterThan(0);
    expect(s.bullets.activeCount).toBeLessThanOrEqual(50);
    for (const bullet of s.bullets.items) {
      expect(bullet.vy).toBeLessThan(-700);
      expect(Math.abs(bullet.vx)).toBeLessThan(1);
      expect(bullet.scale).toBeGreaterThanOrEqual(1.5);
      expect(bullet.glowScale).toBeGreaterThan(bullet.scale);
      expect(bullet.glowVisible).toBe(true);
    }
    expect(s.errors).toEqual([]);

    await touchEnd(cdp);
    s = await step(page, 16, 1);
    expect(s.input.left.active).toBe(false);
    expect(s.input.right.active).toBe(false);
    expect(s.player.firing).toBe(false);
  });

  test('HUD pause overlay buttons work with touch', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 203, true);
    await tapLogical(page, 1204, 122);
    let s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    await tapLogical(page, 640, 396);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(false);
    await command(page, 'hold_waves', { held: true });
    s = await snap(page);
    expect(s.errors).toEqual([]);
  });
});
