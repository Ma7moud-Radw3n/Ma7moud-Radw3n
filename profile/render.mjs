import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const FULL = 1280, HALF = 630, MONO = 0.6;
const THEMES = {
  light: { name: 'light', bg: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', muted: '#7A5E5A', panel: '#F7ECE5', glint: '#F08A80',
    shades: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    portrait: ['#F1E2DD', '#F7C6BF', '#F3A79F', '#F08A80', '#E1141A', '#B70E14', '#9A0B10'] },
  dark: { name: 'dark', bg: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', muted: '#A98F8B', panel: '#1C0F10', glint: '#FF5A5E',
    shades: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    portrait: ['#24100F', '#5A0D12', '#7A1015', '#9A1218', '#C41419', '#E1141A', '#FF5A5E'] },
};
const r2 = n => Math.round(n * 100) / 100;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textW = (s, size) => String(s).length * MONO * size;
function cut(s, maxW, size) { s = String(s); if (textW(s, size) <= maxW) return s;
  const n = Math.max(1, Math.floor(maxW / (MONO * size)) - 1); return s.slice(0, n) + '…'; }
function wrap(s, size, maxW, maxLines) { const words = String(s).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w;
    if (textW(t, size) > maxW && cur) { lines.push(cur); cur = w; if (lines.length === maxLines) break; } else cur = t; }
  if (lines.length < maxLines && cur) lines.push(cur);
  return lines.slice(0, maxLines).map((l, i, a) => i === a.length - 1 && textW(l, size) > maxW ? cut(l, maxW, size) : l); }
