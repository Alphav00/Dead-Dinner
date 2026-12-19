// Minimal Chrome DevTools Protocol client for the Android WebView.
// Usage: node scripts/phone-cdp.mjs eval "<js expression>"
//        node scripts/phone-cdp.mjs touch <x1> <y1> <x2> <y2> [holdMs]
//        node scripts/phone-cdp.mjs shot <outfile>
// The WebView must be forwarded first:
//   adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>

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

async function evaluate(send, expression) {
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

const [, , command, ...args] = process.argv;

if (command === 'eval') {
  const { ws, send } = await connect();
  const value = await evaluate(send, args.join(' '));
  console.log(JSON.stringify(value, null, 2));
  ws.close();
} else if (command === 'touch') {
  const [x1, y1, x2, y2, hold = '300'] = args.map(Number);
  const { ws, send } = await connect();
  const point = (x, y) => ({ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 });
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(x1, y1)] });
  await new Promise((r) => setTimeout(r, 30));
  await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(x2, y2)] });
  await new Promise((r) => setTimeout(r, hold));
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ws.close();
} else if (command === 'shot') {
  const { ws, send } = await connect();
  const result = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.writeFileSync(args[0], Buffer.from(result.data, 'base64'));
  ws.close();
} else {
  console.error('Unknown command');
  process.exit(1);
}
