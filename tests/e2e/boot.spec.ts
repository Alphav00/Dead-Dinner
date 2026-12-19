import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { saveShot, snap, waitForGame } from './helpers';

test.describe('boot, kit and HUD layout', () => {
  test('boots with zero errors and loads every kit atlas and frame', async ({ page }) => {
    await waitForGame(page);
    const s = await snap(page);

    expect(s.ready).toBe(true);
    expect(s.errors).toEqual([]);
    expect(s.assets).not.toBeNull();
    expect(s.assets!.manifestLoaded).toBe(true);
    expect(s.assets!.atlasesExpected).toBe(8);
    expect(s.assets!.atlasesLoaded).toBe(8);
    expect(s.assets!.framesBySheet).toEqual({
      hero: 76,
      zombie_basic: 86,
      zombie_runner: 86,
      tiles: 23,
      props: 11,
      barricades: 6,
      fx: 42,
      ui: 20,
    });
    expect(s.assets!.loadErrors).toEqual([]);
    expect(s.assets!.animationsCreated).toBe(59);
    expect(s.assets!.fxAnimationsCreated).toBe(9);
    expect(s.fonts).toEqual({ bangers: true, nunito: true });
    expect(s.scenes).toEqual({ boot: false, game: true, hud: true, gameOver: false });
    expect(['webgl', 'canvas']).toContain(s.renderer);
    expect(s.player.x).toBe(640);
    expect(s.player.y).toBe(388);
    expect(s.hp).toBe(100);
    expect(s.maxHp).toBe(100);
    expect(s.credits).toBe(0);
    expect(s.bullets.poolSize).toBe(50);
    expect(s.wave).toBe(0);
    expect(s.wavePhase).toBe('initial');
    expect(s.barricades).toEqual([]);
    expect(s.zombies).toEqual([]);

    // Every runtime texture is one of the 8 kit atlases with all frames present.
    const textures = await page.evaluate(() => {
      const bridge = (window as unknown as { __GAME_TEST__: { game: any } }).__GAME_TEST__;
      const list = Object.keys(bridge.game.textures.list).filter((key) => !key.startsWith('__'));
      return list
        .map((key) => ({ key, frames: bridge.game.textures.get(key).getFrameNames().length }))
        .filter((entry) => entry.frames > 0)
        .sort((a, b) => a.key.localeCompare(b.key));
    });
    expect(textures).toEqual([
      { key: 'barricades', frames: 6 },
      { key: 'fx', frames: 42 },
      { key: 'hero', frames: 76 },
      { key: 'props', frames: 11 },
      { key: 'tiles', frames: 23 },
      { key: 'ui', frames: 20 },
      { key: 'zombie_basic', frames: 86 },
      { key: 'zombie_runner', frames: 86 },
    ]);

    // Logo placeholder textures are gone: no old procedural keys exist.
    const legacy = await page.evaluate(() => {
      const bridge = (window as unknown as { __GAME_TEST__: { game: any } }).__GAME_TEST__;
      return Object.keys(bridge.game.textures.list).filter((key) =>
        ['joystick_base', 'joystick_thumb', 'hud_health_bg', 'hud_health_fill', 'hud_credits', 'spawn_marker', 'rect_counter', 'rect_table'].includes(key),
      );
    });
    expect(legacy).toEqual([]);

    const rect = await page.evaluate(() => {
      const bridge = (window as unknown as { __GAME_TEST__: { canvasRect: () => any } }).__GAME_TEST__;
      return bridge.canvasRect();
    });
    expect(rect.canvasWidth).toBe(1280);
    expect(rect.canvasHeight).toBe(720);
    expect(rect.width).toBeCloseTo(1280, 0);
    expect(rect.height).toBeCloseTo(720, 0);
    await expect(page.locator('#boot-overlay')).toBeHidden();
  });

  test('HUD layout fits 1280x720 and a 20:9 phone safe area with 96px touch targets', async ({ page }) => {
    await waitForGame(page);
    const s = await snap(page);
    const L = s.layout;

    const rects = [L.health.frame, L.credits, L.waveBanner, L.pause.hit, L.boardUp];
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(1280);
      expect(r.y + r.h).toBeLessThanOrEqual(720);
    }
    // Touch targets are at least 96x96 logical pixels.
    expect(L.pause.hit.w).toBeGreaterThanOrEqual(96);
    expect(L.pause.hit.h).toBeGreaterThanOrEqual(96);
    expect(L.boardUp.w).toBeGreaterThanOrEqual(96);
    expect(L.boardUp.h).toBeGreaterThanOrEqual(96);
    expect(L.pauseOverlay.resume.w).toBeGreaterThanOrEqual(96);
    expect(L.pauseOverlay.resume.h).toBeGreaterThanOrEqual(96);
    expect(L.pauseOverlay.restart.w).toBeGreaterThanOrEqual(96);
    expect(L.pauseOverlay.restart.h).toBeGreaterThanOrEqual(96);
    // RESUME is the larger primary action; RESTART is a smaller secondary button.
    expect(L.pauseOverlay.resume.w).toBeGreaterThan(L.pauseOverlay.restart.w);
    expect(L.pauseOverlay.resume.h).toBeGreaterThan(L.pauseOverlay.restart.h);
    expect(L.joysticks.baseSize).toBe(160);
    expect(L.joysticks.left.x - L.joysticks.baseSize / 2).toBeGreaterThanOrEqual(0);
    expect(L.joysticks.left.y + L.joysticks.baseSize / 2).toBeLessThanOrEqual(720);
    expect(L.joysticks.right.x + L.joysticks.baseSize / 2).toBeLessThanOrEqual(1280);
    expect(L.joysticks.right.y + L.joysticks.baseSize / 2).toBeLessThanOrEqual(720);
    // Resting joystick rings clear the 64px side barricades and the bottom wall.
    expect(L.joysticks.left.x - L.joysticks.baseSize / 2).toBeGreaterThan(64);
    expect(L.joysticks.right.x + L.joysticks.baseSize / 2).toBeLessThan(1280 - 64);
    expect(L.joysticks.left.y + L.joysticks.baseSize / 2).toBeLessThan(656);
    expect(L.joysticks.right.y + L.joysticks.baseSize / 2).toBeLessThan(656);
    expect(L.health.frame.x + L.health.frame.w).toBeLessThan(L.credits.x);
    expect(L.boardUp.x + L.boardUp.w).toBeLessThanOrEqual(1280);

    // 20:9 landscape phone: canvas letterboxes inside the safe area without cropping.
    await page.setViewportSize({ width: 915, height: 412 });
    await page.waitForTimeout(200);
    const rect = await page.evaluate(() => {
      const bridge = (window as unknown as { __GAME_TEST__: { canvasRect: () => any } }).__GAME_TEST__;
      return bridge.canvasRect();
    });
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.y).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(915.5);
    expect(rect.y + rect.height).toBeLessThanOrEqual(412.5);
    expect(rect.width / rect.height).toBeCloseTo(16 / 9, 2);
    expect(rect.height).toBeCloseTo(412, 0);
    // The canvas is centered in the 20:9 viewport (equal letterbox bars).
    expect(Math.abs(rect.x - (915 - rect.width) / 2)).toBeLessThan(2);
    expect(Math.abs(915 - (rect.x + rect.width) - rect.x)).toBeLessThan(2);
    expect(rect.canvasWidth).toBe(1280);
    expect(rect.canvasHeight).toBe(720);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(915);
    expect(overflow.scrollHeight).toBeLessThanOrEqual(412);
    await saveShot(page, '08_phone_20x9.png');
  });

  test('shows touch-only hints on touch screens and keyboard hints on desktop', async ({ page, browser }) => {
    const readHud = async (target: Page) =>
      target.evaluate(() => {
        const bridge = (window as unknown as {
          __GAME_TEST__: {
            game: any;
            setCredits: (n: number) => void;
            teleportPlayer: (x: number, y: number) => void;
            step: (delta: number, steps: number) => unknown;
            gameOver: () => void;
          };
        }).__GAME_TEST__;
        bridge.setCredits(1000);
        bridge.teleportPlayer(90, 200);
        bridge.step(16, 2);
        const hud = bridge.game.scene.keys.HUDScene;
        const texts = (hud.children?.list ?? []).filter((child) => child.type === 'Text').map((child) => child.text);
        const creditText = (hud.children?.list ?? []).find(
          (child) => child.type === 'Text' && child.text === '1000',
        );
        bridge.gameOver();
        bridge.step(16, 82);
        bridge.step(16, 2);
        const over = bridge.game.scene.keys.GameOverScene;
        const overTexts = (over.children?.list ?? []).filter((child) => child.type === 'Text').map((child) => child.text);
        return {
          status: texts.find((text) => text.includes('Board up')) ?? null,
          allHud: texts,
          creditText: creditText
            ? { fontFamily: creditText.style.fontFamily, fontSize: creditText.style.fontSize, color: creditText.style.color }
            : null,
          overTexts,
        };
      });

    await waitForGame(page);
    const touch = await readHud(page);
    expect(touch.status).toBe('Board up now! Tap BOARD UP');
    expect(touch.allHud.join(' ')).not.toMatch(/press B/i);
    expect(touch.creditText?.fontFamily).toContain('Nunito');
    expect(touch.creditText?.fontSize).toBe('30px');
    expect(touch.creditText?.color.toLowerCase()).toBe('#2a1b3d');
    expect(touch.overTexts).toContain('Tap RETRY to play again');
    expect(touch.overTexts.join(' ')).not.toMatch(/press Enter/i);

    const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: false });
    const desktopPage = await desktop.newPage();
    await desktopPage.goto(`${new URL(page.url()).origin}/`);
    await desktopPage.waitForFunction(
      () => Boolean((window as unknown as { __GAME_TEST__?: { snapshot: () => { ready: boolean } } }).__GAME_TEST__?.snapshot().ready),
      undefined,
      { timeout: 30_000 },
    );
    const keyboard = await readHud(desktopPage);
    expect(keyboard.status).toBe('Board up now! Tap BOARD UP or press B');
    expect(keyboard.overTexts).toContain('Tap RETRY or press Enter');
    await desktop.close();
  });
});