const delayAttr = d => d === undefined ? '' : ` style="animation-delay:${Array.isArray(d) ? d.map(x => x + 'ms').join(',') : d + 'ms'}"`;
function sq(x, y, w, fill, o = {}) { const h = o.h ?? w;
  return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${o.rx ?? 2}"${fill ? ` fill="${fill}"` : ''}${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw ?? 1}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}${delayAttr(o.delay)}/>`; }
function txt(x, y, s, o = {}) {
  return `<text x="${r2(x)}" y="${r2(y)}" font-size="${o.size ?? 14}" fill="${o.fill ?? '#000'}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.weight ? ` font-weight="${o.weight}"` : ''}${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}${delayAttr(o.delay)}>${esc(s)}</text>`; }
function fnv(str) { let h = 0x811c9dc5; for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193); } return h >>> 0; }
const hash7 = s => fnv(s).toString(16).padStart(8, '0').slice(0, 7);
function rng(seed) { let s = fnv(seed) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

const fontCache = new Map();
let fontBuf;
async function fontFace(text) {
  const chars = [...new Set(text)].sort().join('');
  if (!fontCache.has(chars)) {
    fontBuf ??= await readFile(path.join(HERE, 'fonts', 'JetBrainsMono-Regular.woff2'));
    const out = await subsetFont(fontBuf, chars || ' ', { targetFormat: 'woff2' });
    fontCache.set(chars, `@font-face{font-family:JBM;src:url(data:font/woff2;base64,${Buffer.from(out).toString('base64')}) format('woff2');font-style:normal;font-weight:400}`);
  }
  return fontCache.get(chars);
}
const KEYFRAMES = `
@keyframes pop{0%{opacity:0;transform:scale(.2);animation-timing-function:cubic-bezier(.16,1,.3,1)}7%{opacity:1;transform:scale(1.12);animation-timing-function:cubic-bezier(.175,.885,.32,1.275)}13%{opacity:1;transform:scale(1)}88%{opacity:1;transform:scale(1);animation-timing-function:cubic-bezier(.4,0,1,1)}94%{opacity:0;transform:scale(.62)}100%{opacity:0;transform:scale(.2)}}
@keyframes drop{0%{opacity:0;transform:translateY(-26px);animation-timing-function:cubic-bezier(.16,1,.3,1)}8%{opacity:1;transform:translateY(0)}88%{opacity:1;transform:translateY(0);animation-timing-function:cubic-bezier(.4,0,1,1)}95%,100%{opacity:0;transform:translateY(-26px)}}
@keyframes flip{0%{opacity:0;transform:scaleX(.04);animation-timing-function:cubic-bezier(.16,1,.3,1)}7%{opacity:1;transform:scaleX(1)}88%{opacity:1;transform:scaleX(1);animation-timing-function:cubic-bezier(.4,0,1,1)}95%,100%{opacity:0;transform:scaleX(.04)}}
@keyframes fade{0%{opacity:0;animation-timing-function:cubic-bezier(.2,0,0,1)}8%{opacity:1}88%{opacity:1;animation-timing-function:cubic-bezier(.4,0,1,1)}94%,100%{opacity:0}}
@keyframes row{0%{opacity:0;transform:translateY(14px);animation-timing-function:cubic-bezier(.16,1,.3,1)}8%{opacity:1;transform:translateY(0)}88%{opacity:1;transform:translateY(0);animation-timing-function:cubic-bezier(.4,0,1,1)}95%,100%{opacity:0;transform:translateY(14px)}}`;
const baseCss = () => `text{font-family:JBM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre}
.pop,.drop,.flip,.fade,.row,.name{transform-box:fill-box;transform-origin:center}
${KEYFRAMES}
@media (prefers-reduced-motion:reduce){.pop,.drop,.flip,.fade,.row,.glint,.name,.noise,.sweep,.bar,.note,.line{animation:none!important}}`;
const animCss = D => `.pop{animation:pop ${D}s linear infinite}.drop{animation:drop ${D}s linear infinite}.flip{animation:flip ${D}s linear infinite}.fade{animation:fade ${D}s linear infinite}.row{animation:row ${D}s linear infinite}`;
async function card({ w, h, theme, body, css = '', label, name }) {
  const face = await fontFace(body.replace(/<[^>]*>/g, ''));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><style>${face}${baseCss()}${css}</style><rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="18" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>${body}</svg>`;
  return { name, w, h, theme: theme.name, svg, label };
}
const sampleBadge = (t, x, y) => { const w = textW('Sample data', 10) + 18;
  return sq(x - w, y - 13, w, t.panel, { h: 20, rx: 6, stroke: t.border }) + txt(x - w / 2, y + 1, 'Sample data', { size: 10, fill: t.muted, anchor: 'middle' }); };

const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const ICONS = new Map();
for (const [k, v] of Object.entries(simpleIcons)) if (k.startsWith('si') && v?.path) ICONS.set(slug(v.title ?? k.slice(2)), v.path);
const LINE_ICONS = {
  mail: 'M3.5 6.5h17v11h-17V6.5zM3.5 6.8l8.5 6 8.5-6',
  reactnative: 'M7 2.5h10v19H7zM10.5 18.5h3',
  codex: 'M4.4 7.2 9.2 12l-4.8 4.8M12.6 17h7',
};
function icon(name, x, y, size, color) {
  const key = slug(name);
  if (ICONS.has(key)) return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${r2(size / 24)})"><path d="${ICONS.get(key)}" fill="${color}"/></g>`;
  if (LINE_ICONS[key]) return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${r2(size / 24)})"><path d="${LINE_ICONS[key]}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${r2(size / 24)})"><rect x="3" y="3" width="18" height="18" rx="4.5" fill="none" stroke="${color}" stroke-width="1.8"/><rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="${color}"/></g>`;
}

async function portraitLevels(file, cols = 40) {
  const meta = await sharp(file).metadata();
  const rows = Math.max(1, Math.round(cols * meta.height / meta.width));
  const { data } = await sharp(file).resize(cols, rows, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lums = [];
  for (let i = 0; i < cols * rows; i++) lums.push(0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2]);
  const sorted = [...lums].sort((a, b) => a - b);
  const lo = sorted[Math.floor(0.01 * (sorted.length - 1))], hi = sorted[Math.ceil(0.99 * (sorted.length - 1))];
  const grid = [];
  for (let y = 0; y < rows; y++) { const row = [];
    for (let x = 0; x < cols; x++) row.push(Math.min(1, Math.max(0, (lums[y * cols + x] - lo) / Math.max(1, hi - lo))));
    grid.push(row); }
  return grid;
}

