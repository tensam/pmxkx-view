// 地图：小地图、区域图、世界图。数据来自 /api/v1/map，坐标由真实出口方向推算。
import { clamp } from './ink.js';
const PX = 'FusionPx, "PingFang SC", "Noto Sans CJK SC", sans-serif';
const CLR = { inn: '#c2703d', bank: '#b08d3e', smith: '#8b5a3c', pharmacy: '#5d8a5a', wutemple: '#b5382a', shop: '#c08a5a', temple: '#b5382a', shrine: '#b5382a', gate: '#6b6f73', forest: '#4f7d5a', bamboo: '#5f9460', plum: '#b87a86', garden: '#6f9a63', mountain: '#6f7f74', cliff: '#6f7f74', cave: '#4d5358', river: '#4f8ba0', lake: '#4f8ba0', waterfall: '#4f8ba0', dock: '#4f8ba0', boat: '#4f8ba0', beach: '#cdb981', desert: '#cba963', snowfield: '#fbfdfc', field: '#a7b06a' };
let data = null, byId, near, inArea;
export function setMap(m) {
  data = m; byId = new Map(m.rooms.map(r => [r[0], r])); near = new Map(); inArea = m.areas.map(() => []);
  for (const r of m.rooms) inArea[r[2]].push(r);
  for (const [a, b] of m.edges) { if (!near.has(a)) near.set(a, []); if (!near.has(b)) near.set(b, []); near.get(a).push(b); near.get(b).push(a); }
}
export const ready = () => !!data;
export const areas = () => data.areas.map((a, i) => ({ ...a, i, n: inArea[i].length }));
export const areaOf = id => byId && byId.has(id) ? byId.get(id)[2] : -1;
function fit(cv) { const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); return [c, w, h]; }
function me(c, x, y, r) { c.fillStyle = '#b5382a'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2; c.strokeStyle = '#b5382a'; c.beginPath(); c.arc(x, y, r + 5, 0, 7); c.stroke(); }
function rooms(c, w, h, area, ox, oy, k, here, trail, names) {
  const X = r => (r[3] - ox) * k + w / 2, Y = r => (r[4] - oy) * k + h / 2, seen = r => { const x = X(r), y = Y(r); return x > -60 && y > -30 && x < w + 60 && y < h + 30; };
  const list = inArea[area].filter(seen), s = clamp(k * .2, 2.4, 12);
  c.strokeStyle = '#9a7d4c'; c.lineWidth = clamp(k * .05, 1, 3); c.beginPath();
  for (const r of list) for (const n of near.get(r[0]) || []) { const q = byId.get(n); if (q && q[2] === area && (q[0] > r[0] || !seen(q))) { c.moveTo(X(r), Y(r)); c.lineTo(X(q), Y(q)); } } c.stroke();
  if (trail && trail.length > 1) { c.strokeStyle = 'rgba(181,56,42,.6)'; c.lineWidth = clamp(k * .08, 2, 5); c.beginPath(); let p = null; for (const id of trail) { const r = byId.get(id); if (r && r[2] === area) { p ? c.lineTo(X(r), Y(r)) : c.moveTo(X(r), Y(r)); p = r; } else p = null; } c.stroke(); }
  for (const r of list) { c.fillStyle = CLR[data.types[r[5]]] || '#fff4d6'; c.strokeStyle = '#33474c'; c.lineWidth = 1; c.beginPath(); c.rect(X(r) - s, Y(r) - s * .78, s * 2, s * 1.56); c.fill(); c.stroke(); }
  const H = here && byId.get(here), on = H && H[2] === area;
  if (names) {
    c.textAlign = 'center'; c.textBaseline = 'top'; c.font = `${names}px ${PX}`; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#e6d3a3'; const boxes = [];
    for (const r of on ? [H, ...list] : list) { const x = X(r), y = Y(r) + s + 1, tw = r[1].length * names / 2 + 2; if (boxes.some(b => Math.abs(b[0] - x) < b[2] + tw && Math.abs(b[1] - y) < names + 1)) continue; boxes.push([x, y, tw]); c.strokeText(r[1], x, y); c.fillStyle = '#12101f'; c.fillText(r[1], x, y); }
  }
  if (on) me(c, X(H), Y(H), clamp(s * .62, 4, 8)); c.setTransform(1, 0, 0, 1, 0, 0);     // 画完归位：不归位 WebKit 会把整张图画偏
}
export function mini(cv, here, trail) {
  const [c, w, h] = fit(cv), r = byId && byId.get(here);
  if (!r) { c.fillStyle = '#4c6067'; c.font = `12px ${PX}`; c.textAlign = 'center'; c.fillText('这里不在地图上', w / 2, h / 2 + 5); c.setTransform(1, 0, 0, 1, 0, 0); return; }
  rooms(c, w, h, r[2], r[3], r[4], 25, here, trail, 0);
}

