/* Chess CS game logic: analysis helpers, move classification, plain-language coaching, trap index. */
(function () {
  'use strict';
  var CS = window.CS;
  var NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  CS.NAMES = NAMES;
  CS.CLS = { best: 'Best', good: 'Good', inacc: 'Inaccuracy', mist: 'Mistake', blun: 'Blunder', book: 'Book', brill: 'Brilliant' };
  CS.fen4 = function (fen) { return fen.split(' ').slice(0, 4).join(' '); };
  CS.eloLabel = function (e) { return e >= 3190 ? 'Full strength' : e < 1500 ? 'Beginner' : e < 1800 ? 'Club player' : e < 2100 ? 'Advanced' : e < 2400 ? 'Expert' : e < 2800 ? 'Master' : 'Super GM'; };
  CS.fmtEval = function (w) {
    if (w == null) return '–';
    if (Math.abs(w) >= 9000) { var n = 10000 - Math.abs(w); return (w > 0 ? '+' : '−') + (n === 0 ? 'M' : '#' + n); }
    var v = w / 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  };

  // Analyse a position at full strength. Returns { promise, cancel } and the promise gives { w, best, mate, lines, depth } with w from White's side.
  CS.analyze = function (fen, o) {
    o = o || {};
    var c = new Chess(fen);
    if (c.game_over()) {
      var mated = c.in_checkmate();
      return { promise: Promise.resolve({ w: mated ? (c.turn() === 'w' ? -10000 : 10000) : 0, best: null, mate: mated ? 0 : null, lines: [], depth: 0, term: true }), cancel: function () { } };
    }
    var h = SF.go(fen, { movetime: o.movetime || 250, depth: o.depth, multipv: o.multipv || 1, replace: o.replace, onInfo: o.onInfo ? function (lines, d) { o.onInfo(lines, d); } : null });
    return { cancel: h.cancel, promise: h.promise.then(function (r) {
      if (r.cancelled) return { cancelled: true };
      var l = r.lines[0] || { cp: 0, mate: null };
      return { w: SF.white(l, fen), best: r.best, mate: l.mate, lines: r.lines, depth: r.depth };
    }) };
  };

  CS.classify = function (wBefore, wAfter, color, uci, bestUci) {
    var sg = color === 'w' ? 1 : -1, pb = SF.winPct(sg * wBefore), pa = SF.winPct(sg * wAfter), loss = Math.max(0, pb - pa);
    var cls = uci === bestUci || loss <= 2 ? 'best' : loss <= 5 ? 'good' : loss <= 10 ? 'inacc' : loss <= 20 ? 'mist' : 'blun';
    return { cls: cls, loss: loss, acc: CS.clamp(103.1668 * Math.exp(-0.04354 * loss) - 3.1669, 0, 100) };
  };
  CS.uciSan = function (fen, uci) {
    if (!uci) return '';
    try { var c = new Chess(fen), m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return m ? m.san : uci; } catch (e) { return uci; }
  };
  CS.pvSan = function (fen, pv, max) {
    var c = new Chess(fen), out = [];
    for (var i = 0; i < pv.length && i < (max || 8); i++) { var m = c.move({ from: pv[i].slice(0, 2), to: pv[i].slice(2, 4), promotion: pv[i][4] }); if (!m) break; out.push({ san: m.san, fen: c.fen(), uci: pv[i], turnBefore: m.color }); }
    return out;
  };

  // Plain-language reason for a move's grade.
  CS.explain = function (prevFen, mv, g, afterEval, beforeEval, afterFen) {
    var best = beforeEval && beforeEval.best ? CS.uciSan(prevFen, beforeEval.best) : '', played = mv.san, t = [];
    var drop = (g.loss).toFixed(0);
    if (g.cls === 'best') return mv.captured && best === played ? 'The best move here. It wins a ' + NAMES[mv.captured] + '.' : 'The best move in this position.';
    if (g.cls === 'good') return 'A good move, close to the engine choice' + (best && best !== played ? ' (' + best + ').' : '.');
    var why = '';
    if (afterEval && afterEval.best && afterFen) {
      var c = new Chess(afterFen), r = c.move({ from: afterEval.best.slice(0, 2), to: afterEval.best.slice(2, 4), promotion: afterEval.best[4] });
      if (r) {
        if (c.in_checkmate()) why = 'It allows ' + r.san + ', which is checkmate. ';
        else if (r.captured) why = 'It lets the opponent play ' + r.san + ' and take your ' + NAMES[r.captured] + '. ';
        else if (c.in_check()) why = 'It allows ' + r.san + ' with check and a strong attack. ';
        else why = 'It gives the opponent the strong reply ' + r.san + '. ';
      }
    }
    if (afterEval && Math.abs(beforeEval ? beforeEval.w : 0) >= 9000 && g.cls !== 'good') why = 'You had a forced mate and let it slip. ' + why;
    return why + (best && best !== played ? 'Better was ' + best + '.' : '');
  };

  /* ---------- trap index ---------- */
  var idx = null;
  CS.trapIndex = function () {
    if (idx) return idx; idx = {};
    CSDATA.TRAPS.forEach(function (tp) {
      function walk(c, nodes, ply) {
        nodes.forEach(function (n) {
          var fen = c.fen(), mover = ply % 2 === 0 ? 'w' : 'b', mine = mover === tp.side, m = c.move(n.san, { sloppy: true });
          if (!m) return;
          if (mine) { var k = CS.fen4(fen); (idx[k] = idx[k] || []).push({ id: tp.id, name: tp.name, san: n.san, note: n.note }); }
          if (n.kids) walk(c, n.kids, ply + 1);
          c.undo();
        });
      }
      walk(new Chess(), tp.lines, 0);
    });
    return idx;
  };
  CS.trapTip = function (fen, color) {
    var l = CS.trapIndex()[CS.fen4(fen)] || [];
    var tp = l.filter(function (e) { var t = CSDATA.TRAPS.filter(function (x) { return x.id === e.id; })[0]; return t && t.side === color; });
    return tp.length ? tp[0] : null;
  };
  CS.trapById = function (id) { return CSDATA.TRAPS.filter(function (t) { return t.id === id; })[0]; };
  // Every root-to-leaf path of a trap.
  CS.leaves = function (tp) {
    var out = [];
    (function walk(nodes, path) { nodes.forEach(function (n) { var p = path.concat(n); if (n.kids) walk(n.kids, p); else out.push(p); }); })(tp.lines, []);
    return out;
  };
  CS.pathFen = function (path) { var c = new Chess(); path.forEach(function (n) { c.move(n.san, { sloppy: true }); }); return c.fen(); };
  CS.pathSan = function (path) { var o = []; path.forEach(function (n, i) { o.push((i % 2 === 0 ? (i / 2 + 1) + '. ' : '') + n.san); }); return o.join(' '); };
  CS.pgnOf = function (c, extra) {
    var s = CS.S();
    c.header('Event', 'Chess CS practice', 'Site', 'Chess CS', 'Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
    for (var k in (extra || {})) c.header(k, extra[k]);
    return c.pgn();
  };
})();