const PIXEL = {
  A: ['01110','10001','10001','11111','10001','10001','10001'], B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01110','10001','10000','10000','10000','10001','01110'], D: ['11100','10010','10001','10001','10001','10010','11100'],
  E: ['11111','10000','10000','11110','10000','10000','11111'], F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01110','10001','10000','10111','10001','10001','01111'], H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['01110','00100','00100','00100','00100','00100','01110'], J: ['00111','00010','00010','00010','00010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'], L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'], N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'], P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'], R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'], T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'], V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','11011','10001'], X: ['10001','01010','00100','00100','00100','01010','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'], Z: ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10001','10011','10101','11001','10001','01110'], '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00010','00100','01000','11111'], '3': ['11111','00010','00100','00010','00001','10001','01110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'], '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['00110','01000','10000','11110','10001','10001','01110'], '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'], '9': ['01110','10001','10001','01111','00001','00010','01100'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000'], '.': ['00000','00000','00000','00000','00000','01100','01100'],
  '-': ['00000','00000','00000','01110','00000','00000','00000'], '?': ['01110','10001','00001','00110','00100','00000','00100'],
};

function headerCard(t, cfg, levels) {
  const D = 12, W = FULL, H = 420, cell = 7.8, pad = 1.4, px = 40, py = 15;
  const rows = levels.length, cols = levels[0].length;
  let body = `<rect x="${px - 8}" y="${py - 8}" width="${cols * cell + 16}" height="${rows * cell + 16}" rx="12" fill="${t.panel}" stroke="${t.border}" stroke-width="1.5"/>`;
  for (let x = 0; x < cols; x++) { body += `<g class="pop" style="animation-delay:${x * 20}ms">`;
    for (let y = 0; y < rows; y++) { const norm = levels[y][x];
      const level = t.name === 'dark' ? Math.round(Math.pow(norm, 0.85) * 6) : Math.round((1 - norm) * 6);
      body += sq(px + x * cell, py + y * cell, cell - pad, t.portrait[level], { rx: 1.7 }); }
    body += '</g>'; }
  const name = String(cfg.name).slice(0, 8).toUpperCase();
  const ncols = name.length * 6 - 1, ncell = Math.min(18, Math.floor(800 / ncols)), nx = 440, ny = 100;
  const rand = rng('graph:' + cfg.username);
  for (let c = 0; c < ncols; c++) { body += `<g class="noise" opacity="0" style="animation-delay:${c * 14}ms">`;
    for (let r = 0; r < 7; r++) body += sq(nx + c * ncell, ny + r * ncell, ncell - 2.2, t.shades[Math.floor(rand() * 5)], { rx: 2.2 });
    body += '</g>'; }
  for (let c = 0; c < ncols; c++) { const gi = Math.floor(c / 6), gc = c % 6;
    body += `<g class="name" fill="${t.shades[4]}" style="animation-delay:${700 + c * 26}ms,${2500 + c * 26}ms">`;
    if (gc < 5) { const glyph = PIXEL[name[gi]] ?? PIXEL['?'];
      for (let r = 0; r < 7; r++) if (glyph[r][gc] === '1') body += sq(nx + c * ncell, ny + r * ncell, ncell - 2.2, null, { rx: 2.2 }); }
    body += '</g>'; }
  body += txt(440, 288, cut(cfg.role, 780, 22), { size: 22, fill: t.text, cls: 'fade', delay: 1500 });
  body += txt(440, 322, cfg.location, { size: 17, fill: t.muted, cls: 'fade', delay: 1650 });
  const css = `${animCss(D)}.name{animation:pop ${D}s linear infinite,glint ${D}s linear infinite}.noise{animation:noise ${D}s linear infinite}
@keyframes glint{0%,24%{fill:${t.shades[4]}}29%{fill:${t.glint}}34%,100%{fill:${t.shades[4]}}}
@keyframes noise{0%{opacity:0}4%{opacity:.95}24%{opacity:.95}32%,100%{opacity:0}}`;
  return { name: 'header', w: W, h: H, theme: t, body, css, label: `${cfg.name} — ${cfg.role}, ${cfg.location}` };
}

