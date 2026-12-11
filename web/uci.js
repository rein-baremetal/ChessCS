/* Engine adapter. One API for two back ends:
     native   Stockfish running inside the Android app, spoken to over UCI through window.AndroidEngine
     builtin  a small JavaScript engine, used when the page is opened in a normal browser
   Every search returns the same shape, so the interface never needs to know which one it is talking to.

   SF.init()                  -> Promise<{ mode, name, error? }>
   SF.go(fen, opts)           -> { promise, cancel() }   opts: depth, movetime, multipv, elo (null = full strength), onInfo(lines)
   SF.newGame()               -> Promise
   SF.status()                -> { mode, ready, name, threads, hash, error }
   A search result is { best: 'e2e4' | null, lines: [{ multipv, depth, cp, mate, pv: ['e2e4', ...], nodes, nps }], depth, cancelled }
   cp and mate are from the side to move, as in UCI. SF.white(line, fen) turns a line into a white-view number. */
(function (root) {
  var A = root.AndroidEngine || null;
  var st = { mode: 'none', ready: false, name: '', threads: 1, hash: 16, error: '', eloMin: 1320, eloMax: 3190, hasElo: false };
  var listeners = [];
  var readyResolve = null;
  var chain = Promise.resolve();
  var current = null;
  var initPromise = null;

  function emit(line) { for (var i = 0; i < listeners.length; i++) listeners[i](line); }
  function onLine(fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i > -1) listeners.splice(i, 1); }; }
  function send(cmd) { if (A) A.send(cmd); }

  // The Android side calls these two.
  root.__sfLines = function (arr) { for (var i = 0; i < arr.length; i++) emit(arr[i]); };
  root.__sfReady = function (json) { var r = {}; try { r = JSON.parse(json); } catch (e) { r = { ok: false, error: 'Bad reply from the app.' }; } if (readyResolve) readyResolve(r); };

  function waitFor(re, ms) {
    return new Promise(function (resolve, reject) {
      var off, timer;
      off = onLine(function (l) { if (re.test(l)) { clearTimeout(timer); off(); resolve(l); } });
      timer = setTimeout(function () { off(); reject(new Error('Engine did not answer in time.')); }, ms || 20000);
    });
  }

  function whiteNum(line, fen) {
    var turnW = (fen.split(' ')[1] || 'w') === 'w';
    var v = line.mate != null ? (line.mate === 0 ? -10000 : (line.mate > 0 ? 10000 - line.mate : -10000 - line.mate)) : (line.cp || 0);
    return turnW ? v : -v;
  }

  function parseInfo(l) {
    // info depth 12 seldepth 17 multipv 1 score cp 34 nodes 1234 nps 560000 time 12 pv e2e4 e7e5
    var t = l.split(' '), o = { multipv: 1, depth: 0, cp: null, mate: null, pv: [], nodes: 0, nps: 0, bound: false };
    for (var i = 1; i < t.length; i++) {
      var k = t[i];
      if (k === 'depth') o.depth = +t[++i];
      else if (k === 'multipv') o.multipv = +t[++i];
      else if (k === 'score') { var kind = t[++i], val = +t[++i]; if (kind === 'cp') o.cp = val; else if (kind === 'mate') o.mate = val; }
      else if (k === 'lowerbound' || k === 'upperbound') o.bound = true;
      else if (k === 'nodes') o.nodes = +t[++i];
      else if (k === 'nps') o.nps = +t[++i];
      else if (k === 'pv') { o.pv = t.slice(i + 1); break; }
    }
    return o;
  }

  /* ---------- native back end ---------- */
  function initNative() {
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve({ ok: false, error: 'The engine took too long to start.' }); } }, 90000);
      readyResolve = function (r) { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
      try { A.start(); } catch (e) { clearTimeout(timer); done = true; resolve({ ok: false, error: 'No engine bridge.' }); }
    }).then(function (r) {
      if (!r.ok) { st.error = r.error || 'The engine could not start.'; return false; }
      var opts = {};
      var off = onLine(function (l) {
        var m = /^option name (.+?) type (\w+)(.*)$/.exec(l);
        if (m) opts[m[1]] = { type: m[2], rest: m[3] };
        var n = /^id name (.+)$/.exec(l); if (n) st.name = n[1];
      });
      send('uci');
      return waitFor(/^uciok$/, 30000).then(function () {
        off();
        var nets = r.nets || {};
        for (var o in nets) if (opts[o]) send('setoption name ' + o + ' value ' + nets[o]);
        var cores = r.cores || 2;
        st.threads = Math.max(1, Math.min(4, cores >> 1));
        st.hash = cores >= 6 ? 64 : 32;
        if (opts.Threads) send('setoption name Threads value ' + st.threads);
        if (opts.Hash) send('setoption name Hash value ' + st.hash);
        if (opts.UCI_Elo) {
          var mm = /min (\d+) max (\d+)/.exec(opts.UCI_Elo.rest);
          if (mm) { st.eloMin = +mm[1]; st.eloMax = +mm[2]; }
          st.hasElo = true;
        }
        send('isready');
        return waitFor(/^readyok$/, 120000);
      }).then(function () { st.abi = r.abi; return true; });
    }).catch(function (e) { st.error = e.message || 'Engine error.'; return false; });
  }

  function runNative(req) {
    return new Promise(function (resolve) {
      var lines = [], depth = 0, finished = false, off;
      current = req;
      send('setoption name MultiPV value ' + (req.multipv || 1));
      if (st.hasElo) {
        if (req.elo != null && req.elo < st.eloMax) {
          send('setoption name UCI_LimitStrength value true');
          send('setoption name UCI_Elo value ' + Math.max(st.eloMin, Math.min(st.eloMax, Math.round(req.elo))));
        } else send('setoption name UCI_LimitStrength value false');
      }
      send('position fen ' + req.fen);
      var go = 'go';
      if (req.depth) go += ' depth ' + req.depth;
      if (req.movetime) go += ' movetime ' + req.movetime;
      if (!req.depth && !req.movetime) go += ' depth 12';
      var lastEmit = 0;
      off = onLine(function (l) {
        if (l.indexOf('info') === 0 && l.indexOf(' pv ') > -1) {
          var o = parseInfo(l);
          if (o.bound && lines[o.multipv - 1]) return;
          lines[o.multipv - 1] = o; if (o.multipv === 1 && o.depth > depth) depth = o.depth;
          var now = Date.now();
          if (req.onInfo && now - lastEmit > 100) { lastEmit = now; req.onInfo(lines.filter(Boolean), depth); }
        } else if (l.indexOf('bestmove') === 0 && !finished) {
          finished = true; off();
          var b = l.split(' ')[1];
          var out = { best: b && b !== '(none)' ? b : null, lines: lines.filter(Boolean), depth: depth, cancelled: !!req.cancelled };
          if (!out.lines.length && !out.best) out.lines = [{ multipv: 1, depth: 0, cp: null, mate: 0, pv: [], nodes: 0, nps: 0 }];
          current = null;
          if (req.onInfo) req.onInfo(out.lines, depth);
          resolve(out);
        }
      });
      send(go);
    });
  }

  /* ---------- built-in back end ---------- */
  function uciOf(m) { return m.from + m.to + (m.promotion || ''); }
  function runBuiltin(req) {
    var J = root.CSJS;
    return new Promise(function (resolve) {
      current = req;
      var cap = req.depth ? Math.min(req.depth, 5) : (req.movetime && req.movetime <= 300 ? 3 : req.movetime && req.movetime <= 1000 ? 4 : 5);
      var elo = req.elo, slack = 0;
      if (elo != null && elo < 3190) {
        if (elo < 1500) { cap = 1; slack = 250; } else if (elo < 1800) { cap = Math.min(cap, 2); slack = 100; }
        else if (elo < 2200) { cap = Math.min(cap, 3); slack = 35; } else if (elo < 2700) { cap = Math.min(cap, 4); slack = 10; }
      }
      var d = 1, last = null;
      function fin() {
        var all = last || [];
        var out = { best: null, lines: [], depth: d - 1, cancelled: !!req.cancelled };
        if (all.length) {
          var top = all[0].cp, pool = all.filter(function (m) { return m.cp >= top - slack; });
          if (top >= J.MATE - 50) pool = [all[0]];
          var pick = pool[Math.floor(Math.random() * pool.length)];
          out.best = uciOf(pick);
          var n = req.multipv || 1;
          out.lines = all.slice(0, n).map(function (m, i) { return toLine(m, i + 1, d - 1); });
        } else out.lines = [{ multipv: 1, depth: 0, cp: null, mate: 0, pv: [], nodes: 0, nps: 0 }];
        current = null; resolve(out);
      }
      function step() {
        if (req.cancelled || d > cap) return fin();
        var t0 = Date.now();
        last = J.rootScores(req.fen, d);
        if (req.onInfo && last.length) req.onInfo(last.slice(0, req.multipv || 1).map(function (m, i) { return toLine(m, i + 1, d); }), d);
        d++;
        if (req.movetime && Date.now() - req.t0 > req.movetime) { return fin(); }
        setTimeout(step, 0);
      }
      req.t0 = Date.now();
      setTimeout(step, 0);
    });
  }
  function toLine(m, i, depth) {
    var J = root.CSJS, line = { multipv: i, depth: depth, cp: m.cp, mate: null, pv: [uciOf(m)], nodes: 0, nps: 0 };
    if (Math.abs(m.cp) > J.MATE - 200) { var plies = J.MATE - Math.abs(m.cp); line.mate = (m.cp > 0 ? 1 : -1) * Math.max(1, Math.ceil(plies / 2)); line.cp = null; }
    return line;
  }

  /* ---------- public ---------- */
  function init() {
    if (initPromise) return initPromise;
    var p = A ? initNative() : Promise.resolve(false);
    initPromise = p.then(function (ok) {
      if (ok) { st.mode = 'native'; st.ready = true; if (!st.name) st.name = 'Stockfish'; }
      else { st.mode = 'builtin'; st.ready = true; st.name = 'Built-in engine'; if (!A) st.error = ''; }
      return { mode: st.mode, name: st.name, error: st.error };
    });
    return initPromise;
  }

  var reqs = [];
  function go(fen, opts) {
    opts = opts || {};
    var req = { fen: fen, depth: opts.depth, movetime: opts.movetime, multipv: opts.multipv || 1, elo: opts.elo == null ? null : opts.elo, onInfo: opts.onInfo, cancelled: false };
    // replace: true drops every search that is still waiting or running, so only the latest position is analysed.
    if (opts.replace) reqs.forEach(function (r) { if (!r.cancelled) { r.cancelled = true; if (current === r && st.mode === 'native') send('stop'); } });
    reqs.push(req);
    var p = chain.then(function () {
      if (req.cancelled) return { best: null, lines: [], depth: 0, cancelled: true };
      return (initPromise || Promise.resolve()).then(function () {
        if (req.cancelled) return { best: null, lines: [], depth: 0, cancelled: true };
        return st.mode === 'native' ? runNative(req) : runBuiltin(req);
      });
    }).then(function (r) { reqs.splice(reqs.indexOf(req), 1); return r; }, function (e) { reqs.splice(reqs.indexOf(req), 1); throw e; });
    chain = p.catch(function () { });
    return { promise: p, cancel: function () { if (!req.cancelled) { req.cancelled = true; if (current === req && st.mode === 'native') send('stop'); } } };
  }

  function newGame() {
    return chain.then(function () { return initPromise; }).then(function () {
      if (st.mode !== 'native') return;
      send('ucinewgame'); send('isready'); return waitFor(/^readyok$/, 30000).catch(function () { });
    });
  }

  root.SF = {
    init: init, go: go, newGame: newGame, onLine: onLine,
    status: function () { return { mode: st.mode, ready: st.ready, name: st.name, threads: st.threads, hash: st.hash, error: st.error, eloMin: st.eloMin, eloMax: st.eloMax, abi: st.abi }; },
    white: whiteNum,
    winPct: function (cp) { return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-3000, Math.min(3000, cp)))) - 1); },
    available: function () { return !!A; }
  };
})(typeof window !== 'undefined' ? window : this);
