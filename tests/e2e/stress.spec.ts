import { test, expect } from './fixtures';
import {
  command,
  newTouchSession,
  saveShot,
  snap,
  startManual,
  step,
  touchEnd,
  touchMoveLogical,
  touchStartLogical,
  waitForGame,
} from './helpers';

const COUNTER_ZONE = { left: 398, top: 46, right: 818, bottom: 234 };

function inCounterZone(zombie: { x: number; y: number }): boolean {
  return (
    zombie.x > COUNTER_ZONE.left &&
    zombie.x < COUNTER_ZONE.right &&
    zombie.y > COUNTER_ZONE.top &&
    zombie.y < COUNTER_ZONE.bottom
  );
}

async function hudStatusText(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => {
    const bridge = (window as unknown as {
      __GAME_TEST__: { game: { scene: { keys: Record<string, { statusText?: { text: string } }> } } };
    }).__GAME_TEST__;
    return bridge.game.scene.keys.HUDScene?.statusText?.text ?? '';
  });
}

test.describe('stress scene', () => {
  test('25 zombies chase and fire stays inside the 50-bullet pool without errors', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 909, true);
    await command(page, 'force_wave', { wave: 5 });
    await command(page, 'hold_waves', { held: true });

    const count = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { spawnStress: (n: number) => number } }).__GAME_TEST__.spawnStress(25);
    });
    expect(count).toBe(25);
    let s = await step(page, 16, 8);
    expect(s.activeZombieCount).toBe(25);
    expect(s.bullets.poolSize).toBe(50);
    expect(s.remaining).toBe(25);
    expect(s.zombies.filter(inCounterZone)).toEqual([]);
    expect(await hudStatusText(page)).toBe('Wave 5 · 25 left');
    expect(s.errors).toEqual([]);
    await saveShot(page, '07_stress_25_zombies.png');

    // Hold the right stick up-right and fire for 960 ms while all 25 chase.
    const cdp = await newTouchSession(page);
    await touchStartLogical(page, cdp, [{ x: 1000, y: 520, id: 1 }]);
    await touchMoveLogical(page, cdp, [{ x: 1060, y: 460, id: 1 }]);
    const shotsBefore = (await snap(page)).player.shotsFired;
    const wallStart = Date.now();
    s = await step(page, 16, 60);
    const wallElapsed = Date.now() - wallStart;
    await touchEnd(cdp);
    s = await step(page, 16, 1);

    expect(s.errors).toEqual([]);
    expect(s.bullets.poolSize).toBe(50);
    expect(s.bullets.activeCount).toBeLessThanOrEqual(50);
    expect(s.player.shotsFired - shotsBefore).toBeGreaterThanOrEqual(4);
    expect(s.activeZombieCount).toBeLessThanOrEqual(25);
    expect(s.activeZombieCount + s.zombies.filter((z) => z.state === 'die').length).toBeLessThanOrEqual(25);
    expect(s.remaining).toBe(s.activeZombieCount);
    expect(await hudStatusText(page)).toBe(`Wave 5 · ${s.remaining} left`);
    for (const zombie of s.zombies) {
      expect(Number.isFinite(zombie.x)).toBe(true);
      expect(Number.isFinite(zombie.y)).toBe(true);
      expect(zombie.x).toBeGreaterThanOrEqual(56);
      expect(zombie.x).toBeLessThanOrEqual(1224);
      expect(zombie.y).toBeGreaterThanOrEqual(74);
      expect(zombie.y).toBeLessThanOrEqual(652);
      expect(inCounterZone(zombie)).toBe(false);
    }
    expect(Number.isFinite(s.player.x)).toBe(true);
    expect(Number.isFinite(s.player.y)).toBe(true);
    expect(wallElapsed).toBeLessThan(30_000);
    expect(s.ready).toBe(true);
  });

  test('zombies route around the counter and cloche without entering the fixture zone', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 910, true);
    await command(page, 'force_wave', { wave: 1 });
    await command(page, 'hold_waves', { held: true });
    await command(page, 'teleport_player', { x: 300, y: 150 });
    await command(page, 'spawn_zombie', { x: 640, y: 300, speed: 140, hp: 500 });

    let s = await snap(page);
    expect(s.zombies).toHaveLength(1);
    for (let i = 0; i < 12; i += 1) {
      s = await step(page, 16, 10);
      expect(s.zombies.filter(inCounterZone)).toEqual([]);
    }
    expect(s.zombies[0].x).toBeLessThan(COUNTER_ZONE.left);
    expect(s.errors).toEqual([]);
  });
});
