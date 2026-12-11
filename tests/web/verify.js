// Legality and shape checks for every trap line and finish.
const { Chess } = require('/home/claude/chesscs/node_modules/chess.js');
const { TRAPS, FINISHES } = require('../../web/traps.js');
let bad = 0, leaves = 0;
const fail = m => { bad++; console.log('FAIL', m); };

function walk(trap, node, game, ply, path) {
  const mv = game.move(node.san);
  const here = path.concat(node.san);
  if (!mv) { fail(trap.id + ' illegal: ' + here.join(' ')); return; }
  const mine = (ply % 2 === 0) === (trap.side === 'w');
  if (node.san.endsWith('#') !== game.in_checkmate()) fail(trap.id + ' mate flag mismatch at ' + here.join(' '));
  if (node.kids) {
    if (!mine && node.kids.length !== 1) fail(trap.id + ' I have ' + node.kids.length + ' moves to choose from after: ' + here.join(' '));
    if (node.end) fail(trap.id + ' inner node has end: ' + here.join(' '));
    node.kids.forEach(k => walk(trap, k, new Chess(game.fen()), ply + 1, here));
  } else {
    leaves++;
    if (!node.end) fail(trap.id + ' leaf without end: ' + here.join(' '));
    if (node.end === 'mate' && !game.in_checkmate()) fail(trap.id + ' end=mate but no mate: ' + here.join(' '));
  }
}
TRAPS.forEach(t => {
  if (t.lines.length < 1) fail(t.id + ' has no lines');
  const first = t.side === 'w' ? t.lines.length === 1 : true;
  if (!first) fail(t.id + ' White trap must start with one move');
  t.lines.forEach(n => walk(t, n, new Chess(), 0, []));
  console.log('ok trap', t.id);
});
FINISHES.forEach(f => {
  const g = new Chess(f.fen);
  const first = g.moves({ verbose: true }).filter(m => { g.move(m); const mate = g.in_checkmate(); g.undo(); return mate; });
  f.solution.forEach(s => { if (!g.move(s)) fail(f.id + ' illegal ' + s); });
  if (!g.in_checkmate()) fail(f.id + ' does not end in mate');
  else console.log('ok finish', f.id, f.solution.length === 1 ? '(mate in 1, ' + first.length + ' mating move' + (first.length > 1 ? 's' : '') + ')' : '(mate in ' + Math.ceil(f.solution.length / 2) + ')');
});
console.log(leaves + ' leaves checked,', bad + ' problems');
process.exit(bad ? 1 : 0);
