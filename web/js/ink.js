// 画笔基础：颜色、随机数、墨线、山石树木。全部程序绘制，不使用任何外部图片。
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (lo, hi) => lo + (hi - lo) * f();
  f.pick = a => a[Math.floor(f() * a.length)];
  f.chance = p => f() < p;
  return f;
}
export function hash(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; }

const memo = new Map();
export function rgb(hex) {
  let v = memo.get(hex);
  if (!v) { v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); memo.set(hex, v); }
  return v;
}
export const hex = a => '#' + a.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => lerp(v, y[i], t))); };
export const dark = (c, t = .25) => mix(c, '#14202a', t);
export const light = (c, t = .25) => mix(c, '#fbf6e6', t);
export const alpha = (c, a) => { const v = rgb(c); return `rgba(${v[0]},${v[1]},${v[2]},${a})`; };
export const INK = '#1e2a30';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
export function vgrad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
export function hgrad(c, x0, x1, stops) { const g = c.createLinearGradient(x0, 0, x1, 0); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }

export function poly(c, pts, fill, stroke, w = 2) {
  c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); }
}
export function smooth(c, pts, close) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const l = pts[pts.length - 1]; c.lineTo(l[0], l[1]); if (close) c.closePath();
}
export function rect(c, x, y, w, h, fill, stroke, lw = 1.6) {
  if (fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.strokeRect(x, y, w, h); }
}
export function line(c, x0, y0, x1, y1, col, w = 1.5) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
export function oval(c, x, y, rx, ry, fill, stroke, w = 1.5, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); } }
// 有粗细变化的毛笔线
export function brush(c, pts, w, col) {
  if (pts.length < 2) return;
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = w * (typeof pts[i][2] === 'number' ? pts[i][2] : Math.sin(Math.PI * clamp((i + .6) / (n + .2), 0, 1))) / 2, nx = -(b[1] - a[1]) / d * k, ny = (b[0] - a[0]) / d * k;
    L.push([pts[i][0] + nx, pts[i][1] + ny]); R.unshift([pts[i][0] - nx, pts[i][1] - ny]);
  }
  smooth(c, L.concat(R), true); c.fillStyle = col; c.fill();
}
export const KAI = '"STKaiti","Kaiti SC","KaiTi","Noto Serif CJK SC","Songti SC",serif';
export function vtext(c, s, x, y, size, col, gap = 1.06) {
  c.fillStyle = col; c.font = `700 ${size}px ${KAI}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  [...s].forEach((ch, i) => c.fillText(ch, x, y + i * size * gap));
}

// ---- 山 ----
// 青绿山水：石青到石绿罩染，山脚留白起雾，脊线下有皴笔
export function mountains(c, W, base, height, seed, pal, detail = 1) {
  const r = rng(seed), pts = [], step = 26;
  const ph = [r.r(0, 9), r.r(0, 9), r.r(0, 9)], f = [r.r(.0026, .0042), r.r(.007, .011), r.r(.021, .03)];
  for (let x = -40; x <= W + 40; x += step) {
    const p = Math.pow(Math.abs(Math.sin(x * f[0] + ph[0])), 1.5) * .62 + Math.pow(Math.abs(Math.sin(x * f[1] + ph[1])), 1.8) * .3 + Math.abs(Math.sin(x * f[2] + ph[2])) * .08;
    pts.push([x, base - height * (.12 + p * .88) + r.r(-3, 3)]);
  }
  c.save(); smooth(c, [[-40, base], ...pts, [W + 40, base]], true); c.clip();
  const top = Math.min(...pts.map(p => p[1]));
  c.fillStyle = vgrad(c, top, base, [pal[0], pal[1], pal[2], pal[3] || pal[2]]); c.fillRect(-40, top - 5, W + 80, base - top + 10);
  if (detail) {
    c.lineCap = 'round';
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i], h = base - y, peak = pts[i - 1][1] > y && pts[i + 1][1] >= y;
      const n = peak ? 7 : 2;
      for (let k = 0; k < n; k++) {
        const sx = x + r.r(-6, 6) + (k - n / 2) * 4, sy = y + 4 + r.r(0, h * .12), len = h * r.r(.12, .4) * (peak ? 1 : .6), lean = (k - n / 2) * r.r(3, 9);
        c.strokeStyle = alpha(dark(pal[0], .45), r.r(.08, .24)); c.lineWidth = r.r(1, 3.4);
        c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + lean * .3, sy + len * .5, sx + lean + r.r(-6, 6), sy + len); c.stroke();
      }
      if (peak) { c.fillStyle = alpha(light(pal[0], .4), .22); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y + h * .2, x + 34, y + h * .42); c.quadraticCurveTo(x + 4, y + h * .3, x, y); c.fill(); }
    }
  }
  c.restore();
  if (detail) { smooth(c, pts); c.strokeStyle = alpha(dark(pal[0], .5), .5); c.lineWidth = 1.6; c.stroke(); }
}
export function mist(c, W, y, h, col, a = .8) { const v = alpha(col, 0), m = alpha(col, a); c.fillStyle = vgrad(c, y - h, y + h, [v, m, v]); c.fillRect(0, y - h, W, h * 2); }

// ---- 石 ----
export function rock(c, x, y, w, h, seed, pal = ['#8fa79a', '#5f7f7a', '#8a6f55']) {
  const r = rng(seed), p = [[x - w / 2, y], [x - w * .46, y - h * r.r(.3, .5)], [x - w * .25, y - h * r.r(.7, .9)], [x + w * r.r(-.1, .1), y - h], [x + w * .28, y - h * r.r(.6, .85)], [x + w * .45, y - h * r.r(.25, .5)], [x + w / 2, y]];
  c.save(); smooth(c, p, true); c.fillStyle = vgrad(c, y - h, y, [pal[0], pal[1], pal[2]]); c.fill(); c.clip();
  for (let i = 0; i < 7 + w / 14; i++) { const sx = x + r.r(-.42, .42) * w, sy = y - h * r.r(.15, .9); brush(c, [[sx, sy], [sx + r.r(-3, 6), sy + h * .16], [sx + r.r(-12, 12), sy + h * r.r(.25, .5)]], r.r(2, 5), alpha(INK, r.r(.12, .3))); }
  c.fillStyle = alpha('#fbf6e6', .16); c.beginPath(); c.ellipse(x - w * .18, y - h * .78, w * .22, h * .12, -.5, 0, TAU); c.fill();
  c.restore(); smooth(c, p, true); c.strokeStyle = alpha(INK, .7); c.lineWidth = 2; c.stroke();
}

// ---- 树 ----
function branch(c, r, x, y, a, len, w, depth, col, tips, spread = .55) {
  const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len, mx = (x + x1) / 2 + r.r(-.12, .12) * len, my = (y + y1) / 2 + r.r(-.08, .08) * len;
  c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
  if (depth <= 0) { tips.push([x1, y1]); return; }
  const n = depth > 1 ? 2 : 2 + (r() > .5);
  for (let i = 0; i < n; i++) branch(c, r, x1, y1, a + (i - (n - 1) / 2) * spread * r.r(.8, 1.4) + r.r(-.15, .15), len * r.r(.62, .8), w * .62, depth - 1, col, tips, spread);
  if (depth < 3) tips.push([x1, y1]);
}
const cloudLeaf = (c, r, x, y, s, col) => {   // 一团叶：底色加点叶
  oval(c, x, y, s, s * .62, alpha(dark(col, .28), .92));
  oval(c, x - s * .1, y - s * .16, s * .86, s * .46, col);
  for (let i = 0; i < 16; i++) { const a = r.r(0, TAU), d = Math.sqrt(r()) * s * .92; oval(c, x + Math.cos(a) * d, y + Math.sin(a) * d * .6 - s * .06, r.r(2, 5), r.r(1.6, 3), alpha(r.chance(.5) ? light(col, .3) : dark(col, .4), .6), null, 0, r.r(-.6, .6)); }
};
export function tree(c, x, y, h, seed, kind = 'broad', col) {
  const r = rng(seed), tips = [];
  if (kind === 'pine') {   // 松：横向层层松针
    const lean = r.r(-.12, .12), tw = h * .05, top = [x + lean * h, y - h], bark = '#5c4636';
    brush(c, [[x, y, 1], [x + lean * h * .2 - 6, y - h * .35, .8], [x + lean * h * .7 + 5, y - h * .7, .55], [...top, .2]], tw * 1.9, dark(bark, .1));
    for (let i = 0; i < 9; i++) { const t = r.r(.05, .8); oval(c, x + lean * h * t + r.r(-3, 3), y - h * t, 3, 5, null, alpha(INK, .35), 1); }
    const green = col || '#3e7a62';
    for (let i = 0; i < 7; i++) {
      const t = .42 + i * .092, s = (i % 2 ? 1 : -1) * h * r.r(.14, .3) * (1.25 - t * .75), bx = x + lean * h * t, by = y - h * t, ex = bx + s, ey = by - h * r.r(0, .05);
      line(c, bx, by, ex, ey, dark(bark, .15), tw * .4);
      for (const [px, py, sz] of [[ex, ey - 3, h * .105], [bx + s * .55, (by + ey) / 2 - 7, h * .09]]) {
        c.fillStyle = dark(green, .28); c.beginPath(); c.ellipse(px, py, sz * 1.3, sz * .5, 0, Math.PI, 0); c.quadraticCurveTo(px, py + sz * .22, px - sz * 1.3, py); c.fill();
        for (let k = -9; k <= 9; k++) line(c, px + k * sz * .07, py, px + k * sz * .135, py - sz * (.62 - Math.abs(k) * .035), k % 2 ? green : light(green, .22), 1.6);
      }
    }
    const [px, py] = top, sz = h * .1; for (let k = -8; k <= 8; k++) line(c, px, py + 6, px + k * sz * .11, py - sz * (.6 - Math.abs(k) * .04), green, 1.7);
    return;
  }
  if (kind === 'willow') {
    branch(c, r, x, y, -Math.PI / 2 + r.r(-.12, .12), h * .36, h * .075, 3, '#584739', tips, .7);
    const g = col || '#7fa85f';
    for (const [tx, ty] of tips) for (let i = 0; i < 6; i++) {
      const ln = h * r.r(.22, .56), dx = r.r(-20, 20); c.strokeStyle = alpha(r.chance(.4) ? light(g, .2) : dark(g, .15), .8); c.lineWidth = r.r(1.3, 2.4);
      const bx = tx + r.r(-14, 14); c.beginPath(); c.moveTo(bx, ty); c.quadraticCurveTo(bx + dx, ty + ln * .3, bx + dx * 1.2, ty + ln); c.stroke();
      for (let k = .25; k < 1; k += .14) oval(c, bx + dx * k * 1.15, ty + ln * k, 1.5, 4.4, alpha(g, .85), null, 0, .3);
    }
    return;
  }
  if (kind === 'bare') { branch(c, r, x, y, -Math.PI / 2 + r.r(-.1, .1), h * .36, h * .065, 4, '#5a4b41', tips); return; }
  if (kind === 'blossom') {
    branch(c, r, x, y, -Math.PI / 2 + r.r(-.25, .25), h * .33, h * .07, 4, '#4c3a34', tips, .62);
    const p = col || '#e79aa6';
    for (const [tx, ty] of tips) { oval(c, tx, ty, h * .06, h * .04, alpha(p, .38)); for (let i = 0; i < 9; i++) { const bx = tx + r.r(-.085, .085) * h, by = ty + r.r(-.055, .055) * h, s = r.r(2.4, 4.6); oval(c, bx, by, s, s * .86, r.chance(.3) ? light(p, .55) : p); oval(c, bx, by, 1, 1, '#a8324a'); } }
    return;
  }
  branch(c, r, x, y, -Math.PI / 2 + r.r(-.1, .1), h * .36, h * .078, 3, '#5b4637', tips);
  const g = col || r.pick(['#5d8f63', '#4f8a72', '#7a9a55']);
  tips.sort((a, b) => a[1] - b[1]).forEach(([tx, ty]) => cloudLeaf(c, r, tx, ty, h * r.r(.1, .15), mix(g, '#2f6f66', r() * .35)));
}
export function bambooClump(c, x, y, h, seed, n = 6, col = '#5f9a5c') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const bx = x + r.r(-.5, .5) * n * 20, bh = h * r.r(.75, 1.12), lean = r.r(-34, 34), w = r.r(7, 12), g = mix(col, r.chance(.5) ? '#2d6a58' : '#a8b45c', r.r(.05, .4)), seg = Math.round(bh / 58);
    const at = t => [bx + lean * t * t, y - bh * t];
    for (let k = 0; k < seg; k++) {
      const a = at(k / seg), b = at((k + 1) / seg), ww = w * (1 - k / seg * .55);
      poly(c, [[a[0] - ww / 2, a[1]], [a[0] + ww / 2, a[1]], [b[0] + ww * .45, b[1] + 2], [b[0] - ww * .45, b[1] + 2]], hgrad(c, a[0] - ww / 2, a[0] + ww / 2, [dark(g, .2), light(g, .25), dark(g, .32)]));
      line(c, b[0] - ww * .62, b[1] + 1, b[0] + ww * .62, b[1] + 1, dark(g, .5), 2.2);
      if (k > seg * .38) for (let j = 0; j < 4; j++) {
        const s = r.chance(.5) ? 1 : -1, len = r.r(24, 52), a0 = r.r(-.1, .85), lx = b[0] + s * r.r(2, 34), ly = b[1] + r.r(-10, 12);
        brush(c, [[lx, ly], [lx + s * len * .5 * Math.cos(a0), ly + len * .5 * Math.sin(a0) - 3], [lx + s * len * Math.cos(a0), ly + len * Math.sin(a0)]], r.r(6, 9), alpha(r.chance(.35) ? light(g, .2) : dark(g, .2), .92));
      }
    }
  }
}
export function grass(c, x, y, s, r, col = '#6d9560') { for (let i = 0; i < 6; i++) { const d = r.r(-1, 1); c.strokeStyle = alpha(r.chance(.4) ? light(col, .2) : dark(col, .2), .85); c.lineWidth = 1.7; c.beginPath(); c.moveTo(x + d * s * .3, y); c.quadraticCurveTo(x + d * s * .5, y - s * .5, x + d * s, y - s * r.r(.6, 1)); c.stroke(); } }
