
import { $, el, api, num, clock } from './dom.js';
import { back } from './drawer.js';
import { BigMap, ready, areas } from './map.js';
import { Mazes, mazeHere } from './maze.js';
import { modeText } from './hud.js';
import { Bag } from './bag.js';
import { artsView, cardView } from './sheet.js';
import { FRIEND } from './kit.js';
import { partyView } from './party.js';
export const TABS = [['map', '地图'], ['bag', '装备'], ['skill', '武功'], ['card', '人物'], ['raw', '原文']].filter(t => FRIEND ? ['bag', 'skill', 'card', 'raw'].includes(t[0]) : t[0] !== 'raw');
// 晚上九点后去公共频道喊人组队：开关和今晚的战绩
export function shoutLine(x) {
  const now = { wait: '等手上这件做完', pack: '正要去喊', walk: '正要去喊', ask: '正要去喊', call: '喊过了，等人来邀', join: '正在进队', way: `跟着${x.with}`, team: `跟着${x.with}，等单子`, hunt: `跟着${x.with}打架`, won: `跟着${x.with}`, heal: '回来养伤' }[x.ph];
  const did = x.calls ? `今晚喊了 ${x.calls} 回，${x.by.length ? `${[...new Set(x.by)].join('、')}来邀，做成 ${x.jobs} 单` : '还没人来邀'}` : '今晚还没喊过';
  return !x.on ? '不去喊' : now ? `${now}。${did}` : did;
}
export function shoutView(members, flip) {
  const list = members.filter(m => m.shout); if (!list.length) return [];
  return [el('h3', {}, '夜里喊人组队'), el('p', { class: 'note' }, '晚上九点到凌晨一点，手上没事就去武庙西北的巫师会客室，在闲聊里喊人带着做李四任务。十分钟最多喊一回，没人应就回去做自己的。'),
    el('table', { class: 'shout' }, ...list.map(m => el('tr', {}, el('td', {}, el('b', {}, m.name || m.id)), el('td', {}, shoutLine(m.shout)), el('td', {}, el('button', { type: 'button', class: 'act' + (m.shout.on ? ' red' : ''), disabled: !m.linked, 'aria-label': `${m.shout.on ? '不让' : '让'}${m.name || m.id}去喊人`, onclick: e => flip(m, !m.shout.on, e.currentTarget) }, m.shout.on ? '别喊了' : '去喊')))))];
}

