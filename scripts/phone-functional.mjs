// Functional checks against the debug APK running in an Android WebView.
// Requires: adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
// Usage: node scripts/phone-functional.mjs
import fs from 'node:fs';

const PORT = process.env.CDP_PORT || '9222';

async function getPageTarget() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json`);
  const targets = await res.json();
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('No WebView page target found');
  return page;
}

async function connect() {
  const target = await getPageTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const events = [];
  ws.addEventListener('close', () => {
    for (const { reject } of pending.values()) {
      reject(new Error('WebView DevTools socket closed (app process ended?)'));
    }
    pending.clear();
  });
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    } else if (message.method) {
      events.push(message);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  return { ws, send, events };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const { ws, send, events } = await connect();
await send('Runtime.enable');
await send('Log.enable');

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

async function waitFor(expression, timeoutMs = 15000, label = expression) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = await evaluate(expression);
    if (value) return value;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const snapshot = () => evaluate('window.__GAME_TEST__.snapshot()');

async function toClient(x, y) {
  return evaluate(`window.__GAME_TEST__.toClient(${x}, ${y})`);
}

function cdpPoint(point, id) {
  return { x: point.x, y: point.y, id, radiusX: 8, radiusY: 8, force: 1 };
}

async function touchStart(points) {
  const client = [];
  for (let i = 0; i < points.length; i += 1) {
    client.push(cdpPoint(await toClient(points[i].x, points[i].y), points[i].id ?? i + 1));
  }
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: client });
}

async function touchMove(points) {
  const client = [];
  for (let i = 0; i < points.length; i += 1) {
    client.push(cdpPoint(await toClient(points[i].x, points[i].y), points[i].id ?? i + 1));
  }
  await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: client });
}

async function touchEnd() {
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function tap(x, y) {
  await touchStart([{ x, y, id: 1 }]);
  await sleep(40);
  await touchEnd();
}

async function restartLive(seed, holdWaves = true) {
  await evaluate(
    `window.__GAME_TEST__.restart(${seed}); window.__GAME_TEST__.holdWaves(${holdWaves}); window.__GAME_TEST__.wake();`,
  );
  await sleep(150);
}

const report = {
  device: 'Android WebView debug APK',
  startedAt: new Date().toISOString(),
  checks: {},
  errors: [],
};

// 1. Boot, assets, errors.
await waitFor('Boolean(window.__GAME_TEST__ && window.__GAME_TEST__.snapshot().ready)', 20000, 'bridge ready');
let s = await snapshot();
report.checks.boot = {
  ready: s.ready,
  assets: s.assets,
  renderer: s.renderer,
  viewport: s.viewport,
  scenes: s.scenes,
  errors: s.errors,
  fonts: s.fonts,
};
// Run this script after a cold relaunch (force-stop, then start the app) so
// this snapshot is captured while audio is still locked.
report.checks.audioBeforeTap = s.audio;

// 2. Audio unlock on first tap.
await tap(400, 300);
await waitFor(
  '(() => { const a = window.__GAME_TEST__.snapshot().audio; return a.unlocked && a.decodedCount === 34 && a.loopsStarted; })()',
  15000,
  'audio decode and loops',
);
s = await snapshot();
report.checks.audioAfterTap = s.audio;

// 3. Two-finger touch: move and fire at the same time.
await restartLive(4242);
const beforeTwo = await snapshot();
await touchStart([
  { x: 200, y: 520, id: 1 },
  { x: 1000, y: 520, id: 2 },
]);
await sleep(60);
await touchMove([
  { x: 260, y: 520, id: 1 },
  { x: 1000, y: 460, id: 2 },
]);
await sleep(500);
const duringTwo = await snapshot();
await touchEnd();
await sleep(120);
const afterTwo = await snapshot();
report.checks.twoFinger = {
  before: { x: beforeTwo.player.x, y: beforeTwo.player.y, shots: beforeTwo.player.shotsFired },
  during: {
    left: duringTwo.input.left,
    right: duringTwo.input.right,
    player: duringTwo.player,
    bulletsActive: duringTwo.bullets.activeCount,
    bullets: duringTwo.bullets.items,
  },
  after: { left: afterTwo.input.left, right: afterTwo.input.right, firing: afterTwo.player.firing },
  moved: duringTwo.player.x - beforeTwo.player.x,
  shotsFired: duringTwo.player.shotsFired - beforeTwo.player.shotsFired,
};

// 4. Board Up gating, pause/resume, game over and retry.
await restartLive(4343);
await evaluate('window.__GAME_TEST__.setCredits(600); window.__GAME_TEST__.teleportPlayer(90, 200);');
await sleep(120);
const fieldReady = (await snapshot()).field;
const build1 = await evaluate('window.__GAME_TEST__.boardUp()');
const afterBuild = await snapshot();
const build2 = await evaluate('window.__GAME_TEST__.boardUp()');
await evaluate('window.__GAME_TEST__.forceWave(1); window.__GAME_TEST__.teleportPlayer(90, 620);');
await sleep(120);
const fieldActive = (await snapshot()).field;
const buildActive = await evaluate('window.__GAME_TEST__.boardUp()');
await evaluate('window.__GAME_TEST__.pause()');
const buildPaused = await evaluate('window.__GAME_TEST__.boardUp()');
await evaluate('window.__GAME_TEST__.resume()');
await evaluate('window.__GAME_TEST__.gameOver()');
const buildGameOver = await evaluate('window.__GAME_TEST__.boardUp()');
await sleep(1500);
const overScene = await snapshot();
await tap(640, 484);
await sleep(700);
const afterRetry = await snapshot();
report.checks.boardUp = {
  fieldReady,
  build1,
  afterBuild: {
    credits: afterBuild.credits,
    barricades: afterBuild.barricades,
  },
  build2,
  fieldActive,
  buildActive,
  buildPaused,
  buildGameOver,
  overScene: { ready: overScene.ready, scenes: overScene.scenes },
  afterRetry: {
    ready: afterRetry.ready,
    hp: afterRetry.hp,
    credits: afterRetry.credits,
    wave: afterRetry.wave,
    gameOver: afterRetry.gameOver,
    scenes: afterRetry.scenes,
  },
};

// 5. Pause freezes elapsed time; resume continues.
await restartLive(4444);
await tap(1204, 122);
await sleep(150);
const pausedA = await snapshot();
await sleep(600);
const pausedB = await snapshot();
await tap(640, 396);
await sleep(200);
const resumed = await snapshot();
report.checks.pause = {
  pausedA: { paused: pausedA.paused, elapsedMs: pausedA.elapsedMs },
  pausedB: { paused: pausedB.paused, elapsedMs: pausedB.elapsedMs },
  resumed: { paused: resumed.paused, elapsedMs: resumed.elapsedMs },
  frozenDelta: pausedB.elapsedMs - pausedA.elapsedMs,
  resumedDelta: resumed.elapsedMs - pausedB.elapsedMs,
};

// 6. Pointer-to-state latency (in-page timestamps, rAF polled).
await restartLive(4545);
await evaluate(`
  (() => {
    const canvas = document.querySelector('canvas');
    window.__phoneLatency = { down: 0, move: 0, samples: [], armed: null };
    if (!window.__latencyBound) {
      window.__latencyBound = true;
      canvas.addEventListener('pointerdown', () => { window.__phoneLatency.down = performance.now(); }, true);
      canvas.addEventListener('pointermove', () => { window.__phoneLatency.move = performance.now(); }, true);
    }
    window.__armLatency = (kind) => {
      window.__phoneLatency.armed = kind;
      window.__phoneLatency.move = 0;
      const check = () => {
        const snap = window.__GAME_TEST__.snapshot();
        const ok = kind === 'moving' ? snap.player.moving : snap.player.firing;
        if (ok && window.__phoneLatency.move > 0) {
          window.__phoneLatency.samples.push(performance.now() - window.__phoneLatency.move);
          window.__phoneLatency.armed = null;
          return;
        }
        if (window.__phoneLatency.armed === kind) requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    };
  })();
`);
await sleep(200);
for (let i = 0; i < 12; i += 1) {
  await evaluate("window.__armLatency('moving')");
  await touchStart([{ x: 200, y: 520, id: 1 }]);
  await sleep(40);
  await touchMove([{ x: 260, y: 520, id: 1 }]);
  await sleep(120);
  await touchEnd();
  await sleep(70);
  await evaluate('window.__GAME_TEST__.teleportPlayer(640, 388)');
  await sleep(30);
}
const movingSamples = await evaluate('window.__phoneLatency.samples.slice()');
await evaluate('window.__phoneLatency.samples.length = 0');
for (let i = 0; i < 12; i += 1) {
  await evaluate("window.__armLatency('firing')");
  await touchStart([{ x: 1000, y: 520, id: 1 }]);
  await sleep(40);
  await touchMove([{ x: 1000, y: 460, id: 1 }]);
  await sleep(120);
  await touchEnd();
  await sleep(70);
  await evaluate('window.__GAME_TEST__.teleportPlayer(640, 388)');
  await sleep(30);
}
const firingSamples = await evaluate('window.__phoneLatency.samples.slice()');
function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? null;
  const mean = samples.reduce((sum, value) => sum + value, 0) / Math.max(1, samples.length);
  return {
    count: samples.length,
    meanMs: Number(mean.toFixed(2)),
    p95Ms: p95 === null ? null : Number(p95.toFixed(2)),
    maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : null,
    samples: samples.map((value) => Number(value.toFixed(2))),
  };
}
report.checks.pointerLatency = {
  moving: stats(movingSamples),
  firing: stats(firingSamples),
};

// 7. Texture memory from the loaded manifest.
report.checks.textureMemory = await evaluate(`(() => {
  const manifest = window.__GAME_TEST__.game.registry.get('kit-manifest');
  let raw = 0;
  const pages = {};
  for (const [key, atlas] of Object.entries(manifest.atlases)) {
    const bytes = atlas.page.w * atlas.page.h * 4;
    pages[key] = { w: atlas.page.w, h: atlas.page.h, bytes };
    raw += bytes;
  }
  return { rawBytes: raw, rawMiB: Number((raw / 1048576).toFixed(2)), withMipsMiB: Number(((raw * 4 / 3) / 1048576).toFixed(2)), pages };
})()`);

// 8. Final error check.
s = await snapshot();
const cdpErrors = events
  .filter((event) => event.method === 'Runtime.exceptionThrown' || (event.method === 'Log.entryAdded' && event.params.entry.level === 'error'))
  .map((event) => ({ method: event.method, params: event.params }));
report.checks.final = {
  ready: s.ready,
  errors: s.errors,
  audio: s.audio,
  cdpErrors,
};
report.finishedAt = new Date().toISOString();

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/phone-functional-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  boot: { ready: report.checks.boot.ready, assets: report.checks.boot.assets?.atlasesLoaded, errors: report.checks.boot.errors },
  audioAfterTap: {
    unlocked: report.checks.audioAfterTap.unlocked,
    ctxState: report.checks.audioAfterTap.ctxState,
    decodedCount: report.checks.audioAfterTap.decodedCount,
    loopsStarted: report.checks.audioAfterTap.loopsStarted,
    baseGain: report.checks.audioAfterTap.baseGain,
    ambienceGain: report.checks.audioAfterTap.ambienceGain,
  },
  twoFinger: {
    moved: Number(report.checks.twoFinger.moved.toFixed(1)),
    shotsFired: report.checks.twoFinger.shotsFired,
    facing: report.checks.twoFinger.during.player.facing,
    leftActive: report.checks.twoFinger.during.left.active,
    rightActive: report.checks.twoFinger.during.right.active,
    afterInactive: !report.checks.twoFinger.after.left.active && !report.checks.twoFinger.after.right.active,
  },
  boardUp: {
    fieldReady: report.checks.boardUp.fieldReady,
    build1: report.checks.boardUp.build1,
    build2: report.checks.boardUp.build2,
    buildActive: report.checks.boardUp.buildActive,
    buildPaused: report.checks.boardUp.buildPaused,
    buildGameOver: report.checks.boardUp.buildGameOver,
    overScene: report.checks.boardUp.overScene,
    afterRetry: report.checks.boardUp.afterRetry,
  },
  pause: report.checks.pause,
  pointerLatency: {
    moving: { meanMs: report.checks.pointerLatency.moving.meanMs, p95Ms: report.checks.pointerLatency.moving.p95Ms, maxMs: report.checks.pointerLatency.moving.maxMs },
    firing: { meanMs: report.checks.pointerLatency.firing.meanMs, p95Ms: report.checks.pointerLatency.firing.p95Ms, maxMs: report.checks.pointerLatency.firing.maxMs },
  },
  textureMemory: report.checks.textureMemory,
  finalErrors: report.checks.final.errors,
  cdpErrors: report.checks.final.cdpErrors.length,
}, null, 2));
ws.close();
