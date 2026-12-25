// 出招排队。只算账，不碰画面，测试见 tests/web/test_stage.mjs。
// 规矩：来得太快时普通招并成一拍，绝招一个都不丢。
import { PACE, effectOf } from './effects.js';

export class Queue {
  constructor(limit = PACE.queue) { this.q = []; this.limit = limit; }
  get length() { return this.q.length; }
  get ults() { return this.q.reduce((n, b) => n + (b.ult ? 1 : 0), 0); }
  get last() { return this.q[this.q.length - 1]; }
  push(b) { b.hits ||= []; this.q.push(b); while (this.q.length > this.limit && this.squeeze()); return b; }
  // 找挨着的、同一个人的两拍普通招并起来；没有挨着的就丢最早的普通招；全是绝招就都留着
  squeeze() {
    const q = this.q, plain = b => !b.ult;
    for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i]; if (plain(a) && plain(b) && a.by === b.by && a.foe === b.foe) { b.hits = [...a.hits, ...b.hits]; b.n = (a.n || 1) + (b.n || 1); b.at = a.at; if (a.auto && !b.auto) for (const k of ['auto', 'name', 'art', 'style', 'kind']) b[k] = a[k]; q.splice(i - 1, 1); return true; } }   // 自己触发的绝招并进来也要留名
    for (let i = 0; i < q.length - 1; i++) if (plain(q[i]) && !q[i].auto && !q[i].hits.some(h => h.name)) { q.splice(i, 1); return true; }
    for (let i = 0; i < q.length - 1; i++) if (plain(q[i])) { q.splice(i, 1); return true; }
    return false;
  }
  shift() { return this.q.shift(); }
  // 打完或换地方：普通招不演了，绝招留着
  settle(keepLast) { const l = this.last; this.q = this.q.filter(b => b.ult || keepLast && b === l); }   // keepLast：最后那一下也留着，免得人自己倒了
  clear() { this.q = []; }
}

// 一拍怎么走：蓄势 → 逼近 → 出手 → 打中 → 收招，全部是相对这一拍开头的秒数
export function plan(b, waiting = 0, calm = false) {
  const e = effectOf(b), rush = 1 / (1 + waiting * .32), shots = Math.max(1, Math.round(e.shots));
  if (b.quiet) return { e, charge: 0, strike: 0, hit: .02, shots: 0, gap: 0, end: .2 };
  if (b.ult && b.follow) {   // 绝招的后续几下：不再蓄势，一下接一下
    const k = Math.max(.6, 1 / (1 + waiting * .15)), strike = (e.near ? .12 : .06) * k, gap = shots > 1 ? .05 : 0, hit = strike + e.fly + gap * (shots - 1); return { e, charge: 0, strike, hit, shots, gap, end: hit + .3 * k };
  }
  if (b.ult) {
    const k = Math.max(.55, 1 / (1 + waiting * .12)), charge = e.charge * k, strike = charge + (e.near ? .16 : .04), gap = shots > 1 ? .07 : 0, hit = strike + e.fly + gap * (shots - 1);
    return { e, charge, strike, hit, shots, gap, end: hit + (e.last + PACE.after) * k };
  }
  const end = Math.max(PACE.fastest, PACE.normal * rush), q = end / PACE.normal, strike = (e.near ? .16 : .1) * q, gap = shots > 1 ? .05 * q : 0;
  return { e, charge: 0, strike, hit: strike + (e.fly + gap * (shots - 1)) * q, shots, gap, end };
}