function aboutCard(t, cfg) {
  const D = 11, W = FULL, H = 320, rows = cfg.about.slice(0, 5), top = 100, step = 56, lineX = 52;
  const firstY = top - 6, lastY = top + (rows.length - 1) * step - 6, len = Math.max(1, lastY - firstY);
  let body = txt(40, 52, 'git log --graph --oneline', { size: 15, fill: t.muted });
  body += `<line x1="40" y1="70" x2="${W - 40}" y2="70" stroke="${t.border}" stroke-width="1"/>`;
  body += `<line class="line" x1="${lineX}" y1="${firstY}" x2="${lineX}" y2="${lastY}" stroke="${t.shades[1]}" stroke-width="2" stroke-linecap="round"/>`;
  rows.forEach((c, i) => { const y = top + i * step;
    body += `<g class="row" style="animation-delay:${320 + i * 140}ms">`
      + sq(lineX - 4.5, y - 10.5, 9, t.shades[4], { rx: 2 })
      + txt(76, y, hash7(c.message), { size: 15, fill: t.shades[4] })
      + (i === 0 ? txt(160, y, '(HEAD -> main)', { size: 14, fill: t.muted }) : '')
      + txt(310, y, cut(c.message, 780, 17), { size: 17, fill: t.text })
      + txt(W - 40, y, c.date, { size: 14, fill: t.muted, anchor: 'end' }) + '</g>'; });
  const css = `${animCss(D)}.line{stroke-dasharray:${len};stroke-dashoffset:0;animation:draw ${D}s linear infinite}
@keyframes draw{0%{stroke-dashoffset:${len};animation-timing-function:cubic-bezier(.16,1,.3,1)}14%{stroke-dashoffset:0}88%{stroke-dashoffset:0;animation-timing-function:cubic-bezier(.4,0,1,1)}94%,100%{stroke-dashoffset:${len}}}`;
  return { name: 'about', w: W, h: H, theme: t, body, css, label: 'About — recent work as a git log graph' };
}

function stackCard(t, cfg) {
  const D = 12, items = cfg.stack.slice(0, 16), pad = 36, gap = 12, cols = 8;
  const tileW = (FULL - 72 - 84) / 8, tileH = 112, rows = Math.ceil(items.length / cols);
  const H = pad * 2 + rows * tileH + (rows - 1) * gap;
  let body = '';
  items.forEach((item, i) => { const x = pad + (i % cols) * (tileW + gap), y = pad + Math.floor(i / cols) * (tileH + gap);
    body += `<g class="flip" style="animation-delay:${120 + i * 70}ms">`
      + sq(x, y, tileW, t.panel, { h: tileH, rx: 14, stroke: t.border })
      + icon(item, x + (tileW - 26) / 2, y + 24, 26, t.text)
      + txt(x + tileW / 2, y + 86, cut(item, tileW - 16, 13), { size: 13, fill: t.muted, anchor: 'middle' }) + '</g>'; });
  return { name: 'stack', w: FULL, h: H, theme: t, body, css: animCss(D), label: `Stack — ${items.length} tools` };
}

function statsCard(t, cfg, data) {
  const D = 11, W = HALF, H = 320;
  const items = [['commits', data.commits], ['PRs', data.pullRequests], ['issues', data.issues], ['stars', data.stars], ['repos', data.repoCount]];
  const max = Math.max(...items.map(i => i[1]));
  const blocks = v => max <= 0 ? 1 : Math.max(1, Math.round(Math.log10(v + 1) / Math.log10(max + 1) * 9));
  let body = txt(28, 40, 'GitHub stats · last 12 months', { size: 13, fill: t.muted });
  if (data.sample) body += sampleBadge(t, W - 28, 40);
  const colW = (W - 56) / 5, bottom = 268, pitch = 17;
  items.forEach(([label, value], i) => { const cx = 28 + i * colW + colW / 2, n = blocks(value);
    for (let b = 0; b < n; b++) body += sq(cx - 23, bottom - (b + 1) * pitch, 46, t.shades[4], { h: 13, rx: 3, cls: 'drop', delay: 200 + i * 80 + b * 45 });
    const d = 200 + i * 80 + n * 45 + 120;
    body += txt(cx, bottom - n * pitch - 12, String(value), { size: 24, fill: t.text, weight: 700, anchor: 'middle', cls: 'fade', delay: d });
    body += txt(cx, bottom + 26, label, { size: 12, fill: t.muted, anchor: 'middle', cls: 'fade', delay: d }); });
  return { name: 'stats', w: W, h: H, theme: t, body, css: animCss(D), label: `Stats — ${items.map(i => i[1] + ' ' + i[0]).join(', ')}` };
}

