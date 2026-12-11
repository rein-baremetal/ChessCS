// Asks Stockfish whether every trap leaf really is as good for me as its end label says.
const { Chess } = require('/home/claude/chesscs/node_modules/chess.js');
const { TRAPS } = require('../../web/traps.js');
const sf = require('./sf.js');
const WANT = { win: 250, edge: 40, avoided: -80, playable: -150 };
function leaves(node, g, path, acc) {
  g.move(node.san); const p = path.concat(node.san);
  if (!node.kids) acc.push({ fen: g.fen(), turn: g.turn(), end: node.end, path: p });
  else node.kids.forEach(k => leaves(k, new Chess(g.fen()), p, acc));
}
(async () => {
  const e = sf.open(); await e.init();
  let bad = 0, n = 0;
  for (const t of TRAPS) for (const root of t.lines) {
    const acc = []; leaves(root, new Chess(), [], acc);
    for (const l of acc) {
      if (l.end === 'mate') continue;
      const r = await e.eval(l.fen, 14);
      const mine = l.turn === t.side ? r.cp : -r.cp;
      const ok = mine >= WANT[l.end]; n++;
      if (!ok) bad++;
      console.log((ok ? 'ok  ' : 'LOW ') + t.id.padEnd(20) + l.end.padEnd(9) + String(mine).padStart(6) + '  ' + l.path.slice(-3).join(' '));
    }
  }
  console.log(n + ' leaves checked by Stockfish,', bad + ' too weak');
  e.kill(); process.exit(bad ? 1 : 0);
})();
