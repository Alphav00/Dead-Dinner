// Focused release frame benchmark on the emulator.
// Launches the installed com.deaddinner.game release APK, drives active play
// with adb swipes for 60 seconds, and records gfxinfo summary + framestats.
// Usage: node scripts/emulator-frame-bench.mjs <label>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const ADB = process.env.ADB || 'C:\\Users\\alpha\\Android\\Sdk\\platform-tools\\adb.exe';
const DEVICE = process.env.ANDROID_SERIAL || 'emulator-5554';
const PACKAGE = 'com.deaddinner.game';
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const LABEL = process.argv[2] || 'bench';
const WINDOW_SEC = Number(process.env.BENCH_SECONDS || 60);
const WARMUP_SEC = Number(process.env.BENCH_WARMUP || 10);

const adb = (cmd) =>
  execFileSync(ADB, ['-s', DEVICE, 'shell', cmd], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const log = (message) => console.log(`[${new Date().toISOString()}] ${message}`);

function parseGfxSummary(text) {
  const pick = (label) => {
    const match = text.match(new RegExp(`${label}:\\s*([\\d.]+)`));
    return match ? Number(match[1]) : null;
  };
  const janky = text.match(/Janky frames:\s*(\d+) \(([\d.]+)%\)/);
  const legacy = text.match(/Janky frames \(legacy\):\s*(\d+) \(([\d.]+)%\)/);
  return {
    totalFrames: pick('Total frames rendered'),
    jankyFrames: janky ? Number(janky[1]) : null,
    jankyPercent: janky ? Number(janky[2]) : null,
    legacyJankyPercent: legacy ? Number(legacy[2]) : null,
    p50Ms: pick('50th percentile'),
    p90Ms: pick('90th percentile'),
    p95Ms: pick('95th percentile'),
    p99Ms: pick('99th percentile'),
    missedVsync: pick('Number Missed Vsync'),
    slowUiThread: pick('Number Slow UI thread'),
    slowIssueDraw: pick('Number Slow issue draw commands'),
    frameDeadlineMissed: pick('Number Frame deadline missed'),
    gpuP50Ms: pick('50th gpu percentile'),
    gpuP90Ms: pick('90th gpu percentile'),
  };
}

function parseFramestats(text) {
  const blocks = text.split('---PROFILEDATA---').map((part) => part.trim()).filter(Boolean);
  let header = null;
  const rows = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const headerIndex = lines.findIndex((line) => line.startsWith('Flags,'));
    if (headerIndex < 0) continue;
    header = lines[headerIndex].split(',');
    for (const line of lines.slice(headerIndex + 1)) {
      if (/^-?\d/.test(line)) rows.push(line.split(',').map(Number));
    }
  }
  if (!header) return { error: 'No framestats header found', rows: 0 };
  const frameIndex = header.indexOf('FrameCompleted');
  if (frameIndex < 0) return { error: 'FrameCompleted column missing', columns: header, rows: rows.length };
  // The framestats buffer holds the latest 120 frames in non-chronological
  // order, so sort and de-duplicate timestamps before taking intervals.
  const completed = [
    ...new Set(rows.map((row) => row[frameIndex]).filter((value) => Number.isFinite(value) && value > 0)),
  ].sort((a, b) => a - b);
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

adb(`am force-stop ${PACKAGE}`);
adb('logcat -c');
sleep(1500);
const startOutput = adb(`am start -W -n ${ACTIVITY}`);
const coldTotal = startOutput.match(/TotalTime:\s*(\d+)/);
log(`launched: ${startOutput.trim().split('\n').slice(-1)[0]}`);
sleep(5000);

const inputStart = Date.now();
let resetDone = false;
let dumped = false;
let cycles = 0;
let summaryText = '';
let framestatsText = '';
const t0 = Date.now();
while (true) {
  const elapsed = (Date.now() - inputStart) / 1000;
  if (elapsed >= WARMUP_SEC + WINDOW_SEC) break;
  if (!resetDone && elapsed >= WARMUP_SEC) {
    adb(`dumpsys gfxinfo ${PACKAGE} reset`);
    resetDone = true;
    log(`gfxinfo reset at ${elapsed.toFixed(1)}s`);
  }
  const dir = DIRECTIONS[cycles % DIRECTIONS.length];
  adb(`input swipe ${LEFT.x} ${LEFT.y} ${LEFT.x + dir.dx * MOVE} ${LEFT.y + dir.dy * MOVE} 280`);
  adb(`input swipe ${RIGHT.x} ${RIGHT.y} ${RIGHT.x + dir.dx * MOVE} ${RIGHT.y + dir.dy * MOVE} 560`);
  if (cycles % 2 === 0) adb('input keyevent KEYCODE_ENTER');
  cycles += 1;
  if (resetDone && !dumped && elapsed >= WARMUP_SEC + WINDOW_SEC) {
    summaryText = adb(`dumpsys gfxinfo ${PACKAGE}`);
    framestatsText = adb(`dumpsys gfxinfo ${PACKAGE} framestats`);
    dumped = true;
  }
}
if (!dumped) {
  summaryText = adb(`dumpsys gfxinfo ${PACKAGE}`);
  framestatsText = adb(`dumpsys gfxinfo ${PACKAGE} framestats`);
}

const summary = parseGfxSummary(summaryText);
const framestats = parseFramestats(framestatsText);
summary.meanFps = summary.totalFrames != null ? Number((summary.totalFrames / WINDOW_SEC).toFixed(2)) : null;
const focusAtEnd = (adb('dumpsys window').split('\n').find((line) => line.includes('mCurrentFocus')) || '').trim();
if (!focusAtEnd.includes(PACKAGE)) log(`WARNING: focus left the app: ${focusAtEnd}`);
const report = {
  label: LABEL,
  timestamp: new Date().toISOString(),
  environment: `${DEVICE} Android 15, swiftshader_indirect software GPU, 2400x1080`,
  coldStartMs: coldTotal ? Number(coldTotal[1]) : null,
  windowSeconds: WINDOW_SEC,
  warmupSeconds: WARMUP_SEC,
  inputCycles: cycles,
  pid: adb(`pidof ${PACKAGE}`).trim(),
  focusAtEnd,
  summary,
  framestats,
};
const framestatsPath = `docs/phone-framestats-${LABEL}.txt`;
const jsonPath = `docs/phone-bench-${LABEL}.json`;
fs.writeFileSync(framestatsPath, framestatsText);
fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
log(`${jsonPath}`);
log(JSON.stringify(report, null, 1));