export class Panels {
  constructor(app) { this.app = app; this.open = null; $('#tabs').append(...TABS.map(([k, n]) => el('button', { type: 'button', 'aria-pressed': 'false', 'data-k': k, onclick: () => this.toggle(k) }, n))); if (!FRIEND) $('#tabs').append(el('button', { type: 'button', onclick: () => { location.href = 'film.html'; } }, '比武录像')); $('#shut').onclick = () => this.close(); addEventListener('keydown', e => { if (e.key === 'Escape' && this.open) this.close(); });
  }
  toggle(k) { this.open === k ? this.close() : this.show(k); }
  close(quiet) { const k = this.open; if (!k) return; if (this.big) { this.big.close(); this.big = null; } if (this.maze) { this.maze.close(); this.maze = null; } if (this.gear) { this.gear.close(); this.gear = null; } if (k === 'raw') this.app.raw(false); this.open = null; this.sig = null; $('#scroll').hidden = true; $('#body').replaceChildren(); this.mark(); if (!quiet) { const b = $(k === 'party' ? '#party' : `#tabs [data-k=${k}]`); back(b); } }
  mark() { for (const b of $('#tabs').querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k === this.open)); }
  show(k) {
    if (this.open) this.close(true); this.open = k; this.mark(); const s = $('#scroll'); s.classList.toggle('wide', k === 'map' || k === 'team' || k === 'bag' || k === 'robot' || k === 'skill' || k === 'card' || k === 'today' || k === 'folk' || k === 'party'); s.classList.toggle('roomy', k === 'bag' || k === 'robot'); s.hidden = false; $('#scrollTitle').textContent = k === 'party' ? '组队中' : TABS.find(t => t[0] === k)[1]; $('#body').scrollTop = 0; this[k](); $('#shut').focus({ preventScroll: true });
  }
  update(type) {
    if (this.open === 'map' && this.maze) ['maze', 'snapshot'].includes(type) && this.maze.update();
    else if (this.open === 'map' && type === 'room') this.big && this.big.move();
    else if (this.open === 'bag' && ['equip', 'cards', 'hero', 'snapshot'].includes(type)) this.bag();
    else if (this.open === 'skill' && ['sheet', 'realm', 'snapshot'].includes(type)) this.skill();
    else if (this.open === 'card' && ['sheet', 'snapshot'].includes(type)) this.card();
    else if (this.open === 'today' && ['today', 'mission', 'snapshot'].includes(type)) this.today();
    else if (this.open === 'party' && ['party', 'snapshot'].includes(type)) this.party();
  }
  put(...k) { const b = $('#body'), y = b.scrollTop; b.replaceChildren(...k.flat().filter(Boolean)); b.scrollTop = y; }

  map(maze = !!mazeHere(this.app.s)) {
    if (this.big) { this.big.close(); this.big = null; } if (this.maze) { this.maze.close(); this.maze = null; }
    if (maze) { this.maze = new Mazes((...k) => this.put(...k), () => this.app.s || {}, () => el('div', { class: 'seg' }, el('button', { type: 'button', class: 'act', onclick: () => this.map(false) }, '看外面的地图')), q => api('/mazes' + q)); return; }
    if (!ready()) return this.put(el('p', { class: 'note' }, '地图还在载入，稍等再打开。')); const cv = el('canvas', { id: 'big', tabindex: '0', 'aria-label': '可拖动和缩放的地图' }), title = el('b'), sel = el('select', { 'aria-label': '看别的区域' }, ...areas().map(a => el('option', { value: String(a.i) }, `${a.name}（${a.n}）`)));
    const btn = (t, f) => el('button', { type: 'button', class: 'act', onclick: f }, t);
    this.put(el('div', { class: 'seg' }, btn('我在哪', () => this.big.home()), btn('世界', () => this.big.showWorld()), sel, btn('放大', () => this.big.zoom(1.35)), btn('缩小', () => this.big.zoom(1 / 1.35)), btn('迷宫', () => this.map(true))), cv, el('p', { class: 'note' }, '红点是你，红线是刚走过的路。房间按出口方向排，个别地方会挤在一起。'));
    this.big = new BigMap(cv, () => this.app.pos()); this.big.onarea = () => { if (this.big && this.big.area >= 0) sel.value = String(this.big.area); }; this.big.onarea(); sel.onchange = () => this.big.showArea(+sel.value);
  }
  bag() { this.gear ||= new Bag(this.app, (...k) => this.put(...k)); this.gear.draw(); }
  skill() {
    const { sheet, realm, hero: h = {}, vitals: v } = this.app.s;
    this.put(FRIEND && !(sheet && sheet.skills) ? el('p', { class: 'note' }, '在游戏里输入 skills、enable、score 后会显示。') : null, ...artsView(sheet, [el('h3', {}, '修为'), el('p', {}, `经验 ${num(v && v.exp || h.exp)}　师承 ${h.master || '未知'}`), ...realm && realm.current ? [el('p', {}, `境界：${realm.current}`), el('table', {}, ...(realm.needs || []).map(n => el('tr', {}, el('td', {}, n.name), el('td', {}, String(n.need || '')), el('td', { class: 'n' }, n.done ? '已达成' : '未达成')))), el('p', { class: 'note' }, FRIEND ? '这里只显示进度。' : '这里只显示进度。角色不会自动提升境界。')] : []]));
  }
  card() { const { sheet } = this.app.s; this.put(FRIEND && !(sheet && sheet.score) ? el('p', { class: 'note' }, '在游戏里输入 score、score2 后会显示。') : null, ...cardView(sheet)); }
  raw() { this.put(el('p', { class: 'note' }, '游戏发来的原文。只能看，不能输入；你自己输入的命令不会记在这里。'), el('div', { id: 'raw', tabindex: '0' })); this.app.raw(true); }
  rawAdd(list, reset) { const r = $('#raw'); if (!r) return; if (reset) r.replaceChildren(); const end = r.scrollHeight - r.scrollTop - r.clientHeight < 40; r.append(...list.map(e => el('div', { class: e.by }, (e.by === 'game' ? '' : '› ') + String(e.s).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')))); while (r.childElementCount > 400) r.firstChild.remove(); if (end || reset) r.scrollTop = r.scrollHeight; }

}