function languagesCard(t, cfg, data) {
  const D = 11, W = HALF, H = 320, pad = 28;
  const total = data.languages.reduce((s, l) => s + l.size, 0) || 1;
  const ranked = data.languages.map(l => ({ name: l.name, pct: l.size / total * 100 })).sort((a, b) => b.pct - a.pct);
  const legend = ranked.slice(0, 4).map((l, i) => ({ ...l, color: t.shades[4 - i] }));
  const rest = ranked.slice(4).reduce((s, l) => s + l.pct, 0);
  if (rest > 0.5) legend.push({ name: 'other', pct: rest, color: t.muted });
  let body = txt(28, 38, 'Languages · by code size', { size: 13, fill: t.muted });
  if (data.sample) body += sampleBadge(t, W - 28, 38);
  const cum = []; let acc = 0; for (const l of legend) { acc += l.pct; cum.push(Math.round(acc)); }
  for (let i = 0; i < 100; i++) { const li = Math.max(0, cum.findIndex(c => i < c));
    const color = legend[li]?.color ?? t.shades[0];
    body += sq(pad + (i % 10) * 24, 64 + Math.floor(i / 10) * 24, 19.5, color, { rx: 3, cls: 'pop', delay: 260 + i * 12 }); }
  legend.forEach((l, i) => { const y = 80 + i * 27;
    body += sq(pad + 272, y - 11, 12, l.color, { rx: 2.5 })
      + txt(pad + 292, y, cut(l.name, 190, 13), { size: 13, fill: t.text })
      + txt(W - pad, y, l.pct.toFixed(1) + '%', { size: 12, fill: t.muted, anchor: 'end' }); });
  return { name: 'languages', w: W, h: H, theme: t, body, css: animCss(D),
    label: `Languages — ${legend.map(l => l.name + ' ' + l.pct.toFixed(1) + '%').join(', ')}` };
}

function streakCard(t, cfg, data) {
  const D = 14, W = FULL, H = 300, x0 = 64, y0 = 96, pitch = 16, size = 13.5;
  const weeks = data.calendar.weeks, all = weeks.flat();
  const max = Math.max(1, ...all.map(d => d.count));
  const level = c => c === 0 ? 0 : Math.min(4, 1 + Math.floor(c / max * 3.999));
  let body = txt(44, 40, 'Contributions · last 12 months', { size: 13, fill: t.muted });
  if (data.sample) body += sampleBadge(t, W - 44, 40);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let lastMonth = -1;
  weeks.forEach((week, w) => { const m = new Date(week[0].date + 'T00:00:00Z').getUTCMonth();
    if (m !== lastMonth) { body += txt(x0 + w * pitch, 84, months[m], { size: 10.5, fill: t.muted }); lastMonth = m; } });
  ['Mon', 'Wed', 'Fri'].forEach((d, i) => { body += txt(x0 - 10, y0 + (1 + i * 2) * pitch + size / 2 - 2, d, { size: 10.5, fill: t.muted, anchor: 'end' }); });
  const ls = data.streaks.longest; let glowIdx = 0;
  weeks.forEach((week, w) => { body += `<g class="pop" style="animation-delay:${w * 18}ms">`;
    week.forEach((d, r) => { const base = level(d.count);
      const inStreak = ls.start && d.date >= ls.start && d.date <= ls.end;
      body += inStreak
        ? sq(x0 + w * pitch, y0 + r * pitch, size, t.shades[Math.max(base, 2)], { rx: 2.5, cls: 'glint', delay: 1800 + glowIdx++ * 40 })
        : sq(x0 + w * pitch, y0 + r * pitch, size, t.shades[base], { rx: 2.5 }); });
    body += '</g>'; });
  body += `<g class="fade" style="animation-delay:1100ms">` + txt(x0, 236, 'less', { size: 10.5, fill: t.muted });
  for (let i = 0; i < 5; i++) body += sq(x0 + 34 + i * pitch, 226, size, t.shades[i], { rx: 2.5 });
  body += txt(x0 + 34 + 5 * pitch + 8, 236, 'more', { size: 10.5, fill: t.muted }) + '</g>';
  const fmt = s => s.days ? `${s.start} → ${s.end}` : null;
  const rows = [
    ['TOTAL CONTRIBUTIONS', String(data.totalContributions), 'in the last year'],
    ['CURRENT STREAK', `${data.streaks.current.days} ${data.streaks.current.days === 1 ? 'day' : 'days'}`, fmt(data.streaks.current) ?? 'no active streak'],
    ['LONGEST STREAK', `${ls.days} ${ls.days === 1 ? 'day' : 'days'}`, fmt(ls) ?? 'no streak yet'],
  ];
  rows.forEach(([label, value, sub], i) => { const y = 84 + i * 72, d = 900 + i * 180;
    body += txt(980, y, label, { size: 10.5, fill: t.muted, spacing: 0.6, cls: 'fade', delay: d })
      + txt(980, y + 30, value, { size: 27, fill: t.shades[4], weight: 700, cls: 'fade', delay: d + 60 })
      + txt(980, y + 50, sub, { size: 10.5, fill: t.muted, cls: 'fade', delay: d + 120 }); });
  const css = `${animCss(D)}.glint{animation:glow ${D}s linear infinite}
@keyframes glow{0%,20%{stroke:transparent;stroke-width:0;animation-timing-function:cubic-bezier(.2,0,0,1)}27%{stroke:${t.shades[4]};stroke-width:2.4}35%,100%{stroke:transparent;stroke-width:0}}`;
  return { name: 'streak', w: W, h: H, theme: t, body, css,
    label: `Contributions — ${data.totalContributions} total, current streak ${data.streaks.current.days} days, longest ${ls.days} days` };
}

