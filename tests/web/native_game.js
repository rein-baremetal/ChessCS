// Plays a game in the real interface with a fake AndroidEngine wired to a real Stockfish process.
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const BIN = process.env.SF_JS || '/home/claude/chesscs/node_modules/stockfish/bin/stockfish-19-lite-single.js';
(async () => {
  const proc = spawn('node', [BIN]); let buf = '';
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 780 } })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.exposeFunction('__nodeSend', c => proc.stdin.write(c + '\n'));
  proc.stdout.on('data', d => { buf += d; const parts = buf.split('\n'); buf = parts.pop(); const l = parts.filter(Boolean); if (l.length) p.evaluate(x => window.__sfLines && window.__sfLines(x), l).catch(() => { }); });
  await p.addInitScript(() => { window.AndroidEngine = { send: c => window.__nodeSend(c), start: () => setTimeout(() => window.__sfReady(JSON.stringify({ ok: true, nets: {}, cores: 4, abi: 'arm64-v8a' })), 100), haptic() { }, version: () => 'test', share() { }, copy() { }, setBars() { } }; });
  await p.goto('file://' + path.join(__dirname, '../../app/src/main/assets/web/index.html')); await p.waitForTimeout(1500);
  const ok = (n, c) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) process.exitCode = 1; };
  ok('home shows native engine', /Stockfish/.test(await p.locator('#v-home').innerText()));
  await p.evaluate(() => CS.go('play')); await p.evaluate(() => { document.querySelector('#tt').value = 300; document.querySelector('#tt').dispatchEvent(new Event('input')); }); await p.click('[data-act=start]'); await p.waitForTimeout(1500);
  const drag = async (from, to) => { const bb = await p.locator('.screen [data-role=board]').boundingBox(), s = bb.width / 8; const xy = q => [(q.charCodeAt(0) - 97 + .5) * s, (8 - +q[1] + .5) * s]; const a = xy(from), c = xy(to); await p.mouse.move(bb.x + a[0], bb.y + a[1]); await p.mouse.down(); await p.mouse.move(bb.x + c[0], bb.y + c[1], { steps: 5 }); await p.mouse.up(); };
  const cnt = () => p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n):not(.muted)').length);
  await drag('e2', 'e4'); await p.waitForTimeout(3500); ok('engine replied', await cnt() === 2);
  await drag('f1', 'c4'); await p.waitForTimeout(3500); ok('second exchange', await cnt() === 4);
  await drag('d1', 'h5'); await p.waitForTimeout(3500);
  const c = await p.locator('.screen [data-role=coach]').innerText(); console.log('coach:', c.replace(/\n/g, ' ').slice(0, 150));
  await p.click('[data-act=resign]'); await p.waitForTimeout(800);
  const rep = await p.locator('.sheet').innerText(); ok('report with accuracy', /accuracy/i.test(rep)); console.log(rep.replace(/\n+/g, ' | ').slice(0, 160));
  console.log(errs.length ? 'ERRORS ' + errs.join('|') : 'no page errors'); if (errs.length) process.exitCode = 1; proc.kill(); await b.close();
})();
