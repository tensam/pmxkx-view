// 平板（iPad 横竖屏）：底下那排按钮收起来，点一下展开；在线观看人数钉在最上面，什么状态都看得到。

import { $, el } from './dom.js';
export const TABLET = '(pointer:coarse) and (min-width:641px) and (min-height:641px)';

// keys：要收起的那一格（#mark 或 #tabs），录像页没有这一排就给 null。eyes：要不要摆观看人数。返回写人数的函数。
export function tablet(keys, eyes = true) {
  const root = document.documentElement, mq = matchMedia(TABLET);
  const fold = el('button', { id: 'fold', type: 'button', class: 'act', onclick: () => set(!root.classList.contains('unfold')) }, '按钮 ▲');
  const set = on => { if (!keys) return; root.classList.toggle('unfold', on); fold.setAttribute('aria-expanded', String(on)); fold.textContent = on ? '收起 ▼' : '按钮 ▲'; dispatchEvent(new Event('resize')); };
  const seat = () => { root.classList.toggle('tab', mq.matches); set(false); };
  const n = eyes ? el('p', { id: 'viewers', role: 'status' }, '观战人数读取中') : null;
  if (keys) $('#hud').append(fold); if (n) document.body.append(n); seat(); mq.addEventListener('change', seat);
  // 选了一项就收回去；声音开关点完还要看结果，留着
  if (keys) $(keys).addEventListener('click', e => { const b = e.target.closest('button,a'); if (b && b.id !== 'sound' && root.classList.contains('tab')) set(false); });
  return k => { if (n) n.textContent = Number.isInteger(k) ? `${k} 人在看` : '观看人数暂时读不到'; };
}
