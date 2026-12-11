// node explore.js "d4 e5 dxe5 Nc6 ..."  -> prints eval (white view) after each ply
const { Chess } = require('/home/claude/chesscs/node_modules/chess.js');
const sf = require('./sf.js');
(async () => {
  const e = sf.open(); await e.init();
  const g = new Chess();
  const moves = process.argv[2].split(/\s+/).filter(Boolean);
  let ply = 0;
  for (const m of moves) {
    const mv = g.move(m);
    if (!mv) { console.log('ILLEGAL', m, 'at ply', ply); break; }
    ply++;
    const r = await e.eval(g.fen(), +(process.argv[3] || 13));
    const white = g.turn() === 'w' ? r.cp : -r.cp;
    console.log(String(ply).padStart(2), mv.san.padEnd(8), String(white).padStart(6), g.in_checkmate() ? 'MATE' : '', ' best:' + r.best);
  }
  e.kill();
})();
