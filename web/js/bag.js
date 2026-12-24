// 装备栏和包裹：中间一个穿着真实装备的人，两边是部位格子，右边（窄屏在下面）是分页的图标格。只看，不操作。
import { $, el, num } from './dom.js';
import { image, canvas, rgb } from './assets.js';
import { drawFigure } from './figures.js';
import { iconOf, slotOf } from './gear.js';
import { FRIEND } from './kit.js';
// 部位按游戏里“身穿∶ 头戴∶ 指套∶”这些来，左右各七格
const LEFT = [['head', '头冠'], ['face', '面具'], ['neck', '颈饰'], ['armor', '战衣'], ['cloth', '衣服'], ['hands', '护手'], ['boots', '鞋靴']], RIGHT = [['weapon', '兵器'], ['shield', '盾牌'], ['cloak', '披风'], ['back', '背负'], ['belt', '腰带'], ['ring', '戒指'], ['trinket', '佩饰']];
export const SLOTS = [...LEFT, ...RIGHT], CATS = [['all', '全部'], ['weapon', '兵器'], ['armor', '防具'], ['med', '丹药'], ['book', '书'], ['misc', '杂物']];
const EMPTY = { head: 'helm', face: 'mask', neck: 'neck', armor: 'plate', cloth: 'coat', hands: 'gloves', boots: 'boots', weapon: 'sword', shield: 'shield', cloak: 'cloak', back: 'sack', belt: 'belt', ring: 'ring', trinket: 'medal' };
const KIND = { sword: '剑', blade: '刀', staff: '杖棍', music: '乐器', wheel: '轮', hammer: '锤杵', whip: '鞭', spear: '枪戟', axe: '斧', hook: '钩', dart: '暗器' }, CAT = Object.fromEntries(CATS);

// ---- 图标：灰的部分染成物品的颜色，金红镶边不动 ----
let map = null, asked = 0; const done = new Map();
function sheet() { if (!map && Date.now() - asked > 5000) { asked = Date.now(); fetch(new URL('../assets/icons.json', import.meta.url)).then(r => r.json()).then(m => { map = m; }).catch(() => {}); } const img = image('icons.webp'); return map && img; }
function paint(cv, name, col, dim) {
  const img = sheet(); if (!img) return false; const k = `${name}|${col}|${dim ? 1 : 0}`; let r = done.get(k);
  if (!r) {
    const at = map[name] || map.sack, c = (r = canvas(32, 32)).getContext('2d', { willReadFrequently: true }); c.drawImage(img, at[0] * 32, at[1] * 32, 32, 32, 0, 0, 32, 32); const d = c.getImageData(0, 0, 32, 32), p = d.data, q = col && rgb(col);
    for (let i = 0; i < p.length; i += 4) { if (!p[i + 3]) continue; const a = Math.max(p[i], p[i + 1], p[i + 2]), z = Math.min(p[i], p[i + 1], p[i + 2]), l = a / 255; if (dim) { p[i] = 18; p[i + 1] = 14; p[i + 2] = 28; } else if (q && a > 40 && a - z < a * .22) for (let j = 0; j < 3; j++) p[i + j] = l < .8 ? q[j] * l / .8 : q[j] + (255 - q[j]) * (l - .8) * 3; }
    c.putImageData(d, 0, 0); done.set(k, r); if (done.size > 300) done.delete(done.keys().next().value);
  }
  const c = cv.getContext('2d'); c.clearRect(0, 0, 32, 32); c.drawImage(r, 0, 0); return true;
}

