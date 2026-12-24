// 卷轴面板：地图、行囊、武功、策略、队伍、原文。
import { $, el, api, num, clock } from './dom.js';
import { BigMap, ready, areas } from './map.js';
import { modeText } from './hud.js';
import { Bag } from './bag.js';
import { FRIEND } from './kit.js';
export const TABS = [['map', '地图'], ['bag', '装备'], ['skill', '武功'], ['raw', '原文']].filter(t => !FRIEND || ['bag', 'skill', 'raw'].includes(t[0]));
export class Panels {
  constructor(app) { this.app = app; this.open = null; $('#tabs').append(...TABS.map(([k, n]) => el('button', { type: 'button', 'aria-pressed': 'false', 'data-k': k, onclick: () => this.toggle(k) }, n))); $('#shut').onclick = () => this.close(); addEventListener('keydown', e => { if (e.key === 'Escape' && this.open) this.close(); }); }
  toggle(k) { this.open === k ? this.close() : this.show(k); }
  close(quiet) { const k = this.open; if (!k) return; if (this.big) { this.big.close(); this.big = null; } if (this.gear) { this.gear.close(); this.gear = null; } if (k === 'raw') this.app.raw(false); this.open = null; this.sig = null; $('#scroll').hidden = true; $('#body').replaceChildren(); this.mark(); if (!quiet) { const b = $(`#tabs [data-k=${k}]`); b && b.focus({ preventScroll: true }); } }
  mark() { for (const b of $('#tabs').children) b.setAttribute('aria-pressed', String(b.dataset.k === this.open)); }
  show(k) {
    if (this.open) this.close(true); this.open = k; this.mark(); const s = $('#scroll'); s.classList.toggle('wide', k === 'map' || k === 'team' || k === 'bag'); s.classList.toggle('roomy', k === 'bag'); s.hidden = false; $('#scrollTitle').textContent = TABS.find(t => t[0] === k)[1]; $('#body').scrollTop = 0; this[k](); $('#shut').focus({ preventScroll: true });
  }
  update(type) {
    if (this.open === 'map' && type === 'room') this.big && this.big.move();
    else if (this.open === 'bag' && ['equip', 'hero', 'snapshot'].includes(type)) this.bag();
    else if (this.open === 'skill' && ['skill', 'realm', 'snapshot'].includes(type)) this.skill();
  }
  put(...k) { const b = $('#body'), y = b.scrollTop; b.replaceChildren(...k.flat().filter(Boolean)); b.scrollTop = y; }

  map() {
    if (!ready()) return this.put(el('p', { class: 'note' }, '地图还在载入，稍等再打开。')); const cv = el('canvas', { id: 'big', tabindex: '0', 'aria-label': '可拖动和缩放的地图' }), title = el('b'), sel = el('select', { 'aria-label': '看别的区域' }, ...areas().map(a => el('option', { value: String(a.i) }, `${a.name}（${a.n}）`)));
    const btn = (t, f) => el('button', { type: 'button', class: 'act', onclick: f }, t);
    this.put(el('div', { class: 'seg' }, btn('我在哪', () => this.big.home()), btn('世界', () => this.big.showWorld()), sel, btn('放大', () => this.big.zoom(1.35)), btn('缩小', () => this.big.zoom(1 / 1.35))), cv, el('p', { class: 'note' }, '红点是你，红线是刚走过的路。房间按出口方向排，个别地方会挤在一起。'));
    this.big = new BigMap(cv, () => this.app.pos()); this.big.onarea = () => { if (this.big && this.big.area >= 0) sel.value = String(this.big.area); }; this.big.onarea(); sel.onchange = () => this.big.showArea(+sel.value);
  }
  bag() { this.gear ||= new Bag(this.app, (...k) => this.put(...k)); this.gear.draw(); }
  skill() {
    const { skills = {}, enabled = {}, realm, hero: h = {}, vitals: v } = this.app.s, SL = { force: '内功', dodge: '闪躲', move: '轻功', parry: '招架', sword: '剑法', blade: '刀法', finger: '指法', strike: '掌法', claw: '爪法', hand: '手法', cuff: '拳法', leg: '腿法', staff: '杖法', whip: '鞭法', hammer: '锤法', throwing: '暗器', spear: '枪法', stick: '棒法' };
    const l = Object.entries(skills || {}).sort((a, b) => b[1].level - a[1].level), e = Object.entries(enabled || {});
    this.put(e.length ? [el('h3', {}, '正在使用'), el('table', {}, ...e.map(([k, x]) => el('tr', {}, el('th', { scope: 'row' }, SL[k] || k), el('td', {}, x.name), el('td', { class: 'n' }, x.level != null ? `有效 ${num(x.level)}` : ''))))] : null,
      el('h3', {}, '所学武功'), l.length ? el('table', {}, ...l.map(([, x]) => el('tr', {}, el('td', {}, x.name), el('td', {}, x.desc || ''), el('td', { class: 'n' }, String(x.level))))) : el('p', { class: 'note' }, FRIEND ? '在游戏里输入 skills 后会显示。' : '还没读到武功。'),
      el('h3', {}, '修为'), FRIEND && !h.master && !(v && v.exp || h.exp) ? el('p', { class: 'note' }, '在游戏里输入 score 或 hp 后会显示。') : el('p', {}, `经验 ${num(v && v.exp || h.exp)}　师承 ${h.master || '未知'}`), realm && realm.current ? [el('p', {}, `境界：${realm.current}`), el('table', {}, ...(realm.needs || []).map(n => el('tr', {}, el('td', {}, n.name), el('td', {}, n.need || ''), el('td', { class: 'n' }, n.done ? '已达成' : '未达成')))), el('p', { class: 'note' }, FRIEND ? '这里只显示进度。' : '这里只显示进度。角色不会自动提升境界。')] : null);
  }
  raw() { this.put(el('p', { class: 'note' }, '游戏发来的原文。只能看，不能输入；你自己输入的命令不会记在这里。'), el('div', { id: 'raw', tabindex: '0' })); this.app.raw(true); }
  rawAdd(list, reset) { const r = $('#raw'); if (!r) return; if (reset) r.replaceChildren(); const end = r.scrollHeight - r.scrollTop - r.clientHeight < 40; r.append(...list.map(e => el('div', { class: e.by }, (e.by === 'game' ? '' : '› ') + String(e.s).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')))); while (r.childElementCount > 400) r.firstChild.remove(); if (end || reset) r.scrollTop = r.scrollHeight; }

}
