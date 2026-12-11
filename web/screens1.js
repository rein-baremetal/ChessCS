/* Chess CS screens, part 1: Home, Traps, Mates, Drill. */
(function () {
  'use strict';
  var CS = window.CS, $ = CS.$, esc = CS.esc, ic = CS.icon;
  CS.views = CS.views || {};

  CS.ring = function (pct, size, stroke, inner) {
    var r = (size - stroke) / 2, c = 2 * Math.PI * r, id = 'g' + Math.floor(Math.random() * 1e6);
    return '<div class="ring" style="width:' + size + 'px;height:' + size + 'px"><svg width="' + size + '" height="' + size + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--a1)"/><stop offset="1" stop-color="var(--a2)"/></linearGradient></defs>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--stroke2)" stroke-width="' + stroke + '"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="url(#' + id + ')" stroke-width="' + stroke + '" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + c * (1 - CS.clamp(pct, 0, 1)) + '"/></svg><div class="v">' + inner + '</div></div>';
  };
  CS.pips = function (n) { return '<span class="pips">' + [1, 2, 3].map(function (i) { return '<b class="' + (i <= n ? 'f' : '') + '"></b>'; }).join('') + '</span>'; };
  CS.masteryOf = function (id) { var m = CS.S().mastery[id]; return m || { runs: 0, streak: 0, mastered: false }; };
  CS.engineChip = function () {
    var s = SF.status();
    if (!s.ready) return '<span class="pill"><span class="dot"></span>Engine loading</span>';
    return s.mode === 'native' ? '<span class="pill good"><span class="dot on"></span>' + esc(s.name || 'Stockfish') + '</span>' : '<span class="pill warn"><span class="dot"></span>Built-in engine</span>';
  };
  CS.engineSheet = function () {
    var s = SF.status(), nat = s.mode === 'native';
    CS.sheet('<h3>Engine</h3><p class="sub">' + (nat ? 'Stockfish is running inside this app, fully offline.' : 'Stockfish is not available here, so a small built-in engine is playing. The Android app uses the real Stockfish.') + '</p>' +
      '<div class="card" style="margin-top:14px"><div class="field"><span class="t">Engine</span><span class="mono">' + esc(s.name || '–') + '</span></div>' +
      (nat ? '<div class="field"><span class="t">Threads</span><span class="mono">' + s.threads + '</span></div><div class="field"><span class="t">Hash</span><span class="mono">' + s.hash + ' MB</span></div><div class="field"><span class="t">CPU</span><span class="mono">' + esc(s.abi || '–') + '</span></div>' : '') +
      (s.error ? '<div class="field"><span class="t">Note</span><span class="d">' + esc(s.error) + '</span></div>' : '') + '</div>' +
      (window.AndroidEngine ? '<p class="sub mono" style="margin-top:12px">' + esc(window.AndroidEngine.version()) + '</p>' : ''));
  };

  /* ---------- Home ---------- */
  CS.views.home = function (el) {
    var s = CS.S(), lv = CS.levelOf(s.xp), lo = CS.levelFloor(lv), hi = CS.levelFloor(lv + 1), pct = (s.xp - lo) / (hi - lo);
    var h = new Date().getHours(), greet = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    var day = Math.floor(Date.now() / 864e5), tp = CSDATA.TRAPS[day % CSDATA.TRAPS.length], m = CS.masteryOf(tp.id), lf = CS.leaves(tp)[0];
    var wk = [], names = 'SMTWTFS';
    for (var i = 6; i >= 0; i--) { var d = new Date(Date.now() - i * 864e5), k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); wk.push({ v: s.week[k] || 0, n: names[d.getDay()], t: i === 0 }); }
    var mx = Math.max(40, Math.max.apply(null, wk.map(function (x) { return x.v; })));
    var last = s.games[0];
    el.innerHTML = '<div class="wrap"><div class="top"><div><div class="sub" style="margin:0">' + greet + (s.set.name ? ', ' + esc(s.set.name) : '') + '</div><h1>Chess <span class="grad">CS</span></h1></div><button class="ibtn" data-act="engine" aria-label="Engine status" style="width:auto;padding:0 6px">' + CS.engineChip() + '</button></div>' +
      '<div class="card hero"><div class="row">' + CS.ring(pct, 92, 9, '<div class="num" style="font-size:26px">' + lv + '</div><div style="font-size:9px;letter-spacing:.1em;color:var(--fg2);margin-top:3px">LEVEL</div>') +
      '<div class="grow"><h3>' + CS.rank(s.xp) + '</h3><div class="sub num">' + (s.xp - lo) + ' / ' + (hi - lo) + ' XP to level ' + (lv + 1) + '</div><div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><span class="pill ' + (CS.streakAlive() ? 'warn' : '') + '">🔥 ' + CS.streakAlive() + ' day streak</span><span class="pill">' + CS.masteredCount() + ' / ' + CSDATA.TRAPS.length + ' mastered</span></div></div></div></div>' +
      '<h2>Trap of the day</h2><button class="card tap" data-act="drill" data-arg="' + tp.id + '"><div class="row">' + CS.miniBoard(CS.pathFen(lf), 96, tp.side === 'b') + '<div class="grow"><div class="row" style="gap:8px;margin-bottom:6px"><span class="pill acc">' + esc(tp.theme) + '</span>' + CS.pips(tp.level) + '</div><h3>' + esc(tp.name) + '</h3><div class="sub" style="font-size:13px">' + esc(tp.idea) + '</div><div class="muted" style="font-size:12px;margin-top:6px">You play ' + (tp.side === 'w' ? 'White' : 'Black') + ' · ' + (m.mastered ? 'Mastered' : m.runs ? m.streak + '/3 clean runs' : 'New') + '</div></div></div></button>' +
      '<h2>Jump in</h2><div class="grid2"><button class="card tap" data-act="tab" data-arg="play"><div style="font-size:22px">⚔️</div><h3 style="margin-top:8px">Play Stockfish</h3><div class="sub" style="font-size:13px">Every move graded</div></button><button class="card tap" data-act="tab" data-arg="analyze"><div style="font-size:22px">🔬</div><h3 style="margin-top:8px">Analyze</h3><div class="sub" style="font-size:13px">Live engine lines</div></button><button class="card tap" data-act="mates"><div style="font-size:22px">👑</div><h3 style="margin-top:8px">Finish games</h3><div class="sub" style="font-size:13px">' + CSDATA.FINISHES.length + ' mating patterns</div></button><button class="card tap" data-act="' + (last ? 'review' : 'tab') + '" data-arg="' + (last ? last.id : 'play') + '"><div style="font-size:22px">🧾</div><h3 style="margin-top:8px">' + (last ? 'Review last game' : 'No games yet') + '</h3><div class="sub" style="font-size:13px">' + (last ? last.acc.toFixed(0) + '% accuracy' : 'Play one to see a report') + '</div></button></div>' +
      '<h2>This week</h2><div class="card"><div class="bars">' + wk.map(function (x) { return '<div><i style="height:' + Math.max(4, x.v / mx * 100) + '%' + (x.v ? '' : ';opacity:.25') + '"></i><span' + (x.t ? ' style="color:var(--a1)"' : '') + '>' + x.n + '</span></div>'; }).join('') + '</div></div>' +
      '<p class="muted" style="text-align:center;font-size:12px;margin-top:22px">Stockfish is free software under the GPL v3.</p></div>';
    CS.bind(el, { engine: CS.engineSheet, drill: function (id) { CS.openDrill(id); }, tab: function (t) { CS.go(t); }, mates: function () { CS.go('traps', 'mates'); }, review: function (id) { CS.openReview(id); } });
  };

  /* ---------- Traps and Mates list ---------- */
  var tabMode = 'traps', filt = 'all';
  CS.views.traps = function (el, arg) {
    if (arg) tabMode = arg;
    var s = CS.S();
    var head = '<div class="wrap"><div class="top"><div><h1>Practice</h1><div class="sub">Traps win material fast. Finishes close the game.</div></div></div><div class="seg" style="margin-bottom:14px"><button class="' + (tabMode === 'traps' ? 'on' : '') + '" data-act="mode" data-arg="traps">Traps</button><button class="' + (tabMode === 'mates' ? 'on' : '') + '" data-act="mode" data-arg="mates">Mates</button></div>';
    var body = '';
    if (tabMode === 'traps') {
      body += '<div class="chips">' + [['all', 'All'], ['w', 'As White'], ['b', 'As Black'], ['new', 'New'], ['mastered', 'Mastered']].map(function (f) { return '<button class="chip ' + (filt === f[0] ? 'on' : '') + '" data-act="filt" data-arg="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
      var list = CSDATA.TRAPS.filter(function (t) { var m = CS.masteryOf(t.id); return filt === 'all' || filt === t.side || (filt === 'new' && !m.runs) || (filt === 'mastered' && m.mastered); });
      if (!list.length) body += '<div class="card sub" style="text-align:center">Nothing here yet.</div>';
      list.forEach(function (t) {
        var m = CS.masteryOf(t.id);
        body += '<button class="card tap" data-act="drill" data-arg="' + t.id + '"><div class="row">' + CS.miniBoard(CS.pathFen(CS.leaves(t)[0]), 78, t.side === 'b') + '<div class="grow"><h3 class="ell">' + esc(t.name) + '</h3><div class="sub ell" style="font-size:13px">' + esc(t.theme) + ' · ' + esc(t.family) + '</div><div class="row" style="gap:8px;margin-top:8px">' + CS.pips(t.level) + '<span class="pill">' + (t.side === 'w' ? 'White' : 'Black') + '</span>' + (m.mastered ? '<span class="pill good">Mastered</span>' : m.runs ? '<span class="pill acc">' + m.streak + '/3</span>' : '<span class="pill">New</span>') + '</div></div>' + ic('chev').replace('<svg', '<svg style="width:18px;height:18px;color:var(--fg3);flex:none"') + '</div></button>';
      });
    } else {
      CSDATA.FINISHES.forEach(function (f) {
        var r = s.mates[f.id] || {}, side = new Chess(f.fen).turn();
        body += '<button class="card tap" data-act="mate" data-arg="' + f.id + '"><div class="row">' + CS.miniBoard(f.fen, 78, side === 'b') + '<div class="grow"><h3 class="ell">' + esc(f.name) + '</h3><div class="sub" style="font-size:13px">' + (f.solution.length > 1 ? 'Mate in ' + Math.ceil(f.solution.length / 2) : 'Mate in 1') + ' · ' + (side === 'w' ? 'White' : 'Black') + ' to move</div></div>' + (r.solved ? '<span class="pill good">' + ic('check').replace('<svg', '<svg style="width:14px;height:14px"') + 'Solved</span>' : '') + '</div></button>';
      });
    }
    el.innerHTML = head + body + '</div>';
    CS.bind(el, { mode: function (m) { tabMode = m; CS.views.traps(el); }, filt: function (f) { filt = f; CS.views.traps(el); }, drill: function (id) { CS.openDrill(id); }, mate: function (id) { CS.openMate(id); } });
  };

  /* ---------- shared drill chrome ---------- */
  function boardBlock(withBar) {
    return '<div style="max-width:min(100%,60vh);margin:0 auto"><div class="bwrap"><div class="board" data-role="board"></div></div></div>';
  }
  function norm(san) { return san.replace(/[+#?!]/g, ''); }

  /* ---------- Drill ---------- */
  CS.openDrill = function (id, startMode) {
    var runId = 0, tp = CS.trapById(id), mode = startMode || (CS.masteryOf(id).runs ? 'recall' : 'guided'), chess, cur, clean, wrong, hints, busy, ended, rec, board, played;
    var scr = CS.screen('<div class="wrap"><div class="nav"><button class="ibtn" data-act="close" aria-label="Back">' + ic('back') + '</button><h3 class="ell">' + esc(tp.name) + '</h3><button class="ibtn" data-act="lines" aria-label="All lines">' + ic('list') + '</button></div>' +
      '<div class="seg" style="margin-bottom:10px"><button data-act="m" data-arg="guided">Guided</button><button data-act="m" data-arg="recall">Recall</button><button data-act="m" data-arg="surprise">Surprise</button></div>' +
      '<div class="strip"><div class="av">' + (tp.side === 'w' ? '♚' : '♔') + '</div><div class="grow"><b>Opponent</b></div><span class="pill" data-role="status"></span></div>' + boardBlock() +
      '<div class="strip"><div class="av">You</div><div class="grow"><b>You play ' + (tp.side === 'w' ? 'White' : 'Black') + '</b></div>' + CS.pips(tp.level) + '</div>' +
      '<div class="card coach" data-role="coach"></div><div class="row" style="margin-top:12px"><button class="btn grow" data-act="hint">' + ic('bulb') + 'Hint</button><button class="btn grow" data-act="restart">' + ic('refresh') + 'Restart</button></div><div class="card" style="margin-top:12px"><div class="mv" data-role="moves"></div></div></div>');
    var root = scr.el; rec = scr;
    var coachEl = $('[data-role=coach]', root), movesEl = $('[data-role=moves]', root), statusEl = $('[data-role=status]', root);
    function say(head, text, tone) { coachEl.innerHTML = '<div class="ico">' + (tone === 'bad' ? '!' : tone === 'good' ? '✓' : 'CS') + '</div><div><div class="h">' + esc(head) + '</div><p class="sub" style="margin:0;color:var(--fg)">' + esc(text) + '</p></div>'; }
    function segs() { $$('.seg button', root).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-arg') === mode); }); }
    var $$ = CS.$$;
    function moveList() {
      var h = '', hist = chess.history();
      hist.forEach(function (m, i) { if (i % 2 === 0) h += '<span class="n">' + (i / 2 + 1) + '.</span>'; h += '<span class="' + (i === hist.length - 1 ? 'cur' : '') + '">' + esc(m) + '</span>'; });
      movesEl.innerHTML = h || '<span class="muted">The line will appear here.</span>';
    }
    function legal(sq) { return chess.moves({ square: sq, verbose: true }).map(function (m) { return { to: m.to, cap: !!m.captured }; }); }
    function myTurn() { return chess.turn() === tp.side && !ended && !busy; }
    function reset() {
      runId++; chess = new Chess(); cur = { kids: tp.lines }; clean = true; wrong = 0; hints = 0; busy = false; ended = false; played = [];
      var b = $('[data-role=board]', root);
      board = new CS.Board(b, { flip: tp.side === 'b', chess: function () { return chess; }, legal: legal, canMove: function (sq) { if (!myTurn()) return false; var p = chess.get(sq); return p && p.color === tp.side; }, onMove: userMove });
      board.set(chess.fen(), { anim: false }); board.setArrows([]); board.setLast([]); segs(); moveList();
      statusEl.textContent = mode === 'guided' ? 'Guided' : mode === 'recall' ? 'Recall' : 'Surprise';
      next();
    }
    function apply(node) {
      var m = chess.move(node.san, { sloppy: true }); if (!m) return null;
      board.set(chess.fen()); board.setLast([m.from, m.to]); board.setArrows([]); moveList();
      CS.sound(chess.in_check() ? 'check' : m.captured ? 'cap' : 'move'); CS.haptic('tap'); return m;
    }
    function next() {
      if (ended) return;
      if (!cur.kids) return finish();
      if (chess.turn() !== tp.side) {
        busy = true; var myRun = runId;
        var kid = cur.kids[0];
        if (mode === 'surprise' && cur.kids.length > 1) kid = Math.random() < .5 ? cur.kids[0] : cur.kids[1 + Math.floor(Math.random() * (cur.kids.length - 1))];
        setTimeout(function () {
          if (ended || myRun !== runId) return; var m = apply(kid); cur = kid; busy = false;
          if (kid.end) return finish();
          if (mode === 'guided' || hints) say('Opponent plays ' + kid.san, kid.note); else say('Opponent plays ' + kid.san, 'Find the best reply.');
          if (mode === 'guided') showHint(true); else board.setArrows([]);
        }, 650);
      } else {
        if (!chess.history().length) say('Your move', mode === 'guided' ? cur.kids[0].note : 'Start the trap from memory.');
        if (mode === 'guided') showHint(true);
      }
    }
    function showHint(quiet) {
      if (chess.turn() !== tp.side || !cur.kids || ended) return;
      var node = cur.kids[0], c = new Chess(chess.fen()), m = c.move(node.san, { sloppy: true }); if (!m) return;
      board.setArrows([{ from: m.from, to: m.to, color: '#46e3ff' }]);
      if (!quiet) { hints++; clean = false; say('Hint: ' + node.san, node.note); }
      else say('Play ' + node.san, node.note);
    }
    function userMove(from, to, promo) {
      if (!myTurn()) return false;
      var c = new Chess(chess.fen()), m = c.move({ from: from, to: to, promotion: promo || 'q' }), want = cur.kids[0];
      if (m && norm(m.san) === norm(want.san)) {
        apply(want); cur = want; board.setArrows([]);
        if (want.end) { finish(); } else { say('Good: ' + want.san, want.note, 'good'); next(); }
        return true;
      }
      CS.sound('bad'); CS.haptic('warn'); wrong++; clean = false;
      say(m ? m.san + ' is playable, but it is not the trap' : 'Illegal move', 'Look for ' + (mode === 'guided' ? want.san : 'the move that keeps the pressure on') + '. Tap Hint if you are stuck.', 'bad');
      return false;
    }
    function finish() {
      if (ended) return; ended = true; busy = false; var e = cur.end || 'edge', s = CS.S(), m = s.mastery[id] || (s.mastery[id] = { runs: 0, streak: 0, mastered: false, best: 0 });
      var spr = e === 'mate' || e === 'win', xp = mode === 'guided' ? 10 : !clean ? 15 : mode === 'recall' ? 40 : 60;
      m.runs++; s.stats.traps++; if (spr && mode !== 'guided') s.stats.sprung++;
      if (mode !== 'guided') { m.streak = clean ? m.streak + 1 : 0; if (m.streak >= 3 && !m.mastered) { m.mastered = true; CS.toast('🎓 ' + tp.name + ' mastered'); CS.confetti(); } }
      CS.save(); CS.addXP(xp, clean ? 'clean run' : 'run');
      var title = e === 'mate' ? 'Checkmate!' : e === 'win' ? 'Winning position' : e === 'edge' ? 'You keep an edge' : 'Opponent dodged it';
      CS.sound(spr ? 'win' : 'good'); CS.haptic('success'); if (e === 'mate') CS.confetti();
      var tail = e === 'mate' ? 'The trap worked.' : e === 'win' ? 'You are clearly better.' : e === 'edge' ? 'A lasting advantage.' : 'They found the safe move, so you simply play on with a healthy position.';
      say(title, (cur.note ? cur.note + ' ' : '') + tail + (mode !== 'guided' ? (clean ? ' Clean run: ' + m.streak + '/3.' : ' A hint or a miss resets your clean streak.') : ''), 'good');
      statusEl.textContent = m.mastered ? 'Mastered' : 'Done';
      $('[data-act=restart]', root).innerHTML = ic('refresh') + 'Again';
    }
    function lines() {
      var ls = CS.leaves(tp), sh = CS.sheet('<h3>All lines</h3><p class="sub">Every branch of ' + esc(tp.name) + '. Check them with the engine to see how good each one really is for you.</p><div data-role="ls" style="margin-top:12px">' + ls.map(function (p, i) { var e = p[p.length - 1].end || ''; return '<div class="field" style="align-items:flex-start"><div class="grow"><div class="mono" style="font-size:13px;line-height:1.5">' + esc(CS.pathSan(p)) + '</div></div><div style="text-align:right"><span class="pill ' + (e === 'mate' || e === 'win' ? 'good' : e === 'edge' ? 'acc' : '') + '">' + e + '</span><div class="mono muted" style="font-size:12px;margin-top:4px" data-ev="' + i + '"></div></div></div>'; }).join('') + '</div><button class="btn pri full" style="margin-top:14px" data-act="chk">Check with ' + (SF.status().mode === 'native' ? 'Stockfish' : 'engine') + '</button>');
      CS.bind(sh.el, { chk: function (_, b) {
        b.disabled = true; b.textContent = 'Checking…'; var i = 0;
        (function one() {
          if (i >= ls.length) { b.textContent = 'Done'; return; }
          var k = i++, fen = CS.pathFen(ls[k]), a = CS.analyze(fen, { movetime: 180 });
          a.promise.then(function (r) { var v = r.w * (tp.side === 'w' ? 1 : -1), el = $('[data-ev="' + k + '"]', sh.el); if (el) { el.textContent = CS.fmtEval(v); el.style.color = v > 150 ? 'var(--good)' : v < -80 ? 'var(--bad)' : 'var(--fg2)'; } one(); });
        })();
      } });
    }
    CS.bind(root, { close: function () { CS.close(rec); }, lines: lines, hint: function () { if (ended) return; showHint(false); }, restart: function () { reset(); },
      m: function (mm) { mode = mm; reset(); } });
    reset();
    if (mode === 'guided' && !chess.history().length && tp.side === 'w') showHint(true);
  };

  /* ---------- Mates ---------- */
  CS.openMate = function (id) {
    var runM = 0, f = CSDATA.FINISHES.filter(function (x) { return x.id === id; })[0], chess, step, board, tries, hinted, done, rec, side = new Chess(f.fen).turn();
    var scr = CS.screen('<div class="wrap"><div class="nav"><button class="ibtn" data-act="close" aria-label="Back">' + ic('back') + '</button><h3 class="ell">' + esc(f.name) + '</h3><span class="sp"></span></div>' +
      '<div class="strip"><div class="av">' + (side === 'w' ? '♔' : '♚') + '</div><div class="grow"><b>' + (side === 'w' ? 'White' : 'Black') + ' to move</b></div><span class="pill acc">' + (f.solution.length > 1 ? 'Mate in ' + Math.ceil(f.solution.length / 2) : 'Mate in 1') + '</span></div>' + boardBlock() +
      '<div class="card coach" data-role="coach" style="margin-top:12px"></div><div class="row" style="margin-top:12px"><button class="btn grow" data-act="hint">' + ic('bulb') + 'Hint</button><button class="btn grow" data-act="reset">' + ic('refresh') + 'Reset</button><button class="btn pri grow" data-act="nextp" hidden>Next</button></div></div>');
    rec = scr; var root = scr.el, coachEl = CS.$('[data-role=coach]', root);
    function say(h, t, tone) { coachEl.innerHTML = '<div class="ico">' + (tone === 'bad' ? '!' : tone === 'good' ? '✓' : 'CS') + '</div><div><div class="h">' + esc(h) + '</div><p class="sub" style="margin:0;color:var(--fg)">' + esc(t) + '</p></div>'; }
    function reset() {
      runM++; chess = new Chess(f.fen); step = 0; tries = 0; hinted = false; done = false; CS.$('[data-act=nextp]', root).hidden = true;
      board = new CS.Board(CS.$('[data-role=board]', root), { flip: side === 'b', chess: function () { return chess; }, legal: function (sq) { return chess.moves({ square: sq, verbose: true }).map(function (m) { return { to: m.to, cap: !!m.captured }; }); }, canMove: function (sq) { if (done) return false; var p = chess.get(sq); return p && p.color === side; }, onMove: user });
      board.set(chess.fen(), { anim: false }); say('Find the mate', 'Checkmate in ' + Math.ceil(f.solution.length / 2) + '. Take your time.');
    }
    function user(from, to, promo) {
      var c = new Chess(chess.fen()), m = c.move({ from: from, to: to, promotion: promo || 'q' });
      if (m && norm(m.san) === norm(f.solution[step])) {
        chess.move({ from: from, to: to, promotion: promo || 'q' }); board.set(chess.fen()); board.setLast([from, to]); board.setArrows([]); CS.sound(chess.in_checkmate() ? 'win' : 'move'); step++;
        if (step >= f.solution.length) return solved();
        say('Good', 'Keep going.', 'good'); var mr = runM; setTimeout(function () { if (mr !== runM) return; var r = chess.move(f.solution[step], { sloppy: true }); board.set(chess.fen()); board.setLast([r.from, r.to]); step++; CS.sound('move'); }, 550);
        return true;
      }
      tries++; CS.sound('bad'); CS.haptic('warn'); say('Not quite', m ? m.san + ' does not force mate here.' : 'That move is not legal.', 'bad'); return false;
    }
    function solved() {
      done = true; var s = CS.S(), r = s.mates[id] || (s.mates[id] = { solved: false, count: 0 }), first = !r.solved; r.solved = true; r.count++; if (first) s.stats.mates++; CS.save();
      CS.sound('win'); CS.haptic('success'); say('Checkmate', f.idea, 'good'); CS.addXP(first ? 25 : 5, first ? 'first solve' : 'repeat'); CS.$('[data-act=nextp]', root).hidden = false; if (first) CS.confetti();
    }
    CS.bind(root, { close: function () { CS.close(rec); },
      hint: function () { if (done) return; var c = new Chess(chess.fen()), m = c.move(f.solution[step], { sloppy: true }); if (m) { board.setArrows([{ from: m.from, to: m.to }]); say('Hint', 'Look at ' + (CS.NAMES[m.piece] || 'piece') + ' on ' + m.from + '.'); } },
      reset: reset, nextp: function () { var i = CSDATA.FINISHES.indexOf(f), n = CSDATA.FINISHES[(i + 1) % CSDATA.FINISHES.length]; CS.close(rec); CS.openMate(n.id); } });
    reset();
  };
})();
