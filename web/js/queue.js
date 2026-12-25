// 连播排队：照清单现在的顺序往前、往后数，到头从头轮。不碰网页。
export const BILL = 1600, REST = 2000, KEY = 'pmx.next';      // 开场亮谁对谁多久，放完歇多久（毫秒）
export class Line {
  constructor(store = () => null) { this.store = store; this.rows = []; this.now = null; this.spot = -1; this.from = null; this.on = true; try { this.on = store().getItem(KEY) !== '0'; } catch { /* 记不住就照默认开着 */ } }
  keep(on) { this.on = on; try { this.store().setItem(KEY, on ? '1' : '0'); } catch { /* 只管这一次 */ } }
  // 清单换了：from 是哪一份清单。同一份重新取过，正放的那场要是不在了，就从它原来的位置接着；换成另一份就从头
  set(l, from, more) { if (more) { const has = new Set(this.rows.map(d => d.id)); this.rows.push(...l.filter(d => !has.has(d.id))); } else { this.rows = [...l]; if (from !== this.from) this.spot = -1; } this.from = from; if (this.now != null) this.at(this.now); }
  at(id) { this.now = id; const i = this.rows.findIndex(d => d.id === id); if (i >= 0) this.spot = i; }
  here() { return this.rows.findIndex(d => d.id === this.now); }
  last(step) { return step > 0 && this.here() === this.rows.length - 1; }
  near(step) { const l = this.rows, n = l.length, i = this.here(); if (!n) return null; if (i >= 0) return l[(i + step + n) % n]; return l[step > 0 ? Math.max(0, this.spot) % n : (Math.max(0, this.spot) - 1 + n) % n]; }
  drop(id) { this.rows = this.rows.filter(d => d.id !== id); }      // 那一场已经清掉了
  star(id, on) { const d = this.rows.find(x => x.id === id); if (d) d.star = on; return d; }
}
