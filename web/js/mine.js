// 观战版的收藏：只记在看的人自己的浏览器里，服务器不知道，也不影响旧录像什么时候清掉。
const KEY = 'pmxkx.duels', MOST = 200, PART = ['id', 'at', 'secs', 'win', 'off', 'late', 'est'], nm = x => typeof x === 'string' ? x : x && x.name || '';
export class Mine {
  constructor(store) { this.store = store; }
  all() { try { const l = JSON.parse(this.store().getItem(KEY)); return Array.isArray(l) ? l.filter(d => d && Number.isInteger(d.id) && Number.isFinite(d.at) && Number.isFinite(d.secs)) : []; } catch { return []; } }
  has(id) { return this.all().some(d => d.id === id); }
  set(d, on) {
    const l = this.all().filter(x => x.id !== d.id); if (on) l.unshift({ ...Object.fromEntries(PART.map(k => [k, d[k] ?? null])), a: nm(d.a), b: nm(d.b) });
    try { this.store().setItem(KEY, JSON.stringify(l.slice(0, MOST))); return true; } catch { return false; }
  }
}
