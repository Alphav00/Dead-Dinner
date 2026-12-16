// Release APK measurements on an Android emulator:
// cold/warm start, 10-minute active play soak, frame stats, memory, battery,
// temperature, logcat crash/ANR scan and 10 background cycles.
// Usage: node scripts/emulator-release-soak.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const ADB = process.env.ADB || 'C:\\Users\\alpha\\Android\\Sdk\\platform-tools\\adb.exe';
const DEVICE = process.env.ANDROID_SERIAL || 'emulator-5554';
const PACKAGE = 'com.deaddinner.game';
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DURATION_SEC = Number(process.env.SOAK_SECONDS || 600);
const OUT_JSON = 'docs/phone-release-report.json';
const FRAMESTATS_FILE = 'docs/phone-release-framestats.txt';

const adb = (cmd, opts = {}) =>
  execFileSync(ADB, ['-s', DEVICE, 'shell', cmd], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  });
const adbRaw = (args) => execFileSync(ADB, ['-s', DEVICE, ...args], { maxBuffer: 64 * 1024 * 1024 });
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const log = (message) => console.log(`[${new Date().toISOString()}] ${message}`);

function parseStart(output) {
  const valueOf = (key) => {
    const line = output.split('\n').find((item) => item.includes(`${key}:`));
    return line ? line.split(':').slice(1).join(':').trim() : null;
  };
  const total = valueOf('TotalTime');
  const wait = valueOf('WaitTime');
  return {
    status: valueOf('Status'),
    launchState: valueOf('LaunchState'),
    totalTimeMs: total !== null ? Number(total) : null,
    waitTimeMs: wait !== null ? Number(wait) : null,
  };
}

function meminfo() {
  const text = adb(`dumpsys meminfo ${PACKAGE}`);
  const total = text.match(/^\s*TOTAL\s+(\d+)/m);
  const summary = {};
  for (const key of ['Java Heap', 'Native Heap', 'Graphics', 'Stack', 'Code']) {
    const match = text.match(new RegExp(`^\\s*${key}:\\s+(\\d+)`, 'm'));
    if (match) summary[key] = Number(match[1]);
  }
  return {
    totalPssKb: total ? Number(total[1]) : null,
    totalPssMiB: total ? Number((Number(total[1]) / 1024).toFixed(1)) : null,
    ...summary,
  };
}

function battery() {
  const text = adb('dumpsys battery');
  const level = text.match(/level:\s*(\d+)/);
  const temp = text.match(/temperature:\s*(\d+)/);
  return {
    levelPercent: level ? Number(level[1]) : null,
    temperatureC: temp ? Number(temp[1]) / 10 : null,
  };
}

function thermal() {
  const text = adb('dumpsys thermalservice');
  const status = text.match(/Thermal Status:\s*(\d+)/);
  const temp = text.match(/Temperature\{mValue=([\d.]+), mType=(\d+), mName=([^,]+), mStatus=(\d+)\}/);
  return {
    status: status ? Number(status[1]) : null,
    sensor: temp ? { valueC: Number(temp[1]), type: Number(temp[2]), name: temp[3].trim(), status: Number(temp[4]) } : null,
  };
}

function parseGfxSummary(text) {
  const janky = text.match(/Janky frames:\s*(\d+) \(([\d.]+)%\)/);
  const legacy = text.match(/Janky frames \(legacy\):\s*(\d+) \(([\d.]+)%\)/);
  const pick = (label) => {
    const match = text.match(new RegExp(`${label}:\\s*([\\d.]+)`));
    return match ? Number(match[1]) : null;
  };
  return {
    totalFrames: pick('Total frames rendered'),
    jankyFrames: janky ? Number(janky[1]) : null,
    jankyPercent: janky ? Number(janky[2]) : null,
    legacyJankyPercent: legacy ? Number(legacy[2]) : null,
    p50Ms: pick('50th percentile'),
    p90Ms: pick('90th percentile'),
    p95Ms: pick('95th percentile'),
    p99Ms: pick('99th percentile'),
  };
}

