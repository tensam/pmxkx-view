// 手机布局：顶上一条细的，底下一行三个按钮，其余的都收在“更多”里，从底部拉起来。
// 桌面和平板不走这里，东西都在原来的地方。转屏时搬来搬去的是同一批元素，不另做一份。
import { $, el } from './dom.js';
const mq = globalThis.matchMedia ? matchMedia('(max-width:640px) and (orientation:portrait),(max-height:640px) and (orientation:landscape)') : { matches: false, addEventListener() {} };
export const phone = () => mq.matches;
export const onPhone = f => mq.addEventListener('change', f);

const homes = new Map(), row = (...k) => el('div', { class: 'row1' }, ...k);
function move(q, to) { let h = homes.get(q); if (!h) { const n = $(q); if (!n) return; h = { n, c: document.createComment(q) }; n.before(h.c); homes.set(q, h); } if (h.n.parentNode !== to) to.append(h.n); }
function home(q) { const h = homes.get(q); if (h && h.c.nextSibling !== h.n) h.c.after(h.n); }

// keys：放按钮的那一格（#mark 或 #tabs）
export class Drawer {
  constructor(keys) {
    this.up = false; this.swap = el('button', { id: 'swap', type: 'button', class: 'act', onclick: () => { this.close(); $('#who').click(); } }, '换人');
    this.btn = el('button', { id: 'more', type: 'button', class: 'act', 'aria-expanded': 'false', 'aria-controls': 'drawer', onclick: () => this.up ? this.close() : this.open() }, el('b', {}, '更多'), el('small'));
    this.dock = el('nav', { id: 'dock', 'aria-label': '常用' }, this.swap, this.btn);
    this.fight = el('div', { class: 'fight' }); this.say = el('div', { class: 'say' }); this.now = row(this.say); this.box = el('section', { id: 'drawer', 'aria-label': '更多', hidden: true });
    const { box, fight, say, now } = this; this.plan = [[fight, ['#duel .pin', '#duel .seg']], [box, ['#mine', keys, '#ctl']], [this.dock, ['#sound']], [say, ['#when', '#small', '#party']], [now, ['#mini']], [box, ['#feed']]]; box.append(fight, now);
    $('#hud').append(this.dock, box); this.seat(); onPhone(() => this.seat());

    box.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('.fight,#ctl')) this.close(); });
    document.addEventListener('pointerdown', e => { if (this.up && !e.target.closest('#drawer,#dock')) this.close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.up) { this.close(); this.btn.focus({ preventScroll: true }); } });
  }
  seat() {
    if (!phone()) { this.close(); for (const [, l] of this.plan) for (const q of l) home(q); home('#task'); return; }
    for (const [to, l] of this.plan) for (const q of l) move(q, to); this.box.append(this.now); if ($('#drawer #feed')) this.box.append($('#feed'));
  }
  open() { this.show(true); move('#task', this.say); this.say.prepend($('#task')); this.box.scrollTop = 0; }
  close() { if (!this.up) return; this.show(false); home('#task'); }
  show(on) { this.up = on; this.box.hidden = !on; this.btn.setAttribute('aria-expanded', String(on)); this.btn.firstChild.textContent = on ? '收起' : '更多'; dispatchEvent(new Event('resize')); }      // 小地图要按摆出来的大小重画
  // 出了事要一眼看见的一句话，写在“更多”上；没事是空的
  tell(t, warn = true) { const n = this.btn.lastChild; if (n.textContent !== t) { n.textContent = t; this.btn.classList.toggle('warn', !!t && warn); } }
}
// 关掉面板后焦点还给打开它的按钮；按钮收在抽屉里时还给“更多”
export const back = n => { const m = $('#more'), to = n && n.getClientRects().length ? n : m; if (to) to.focus({ preventScroll: true }); };

// 网页上的框折算到画面里：路牌和伤害数字要躲开它们，招式大字从对手那条下面写起
const BOXES = ['#hero', '#foe', '#where', '#when', '#mini', '#tabs', '#ctl', '#mark', '#feed', '#only', '#duel', '#bouts', '#dock', '#task', '#drawer'];
export function around(stage) {
  const o = stage.cv.getBoundingClientRect(), of = q => { const n = $(q), b = n && n.getBoundingClientRect(); return b && b.width && b.height ? b : null; };
  stage.blocks = BOXES.map(of).filter(b => b && b.top < o.bottom && b.bottom > o.top).map(b => [b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]);
  stage.inset = Math.max(0, ...[of('#foe'), phone() && of('#duel')].filter(Boolean).map(b => b.bottom - o.top)); stage.side = 0;
}
