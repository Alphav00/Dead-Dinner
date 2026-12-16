# Phone test report

Date: 2026-12-16

## Status

The UI fixes, the release performance change, and the remaining gameplay clarity fixes are implemented and checked. The gameplay clarity fixes are in the rebuilt debug and release APKs, and screenshot 10 was recaptured on the new release APK on isolated `emulator-5556`. The multi-minute soak, memory, frame and background-cycle measurements below were recorded on the prior release build and were not rerun for this pass.

- **Debug APK** (with test bridge): functional checks, first-tap audio unlock, Board Up gating, pause/resume, pointer latency and 10 background cycles passed on the isolated emulator.
- **Release APK** (production bundle, no bridge): cold/warm start, 10-minute soak, memory growth, 10 background cycles and crash/ANR scan passed on the isolated emulator. **Frame-rate gates still fail on this emulator** (software GPU plus heavy host CPU load); these numbers do not show real-phone performance.
- **Performance change:** the static diner world is baked once into a 1280×720 RenderTexture (about 330 images become one quad). A same-emulator A/B run showed summary mean FPS 28.83 with the bake vs. 26.23 without it (+9.9%) and janky frames 72.14% vs. 77.38%.
- The physical Pixel 10 (`10.0.0.133:33837`) is still unreachable from this machine.
- Audio was not recorded acoustically (emulator runs with `-no-audio`). Audio decoding, unlock and loop state were verified on the debug APK and in Chromium.
- Another process repeatedly launched `dev.lattice.crackpipe` on shared `emulator-5554` and stole focus during the first after-change benchmark. Final device runs therefore used an isolated AVD, `dead-dinner-test`, on `emulator-5556` (same Android 15 / 1080×2400 / `swiftshader_indirect` setup). The clean baseline benchmark was recorded earlier on `emulator-5554`. Host CPU load during the final emulator runs was 90–96% because another emulator and other jobs were running.

## Builds

| Build | Path | Size | Notes |
| --- | --- | --- | --- |
| Debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` | 10,537,247 bytes (10.05 MiB) | Built from `dist-e2e` with the test bridge. SHA-256 `9d43cc0eaae16499560f5ab4d3d22227a250e6342c82ca00f846f8ad94c40e2b`. |
| Release APK | `android/app/build/outputs/apk/release/app-release.apk` | 6,055,603 bytes (5.78 MiB) | Built from production `dist`. APK Signature Scheme v2 verified. SHA-256 `da43ce62e1ba9910263c3dbea3b9ba253aca9d397b97e1967246ebca4b8bae58`. |

Debug assets: `assets/public/assets/index-B6DSF8yy.js` and `testBridge-B59ibXis.js`.

Release assets: `assets/public/assets/index-BuzH7wGF.js` and `index-DQuTdxdD.css`.

Release bridge check: the release APK has 0 `__GAME_TEST__` or `testBridge` asset matches; the debug APK has 2 matches. `dist/` and `android/app/src/main/assets/public/` contain no test-bridge strings after `npx cap sync android` restored the production `dist` assets.

## Image-review fixes

| Issue | Change | Evidence |
| --- | --- | --- |
| Credit numerals merged or read as 6 | Credits, HP, status, Board Up cost and Game Over stats use Nunito Bold; credits are 30px `#2A1B3D` on the yellow badge | Screenshots 01–04, 07, 08, 10; device CDP check reported `"Nunito", "Arial", sans-serif`, `30px`, `#2A1B3D` |
| Keyboard-only hints on touch screens | `isTouchDevice()` checks `(pointer: coarse)` or `(hover: none)` + `maxTouchPoints`; touch copy drops “or press B” / “or press Enter”, desktop keeps keyboard hints | `tests/e2e/boot.spec.ts`; device HUD copy `"Board up now! Tap BOARD UP"`; screenshot 09 shows `"Tap RETRY to play again"` |
| RESUME and RESTART looked identical | RESUME is the larger teal primary button (320×100); RESTART is a smaller red secondary button (240×96); first tap arms confirmation (`KEEP PLAYING` / `YES, RESTART`), second tap restarts, KEEP PLAYING resumes, outside tap cancels | `tests/e2e/session.spec.ts`; screenshots 05; full Playwright suite |
| Duplicate “Paused” HUD status | `formatStatusCopy()` returns empty copy while paused or game over | `tests/e2e/session.spec.ts`; screenshot 05 |
| Lower barricades sat under joystick rings | Joysticks rest at (156,548)/(1124,548); active clamp x 156..560 / 720..1124, y 120..636; rings clear the 64px side barricades and bottom wall | `tests/e2e/boot.spec.ts`, `tests/e2e/input.spec.ts`; screenshots 04, 10 |
| Plain 20:9 side bars | CSS ambient diner-tile side panels, vignette and gold canvas frame/shadow; Game Over gets a dim checker backdrop | Screenshots 08–11; device debug viewport 915×412, canvas 732.78×412.19 centred at x=91 |
| Phone-scale status text small | Rounded status pill, 540×34 at cy 80, Nunito 21px bold | Screenshots 01, 03, 08; device CDP check |
| Projectile hard to see on cream/teal tiles | Pooled additive glow sprite behind a 1.6× core sprite (`fx` frame `bolt`); both rotate with aim and deactivate with the bullet | `tests/e2e/input.spec.ts`; screenshots 02, 10 |
| Zombies hidden behind counter/cloche | `COUNTER_BLOCKER` zone with 18px margin; zombies route around the bottom corners, resolve overlaps on spawn/separation, and the player is blocked from the zone | `tests/e2e/stress.spec.ts`; screenshots 07, 10 |
| Stress HUD count did not match visible zombies | `debugSpawnStress` reconciles `director.total/spawned/killed` with the living zombies, so the HUD shows `Wave 5 · 25 left` and decrements on kills | `tests/e2e/stress.spec.ts`; screenshot 07 |

