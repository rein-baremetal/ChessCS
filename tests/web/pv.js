// node pv.js "<moves>" [depth] -> final eval, best move and PV in SAN from the position after the moves
const { Chess } = require('/home/claude/chesscs/node_modules/chess.js');
const sf = require('./sf.js');
(async () => {
  const e = sf.open(); await e.init();
  const g = new Chess();
  for (const m of process.argv[2].split(/\s+/).filter(Boolean)) if (!g.move(m)) { console.log('ILLEGAL', m); process.exit(1); }
  const r = await e.eval(g.fen(), +(process.argv[3] || 16));
  const h = new Chess(g.fen()); const san = [];
  for (const u of r.pv.split(' ')) { const mv = h.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!mv) break; san.push(mv.san); }
  console.log('turn', g.turn(), 'cp', r.cp, 'PV', san.join(' '));
  e.kill();
})();
