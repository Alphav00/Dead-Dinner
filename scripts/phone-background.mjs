// 10 background/foreground cycles against the debug APK with the test bridge.
// Usage: node scripts/phone-background.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const ADB = process.env.ADB || 'C:\\Users\\alpha\\Android\\Sdk\\platform-tools\\adb.exe';
const DEVICE = process.env.ANDROID_SERIAL || 'emulator-5554';
const PORT = process.env.CDP_PORT || '9222';
const CYCLES = Number(process.env.CYCLES || 10);

const adb = (...args) => execFileSync(ADB, ['-s', DEVICE, ...args], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json`);
  const targets = await res.json();
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('No WebView page target found');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  return { ws, send };
}

async function evaluate(send, expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

const snapshotExpr =
  '(() => { const s = window.__GAME_TEST__.snapshot(); return { ready: s.ready, errors: s.errors, elapsedMs: s.elapsedMs, audio: s.audio.ctxState, scenes: s.scenes }; })()';

const report = { device: DEVICE, cycles: [], startedAt: new Date().toISOString() };
const pidBefore = adb('shell', 'pidof', 'com.deaddinner.game');
let connection = await connect();

await evaluate(connection.send, 'window.__GAME_TEST__.restart(5151); window.__GAME_TEST__.holdWaves(true); window.__GAME_TEST__.wake();');
await sleep(300);

for (let cycle = 1; cycle <= CYCLES; cycle += 1) {
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await sleep(1500);
  const focusHome = (adb('shell', 'dumpsys', 'window').split('\n').find((line) => line.includes('mCurrentFocus')) || '').trim();
  adb('shell', 'am', 'start', '-n', 'com.deaddinner.game/.MainActivity');
  await sleep(1500);

  // Reconnect in case the WebView socket was recreated across the pause.
  try {
    await evaluate(connection.send, '1');
  } catch {
    try {
      connection.ws.close();
    } catch {
      // ignore
    }
    connection = await connect();
  }
  const { ws: _ws, send } = connection;
  const focusApp = (adb('shell', 'dumpsys', 'window').split('\n').find((line) => line.includes('mCurrentFocus')) || '').trim();
  const pid = adb('shell', 'pidof', 'com.deaddinner.game');
  const before = await evaluate(send, snapshotExpr);
  // A tap after resume should bring a suspended AudioContext back to running.
  const client = await evaluate(send, 'window.__GAME_TEST__.toClient(400, 300)');
  const point = { x: client.x, y: client.y, id: 1, radiusX: 8, radiusY: 8, force: 1 };
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await sleep(40);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(500);
  const after = await evaluate(send, snapshotExpr);
  const entry = {
    cycle,
    pidBefore,
    pid,
    focusHome,
    focusApp,
    before,
    after,
    elapsedAdvanced: after.elapsedMs > before.elapsedMs,
  };
  report.cycles.push(entry);
  console.log(
    `cycle ${cycle}: pid=${pid} ready=${after.ready} errors=${after.errors.length} audio=${before.audio}->${after.audio} elapsedAdvanced=${entry.elapsedAdvanced}`,
  );
}

const pidAfter = adb('shell', 'pidof', 'com.deaddinner.game');
report.pidBefore = pidBefore;
report.pidAfter = pidAfter;
report.finishedAt = new Date().toISOString();
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/phone-background-report.json', JSON.stringify(report, null, 2));
console.log(`pidBefore=${pidBefore} pidAfter=${pidAfter}`);
connection.ws.close();
