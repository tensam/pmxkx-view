// 特效怎么画。样子都写在 effects.js 的表里，这里只照表办事。坐标是 640×360 的背景像素。
import { clamp } from './ink.js';
import { frame, count, tint } from './assets.js';
import { colorsOf, BASE } from './effects.js';
import { lib } from './vfx.js';

const out = k => 1 - (1 - k) ** 3, mix = (a, b, k) => a + (b - a) * k, R = Math.round, rnd = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };
const FEET = new Set(['array_seal', 'lotus', 'bell_ward', 'gale_vortex', 'ascend', 'sword_rain', 'stone_spike', 'tribulation']);   // 这些素材的原点在脚下，其余在中间
const MID = 42, mid = a => a.mid ?? MID;   // 胸口离地多高；动物按各自的身子算，stage.js 填好

export class Fx {
  constructor() { this.clear(); }
  clear() { this.items = []; this.parts = []; this.words = []; }
  busy() { return this.items.length || this.parts.length || this.words.length; }
  add(t0, dur, draw, back) { this.items.push({ t0, dur, draw, back }); if (this.items.length > 90) this.items.shift(); }
  // 放一段素材。x 是中间，y 是脚下的地面
  play(name, color, x, y, t0, dur, o = {}) {
    if (!name) return; const [, md] = colorsOf(color); this.add(t0, dur, (c, k) => {
      const n = count('fx', name); if (!n) return; const [p, q] = o.span || [0, 1], v = o.loop ? (k * o.loop) % 1 : k, f = frame('fx', name, Math.min(n - 1, Math.floor(mix(p, q, v) * n)), tint(md)); if (!f) return; const s = (o.size || 1), pos = o.at ? o.at(k) : null;
      c.save(); c.globalAlpha = (o.alpha ?? 1) * (k > .8 ? (1 - k) / .2 : 1); c.translate(R(pos ? pos[0] : x), R((pos ? pos[1] : y) - (pos || FEET.has(name) ? 0 : o.mid ?? MID))); c.scale((o.dir || 1) * s, s * (o.up && !FEET.has(name) ? -1 : 1)); if (o.rot && !FEET.has(name)) c.rotate(o.rot); c.drawImage(f.cv, f.dx, f.dy); c.restore();
    }, o.back);
  }
  burst(n, color, x, y, t0, o = {}) { const cs = colorsOf(color); for (let i = 0; i < n; i++) { const a = (o.an ?? Math.random() * 6.283) + (Math.random() - .5) * (o.spread ?? 0), v = mix(o.v0 ?? 25, o.v1 ?? 110, Math.random()); this.parts.push({ x: x + (Math.random() - .5) * (o.rx || 0), y: y + (Math.random() - .5) * (o.ry || 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? 150, t0: t0 + Math.random() * (o.delay || 0), life: mix(o.l0 ?? .22, o.l1 ?? .6, Math.random()), s: Math.random() < .3 ? 2 : 1, col: cs[Math.random() < .3 ? 0 : 1] }); } if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420); }
  // 像素圈
  ring(c, x, y, r, sq, col, w = 1, gap = 0, ph = 0) { c.fillStyle = col; const n = Math.ceil(r * 5); for (let i = 0; i < n; i++) { if (gap && (i + ph) % gap < gap * .4) continue; const a = i / n * 6.283; c.fillRect(R(x + Math.cos(a) * r), R(y + Math.sin(a) * r * sq), w, w); } }

