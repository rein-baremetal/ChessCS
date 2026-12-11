// Drives the built page in Chromium at phone size. Built-in engine mode (no AndroidEngine).
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.join(__dirname, '../../app/src/main/assets/web/index.html');
const SHOTS = process.env.SHOTS || '/tmp/shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, colorScheme: process.env.DARK ? 'dark' : 'light' });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.goto(URL); await p.waitForTimeout(1200);
  const ok = (n, c) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) process.exitCode = 1; };
  const shot = n => p.screenshot({ path: `${SHOTS}/${n}.png` });
  const overflow = async n => { const o = await p.evaluate(() => { const bad = []; document.querySelectorAll('.view.on *, .screen *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.chips,.pv,.mv,.pc,.board,.promo,.arrows')) bad.push(e.className + ':' + Math.round(r.right)); }); return bad.slice(0, 5); }); ok('no overflow ' + n + ' ' + JSON.stringify(o), o.length === 0); };
  ok('home rendered', await p.locator('#v-home h1').count() === 1); await shot('home'); await overflow('home');
  for (const t of ['traps', 'play', 'analyze', 'me']) { await p.click(`#tabs [data-tab=${t}]`); await p.waitForTimeout(500); await shot(t); await overflow(t); }
  // Drill: Fool's mate as Black, guided
  await p.click('#tabs [data-tab=traps]'); await p.waitForTimeout(300);
  await p.click('[data-act=drill][data-arg=fools-mate]'); await p.waitForTimeout(1600);
  const mvPlay = async (f, t) => { const bb = await p.locator('.screen [data-role=board]').boundingBox(); const flip = await p.evaluate(() => 0); return bb; };
  const drag = async (from, to, flipped) => { const bb = await p.locator('.screen [data-role=board]').boundingBox(), s = bb.width / 8; const xy = sq => { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return flipped ? [(7 - f + .5) * s, (r + .5) * s] : [(f + .5) * s, (7 - r + .5) * s]; }; const a = xy(from), c = xy(to); await p.mouse.move(bb.x + a[0], bb.y + a[1]); await p.mouse.down(); await p.mouse.move(bb.x + (a[0] + c[0]) / 2, bb.y + (a[1] + c[1]) / 2, { steps: 4 }); await p.mouse.move(bb.x + c[0], bb.y + c[1], { steps: 4 }); await p.mouse.up(); };
  await shot('drill-start'); await overflow('drill');
  await drag('e7', 'e5', true); await p.waitForTimeout(1200);
  await drag('d8', 'h4', true); await p.waitForTimeout(1200);
  const coach = await p.locator('.screen [data-role=coach]').innerText(); ok('fools mate completes: ' + coach.replace(/\n/g, ' ').slice(0, 60), /Checkmate/.test(coach));
  await shot('drill-done');
  ok('xp awarded', await p.evaluate(() => CS.S().xp) >= 10);
  await p.evaluate(() => CS.back()); await p.waitForTimeout(500);
  // All lines sheet + engine check
  await p.click('[data-act=drill][data-arg=fools-mate]'); await p.waitForTimeout(500);
  await p.click('[data-act=lines]'); await p.waitForTimeout(500); await p.click('[data-act=chk]'); await p.waitForTimeout(4000);
  const ev = await p.locator('[data-ev]').allInnerTexts(); ok('line evals shown ' + JSON.stringify(ev), ev.every(x => x.length > 0)); await shot('lines');
  await p.evaluate(() => { CS.back(); CS.back(); }); await p.waitForTimeout(500);
  // Mate puzzle
  await p.click('[data-act=mode][data-arg=mates]'); await p.waitForTimeout(300); await shot('mates');
  await p.click('[data-act=mate][data-arg=back-rank]'); await p.waitForTimeout(500); await drag('d1', 'd8', false); await p.waitForTimeout(700);
  ok('mate solved', /Checkmate/.test(await p.locator('.screen [data-role=coach]').innerText())); await shot('mate-solved');
  await p.evaluate(() => { CS.back(); }); await p.waitForTimeout(400);
  // Game vs engine
  await p.click('#tabs [data-tab=play]'); await p.waitForTimeout(300); await p.evaluate(() => { document.querySelector('#elo').value = 1400; document.querySelector('#elo').dispatchEvent(new Event('input')); document.querySelector('#tt').value = 200; document.querySelector('#tt').dispatchEvent(new Event('input')); });
  await p.click('[data-act=start]'); await p.waitForTimeout(1500);
  await drag('e2', 'e4', false); await p.waitForTimeout(4500);
  const n1 = await p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n)').length); ok('engine replied (moves=' + n1 + ')', n1 >= 2);
  await shot('game'); await overflow('game');
  const sans = ['d2d4', 'g1f3', 'b1c3'];
  await drag('d2', 'd4', false); await p.waitForTimeout(4500);
  const n2 = await p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n)').length); ok('second exchange (moves=' + n2 + ')', n2 >= 4);
  const coachG = await p.locator('.screen [data-role=coach]').innerText(); console.log('coach:', coachG.replace(/\n/g, ' ').slice(0, 140));
  await p.click('[data-act=resign]'); await p.waitForTimeout(800); await shot('report');
  ok('report sheet', await p.locator('.sheet').innerText().then(t => /accuracy/i.test(t)));
  await p.click('[data-act=rev]'); await p.waitForTimeout(800); await shot('review'); await overflow('review');
  await p.evaluate(() => { while (CS.depth()) CS.back(); }); await p.waitForTimeout(500);
  // Analyze
  await p.click('#tabs [data-tab=analyze]'); await p.waitForTimeout(3000); await shot('analyze2');
  const lines = await p.locator('#v-analyze .ln').count(); ok('analyze shows lines (' + lines + ')', lines >= 1);
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