export class Bag {
  constructor(app, put) { this.app = app; this.put = put; this.cat = 'all'; this.sel = null; this.wait = []; this.raf = requestAnimationFrame(this.tick = this.tick.bind(this)); this.shown = 0; }
  close() { cancelAnimationFrame(this.raf); this.raf = 0; }
  icon(name, col, dim) { const cv = canvas(32, 32); cv.className = 'ico'; cv.setAttribute('aria-hidden', 'true'); if (!paint(cv, name, col, dim)) this.wait.push([cv, name, col, dim]); return cv; }
  tick(ms) {
    if (!this.raf) return; this.raf = requestAnimationFrame(this.tick); if (ms - this.shown < 66) return; this.shown = ms; if (this.wait.length && sheet()) this.wait = this.wait.filter(w => !paint(...w));
    const cv = this.doll, h = this.app.stage && this.app.stage.hero; if (!cv || !cv.isConnected || !h) return; const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
    drawFigure(c, { dress: h.dress, base: 'stand', face: 1, y: 100 }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : ms / 1000, 52, 100); c.setTransform(1, 0, 0, 1, 0, 0);
  }
  pick(id) { this.sel = this.sel === id ? null : id; this.draw(); const b = [...document.querySelectorAll('#body [data-id]')].find(b => b.dataset.id === id); b && b.focus({ preventScroll: true }); }
  cell(id, x, label) {
    const n = x.n > 1 ? x.n : 0; return el('button', { type: 'button', class: 'cell ' + (x.cat || ''), 'data-id': id, 'aria-pressed': String(this.sel === id), 'aria-label': `${label ? label + '：' : ''}${x.name}${n ? `，${n}${x.unit || '件'}` : ''}`, title: x.name, onclick: () => this.pick(id) }, this.icon(...iconOf(x)), n ? el('i', {}, n > 9999 ? Math.floor(n / 1e4) + '万' : String(n)) : null);
  }
  slot([k, cn], on) {
    const l = on.filter(x => x.slot === k); return el('div', { class: 'slot' }, l.length ? this.cell('w:' + k, { ...l[0], n: l.length }, cn) : el('div', { class: 'cell none', role: 'img', 'aria-label': cn + '：空' }, this.icon(EMPTY[k], null, true)), el('span', {}, cn));
  }
  draw() {
    const { equip: q, hero: h = {} } = this.app.s; this.wait = []; if (!q || !q.known) { this.doll = null; return this.put(el('p', { class: 'note' }, FRIEND ? '在游戏里输入 i 后会显示穿戴和包裹。' : '还没读到行囊，下次查看物品后会显示。')); }
    const on = [...(q.weapon ? [{ ...q.weapon, slot: 'weapon' }] : []), ...(q.worn || [])], bag = q.bag || [], shown = this.cat === 'all' ? bag : bag.filter(x => (x.cat || 'misc') === this.cat);
    const got = !this.sel ? [] : this.sel.startsWith('w:') ? on.filter(x => 'w:' + x.slot === this.sel) : bag.filter(x => 'b:' + x.name === this.sel); if (this.sel && !got.length) this.sel = null;
    if (!this.doll) { this.doll = canvas(104, 112); this.doll.id = 'doll'; } this.doll.setAttribute('role', 'img'); this.doll.setAttribute('aria-label', `${h.name || '角色'}，${on.map(x => x.name).join('、') || '没有穿戴'}`);
    const stat = [['攻击', h.attack], ['防御', h.defense], ['护甲', h.armor]].filter(x => x[1] != null), dmg = q.weapon && h.weaponDamage > 0 ? h.weaponDamage : null;
    this.put(el('div', { class: 'gear' },
      el('section', { class: 'wear', 'aria-label': '穿在身上的' }, el('div', { class: 'side' }, ...LEFT.map(s => this.slot(s, on))), el('div', { class: 'body' }, this.doll, el('p', {}, ...stat.map(([k, v]) => el('span', {}, `${k} `, el('b', {}, num(v)))))), el('div', { class: 'side' }, ...RIGHT.map(s => this.slot(s, on)))),
      el('section', { class: 'pack', 'aria-label': '包裹' }, el('div', { class: 'cats' }, ...CATS.map(([k, cn]) => { const n = k === 'all' ? bag.length : bag.filter(x => (x.cat || 'misc') === k).length; return el('button', { type: 'button', 'aria-pressed': String(this.cat === k), onclick: e => { const i = [...e.currentTarget.parentNode.children].indexOf(e.currentTarget); this.cat = k; if (this.sel && this.sel[0] === 'b') this.sel = null; this.draw(); $('.cats').children[i].focus({ preventScroll: true }); } }, cn, el('small', {}, String(n))); })),
        el('div', { class: 'grid' }, ...shown.map(x => this.cell('b:' + x.name, x)), ...Array.from({ length: Math.max(0, 18 - shown.length) }, () => el('div', { class: 'cell none', 'aria-hidden': 'true' }))),
        shown.length ? null : el('p', { class: 'note' }, this.cat === 'all' ? '包裹是空的。' : `没有${CAT[this.cat]}。`),
        q.load ? el('div', { class: 'load' }, el('span', {}, `负重 ${q.load.text}`), el('span', {}, q.load.pct + '%'), el('em', {}, el('u', { style: `width:${Math.min(100, q.load.pct)}%` }))) : null),
      el('section', { class: 'info', role: 'status' }, got.length ? got.map(x => this.detail(x, q, x.slot === 'weapon' ? dmg : null)) : el('p', { class: 'note' }, '点一件看说明。'))));
  }
  detail(x, q, dmg) {
    const s = slotOf(x), worn = this.sel[0] === 'w', cat = CAT[x.cat] || (worn ? s === 'weapon' ? '兵器' : '防具' : '杂物'), part = s === 'weapon' ? KIND[x.kind] : (SLOTS.find(l => l[0] === s) || [])[1], rows = (q.stats || {})[x.name] || [], by = new Map(); for (const [p, k, v] of rows) by.set(p, [...(by.get(p) || []), [k, v]]);
    return el('div', { class: 'item' }, this.icon(...iconOf(x)), el('h3', {}, x.name), el('p', { class: 'note' }, [cat, part, worn ? (s === 'weapon' ? '拿在手里' : '穿在身上') : `${x.n || 1}${x.unit || '件'}`].filter(Boolean).join(' · ')),
      dmg ? el('p', {}, `当前兵器伤害 ${num(dmg)}`) : null, ...[...by].map(([p, l]) => el('div', {}, p ? el('h4', {}, p) : null, el('dl', {}, ...l.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))))))); 
  }
}
