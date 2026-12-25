
import { el } from './dom.js';

/** 右上角两行字：在哪、属于哪片地方。游戏给了房名就用房名；迷宫里前面加迷宫名。 */
export function whereOf(s) {
  const r = s.room || {}, m = r.maze || !r.id && s.maze && s.maze.name;
  if (!m) return [r.name || '正在认路', r.areaName || ''];
  const rest = (r.name || '').replace(m, '').replace(/^墓(?=.)/, '');      // “秦皇陵墓二层”写成“秦皇陵 · 二层”，不把迷宫名说两遍
  return [`${m} · ${r.name ? rest || r.name : '迷宫中'}`, ''];
}

// ---- 图 ----
// 一格一个十六进制数：1 看见了，2 走过，4 和东边连着，8 和南边连着；0 是没探到，留着雾
const PX = 'FusionPx, "PingFang SC", "Noto Sans CJK SC", sans-serif';
const INK = { fog: '#2b2440', fog2: '#352c4d', edge: '#12101f', gone: '#d8bd84', seen: '#7d6a8f', way: '#8fe0a2', in: '#3f8a6c', out: '#3f6fb0', boss: '#b5382a', foe: '#8a4a2a', word: '#fff4d6' };
/** 一格是什么：gone 走过；door 就挨着走过的、能过去还没去；seen 只在图上见过；空的是雾。 */
export function kindOf(v, x, y) {
  const g = (p, q) => p < 0 || q < 0 || p >= v.w || q >= v.w ? 0 : parseInt(v.grid[q * v.w + p], 16), c = g(x, y);
  if (c & 2) return 'gone'; if (!(c & 1)) return '';
  return c & 4 && g(x + 1, y) & 2 || c & 8 && g(x, y + 1) & 2 || g(x - 1, y) & 4 && g(x - 1, y) & 2 || g(x, y - 1) & 8 && g(x, y - 1) & 2 ? 'door' : 'seen';
}
function fit(cv) { const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return [c, w, h]; }
/** 画一层。at 是现在的位置；near 时只画身边一小片（小地图），否则整层一次画下。 */
export function paint(cv, v, at, near) {
  const [c, w, h] = fit(cv), R = Math.round, m = near ? 0 : 6, k = near ? Math.max(14, Math.min(20, Math.floor(w / 11))) : Math.max(6, Math.floor(Math.min(w - m * 2, h - m * 2) / v.w)), side = v.w * k, mid = near ? at || v.in || [v.w >> 1, v.w >> 1] : null;
  const place = (span, i) => near && side > span ? R(Math.min(0, Math.max(span - side, span / 2 - (i + .5) * k))) : R((span - side) / 2), ox = place(w, mid && mid[0]), oy = place(h, mid && mid[1]);
  const X = x => ox + x * k, Y = y => oy + y * k, box = (x, y, a, b, q) => { c.fillStyle = q; c.fillRect(R(x), R(y), R(a), R(b)); }, p = Math.max(1, R(k * .16)), s = k - p * 2, t = Math.max(2, R(k * .34));
  box(0, 0, w, h, INK.edge); box(ox, oy, side, side, INK.fog); const d = Math.max(2, R(k / 7));
  for (let y = 0; y < v.w; y++) for (let x = 0; x < v.w; x++) if (!kindOf(v, x, y)) { box(X(x) + k * .2, Y(y) + k * .3, d * 2, d, INK.fog2); box(X(x) + k * .55, Y(y) + k * .65, d * 2, d, INK.fog2); }      // 雾
  const link = (x, y, e) => { const both = kindOf(v, x, y) === 'gone' && kindOf(v, x + e, y + 1 - e) === 'gone', q = both ? INK.gone : kindOf(v, x, y) === 'gone' || kindOf(v, x + e, y + 1 - e) === 'gone' ? INK.way : INK.seen; e ? box(X(x) + k / 2, Y(y) + (k - t) / 2, k, t, q) : box(X(x) + (k - t) / 2, Y(y) + k / 2, t, k, q); };
  for (let y = 0; y < v.w; y++) for (let x = 0; x < v.w; x++) { const g = parseInt(v.grid[y * v.w + x], 16); if (g & 4) link(x, y, 1); if (g & 8) link(x, y, 0); }
  for (let y = 0; y < v.w; y++) for (let x = 0; x < v.w; x++) { const q = kindOf(v, x, y); if (!q) continue; box(X(x) + p, Y(y) + p, s, s, q === 'gone' ? INK.gone : q === 'door' ? INK.way : INK.seen); if (q === 'door' && s > 6) box(X(x) + p + 2, Y(y) + p + 2, s - 4, s - 4, INK.fog); }      // 能去还没去的是空心框
  for (const [x, y] of v.foes) { const e = Math.max(3, R(k * .3)); box(X(x) + (k - e) / 2, Y(y) + (k - e) / 2, e, e, INK.foe); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; const size = k >= 26 ? 24 : 12;
  const flag = ([x, y], word, q) => { const e = k >= 14 ? k : k + 2, o = (k - e) / 2; box(X(x) + o, Y(y) + o, e, e, INK.edge); box(X(x) + o + 1, Y(y) + o + 1, e - 2, e - 2, q); if (k >= 14) { c.fillStyle = INK.word; c.font = `${size}px ${PX}`; c.fillText(word, X(x) + k / 2, Y(y) + k / 2 + 1); } };
  if (v.in) flag(v.in, '入', INK.in); for (const q of v.out) flag(q, '出', INK.out); for (const q of v.boss) flag(q, '首', INK.boss);
  if (at) { const x = X(at[0]), y = Y(at[1]), u = Math.max(2, R(k / 8)), e = R(k * .36); for (const [a, b, i, j] of [[0, 0, k, u], [0, k - u, k, u], [0, 0, u, k], [k - u, 0, u, k]]) box(x + a - 1, y + b - 1, i + 2, j + 2, INK.edge); for (const [a, b, i, j] of [[0, 0, k, u], [0, k - u, k, u], [0, 0, u, k], [k - u, 0, u, k]]) box(x + a, y + b, i, j, '#fff'); if (![v.in, ...v.out, ...v.boss].some(q => q && q[0] === at[0] && q[1] === at[1])) { box(x + (k - e) / 2 - 1, y + (k - e) / 2 - 1, e + 2, e + 2, '#fff'); box(x + (k - e) / 2, y + (k - e) / 2, e, e, INK.boss); } }
  c.setTransform(1, 0, 0, 1, 0, 0);     // 画完归位：不归位 WebKit 会把整张图画偏
}
/** 小地图该不该画迷宫：在迷宫里、而且图已经读到了。 */
export const mazeHere = s => s && s.maze && s.maze.map && !(s.room && s.room.id) ? s.maze : null;

// ---- 方位规律 ----
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'], up = n => CN[n] || n;
/** 一格在整层的哪一方：九宫格里的一格。 */
export const sideOf = ([x, y], w) => { const t = v => v * 3 < w ? 0 : (v + 1) * 3 > w * 2 ? 2 : 1, a = ['北', '', '南'][t(y)], b = ['西', '', '东'][t(x)]; return b + a || '中间'; };
/** 各迷宫各层的入口、出口、首领都在哪一方，各见过几次。同一次开放里再进的，图是同一张，只算一次。trips 新的在前。 */
export function rules(trips) {
  const done = new Set(), out = new Map();
  for (const t of trips) {
    const k = t.who + t.name; if (done.has(k)) { if (!t.again) done.delete(k); continue; } if (t.again) done.add(k);
    for (const f of t.floors) {
      const id = `${t.name} ${up(f.floor)}层`, r = out.get(id) || { name: t.name, floor: f.floor, n: 0, in: {}, out: {}, boss: {} }; out.set(id, r); r.n++;
      for (const [q, l] of [['in', f.in ? [f.in] : []], ['out', f.out.length === 1 ? f.out : []], ['boss', f.boss.length === 1 ? f.boss : []]]) for (const p of l) { const d = sideOf(p, f.w); r[q][d] = (r[q][d] || 0) + 1; }
    }
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh') || a.floor - b.floor);
}
const tally = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => n > 1 ? `${k} ${n} 次` : k).join('、') || '还没找到';

// ---- 翻看 ----
const day = at => new Date(at * 1000).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' });
const title = t => t.grade ? `${t.name} ${t.grade} 级` : t.name;
/** 地图面板里的迷宫页：现在这一趟边走边画，以前的一趟一趟翻看。put 把内容放进面板，get 取现在的状态，head 是面板最上面那排按钮，load 取记录（内网和观战版地址不同）。 */
export class Mazes {
  constructor(put, get, head, load) { this.put = put; this.get = get; this.head = head; this.load = load; this.list = null; this.err = ''; this.pick = null; this.trip = null; this.level = null; this.cv = el('canvas', { id: 'big', class: 'maze', role: 'img', 'aria-label': '迷宫图' }); this.ro = new ResizeObserver(() => this.paint()); this.ro.observe(this.cv); this.ask(); this.draw(); }
  close() { this.ro.disconnect(); this.shut = true; }
  async ask() { try { this.list = (await this.load('')).trips; this.err = ''; } catch { this.err = '以前的记录没取到，收起再打开试试。'; } if (!this.shut) this.draw(); }
  async show(id) { this.pick = id; this.level = null; this.trip = null; this.draw(); if (!id) return; try { const d = await this.load('?id=' + encodeURIComponent(id)); if (this.pick !== id || this.shut) return; this.trip = d.trip; this.err = ''; } catch { this.err = '这一趟的图没取到，再点一次试试。'; } this.draw(); }
  /** 现在给看的这一层 */
  view() { const now = this.get().maze; if (!this.pick) return now && now.map ? { v: now.map, at: now.at } : null; const l = this.trip && this.trip.floors; return l && l.length ? { v: l.find(f => f.floor === this.level) || l.at(-1), at: null } : null; }
  paint() { const q = this.view(); this.cv.hidden = !q; if (q && this.cv.clientWidth) paint(this.cv, q.v, q.at, false); }
  update() { if (this.pick) return; const m = this.get().maze, k = JSON.stringify(m && [m.name, m.map && m.map.floor, m.grade]); if (k !== this.was) { if (!m || !this.was) this.ask(); this.draw(); } else { this.now && this.now.replaceChildren(this.told(m)); this.paint(); } }
  told(t) { return [t.steps && `走了 ${t.steps} 步`, t.kills && `打了 ${t.kills} 个怪`, t.king && `首领是${t.king}`, t.again && '图接着上一趟画', t.why].filter(Boolean).join('，') || '刚进来'; }
  draw() {
    const m = this.get().maze, now = m && m.map ? m : null, q = this.view(), l = this.list; this.was = JSON.stringify(m && [m.name, m.map && m.map.floor, m.grade]);
    const t = this.pick ? this.trip || l && l.find(x => x.id === this.pick) : now, btn = (on, text, f) => el('button', { type: 'button', class: 'act', 'aria-pressed': String(!!on), onclick: f }, text), key = (c, text) => el('span', { class: c }, text);
    const old = this.pick && l && l.find(x => x.id === this.pick);
    const row = x => el('li', x.id === this.pick ? { class: 'on' } : {}, el('button', { type: 'button', onclick: () => this.show(x.id) }, el('b', {}, title(x)), el('i', {}, day(x.from)), el('span', {}, [x.who, `到了${up(x.floors.at(-1).floor)}层`, x.kills && `打了 ${x.kills} 个`, x.why].filter(Boolean).join('　'))));
    this.now = null; const law = l ? rules(l) : [];
    this.put(this.head(),
      t ? el('h3', { class: 'mz' }, title(t), el('span', {}, this.pick ? `${old ? old.who + '　' : ''}${day(t.from)}` : `正在走，第${up(t.map.floor)}层`)) : null,
      t ? this.now = el('p', { class: 'mz' }, this.told(t)) : null,
      this.pick ? el('div', { class: 'seg' }, ...(this.trip ? this.trip.floors : []).map(f => btn(q && q.v === f, up(f.floor) + '层', () => { this.level = f.floor; this.draw(); })), now ? btn(false, '看现在这一趟', () => this.show(null)) : null) : null,
      this.pick && !this.trip && !this.err ? el('p', { class: 'note' }, '正在取这一趟的图。') : null, this.cv,
      q ? el('p', { class: 'keys' }, ...(this.pick ? [] : [key('me', '现在的位置')]), key('gone', '走过'), key('door', '有路，还没去'), key('seen', '图上见过'), key('fog', '没探到'), key('foe', '打过怪'), key('in', '入口'), key('out', '出口'), key('boss', '首领')) : null,
      !t && !this.err ? el('p', { class: 'note' }, '现在不在迷宫里。点下面一趟，翻看当时的图。') : null, this.err ? el('p', { class: 'warn' }, this.err) : null,
      el('h3', {}, '以前走过的'), l ? l.length ? el('ul', { class: 'trips' }, ...l.map(row)) : el('p', {}, '还没有存下来的迷宫。') : this.err ? null : el('p', { class: 'note' }, '正在取。'),
      law.length ? [el('h3', {}, '入口和出口在哪一方'), el('table', { class: 'law' }, el('tr', {}, ...['', '入口', '出口', '首领'].map(x => el('th', {}, x))), ...law.map(r => el('tr', {}, el('td', {}, `${r.name}${up(r.floor)}层`, el('span', {}, `看过 ${r.n} 次`)), el('td', {}, tally(r.in)), el('td', {}, tally(r.out)), el('td', {}, tally(r.boss)))))] : null,
      l && l.length ? el('p', { class: 'note' }, '迷宫每次开放都会重新排，以前的图只给人看、比方位，角色不照着走。同一次开放里再进去的只算一次。') : null);
    this.paint();
  }
}
