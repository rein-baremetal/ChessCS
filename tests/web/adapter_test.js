// Runs web/uci.js in headless Chromium against a REAL Stockfish. The page gets a fake AndroidEngine whose
// send() forwards UCI to a Node process and whose output comes back through window.__sfLines, exactly as
// the Android app does it.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const BIN = process.env.SF_JS || '/home/claude/chesscs/node_modules/stockfish/bin/stockfish-19-lite-single.js';
(async () => {
  const proc = spawn('node', [BIN]); let buf = '';
  const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.exposeFunction('__nodeSend', cmd => proc.stdin.write(cmd + '\n'));
  proc.stdout.on('data', d => { buf += d; const parts = buf.split('\n'); buf = parts.pop(); const lines = parts.filter(Boolean); if (lines.length) p.evaluate(l => window.__sfLines(l), lines).catch(() => { }); });
  await p.setContent('<html><body></body></html>');
  await p.evaluate(() => {
    window.AndroidEngine = { send: c => window.__nodeSend(c), start: () => setTimeout(() => window.__sfReady(JSON.stringify({ ok: true, nets: {}, cores: 4, abi: 'x86_64' })), 50) };
  });
  for (const f of ['web/chess.min.js', 'web/engine-js.js', 'web/uci.js']) await p.addScriptTag({ content: fs.readFileSync(__dirname + '/../../' + f, 'utf8') });
  const t = async (name, fn) => { try { const r = await fn(); console.log('ok  ', name, r === undefined ? '' : JSON.stringify(r)); } catch (e) { console.log('FAIL', name, e.message); process.exitCode = 1; } };
  await t('init picks the native engine', () => p.evaluate(async () => { const r = await SF.init(); if (r.mode !== 'native') throw new Error(JSON.stringify(r)); return r; }));
  await t('depth search returns best + score', () => p.evaluate(async () => { const r = await SF.go('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 10 }).promise; if (!r.best || !r.lines.length || r.lines[0].cp == null) throw new Error(JSON.stringify(r)); return { best: r.best, depth: r.depth, cp: r.lines[0].cp }; }));
  await t('multipv 3 gives three lines', () => p.evaluate(async () => { const r = await SF.go('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', { depth: 10, multipv: 3 }).promise; if (r.lines.length !== 3) throw new Error('lines ' + r.lines.length); return r.lines.map(l => l.pv[0]); }));
  await t('mate score is parsed', () => p.evaluate(async () => { const r = await SF.go('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', { depth: 8 }).promise; if (r.lines[0].mate !== 1 || r.best !== 'd1d8') throw new Error(JSON.stringify(r.lines[0]) + r.best); return r.best; }));
  await t('checkmated position has no best move', () => p.evaluate(async () => { const r = await SF.go('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', { depth: 5 }).promise; if (r.best !== null || r.lines[0].mate !== 0) throw new Error(JSON.stringify(r)); return 'none'; }));
  await t('limited strength still answers (Elo 1400)', () => p.evaluate(async () => { const r = await SF.go('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { movetime: 200, elo: 1400 }).promise; if (!r.best) throw new Error('no move'); return r.best; }));
  await t('searches queue in order and replace cancels', () => p.evaluate(async () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    const a = SF.go(fen, { movetime: 3000, replace: true });
    await new Promise(r => setTimeout(r, 150));
    const t0 = Date.now(); const b = SF.go(fen, { depth: 6, replace: true });
    const [ra, rb] = await Promise.all([a.promise, b.promise]);
    if (!ra.cancelled) throw new Error('first not cancelled'); if (!rb.best) throw new Error('second has no move');
    if (Date.now() - t0 > 2500) throw new Error('took ' + (Date.now() - t0)); return { cancelled: ra.cancelled, second: rb.best };
  }));
  await t('white-view conversion', () => p.evaluate(() => { const v = SF.white({ cp: 120, mate: null }, 'x b - - 0 1'.replace('x', '8/8/8/8/8/8/8/8')); if (v !== -120) throw new Error(String(v)); return v; }));
  await t('newGame completes', () => p.evaluate(async () => { await SF.newGame(); return 'done'; }));
  console.log(errs.length ? 'PAGE ERRORS ' + errs.join('|') : 'no page errors');
  proc.kill(); await b.close();
})();
