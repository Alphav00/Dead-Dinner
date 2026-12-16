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

test.describe('fixed-step screenshots', () => {
  test('captures the diner, HUD, wave, Board Up, barricades, pause and game over', async ({ page }) => {
    await waitForGame(page);

    // 01: ready HUD.
    await startManual(page, 1001, true);
    await step(page, 16, 4);
    await saveShot(page, '01_ready_hud.png');

    // 02: wave 3 with a barricade, zombies, bullets and both sticks held.
    await startManual(page, 1002, true);
    await command(page, 'set_credits', { credits: 600 });
    await command(page, 'teleport_player', { x: 90, y: 200 });
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    await command(page, 'teleport_player', { x: 640, y: 388 });
    await command(page, 'force_wave', { wave: 3 });
    await command(page, 'hold_waves', { held: true });
    const spawns: Array<[number, number, string]> = [
      [420, 300, 'basic'],
      [860, 330, 'runner'],
      [760, 520, 'basic'],
      [300, 480, 'runner'],
      [980, 500, 'basic'],
    ];
    for (const [x, y, kind] of spawns) {
      await page.evaluate(
        ({ px, py, pkind }) => {
          (window as unknown as {
            __GAME_TEST__: { spawnZombie: (o: Record<string, unknown>) => number };
          }).__GAME_TEST__.spawnZombie({ x: px, y: py, kind: pkind });
        },
        { px: x, py: y, pkind: kind },
      );
    }
    await step(page, 16, 2);
    const cdp = await newTouchSession(page);
    await touchStartLogical(page, cdp, [
      { x: 200, y: 560, id: 1 },
      { x: 1000, y: 560, id: 2 },
    ]);
    await touchMoveLogical(page, cdp, [
      { x: 240, y: 540, id: 1 },
      { x: 1060, y: 500, id: 2 },
    ]);
    let s = await step(page, 16, 14);
    expect(s.player.firing).toBe(true);
    expect(s.bullets.activeCount).toBeGreaterThan(0);
    await saveShot(page, '02_gameplay_wave3.png');
    await touchEnd(cdp);
    await step(page, 16, 1);

    // 03: Board Up prompt near the top-left entry.
    await startManual(page, 1003, true);
    await command(page, 'set_credits', { credits: 600 });
    await command(page, 'teleport_player', { x: 90, y: 200 });
    s = await step(page, 16, 2);
    expect(s.field.canBoardUp).toBe(true);
    await saveShot(page, '03_board_up_prompt.png');

    // 04: barricade states (intact, cracked, nearly broken).
    await startManual(page, 1004, true);
    await command(page, 'set_credits', { credits: 3000 });
    const entries: Array<[number, number, number]> = [
      [90, 200, 0],
      [1190, 200, 1],
      [90, 620, 2],
      [1190, 620, 3],
    ];
    for (const [x, y, index] of entries) {
      await command(page, 'teleport_player', { x, y });
      await page.evaluate((spawnIndex) => {
        (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp(spawnIndex);
      }, index);
    }
    await command(page, 'hit_barricade', { spawnIndex: 1, hits: 2 });
    await command(page, 'hit_barricade', { spawnIndex: 2, hits: 4 });
    await command(page, 'teleport_player', { x: 640, y: 388 });
    s = await step(page, 16, 2);
    expect(s.barricades.map((b) => b.stage).sort()).toEqual([1, 1, 2, 3]);
    await saveShot(page, '04_barricade_states.png');

    // 05: pause overlay.
    await startManual(page, 1005, true);
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { spawnStress: (n: number) => number } }).__GAME_TEST__.spawnStress(5);
    });
    await step(page, 16, 4);
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { pause: () => boolean } }).__GAME_TEST__.pause();
    });
    s = await step(page, 16, 1);
    expect(s.paused).toBe(true);
    await saveShot(page, '05_pause_overlay.png');

    // 06: game over screen.
    await startManual(page, 1006, true);
    await command(page, 'force_wave', { wave: 2 });
    await command(page, 'hold_waves', { held: true });
    await command(page, 'set_credits', { credits: 700 });
    s = await snap(page);
    expect(s.credits).toBe(700);
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { spawnStress: (n: number) => number } }).__GAME_TEST__.spawnStress(4);
    });
    await step(page, 16, 4);
    await command(page, 'game_over');
    s = await snap(page);
    expect(s.credits).toBe(700);
    await step(page, 16, 70);
    s = await step(page, 16, 2);
    expect(s.scenes.gameOver).toBe(true);
    const overInfo = await page.evaluate(() => {
      const bridge = (window as unknown as { __GAME_TEST__: { game: any } }).__GAME_TEST__;
      const scene = bridge.game.scene.keys.GameOverScene;
      return {
        credits: scene?.credits,
        wave: scene?.wave,
        texts: scene?.children?.list?.filter((c: any) => c.type === 'Text').map((c: any) => c.text),
      };
    });
    expect(overInfo.credits).toBe(700);
    await saveShot(page, '06_game_over.png');
    expect(s.errors).toEqual([]);
  });
});
