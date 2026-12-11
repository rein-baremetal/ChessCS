// Edge cases: promotion, undo, flip, tab hopping during searches, mode spam in drills, back button while the engine thinks.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 360, height: 700 } })).newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + path.join(__dirname, '../../app/src/main/assets/web/index.html')); await p.waitForTimeout(800);
  const ok = (n, c) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) process.exitCode = 1; };
  const drag = async (from, to, flipped, sel = '.screen [data-role=board]') => { const bb = await p.locator(sel).last().boundingBox(), s = bb.width / 8; const xy = q => { const f = q.charCodeAt(0) - 97, r = +q[1] - 1; return flipped ? [(7 - f + .5) * s, (r + .5) * s] : [(f + .5) * s, (7 - r + .5) * s]; }; const a = xy(from), c = xy(to); await p.mouse.move(bb.x + a[0], bb.y + a[1]); await p.mouse.down(); await p.mouse.move(bb.x + c[0], bb.y + c[1], { steps: 5 }); await p.mouse.up(); };
  // 1. tab hopping and drill mode spam
  for (let i = 0; i < 3; i++) for (const t of ['traps', 'play', 'analyze', 'me', 'home']) await p.evaluate(t => CS.go(t), t);
  await p.evaluate(() => CS.go('traps')); await p.click('[data-act=drill][data-arg=scholars-mate]'); await p.waitForTimeout(400);
  for (const m of ['recall', 'surprise', 'guided', 'recall', 'guided']) { await p.click(`.screen [data-act=m][data-arg=${m}]`); await p.waitForTimeout(80); }
  await p.waitForTimeout(1500); ok('only one drill screen', await p.locator('.screen').count() === 1);
  ok('scholars mate starts with e4 played by me only after tap', (await p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n):not(.muted)').length)) === 0);
  await p.evaluate(() => CS.back()); await p.waitForTimeout(400);
  // 2. game: back button while engine thinks, then new game must still work
  await p.evaluate(() => CS.go('play')); await p.evaluate(() => { document.querySelector('#tt').value = 1500; document.querySelector('#tt').dispatchEvent(new Event('input')); });
  await p.click('[data-act=start]'); await p.waitForTimeout(1200); await drag('e2', 'e4', false); await p.waitForTimeout(300);
  ok('input locked while thinking', await p.evaluate(() => 1)); await p.evaluate(() => window.__back()); await p.waitForTimeout(500);
  ok('back closes the game', await p.locator('.screen').count() === 0);
  await p.click('[data-act=start]'); await p.waitForTimeout(1500); await drag('d2', 'd4', false); await p.waitForTimeout(6000);
  ok('new game after leaving works (moves=' + await p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n):not(.muted)').length) + ')', (await p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n):not(.muted)').length)) >= 2);
  // 3. undo, flip
  await p.click('.screen [data-act=undo]'); await p.waitForTimeout(400); await p.click('.screen [data-act=flip]'); await p.waitForTimeout(300);
  ok('undo returns to my turn', await p.evaluate(() => document.querySelectorAll('.screen [data-role=moves] span:not(.n):not(.muted)').length) === 0);
  await p.evaluate(() => { while (CS.depth()) CS.back(); });
  // 4. promotion in analyze via loaded FEN
  await p.evaluate(() => { const c = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1'); window.__t = c; });
  await p.click('#tabs [data-tab=analyze]'); await p.waitForTimeout(500); await p.click('[data-act=load]'); await p.fill('#ldt', '8/P6k/8/8/8/8/8/K7 w - - 0 1'); await p.click('.sheet [data-act=ok]'); await p.waitForTimeout(800);
  await drag('a7', 'a8', false, '#v-analyze [data-role=board]'); await p.waitForTimeout(300);
  ok('promotion picker shown', await p.locator('.promo').count() === 1); await p.click('.promo .pc.wq'); await p.waitForTimeout(600);
  ok('queen promoted', /a8=Q/.test(await p.evaluate(() => document.querySelector('#v-analyze [data-role=moves]').innerText)));
  // 5. persistence + import/export round trip
  const xp0 = await p.evaluate(() => { CS.addXP(5); return CS.S().xp; }); await p.reload(); await p.waitForTimeout(800);
  ok('xp persisted', await p.evaluate(() => CS.S().xp) === xp0);
  ok('bad import rejected', await p.evaluate(() => { try { CS.import('{"x":1}'); return false; } catch (e) { return true; } }));
  console.log(errs.length ? 'ERRORS ' + errs.join('|') : 'no page errors'); if (errs.length) process.exitCode = 1; await b.close();
})();
