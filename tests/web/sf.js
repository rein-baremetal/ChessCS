// Tiny helper: talks UCI to the Stockfish that ships as an npm package (WebAssembly) so tests can use a real engine.
const { spawn } = require('child_process');
const path = require('path');
const BIN = process.env.SF_JS || '/home/claude/chesscs/node_modules/stockfish/bin/stockfish-19-lite-single.js';
function open() {
  const p = spawn('node', [BIN]);
  let buf = '', waiter = null;
  p.stdout.on('data', d => { buf += d; check(); });
  function check() { if (waiter && waiter.re.test(buf)) { const w = waiter; waiter = null; const b = buf; buf = ''; w.res(b); } }
  const send = c => p.stdin.write(c + '\n');
  const until = re => new Promise(res => { waiter = { re, res }; check(); });
  return {
    send, until, kill: () => p.kill(),
    async init() { send('uci'); await until(/uciok/); send('isready'); await until(/readyok/); },
    // returns {cp (side to move view, mate => +/-10000), best, pv}
    async eval(fen, depth = 14) {
      send('position fen ' + fen); send('go depth ' + depth);
      const out = await until(/bestmove/);
      const infos = [...out.matchAll(/info depth (\d+).*?score (cp|mate) (-?\d+).*? pv (.*)/g)];
      const last = infos[infos.length - 1];
      let cp = 0, pv = '';
      if (last) { cp = last[2] === 'mate' ? (last[3] > 0 ? 10000 : -10000) : +last[3]; pv = last[4]; }
      const best = /bestmove (\S+)/.exec(out)[1];
      return { cp, best, pv };
    }
  };
}
module.exports = { open };
