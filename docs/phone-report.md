# Phone test report

Date: 2026-12-17

## Status

The rules modules, Playwright canvas tests, phone test plan and first asset kit are implemented and checked. The debug and release APKs were rebuilt from the current tree, and current-build device checks ran on an isolated emulator.

- **Debug APK** (with test bridge): boot and kit load, first-tap audio unlock, two-finger touch, Board Up gating, pause/resume, pointer latency, texture memory and 10 background cycles passed on the isolated emulator.
- **Release APK** (production bundle, no bridge): cold start, warm start, 10-minute soak, memory growth, 10 background cycles and crash/ANR scan passed on the isolated emulator. **Frame-rate gates still fail on this emulator** (software GPU plus heavy host CPU load); these numbers do not show real-phone performance.
- **Performance change:** the static diner world is baked once into a 1280×720 RenderTexture (about 330 images become one quad). A same-emulator A/B run on the prior build showed summary mean FPS 28.83 with the bake vs. 26.23 without it (+9.9%) and janky frames 72.14% vs. 77.38%.
- A physical phone was not reachable from this machine. All device results are from an isolated emulator (AVD `dead-dinner-verify`, Android 15 / API 35, 1080×2400, `-no-window -no-audio -gpu swiftshader_indirect`).
- Audio was not recorded acoustically (emulator runs with `-no-audio`). Audio decoding, unlock and loop state were verified on the debug APK and in Chromium.
- The shared default emulator `emulator-5554` runs another project's app and was not used. Host CPU load during the final emulator runs was high (post-run sample 100%).

## Builds

| Build | Path | Size | Notes |
| --- | --- | --- | --- |
| Debug APK | `android/app/build/outputs/apk/debug/app-debug.apk` | 10,537,267 bytes (10.05 MiB) | Built from `dist-e2e` with the test bridge. SHA-256 `20a78186916cfdef8bc2b8e17f1aeafb1c40b6dab516ed5ba9c973f12f04262c`. |
| Release APK | `android/app/build/outputs/apk/release/app-release.apk` | 6,055,611 bytes (5.78 MiB) | Built from production `dist`. APK Signature Scheme v2 verified; signer `CN=Dead Dinner Test, OU=QA, O=Dead Dinner, L=Test, ST=Test, C=US`. SHA-256 `4c9bc44f64961caeb80851fbfee9523885b22858a59e9b337372f138928bc4e2`. |

Debug assets: `assets/public/assets/index-CldGNNAO.js` and `testBridge-CCnXZoRI.js`.

Release assets: `assets/public/assets/index-0Mhuhqjp.js` and `index-DQuTdxdD.css`.

Release bridge check: the release APK has 0 `__GAME_TEST__` or `testBridge` asset matches; the debug APK has 2 matches. The release APK does not use the test bridge.

Release signing uses local test key material in the gitignored `android/app/keystore.properties` and `android/app/dead-dinner-test.keystore`. Replace the key before a store upload. No AAB was built.

## Image-review fixes

