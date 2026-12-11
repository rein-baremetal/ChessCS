/* Chess CS screens, part 2: Play, Game, Review, Analyze, Me. */
(function () {
  'use strict';
  var CS = window.CS, $ = CS.$, $$ = CS.$$, esc = CS.esc, ic = CS.icon;
  var setup = { color: 'w' };

  /* ---------- Play setup ---------- */
  CS.views.play = function (el) {
    var s = CS.S().set, elo = s.elo;
    el.innerHTML = '<div class="wrap"><div class="top"><div><h1>Play</h1><div class="sub">Every move is graded by Stockfish.</div></div></div>' +
      '<div class="card"><div class="row"><div class="grow"><div class="sub" style="margin:0">Opponent strength</div><h3 class="num" data-role="elo" style="font-size:30px"></h3><div class="sub" data-role="lbl"></div></div></div><input type="range" id="elo" min="1320" max="3190" step="10" value="' + elo + '" aria-label="Opponent Elo" style="margin-top:8px"><div class="row muted" style="justify-content:space-between;font-size:11px"><span>1320</span><span>Max</span></div></div>' +
      '<div class="card"><div class="sub" style="margin:0 0 8px">You play</div><div class="seg">' + [['w', 'White'], ['r', 'Random'], ['b', 'Black']].map(function (c) { return '<button data-act="col" data-arg="' + c[0] + '" class="' + (setup.color === c[0] ? 'on' : '') + '">' + c[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="card"><div class="field"><div><div class="t">Think time</div><div class="d" data-role="tt"></div></div><input type="range" id="tt" min="100" max="3000" step="100" value="' + s.time + '" style="width:46%" aria-label="Think time"></div>' +
      '<div class="field"><div><div class="t">Coach after each move</div><div class="d">Grades and explains your move</div></div><button class="switch ' + (s.coach ? 'on' : '') + '" data-act="tog" data-arg="coach" role="switch" aria-label="Coach"></button></div>' +
      '<div class="field"><div><div class="t">Trap tips</div><div class="d">Spots traps you can set</div></div><button class="switch ' + (s.tips ? 'on' : '') + '" data-act="tog" data-arg="tips" role="switch" aria-label="Trap tips"></button></div></div>' +
      '<button class="btn pri full" style="margin-top:16px;height:56px;font-size:17px" data-act="start">' + ic('play') + 'Start game</button></div>';
    function upd() { var e = +$('#elo', el).value; $('[data-role=elo]', el).textContent = e >= 3190 ? 'Max' : e; $('[data-role=lbl]', el).textContent = CS.eloLabel(e); CS.S().set.elo = e; $('[data-role=tt]', el).textContent = (+$('#tt', el).value / 1000).toFixed(1) + ' s per move'; CS.S().set.time = +$('#tt', el).value; CS.save(); }
    $('#elo', el).oninput = upd; $('#tt', el).oninput = upd; upd();
    if (!el.__b) { el.__b = 1; CS.bind(el, { col: function (c) { setup.color = c; CS.views.play(el); }, tog: function (k) { var st = CS.S().set; st[k] = !st[k]; CS.save(); CS.views.play(el); }, start: function () { CS.openGame(); } }); }
  };

  /* ---------- Game ---------- */
  CS.openGame = function () {
    var st = CS.S().set, me = setup.color === 'r' ? (Math.random() < .5 ? 'w' : 'b') : setup.color, elo = st.elo, full = elo >= 3190, chess = new Chess(), evals = [], recs = [], board, over = false, thinking = false, hintOn = false, rec, redo = [], token = 0, startFen = chess.fen();
    var scr = CS.screen('<div class="wrap"><div class="nav"><button class="ibtn" data-act="exit" aria-label="Leave game">' + ic('back') + '</button><h3 class="ell">vs Stockfish ' + (full ? 'Max' : elo) + '</h3><button class="ibtn" data-act="flip" aria-label="Flip board">' + ic('flip') + '</button></div>' +
      '<div class="strip" data-role="top"></div><div style="max-width:min(100%,56vh);margin:0 auto"><div class="bwrap"><div class="evalbar" data-role="bar"><i style="height:50%"></i></div><div class="board" data-role="board"></div></div></div><div class="strip" data-role="bot"></div>' +
      '<div class="card coach" data-role="coach"></div><div class="row" style="margin-top:10px;gap:8px"><button class="btn sm grow" data-act="hint">' + ic('bulb') + 'Hint</button><button class="btn sm grow" data-act="undo">' + ic('undo') + 'Undo</button><button class="btn sm grow bad" data-act="resign">' + ic('flag') + 'Resign</button></div><div class="card" style="margin-top:10px;max-height:110px;overflow:auto"><div class="mv" data-role="moves"></div></div></div>', { onClose: function () { over = true; token++; } });
    rec = scr; var root = scr.el, coachEl = $('[data-role=coach]', root);
    function say(h, t, ico) { coachEl.innerHTML = '<div class="ico">' + (ico || 'CS') + '</div><div style="min-width:0"><div class="h">' + h + '</div><p class="sub" style="margin:0;color:var(--fg)">' + t + '</p></div>'; }
    function strips() {
      var m = CS.material(chess.fen()), meSide = me, opp = me === 'w' ? 'b' : 'w';
      function one(side, name, av) { var lost = side === 'w' ? m.lostB : m.lostW, d = side === 'w' ? m.diff : -m.diff; return '<div class="av">' + av + '</div><div class="grow"><b>' + name + '</b><div class="cap">' + lost.map(function (t) { return '<i class="pc ' + (side === 'w' ? 'b' : 'w') + t + '" style="position:static"></i>'; }).join('') + (d > 0 ? '<b>+' + d + '</b>' : '') + '</div></div>'; }
      $('[data-role=top]', root).innerHTML = one(opp, 'Stockfish ' + (full ? '' : elo), 'SF'); $('[data-role=bot]', root).innerHTML = one(meSide, 'You', 'You');
    }
    function moves() { var h = '', hs = chess.history(); hs.forEach(function (m, i) { if (i % 2 === 0) h += '<span class="n">' + (i / 2 + 1) + '.</span>'; h += '<span class="' + (i === hs.length - 1 ? 'cur' : '') + '">' + esc(m) + '</span>'; }); $('[data-role=moves]', root).innerHTML = h || '<span class="muted">Moves appear here.</span>'; var mv = $('[data-role=moves]', root).parentNode; mv.scrollTop = mv.scrollHeight; }
    function bar(w) { var p = SF.winPct(w), b = $('[data-role=bar]', root), v = me === 'w' ? p : 100 - p; b.firstChild.style.height = v + '%'; b.title = CS.fmtEval(w); }
    function legal(sq) { return chess.moves({ square: sq, verbose: true }).map(function (m) { return { to: m.to, cap: !!m.captured }; }); }
    board = new CS.Board($('[data-role=board]', root), { flip: me === 'b', chess: function () { return chess; }, legal: legal, canMove: function (sq) { if (over || thinking || chess.turn() !== me) return false; var p = chess.get(sq); return p && p.color === me; }, onMove: userMove });
    function refresh(m) { board.set(chess.fen()); board.setLast(m ? [m.from, m.to] : []); board.setArrows([]); strips(); moves(); }
    // Analyse the current position, store it, grade the move that led here.
    function evalNow() {
      var my = ++token, fen = chess.fen(), ply = chess.history().length;
      var h = CS.analyze(fen, { movetime: 220, replace: true });
      return h.promise.then(function (r) {
        if (r.cancelled || my !== token) return null; evals[ply] = r; bar(r.w);
        if (ply > 0) {
          var hv = chess.history({ verbose: true }), mv = hv[ply - 1], prev = evals[ply - 1];
          if (prev) { var g = CS.classify(prev.w, r.w, mv.color, mv.from + mv.to + (mv.promotion || ''), prev.best); g.san = mv.san; g.uci = mv.from + mv.to + (mv.promotion || ''); g.color = mv.color; g.text = CS.explain(prevFen(ply - 1), mv, g, r, prev, fen); recs[ply - 1] = g;
            if (mv.color === me) showGrade(g, mv); else board.setBadge(mv.to, g.cls); }
        }
        return r;
      });
    }
    function prevFen(i) { var c = new Chess(); chess.history().slice(0, i).forEach(function (m) { c.move(m); }); return c.fen(); }
    function showGrade(g, mv) {
      board.setBadge(mv.to, g.cls); if (g.cls === 'blun' || g.cls === 'mist') { CS.sound('bad'); CS.haptic('warn'); }
      if (!st.coach) return;
      say('<span class="cls ' + CS.BADGE[g.cls][0] + '">' + CS.BADGE[g.cls][1] + '</span>' + esc(mv.san) + ' · ' + CS.CLS[g.cls], esc(g.text));
    }
    function tip() { if (!st.tips || over) return; var t = CS.trapTip(chess.fen(), me); if (t && chess.turn() === me) { var c = new Chess(chess.fen()), m = c.move(t.san, { sloppy: true }); say('🪤 Trap available: ' + esc(t.name), 'Play ' + esc(t.san) + '. ' + esc(t.note)); if (m) board.setArrows([{ from: m.from, to: m.to, color: '#ffc247' }]); return true; } return false; }
    function userMove(from, to, promo) {
      if (over || thinking || chess.turn() !== me) return false;
      var m = chess.move({ from: from, to: to, promotion: promo || 'q' }); if (!m) return false;
      redo = []; refresh(m); CS.sound(chess.in_check() ? 'check' : m.captured ? 'cap' : 'move'); CS.haptic('tap'); after(); return true;
    }
    function ended() {
      if (chess.game_over()) { finish(chess.in_checkmate() ? (chess.turn() === me ? 'loss' : 'win') : 'draw', chess.in_checkmate() ? 'Checkmate' : chess.in_stalemate() ? 'Stalemate' : 'Draw'); return true; } return false;
    }
    function after() {
      thinking = true; $('[data-role=top] .grow b', root).textContent = 'Stockfish is thinking…';
      evalNow().then(function () {
        if (over) return; if (ended()) return;
        if (chess.turn() === me) { thinking = false; return; }
        var h = SF.go(chess.fen(), { movetime: st.time, elo: full ? null : elo, replace: false });
        return h.promise.then(function (r) {
          if (over || !r.best) { thinking = false; return; }
          var m = chess.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); if (!m) { thinking = false; return; }
          refresh(m); CS.sound(chess.in_check() ? 'check' : m.captured ? 'cap' : 'move'); CS.haptic('tap');
          return evalNow().then(function () { thinking = false; strips(); if (ended()) return; if (!tip() && !st.coach) board.setArrows([]); });
        });
      }).catch(function () { thinking = false; });
    }
    function accOf(side) { var a = recs.filter(function (g) { return g && g.color === side; }).map(function (g) { return g.acc; }); return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
    function finish(res, why) {
      if (over) return; over = true; token++; var s = CS.S(), acc = accOf(me), accE = accOf(me === 'w' ? 'b' : 'w'), counts = { best: 0, good: 0, inacc: 0, mist: 0, blun: 0 };
      recs.forEach(function (g) { if (g && g.color === me) counts[g.cls]++; });
      var id = 'g' + Date.now(), pgn = chess.pgn ? CS.pgnOf(chess, { White: me === 'w' ? 'You' : 'Stockfish', Black: me === 'w' ? 'Stockfish' : 'You', Result: res === 'draw' ? '1/2-1/2' : (res === 'win') === (me === 'w') ? '1-0' : '0-1' }) : '';
      var g = { id: id, date: Date.now(), me: me, elo: full ? 3190 : elo, res: res, why: why, acc: acc, accE: accE, moves: chess.history(), recs: recs.map(function (r) { return r ? { cls: r.cls, loss: r.loss, acc: r.acc, text: r.text, uci: r.uci, color: r.color } : null; }), evals: evals.map(function (e) { return e ? { w: e.w, best: e.best } : null; }), pgn: pgn };
      if (chess.history().length >= 2) { s.games.unshift(g); s.games = s.games.slice(0, 30); s.stats.games++; if (res === 'win') s.stats.wins++; CS.save(); CS.addXP(30 + (res === 'win' ? 50 : 0) + (acc >= 85 ? 20 : 0), res === 'win' ? 'victory' : 'game'); }
      CS.sound(res === 'win' ? 'win' : res === 'loss' ? 'lose' : 'good'); if (res === 'win') CS.confetti();
      report(g, counts);
    }
    function report(g, counts) {
      var sh = CS.sheet('<div style="text-align:center"><div style="font-size:34px">' + (g.res === 'win' ? '🏆' : g.res === 'draw' ? '🤝' : '♟️') + '</div><h3 style="font-size:24px;margin-top:6px">' + (g.res === 'win' ? 'You won' : g.res === 'draw' ? 'Draw' : 'You lost') + '</h3><div class="sub">' + esc(g.why) + ' · ' + g.moves.length + ' plies</div></div>' +
        '<div class="grid2" style="margin-top:16px"><div class="card" style="text-align:center">' + CS.ring(g.acc / 100, 84, 8, '<div class="num" style="font-size:20px">' + g.acc.toFixed(0) + '</div>') + '<div class="sub" style="margin-top:6px">Your accuracy</div></div><div class="card" style="text-align:center">' + CS.ring(g.accE / 100, 84, 8, '<div class="num" style="font-size:20px">' + g.accE.toFixed(0) + '</div>') + '<div class="sub" style="margin-top:6px">Engine accuracy</div></div></div>' +
        '<div class="card" style="margin-top:12px">' + ['best', 'good', 'inacc', 'mist', 'blun'].map(function (k) { return '<div class="field" style="min-height:40px;padding:8px 0"><span><span class="cls ' + CS.BADGE[k][0] + '">' + CS.BADGE[k][1] + '</span>' + CS.CLS[k] + '</span><b class="num">' + (counts[k] || 0) + '</b></div>'; }).join('') + '</div>' +
        '<div class="row" style="margin-top:14px;gap:8px"><button class="btn grow" data-act="rev">' + ic('eye') + 'Review</button><button class="btn pri grow" data-act="again">Play again</button></div><button class="btn full sm" style="margin-top:8px" data-act="share">' + ic('share') + 'Share PGN</button>');
      CS.bind(sh.el, { rev: function () { CS.close(sh); CS.close(rec); CS.openReview(g.id); }, again: function () { CS.close(sh); CS.close(rec); CS.openGame(); }, share: function () { CS.sharePGN(g.pgn); } });
    }
    CS.bind(root, {
      exit: function () { if (over || chess.history().length < 2) { token++; over = true; CS.close(rec); } else { var sh = CS.sheet('<h3>Leave this game?</h3><p class="sub">Your progress in this game will be lost.</p><div class="row" style="margin-top:14px;gap:8px"><button class="btn grow" data-act="stay">Keep playing</button><button class="btn bad grow" data-act="leave">Leave</button></div>'); CS.bind(sh.el, { stay: function () { CS.close(sh); }, leave: function () { token++; over = true; CS.close(sh); CS.close(rec); } }); } },
      flip: function () { board.setFlip(!board.flip); },
      hint: function () { if (over || thinking || chess.turn() !== me) return; var e = evals[chess.history().length]; if (!e || !e.best) return; var m = new Chess(chess.fen()).move({ from: e.best.slice(0, 2), to: e.best.slice(2, 4), promotion: e.best[4] }); board.setArrows([{ from: e.best.slice(0, 2), to: e.best.slice(2, 4), color: '#3ddc8c' }]); say('Hint', 'Stockfish suggests ' + esc(m ? m.san : e.best) + '.', '💡'); },
      undo: function () { if (over || thinking) return; var n = chess.history().length; if (!n) return; chess.undo(); if (chess.turn() !== me && chess.history().length) chess.undo(); evals.length = chess.history().length + 1; recs.length = chess.history().length; refresh(); board.setBadge(null); bar(evals[chess.history().length] ? evals[chess.history().length].w : 0); say('Taken back', 'Try a different move.'); },
      resign: function () { if (over) return; if (chess.history().length < 2) return CS.toast('Play a few moves first'); finish('loss', 'You resigned'); }
    });
    strips(); moves(); bar(0); board.set(chess.fen(), { anim: false });
    say('Your game', me === 'w' ? 'You are White. Make your first move.' : 'You are Black. Stockfish moves first.');
    SF.newGame().then(function () { if (me === 'b') after(); else { thinking = true; evalNow().then(function () { thinking = false; tip(); }); } });
  };
  CS.sharePGN = function (pgn) { try { if (window.AndroidEngine && window.AndroidEngine.share) { window.AndroidEngine.share('Chess CS game', pgn); return; } } catch (e) { } CS.copyText(pgn); };
  CS.copyText = function (t) { try { if (window.AndroidEngine && window.AndroidEngine.copy) { window.AndroidEngine.copy(t); CS.toast('Copied'); return; } navigator.clipboard.writeText(t).then(function () { CS.toast('Copied'); }, function () { CS.toast('Select and copy manually'); }); } catch (e) { CS.toast('Could not copy'); } };

  /* ---------- Review ---------- */
  CS.openReview = function (id) {
    var g = CS.S().games.filter(function (x) { return x.id === id; })[0]; if (!g) return CS.toast('Game not found');
    var chess = new Chess(), fens = [chess.fen()], ply = 0, board, rec, hist = [];
    g.moves.forEach(function (m) { var r = chess.move(m); hist.push(r); fens.push(chess.fen()); });
    var scr = CS.screen('<div class="wrap"><div class="nav"><button class="ibtn" data-act="close" aria-label="Back">' + ic('back') + '</button><h3>Review</h3><button class="ibtn" data-act="share" aria-label="Share PGN">' + ic('share') + '</button></div>' +
      '<div style="max-width:min(100%,52vh);margin:0 auto"><div class="bwrap"><div class="evalbar" data-role="bar"><i></i></div><div class="board" data-role="board"></div></div></div>' +
      '<svg class="graph card" viewBox="0 0 300 130" preserveAspectRatio="none" data-role="graph" style="margin-top:12px;padding:0;height:110px"></svg>' +
      '<div class="card coach" data-role="coach" style="margin-top:12px"></div><div class="row" style="margin-top:10px;gap:8px"><button class="btn grow" data-act="prev">' + ic('back') + '</button><button class="btn grow" data-act="nx">' + ic('chev') + '</button></div><div class="card" style="margin-top:12px"><div class="mv" data-role="moves"></div></div></div>');
    rec = scr; var root = scr.el, N = g.moves.length;
    board = new CS.Board($('[data-role=board]', root), { flip: g.me === 'b' });
    function graph() {
      var pts = g.evals.map(function (e, i) { return e ? [i / Math.max(1, N) * 300, 130 - SF.winPct(e.w) * 1.3] : null; }).filter(Boolean), d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
      var cx = ply / Math.max(1, N) * 300;
      $('[data-role=graph]', root).innerHTML = '<rect width="300" height="130" fill="none"/><line x1="0" y1="65" x2="300" y2="65" stroke="var(--stroke2)" stroke-dasharray="3 3"/>' + (d ? '<path d="' + d + ' L300 130 L0 130Z" fill="var(--a2)" opacity=".18"/><path d="' + d + '" fill="none" stroke="var(--a1)" stroke-width="2" vector-effect="non-scaling-stroke"/>' : '') + '<line x1="' + cx + '" y1="0" x2="' + cx + '" y2="130" stroke="var(--fg)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>';
    }
    function show() {
      var m = ply ? hist[ply - 1] : null, r = ply ? g.recs[ply - 1] : null, e = g.evals[ply];
      board.set(fens[ply]); board.setLast(m ? [m.from, m.to] : []); board.setBadge(m && r ? m.to : null, r && r.cls);
      var arr = []; if (ply > 0 && g.evals[ply - 1] && g.evals[ply - 1].best && r && r.cls !== 'best' && r.cls !== 'good') { var b = g.evals[ply - 1].best; arr.push({ from: b.slice(0, 2), to: b.slice(2, 4), color: '#3ddc8c' }); } board.setArrows(arr);
      if (e) $('[data-role=bar]', root).firstChild.style.height = (g.me === 'w' ? SF.winPct(e.w) : 100 - SF.winPct(e.w)) + '%';
      var c = $('[data-role=coach]', root);
      c.innerHTML = r && m ? '<div class="ico">' + CS.BADGE[r.cls][1] + '</div><div style="min-width:0"><div class="h">' + (Math.floor((ply - 1) / 2) + 1) + (ply % 2 ? '.' : '...') + ' ' + esc(m.san) + ' · ' + CS.CLS[r.cls] + (e ? ' · ' + CS.fmtEval(e.w) : '') + '</div><p class="sub" style="margin:0;color:var(--fg)">' + esc(r.text || '') + '</p></div>' : '<div class="ico">CS</div><div><div class="h">Start</div><p class="sub" style="margin:0">Step through the game. Green arrows show better moves.</p></div>';
      var h = ''; hist.forEach(function (mm, i) { var rr = g.recs[i]; if (i % 2 === 0) h += '<span class="n">' + (i / 2 + 1) + '.</span>'; h += '<span data-act="go" data-arg="' + (i + 1) + '" class="' + (i + 1 === ply ? 'cur' : '') + '">' + (rr ? '<i class="cls ' + CS.BADGE[rr.cls][0] + '" style="width:8px;height:8px;margin-right:3px;vertical-align:0"></i>' : '') + esc(mm.san) + '</span>'; });
      $('[data-role=moves]', root).innerHTML = h; graph();
    }
    CS.bind(root, { close: function () { CS.close(rec); }, share: function () { CS.sharePGN(g.pgn); }, prev: function () { if (ply > 0) { ply--; show(); } }, nx: function () { if (ply < N) { ply++; show(); } }, go: function (n) { ply = +n; show(); } });
    var gr = $('[data-role=graph]', root);
    function scrub(e) { var r = gr.getBoundingClientRect(); ply = CS.clamp(Math.round((e.clientX - r.left) / r.width * N), 0, N); show(); }
    gr.addEventListener('pointerdown', function (e) { scrub(e); gr.setPointerCapture(e.pointerId); gr.onpointermove = scrub; }); gr.addEventListener('pointerup', function () { gr.onpointermove = null; });
    ply = N; show();
  };

  /* ---------- Analyze ---------- */
  var anaChess = null, anaRedo = [], anaFlip = false;
  CS.views.analyze = function (el) {
    if (!anaChess) anaChess = new Chess();
    var chess = anaChess, board, tok = 0, handle = null;
    el.innerHTML = '<div class="wrap"><div class="top"><div><h1>Analyze</h1><div class="sub">Move pieces for either side. Stockfish keeps up.</div></div><span data-role="chip">' + CS.engineChip() + '</span></div>' +
      '<div style="max-width:min(100%,56vh);margin:0 auto"><div class="bwrap"><div class="evalbar" data-role="bar"><i></i><span data-role="evn" style="top:2px"></span></div><div class="board" data-role="board"></div></div></div>' +
      '<div class="row" style="margin-top:12px;gap:8px"><button class="ibtn" data-act="undo" aria-label="Undo">' + ic('undo') + '</button><button class="ibtn" data-act="redo" aria-label="Redo">' + ic('redo') + '</button><button class="ibtn" data-act="flip" aria-label="Flip">' + ic('flip') + '</button><button class="ibtn" data-act="reset" aria-label="New board">' + ic('refresh') + '</button><span class="grow"></span><button class="btn sm" data-act="load">Load</button><button class="btn sm" data-act="cp">' + ic('copy') + 'FEN</button></div>' +
      '<div class="card lines" style="margin-top:12px" data-role="lines"><div class="sub">Analysing…</div></div><div class="card"><div class="mv" data-role="moves"></div></div></div>';
    function legal(sq) { return chess.moves({ square: sq, verbose: true }).map(function (m) { return { to: m.to, cap: !!m.captured }; }); }
    board = new CS.Board($('[data-role=board]', el), { flip: anaFlip, chess: function () { return chess; }, legal: legal, canMove: function (sq) { var p = chess.get(sq); return p && p.color === chess.turn(); }, onMove: function (f, t, p) { var m = chess.move({ from: f, to: t, promotion: p || 'q' }); if (!m) return false; anaRedo = []; sync(m); CS.sound(m.captured ? 'cap' : 'move'); return true; } });
    function sync(m) {
      board.set(chess.fen()); board.setLast(m ? [m.from, m.to] : []);
      var hs = chess.history(), h = ''; hs.forEach(function (x, i) { if (i % 2 === 0) h += '<span class="n">' + (i / 2 + 1) + '.</span>'; h += '<span class="' + (i === hs.length - 1 ? 'cur' : '') + '">' + esc(x) + '</span>'; }); $('[data-role=moves]', el).innerHTML = h || '<span class="muted">No moves yet.</span>';
      run();
    }
    function run() {
      var my = ++tok, fen = chess.fen(), box = $('[data-role=lines]', el);
      if (handle) handle.cancel();
      if (chess.game_over()) { box.innerHTML = '<div class="h">' + (chess.in_checkmate() ? 'Checkmate' : 'Draw') + '</div>'; $('[data-role=bar]', el).firstChild.style.height = chess.in_checkmate() ? (chess.turn() === 'w' ? '0%' : '100%') : '50%'; return; }
      function paint(lines, d) {
        if (my !== tok || !lines.length) return;
        var w = SF.white(lines[0], fen); $('[data-role=bar]', el).firstChild.style.height = SF.winPct(w) + '%'; $('[data-role=evn]', el).textContent = CS.fmtEval(w).replace('−', '-');
        box.innerHTML = lines.map(function (l) { var pv = CS.pvSan(fen, l.pv, 7), sc = CS.fmtEval(SF.white(l, fen)); return '<div class="ln"><span class="sc num" style="color:' + (SF.white(l, fen) >= 0 ? 'var(--fg)' : 'var(--fg2)') + '">' + sc + '</span><div class="pv">' + pv.map(function (p, i) { return '<button data-act="pv" data-arg="' + l.pv[0] + '"' + (i ? ' style="opacity:.8"' : '') + '>' + esc(p.san) + '</button>'; }).join('') + '</div></div>'; }).join('') + '<div class="muted mono" style="font-size:11px;margin-top:6px">depth ' + d + (lines[0].nps ? ' · ' + Math.round(lines[0].nps / 1000) + ' knps' : '') + '</div>';
        var m = lines[0].pv[0]; if (m) board.setArrows([{ from: m.slice(0, 2), to: m.slice(2, 4), color: '#46e3ff' }]);
      }
      handle = CS.analyze(fen, { movetime: 2500, multipv: 3, replace: true, onInfo: paint });
      handle.promise.then(function (r) { if (r.cancelled || my !== tok) return; paint(r.lines, r.depth); });
    }
    CS.bind(el, {
      undo: function () { var m = chess.undo(); if (m) { anaRedo.push(m); sync(); } }, redo: function () { var m = anaRedo.pop(); if (m) { var r = chess.move(m); sync(r); } },
      flip: function () { anaFlip = !anaFlip; board.setFlip(anaFlip); }, reset: function () { chess.reset(); anaRedo = []; sync(); },
      cp: function () { CS.copyText(chess.fen()); },
      pv: function (u) { var m = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (m) { anaRedo = []; sync(m); } },
      load: function () {
        var sh = CS.sheet('<h3>Load position</h3><p class="sub">Paste a FEN or a PGN.</p><textarea id="ldt" rows="5" style="width:100%;margin-top:12px;border-radius:14px;padding:12px;background:var(--glass);border:1px solid var(--stroke2);user-select:text;-webkit-user-select:text;font:13px var(--mono)"></textarea><button class="btn pri full" style="margin-top:12px" data-act="ok">Load</button>');
        CS.bind(sh.el, { ok: function () { var t = $('#ldt', sh.el).value.trim(), c = new Chess(); var ok = false; if (/\//.test(t) && !/\[|\d+\./.test(t) && c.load(t)) ok = true; else if (c.load_pgn(t)) ok = true; if (!ok) return CS.toast('Could not read that'); anaChess = c; CS.close(sh); CS.views.analyze(el); } });
      }
    });
    sync();
    CS.$$('#v-analyze').forEach(function () { });
    el.__stop = function () { tok++; if (handle) handle.cancel(); };
  };

  /* ---------- Me ---------- */
  CS.applyTheme = function () {
    var s = CS.S().set, r = document.documentElement;
    if (s.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', s.theme);
    r.setAttribute('data-board', s.board); r.setAttribute('data-anim', s.anim ? 'on' : 'off');
    var dark = s.theme === 'dark' || (s.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    try { if (window.AndroidEngine && window.AndroidEngine.setBars) window.AndroidEngine.setBars(dark ? '#070a14' : '#eef1f8', dark); } catch (e) { }
  };
  CS.views.me = function (el) {
    var s = CS.S(), st = s.set, lv = CS.levelOf(s.xp), wins = s.stats.wins, g = s.stats.games;
    function seg(key, opts) { return '<div class="seg" style="min-width:60%">' + opts.map(function (o) { return '<button data-act="set" data-arg="' + key + ':' + o[0] + '" class="' + (st[key] === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
    function tog(key, t, d) { return '<div class="field"><div><div class="t">' + t + '</div>' + (d ? '<div class="d">' + d + '</div>' : '') + '</div><button class="switch ' + (st[key] ? 'on' : '') + '" data-act="tg" data-arg="' + key + '" role="switch" aria-label="' + t + '"></button></div>'; }
    el.innerHTML = '<div class="wrap"><div class="top"><div><h1>You</h1></div></div>' +
      '<div class="card"><div class="row">' + CS.ring((s.xp - CS.levelFloor(lv)) / (CS.levelFloor(lv + 1) - CS.levelFloor(lv)), 76, 8, '<div class="num" style="font-size:22px">' + lv + '</div>') + '<div class="grow"><h3>' + CS.rank(s.xp) + '</h3><div class="sub num">' + s.xp + ' XP</div></div></div>' +
      '<div class="grid2" style="margin-top:14px;gap:8px"><div class="card" style="padding:12px"><div class="muted" style="font-size:11px">STREAK</div><div class="num" style="font-size:22px;font-weight:700">' + CS.streakAlive() + ' <small class="muted" style="font-size:12px">best ' + s.best + '</small></div></div><div class="card" style="padding:12px"><div class="muted" style="font-size:11px">GAMES</div><div class="num" style="font-size:22px;font-weight:700">' + wins + '/' + g + ' <small class="muted" style="font-size:12px">won</small></div></div><div class="card" style="padding:12px"><div class="muted" style="font-size:11px">TRAPS MASTERED</div><div class="num" style="font-size:22px;font-weight:700">' + CS.masteredCount() + '/' + CSDATA.TRAPS.length + '</div></div><div class="card" style="padding:12px"><div class="muted" style="font-size:11px">MATES SOLVED</div><div class="num" style="font-size:22px;font-weight:700">' + Object.keys(s.mates).filter(function (k) { return s.mates[k].solved; }).length + '/' + CSDATA.FINISHES.length + '</div></div></div></div>' +
      '<h2>Achievements</h2><div class="badges">' + CS.ACH.map(function (a) { var on = !!s.ach[a.id]; return '<div class="b ' + (on ? '' : 'off') + '"><div class="e">' + a.e + '</div><small>' + esc(a.n) + '</small></div>'; }).join('') + '</div>' +
      '<h2>Game history</h2>' + (s.games.length ? s.games.slice(0, 10).map(function (x) { return '<button class="card tap" data-act="rev" data-arg="' + x.id + '"><div class="row"><span class="pill ' + (x.res === 'win' ? 'good' : x.res === 'loss' ? 'bad' : '') + '">' + x.res + '</span><div class="grow"><b>vs ' + (x.elo >= 3190 ? 'Max' : x.elo) + '</b><div class="sub" style="font-size:12px">' + new Date(x.date).toLocaleDateString() + ' · ' + Math.ceil(x.moves.length / 2) + ' moves</div></div><b class="num">' + x.acc.toFixed(0) + '%</b></div></button>'; }).join('') : '<div class="card sub">Finish a game and it will show up here.</div>') +
      '<h2>Settings</h2><div class="card"><div class="field"><span class="t">Name</span><input id="nm" value="' + esc(st.name) + '" placeholder="Optional" maxlength="20" style="background:none;border:0;text-align:right;outline:0;width:50%;user-select:text;-webkit-user-select:text"></div>' +
      '<div class="field"><span class="t">Theme</span>' + seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]) + '</div><div class="field"><span class="t">Board</span>' + seg('board', [['glass', 'Glass'], ['slate', 'Slate'], ['forest', 'Forest'], ['ember', 'Ember']]) + '</div>' +
      tog('sound', 'Sound') + tog('haptics', 'Haptics') + tog('anim', 'Animations') + '</div>' +
      '<h2>Data</h2><div class="card"><div class="row" style="gap:8px"><button class="btn sm grow" data-act="exp">Export</button><button class="btn sm grow" data-act="imp">Import</button><button class="btn sm grow bad" data-act="wipe">Reset</button></div></div>' +
      '<h2>About</h2><div class="card sub" style="font-size:13px">Chess CS. Open source. Engine: Stockfish (GPL v3). Pieces: cburnett (GPL v2+). Fonts: Inter and JetBrains Mono (OFL). Chess rules: chess.js (BSD).</div></div>';
    var nm = CS.$('#nm', el); nm.onchange = function () { st.name = nm.value.trim(); CS.save(); };
    if (!el.__b) { el.__b = 1; CS.bind(el, {
      set: function (a) { var p = a.split(':'); CS.S().set[p[0]] = p[1]; CS.save(); CS.applyTheme(); CS.views.me(el); }, tg: function (k) { var x = CS.S().set; x[k] = !x[k]; CS.save(); CS.applyTheme(); CS.views.me(el); },
      rev: function (id) { CS.openReview(id); }, exp: function () { CS.copyText(JSON.stringify(CS.S())); CS.toast('Backup copied'); },
      imp: function () { var sh = CS.sheet('<h3>Import backup</h3><textarea id="imt" rows="5" style="width:100%;margin-top:12px;border-radius:14px;padding:12px;background:var(--glass);border:1px solid var(--stroke2);user-select:text;-webkit-user-select:text;font:12px var(--mono)"></textarea><button class="btn pri full" style="margin-top:12px" data-act="ok">Import</button>'); CS.bind(sh.el, { ok: function () { try { CS.import(CS.$('#imt', sh.el).value); CS.applyTheme(); CS.close(sh); CS.views.me(el); CS.toast('Imported'); } catch (e) { CS.toast(e.message || 'Invalid backup'); } } }); },
      wipe: function () { var sh = CS.sheet('<h3>Reset all progress?</h3><p class="sub">XP, streaks, mastery and game history will be deleted.</p><div class="row" style="margin-top:14px;gap:8px"><button class="btn grow" data-act="no">Cancel</button><button class="btn bad grow" data-act="yes">Reset</button></div>'); CS.bind(sh.el, { no: function () { CS.close(sh); }, yes: function () { CS.reset(); CS.applyTheme(); CS.close(sh); CS.views.me(el); } }); }
    }); }
  };
})();
