// 主角头顶的一句话：正在做哪一步、在等谁。换得太快看不清，每句至少留 2.4 秒，后面的排队。
export const said = (m, now = Date.now() / 1000) => {
  if (!m) return ''; const s = m.say, w = m.wait; if (s && s.text && !(s.until && s.until <= now)) return s.text; if (!w || !w.text) return '';
  const left = w.until ? Math.ceil(w.until - now) : 0; return w.text + (left > 0 ? `，还剩 ${left >= 60 ? Math.ceil(left / 60) + ' 分钟' : Math.ceil(left / 10) * 10 + ' 秒'}` : '');
};
export class Talk {
  constructor() { this.q = []; this.now = ''; this.at = -9; }
  // t 是画面自己的秒数；给出此刻该写的字
  next(text, t) {
    const last = this.q.length ? this.q[this.q.length - 1] : this.now; if (text !== last) { this.q.push(text); if (this.q.length > 3) this.q.shift(); }
    if (this.q.length && (!this.now || t - this.at >= 2.4)) { this.now = this.q.shift(); this.at = t; } return this.now;
  }
}
// 一行放不下就在逗号后面折开，再放不下按宽度硬折
export function lines(s, wide, width) {
  const out = []; for (const p of s.split(/(?<=，)/)) { const l = out[out.length - 1]; if (l && width(l + p) <= wide) out[out.length - 1] = l + p; else out.push(p); }
  return out.flatMap(p => { const r = []; let l = ''; for (const c of p) { if (l && width(l + c) > wide) { r.push(l); l = ''; } l += c; } r.push(l); return r; });
}
