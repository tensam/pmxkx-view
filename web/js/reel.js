// 比武录像的走带：到了哪一刻、该演哪几件事、拖到半路时场上是什么样。不碰网页。
export const START = { room: { id: 991, name: '论剑台', type: 'cliff', style: 'mountain', exits: [] }, people: [], posture: 'stand' };
export class Reel {
  constructor(duel) { this.d = duel; this.end = Math.max(1000, duel.secs * 1000, ...duel.ev.slice(-1).map(e => e[0] + 1500)); this.seek(0); }
  // 从头数到 t：血量、兵器、打出多少都算出来，招式不重演
  seek(t) { this.t = Math.max(0, Math.min(this.end, t)); this.i = 0; this.on = { me: side(this.d.a), enemy: side(this.d.b) }; this.over = null; while (this.i < this.d.ev.length && this.d.ev[this.i][0] <= this.t) this.count(this.d.ev[this.i++]); return this; }
  // 往前走 ms，→ 这一段里发生的
  step(ms) { this.t = Math.min(this.end, this.t + ms); const out = []; while (this.i < this.d.ev.length && this.d.ev[this.i][0] <= this.t) { const e = this.d.ev[this.i++]; this.count(e); out.push(e); } return out; }
  get done() { return this.t >= this.end; }
  count([at, type, d]) {
    const { me, enemy } = this.on;
    if (type === 'me.cond' || type === 'foe.cond') { const p = type === 'me.cond' ? me : enemy; if (d.tier != null) { p.tier = d.tier; p.tierText = d.tierText; } if (d.qi) p.qi = d.qi; }
    else if (type === 'combat.condition') { enemy.tier = d.tier; enemy.tierText = d.tierText; }
    else if (type === 'combat.damage') (d.on === 'me' ? enemy : me).dealt += d.amount || 0;
    else if (type === 'arm') Object.assign(d.on === 'me' ? me : enemy, { weapon: d.name ? { name: d.name, kind: d.kind } : null, bare: !d.name });
    else if (type === 'effect') { const p = d.on === 'me' ? me : enemy; p.marks = p.marks.filter(m => m.name !== d.name); if (d.phase === 'on' && d.secs) p.marks.push({ ...d, till: at + d.secs * 1000 }); }
    else if (type === 'say') this.said = { ...d, at };
    else if (type === 'over') this.over = d;
  }
  // 给画面用的整场快照
  shot() {
    const { a, b, hour } = this.d, { me, enemy } = this.on;
    return { ...START, hero: a, equip: { known: true, weapon: me.weapon, worn: [] }, time: hour == null ? null : { minutes: hour, rate: 1 }, sky: { phase: 'day' }, combat: this.over ? null : { enemy: { ...b, weapon: enemy.weapon } }, people: [{ ...b, weapon: enemy.weapon }],
      effects: this.over ? [] : [me, enemy].flatMap(p => p.marks.filter(m => m.till > this.t).map(m => ({ on: m.on, id: m.id, name: m.name, phase: 'on', secs: (m.till - this.t) / 1000 }))) };
  }
}
const side = p => ({ weapon: p.weapon || null, bare: false, tier: null, tierText: '', qi: null, dealt: 0, marks: [] });
// 血条画多长：有数字照数字，没有就照伤势那 9 档；都没有是 null
export const left = p => p.qi && p.qi[1] > 0 ? Math.max(0, Math.min(1, p.qi[0] / p.qi[1])) : p.tier != null ? p.tier / 9 : null;
export const clockOf = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const nameOf = p => (p && p.name) || '没认出的人';
export function resultOf(d) { if (d.off) return `${nameOf(d[d.off])}断线，没打完`; return d.win === 'draw' ? '平手' : d.win ? `${nameOf(d[d.win])}胜` : '没看清胜负'; }
export const notes = d => [d.late && '从中途开始录', d.est && '每招的时间是估的'].filter(Boolean);
