/* Chess CS core: storage, sound, haptics, icons, overlays and the board component. */
(function (root) {
  'use strict';
  var CS = root.CS = {};

  /* ---------- helpers ---------- */
  CS.$ = function (s, r) { return (r || document).querySelector(s); };
  CS.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  CS.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  CS.el = function (html) { var t = document.createElement('div'); t.innerHTML = html.trim(); return t.firstChild; };
  CS.today = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  CS.dayDiff = function (a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); };
  CS.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  CS.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  CS.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  // Delegated clicks: <button data-act="name" data-arg="x"> calls handlers.name(arg, element, event)
  CS.bind = function (rootEl, handlers) {
    // One delegated listener per element; binding again replaces the old handlers so re-rendering never stacks them.
    if (rootEl.__h) rootEl.removeEventListener('click', rootEl.__h);
    rootEl.__h = function (e) {
      var t = e.target.closest('[data-act]'); if (!t || !rootEl.contains(t)) return;
      var f = handlers[t.getAttribute('data-act')]; if (f) { CS.tick(); f(t.getAttribute('data-arg'), t, e); }
    };
    rootEl.addEventListener('click', rootEl.__h);
  };

  /* ---------- storage ---------- */
  var KEY = 'chesscs.v2';
  var defaults = function () {
    return { xp: 0, streak: 0, best: 0, last: '', week: {}, mastery: {}, mates: {}, games: [], ach: {}, stats: { games: 0, wins: 0, traps: 0, mates: 0, sprung: 0 },
      set: { theme: 'auto', board: 'glass', sound: true, haptics: true, anim: true, elo: 1600, time: 400, coach: true, tips: true, name: '' } };
  };
  var mem = null;
  CS.load = function () {
    var d = defaults(), raw = null;
    try { raw = root.localStorage.getItem(KEY); } catch (e) { }
    if (raw) { try { var p = JSON.parse(raw); for (var k in p) { if (k === 'set') for (var s in p.set) d.set[s] = p.set[s]; else if (k === 'stats') for (var s2 in p.stats) d.stats[s2] = p.stats[s2]; else d[k] = p[k]; } } catch (e) { } }
    mem = d; return d;
  };
  CS.save = function () { try { root.localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { } };
  CS.reset = function () { mem = defaults(); CS.save(); };
  CS.import = function (json) { var p = JSON.parse(json); if (typeof p !== 'object' || !p || typeof p.xp !== 'number') throw new Error('That is not a Chess CS backup.'); try { root.localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { } return CS.load(); };
  CS.S = function () { return mem || CS.load(); };

  /* ---------- progress ---------- */
  CS.levelOf = function (xp) { return 1 + Math.floor(Math.sqrt(xp / 60)); };
  CS.levelFloor = function (lv) { return 60 * (lv - 1) * (lv - 1); };
  var RANKS = ['Rookie', 'Pawn Pusher', 'Club Player', 'Tactician', 'Trap Setter', 'Expert', 'Candidate', 'Master', 'Grandmaster'];
  CS.rank = function (xp) { return RANKS[Math.min(RANKS.length - 1, Math.floor((CS.levelOf(xp) - 1) / 1.6))]; };
  CS.addXP = function (n, why) {
    var s = CS.S(), before = CS.levelOf(s.xp); s.xp += n;
    var t = CS.today(); s.week[t] = (s.week[t] || 0) + n;
    CS.touchStreak(); CS.save();
    var after = CS.levelOf(s.xp);
    CS.toast('+' + n + ' XP' + (why ? ' · ' + why : ''));
    if (after > before) { CS.toast('Level ' + after + ' · ' + CS.rank(s.xp)); CS.haptic('success'); CS.confetti(); }
    CS.checkAch();
    return n;
  };
  CS.touchStreak = function () {
    var s = CS.S(), t = CS.today();
    if (s.last === t) return;
    s.streak = s.last && CS.dayDiff(s.last, t) === 1 ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak); s.last = t;
  };
  CS.streakAlive = function () { var s = CS.S(); return s.last && CS.dayDiff(s.last, CS.today()) <= 1 ? s.streak : 0; };
  CS.ACH = [
    { id: 'first', e: '♟️', n: 'First blood', d: 'Finish a trap run', f: function (s) { return s.stats.traps >= 1; } },
    { id: 'spring', e: '🪤', n: 'Sprung', d: 'Win material or mate with a trap', f: function (s) { return s.stats.sprung >= 1; } },
    { id: 'master1', e: '🎓', n: 'Mastered one', d: 'Master any trap', f: function (s) { return CS.masteredCount() >= 1; } },
    { id: 'master5', e: '🧠', n: 'Five traps', d: 'Master 5 traps', f: function (s) { return CS.masteredCount() >= 5; } },
    { id: 'mates5', e: '👑', n: 'Closer', d: 'Solve 5 mates', f: function (s) { return Object.keys(s.mates).filter(function (k) { return s.mates[k].solved; }).length >= 5; } },
    { id: 'game1', e: '⚔️', n: 'In the arena', d: 'Finish a game vs Stockfish', f: function (s) { return s.stats.games >= 1; } },
    { id: 'win1', e: '🏆', n: 'First win', d: 'Beat the engine', f: function (s) { return s.stats.wins >= 1; } },
    { id: 'acc90', e: '🎯', n: 'Precision', d: '90% accuracy in a game', f: function (s) { return s.games.some(function (g) { return g.acc >= 90; }); } },
    { id: 'streak3', e: '🔥', n: 'On fire', d: '3 day streak', f: function (s) { return s.best >= 3; } },
    { id: 'streak7', e: '🌋', n: 'Unstoppable', d: '7 day streak', f: function (s) { return s.best >= 7; } },
    { id: 'elo2500', e: '🚀', n: 'Big engine', d: 'Beat Stockfish at 2200 or above', f: function (s) { return s.games.some(function (g) { return g.res === 'win' && g.elo >= 2200; }); } },
    { id: 'lv10', e: '💎', n: 'Level 10', d: 'Reach level 10', f: function (s) { return CS.levelOf(s.xp) >= 10; } }
  ];
  CS.checkAch = function () {
    var s = CS.S(), got = false;
    CS.ACH.forEach(function (a) { if (!s.ach[a.id] && a.f(s)) { s.ach[a.id] = CS.today(); got = true; CS.toast(a.e + ' ' + a.n + ' unlocked'); } });
    if (got) CS.save();
  };
  CS.masteredCount = function () { var m = CS.S().mastery; return Object.keys(m).filter(function (k) { return m[k].mastered; }).length; };

  /* ---------- sound and haptics ---------- */
  var actx = null;
  function ac() { if (!actx) { try { actx = new (root.AudioContext || root.webkitAudioContext)(); } catch (e) { } } if (actx && actx.state === 'suspended') actx.resume(); return actx; }
  function tone(f, d, type, vol, when) {
    var c = ac(); if (!c) return; var t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || .12, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + .02);
  }
  CS.sound = function (k) {
    if (!CS.S().set.sound) return;
    try {
      if (k === 'move') { tone(520, .07, 'triangle', .14); tone(310, .09, 'sine', .1, .01); }
      else if (k === 'cap') { tone(260, .12, 'sawtooth', .09); tone(180, .14, 'triangle', .13, .02); }
      else if (k === 'check') { tone(740, .1, 'square', .06); tone(880, .16, 'square', .06, .09); }
      else if (k === 'good') { tone(660, .1, 'sine', .12); tone(990, .16, 'sine', .1, .08); }
      else if (k === 'bad') { tone(220, .22, 'sawtooth', .07); tone(165, .3, 'sawtooth', .07, .12); }
      else if (k === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, .22, 'sine', .12, i * .1); }); }
      else if (k === 'lose') { [392, 330, 262].forEach(function (f, i) { tone(f, .3, 'triangle', .1, i * .16); }); }
      else if (k === 'tick') tone(900, .03, 'sine', .04);
    } catch (e) { }
  };
  CS.haptic = function (k) {
    if (!CS.S().set.haptics) return;
    try { if (root.AndroidEngine && root.AndroidEngine.haptic) root.AndroidEngine.haptic(k || 'tap'); else if (navigator.vibrate) navigator.vibrate(k === 'success' ? [12, 40, 12] : k === 'warn' ? 40 : 8); } catch (e) { }
  };
  CS.tick = function () { CS.haptic('tap'); };

  /* ---------- icons ---------- */
  var IC = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    trap: '<path d="M12 2l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z"/>',
    play: '<path d="M6 4l14 8-14 8z"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10M12 7v10"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    flip: '<path d="M7 4v13M7 17l-3-3M7 17l3-3M17 20V7M17 7l-3 3M17 7l3 3"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    share: '<path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    check: '<path d="M5 12l5 5 9-10"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', chev: '<path d="M9 5l7 7-7 7"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
  };
  CS.icon = function (n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; };

  /* ---------- overlays ---------- */
  var stack = [];
  CS.toast = function (msg) { var t = CS.el('<div class="toast" role="status">' + CS.esc(msg) + '</div>'); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2500); };
  CS.screen = function (html, opts) {
    opts = opts || {};
    var s = CS.el('<div class="screen">' + html + '</div>'); document.getElementById('app').appendChild(s);
    var rec = { el: s, onClose: opts.onClose, type: 'screen' }; stack.push(rec);
    document.getElementById('tabs').classList.add('hide');
    return rec;
  };
  CS.sheet = function (html, opts) {
    opts = opts || {};
    var sc = CS.el('<div class="scrim"></div>'), sh = CS.el('<div class="sheet" role="dialog"><div class="grab"></div>' + html + '</div>');
    document.body.appendChild(sc); document.body.appendChild(sh);
    var rec = { el: sh, scrim: sc, onClose: opts.onClose, type: 'sheet' }; stack.push(rec);
    sc.addEventListener('click', function () { CS.close(rec); });
    return rec;
  };
  CS.close = function (rec) {
    var i = stack.indexOf(rec); if (i < 0) return; stack.splice(i, 1);
    rec.el.classList.add('out'); if (rec.scrim) rec.scrim.classList.add('out');
    setTimeout(function () { rec.el.remove(); if (rec.scrim) rec.scrim.remove(); }, 280);
    if (rec.onClose) rec.onClose();
    if (!stack.some(function (r) { return r.type === 'screen'; })) document.getElementById('tabs').classList.remove('hide');
  };
  CS.back = function () { if (!stack.length) return false; CS.close(stack[stack.length - 1]); return true; };
  CS.depth = function () { return stack.length; };
  root.__back = function () { return CS.back(); };

  CS.confetti = function () {
    if (!CS.S().set.anim) return;
    var c = document.createElement('canvas'); c.className = 'confetti'; c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
    var g = c.getContext('2d'), cols = ['#46e3ff', '#7c6bff', '#ff6bd6', '#ffd166', '#3ddc8c'], ps = [];
    for (var i = 0; i < 90; i++) ps.push({ x: c.width / 2, y: c.height * .4, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 3, r: 3 + Math.random() * 4, c: cols[i % 5], a: Math.random() * 6 });
    var f = 0;
    (function step() { g.clearRect(0, 0, c.width, c.height); ps.forEach(function (p) { p.vy += .35; p.x += p.vx; p.y += p.vy; p.a += .2; g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - f / 90); g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); }); if (++f < 90) requestAnimationFrame(step); else c.remove(); })();
  };

  /* ---------- fen helpers ---------- */
  CS.parseFen = function (fen) {
    var rows = fen.split(' ')[0].split('/'), out = {};
    for (var r = 0; r < 8; r++) { var c = 0; for (var i = 0; i < rows[r].length; i++) { var ch = rows[r][i]; if (/\d/.test(ch)) c += +ch; else { out['abcdefgh'[c] + (8 - r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); c++; } } }
    return out;
  };
  function xy(sq, flip) { var f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return flip ? [7 - f, r] : [f, 7 - r]; }
  CS.xy = xy;
  CS.miniBoard = function (fen, px, flip) {
    var p = CS.parseFen(fen), h = '';
    for (var f = 0; f < 8; f++) for (var r = 0; r < 8; r++) { var c = flip ? [7 - f, r] : [f, 7 - r]; h += '<i class="sq ' + ((f + r) % 2 ? 'l' : 'd') + '" style="left:' + c[0] * 12.5 + '%;top:' + c[1] * 12.5 + '%"></i>'; }
    for (var sq in p) { var q = xy(sq, flip); h += '<i class="pc ' + p[sq] + '" style="transform:translate(' + q[0] * 100 + '%,' + q[1] * 100 + '%)"></i>'; }
    return '<div class="mini" style="width:' + px + 'px">' + h + '</div>';
  };
  var VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  CS.material = function (fen) {
    var p = CS.parseFen(fen), w = 0, b = 0, cw = { p: 0, n: 0, b: 0, r: 0, q: 0 }, cb = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    for (var s in p) { var t = p[s][1]; if (p[s][0] === 'w') { w += VAL[t]; cw[t] = (cw[t] || 0) + 1; } else { b += VAL[t]; cb[t] = (cb[t] || 0) + 1; } }
    var start = { p: 8, n: 2, b: 2, r: 2, q: 1 }, lostW = [], lostB = [];
    ['q', 'r', 'b', 'n', 'p'].forEach(function (t) { for (var i = cw[t] || 0; i < start[t]; i++) lostW.push(t); for (var j = cb[t] || 0; j < start[t]; j++) lostB.push(t); });
    return { diff: w - b, lostW: lostW, lostB: lostB };
  };

  /* ---------- board component ---------- */
  function Board(host, o) {
    this.o = o || {}; this.host = host; this.flip = !!this.o.flip; this.pieces = {}; this.sel = null; this.fen = null; this.drag = null; this.locked = false; this.arrowList = []; this.last = []; this.check = null;
    host.innerHTML = ''; host.classList.add('board');
    this.sqEls = {}; var self = this;
    for (var f = 0; f < 8; f++) for (var r = 0; r < 8; r++) {
      var sq = 'abcdefgh'[f] + (r + 1), d = document.createElement('i'); d.className = 'sq ' + ((f + r) % 2 ? 'l' : 'd'); host.appendChild(d); this.sqEls[sq] = d;
    }
    this.coords = []; this.layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.layer.setAttribute('class', 'arrows'); this.layer.setAttribute('viewBox', '0 0 8 8'); host.appendChild(this.layer);
    this.layout();
    host.addEventListener('pointerdown', function (e) { self.down(e); });
    host.addEventListener('pointermove', function (e) { self.move(e); });
    host.addEventListener('pointerup', function (e) { self.up(e); });
    host.addEventListener('pointercancel', function (e) { self.cancel(); });
  }
  Board.prototype.layout = function () {
    var self = this;
    for (var sq in this.sqEls) { var q = xy(sq, this.flip), e = this.sqEls[sq]; e.style.left = q[0] * 12.5 + '%'; e.style.top = q[1] * 12.5 + '%'; }
    this.coords.forEach(function (c) { c.remove(); }); this.coords = [];
    for (var i = 0; i < 8; i++) {
      var fileSq = 'abcdefgh'[this.flip ? 7 - i : i] + (this.flip ? 8 : 1), rankSq = (this.flip ? 'h' : 'a') + (this.flip ? i + 1 : 8 - i);
      var a = document.createElement('b'); a.className = 'co ' + ((this.sqEls[fileSq].className.indexOf(' l') > -1) ? 'l' : 'd'); a.textContent = fileSq[0]; a.style.left = (i * 12.5 + 8.5) + '%'; a.style.top = '90.5%'; this.host.appendChild(a); this.coords.push(a);
      var b = document.createElement('b'); b.className = 'co ' + ((this.sqEls[rankSq].className.indexOf(' l') > -1) ? 'l' : 'd'); b.textContent = rankSq[1]; b.style.left = '1.2%'; b.style.top = (i * 12.5 + 1) + '%'; this.host.appendChild(b); this.coords.push(b);
    }
    for (var s in this.pieces) this.place(this.pieces[s], s);
    this.paint();
  };
  Board.prototype.place = function (el, sq) { var q = xy(sq, this.flip); el.style.transform = 'translate(' + q[0] * 100 + '%,' + q[1] * 100 + '%)'; el.dataset.sq = sq; };
  Board.prototype.setFlip = function (f) { this.flip = !!f; this.layout(); this.drawArrows(); this.drawBadge(); };
  Board.prototype.set = function (fen, opt) {
    opt = opt || {}; var np = CS.parseFen(fen), old = this.pieces, self = this, next = {}, unOld = [], unNew = [];
    this.host.classList.toggle('noanim', opt.anim === false || !CS.S().set.anim);
    for (var sq in np) { if (old[sq] && old[sq].dataset.pc === np[sq]) { next[sq] = old[sq]; delete old[sq]; } else unNew.push(sq); }
    for (var s2 in old) unOld.push(s2);
    unNew.forEach(function (sq) {
      var best = -1, bd = 99;
      unOld.forEach(function (o, i) { if (o && old[o].dataset.pc === np[sq]) { var d = Math.abs(o.charCodeAt(0) - sq.charCodeAt(0)) + Math.abs(+o[1] - +sq[1]); if (d < bd) { bd = d; best = i; } } });
      if (best > -1) { var from = unOld[best]; next[sq] = old[from]; unOld[best] = null; self.place(next[sq], sq); }
      else { var e = document.createElement('i'); e.className = 'pc ' + np[sq]; e.dataset.pc = np[sq]; if (opt.anim !== false) { e.style.opacity = 0; } self.host.appendChild(e); self.place(e, sq); if (opt.anim !== false) requestAnimationFrame(function () { requestAnimationFrame(function () { e.style.opacity = ''; }); }); next[sq] = e; }
    });
    unOld.forEach(function (o) { if (o) { var e = old[o]; e.classList.add('gone'); setTimeout(function () { e.remove(); }, 260); } });
    this.pieces = next; this.fen = fen; this.sel = null; this.badge = null; this.targets = [];
    var turn = fen.split(' ')[1]; this.check = null;
    if (this.o.chess && this.o.chess().in_check()) { var b = this.o.chess().board(); for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) { var p = b[r][c]; if (p && p.type === 'k' && p.color === turn) this.check = 'abcdefgh'[c] + (8 - r); } }
    this.paint(); this.drawBadge();
  };
  Board.prototype.paint = function () {
    var self = this;
    for (var sq in this.sqEls) { var e = this.sqEls[sq], cl = e.className.replace(/ (hl|sel|chk|tgt|cap)/g, ''); if (this.last.indexOf(sq) > -1) cl += ' hl'; if (this.sel === sq) cl += ' sel'; if (this.check === sq) cl += ' chk'; var t = this.targets && this.targets.filter(function (x) { return x.to === sq; })[0]; if (t) cl += ' tgt' + (t.cap ? ' cap' : ''); e.className = cl; }
  };
  Board.prototype.setLast = function (a) { this.last = a || []; this.paint(); };
  Board.prototype.setArrows = function (a) { this.arrowList = a || []; this.drawArrows(); };
  Board.prototype.drawArrows = function () {
    var self = this, h = '<defs>';
    var cols = {}; this.arrowList.forEach(function (a) { cols[a.color || '#46e3ff'] = 1; });
    Object.keys(cols).forEach(function (c, i) { h += '<marker id="ah' + i + '" viewBox="0 0 4 4" refX="2.6" refY="2" markerWidth="2.1" markerHeight="2.1" orient="auto"><path d="M0 0L4 2L0 4z" fill="' + c + '"/></marker>'; });
    h += '</defs>';
    this.arrowList.forEach(function (a) {
      var i = Object.keys(cols).indexOf(a.color || '#46e3ff'), p = xy(a.from, self.flip), q = xy(a.to, self.flip), x1 = p[0] + .5, y1 = p[1] + .5, x2 = q[0] + .5, y2 = q[1] + .5, dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1;
      h += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + (x2 - dx / L * .32) + '" y2="' + (y2 - dy / L * .32) + '" stroke="' + (a.color || '#46e3ff') + '" stroke-width=".17" stroke-linecap="round" opacity=".85" marker-end="url(#ah' + i + ')"/>';
    });
    this.layer.innerHTML = h;
  };
  var BADGE = { best: ['c-best', '★'], good: ['c-good', '✓'], inacc: ['c-inacc', '?!'], mist: ['c-mist', '?'], blun: ['c-blun', '??'], book: ['c-book', '📖'], brill: ['c-brill', '!!'] };
  CS.BADGE = BADGE;
  Board.prototype.setBadge = function (sq, cls) { this.badge = sq && cls ? { sq: sq, cls: cls } : null; this.drawBadge(); };
  Board.prototype.drawBadge = function () {
    if (this.bEl) { this.bEl.remove(); this.bEl = null; }
    if (!this.badge || !BADGE[this.badge.cls]) return;
    var q = xy(this.badge.sq, this.flip), b = document.createElement('div'); b.className = 'badge ' + BADGE[this.badge.cls][0]; b.textContent = BADGE[this.badge.cls][1]; b.style.left = q[0] * 12.5 + '%'; b.style.top = q[1] * 12.5 + '%';
    this.host.appendChild(b); this.bEl = b;
  };
  Board.prototype.sqAt = function (e) {
    var r = this.host.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    var c = Math.floor(x * 8), rr = Math.floor(y * 8); return this.flip ? 'abcdefgh'[7 - c] + (rr + 1) : 'abcdefgh'[c] + (8 - rr);
  };
  Board.prototype.select = function (sq) {
    this.sel = sq; this.targets = sq ? (this.o.legal ? this.o.legal(sq) : []) : []; this.paint();
    if (sq) CS.haptic('select');
  };
  Board.prototype.down = function (e) {
    if (this.locked || this.promoting) return;
    var sq = this.sqAt(e); if (!sq) return;
    var mine = this.o.canMove ? this.o.canMove(sq) : false;
    if (this.sel && this.sel !== sq && this.targets.some(function (t) { return t.to === sq; })) { this.tryMove(this.sel, sq); this.drag = null; return; }
    if (mine) {
      this.select(sq); var el = this.pieces[sq];
      this.drag = { sq: sq, el: el, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
      try { this.host.setPointerCapture(e.pointerId); } catch (x) { }
    } else { this.select(null); }
  };
  Board.prototype.move = function (e) {
    var d = this.drag; if (!d || !d.el) return;
    if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 6) return;
    d.moved = true; d.el.classList.add('drag');
    var r = this.host.getBoundingClientRect(), s = r.width / 8, px = (e.clientX - r.left) / s - .5, py = (e.clientY - r.top) / s - .5 - .35;
    d.el.style.transform = 'translate(' + px * 100 + '%,' + py * 100 + '%) scale(1.15)';
  };
  Board.prototype.up = function (e) {
    var d = this.drag; this.drag = null; if (!d) return;
    try { this.host.releasePointerCapture(d.id); } catch (x) { }
    d.el.classList.remove('drag');
    if (!d.moved) { if (this.sel === d.sq && this.tapSel === d.sq) { this.select(null); this.tapSel = null; } else this.tapSel = d.sq; return; }
    var to = this.sqAt(e); this.place(d.el, d.sq);
    if (to && to !== d.sq && this.targets.some(function (t) { return t.to === to; })) this.tryMove(d.sq, to); else this.select(d.sq);
  };
  Board.prototype.cancel = function () { if (this.drag) { this.drag.el.classList.remove('drag'); this.place(this.drag.el, this.drag.sq); this.drag = null; } };
  Board.prototype.tryMove = function (from, to) {
    var self = this, piece = this.pieces[from] && this.pieces[from].dataset.pc, last = to[1];
    this.tapSel = null;
    if (piece && piece[1] === 'p' && (last === '8' || last === '1')) {
      this.promoting = true; var col = piece[0], ov = CS.el('<div class="promo"><div></div></div>');
      ['q', 'n', 'r', 'b'].forEach(function (t) { var b = document.createElement('i'); b.className = 'pc ' + col + t; b.onclick = function () { ov.remove(); self.promoting = false; self.finish(from, to, t); }; ov.firstChild.appendChild(b); });
      ov.onclick = function (ev) { if (ev.target === ov) { ov.remove(); self.promoting = false; self.select(null); self.set(self.fen, { anim: false }); } };
      this.host.appendChild(ov); return;
    }
    this.finish(from, to);
  };
  Board.prototype.finish = function (from, to, promo) {
    var ok = this.o.onMove ? this.o.onMove(from, to, promo) : false;
    this.sel = null; this.targets = []; this.paint();
    if (ok === false) this.set(this.fen, { anim: false });
  };
  CS.Board = Board;
})(window);