## Automated checks (this machine)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass |
| `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | Pass |
| `npx vitest run` | Pass: 5 files, 69 tests |
| `npm run test:e2e` | Pass: 17/17, including touch vs. desktop hints, joystick clamps, restart confirmation, projectile scale/glow, counter-zone routing, stress HUD count and release build without bridge |
| APK asset verification | Release APK has 0 test-bridge matches; debug APK has 2 matches; production assets restored to `android/app/src/main/assets/public/` |

## Rebuilt APK verification (2026-12-16)

- Rebuilt `app-debug.apk` from `dist-e2e`; the test-bridge chunk `testBridge-B59ibXis.js` is present.
- Rebuilt `app-release.apk` from production `dist`; `index-BuzH7wGF.js` is present and no test-bridge strings are present.
- Installed the new release APK on isolated AVD `dead-dinner-test` (`emulator-5556`, Android 15, 1080×2400, `-no-window -no-audio -gpu swiftshader_indirect`).
- Played a short session and captured `docs/screenshots/10_release_gameplay.png` while firing: HP 80, credits 100, `Wave 1 · 6 left`, two glowing bolts in flight, and the counter/cloche clear with zombies in front.
- Process stayed on PID 2943; `logcat -b crash` found 0 Dead Dinner crash, FATAL or ANR matches.
- Screenshot 10: 1,374,374 bytes, SHA-256 `42ed67225c27a8811824b9c412d707b3f64ece4716810d1ddbabc3b7ac4bb5fc`.
| `npx playwright test tests/e2e/release.spec.ts` | Pass; rejects debug-helper names in release JS |

## Device functional checks (debug APK)

These results are from the prior debug build; the rebuilt debug APK was verified to contain the test bridge but was not rerun through `scripts/phone-functional.mjs`.

Source: `docs/phone-functional-report.json` (fresh run on `emulator-5556`, `2026-12-16T20:21:53Z` to `2026-12-16T20:22:26Z`). `scripts/phone-functional.mjs` used the WebView debug bridge.

| Check | Result |
| --- | --- |
| Boot and kit load | Ready; 8/8 atlases; frames hero 76, zombie_basic 86, zombie_runner 86, tiles 23, props 11, barricades 6, fx 42, ui 20; 59 character + 9 FX animations; fonts loaded; renderer WebGL; load errors `[]` |
| Canvas fit | Viewport 915×412 CSS, DPR 2.625, 1280×720 canvas centered at x=91, y=0, width 732.78, height 412.19 |
| Audio before first tap | `unlocked: false`, `ctxState: none`, `decodedCount: 0`, `expectedCount: 34`, `loopsStarted: false` |
| Audio after first tap | `unlocked: true`, `ctxState: running`, `decodedCount: 34`, `decodeErrors: []`, `loopsStarted: true` |
| Two-finger touch | Left stick moved hero 164.51 px; right stick fired 3 shots; facing `up`; both sticks released and inactive |
| Board Up gating | Build 1 `{ok: true, spawnIndex: 0, credits: 100}`; build 2 `already_boarded`; active wave `not_between_waves`; paused `paused`; game over `game_over`; GameOverScene active |
| Game over and retry | Retry returned to ready with HP 100, credits 0, wave 0, no game-over scene |
| Pause | `elapsedMs` frozen (`frozenDelta: 0` ms); resumed advanced 351.70 ms |
| Pointer-to-state latency | Moving: mean 8.79 ms, p95 33.9 ms, max 33.9 ms; firing: mean 6.14 ms, p95 15.7 ms, max 15.7 ms (gate ≤ 50 ms) |
| Texture memory | 18 MiB raw, 24 MiB with mipmaps (gate ≤ 32 MB) |
| Errors | Final scene errors `[]`; CDP errors `[]` |

Debug background cycles: `scripts/phone-background.mjs` ran 10 × (HOME, foreground) on the debug APK (`docs/phone-background-report.json`). All 10 cycles returned to the same PID (14823), `ready: true`, errors `[]`, audio `running → running`, `elapsedAdvanced: true`.

Debug cold start on `emulator-5556`: 3652 ms (`am start -W`, after `pm clear`).

## Release benchmark and profiling

### Static world bake (the performance change)

`GameScene.createWorld()` draws the static floor, walls, overlays and props once into a 1280×720 RenderTexture with `batchDrawFrame`, then ends the draw. Per-frame drawing drops from about 330 images to one quad; characters, bullets, barricades and controls draw above it.

Same-emulator A/B test (30 s window, 8 s warmup, identical input script, `emulator-5556`, host CPU load about 90%):

| Metric | Without bake | With bake | Change |
| --- | --- | --- | --- |
| Summary total frames | 787 | 865 | +78 |
| Summary mean FPS | 26.23 | 28.83 | +2.60 (+9.9%) |
| Summary janky frames | 77.38% | 72.14% | −5.24 pp |
| Summary p50 | 69 ms | 65 ms | −4 ms |
| Summary p90 | 97 ms | 93 ms | −4 ms |
| Summary p95 | 105 ms | 101 ms | −4 ms |

Sources: `docs/phone-bench-ab-nobake.json`, `docs/phone-bench-ab-bake.json`. Framestats during these short runs was noisy: the baked run hit one host stall (`maxMs 1655.74`, 3 intervals > 100 ms) while the no-bake run did not (`maxMs 69.95`); the summary `dumpsys gfxinfo` distribution is the stable A/B signal. All `emulator-5556` runs also report `gpuP90Ms: 4950` even with the bake disabled, so that value is an emulator-start artifact and is not used for comparison.

### Baseline vs. after-change on the emulator

| Run | Device / conditions | Cold start | Summary frames / mean FPS | Summary p50 / p90 / p95 | Framestats mean FPS / p95 / max | Focus at end |
| --- | --- | --- | --- | --- | --- | --- |
| Before (`docs/phone-bench-before.json`) | `emulator-5554`, earlier, lower host load | 1523 ms | 1786 / 29.77 | 23 / 42 / 53 ms | 50.06 / 28.9 / 75.19 ms | not recorded (old script) |
| After (`docs/phone-bench-after.json`) | `emulator-5556`, host CPU load 90–96% | 1869 ms | 1420 / 23.67 | 73 / 113 / 125 ms | 15.23 / 81.55 / 2282.18 ms | `com.deaddinner.game/.MainActivity` |

The absolute before/after numbers are **not directly comparable**: the baseline ran on another emulator instance under lower host load, while the final run shared the host with a second emulator and other heavy jobs. They are recorded for completeness; the same-emulator A/B table above is the controlled comparison. The benchmark script now also records `focusAtEnd` so lost focus is visible in the report.

## Release measurements on the isolated emulator

The soak, frame, memory and background-cycle numbers below were recorded on the prior release build. The rebuilt release APK was used only for the refreshed screenshot 10 check above.

Source: `docs/phone-release-report.json`, `docs/phone-release-framestats.txt`, script `scripts/emulator-release-soak.mjs`.

Environment: `emulator-5556` (AVD `dead-dinner-test`), Android 15 (API 35), 1080×2400, `-no-window -no-audio -gpu swiftshader_indirect` (software GPU), host CPU load 90–96%. Soak input was automatic: `adb shell input swipe` on the two stick zones every ~1.3 s plus `KEYCODE_ENTER` every second cycle to retry from game over. This is synthetic input, not a human player.

| Measurement | Result |
| --- | --- |
| Cold start (`am start -W`, COLD) | 1740 ms TotalTime / 1754 ms WaitTime |
| Warm start (HOME → `am start -W`, HOT) | 408 ms TotalTime / 684 ms WaitTime |
| Soak | 601.2 s, 451 input cycles, PID 8048 unchanged from start to end, app focused at end |
| Frame stats, 60 s window (reset t=20 s, dump t=80 s) | `dumpsys gfxinfo` summary: 1279 frames, 21.32 FPS, 1071 janky (83.74%), p50 81 ms, p90 133 ms, p95 150 ms, p99 200 ms |
| Frame stats, framestats ring buffer (latest 120 frames) | 8.65 s span, mean 13.75 FPS, interval mean 72.72 ms, p50 37.81 ms, p90 61.66 ms, p95 75.87 ms, p99 1103.65 ms, max 2167.03 ms; 81/119 intervals > 33 ms, 4/119 > 100 ms |
| Memory PSS | 69.9 MiB at t=0, 77.0 MiB at t=60 s, 76.9 MiB at t=300 s, 79.1 MiB at t=600 s; minute 5 → 10 growth +2.83% |
| Background cycles | 10/10 returned focused to `com.deaddinner.game/.MainActivity`, same PID 8048; 0 crash-buffer matches |
| Battery / temperature | Battery 100%, 25.0 °C at every sample; thermal status 0; test sensor 30.8 °C (emulator battery is fixed, so this is not a real drain or heat measurement) |
| Logs | `logcat -b crash`: 0 matches. Main/system scan: 1 benign Chromium WebView startup line (`variations_seed_loader.cc(37)] Seed missing signature.`), counted once per scan; no FATAL/ANR/JS console errors |
| Screenshots | `docs/screenshots/09_release_emulator.png` (Game Over, checker backdrop, `Tap RETRY to play again`; prior build), `10_release_gameplay.png` (refreshed on the rebuilt release APK: two glowing bolts, counter/cloche clear, `Wave 1 · 6 left`), `11_release_soak_end.png` (end-of-soak gameplay, t=600 s; prior build; distinct from 09 and 10) |

### Gate results

| Gate | Result | Notes |
| --- | --- | --- |
| Mean FPS ≥ 55 | **Fail on emulator** (23.67 FPS benchmark summary; 21.32 soak summary / 13.75 framestats) | Software GPU plus 90–96% host CPU load; not a real-phone result. A/B shows the world bake improves summary FPS by 9.9% |
| p95 frame ≤ 33 ms | **Fail on emulator** (125 ms benchmark summary; 81.55 ms benchmark framestats; 150 ms / 75.87 ms soak) | Software GPU and host contention; not a real-phone result |
| No normal-play frame > 100 ms | **Fail on emulator** (max 2282.18 ms benchmark; 2167.03 ms soak; 3/4 intervals > 100 ms) | Same software-GPU / host-load limitation |
| Pointer-to-state p95 ≤ 50 ms | Pass on debug APK (moving 33.9 ms, firing 15.7 ms) | Release has no bridge to sample scene state |
| Cold start ≤ 5 s | Pass (1740 ms release emulator) | |
| Warm start ≤ 2 s | Pass (408 ms release emulator) | |
| Memory growth minute 5 → 10 ≤ 10% | Pass (+2.83%, 76.9 → 79.1 MiB PSS) | |
| Zero JS errors, crashes, ANRs in 10 min + 10 background cycles | Pass on observable signals | 0 crash/ANR; PID stable; 10/10 focus cycles; 1 benign Chromium variations-seed warning. Release has no debug bridge, so JS console errors are not directly readable; debug CDP errors and Chromium tests are `[]` |
| Texture memory ≤ 32 MB | Pass (18 MiB raw / 24 MiB with mips, debug measurement) | |
| Battery, temperature | Recorded, not representative | Emulator reports fixed 100% / 25 °C, thermal status 0 |
| Audio recorded on device | **Not done** | Emulator runs `-no-audio`; unlock/decode/loop state verified via debug bridge and Chromium tests |
| APK size ≤ 50 MB | Pass (release APK 6.05 MB) | No AAB built |

## Remaining gaps

- **Real-phone performance gates (FPS, frame time, normal-play >100 ms spikes) are unverified.** The emulator's software GPU and the current host CPU contention make absolute frame numbers far below the target; a physical device is needed to decide these gates. The same-emulator A/B run is the reliable evidence for the world-bake change.
- **Release JS console errors are not directly observable** because the release bundle has no test bridge. Evidence is the logcat scan (0 crash/ANR, 1 benign Chromium warning) plus debug-bridge and Chromium test runs.
- **Audio was not captured acoustically on a device**, and battery drain / temperature were not measured on real hardware.
- The rebuilt debug and release APKs include the gameplay clarity fixes. Screenshot 10 was refreshed on the new release APK on isolated `emulator-5556`. The 10-minute soak, frame, memory and background-cycle numbers still come from the prior build; rerun `scripts/emulator-release-soak.mjs` on the new APK to refresh them. Screenshots 09 and 11 remain from the prior build (Game Over screens, unaffected by the gameplay changes).
- Physical Pixel 10 (`10.0.0.133:33837`) did not respond to `adb connect`; `adb mdns services` returned no entries.
- Shared `emulator-5554` was concurrently driven by another process (`dev.lattice.crackpipe` via `com.android.shell`), so it was not used for the final measurements.

## Post-audit cleanup

- Test-only hooks (`debug*`, `getTestSnapshot`, snapshot shaping) moved out of `GameScene` into `src/game/testBridge.ts`, which loads only when `VITE_E2E=1`. The release bundle no longer contains them.
- `GameScene.create()` uses `createResetState()` from `src/game/rules/session.ts`.
- Board Up gating reasons and nearest spawn come from one field evaluator (`evaluateFieldBoardUp`) shared by the HUD snapshot and the build action. The build still runs through `tryBuildBarricade`, which checks the rule again before it spends credits.
- The live loop and the test bridge both clamp frame delta to 100 ms (`MAX_STEP_DELTA_MS`).
- Removed dead code and unused declarations; strict unused checks pass. Removed Python bytecode cache from `art-source/kit/` and added it to `.gitignore`.
- Added Nunito master, OFL texts and `art-source/kit/SOURCES.md` so font sources and licences are recorded in the masters tree.
