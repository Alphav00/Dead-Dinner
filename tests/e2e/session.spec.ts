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

test.describe('pause, game over and restart', () => {
  test('pause freezes timers, zombies, input and animations; resume continues', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 505, false);
    await command(page, 'force_wave', { wave: 1 });
    let s = await step(page, 16, 40);
    expect(s.waveActive).toBe(true);
    expect(s.activeZombieCount).toBeGreaterThan(0);
    expect(s.spawned).toBe(1);

    // Pause with a real tap on the HUD pause button.
    await tapLogical(page, 1204, 122);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    expect(s.phase).toBe('paused');
    expect(s.scenes.hud).toBe(true);
    expect(s.errors).toEqual([]);

    const frozen = {
      elapsedMs: s.elapsedMs,
      zombies: JSON.stringify(s.zombies.map((z) => ({ x: z.x, y: z.y, state: z.state, anim: z.anim }))),
      playerX: s.player.x,
      playerY: s.player.y,
      spawned: s.spawned,
      spawnTimer: s.spawnTimer,
      bullets: s.bullets.activeCount,
    };

    s = await step(page, 16, 120); // 1920 ms paused
    expect(s.paused).toBe(true);
    expect(s.elapsedMs).toBe(frozen.elapsedMs);
    expect(JSON.stringify(s.zombies.map((z) => ({ x: z.x, y: z.y, state: z.state, anim: z.anim })))).toBe(frozen.zombies);
    expect(s.player.x).toBe(frozen.playerX);
    expect(s.player.y).toBe(frozen.playerY);
    expect(s.spawned).toBe(frozen.spawned);
    expect(s.spawnTimer).toBe(frozen.spawnTimer);
    expect(s.bullets.activeCount).toBe(frozen.bullets);

    // Stick input is ignored while paused.
    const cdp = await newTouchSession(page);
    await touchStartLogical(page, cdp, [{ x: 200, y: 520, id: 1 }]);
    await touchMoveLogical(page, cdp, [{ x: 260, y: 520, id: 1 }]);
    s = await step(page, 16, 10);
    expect(s.input.left.active).toBe(false);
    expect(s.player.x).toBe(frozen.playerX);
    expect(s.player.y).toBe(frozen.playerY);
    await touchEnd(cdp);
    await step(page, 16, 1);

    // Resume with the overlay RESUME button.
    await tapLogical(page, 640, 396);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(false);
    expect(s.phase).toBe('active');
    s = await step(page, 16, 20);
    expect(s.elapsedMs).toBeGreaterThan(frozen.elapsedMs + 300);
    expect(s.activeZombieCount).toBeGreaterThan(0);
    expect(s.errors).toEqual([]);
  });

  test('pause overlay restart resets every field and leaves no duplicate listeners', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 606, true);
    await command(page, 'set_credits', { credits: 500 });
    await command(page, 'teleport_player', { x: 90, y: 200 });
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { spawnStress: (n: number) => number } }).__GAME_TEST__.spawnStress(4);
    });
    let s = await step(page, 16, 10);
    expect(s.barricades).toHaveLength(1);
    expect(s.credits).toBe(0);
    expect(s.activeZombieCount).toBe(4);

    // Pause: RESTART is a secondary danger button and needs a second tap to confirm.
    const pauseTexts = (): Promise<string[]> =>
      page.evaluate(() => {
        const bridge = (window as unknown as { __GAME_TEST__: { game: any } }).__GAME_TEST__;
        const hud = bridge.game.scene.keys.HUDScene;
        const collect = (children: any[]): string[] =>
          children.flatMap((child) => {
            if (child.type === 'Text' && typeof child.text === 'string') return [child.text];
            if (child.list) return collect(child.list);
            return [];
          });
        return collect(hud.children?.list ?? []);
      });

    await tapLogical(page, 1204, 122);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    let texts = await pauseTexts();
    expect(texts).toContain('RESUME');
    expect(texts).toContain('RESTART');
    // First RESTART tap arms confirmation; it does not reset the run.
    await tapLogical(page, 640, 512);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    expect(s.ready).toBe(true);
    expect(s.barricades).toHaveLength(1);
    expect(s.activeZombieCount).toBe(4);
    texts = await pauseTexts();
    expect(texts).toContain('KEEP PLAYING');
    expect(texts).toContain('YES, RESTART');
    expect(texts).toContain('Restart this run? Progress will be lost.');
    // Tapping KEEP PLAYING resumes without losing progress.
    await tapLogical(page, 640, 396);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(false);
    expect(s.barricades).toHaveLength(1);
    expect(s.activeZombieCount).toBe(4);
    expect(s.credits).toBe(0);

    // Pause again, arm RESTART, then confirm with a second tap.
    await tapLogical(page, 1204, 122);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    await tapLogical(page, 640, 512);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    await tapLogical(page, 640, 512);
    s = await step(page, 16, 4);
    expect(s.ready).toBe(true);
    expect(s.paused).toBe(false);
    expect(s.gameOver).toBe(false);
    expect(s.elapsedMs).toBeLessThan(200);
    expect(s.hp).toBe(100);
    expect(s.credits).toBe(0);
    expect(s.barricades).toEqual([]);
    expect(s.zombies).toEqual([]);
    expect(s.activeZombieCount).toBe(0);
    expect(s.bullets.activeCount).toBe(0);
    expect(s.wave).toBe(0);
    expect(s.phase).toBe('initial');
    expect(s.player.x).toBe(640);
    expect(s.player.y).toBe(388);
    expect(s.player.shotsFired).toBe(0);
    expect(s.input.left.active).toBe(false);
    expect(s.input.right.active).toBe(false);
    expect(s.scenes.hud).toBe(true);
    expect(s.scenes.game).toBe(true);
    expect(s.errors).toEqual([]);

    // Repeated pause/resume cycles with real taps.
    for (let i = 0; i < 3; i += 1) {
      await tapLogical(page, 1204, 122);
      s = await step(page, 16, 1);
      expect(s.paused).toBe(true);
      await tapLogical(page, 640, 396);
      s = await step(page, 16, 1);
      expect(s.paused).toBe(false);
    }
    // One tap pauses once; a duplicated listener would toggle twice.
    await tapLogical(page, 1204, 122);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    await tapLogical(page, 640, 396);
    s = await step(page, 16, 1);
    expect(s.paused).toBe(false);

    // Firing cadence is not duplicated after restarts: exactly 5 shots in 1024 ms.
    await command(page, 'hold_waves', { held: true });
    await step(page, 16, 2);
    const before = await snap(page);
    const shotsBefore = before.player.shotsFired;
    const cdp = await newTouchSession(page);
    await touchStartLogical(page, cdp, [{ x: 1000, y: 520, id: 1 }]);
    await touchMoveLogical(page, cdp, [{ x: 1000, y: 460, id: 1 }]);
    s = await step(page, 16, 64); // 1024 ms
    expect(s.player.shotsFired - shotsBefore).toBe(5);
    await touchEnd(cdp);
    await step(page, 16, 1);

    // Wave spawns are not duplicated after restarts: wave 1 spawns 2 zombies in 2240 ms.
    await command(page, 'force_wave', { wave: 1 });
    s = await step(page, 16, 140);
    expect(s.wave).toBe(1);
    expect(s.total).toBe(7);
    expect(s.spawned).toBe(2);
    expect(s.zombies.filter((z) => z.state !== 'die')).toHaveLength(2);
    expect(s.errors).toEqual([]);
  });

  test('game over plays the down pose, shows GameOverScene and retry starts clean', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 707, true);
    await command(page, 'set_credits', { credits: 300 });
    await command(page, 'spawn_zombie', { x: 300, y: 300, kind: 'basic' });
    await step(page, 16, 5);

    await command(page, 'game_over');
    let s = await snap(page);
    expect(s.gameOver).toBe(true);
    expect(s.phase).toBe('gameOver');
    expect(s.hp).toBe(0);
    expect(s.player.dead).toBe(true);
    expect(s.player.anim).toBe('hero_down');
    s = await step(page, 16, 40); // 640 ms
    expect(s.gameOver).toBe(true);
    expect(s.scenes.gameOver).toBe(false);
    s = await step(page, 16, 42); // > 1100 ms since death, plus one frame for the scene switch
    s = await step(page, 16, 2);
    expect(s.ready).toBe(false);
    expect(s.scenes.gameOver).toBe(true);
    expect(s.scenes.hud).toBe(false);
    expect(s.scenes.game).toBe(false);

    // Tap RETRY on GameOverScene.
    await tapLogical(page, 640, 484);
    s = await step(page, 16, 4);
    expect(s.ready).toBe(true);
    expect(s.gameOver).toBe(false);
    expect(s.paused).toBe(false);
    expect(s.hp).toBe(100);
    expect(s.credits).toBe(0);
    expect(s.wave).toBe(0);
    expect(s.phase).toBe('initial');
    expect(s.zombies).toEqual([]);
    expect(s.barricades).toEqual([]);
    expect(s.elapsedMs).toBeLessThan(200);
    expect(s.player.x).toBe(640);
    expect(s.player.y).toBe(388);
    expect(s.scenes.gameOver).toBe(false);
    expect(s.scenes.hud).toBe(true);
    expect(s.scenes.game).toBe(true);

    // Keyboard retry path.
    await command(page, 'game_over');
    s = await step(page, 16, 82);
    s = await step(page, 16, 2);
    expect(s.scenes.gameOver).toBe(true);
    await page.keyboard.press('Enter');
    s = await step(page, 16, 4);
    expect(s.ready).toBe(true);
    expect(s.gameOver).toBe(false);
    expect(s.hp).toBe(100);
    expect(s.credits).toBe(0);
    expect(s.errors).toEqual([]);
  });
});
