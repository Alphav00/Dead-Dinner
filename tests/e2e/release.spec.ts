import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from './fixtures';

test.describe('release build', () => {
  test('ships without the test bridge and boots cleanly', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await page.goto('/');
    await expect(page.locator('#boot-overlay')).toBeHidden({ timeout: 30_000 });
    await expect(page.locator('#game-container canvas')).toBeVisible();
    await page.waitForTimeout(800);

    const bridgeType = await page.evaluate(() => typeof (window as unknown as { __GAME_TEST__?: unknown }).__GAME_TEST__);
    expect(bridgeType).toBe('undefined');
    expect(requests.some((url) => url.includes('testBridge'))).toBe(false);

    const canvas = await page.evaluate(() => {
      const element = document.querySelector('canvas');
      return element ? { width: element.width, height: element.height } : null;
    });
    expect(canvas).toEqual({ width: 1280, height: 720 });

    // The built release bundle contains no bridge code or string.
    const assetsDir = path.resolve('dist/assets');
    const jsFiles = fs.readdirSync(assetsDir).filter((file) => file.endsWith('.js'));
    expect(jsFiles.length).toBeGreaterThan(0);
    for (const file of jsFiles) {
      const text = fs.readFileSync(path.join(assetsDir, file), 'utf8');
      for (const forbidden of [
        '__GAME_TEST__',
        'testBridge',
        'getTestSnapshot',
        'debugSpawnZombie',
        'debugSpawnStress',
        'debugForceWave',
        'debugHoldWaves',
        'debugTeleportPlayer',
        'debugHitBarricade',
        'debugResetBoard',
      ]) {
        expect(text).not.toContain(forbidden);
      }
    }
    expect(fs.existsSync(path.resolve('dist/assets'))).toBe(true);
    expect(fs.readdirSync(assetsDir).some((file) => file.toLowerCase().includes('testbridge'))).toBe(false);
  });
});
