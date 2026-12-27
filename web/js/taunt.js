// 挑衅和回骂：出口的人指着对方蹦几下，头上一个漫画气泡写原话；被骂的过一拍冒青筋。事件是网关的 taunt。
import { heightOf } from './figures.js';

const R = Math.round, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const AGAIN = 8;   // 同一个人同一句，这些秒内只演一回（连着下 kill 会刷屏）
const MAX = 3;

// 按字折行：几行尽量一样长，标点不放行首
export function wrap(s, max, width) {
  const n = Math.ceil(width(s) / max), even = n > 1 ? Math.min(max, width(s) / n + width('字')) : max, out = []; let l = '';
  for (const c of s) { if (l && width(l + c) > even && !/[，。！？、；：…”」）,.!?]/.test(c)) { out.push(l); l = c; } else l += c; }
  if (l) out.push(l); return out;
}

export class Taunts {
  constructor(stage) { this.S = stage; this.clear(); }
  clear() { this.q = []; this.said = new Map(); }
  busy() { return this.q.length > 0; }
  has(a) { return this.q.some(b => b.a === a && b.on); }
  names(a) { return this.q.some(b => b.on && (b.a === a || b.v === a)); }
  // 找台上的人；不在台上的，只有冲着我来的才请上来
  actor(name, atMe) {
    const S = this.S; if (name === 'me') return S.hero; if (!name) return null;
    if (S.foe && S.foe.name === name) return S.foe;
    return S.find({ name }) || (atMe ? S.another(name) : null);
  }
  say(d) {
    const S = this.S, now = S.real, key = d.actor + '|' + d.text; if (now - (this.said.get(key) ?? -99) < AGAIN) return;
    const a = this.actor(d.actor, d.target === 'me' || d.actor !== 'me' && d.kind === 'retort'); if (!a) return; this.said.set(key, now); if (this.said.size > 60) this.said.delete(this.said.keys().next().value);
    const v = d.target ? this.actor(d.target) : null, mine = a === S.hero;
    // 一问一答：前一个气泡刚出来，回话的晚半拍
    const last = this.q[this.q.length - 1], from = last && last.a !== a ? Math.max(now, last.from + .8) : now;
    this.q = this.q.filter(b => b.a !== a); this.q.push({ a, v, mine, text: d.text, kind: d.kind, from, dur: clamp(2 + d.text.length * .07, 2.4, 5), on: false });
    if (this.q.length > MAX) this.q.shift();
  }
  step() {
    const S = this.S, now = S.real; this.q = this.q.filter(b => now < b.from + b.dur && !(b.a.gone && !b.a.gone.dead) && (b.a === S.hero || S.actors.get(b.a.key) === b.a));
    for (const b of this.q) if (!b.on && now >= b.from) this.start(b);
  }
  start(b) {
    const S = this.S, { a, v } = b, t = S.t; b.on = true;
    if (v && v !== a) { a.face = v.x < a.x ? -1 : 1; }
    const free = q => q.base !== 'faint' && !S.beatOf(q);
    if (free(a)) a.act = { name: 'taunt', at: t, dur: 1.1, angry: b.kind === 'glare' || b.kind === 'retort' };
    if (v && v !== a && free(v)) v.act = { name: 'taunt', at: t + .45, dur: .9, angry: true };
    if (!S.calm) {
      const dir = v && v !== a ? Math.sign(v.x - a.x) || 1 : a.face || 1, x = a.x + dir * 12, y = a.y - (a.mid ?? 42) - 18, an = dir > 0 ? 0 : Math.PI;
      if (/啐|死|贼|蛋|八/.test(b.text) && b.kind === 'curse') S.fx.burst(9, 'steel', x, y, t, { an: an - dir * .25, spread: .5, v0: 70, v1: 150, g: 260, l0: .3, l1: .6 });
      for (let i = 0; i < 3; i++) S.fx.add(t + i * .13, .34, (c, k) => { c.strokeStyle = b.mine ? '#ffe38a' : '#ff8a6a'; c.globalAlpha = 1 - k; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 7 + k * 26 + i * 2, an - .65, an + .65); c.stroke(); });
    }
    // 冒青筋：被骂的那个，或者自己气得回骂的
    const mad = b.kind === 'retort' || b.kind === 'glare' ? a : v; if (mad && !mad.dress?.species) this.vein(mad, t + (mad === a ? 0 : .45));
    S.live = S.real + .4;
  }
  vein(a, t) {
    this.S.fx.add(t, 1.6, (c, k) => {
      const s = k < .1 ? 2 : 1 + (Math.floor(k * 9) % 2) * .35, x = R(a.x + (a.ox || 0) + 14), y = R(a.y + (a.oy || 0) - heightOf(a) + 10); c.globalAlpha = k > .8 ? (1 - k) / .2 : 1;
      for (const [col, w] of [['#2a0a10', 4], ['#ff3b30', 2]]) { c.strokeStyle = col; c.lineWidth = w; for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.beginPath(); c.moveTo(x + p * 7 * s, y + q * 2 * s); c.quadraticCurveTo(x + p * 2 * s, y + q * 2 * s, x + p * 2 * s, y + q * 7 * s); c.stroke(); } }
    });
  }
  // 气泡写在大画布上。先出口的在下面，回话的往上让
  draw(C, sx, sy) {
    const S = this.S, u = S.u, cw = S.cv.width, dp = cw / (S.cv.clientWidth || cw), roof = (S.inset || 0) * dp + u * 4, done = [];
    for (const b of this.q) {
      if (!b.on) continue; const k = S.real - b.from, a = b.a, al = clamp((b.dur - k) / .25, 0, 1), pop = S.calm ? 1 : clamp(.6 + k / .12 * .4, .6, 1);
      const z = u * 1.15, px = Math.max(11, R(z * 12 * pop)), lh = px + u * 3, p = u * 5, font = `${px}px FusionPx, "PingFang SC", "Noto Sans CJK SC", sans-serif`; C.font = font;
      const L = wrap(b.text, Math.min(cw - u * 40, u * 210), q => C.measureText(q).width), w = R(Math.max(...L.map(q => C.measureText(q).width)) + p * 2), h = R(L.length * lh + p);
      const ax = (a.x + (a.ox || 0) - S.cam) * S.Z + sx, head = a.ny ?? (a.y - heightOf(a) - 7 - S.top) * S.Z + sy, x = R(clamp(ax - w / 2, u * 4, Math.max(u * 4, cw - w - u * 4)));
      let y = head - u * 14 - h; for (let n = 0; n < 8; n++) { const q = done.find(q => x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1]); if (!q) break; y = q[1] - h - u * 4; } y = R(Math.max(roof, y)); done.push([x, y, x + w, y + h]);
      const [bg, line, ink] = b.mine ? ['#fff4cf', '#b4560f', '#3a1a06'] : b.kind === 'retort' || b.kind === 'glare' || b.v === S.hero ? ['#ffe1da', '#b3181c', '#4a0608'] : ['#eef0f4', '#4b4f63', '#1d1f2b'], e = Math.max(2, R(u * 1.4));
      C.globalAlpha = al; const box = (g, col) => { C.fillStyle = col; C.fillRect(x - g, y - g + e * 2, w + g * 2, h + g * 2 - e * 4); C.fillRect(x - g + e * 2, y - g, w + g * 2 - e * 4, h + g * 2); C.fillRect(x - g + e, y - g + e, w + g * 2 - e * 2, h + g * 2 - e * 2); };
      box(e, line); box(0, bg);
      // 尾巴指回说话的人
      const tx = R(clamp(ax, x + e * 5, x + w - e * 5)); for (let i = 0; i < 4; i++) { C.fillStyle = line; C.fillRect(tx - e * (4 - i), y + h + i * e, e * (8 - i * 2), e); if (i < 3) { C.fillStyle = bg; C.fillRect(tx - e * (3 - i), y + h + i * e - (i ? 0 : e), e * (6 - i * 2), e + (i ? 0 : e)); } }
      C.fillStyle = ink; C.font = font; C.textAlign = 'center'; C.textBaseline = 'middle'; L.forEach((q, i) => C.fillText(q, x + w / 2, y + p / 2 + lh * (i + .5)));
      C.globalAlpha = 1;
    }
  }
}
