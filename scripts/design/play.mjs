// Play handmade levels' optimal solutions in headless Chrome and check each one wins at par.
//   npm run build && npx vite preview --port 4179 &
//   npx vite-node scripts/design/solutions.ts frost- > /tmp/solutions.json
//   node scripts/design/play.mjs http://localhost:4179 /tmp/solutions.json <screenshot dir>
// Env: STEPS=1 also saves a screenshot after every move (<id>-NN.png); PEEK_AT=n holds Space after
// move n and saves <id>-peek; FRAMES=n saves n shots during the last move (<id>-frameNN.png), FRAME_MS
// apart (default 150), to see an animation mid-way (slow its constants in a throwaway build first);
// ROTATE=n turns the view n quarter turns (E) before playing, to check controls follow the screen.
// W=1366 H=682 sets the window size (default 1280x800), to see what a different screen shape shows.
// PAGES='sheet=peaks&walls;sheet=peaks&walls&gray' skips playing: it opens each query, waits for the
// world to settle and saves page-1.png, page-2.png... (for tile sheets and samples; solutions unused).
// A page starting with '/' is a path instead (PAGES='/sounds.html', the sound sheet on a dev server).
// DPR=3 renders shots at three times the pixel density, for crops of small details.
// HOWTO=padWalls skips playing too: it opens How To Play on that entry (unlocking it first) and saves
// howto-NN.png every HOWTO_MS (default 500) for HOWTO_SHOTS shots (default 16), one loop of its scene.
// MOVES='RRRRUzh' plays these instead of the solution (U D L R roll, T Tab, z undo, h the Hint key),
// for checking a mistake on screen (a fall in the dark and its rewind); with STEPS=1, a shot after each.
// A '!' sends the next key without waiting for the game to go idle, and the key before it doesn't wait
// either, waiting RUSH_MS (60) instead (MOVES='RRD!z': an undo mid-fade; RUSH_MS=400 'L!L!LrR': arrows
// during a fall, then Restart and one move);
// p and n are Previous and Next, for what carries over between levels in one page (MOVES='pnRR').
// {text} types text at the / prompt, then Enter (MOVES='{frost}': a world, a level id, a phrase).
// FRAMERATE=1 skips playing: on the first level it reports how often the scene draws after a key, idle,
// and after a minute alone (it should draw nothing then), then once a key wakes it.
// CDP_PORT=9334 moves Chrome's own port, so two of these can run side by side on one server.
// Uses CHROME (path to a Chrome/Chromium binary) or Playwright's cached Chromium. Talks to Chrome over
// the DevTools protocol with a tiny built-in WebSocket client, so it needs no npm dependencies.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const [base, solutionsFile, outDir] = process.argv.slice(2);
const solutions = JSON.parse(fs.readFileSync(solutionsFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  const dir = fs.existsSync(cache) && fs.readdirSync(cache).find((d) => d.startsWith('chromium-'));
  if (dir) return path.join(cache, dir, 'chrome-linux/chrome');
  throw new Error('No Chrome found: set CHROME=/path/to/chrome');
}

const port = Number(process.env.CDP_PORT ?? 9333);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'skytumble-play-'));
const chrome = spawn(findChrome(), [
  '--headless=new', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
// Never leave Chrome behind: a headless Chrome orphaned by a crash kept its GPU process at nine cores
// (2026-11-24). Whatever ends this script, Chrome goes with it.
const killChrome = () => {
  // Every Chrome process (browser, GPU, renderers) carries this run's profile in its command line.
  spawnSync('pkill', ['-KILL', '-f', '--', `--user-data-dir=${profile}`]);
  fs.rmSync(profile, { recursive: true, force: true });
};
process.on('exit', killChrome);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));
process.on('uncaughtException', (err) => {
  console.error(err);
  process.exit(1);
});
process.on('unhandledRejection', (err) => {
  console.error(err);
  process.exit(1);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl;
for (let i = 0; i < 40 && !wsUrl; i++) {
  await sleep(250);
  try {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    wsUrl = targets.find((t) => t.type === 'page')?.webSocketDebuggerUrl.replace('localhost', '127.0.0.1');
  } catch {
    // Chrome still starting.
  }
}
if (!wsUrl) throw new Error('Chrome did not start');
const u = new URL(wsUrl);
const sock = await new Promise((resolve, reject) => {
  const req = http.request({
    host: u.hostname, port: u.port, path: u.pathname,
    headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64') },
  });
  req.on('upgrade', (_res, s) => resolve(s));
  req.on('error', reject);
  req.end();
});

let buf = Buffer.alloc(0);
const pending = new Map();
sock.on('data', (d) => {
  buf = Buffer.concat([buf, d]);
  for (;;) {
    if (buf.length < 2) return;
    let len = buf[1] & 0x7f, off = 2;
    if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
    if (buf.length < off + len) return;
    const msg = JSON.parse(buf.subarray(off, off + len).toString());
    buf = buf.subarray(off + len);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  }
});

let nextId = 1;
function send(method, params = {}) {
  const id = nextId++;
  const payload = Buffer.from(JSON.stringify({ id, method, params }));
  const mask = crypto.randomBytes(4);
  let header;
  if (payload.length < 126) header = Buffer.from([0x81, 0x80 | payload.length]);
  else if (payload.length < 65536) { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0x80 | 126; header.writeUInt16BE(payload.length, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x81; header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(payload.length), 2); }
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  sock.write(Buffer.concat([header, mask, masked]));
  return new Promise((r) => pending.set(id, r));
}
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${outDir}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.result?.value;
const key = (code) => evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}' }))`);

const codes = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const screenCodes = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
// Controls follow the screen, and the camera can turn over: ask the game which key rolls which way.
const keyFor = async (dir) => {
  const k = await evalJs(`window.skytumbleKeyFor ? window.skytumbleKeyFor('${dir}') : -1`);
  return k >= 0 ? screenCodes[k] : codes[dir];
};
const peekAt = process.env.PEEK_AT ? Number(process.env.PEEK_AT) : -1;
const frames = Number(process.env.FRAMES ?? 0);
await send('Emulation.setDeviceMetricsOverride', { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 800), deviceScaleFactor: Number(process.env.DPR ?? 1), mobile: false });
let failed = 0;
let keyMismatches = 0;
// Which moves start on the ceiling, from <solutions>.layers.json when solutions.ts wrote one.
const arrows = fs.existsSync(solutionsFile.replace(/\.json$/, '.layers.json'))
  ? JSON.parse(fs.readFileSync(solutionsFile.replace(/\.json$/, '.layers.json'), 'utf8'))
  : {};
