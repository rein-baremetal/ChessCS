/* Chess CS engine adapter.
   The prototype uses a small built-in alpha-beta search on a 0x88 board so the page runs with
   no downloads. The Android app replaces this file with Stockfish over JNI and keeps the same
   surface, which is all the UI calls:
     rootScores(fen, depth) -> [{ from, to, promotion, cp }] sorted best first, cp from the mover's side
     pickMove(fen, level)   -> { from, to, promotion }                                                  */
(function (root) {
  var INF = 1000000, MATE = 100000;
  var VALS = [0, 100, 320, 330, 500, 900, 0];

  // Piece-square bonuses from White's view, a8 first.
  var PST = [null,
    [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5,
     0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30,
     -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10,
     -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
     -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5,
     0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
     -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
  ];
  var KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30,
                  -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

  // ---- position state (0x88 board; white pieces positive, black negative, 1..6 = p n b r q k) ----
  var B = new Int8Array(128), SIDE = 1, CASTLE = 0, EP = -1, KP = [4, 116];
  var CMASK = new Int8Array(128);
  var KN = [33, 31, 18, 14, -33, -31, -18, -14], KG = [1, -1, 16, -16, 15, -15, 17, -17];
  var DIAG = [15, 17, -15, -17], ORTH = [1, -1, 16, -16];
  var MV = [], SC = [];
  for (var q = 0; q < 48; q++) { MV.push(new Int32Array(256)); SC.push(new Int32Array(256)); }
  var U_CAP = new Int8Array(512), U_CASTLE = new Int8Array(512), U_EP = new Int16Array(512), U_MOVE = new Int32Array(512), SP = 0;
  var nodesCount = 0;

  function resetMasks() {
    CMASK.fill(15);
    CMASK[4] &= ~3; CMASK[0] &= ~2; CMASK[7] &= ~1;
    CMASK[116] &= ~12; CMASK[112] &= ~8; CMASK[119] &= ~4;
  }
  resetMasks();

  function setFen(fen) {
    var parts = fen.split(' '), rows = parts[0].split('/');
    B.fill(0); SP = 0;
    for (var r = 0; r < 8; r++) {
      var rank = 7 - r, f = 0, row = rows[r];
      for (var i = 0; i < row.length; i++) {
        var ch = row[i];
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        var color = ch === ch.toUpperCase() ? 1 : -1;
        var t = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1, sq = rank * 16 + f;
        B[sq] = color * t;
        if (t === 6) KP[color > 0 ? 0 : 1] = sq;
        f++;
      }
    }
    SIDE = parts[1] === 'b' ? -1 : 1;
    var c = parts[2] || '-';
    CASTLE = (c.indexOf('K') > -1 ? 1 : 0) | (c.indexOf('Q') > -1 ? 2 : 0) | (c.indexOf('k') > -1 ? 4 : 0) | (c.indexOf('q') > -1 ? 8 : 0);
    var e = parts[3] || '-';
    EP = e === '-' ? -1 : ('abcdefgh'.indexOf(e[0]) + (+e[1] - 1) * 16);
  }

  function attacked(sq, by) {
    var t, p, i, d;
    t = sq - by * 15; if (!(t & 0x88) && B[t] === by) return true;
    t = sq - by * 17; if (!(t & 0x88) && B[t] === by) return true;
    for (i = 0; i < 8; i++) {
      t = sq + KN[i]; if (!(t & 0x88) && B[t] === by * 2) return true;
      t = sq + KG[i]; if (!(t & 0x88) && B[t] === by * 6) return true;
    }
    for (i = 0; i < 4; i++) {
      d = DIAG[i]; t = sq + d;
      while (!(t & 0x88)) { p = B[t]; if (p) { if (p === by * 3 || p === by * 5) return true; break; } t += d; }
      d = ORTH[i]; t = sq + d;
      while (!(t & 0x88)) { p = B[t]; if (p) { if (p === by * 4 || p === by * 5) return true; break; } t += d; }
    }
    return false;
  }

  function add(ply, n, from, to, promo, flags) {
    var cap = (flags & 1) ? 1 : B[to]; if (cap < 0) cap = -cap;
    var pc = B[from]; if (pc < 0) pc = -pc;
    var s = 0;
    if (cap) s = 10000 + VALS[cap] * 10 - pc;
    if (promo) s += 8000 + VALS[promo];
    MV[ply][n] = from | (to << 8) | (promo << 16) | (flags << 20);
    SC[ply][n] = s;
    return n + 1;
  }

  // Pseudo-legal moves into MV[ply]. caps: captures and queen promotions only (quiescence).
  function gen(ply, caps) {
    var n = 0, side = SIDE, sq, p, t, i, k, to, d, tp;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      p = B[sq];
      if (!p || (p > 0) !== (side > 0)) continue;
      t = p > 0 ? p : -p;
      if (t === 1) {
        var fwd = side * 16, rk = sq >> 4, promoRank = side > 0 ? 6 : 1, startRank = side > 0 ? 1 : 6;
        for (k = -1; k <= 1; k += 2) {
          to = sq + fwd + k;
          if (to & 0x88) continue;
          tp = B[to];
          if (tp && (tp > 0) !== (side > 0)) {
            if (rk === promoRank) { n = add(ply, n, sq, to, 5, 0); if (!caps) { n = add(ply, n, sq, to, 4, 0); n = add(ply, n, sq, to, 3, 0); n = add(ply, n, sq, to, 2, 0); } }
            else n = add(ply, n, sq, to, 0, 0);
          } else if (!tp && to === EP) n = add(ply, n, sq, to, 0, 1);
        }
        to = sq + fwd;
        if (!(to & 0x88) && !B[to]) {
          if (rk === promoRank) { n = add(ply, n, sq, to, 5, 0); if (!caps) { n = add(ply, n, sq, to, 4, 0); n = add(ply, n, sq, to, 3, 0); n = add(ply, n, sq, to, 2, 0); } }
          else if (!caps) {
            n = add(ply, n, sq, to, 0, 0);
            if (rk === startRank && !B[to + fwd]) n = add(ply, n, sq + 0, to + fwd, 0, 4);
          }
        }
      } else if (t === 2 || t === 6) {
        var offs = t === 2 ? KN : KG;
        for (i = 0; i < 8; i++) {
          to = sq + offs[i];
          if (to & 0x88) continue;
          tp = B[to];
          if (!tp) { if (!caps) n = add(ply, n, sq, to, 0, 0); }
          else if ((tp > 0) !== (side > 0)) n = add(ply, n, sq, to, 0, 0);
        }
        if (t === 6 && !caps) {
          if (side > 0 && sq === 4) {
            if ((CASTLE & 1) && !B[5] && !B[6] && !attacked(4, -1) && !attacked(5, -1)) n = add(ply, n, 4, 6, 0, 2);
            if ((CASTLE & 2) && !B[3] && !B[2] && !B[1] && !attacked(4, -1) && !attacked(3, -1)) n = add(ply, n, 4, 2, 0, 2);
          } else if (side < 0 && sq === 116) {
            if ((CASTLE & 4) && !B[117] && !B[118] && !attacked(116, 1) && !attacked(117, 1)) n = add(ply, n, 116, 118, 0, 2);
            if ((CASTLE & 8) && !B[115] && !B[114] && !B[113] && !attacked(116, 1) && !attacked(115, 1)) n = add(ply, n, 116, 114, 0, 2);
          }
        }
      } else {
        var dirs = t === 3 ? DIAG : t === 4 ? ORTH : null;
        for (i = 0; i < (dirs ? 4 : 8); i++) {
          d = dirs ? dirs[i] : KG[i];
          to = sq + d;
          while (!(to & 0x88)) {
            tp = B[to];
            if (!tp) { if (!caps) n = add(ply, n, sq, to, 0, 0); }
            else { if ((tp > 0) !== (side > 0)) n = add(ply, n, sq, to, 0, 0); break; }
            to += d;
          }
        }
      }
    }
    return n;
  }

  function make(m) {
    var from = m & 255, to = (m >> 8) & 255, promo = (m >> 16) & 15, fl = m >> 20, p = B[from];
    U_MOVE[SP] = m; U_CAP[SP] = B[to]; U_CASTLE[SP] = CASTLE; U_EP[SP] = EP;
    B[to] = promo ? SIDE * promo : p; B[from] = 0;
    if (fl & 1) { var cs = to - SIDE * 16; U_CAP[SP] = B[cs]; B[cs] = 0; }
    if (fl & 2) { if (to > from) { B[from + 1] = B[from + 3]; B[from + 3] = 0; } else { B[from - 1] = B[from - 4]; B[from - 4] = 0; } }
    if (p === 6 || p === -6) KP[SIDE > 0 ? 0 : 1] = to;
    CASTLE &= CMASK[from] & CMASK[to];
    EP = (fl & 4) ? (from + to) >> 1 : -1;
    SP++; SIDE = -SIDE;
  }
  function unmake() {
    SP--; SIDE = -SIDE;
    var m = U_MOVE[SP], from = m & 255, to = (m >> 8) & 255, promo = (m >> 16) & 15, fl = m >> 20;
    CASTLE = U_CASTLE[SP]; EP = U_EP[SP];
    var p = promo ? SIDE : B[to];
    B[from] = p;
    if (fl & 1) { B[to] = 0; B[to - SIDE * 16] = U_CAP[SP]; } else B[to] = U_CAP[SP];
    if (fl & 2) { if (to > from) { B[from + 3] = B[from + 1]; B[from + 1] = 0; } else { B[from - 4] = B[from - 1]; B[from - 1] = 0; } }
    if (p === 6 || p === -6) KP[SIDE > 0 ? 0 : 1] = from;
  }
  function illegal() { return attacked(KP[SIDE > 0 ? 1 : 0], SIDE); }   // call after make: did the mover leave their king attacked?
  function inCheck() { return attacked(KP[SIDE > 0 ? 0 : 1], -SIDE); }

  // Static score from the side to move.
  function evaluate() {
    var s = 0, np = 0, sq, p, t, r, f;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      p = B[sq];
      if (!p || p === 6 || p === -6) continue;
      r = sq >> 4; f = sq & 7;
      if (p > 0) { s += VALS[p] + PST[p][(7 - r) * 8 + f]; if (p > 1) np += VALS[p]; }
      else { t = -p; s -= VALS[t] + PST[t][r * 8 + f]; if (t > 1) np += VALS[t]; }
    }
    var tbl = np < 2600 ? KING_END : PST[6], wk = KP[0], bk = KP[1];
    s += tbl[(7 - (wk >> 4)) * 8 + (wk & 7)] - tbl[(bk >> 4) * 8 + (bk & 7)];
    return SIDE > 0 ? s : -s;
  }

  function pick(ply, n, i) {
    var sc = SC[ply], mv = MV[ply], best = i, j;
    for (j = i + 1; j < n; j++) if (sc[j] > sc[best]) best = j;
    if (best !== i) { var a = sc[i]; sc[i] = sc[best]; sc[best] = a; a = mv[i]; mv[i] = mv[best]; mv[best] = a; }
    return mv[i];
  }

  function quiesce(alpha, beta, ply, qd) {
    nodesCount++;
    var stand = evaluate();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return stand;
    var n = gen(ply, true), i, m, sc;
    for (i = 0; i < n; i++) {
      m = pick(ply, n, i);
      make(m);
      if (illegal()) { unmake(); continue; }
      sc = -quiesce(-beta, -alpha, ply + 1, qd - 1);
      unmake();
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  function search(depth, alpha, beta, ply) {
    nodesCount++;
    if (depth <= 0) return quiesce(alpha, beta, ply, 6);
    var n = gen(ply, false), legal = 0, best = -INF, i, m, sc;
    for (i = 0; i < n; i++) {
      m = pick(ply, n, i);
      make(m);
      if (illegal()) { unmake(); continue; }
      legal++;
      sc = -search(depth - 1, -beta, -alpha, ply + 1);
      unmake();
      if (sc > best) { best = sc; if (sc > alpha) alpha = sc; if (alpha >= beta) break; }
    }
    if (!legal) return inCheck() ? -MATE + ply : 0;
    return best;
  }

  function sqName(s) { return 'abcdefgh'[s & 7] + ((s >> 4) + 1); }

  // Exact score for every legal root move, best first; cp is from the side to move.
  function rootScores(fen, depth) {
    setFen(fen);
    var n = gen(0, false), out = [], i, m, sc;
    var list = []; for (i = 0; i < n; i++) list.push(MV[0][i]);
    for (i = 0; i < list.length; i++) {
      m = list[i];
      make(m);
      if (illegal()) { unmake(); continue; }
      sc = -search(depth - 1, -INF, INF, 1);
      unmake();
      var pr = (m >> 16) & 15;
      out.push({ from: sqName(m & 255), to: sqName((m >> 8) & 255), promotion: pr ? 'nbrq'[pr - 2] : undefined, cp: sc });
    }
    out.sort(function (a, b) { return b.cp - a.cp; });
    return out;
  }

  function perft(fen, depth) {
    setFen(fen);
    function go(d, ply) {
      if (d === 0) return 1;
      var n = gen(ply, false), c = 0, list = [], i;
      for (i = 0; i < n; i++) list.push(MV[ply][i]);
      for (i = 0; i < list.length; i++) {
        make(list[i]);
        if (!illegal()) c += go(d - 1, ply + 1);
        unmake();
      }
      return c;
    }
    return go(depth, 0);
  }

  // Levels: weaker ones search less and sometimes choose a move that is a little worse.
  var LEVELS = {
    1: { depth: 1, slack: 250, name: 'Beginner' },
    2: { depth: 2, slack: 80, name: 'Club' },
    3: { depth: 3, slack: 25, name: 'Strong' },
    4: { depth: 5, slack: 0, name: 'Sharp' }
  };
  function pickMove(fen, level) {
    var L = LEVELS[level] || LEVELS[2], all = rootScores(fen, L.depth);
    if (!all.length) return null;
    var top = all[0].cp;
    var pool = top >= MATE - 50 ? [all[0]] : all.filter(function (m) { return m.cp >= top - L.slack; });
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function label(loss) {
    if (loss <= 15) return 'best';
    if (loss <= 50) return 'good';
    if (loss <= 110) return 'inaccuracy';
    if (loss <= 250) return 'mistake';
    return 'blunder';
  }

  var api = { rootScores: rootScores, pickMove: pickMove, perft: perft, label: label, LEVELS: LEVELS, MATE: MATE, VALS: VALS,
              nodes: function () { return nodesCount; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CSJS = api;
})(typeof window !== 'undefined' ? window : this);
