import { test, expect } from './fixtures';
import { command, snap, startManual, step, waitForGame } from './helpers';

test.describe('Board Up rules in the scene', () => {
  test('gates on range, credits, between-wave timing, one per entry, and never refunds', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 303, true);

    let s = await snap(page);
    expect(s.phase).toBe('initial');
    expect(s.betweenWaves).toBe(true);
    expect(s.field.nearestSpawn).toBe(-1);
    expect(s.field.canBoardUp).toBe(false);
    expect(s.field.reason).toBe('too_far');
    expect(s.field.boardCost).toBe(500);

    let r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: false, reason: 'too_far' });

    // Near spawn 0 with no credits.
    await command(page, 'teleport_player', { x: 90, y: 200 });
    s = await snap(page);
    expect(s.field.nearestSpawn).toBe(0);
    expect(s.field.canBoardUp).toBe(false);
    expect(s.field.reason).toBe('not_enough_credits');
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: false, reason: 'not_enough_credits' });
    s = await snap(page);
    expect(s.credits).toBe(0);
    expect(s.barricades).toEqual([]);

    // Enough credits: build at spawn 0, pay exactly 500, 5 HP.
    await command(page, 'set_credits', { credits: 600 });
    s = await snap(page);
    expect(s.field.canBoardUp).toBe(true);
    expect(s.field.reason).toBe('ok');
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: true, spawnIndex: 0, credits: 100 });
    s = await snap(page);
    expect(s.credits).toBe(100);
    expect(s.barricades).toEqual([
      { spawnIndex: 0, side: 'left', hp: 5, maxHp: 5, stage: 1, frame: 'barricade_left_intact', x: 32, y: 224 },
    ]);

    // One per entry and no refund, whether implicit or explicit.
    await command(page, 'set_credits', { credits: 500 });
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: false, reason: 'already_boarded' });
    s = await snap(page);
    expect(s.credits).toBe(500);
    expect(s.barricades).toHaveLength(1);
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp(0);
    });
    expect(r).toEqual({ ok: false, reason: 'already_boarded' });
    s = await snap(page);
    expect(s.credits).toBe(500);
    expect(s.barricades).toHaveLength(1);

    // Step away: too far again.
    await command(page, 'teleport_player', { x: 640, y: 388 });
    s = await snap(page);
    expect(s.field.nearestSpawn).toBe(-1);
    expect(s.field.reason).toBe('too_far');

    // Spawn 1 (top-right window) builds the right barricade.
    await command(page, 'teleport_player', { x: 1190, y: 200 });
    s = await snap(page);
    expect(s.field.nearestSpawn).toBe(1);
    expect(s.field.canBoardUp).toBe(true);
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: true, spawnIndex: 1, credits: 0 });
    s = await snap(page);
    expect(s.credits).toBe(0);
    expect(s.barricades.map((b) => b.spawnIndex).sort()).toEqual([0, 1]);
    expect(s.barricades.find((b) => b.spawnIndex === 1)).toEqual({
      spawnIndex: 1,
      side: 'right',
      hp: 5,
      maxHp: 5,
      stage: 1,
      frame: 'barricade_right_intact',
      x: 1248,
      y: 224,
    });

    // Active wave blocks building, even with credits and range.
    await command(page, 'set_credits', { credits: 1000 });
    await command(page, 'force_wave', { wave: 1 });
    await command(page, 'teleport_player', { x: 90, y: 620 });
    s = await snap(page);
    expect(s.waveActive).toBe(true);
    expect(s.betweenWaves).toBe(false);
    expect(s.field.canBoardUp).toBe(false);
    expect(s.field.reason).toBe('not_between_waves');
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: false, reason: 'not_between_waves' });
    s = await snap(page);
    expect(s.credits).toBe(1000);
    expect(s.barricades).toHaveLength(2);

    // Paused blocks building.
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { pause: () => boolean } }).__GAME_TEST__.pause();
    });
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: false, reason: 'paused' });
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { resume: () => boolean } }).__GAME_TEST__.resume();
    });

    // Game over blocks building.
    await command(page, 'game_over');
    r = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(r).toEqual({ ok: false, reason: 'game_over' });
    s = await snap(page);
    expect(s.gameOver).toBe(true);
  });

  test('a zombie within 120px walks to the barricade and starts attacking', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 404, true);
    await command(page, 'set_credits', { credits: 500 });
    await command(page, 'teleport_player', { x: 90, y: 200 });
    const built = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(built).toEqual({ ok: true, spawnIndex: 0, credits: 0 });

    // Spawn 96px away: inside detect range (120) but outside attack range (40).
    const walkerId = await page.evaluate(() => {
      return (window as unknown as {
        __GAME_TEST__: { spawnZombie: (o: Record<string, unknown>) => number };
      }).__GAME_TEST__.spawnZombie({ x: 160, y: 200, kind: 'basic', spawnIndex: 0 });
    });
    expect(walkerId).toBeGreaterThan(0);
    let s = await step(page, 16, 30); // 480 ms at 108 px/s -> ~52 px
    let walker = s.zombies.find((z) => z.id === walkerId)!;
    expect(walker.targetBarricade).toBe(0);
    expect(walker.x).toBeLessThan(120);
    expect(walker.x).toBeGreaterThan(96);
    expect(walker.state).toBe('move');
    expect(walker.anim).toBe('zombie_basic_walk_left');
    expect(s.barricades[0].hp).toBe(5);

    // A few more frames bring it inside attack range; it switches to attack energy.
    s = await step(page, 16, 10);
    walker = s.zombies.find((z) => z.id === walkerId)!;
    expect(walker.state).toBe('attack');
    expect(walker.anim).toBe('zombie_basic_attack_left');
    expect(s.barricades[0].hp).toBe(4);
    expect(s.errors).toEqual([]);
  });

  test('zombie attacks break a barricade through intact, cracked, nearly broken, then gone', async ({ page }) => {
    await waitForGame(page);
    await startManual(page, 405, true);
    await command(page, 'set_credits', { credits: 500 });
    await command(page, 'teleport_player', { x: 90, y: 200 });
    const built = await page.evaluate(() => {
      return (window as unknown as { __GAME_TEST__: { boardUp: (i?: number) => unknown } }).__GAME_TEST__.boardUp();
    });
    expect(built).toEqual({ ok: true, spawnIndex: 0, credits: 0 });

    // Spawn a basic zombie already inside attack range of the entry.
    const attackerId = await page.evaluate(() => {
      return (window as unknown as {
        __GAME_TEST__: { spawnZombie: (o: Record<string, unknown>) => number };
      }).__GAME_TEST__.spawnZombie({ x: 90, y: 200, kind: 'basic', spawnIndex: 0, speed: 0 });
    });
    expect(attackerId).toBeGreaterThan(0);

    let s = await step(page, 16, 1);
    let attacker = s.zombies.find((z) => z.id === attackerId)!;
    expect(attacker.state).toBe('attack');
    expect(attacker.anim).toBe('zombie_basic_attack_left');
    expect(attacker.targetBarricade).toBe(0);
    expect(s.barricades[0]).toMatchObject({ hp: 4, stage: 1, frame: 'barricade_left_intact' });

    // Attack cooldown holds for 1000 ms.
    s = await step(page, 16, 10);
    expect(s.barricades[0].hp).toBe(4);
    s = await step(page, 16, 60);
    expect(s.barricades[0]).toMatchObject({ hp: 3, stage: 2, frame: 'barricade_left_cracked' });
    s = await step(page, 16, 63);
    expect(s.barricades[0]).toMatchObject({ hp: 2, stage: 2, frame: 'barricade_left_cracked' });
    s = await step(page, 16, 63);
    expect(s.barricades[0]).toMatchObject({ hp: 1, stage: 3, frame: 'barricade_left_nearly_broken' });
    s = await step(page, 16, 63);
    expect(s.barricades).toEqual([]);
    attacker = s.zombies.find((z) => z.id === attackerId)!;
    expect(attacker.targetBarricade).toBeNull();
    expect(s.errors).toEqual([]);
  });
});