function projectsHeading(t, cfg) {
  const D = 10;
  const body = txt(40, 74, 'Projects', { size: 26, fill: t.text, weight: 700, cls: 'fade' })
    + txt(FULL - 40, 72, `${cfg.projects.length} repositories`, { size: 13, fill: t.muted, anchor: 'end', cls: 'fade', delay: 200 });
  return { name: 'projects', w: FULL, h: 120, theme: t, body, css: animCss(D), label: `Projects — ${cfg.projects.length} repositories` };
}
function projectCard(t, p, index) {
  const D = 10, W = HALF, H = 200;
  let body = txt(28, 48, cut(p.name, 574, 19), { size: 19, fill: t.shades[4], weight: 700, cls: 'fade', delay: 60 });
  wrap(p.description, 13.5, W - 56, 2).forEach((l, i) =>
    body += txt(28, 80 + i * 21, l, { size: 13.5, fill: t.muted, cls: 'fade', delay: 140 + i * 60 }));
  body += `<g class="fade" style="animation-delay:320ms">${sq(28, 130, 9, t.shades[4], { rx: 2 })}${txt(44, 138, p.language ?? '', { size: 12.5, fill: t.muted })}</g>`;
  let x = 28;
  (p.tags ?? []).slice(0, 3).forEach((tag, i) => { const label = cut(tag, 120, 10.5), w = textW(label, 10.5) + 18;
    body += `<g class="fade" style="animation-delay:${380 + i * 60}ms">${sq(x, 156, w, t.panel, { h: 22, rx: 6, stroke: t.border })}${txt(x + w / 2, 171, label, { size: 10.5, fill: t.muted, anchor: 'middle' })}</g>`;
    x += w + 8; });
  return { name: `project-${index + 1}`, w: W, h: H, theme: t, body, css: animCss(D), label: `${p.name} — ${p.description}` };
}
const LINK_META = { instagram: ['Instagram', 'Instagram'], github: ['GitHub', 'GitHub'], linkedin: ['LinkedIn', 'LinkedIn'], email: ['Email', 'Mail'] };
function linkCard(t, key, url) {
  const D = 10, W = 300, H = 130, [label, ic] = LINK_META[key] ?? [key, key];
  const body = `<g class="pop">${sq(16, 16, 268, t.panel, { h: 98, rx: 14, stroke: t.border })}${icon(ic, W / 2 - 16, 32, 32, t.text)}${txt(W / 2, 96, label, { size: 14, fill: t.text, anchor: 'middle' })}</g>`;
  return { name: `link-${key}`, w: W, h: H, theme: t, body, css: animCss(D), label: `${label} — ${url}` };
}
function footerCard(t) {
  const D = 12, W = FULL, H = 150;
  let body = txt(45, 58, '$ git push origin main', { size: 19, fill: t.text, cls: 'fade' })
    + txt(W - 45, 58, 'Everything up-to-date', { size: 15, fill: t.shades[4], anchor: 'end', cls: 'note', delay: 0 });
  for (let i = 0; i < 46; i++) body += sq(45 + i * 26, 86, 20, t.shades[4], { rx: 3, cls: 'bar', delay: 200 + i * 18 });
  const css = `${animCss(D)}.bar{animation:bar ${D}s linear infinite}.note{animation:note ${D}s linear infinite}
@keyframes bar{0%{fill:${t.shades[0]}}22%{fill:${t.shades[4]}}88%{fill:${t.shades[4]}}94%,100%{fill:${t.shades[0]}}}
@keyframes note{0%,30%{opacity:0;animation-timing-function:cubic-bezier(.16,1,.3,1)}36%{opacity:1}88%{opacity:1;animation-timing-function:cubic-bezier(.4,0,1,1)}94%,100%{opacity:0}}`;
  return { name: 'footer', w: W, h: H, theme: t, body, css, label: 'Footer — git push origin main, everything up-to-date' };
}