export class BigMap {
  constructor(cv, get) {
    this.cv = cv; this.get = get; this.world = false; this.area = -1; const pts = new Map(); let pinch = 0, moved = 0;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; pinch = 0; });
    cv.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; const n = [e.offsetX, e.offsetY];
      if (pts.size === 1) { this.ox -= (n[0] - p[0]) / this.k; this.oy -= (n[1] - p[1]) / this.k; moved += Math.abs(n[0] - p[0]) + Math.abs(n[1] - p[1]); this.free = true; }
      pts.set(e.pointerId, n);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(d / pinch); pinch = d; moved = 99; }
      this.draw();
    });
    const up = e => { if (pts.delete(e.pointerId) && moved < 8 && e.type === 'pointerup') this.tap(e.offsetX, e.offsetY); pinch = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(cv); this.home();
  }
  close() { this.ro.disconnect(); }
  zoom(f) { this.k = clamp(this.k * f, this.world ? 3 : 4, this.world ? 40 : 90); this.draw(); }
  home() { const id = this.get().here; this.world = false; this.free = false; const r = byId.get(id); if (r) { this.area = r[2]; this.ox = r[3]; this.oy = r[4]; this.k = 46; } else return this.showWorld(); this.draw(); }
  showArea(i) { this.world = false; this.area = i; this.free = true; const l = inArea[i], xs = l.map(r => r[3]), ys = l.map(r => r[4]), a = Math.min(...xs), b = Math.max(...xs), p = Math.min(...ys), q = Math.max(...ys); this.ox = (a + b) / 2; this.oy = (p + q) / 2; this.k = clamp(Math.min(this.cv.clientWidth / (b - a + 2), this.cv.clientHeight / (q - p + 2)), 8, 60); this.draw(); }
  showWorld() { this.world = true; this.free = true; const l = data.areas, xs = l.map(r => r.x), ys = l.map(r => r.y), a = Math.min(...xs), b = Math.max(...xs), p = Math.min(...ys), q = Math.max(...ys); this.ox = (a + b) / 2; this.oy = (p + q) / 2; this.ky = 1; this.k = Math.min(this.cv.clientWidth / (b - a + 12), this.cv.clientHeight / (q - p + 10)); this.draw(); }
  move() { const r = byId.get(this.get().here); if (!this.free && r) { this.area = r[2]; this.ox = r[3]; this.oy = r[4]; } this.draw(); }
  tap(x, y) { if (!this.world) return; let best = null, bd = 34; data.areas.forEach((a, i) => { const d = Math.hypot((a.x - this.ox) * this.k + this.cv.clientWidth / 2 - x, (a.y - this.oy) * this.k + this.cv.clientHeight / 2 - y); if (d < bd) { bd = d; best = i; } }); if (best != null) { this.showArea(best); this.onarea && this.onarea(); } }
  draw() {
    const [c, w, h] = fit(this.cv), g = this.get(); if (!this.world) { rooms(c, w, h, this.area, this.ox, this.oy, this.k, g.here, g.trail, this.k > 24 ? clamp(this.k * .3, 11, 16) : 0); this.onarea && this.onarea(); return; }
    const X = a => (a.x - this.ox) * this.k + w / 2, Y = a => (a.y - this.oy) * this.k + h / 2, cur = areaOf(g.here);
    c.strokeStyle = '#9a7d4c'; c.lineWidth = 1.5; c.beginPath(); for (const [a, b] of data.links) { c.moveTo(X(data.areas[a]), Y(data.areas[a])); c.lineTo(X(data.areas[b]), Y(data.areas[b])); } c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${this.k * 2 > 16 ? 24 : 12}px ${PX}`; c.lineJoin = 'round';
    data.areas.forEach((a, i) => { const x = X(a), y = Y(a), r = clamp(3 + Math.sqrt(inArea[i].length) * .55, 4, 13); c.fillStyle = i === cur ? '#b5382a' : '#46345a'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); if (i === cur) me(c, x, y, r); c.lineWidth = 4; c.strokeStyle = '#e6d3a3'; c.strokeText(a.name, x, y + r + 11); c.fillStyle = '#12101f'; c.fillText(a.name, x, y + r + 11); }); c.setTransform(1, 0, 0, 1, 0, 0);
  }
}
