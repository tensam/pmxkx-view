// 人物框里的任务，内网界面和观战版共用。分三种：正在做某单；手里有单子，人在疗伤、整理或等时间；真的没有单子。
import { el } from './dom.js';

// 站着等的时候说清在等什么、等了多久；一分钟内按十秒跳，免得老在重画
export const waiting = (s, now = Date.now() / 1000) => {
  const w = s.mission && s.mission.wait; if (!w || !w.text || s.combat && s.combat.enemy) return '';
  const n = Math.max(0, now - w.since), left = w.until ? Math.ceil((w.until - now) / 60) : 0;
  return `${w.text}，已等 ${n < 60 ? Math.floor(n / 10) * 10 + ' 秒' : Math.floor(n / 60) + ' 分钟'}${left > 0 ? `，还剩约 ${left} 分钟` : ''}`;
};

// 这些才是一单一单的差事，别的（疗伤、整理、学艺……）都是两单之间在忙的
const JOB = /^(mission_|tiaozhan|maze|jump_tower|xkd_)/;

// 该写什么：head 在做的事，done 今日次数，goal 目标和去处，hand 手里的单子，wait 在等什么
export function jobOf(s, online, now) {
  if (!online) return { idle: '不在线' };
  if (s.maze) { const z = s.maze; return { head: '下迷宫', done: z.grade ? `${z.name} ${z.grade} 级` : z.name, goal: [z.floor && `第 ${z.floor} 层`, z.steps ? `走了 ${z.steps} 步` : '', z.kills ? `打了 ${z.kills} 个` : ''].filter(Boolean).join('　'), wait: waiting(s, now) }; }      // 人在迷宫里，手里那张单子先放着
  const m = s.mission && s.mission.id ? s.mission : null, w = waiting(s, now), job = m && JOB.test(m.id);
  const l = s.today && s.today.open || [];
  if (job) {
    // limit 是“满额奖励”的次数，不是做不了；超过以后照样能做，只是奖励大减
    const done = !m.limit ? '' : m.done > m.limit ? `今日 ${m.done} 次，已过满额 ${m.limit} 次` : `今日 ${m.done} / ${m.limit} 次`;
    // place 要走去的地方，不是脚下
    const p = m.place, here = p && s.room && s.room.id === p.id, own = l.find(o => o.id === m.id) || {}, who = m.target || own.target;      // 有的任务游戏没写成一句认得的话，目标看手里那张单子
    return { head: m.name || '忙别的事', done, goal: [who && `目标：${who}`, p ? here ? '已到目的地' : `目的地：${p.area || ''}${p.name || ''}` : own.place && `目的地：${own.place.replace('·', '')}`, m.double && '双倍奖励中'].filter(Boolean).join('　'), wait: w };
  }
  const o = l[0];
  const hand = o ? `手里的单子：${[o.name, o.target].filter(Boolean).join(' ')}${o.place ? `（${o.place}）` : ''}${l.length > 1 ? `，另有 ${l.length - 1} 单` : ''}` : '';
  if (m) return { head: m.name || '忙别的事', hand: hand || (s.today ? '手里没有单子' : ''), wait: w };
  return hand ? { head: '歇一会儿', hand, wait: w } : { idle: '歇着，还没接任务' };
}

export const jobView = j => j.idle ? [el('p', {}, j.idle)] : [el('b', {}, j.head), j.done || '', el('p', {}, j.goal || j.hand || ''), j.wait ? el('p', { class: 'wait' }, j.wait) : ''];