function computeStreaks(days) {
  let longest = { days: 0, start: null, end: null }, run = 0, runStart = null;
  for (const d of days) { if (d.count > 0) { if (!run) runStart = d.date; run++;
      if (run > longest.days) longest = { days: run, start: runStart, end: d.date }; } else run = 0; }
  let i = days.length - 1; if (i >= 0 && days[i].count === 0) i--;
  let cur = 0, curStart = null, curEnd = null;
  for (; i >= 0 && days[i].count > 0; i--) { cur++; curStart = days[i].date; curEnd ??= days[i].date; }
  return { current: { days: cur, start: cur ? curStart : null, end: cur ? curEnd : null }, longest };
}
function sampleData(cfg) {
  const rand = rng('sample:' + cfg.username);
  const days = [], today = new Date(); today.setUTCHours(0, 0, 0, 0);
  for (let i = 370; i >= 0; i--) { const d = new Date(today.getTime() - i * 864e5);
    const weekend = [0, 6].includes(d.getUTCDay());
    const count = weekend ? (rand() < 0.62 ? 0 : 1 + Math.floor(rand() * 3))
                          : (rand() < 0.30 ? 0 : 1 + Math.floor(rand() * 7));
    days.push({ date: d.toISOString().slice(0, 10), count }); }
  for (let i = days.length - 47; i < days.length - 20; i++) days[i].count = Math.max(1, days[i].count);
  for (let i = days.length - 6; i < days.length; i++) days[i].count = Math.max(1, days[i].count);
  const weeks = []; let week = [];
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  for (let i = 0; i < firstDow; i++) week.push({ date: days[0].date, count: 0 });
  for (const d of days) { week.push(d); if (week.length === 7) { weeks.push(week); week = []; } }
  if (week.length) weeks.push(week);
  return { sample: true, commits: 486, pullRequests: 38, issues: 21, stars: 17, repoCount: 10, followers: 4,
    totalContributions: 612,
    languages: [['TypeScript', 412000], ['CSS', 96000], ['JavaScript', 74000], ['HTML', 38000], ['Python', 12000], ['Shell', 4000]]
      .map(([name, size]) => ({ name, size })),
    repos: [], calendar: { weeks }, streaks: computeStreaks(days) };
}
async function loadData(cfg) {
  try {
    const file = path.join(HERE, 'data', 'github.json');
    await access(file);
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (!data.calendar?.weeks?.length) throw new Error('calendar missing');
    for (const p of cfg.projects) { const r = data.repos?.find(r => r.name.toLowerCase() === p.name.toLowerCase());
      if (r?.language) p.language = r.language; }
    return { ...data, sample: false };
  } catch { console.log('No usable profile/data/github.json — using sample data.'); return sampleData(cfg); }
}