const titleUp = () => evalJs("document.getElementById('arrival').classList.contains('show')");
const untilTitle = async () => {
  for (let i = 0; i < 50 && !(await titleUp()); i++) await sleep(100);
  return titleUp();
};
if (process.env.FRAMERATE === '1') {
  // How often the scene draws on the first level given: just after a key, idle, and asleep (no input
  // for a minute, when it should draw nothing and pause the page's clouds), then woken by a key again.
  const id = Object.keys(solutions)[0];
  await send('Page.navigate', { url: `${base}/?level=${id}&dev` });
  await sleep(4000);
  const poke = () => evalJs("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))");
  const fps = async (ms) => {
    const a = await evalJs('window.skytumbleFrames()');
    await sleep(ms);
    return Math.round((((await evalJs('window.skytumbleFrames()')) - a) * 1000) / ms);
  };
  await poke();
  console.log(`${id}  after a key: ${await fps(1000)} fps`);
  await sleep(3000);
  console.log(`${id}  idle: ${await fps(3000)} fps`);
  await sleep(56_000);
  const asleep = await evalJs("document.body.classList.contains('asleep')");
  console.log(`${id}  after a minute alone: ${await fps(3000)} fps, clouds ${asleep ? 'paused' : 'NOT paused'}`);
  await poke();
  console.log(`${id}  woken by a key: ${await fps(1000)} fps`);
} else if (process.env.PAGES) {
  const pages = process.env.PAGES.split(';').filter(Boolean);
  for (const [i, q] of pages.entries()) {
    // A query (`sheet=peaks`) opens the game; a path (`/sounds.html`, on the dev server) opens that page.
    const url = q.startsWith('/') ? `${base}${q}` : `${base}/?${q}`;
    await send('Page.navigate', { url });
    // PAGE_JS runs on each page once it has loaded, to open a screen before the shot (the Labs, say);
    // what it returns, if anything, is printed (JSON for objects).
    if (process.env.PAGE_JS) {
      await sleep(1500);
      const value = await evalJs(process.env.PAGE_JS);
      if (value !== undefined && value !== null) console.log(typeof value === 'string' ? value : JSON.stringify(value));
    }
    await sleep(Number(process.env.SETTLE ?? 4000));
    await shot(`page-${i + 1}`);
    console.log(`page-${i + 1}.png  ${url}`);
  }
} else if (process.env.HOWTO) {
  const id = process.env.HOWTO;
  // How To Play's entries open with their worlds; dev mode opens them all.
  await send('Page.navigate', { url: `${base}/?dev` });
  await sleep(1500);
  await evalJs(`(() => {
    const p = JSON.parse(localStorage.getItem('skytumble.progress') || '{"version":1}');
    p.seen = [...(p.seen || []), '${id}'];
    localStorage.setItem('skytumble.progress', JSON.stringify(p));
  })()`);
  await send('Page.reload');
  await sleep(2500);
  await evalJs("document.querySelector('[data-action=howto]').click()");
  await sleep(400);
  const found = await evalJs(`(() => {
    const b = document.querySelector('[data-mechanic="${id}"]');
    if (!b || b.disabled) return false;
    // How To Play's sections: open the entry's own first (closing the others).
    if (b.hidden) document.querySelector('[data-section="' + b.dataset.in + '"]').click();
    b.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    return true;
  })()`);
  if (!found) {
    console.log(`no open How To Play entry "${id}"`);
    failed++;
  } else {
    for (let i = 1; i <= Number(process.env.HOWTO_SHOTS ?? 16); i++) {
      await sleep(Number(process.env.HOWTO_MS ?? 500));
      await shot(`howto-${String(i).padStart(2, '0')}`);
    }
    console.log(await evalJs("document.querySelector('#howto .howto-text').textContent"));
  }
} else if (process.env.TITLE_CHECK === '1') {
  // Walk through when the chapter title should and shouldn't show.
  const check = (what, ok) => {
    console.log(`${ok ? 'ok    ' : 'FAILED'} ${what}`);
    if (!ok) failed++;
  };
  const settle = () => sleep(2200);
  await send('Page.navigate', { url: `${base}/?level=frost-04&dev` });
  check('fresh page load shows the title', await untilTitle());
  // The photograph is slow enough for the title to lift meanwhile, so load again before the key.
  await shot('title-frost');
  await send('Page.navigate', { url: `${base}/?level=frost-04&dev` });
  await sleep(300);
  await untilTitle();
  check('the title is up as the key goes down', await titleUp());
  await key('ArrowUp');
  await sleep(150);
  check('a key skips it', !(await titleUp()));
  check('and does not count as a move', (await evalJs("document.getElementById('moves').textContent")) === '0');
  await settle();
  await key('KeyN');
  await sleep(600);
  check('next level in the same chapter: no title', !(await titleUp()));
  await send('Page.navigate', { url: `${base}/?level=frost-20&dev` });
  await untilTitle();
  for (let i = 0; i < 80 && (await titleUp()); i++) await sleep(100); // a slow load holds it up, and a key would only skip it
  await sleep(1000);
  await key('KeyN');
  check('next level in a new chapter: title', await untilTitle());
  check('it names the new chapter', (await evalJs("document.querySelector('#arrival .ar-name').textContent")) === 'Windy Peaks');
  await sleep(3200);
  check('it lifts by itself', !(await titleUp()));
  await send('Page.navigate', { url: `${base}/?tier=easy&seed=abc` });
  await sleep(1500);
  check('Easy has no title', !(await titleUp()));
  await send('Page.navigate', { url: `${base}/?sheet=forest` });
  await sleep(1500);
  check('the tile sheet has no title', !(await titleUp()));
  await send('Page.navigate', { url: `${base}/` });
  await sleep(2500);
  check('landing on the main menu: no title', !(await titleUp()));
  await evalJs("document.querySelector('[data-action=tutorial]').click()");
  await sleep(300);
  await evalJs("document.querySelector('[data-action=tutorial-01]').click()");
  check('leaving it for a level: title', await untilTitle());
} else
for (const [id, solved] of Object.entries(solutions)) {
  const letters = { U: 'up', D: 'down', L: 'left', R: 'right', T: 'swap', z: 'KeyZ', h: 'KeyH', p: 'KeyP', n: 'KeyN', r: 'KeyR', '!': 'rush' };
  // {text} types text at the / prompt and presses Enter (MOVES='{cay-03}R').
  const moves = process.env.MOVES ? process.env.MOVES.match(/\{[^}]*\}|./gu).map((c) => (c.startsWith('{') ? c : letters[c])) : solved;
  // Worlds open on stars and this profile has none: dev mode skips the locks (DESIGN.md *World locks*).
  // Its corner stays out of the shots unless QUERY asks for dev.
  await send('Page.navigate', { url: `${base}/?level=${id}&dev${process.env.QUERY ? `&${process.env.QUERY}` : ''}` });
  // A fresh load shows the chapter title, then the island rises. On a slow load the title comes late,
  // so wait for it to appear before waiting for it to go: any key sent during it would only skip it.
  await untilTitle();
  while (await titleUp()) await sleep(100);
  if (!/(^|&)dev(&|$)/.test(process.env.QUERY ?? '')) await evalJs("document.head.insertAdjacentHTML('beforeend', '<style>#dev{display:none!important}</style>')");
  await sleep(1300);
  for (let r = 0; r < Number(process.env.ROTATE ?? 0); r++) await key('KeyE');
  if (process.env.ROTATE) await sleep(800);
  await shot(`${id}-start`);
  // Each key waits until the game is idle: chained motions and flips can take several seconds, and a
  // flip turns the camera, which changes which arrow rolls which way.
  const idle = async () => {
    for (let t = 0; t < 100 && !(await evalJs('window.skytumbleIdle?.() ?? true')); t++) await sleep(100);
    await sleep(150);
  };
  let rush = false;
  for (const [i, m] of moves.entries()) {
    if (m === 'rush') {
      rush = true;
      continue;
    }
    if (!rush) await idle();
    rush = false;
    // Typing at the / prompt, from MOVES: each character as its key, then Enter.
    if (m.startsWith('{')) {
      const type = (k, code) => evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, code: ${JSON.stringify(code)} }))`);
      await type('/', 'Slash');
      for (const ch of m.slice(1, -1)) await type(ch, '');
      if (process.env.STEPS === '1') await shot(`${id}-${String(i + 1).padStart(2, '0')}-typed`);
      await type('Enter', 'Enter');
      await sleep(2500);
      if (process.env.STEPS === '1') await shot(`${id}-${String(i + 1).padStart(2, '0')}`);
      continue;
    }
    // Undo and the Hint key, from MOVES.
    if (m.startsWith('Key')) {
      await key(m);
      // Previous and Next load a level: wait for its island to rise.
      await sleep(m === 'KeyP' || m === 'KeyN' ? 2500 : 700);
      if (process.env.STEPS === '1') await shot(`${id}-${String(i + 1).padStart(2, '0')}`);
      continue;
    }
    // A swap is Tab, and never counts as a move.
    if (m === 'swap') {
      await key('Tab');
      await sleep(250);
      continue;
    }
    const k = await keyFor(m);
    // SOLUTIONS.md writes each move as its key at the starting view (↑/↓ swapped on the ceiling):
    // say so if the game disagrees.
    const onCeiling = arrows[id]?.[i]?.ceiling;
    const expected = onCeiling ? { ...codes, up: 'ArrowDown', down: 'ArrowUp' }[m] : codes[m];
    if (!process.env.ROTATE && !process.env.MOVES && arrows[id] && k !== expected) {
      keyMismatches++;
      console.log(`${id} move ${i + 1}: the game rolls ${m} with ${k}, SOLUTIONS.md says ${expected}`);
    }
    await key(k);
    if (frames && i === Number(process.env.FRAMES_AT ?? moves.length) - 1) {
      // FRAMES=n: n shots during the last move (or move FRAMES_AT), FRAME_MS apart, to see an animation mid-way.
      for (let f = 1; f <= frames; f++) {
        await sleep(Number(process.env.FRAME_MS ?? 150));
        await shot(`${id}-frame${String(f).padStart(2, '0')}`);
      }
    } else if (moves[i + 1] === 'rush') {
      await sleep(Number(process.env.RUSH_MS ?? 60));
    } else {
      await sleep(200);
      await idle();
    }
    if (process.env.STEPS === '1') await shot(`${id}-${String(i + 1).padStart(2, '0')}`);
    if (i + 1 === peekAt) {
      await key('Space');
      await sleep(900);
      await shot(`${id}-peek`);
      await evalJs(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))`);
      await sleep(900);
    }
  }
  await sleep(900);
  await shot(`${id}-end`);
  const won = !(await evalJs("document.getElementById('win').classList.contains('hidden')"));
  const count = await evalJs("document.getElementById('moves').textContent");
  const par = moves.filter((m) => m !== 'swap' && !m.startsWith('{')).length;
  console.log(`${id.padEnd(12)} ${won ? 'WON' : 'NOT WON'}  ${count} moves / par ${par}`);
  if (!won) failed++;
}
// Wait for Chrome to exit before deleting its profile: it keeps writing there while shutting down.
await new Promise((resolve) => {
  chrome.once('exit', resolve);
  chrome.kill();
});
try {
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch {
  // Chrome sometimes still holds files there; the OS cleans its temp dir eventually.
}
if (keyMismatches) console.log(`${keyMismatches} moves where SOLUTIONS.md's arrows differ from the game's keys`);
process.exit(failed || keyMismatches ? 1 : 0);
