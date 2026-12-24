// 页面元素：一律用 textContent，游戏里的文字不会被当成网页代码。
import { FRIEND } from './kit.js';
export const $ = s => document.querySelector(s);
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'class') n.className = v; else if (k in n && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
}
export async function api(path, opt) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000); let r;
  try { r = await fetch('/api/v1' + path, { signal: stop.signal, ...(opt && { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(opt.body || {}) }) }); }
  catch { const e = new Error('连不上小程序，看看它还在不在运行。'); e.net = true; throw e; } finally { clearTimeout(t); }
  let d = {}; try { d = await r.json(); } catch { /* 空回复 */ }
  if (!r.ok) { const e = new Error(d.error || `接口报错 ${r.status}`); e.status = r.status; e.fields = d.fields; throw e; } return d;
}
export const num = n => n == null ? '未知' : n >= 1e8 ? (n / 1e8).toFixed(2) + ' 亿' : n >= 1e5 ? (n / 1e4).toFixed(1) + ' 万' : Math.round(n).toLocaleString('zh-CN');
export const clock = ts => new Date(ts * 1000).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