function picture(name, alt, width, scheme) {
  if (scheme) return `<img src="profile/cards/${name}-${scheme}.svg" alt="${esc(alt)}" width="${width}">`;
  return `<picture>\n  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">\n  <img src="profile/cards/${name}-dark.svg" alt="${esc(alt)}" width="${width}">\n</picture>`;
}
function readmeBody(cfg, labels, scheme) {
  const line = inner => `<p align="center">\n${inner}\n</p>`;
  const blocks = [
    line(picture('header', labels.get('header'), '100%', scheme)),
    line(picture('about', labels.get('about'), '100%', scheme)),
    line(picture('stack', labels.get('stack'), '100%', scheme)),
    line(picture('stats', labels.get('stats'), '49%', scheme) + '\n' + picture('languages', labels.get('languages'), '49%', scheme)),
    line(picture('streak', labels.get('streak'), '100%', scheme)),
    line(picture('projects', labels.get('projects'), '100%', scheme)),
  ];
  for (let i = 0; i < cfg.projects.length; i += 2) {
    const pair = cfg.projects.slice(i, i + 2).map((p, j) =>
      `<a href="${esc(p.url)}">${picture(`project-${i + j + 1}`, labels.get(`project-${i + j + 1}`), '49%', scheme)}</a>`);
    blocks.push(line(pair.join('\n')));
  }
  const links = Object.entries(cfg.links).slice(0, 4).map(([k, url]) =>
    `<a href="${esc(url)}">${picture(`link-${k}`, labels.get(`link-${k}`), '23%', scheme)}</a>`);
  if (links.length) blocks.push(line(links.join('\n')));
  blocks.push(line(picture('footer', labels.get('footer'), '100%', scheme)));
  return blocks.join('\n\n');
}
function previewPage(cfg, labels) {
  const panel = scheme => `<section style="background:${scheme === 'dark' ? '#0d1117' : '#ffffff'};padding:24px 0"><div style="width:1012px;max-width:96vw;margin:0 auto">${readmeBody(cfg, labels, scheme)}</div></section>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Profile cards — light and dark</title><style>body{margin:0}img{vertical-align:middle}</style></head><body>${panel('dark')}${panel('light')}</body></html>`;
}

const cfg = JSON.parse(await readFile(path.join(HERE, 'config.json'), 'utf8'));
const data = await loadData(cfg);
const levels = await portraitLevels(path.join(ROOT, cfg.photo), 40);
const builders = [
  t => headerCard(t, cfg, levels),
  t => aboutCard(t, cfg),
  t => stackCard(t, cfg),
  t => statsCard(t, cfg, data),
  t => languagesCard(t, cfg, data),
  t => streakCard(t, cfg, data),
  t => projectsHeading(t, cfg),
  ...cfg.projects.map((p, i) => t => projectCard(t, p, i)),
  ...Object.entries(cfg.links).slice(0, 4).map(([k, url]) => t => linkCard(t, k, url)),
  t => footerCard(t),
];
await mkdir(path.join(HERE, 'cards'), { recursive: true });
if (process.env.PREVIEW_PNG) await mkdir(process.env.PREVIEW_PNG, { recursive: true });
const labels = new Map(); let count = 0;
for (const build of builders) for (const theme of [THEMES.light, THEMES.dark]) {
  const spec = build(theme);
  const out = await card(spec);
  labels.set(out.name, out.label);
  const meta = await sharp(Buffer.from(out.svg)).metadata();
  if (meta.width !== spec.w || meta.height !== spec.h)
    throw new Error(`${out.name}-${theme.name} is ${meta.width}x${meta.height}, expected ${spec.w}x${spec.h}`);
  await writeFile(path.join(HERE, 'cards', `${out.name}-${theme.name}.svg`), out.svg);
  if (process.env.PREVIEW_PNG)
    await sharp(Buffer.from(out.svg)).png().toFile(path.join(process.env.PREVIEW_PNG, `${out.name}-${theme.name}.png`));
  count++;
}
await writeFile(path.join(ROOT, 'README.md'), readmeBody(cfg, labels) + '\n');
await writeFile(path.join(ROOT, 'preview.html'), previewPage(cfg, labels));
console.log(`Rendered ${count} SVGs → profile/cards/`);
console.log(`Wrote README.md and preview.html${data.sample ? ' (sample data)' : ''}`);