  // 蓄势：脚下亮起来，气往身上收
  charge(e, a, t, dur, calm) {
    const [lt, md] = colorsOf(e.color); this.play(e.aura, e.color, a.x, a.y, t, dur + .15, { size: 1.15 * Math.min(1.3, e.size), loop: Math.max(1, dur * 1.6), back: true, alpha: .9 });
    this.add(t, dur, (c, k) => { this.ring(c, a.x, a.y - 1, 34, .22, md, 2, 8, Math.floor(k * 30)); this.ring(c, a.x, a.y - mid(a), mix(56, 16, out(k)), 1, lt, 1, 6, Math.floor(k * 40)); }, true);
    if (!calm) this.burst(Math.round(e.sparks * .7), e.color, a.x, a.y - 4, t, { rx: 56, ry: 6, an: -1.57, spread: .4, v0: 25, v1: 90, g: -60, l0: .35, l1: .8, delay: dur * .7 });
  }
  // 绝招换用特效库（vfx.js）；返回 false 就按老画法
  lib(e, a, d, now, hitAt, calm, crowd) { return !calm && !!e.vfx && lib(this, e.vfx, e.color, a, d, now, hitAt, crowd); }
  // 打出去的第 i 发
  release(e, b, a, d, t, i, shots) {
    const dir = a.x < d.x ? 1 : -1, z = e.size, sp = shots > 1 ? (i / (shots - 1) - .5) * 2 * e.spread : 0, x0 = a.x + (a.ox || 0) + dir * 24, y0 = a.y - mid(a) - 4, x1 = d.x - dir * 8, y1 = d.y - mid(d) + sp * 26, [lt, md, dk] = colorsOf(e.color), last = e.last * (b.ult ? 1 : .8), fly = Math.max(.03, e.fly), total = fly + last, F = k => clamp(k * total / fly, 0, 1), O = k => clamp((k * total - fly) / last, 0, 1), seed = (t * 37 | 0) + i;
    const S = (o = {}) => this.play(e.sprite, e.color, o.x ?? x1, d.y, t, o.dur || total, { size: z, dir, mid: mid(d) - sp * 26, ...o });
    switch (e.shape) {
      case 'beam': this.add(t, total, (c, k) => {
        const f = F(k), o = O(k), X = mix(x0, x1 + dir * 14, f), h = Math.max(0, R((1 - o * o) * 4 * z)), L = Math.min(x0, X), w = Math.abs(X - x0); c.fillStyle = dk; c.globalAlpha = .5 * (1 - o); c.fillRect(R(L), y0 - h - 2, R(w), h * 2 + 5); c.globalAlpha = 1; c.fillStyle = md; c.fillRect(R(L), y0 - h, R(w), h * 2 + 1); c.fillStyle = '#fff'; if (h) c.fillRect(R(L), y0 - (h >> 1), R(w), h | 1); c.fillStyle = lt; for (let q = 0; q < 16; q++) c.fillRect(R(mix(x0, X, rnd(q + seed))), y0 + R((rnd(q * 3 + seed) - .5) * 26 * z * (.3 + o)), 3, 1);
        for (const q of [.12, .4, .7]) if (f > q) this.ring(c, mix(x0, x1, q), y0, (6 + k * 20) * Math.sqrt(z), 1.6, q === .4 ? lt : md, 1, 5); if (f < 1) { c.fillStyle = '#fff'; c.fillRect(R(X) - 3, y0 - 3, 6, 7); }
      }); break;
      case 'fly': this.play(e.sprite, e.color, 0, 0, t, fly + .16, { size: z, dir, rot: sp * .5, span: [.2, .95], at: k => { const q = clamp(k * (fly + .16) / fly, 0, 1.15); return [mix(x0, x1, q) - dir * 26 * z, mix(y0, y1, q)]; } }); if (b.ult) this.add(t, total, (c, k) => { const X = mix(x0, x1, F(k)); c.globalAlpha = .7 * (1 - O(k)); c.fillStyle = md; for (let j = -1; j < 2; j++) { const y = R(mix(y0, y1, .5) + j * 4); c.fillRect(R(Math.min(x0, X)), y, R(Math.abs(X - x0)), 1); } c.globalAlpha = 1; }, true); break;
      case 'palm': this.play(e.sprite, e.color, 0, 0, t, total, { size: z * mix(.85, 1.1, shots > 1 ? i / (shots - 1) : .5), dir, span: [.2, 1], at: k => [mix(x0, x1, .35 + .5 * out(k)), y0 + sp * 24 + 4] }); break;
      case 'wave': this.add(t, total, (c, k) => { for (let q = 0; q < 5; q++) { const v = clamp(k * 1.7 - q * .16, 0, 1); if (v > 0 && v < 1) this.ring(c, mix(x0, x1, v), y0, (7 + v * 20) * z, 1.6, q % 2 ? md : lt, b.ult ? 3 : 2, b.ult ? 9 : 6); } }); break;
      case 'spin': this.add(t, fly + .22, (c, k, T) => { const v = clamp(k * (fly + .22) / fly, 0, 1), o = clamp((k * (fly + .22) - fly) / .22, 0, 1), L = R(17 * z); c.save(); c.globalAlpha = 1 - o * o; c.translate(R(mix(x0, x1, v) - dir * 26 * o), R(y0 - Math.sin(v * 3.14) * 12 - o * 20 + sp * 18)); if (b.kind === 'wheel') { this.ring(c, 0, 0, L * .7, 1, md, 3); this.ring(c, 0, 0, L * .7, 1, lt, 1, 5, Math.floor(T * 60)); } else { c.save(); c.rotate(R(T * 28 / .39) * .39); c.fillStyle = '#4a2b14'; c.fillRect(-L, -3, L * 2, 6); c.fillStyle = '#d19a55'; c.fillRect(-L, -2, L * 2, 3); c.fillStyle = '#f3cf8f'; c.fillRect(-L, -2, L * 2, 1); c.fillStyle = md; c.fillRect(-L - 2, -4, 8, 8); c.fillRect(L - 6, -4, 8, 8); c.restore(); this.ring(c, 0, 0, L * 1.2, 1, lt, 1, 9, Math.floor(T * 50)); } c.restore(); }); break;
      case 'rush': S(); this.add(t, total, (c, k) => { c.fillStyle = lt; c.globalAlpha = 1 - k; for (let q = 0; q < 9; q++) { const w = R((30 + rnd(q + seed) * 60) * (1 - k)); c.fillRect(R(x1 - dir * 20) - (dir > 0 ? w : 0), a.y - 8 - q * 8, w, 1); } c.globalAlpha = 1; }); break;
      case 'self': this.play(e.sprite, e.color, a.x, a.y, t, total, { size: z, dir, back: e.sprite === 'taiji' || e.sprite === 'lotus' }); this.play(e.also, e.color, a.x, a.y, t, total * .9, { size: z * .7, dir }); this.add(t, .5, (c, k) => this.ring(c, a.x, a.y - 1, 16 + out(k) * 46, .24, k < .5 ? lt : md, 2), true); return;
      case 'none': return;
      default: S({ dur: last + .06, up: b.i % 2 === 1, rot: b.i % 3 === 2 ? -.6 : 0 });
    }
    if (e.also && i === 0) this.play(e.also, e.color, x1, d.y, t + fly * .7, last + .2, { size: z * .85, dir, mid: mid(d) });
  }
  // 飞针走线：几根针带着红线弯着飞过去，线留一会儿，扎中处绣一个叉
  stitch(a, d, t, big, calm) {
    const dir = a.x < d.x ? 1 : -1, n = calm ? 2 : big ? 9 : 4, fly = .11, hold = big ? .55 : .32, seed = t * 53 | 0;
    for (let i = 0; i < n; i++) { const t0 = t + i * (big ? .035 : .045), bow = (i % 2 ? 1 : -1) * (18 + rnd(i + seed) * (big ? 46 : 24)), sy = (rnd(i * 5 + seed) - .5) * 40, sx = (rnd(i * 9 + seed) - .5) * 18;
      this.add(t0, fly + hold, (c, k) => {
        const s = k * (fly + hold), head = clamp(s / fly, 0, 1), x0 = a.x + (a.ox || 0) + dir * 18, y0 = a.y + (a.oy || 0) - mid(a) - 4, x1 = d.x + (d.ox || 0) + sx, y1 = d.y - mid(d) + sy, mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + bow;
        const at = q => [(1 - q) ** 2 * x0 + 2 * q * (1 - q) * mx + q * q * x1, (1 - q) ** 2 * y0 + 2 * q * (1 - q) * my + q * q * y1], len = Math.ceil((Math.abs(x1 - x0) + Math.abs(bow)) * 1.1);
        c.globalAlpha = s > fly ? 1 - ((s - fly) / hold) ** 2 : 1;
        for (let j = 0; j <= len * head; j++) { const [x, y] = at(j / len); c.fillStyle = '#7d0a24'; c.fillRect(R(x), R(y) + 1, 1, 1); c.fillStyle = j % 11 < 8 ? '#ff2f45' : '#ffd36a'; c.fillRect(R(x), R(y), big ? 2 : 1, 1); }
        if (head < 1) { c.fillStyle = '#fff'; for (let j = 0; j < 9; j++) { const [x, y] = at(Math.min(1, head + j * .007)); c.fillRect(R(x), R(y), 2, j < 6 ? 2 : 1); } }
        else { const g = s - fly < .09 ? 6 : 3; c.fillStyle = s - fly < .09 ? '#fff' : '#ff2f45'; for (let q = -g; q <= g; q++) { c.fillRect(R(x1) + q, R(y1) + q, 1, 1); c.fillRect(R(x1) + q, R(y1) - q, 1, 1); } }
        c.globalAlpha = 1;
      });
    }
  }
  // 打中
  impact(e, b, a, d, t, calm) {
    const dir = a.x < d.x ? 1 : -1, z = e.hitSize, x = d.x + (d.ox || 0) - dir * 4, y = d.y - mid(d), [lt, md] = colorsOf(e.color); this.play(e.hit, e.color, x, d.y, t, e.last + .1, { size: z, dir, mid: mid(d) });
    this.add(t, b.ult ? .11 : .07, c => { c.fillStyle = '#fff'; const r = b.ult ? 15 : 7; for (let i = 0; i < 8; i++) for (let q = 0; q < (i % 2 ? r * .6 : r * 1.5); q++) c.fillRect(R(x + Math.cos(i * .785) * q), R(y + Math.sin(i * .785) * q), 2, 2); });
    if (b.ult) this.add(t, .35, (c, k) => { this.ring(c, x, y, 10 + out(k) * 54, 1, k < .5 ? lt : md, 2, 5); this.ring(c, d.x, d.y - 1, 12 + out(k) * 70, .2, lt, 2); });
    if (!calm) this.burst(e.sparks, e.color, x, y, t, { v0: 30, v1: b.ult ? 190 : 100, g: 190, l1: b.ult ? .8 : .5 });
  }
  // 留在身上的东西
  mark(kind, color, d, t, dur, calm) {
    if (!kind) return; const [lt, md] = colorsOf(color), id = (d.markId = (d.markId || 0) + 1), on = () => d.markId === id;
    this.add(t, dur, (c, k, T) => {
      if (!on()) return; const x = d.x + (d.ox || 0), y = d.y, e = out(clamp(k * dur / .2, 0, 1)), S = calm ? 0 : T, m = mid(d) / MID, w = Math.min(2.6, (d.half ?? 17) / 17); c.globalAlpha = k > .8 ? (1 - k) / .2 : 1;
      if (kind === 'lock') for (let i = 0; i < 3; i++) this.ring(c, x, y - (14 + i * 22) * m, 22 * w + (1 - e) * 38, .26, i === 1 ? lt : md, 2, 7, Math.floor(S * 14 * (i % 2 ? 1 : -1)) + 900);
      else if (kind === 'bind') { for (let i = 0; i < 4; i++) { const o = i * 1.57 + S * 2; c.fillStyle = i % 2 ? lt : md; for (let q = -22; q <= 22; q += 3) c.fillRect(R(x + q * e * w), R(y - (16 + i * 14) * m + Math.sin(q * .14 + o) * 4), 2, 2); } }
      else for (let i = 0; i < 14; i++) { const v = (S * (.9 + rnd(i) * .7) + rnd(i * 7)) % 1, up = kind === 'burn'; c.fillStyle = v < .35 ? lt : md; const s = v < .5 ? 3 : 2; c.fillRect(R(x + (rnd(i * 3) - .5) * 34 * w + Math.sin(v * 6 + i) * 3), R(up ? y - (6 + v * 66) * m : y - (66 - v * 60) * m), s, up ? s + 1 : s); }
      c.globalAlpha = 1;
    });
  }
  inner(e, a, t, calm) { this.play(e.sprite, e.color, a.x, a.y, t, e.last, { size: e.size, dir: a.face || 1, back: e.sprite === 'pill_light' }); const [lt, md] = colorsOf(e.color); this.add(t, .6, (c, k) => { this.ring(c, a.x, a.y - 1, 18 + out(k) * 44, .22, lt, 2); this.ring(c, a.x, a.y - 1, 12 + out(k) * 32, .22, md, 2, 6); }, true); if (!calm) this.burst(e.sparks, e.color, a.x, a.y - 4, t, { rx: 50, ry: 4, an: -1.57, spread: .5, v0: 30, v1: 120, g: -50, l0: .4, l1: 1, delay: .4 }); }
  // 浮字：伤害、闪、挡、普通招名
  word(s, x, y, t, col, o = {}) { this.words = this.words.filter(w => !(o.tag && w.tag === o.tag)); const near = this.words.filter(w => Math.abs(w.x - x) < 30 && t - w.t0 < .35 && !w.tag), n = near.length % 4, up = n ? near.slice(-n).reduce((h, w) => h + w.big * 9, 0) : 0; this.words.push({ s, x: x + (o.tag || !n ? 0 : n % 2 * 12 - 6), y: y - (o.tag ? 0 : up), t0: t, dur: o.dur || .9, col, big: o.big || 1, tag: o.tag, crit: o.crit, auto: o.auto }); if (this.words.length > 26) this.words.shift(); }

  draw(c, t, back) {
    if (back) this.items = this.items.filter(f => t < f.t0 + f.dur);
    for (const f of this.items) if (!!f.back === !!back && t >= f.t0) { c.save(); f.draw(c, clamp((t - f.t0) / f.dur, 0, 1), t); c.restore(); }
    if (back) return; this.parts = this.parts.filter(p => t < p.t0 + p.life); for (const p of this.parts) { const q = t - p.t0; if (q < 0) continue; const s = q / p.life > .6 ? 1 : p.s; c.fillStyle = q / p.life < .15 ? '#fff' : p.col; c.fillRect(R(p.x + p.vx * q), R(p.y + p.vy * q + p.g * q * q / 2), s, s); }
  }
  drawWords(put, t) { this.words = this.words.filter(w => t < w.t0 + w.dur); for (const w of this.words) { const k = (t - w.t0) / w.dur; if (k < 0) continue; put(w, k, k < .12 ? 1 + (1 - k / .12) * .4 : 1, w.tag ? 0 : -out(k) * 20, k > .7 ? (1 - k) / .3 : 1); } }
}
export { BASE };