| Issue | Change | Evidence |
| --- | --- | --- |
| Credit numerals merged or read as 6 | Credits, HP, status, Board Up cost and Game Over stats use Nunito Bold; credits are 30px `#2A1B3D` on the yellow badge | Screenshots 01–04, 07, 08, 10; device CDP check reported `"Nunito", "Arial", sans-serif`, `30px`, `#2A1B3D` |
| Keyboard-only hints on touch screens | `isTouchDevice()` checks `(pointer: coarse)` or `(hover: none)` + `maxTouchPoints`; touch copy drops “or press B” / “or press Enter”, desktop keeps keyboard hints | `tests/e2e/boot.spec.ts`; device HUD copy `"Board up now! Tap BOARD UP"`; screenshot 09 shows `"Tap RETRY to play again"` |
| RESUME and RESTART looked identical | RESUME is the larger teal primary button (320×100); RESTART is a smaller red secondary button (240×96); first tap arms confirmation (`KEEP PLAYING` / `YES, RESTART`), second tap restarts, KEEP PLAYING resumes, outside tap cancels | `tests/e2e/session.spec.ts`; screenshot 05; full Playwright suite |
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
| `npm run typecheck` | Pass |
| `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | Pass |
| `npx vitest run` | Pass: 5 files, 70 tests (rules and kit checks, no Phaser) |
| `npm run test:e2e` | Pass: 17/17, including touch vs. desktop hints, joystick clamps, restart confirmation, projectile scale/glow, counter-zone routing, stress HUD count and release build without bridge |
| APK asset verification | Release APK has 0 test-bridge matches; debug APK has 2 matches; production assets restored to `android/app/src/main/assets/public/` |
| Kit checks | 8 atlases, exact frame counts, audio 29 WAV + 5 OGG, fonts/OFL, masters/contact sheets, disk/texture/audio budgets pass |

## Rebuilt APK verification (2026-12-17)

- Rebuilt `app-debug.apk` from `dist-e2e`; the test-bridge chunk `testBridge-CCnXZoRI.js` is present.
- Rebuilt `app-release.apk` from production `dist`; `index-0Mhuhqjp.js` is present and no test-bridge strings are present.
- Installed the new release APK on isolated AVD `dead-dinner-verify` (`emulator-5558`, Android 15, 1080×2400, `-no-window -no-audio -gpu swiftshader_indirect`).
- Ran the current-build release soak, background cycles and crash/ANR scan. Results are in the release measurements section below.
- Screenshot 10: 1,351,610 bytes, SHA-256 `826983a9ea30094b60ca614dee64b60b73ed43dbe82c7f38a88fd9dfd06d8649`.
- Screenshot 11: 1,348,220 bytes, SHA-256 `79acb6baa33019920ba02caa0db78d2c6778a5eb96df58545f7424f7aea0ca26`.

## Device functional checks (debug APK)

Source: `docs/phone-functional-report.json` (fresh run on the current debug APK, `2026-12-17T02:13:08Z` to `2026-12-17T02:13:51Z`, `emulator-5558`). `scripts/phone-functional.mjs` used the WebView debug bridge.

| Check | Result |
| --- | --- |
| Boot and kit load | Ready; 8/8 atlases; frames hero 76, zombie_basic 86, zombie_runner 86, tiles 23, props 11, barricades 6, fx 42, ui 20; 59 character + 9 FX animations; fonts loaded; renderer WebGL; load errors `[]` |
| Canvas fit | Viewport 915×412 CSS, DPR 2.625, 1280×720 canvas centered at x=91, y=0, width 732.78, height 412.19 |
| Audio before first tap | `unlocked: false`, `ctxState: none`, `decodedCount: 0`, `expectedCount: 34`, `loopsStarted: false` |
| Audio after first tap | `unlocked: true`, `ctxState: running`, `decodedCount: 34`, `decodeErrors: []`, `loopsStarted: true` |
| Two-finger touch | Left stick moved hero 208.51 px; right stick fired 4 shots; facing `up`; both sticks released and inactive; bullets scale 1.6, glow 2.4, glow visible |
| Board Up gating | Build 1 `{ok: true, spawnIndex: 0, credits: 100}`; build 2 `already_boarded`; active wave `not_between_waves`; paused `paused`; game over `game_over`; GameOverScene active |
| Game over and retry | Retry returned to ready with HP 100, credits 0, wave 0, no game-over scene |
| Pause | `elapsedMs` frozen (`frozenDelta: 0` ms); resumed advanced 569.98 ms |
| Pointer-to-state latency | Moving: mean 12.71 ms, p95 47.5 ms, max 47.5 ms; firing: mean 13.12 ms, p95 30.9 ms, max 30.9 ms (gate ≤ 50 ms) |
| Texture memory | 18 MiB raw, 24 MiB with mipmaps (gate ≤ 32 MB) |
| Errors | Final scene errors `[]`; CDP errors `[]` |

Debug background cycles: `scripts/phone-background.mjs` ran 10 × (HOME, foreground) on the current debug APK (`docs/phone-background-report.json`, `2026-12-17T02:14:10Z` to `2026-12-17T02:15:05Z`). All 10 cycles returned to the same PID (3788), `ready: true`, errors `[]`, audio `running → running`, `elapsedAdvanced: true`.

Debug cold start on the emulator: 5500 ms TotalTime / 5536 ms WaitTime (`am start -W`, first cold launch after fresh AVD boot and `pm clear`).

## Release measurements on the isolated emulator

Source: `docs/phone-release-report.json`, `docs/phone-release-framestats.txt`, script `scripts/emulator-release-soak.mjs`.

Environment: dedicated emulator (AVD `dead-dinner-verify`, `emulator-5558`), Android 15 (API 35), 1080×2400, `-no-window -no-audio -gpu swiftshader_indirect` (software GPU), host CPU load high. Soak input was automatic: `adb shell input swipe` on the two stick zones every ~1.3 s plus `KEYCODE_ENTER` every second cycle to retry from game over. This is synthetic input, not a human player.

| Measurement | Result |
| --- | --- |
| Cold start (`am start -W`, COLD) | 2236 ms TotalTime / 2285 ms WaitTime |
| Warm start (HOME → `am start -W`, HOT) | 151 ms TotalTime / 172 ms WaitTime (manual re-measure after the soak; the script's first warm attempt recorded `UNKNOWN (0)` with WaitTime 247 ms) |
| Soak | 601.5 s, 455 input cycles, PID 5086 unchanged from start to end, app focused at end, `loopErrors: []` |
| Frame stats, 60 s window (`dumpsys gfxinfo` summary) | 1439 frames (~23.98 FPS), 1196 janky (83.11%), p50 73 ms, p90 109 ms, p95 117 ms, p99 150 ms |
| Frame stats, framestats ring buffer (latest 120 frames) | 5.2 s span, mean 22.88 FPS, interval mean 43.71 ms, p50 38.39 ms, p90 72.53 ms, p95 85.93 ms, p99 90.10 ms, max 95.17 ms; 78/120 intervals > 33 ms, 0/120 > 100 ms |
| Memory PSS | 69.6 MiB at t=0, 74.0 MiB at t=60 s, 74.2 MiB at t=300 s, 78.9 MiB at t=600 s; minute 5 → 10 growth +6.37%; 76.8 MiB at 601.5 s |
| Background cycles | 10/10 returned focused to `com.deaddinner.game/.MainActivity`, same PID 5086; 0 crash-buffer matches |
| Battery / temperature | Battery 100%, 25.0 °C at every sample; thermal status 0; test sensor 30.8 °C (emulator battery is fixed, so this is not a real drain or heat measurement) |
| Logs | `logcat -b crash`: 0 matches. Main/system scan: 0 error matches; no FATAL/ANR lines |
| Screenshots | `09_release_emulator.png` (Game Over, checker backdrop, `Tap RETRY to play again`; prior build), `10_release_gameplay.png` (mid-soak at t=120 s on the current release APK: HP 100, credits 0, `Wave 1 · 7 left`, one bolt visible), `11_release_soak_end.png` (end-of-soak gameplay at t=600 s on the current release APK: HP 100, credits 0, `Wave 1 · 7 left`, two zombies near the player; distinct from 09 and 10) |

### Gate results

| Gate | Result | Notes |
| --- | --- | --- |
| Mean FPS ≥ 55 | **Fail on emulator** (22.88 FPS framestats; ~23.98 FPS summary) | Software GPU plus high host CPU load; not a real-phone result. Prior-build A/B shows the world bake improves summary FPS by 9.9% |
| p95 frame ≤ 33 ms | **Fail on emulator** (85.93 ms framestats; 117 ms summary) | Software GPU and host contention; not a real-phone result |
| No normal-play frame > 100 ms | **Pass on this run** (max 95.17 ms, 0/120 intervals > 100 ms) | One 60 s window on software GPU; earlier emulator runs failed this gate. Not real-phone evidence |
| Pointer-to-state p95 ≤ 50 ms | Pass on debug APK (moving 47.5 ms, firing 30.9 ms) | Release has no bridge to sample scene state |
| Cold start ≤ 5 s | Pass (2236 ms release emulator) | |
| Warm start ≤ 2 s | Pass (151 ms release emulator, manual re-measure) | |
| Memory growth minute 5 → 10 ≤ 10% | Pass (+6.37%, 74.2 → 78.9 MiB PSS) | |
| Zero JS errors, crashes, ANRs in 10 min + 10 background cycles | Pass on observable signals | 0 crash/ANR; PID stable; 10/10 focus cycles; 0 main/system error matches. Release has no debug bridge, so JS console errors are not directly readable; debug CDP errors and Chromium tests are `[]` |
| Texture memory ≤ 32 MB | Pass (18 MiB raw / 24 MiB with mips, debug measurement) | |
| Battery, temperature | Recorded, not representative | Emulator reports fixed 100% / 25 °C, thermal status 0 |
| Audio recorded on device | **Not done** | Emulator runs `-no-audio`; unlock/decode/loop state verified via debug bridge and Chromium tests |
| APK size ≤ 50 MB | Pass (release APK 6.06 MB) | No AAB built |

## Prior-build benchmarks and profiling

The A/B benchmark below ran on the prior build and is kept as the controlled evidence for the world-bake performance change.

### Static world bake (the performance change)

`GameScene.createWorld()` draws the static floor, walls, overlays and props once into a 1280×720 RenderTexture with `batchDrawFrame`, then ends the draw. Per-frame drawing drops from about 330 images to one quad; characters, bullets, barricades and controls draw above it.

Same-emulator A/B test (30 s window, 8 s warmup, identical input script, dedicated emulator, host CPU load about 90%):

| Metric | Without bake | With bake | Change |
| --- | --- | --- | --- |
| Summary total frames | 787 | 865 | +78 |
| Summary mean FPS | 26.23 | 28.83 | +2.60 (+9.9%) |
| Summary janky frames | 77.38% | 72.14% | −5.24 pp |
| Summary p50 | 69 ms | 65 ms | −4 ms |
| Summary p90 | 97 ms | 93 ms | −4 ms |
| Summary p95 | 105 ms | 101 ms | −4 ms |

Sources: `docs/phone-bench-ab-nobake.json`, `docs/phone-bench-ab-bake.json`. Framestats during these short runs was noisy: the baked run hit one host stall (`maxMs 1655.74`, 3 intervals > 100 ms) while the no-bake run did not (`maxMs 69.95`); the summary `dumpsys gfxinfo` distribution is the stable A/B signal. All dedicated emulator runs also report `gpuP90Ms: 4950` even with the bake disabled, so that value is an emulator-start artifact and is not used for comparison.

### Baseline vs. after-change on the emulator (prior build)

| Run | Device / conditions | Cold start | Summary frames / mean FPS | Summary p50 / p90 / p95 | Framestats mean FPS / p95 / max | Focus at end |
| --- | --- | --- | --- | --- | --- | --- |
| Before (`docs/phone-bench-before.json`) | shared emulator, earlier, lower host load | 1523 ms | 1786 / 29.77 | 23 / 42 / 53 ms | 50.06 / 28.9 / 75.19 ms | not recorded (old script) |
| After (`docs/phone-bench-after.json`) | dedicated emulator, host CPU load 90–96% | 1869 ms | 1420 / 23.67 | 73 / 113 / 125 ms | 15.23 / 81.55 / 2282.18 ms | `com.deaddinner.game/.MainActivity` |

The absolute before/after numbers are **not directly comparable**: the baseline ran on another emulator instance under lower host load, while the final run shared the host with a second emulator and other heavy jobs. They are recorded for completeness; the same-emulator A/B table above is the controlled comparison. The benchmark script now also records `focusAtEnd` so lost focus is visible in the report.

## Remaining gaps

- **Real-phone performance gates (FPS, frame time, normal-play >100 ms spikes) are unverified.** The emulator's software GPU and the current host CPU contention make absolute frame numbers far below the target; a physical device is needed to decide these gates. The same-emulator A/B run is the reliable evidence for the world-bake change.
- **Release JS console errors are not directly observable** because the release bundle has no test bridge. Evidence is the logcat scan (0 crash/ANR, 0 main/system error matches) plus debug-bridge and Chromium test runs.
- **Audio was not captured acoustically on a device**, and battery drain / temperature were not measured on real hardware.
- Screenshot 09 (Game Over) remains from the prior release build. Screenshots 10 and 11 were captured on the current release APK.
- A physical phone (Pixel 10, `10.0.0.133:33837`) did not respond to `adb connect` (timeout); `adb mdns services` returned no entries.
- No AAB was built; the release APK uses the local test signing key.
- The shared default emulator `emulator-5554` was concurrently driven by another process, so it was not used for the measurements.

## Post-audit cleanup

- Test-only hooks (`debug*`, `getTestSnapshot`, snapshot shaping) moved out of `GameScene` into `src/game/testBridge.ts`, which loads only when `VITE_E2E=1`. The release bundle no longer contains them.
- `GameScene.create()` uses `createResetState()` from `src/game/rules/session.ts`.
- Board Up gating reasons and nearest spawn come from one field evaluator (`evaluateFieldBoardUp`) shared by the HUD snapshot and the build action. The build still runs through `tryBuildBarricade`, which checks the rule again before it spends credits.
- The live loop and the test bridge both clamp frame delta to 100 ms (`MAX_STEP_DELTA_MS`).
- Removed dead code and unused declarations; strict unused checks pass. Removed Python bytecode cache from `art-source/kit/` and added it to `.gitignore`.
- Added Nunito master, OFL texts and `art-source/kit/SOURCES.md` so font sources and licences are recorded in the masters tree.