function parseFramestats(text) {
  const blocks = text.split('---PROFILEDATA---').map((part) => part.trim()).filter(Boolean);
  let header = null;
  const rows = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const headerIndex = lines.findIndex((line) => line.startsWith('Flags,'));
    if (headerIndex >= 0) {
      header = lines[headerIndex].split(',');
      for (const line of lines.slice(headerIndex + 1)) {
        if (!/^-?\d/.test(line)) continue;
        rows.push(line.split(',').map(Number));
      }
    }
  }
  if (!header) return { error: 'No framestats header found', rows: 0 };
  const frameIndex = header.indexOf('FrameCompleted');
  if (frameIndex < 0) return { error: 'FrameCompleted column missing', columns: header, rows: rows.length };
  // The framestats buffer holds the latest 120 frames in non-chronological
  // order, so sort and de-duplicate timestamps before taking intervals.
  const completed = [...new Set(rows.map((row) => row[frameIndex]).filter((value) => Number.isFinite(value) && value > 0))].sort(
    (a, b) => a - b,
  );
  const intervals = [];
  for (let i = 1; i < completed.length; i += 1) {
    const deltaMs = (completed[i] - completed[i - 1]) / 1e6;
    if (deltaMs > 0 && deltaMs < 5000) intervals.push(deltaMs);
  }
  const sorted = [...intervals].sort((a, b) => a - b);
  const pct = (p) =>
    sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))].toFixed(2)) : null;
  const spanSec = completed.length > 1 ? (completed[completed.length - 1] - completed[0]) / 1e9 : 0;
  return {
    columns: header.length,
    rows: rows.length,
    completedFrames: completed.length,
    spanSeconds: Number(spanSec.toFixed(2)),
    meanFps: spanSec > 0 ? Number(((completed.length - 1) / spanSec).toFixed(2)) : null,
    intervalMeanMs: intervals.length
      ? Number((intervals.reduce((a, b) => a + b, 0) / intervals.length).toFixed(2))
      : null,
    p50Ms: pct(50),
    p90Ms: pct(90),
    p95Ms: pct(95),
    p99Ms: pct(99),
    maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : null,
    over33ms: intervals.filter((value) => value > 33).length,
    over100ms: intervals.filter((value) => value > 100).length,
  };
}

