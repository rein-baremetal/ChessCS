/* Chess CS boot and router. */
(function () {
  'use strict';
  var CS = window.CS, TABS = [['home', 'Home', 'home'], ['traps', 'Practice', 'trap'], ['play', 'Play', 'play'], ['analyze', 'Analyze', 'scan'], ['me', 'You', 'me']], cur = null;
  function build() {
    var app = document.getElementById('app'), nav = '';
    TABS.forEach(function (t) { var v = document.createElement('section'); v.className = 'view'; v.id = 'v-' + t[0]; app.appendChild(v); nav += '<button data-tab="' + t[0] + '" aria-label="' + t[1] + '">' + CS.icon(t[2]) + t[1] + '</button>'; });
    document.querySelector('#tabs nav').innerHTML = nav;
    document.querySelector('#tabs nav').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) { CS.tick(); CS.go(b.getAttribute('data-tab')); } });
  }
  CS.go = function (tab, arg) {
    if (!CS.views[tab]) tab = 'home';
    var prev = cur && document.getElementById('v-' + cur); if (prev && prev.__stop && cur !== tab) prev.__stop();
    cur = tab;
    TABS.forEach(function (t) { var v = document.getElementById('v-' + t[0]); v.classList.toggle('on', t[0] === tab); });
    CS.$$('#tabs [data-tab]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    var el = document.getElementById('v-' + tab); el.scrollTop = 0; CS.views[tab](el, arg);
    try { if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab); } catch (e) { }
  };
  CS.current = function () { return cur; };
  var oldBack = window.__back;
  window.__back = function () { if (CS.back()) return true; if (cur && cur !== 'home') { CS.go('home'); return true; } return false; };
  window.__paused = function (p) { if (p) { try { SF.go; } catch (e) { } } };
  window.addEventListener('hashchange', function () { var h = location.hash.replace('#', ''); if (h && h !== cur && CS.views[h]) CS.go(h); });
  window.addEventListener('error', function (e) { try { CS.toast('Something went wrong'); } catch (x) { } });
  function boot() {
    CS.load(); CS.applyTheme(); build();
    var h = location.hash.replace('#', ''); CS.go(CS.views[h] ? h : 'home');
    CS.touchStreak && 0;
    SF.init().then(function () { if (cur === 'home') CS.go('home'); var sp = document.querySelector('.splash'); if (sp) { sp.classList.add('off'); setTimeout(function () { sp.remove(); }, 600); } });
    setTimeout(function () { var sp = document.querySelector('.splash'); if (sp) sp.classList.add('off'); }, 4000);
    if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { if (CS.S().set.theme === 'auto') CS.applyTheme(); }); } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
