import { test, expect } from './fixtures';
import {
  command,
  newTouchSession,
  snap,
  startManual,
  step,
  tapLogical,
  touchEnd,
  touchMoveLogical,
  touchStartLogical,
  waitForGame,
} from './helpers';

test.describe('audio', () => {
  test('unlocks on the first tap, decodes all 34 files, loops, pauses, and follows game state', async ({ page }) => {
    await waitForGame(page);
    let s = await snap(page);
    expect(s.audio.unlocked).toBe(false);
    expect(s.audio.decodedCount).toBe(0);
    expect(s.audio.loopsStarted).toBe(false);
    expect(s.audio.expectedCount).toBe(34);

    // First real tap on the playfield unlocks Web Audio.
    await tapLogical(page, 400, 300);
    await page.waitForFunction(
      () => {
        const bridge = (window as unknown as {
          __GAME_TEST__: { snapshot: () => { audio: { unlocked: boolean; decodedCount: number; loopsStarted: boolean } } };
        }).__GAME_TEST__;
        const audio = bridge.snapshot().audio;
        return audio.unlocked && audio.decodedCount === 34 && audio.loopsStarted;
      },
      undefined,
      { timeout: 15_000 },
    );
    s = await snap(page);
    expect(s.audio.unlocked).toBe(true);
    expect(s.audio.expectedCount).toBe(34);
    expect(s.audio.decodedCount).toBe(34);
    expect(s.audio.decodeErrors).toEqual([]);
    expect(s.audio.loopsStarted).toBe(true);
    expect(s.audio.ctxState).toBe('running');
    expect(s.audio.paused).toBe(false);
    expect(s.audio.baseGain).toBeCloseTo(0.55, 2);
    expect(s.audio.ambienceGain).toBeCloseTo(0.35, 2);
    expect(s.audio.chaseGain).toBe(0);
    expect(s.audio.lowHealthGain).toBe(0);
    expect(s.audio.gameOverStingCount).toBe(0);

    // Deterministic manual run: restarting keeps audio unlocked and restarts loops.
    await startManual(page, 808, true);
    s = await snap(page);
    expect(s.audio.unlocked).toBe(true);
    expect(s.audio.loopsStarted).toBe(true);
    expect(s.audio.baseGain).toBeCloseTo(0.55, 2);
    expect(s.audio.ambienceGain).toBeCloseTo(0.35, 2);
    expect(s.audio.chaseGain).toBe(0);
    expect(s.audio.lowHealthGain).toBe(0);

    // Active wave brings in the aligned chase layer.
    await command(page, 'force_wave', { wave: 1 });
    s = await snap(page);
    expect(s.audio.state.waveActive).toBe(true);
    expect(s.audio.chaseGain).toBeCloseTo(0.45, 2);
    expect(s.audio.baseGain).toBeCloseTo(0.55, 2);

    // Low health (<= 30%) brings in the low-health loop; healing fades it out.
    await command(page, 'set_hp', { hp: 25 });
    s = await snap(page);
    expect(s.audio.state.lowHealth).toBe(true);
    expect(s.audio.lowHealthGain).toBeCloseTo(0.55, 2);
    await command(page, 'set_hp', { hp: 80 });
    s = await snap(page);
    expect(s.audio.state.lowHealth).toBe(false);
    expect(s.audio.lowHealthGain).toBe(0);

    // Pause suspends the AudioContext; resume restores it.
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { pause: () => boolean } }).__GAME_TEST__.pause();
    });
    await page.waitForFunction(
      () => {
        const bridge = (window as unknown as { __GAME_TEST__: { snapshot: () => { audio: { ctxState: string } } } }).__GAME_TEST__;
        return bridge.snapshot().audio.ctxState === 'suspended';
      },
      undefined,
      { timeout: 5_000 },
    );
    s = await snap(page);
    expect(s.audio.paused).toBe(true);
    expect(s.audio.ctxState).toBe('suspended');
    await page.evaluate(() => {
      (window as unknown as { __GAME_TEST__: { resume: () => boolean } }).__GAME_TEST__.resume();
    });
    await page.waitForFunction(
      () => {
        const bridge = (window as unknown as { __GAME_TEST__: { snapshot: () => { audio: { ctxState: string } } } }).__GAME_TEST__;
        return bridge.snapshot().audio.ctxState === 'running';
      },
      undefined,
      { timeout: 5_000 },
    );
    s = await snap(page);
    expect(s.audio.paused).toBe(false);
    expect(s.audio.ctxState).toBe('running');

    // Game over: one sting, music layers fade to zero.
    await command(page, 'game_over');
    s = await snap(page);
    expect(s.audio.state.gameOver).toBe(true);
    expect(s.audio.gameOverStingCount).toBe(1);
    expect(s.audio.baseGain).toBe(0);
    expect(s.audio.chaseGain).toBe(0);
    expect(s.audio.ambienceGain).toBe(0);
    expect(s.audio.lowHealthGain).toBe(0);

    // Retry from GameOverScene restarts loops without replaying the sting.
    await step(page, 16, 82);
    await step(page, 16, 2);
    s = await snap(page);
    expect(s.scenes.gameOver).toBe(true);
    await tapLogical(page, 640, 484);
    s = await step(page, 16, 4);
    expect(s.ready).toBe(true);
    expect(s.audio.loopsStarted).toBe(true);
    expect(s.audio.baseGain).toBeCloseTo(0.55, 2);
    expect(s.audio.ambienceGain).toBeCloseTo(0.35, 2);
    expect(s.audio.chaseGain).toBe(0);
    expect(s.audio.lowHealthGain).toBe(0);
    expect(s.audio.gameOverStingCount).toBe(1);
    expect(s.audio.state.gameOver).toBe(false);

    // Gameplay SFX plays after the first tap (blaster via right stick).
    await command(page, 'hold_waves', { held: true });
    const cdp = await newTouchSession(page);
    await touchStartLogical(page, cdp, [{ x: 1000, y: 520, id: 1 }]);
    await touchMoveLogical(page, cdp, [{ x: 1000, y: 460, id: 1 }]);
    await step(page, 16, 5);
    await touchEnd(cdp);
    s = await step(page, 16, 1);
    expect(s.audio.sfxPlayedCount).toBeGreaterThan(0);
    expect(s.audio.lastSfx).not.toBeNull();
    expect(s.errors).toEqual([]);
  });
});