function scanLogs(label) {
  const crash = execFileSync(ADB, ['-s', DEVICE, 'logcat', '-d', '-b', 'crash'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const main = execFileSync(ADB, ['-s', DEVICE, 'logcat', '-d', '-b', 'main', '-b', 'system', '-t', '60000'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const crashHits = crash
    .split(/\r?\n/)
    .filter((line) => /deaddinner|FATAL EXCEPTION|ANR in|Fatal signal/i.test(line))
    .slice(-12);
  const mainHits = main
    .split(/\r?\n/)
    .filter((line) =>
      /FATAL EXCEPTION|ANR in com\.deaddinner|com\.deaddinner\.game.*(FATAL|crash|ANR)|Renderer process crashed|\[ERROR:CONSOLE|chromium.*(FATAL|ERROR)/i.test(
        line,
      ),
    )
    .slice(-20);
  const result = {
    label,
    crashBufferLines: crashHits,
    crashBufferMatchCount: crashHits.length,
    mainRelevantErrors: mainHits,
    mainErrorCount: mainHits.length,
  };
  log(`${label} log scan: crashHits=${crashHits.length} mainErrors=${mainHits.length}`);
  return result;
}

// Logical 1280x720 -> physical 2400x1080 for this emulator viewport.
const physical = (lx, ly) => ({
  x: Math.round(239 + (lx / 1280) * 1923),
  y: Math.round((ly / 720) * 1082),
});

const LEFT = physical(156, 548);
const RIGHT = physical(1124, 548);
const MOVE = 80;
const DIRECTIONS = [
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: -1 },
];

function swipe(x1, y1, x2, y2, ms) {
  adb(`input swipe ${x1} ${y1} ${x2} ${y2} ${ms}`);
}

const report = {
  device: DEVICE,
  package: PACKAGE,
  startedAt: new Date().toISOString(),
  soakSeconds: DURATION_SEC,
  start: {},
  memory: [],
  battery: [],
  thermal: [],
  frames: {},
  backgroundCycles: [],
  logs: [],
  notes: [],
};

// 1. Cold launch.
adb(`am force-stop ${PACKAGE}`);
adb('logcat -c');
sleep(2000);
const cold = parseStart(adb(`am start -W -n ${ACTIVITY}`));
report.start.cold = cold;
log(`cold start: ${JSON.stringify(cold)}`);
sleep(8000);

// 2. Warm launch.
adb('input keyevent KEYCODE_HOME');
sleep(1500);
const warm = parseStart(adb(`am start -W -n ${ACTIVITY}`));
report.start.warm = warm;
log(`warm start: ${JSON.stringify(warm)}`);
sleep(2000);

report.start.pid = adb(`pidof ${PACKAGE}`).trim();
report.start.battery = battery();
report.start.thermal = thermal();
log(`pid=${report.start.pid} battery=${JSON.stringify(report.start.battery)} thermal=${JSON.stringify(report.start.thermal)}`);

// 3. Soak loop.
const t0 = Date.now();
let gfxResetDone = false;
let gfxDumped = false;
let midShotDone = false;
const memMarks = [0, 60, 300, 600];
const batteryMarks = [0, 300, 600];
const loopErrors = [];

function runCycle(index) {
  const dir = DIRECTIONS[index % DIRECTIONS.length];
  // Move with the left stick.
  swipe(LEFT.x, LEFT.y, LEFT.x + dir.dx * MOVE, LEFT.y + dir.dy * MOVE, 280);
  // Fire with the right stick in the same direction.
  swipe(RIGHT.x, RIGHT.y, RIGHT.x + dir.dx * MOVE, RIGHT.y + dir.dy * MOVE, 560);
  // Enter restarts from the game-over panel; ignored during play.
  if (index % 2 === 0) adb('input keyevent KEYCODE_ENTER');
}

let cycle = 0;
while (true) {
  const elapsedSec = (Date.now() - t0) / 1000;
  if (elapsedSec >= DURATION_SEC) break;
  try {
    runCycle(cycle);
  } catch (error) {
    loopErrors.push(String(error));
  }
  cycle += 1;
  const nowSec = (Date.now() - t0) / 1000;

  if (!gfxResetDone && nowSec >= 20) {
    adb(`dumpsys gfxinfo ${PACKAGE} reset`);
    gfxResetDone = true;
    log('gfxinfo reset at t=20s');
  }
  if (gfxResetDone && !gfxDumped && nowSec >= 80) {
    const framestats = adb(`dumpsys gfxinfo ${PACKAGE} framestats`);
    const summary = adb(`dumpsys gfxinfo ${PACKAGE}`);
    fs.writeFileSync(FRAMESTATS_FILE, framestats);
    report.frames = {
      windowSeconds: 60,
      summary: parseGfxSummary(summary),
      framestats: parseFramestats(framestats),
    };
    gfxDumped = true;
    log(`frames: ${JSON.stringify(report.frames)}`);
  }
  if (!midShotDone && nowSec >= 120) {
    const png = adbRaw(['exec-out', 'screencap', '-p']);
    fs.writeFileSync('docs/screenshots/10_release_gameplay.png', png);
    midShotDone = true;
    log('mid-play screenshot saved');
  }
  const memBucket = memMarks.find((mark) => nowSec >= mark && !report.memory.some((item) => item.markSec === mark));
  if (memBucket !== undefined) {
    const sample = { markSec: memBucket, timeSec: Number(nowSec.toFixed(1)), ...meminfo() };
    report.memory.push(sample);
    log(`mem t=${memBucket}s: ${JSON.stringify(sample)}`);
  }
  const batteryBucket = batteryMarks.find(
    (mark) => nowSec >= mark && !report.battery.some((item) => item.markSec === mark),
  );
  if (batteryBucket !== undefined) {
    const sample = {
      markSec: batteryBucket,
      timeSec: Number(nowSec.toFixed(1)),
      battery: battery(),
      thermal: thermal(),
      mem: meminfo(),
    };
    report.battery.push(sample);
    log(`power t=${batteryBucket}s: ${JSON.stringify(sample)}`);
  }
  if (cycle % 10 === 0) {
    log(`soak t=${nowSec.toFixed(0)}s cycle=${cycle} pid=${adb(`pidof ${PACKAGE}`).trim()}`);
  }
}

const soakElapsed = Number(((Date.now() - t0) / 1000).toFixed(1));
report.soak = {
  elapsedSec: soakElapsed,
  cycles: cycle,
  loopErrors,
  finalMem: { ...meminfo(), timeSec: soakElapsed },
  finalBattery: battery(),
  finalThermal: thermal(),
  pid: adb(`pidof ${PACKAGE}`).trim(),
  focus: adb('dumpsys window').split('\n').find((line) => line.includes('mCurrentFocus')) || '',
};
if (!report.memory.some((item) => item.markSec === 600)) {
  report.memory.push({ markSec: 600, timeSec: soakElapsed, ...report.soak.finalMem });
}
log(`soak done elapsed=${soakElapsed}s cycles=${cycle} finalPid=${report.soak.pid}`);

try {
  const png = adbRaw(['exec-out', 'screencap', '-p']);
  fs.writeFileSync('docs/screenshots/11_release_soak_end.png', png);
} catch (error) {
  report.notes.push(`end screenshot failed: ${String(error)}`);
}

report.logs.push(scanLogs('after soak'));

// 4. Ten background/foreground cycles on release.
const pidBefore = adb(`pidof ${PACKAGE}`).trim();
for (let i = 1; i <= 10; i += 1) {
  adb('input keyevent KEYCODE_HOME');
  sleep(1500);
  const focusHome = (adb('dumpsys window').split('\n').find((line) => line.includes('mCurrentFocus')) || '').trim();
  adb(`am start -n ${ACTIVITY}`);
  sleep(1500);
  const focusApp = (adb('dumpsys window').split('\n').find((line) => line.includes('mCurrentFocus')) || '').trim();
  const pid = adb(`pidof ${PACKAGE}`).trim();
  report.backgroundCycles.push({ cycle: i, focusHome, focusApp, pid, samePid: pid === pidBefore });
  log(`background cycle ${i}: pid=${pid} focused=${focusApp.includes(PACKAGE)}`);
}
report.background = {
  pidBefore,
  pidAfter: adb(`pidof ${PACKAGE}`).trim(),
  cycles: report.backgroundCycles,
};
report.logs.push(scanLogs('after background cycles'));

// 5. Derived gate checks.
const mem5 = report.memory.find((item) => item.markSec === 300);
const mem10 = report.memory.find((item) => item.markSec === 600);
report.gates = {
  coldStartMs: cold.totalTimeMs,
  warmStartMs: warm.totalTimeMs,
  meanFps: report.frames.framestats?.meanFps ?? null,
  frameP95Ms: report.frames.framestats?.p95Ms ?? null,
  frameMaxMs: report.frames.framestats?.maxMs ?? null,
  framesOver100ms: report.frames.framestats?.over100ms ?? null,
  memoryPssMiBMin5: mem5?.totalPssMiB ?? null,
  memoryPssMiBMin10: mem10?.totalPssMiB ?? null,
  memoryGrowthPercent:
    mem5 && mem10 && mem5.totalPssKb > 0
      ? Number((((mem10.totalPssKb - mem5.totalPssKb) / mem5.totalPssKb) * 100).toFixed(2))
      : null,
  backgroundCyclesSamePid: report.backgroundCycles.filter((item) => item.samePid).length,
  backgroundCyclesFocused: report.backgroundCycles.filter((item) => item.focusApp.includes(PACKAGE)).length,
  logErrors: report.logs.reduce((sum, item) => sum + item.crashBufferMatchCount + item.mainErrorCount, 0),
};

report.finishedAt = new Date().toISOString();
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
log(`report written to ${OUT_JSON}`);
log(`gates: ${JSON.stringify(report.gates)}`);
