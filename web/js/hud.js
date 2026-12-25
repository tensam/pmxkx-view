// 场景上的常驻信息。每一项只在值变了时才改页面。
import { $, el, num } from './dom.js';
import { mini, ready } from './map.js';
import { partyTag } from './party.js';
import { FRIEND } from './kit.js';
const last = {}, same = (k, v) => { const s = JSON.stringify(v ?? null); if (last[k] === s) return true; last[k] = s; return false; };
export const forget = () => { for (const k in last) delete last[k]; };
const SHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'], KE = ['', '一', '二', '三', '四', '五', '六', '七'];
const STATE = { offline: '未连接', connecting: '正在连接', login: '正在登录', online: '在线', already_online: '该角色已在别处在线，没有顶替', login_failed: '登录没有成功，已停下', locked: '登录失败两次，已锁住不再尝试' };
const MODE = {};
export const modeText = c => FRIEND ? c.state === 'online' ? '在线' : '已断开' : c.state === 'online' ? MODE[c.mode] || c.mode : STATE[c.state] || c.state;

const bars = [['qi', '气血', '#b5382a'], ['jing', '精神', '#2f7f95'], ['neili', '内力', '#a47e2c']];
function vitals(v) {
  if (same('vitals', v)) return; const box = $('#bars');
  if (!box.children.length) for (const [k, n, c] of bars) { const b = el('div', { class: 'bar', id: 'b-' + k }, el('span', {}, n), el('i', {}, el('u'), el('em'))); b.style.setProperty('--c', c); box.append(b); }
  for (const [k] of bars) { const x = v && v[k], b = $('#b-' + k), p = x && x.max ? Math.min(1, x.cur / x.max) : 0; b.querySelector('u').style.transform = `scaleX(${p})`; b.querySelector('em').textContent = x && x.cur != null ? `${num(x.cur)} / ${num(x.max)}` : FRIEND ? '输入 hp 后显示' : '未知'; b.classList.toggle('low', !!x && x.max > 0 && p < .4 && k !== 'neili'); }
  const f = x => x && x.cur != null ? num(x.cur) : '未知'; $('#small').textContent = v && !(FRIEND && !v.pot && !v.food) ? `随身潜能 ${f(v.pot)}　食物 ${f(v.food)}　饮水 ${f(v.water)}` : '';
}
// 站着等的时候说清在等什么、等了多久；一分钟内按十秒跳，免得老在重画
export const waiting = (s, now = Date.now() / 1000) => {
  const w = s.mission && s.mission.wait; if (!w || !w.text || s.combat && s.combat.enemy) return '';
  const n = Math.max(0, now - w.since), left = w.until ? Math.ceil((w.until - now) / 60) : 0;
  return `${w.text}，已等 ${n < 60 ? Math.floor(n / 10) * 10 + ' 秒' : Math.floor(n / 60) + ' 分钟'}${left > 0 ? `，还剩约 ${left} 分钟` : ''}`;
};

function tips(s) {
  const h = s.hero || {}, on = s.conn && s.conn.state === 'online', need = [!h.sect && !h.level && 'score', !(s.vitals && s.vitals.qi) && 'hp', !(s.equip && s.equip.known) && 'i', !Object.keys(s.skills || {}).length && 'skills', !s.time && 'time'].filter(Boolean);
  if (same('task', [on, need])) return; const t = $('#task'); t.hidden = on && !need.length;
  t.replaceChildren(el('p', { class: on ? '' : 'wait' }, !on ? '客户端已断开，画面停在断开前。重新连上会接着显示。' : `在游戏里输入 ${need.join('、')} 后会显示更多。`));
}
function task(s) {
  if (FRIEND) return tips(s);
  const m = s.mission, c = s.conn, w = c.state === 'online' ? waiting(s) : ''; if (same('task', [m, w, c.mode, c.state, s.room && s.room.id])) return; const t = $('#task'); t.replaceChildren();
  if (!m || !m.id) return void t.append(el('p', {}, c.state === 'online' ? '眼下没有任务' : '不在线'));
  // limit 是“满额奖励”的次数，不是做不了；超过以后照样能做，只是奖励大减
  const done = !m.limit ? '' : m.done > m.limit ? `今日 ${m.done} 次，已过满额 ${m.limit} 次` : `今日 ${m.done} / ${m.limit} 次`;

  const job = /^(mission_|tiaozhan)/.test(m.id), p = job && m.place, here = p && s.room && s.room.id === p.id;
  t.append(el('b', {}, m.name || m.id), job ? done : '', el('p', {}, [job && m.target && `目标：${m.target}`, p && (here ? '已到目的地' : `目的地：${p.area || ''}${p.name || ''}`), job && m.double && '双倍奖励中'].filter(Boolean).join('　')));
  if (w) t.append(el('p', { class: 'wait' }, w));
}
function foe(c) {
  if (same('foe', c && [c.enemy, c.dealt, c.taken])) return; const f = $('#foe'); f.hidden = !(c && c.enemy); if (f.hidden) return;
  // 游戏只给伤势描述：10 档，9 最好，0 是昏迷边缘
  const e = c.enemy, n = 9, left = e.tier;
  f.replaceChildren(el('b', {}, e.name || '对手'), left == null ? '' : el('ol', { 'aria-hidden': 'true' }, ...Array.from({ length: n }, (_, i) => el('li', { class: i < left ? 'on' : '' }))), el('span', {}, e.tierText || '伤势未知'), el('br'), el('span', {}, `${c.dealt ? `打出 ${num(c.dealt)}` : '看不出伤害'}${c.taken ? `，挨了 ${num(c.taken)}` : ''}`));
}
function when(s, min) {
  const m = min == null ? null : Math.floor(min), t = s.time || {}, w = s.sky && s.sky.weatherText;
  let x = FRIEND ? '输入 time 后显示时辰' : '时辰未知'; if (m != null && t.minutes != null) { const q = (m + 60) % 1440, i = Math.floor(q / 120), k = Math.floor(q % 120 / 15); x = SHI[i] + '时' + (KE[k] ? KE[k] + '刻' : '初'); }
  else if (s.sky && s.sky.phase) x = { night: '夜里', dawn: '清晨', day: '白天', dusk: '黄昏' }[s.sky.phase];
  x += w ? `　${w}` : ''; if (!same('when', x)) $('#when').textContent = x;
}
export function feed(log) {
  const l = (log || []).slice(-5); if (same('feed', l)) return; $('#feed').replaceChildren(...l.map(e => el('li', { class: e.kind }, e.text)));
}
export function render(s, x) {
  const h = s.hero || {}; if (!same('hero', [h.name, h.title, h.sect, h.level])) { $('#who b').textContent = h.name || (FRIEND ? '无名侠客' : '还没认出名字'); $('#who span').textContent = [h.level && `${h.level} 级`, h.sect, h.title].filter(Boolean).join('　'); }
  vitals(s.vitals); task(s); partyTag(s); foe(s.combat); when(s, x.minutes); feed(s.log);
  const r = s.room || {}; if (!same('room', [r.id, r.name, r.areaName])) { $('#where b').textContent = r.name || (FRIEND ? '输入 look 后显示' : '位置未知'); $('#where span').textContent = r.areaName || ''; }
  if (!FRIEND && !same('mini', [r.id, ready(), x.size])) mini($('#mini canvas'), r.id, x.trail);
}
export function control(c, linked, act) {
  if (FRIEND) return;
}
