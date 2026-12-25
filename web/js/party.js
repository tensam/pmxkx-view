// “组队中”：内网界面和观战版共用。只画收到的队伍，点开不向游戏发任何命令。
import { $, el } from './dom.js';
export const teamed = s => !!(s && s.party && s.party.mates.length > 1);

// 李四组队阶段：今天第几单、下一件做什么。两单李四之间会插做得完的小任务
export function stageLine(p) {
  if (!teamed({ party: p }) || !p.tt) return null; const { nth, next } = p.tt, on = p.round && p.round.now;
  return el('p', { class: 'stage' }, `组队阶段，今天第 ${nth} 单李四${on ? '，正在做。' : next.id === 'mission_ttask' ? '，这就去找他。' : `。去之前先做${next.name}。`}`);
}

// 人物框里的按钮：不在队伍里就不出现
let last = '';
export function partyTag(s) {
  const n = $('#party'), p = teamed(s) ? s.party : null, r = p && p.round, who = p ? p.mates.filter(m => !m.me).map(m => m.name) : [];
  const t = p ? `${who.length > 1 ? `${who[0]}等 ${who.length} 人` : who[0]}${r && r.now ? ` 第${r.done + 1}个` : ''}` : ''; if (t === last) return; last = t;
  n.hidden = !p; n.replaceChildren(el('b', {}, '组队中'), el('span', {}, t)); n.setAttribute('aria-label', `组队中，${t}，点开看队友`);
}

const where = m => m.place ? [m.place.area, m.place.name].filter(Boolean).join('·') : '还没认出来';
const doing = m => [m.job ? m.job.name + (m.job.target ? `，要找${m.job.target}` : '') : '', m.foe ? `正和${m.foe}交手` : ''].filter(Boolean).join('，') || '歇着';
/** can(m) 说这个人能不能切过去看，pick(m) 切过去。 */
export function partyView(p, can, pick) {
  if (!p || p.mates.length < 2) return [el('p', { class: 'note' }, '现在不在队伍里。')];
  const r = p.round, row = (k, v) => el('span', {}, el('i', {}, k), v), known = m => typeof m.online === 'boolean';
  const face = m => [el('b', {}, m.name, m.lead ? el('em', {}, '队长') : null), el('u', { class: known(m) ? m.online ? 'on' : 'off' : '' }, known(m) ? m.online ? '在线' : '离线' : '不知道在不在线'),
    ...known(m) ? m.online ? [row('在哪', where(m)), row('在做', doing(m))] : [row('在哪', '离线了，不知道')] : [row('在哪', '不知道'), row('在做', '不知道')]];
  return [r ? el('p', { class: 'round' }, el('b', {}, r.now ? `正在做第 ${r.done + 1} 个` : `做成了 ${r.done} 个`), r.done >= r.of ? `李四的任务，这一轮 ${r.of} 个都做成了。` : `李四的任务一轮 ${r.of} 个，这一轮已经做成 ${r.done} 个。`) : null, stageLine(p),
    el('ul', { class: 'mates' }, ...p.mates.map(m => el('li', {}, !m.me && can(m) ? el('button', { type: 'button', onclick: () => pick(m) }, ...face(m), el('s', {}, '看 TA')) : el('div', {}, ...face(m), m.me ? el('s', {}, '正在看') : null)))),
    p.mates.some(m => !m.lead) && !p.mates.some(m => m.lead) ? el('p', { class: 'note' }, '谁是队长还不清楚。') : null,
    p.mates.some(m => !known(m)) ? el('p', { class: 'note' }, '写着不知道的，是不在这份名单里的人。') : null];
}
