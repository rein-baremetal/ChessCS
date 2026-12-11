#!/usr/bin/env node
// Inlines the interface (web/) into one self-contained page for the Android app.
// Output: app/src/main/assets/web/index.html
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..', 'web'), rd = f => fs.readFileSync(path.join(W, f), 'utf8');
const b64 = f => fs.readFileSync(path.join(W, f)).toString('base64');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const map = {
  INTER: b64('fonts/inter-latin-wght-normal.woff2'), MONO: b64('fonts/jetbrains-mono-latin-wght-normal.woff2'),
  CSS: rd('style.css'), PIECES: rd('pieces.css'), CHESS: safe(rd('chess.min.js')), TRAPS: safe(rd('traps.js')), ENGINEJS: safe(rd('engine-js.js')),
  UCI: safe(rd('uci.js')), CORE: safe(rd('core.js')), GAME: safe(rd('game.js')), S1: safe(rd('screens1.js')), S2: safe(rd('screens2.js')), MAIN: safe(rd('main.js'))
};
let html = rd('index.template.html');
html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in map ? map[k] : m));
const out = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'web');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('web/index.html', (html.length / 1024).toFixed(0) + ' KB');
