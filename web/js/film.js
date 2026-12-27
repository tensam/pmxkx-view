// 比武录像：清单和播放。内网是 film.html，观战版是 /?duel。每一场的网址带着编号，可以直接发给别人。
import { $, el } from './dom.js';
import { tablet } from './tablet.js';
import { FRIEND } from './kit.js';
import { Stage } from './stage.js';
import { Mine } from './mine.js';
import { Sound } from './sound.js';
import { Line, BILL, REST } from './queue.js';
import { Reel, START, left, clockOf, nameOf, resultOf, notes } from './reel.js';

const cv = $('#stage'), own = cv.dataset.star === '1', calm = matchMedia('(prefers-reduced-motion: reduce)').matches, stage = new Stage(cv, calm);
const btn = (t, f, c = '') => el('button', { type: 'button', class: 'act ' + c, onclick: f }, t), urlOf = id => `${location.pathname}?duel${id ? '=' + id : ''}`;
const mine = new Mine(() => localStorage);
const get = async q => { const r = await fetch('/api/v1/duels' + q); if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const sound = new Sound(t => tell(t)); stage.hear = (...x) => sound.hear(...x); stage.cry = (...x) => sound.cry(...x);
const when = at => new Date(at * 1000).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

// ---- 页面 ----
const fighter = k => { const x = { name: el('b'), arm: el('span'), bar: el('i'), hurt: el('small') }; x.box = el('div', { class: 'duo ' + k }, x.name, x.arm, el('div', { class: 'vein' }, x.bar), x.hurt); return x; };
const A = fighter('a'), B = fighter('b'), mid = el('p', { id: 'round' }), word = el('p', { id: 'verdict', hidden: '' }), said = el('p', { id: 'said', hidden: '' }), bill = el('p', { id: 'bill', role: 'status', hidden: '' }), about = el('p', { id: 'about' }), seekBar = el('input', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': '放到哪儿' }), time = el('span', { id: 'at' });
const play = btn('播放', () => press(), 'go'), speeds = [1, 2, 4].map(n => { const b = btn(n + '倍', () => rate(n)); b.dataset.n = n; return b; }), share = btn('复制网址', copy, 'share'), star = btn('收藏', keep), prev = btn('', () => hop(-1), 'skip back'), next = btn('', () => hop(1), 'skip'), chain = btn('连播', () => link(!line.on)), more = btn('录像清单', () => { shelf(true); find.focus({ preventScroll: true }); });
prev.setAttribute('aria-label', '上一场'); next.setAttribute('aria-label', '下一场'); prev.title = '上一场'; next.title = '下一场'; chain.title = '放完自动接下一场';
const list = el('ol', { id: 'reels' }), find = el('input', { type: 'search', placeholder: '找谁的比武', maxlength: '12', 'aria-label': '找谁的比武' }), older = btn('再往前', () => fill(true)), none = el('p', { class: 'note', hidden: '' });
const box = el('aside', { id: 'films', 'aria-label': '录像清单' }, el('header', {}, el('h2', {}, '比武录像'), el('a', { href: own ? './' : '/' }, '回到直播'), btn('收起', () => shelf(false), 'fold')), el('div', { class: 'hunt' }, find), list, none, older);
// 默认只列精彩的几场，其余收在“全部”里；写了名字就在全部里找。内网的收藏本来就在精彩里
let tab = 'pick'; const tabs = [['pick', '精彩'], ['all', '全部'], ...own ? [] : [['mine', '收藏']]].map(([k, t]) => { const b = btn(t, () => turn(k)); b.dataset.tab = k; if (k === 'mine') b.setAttribute('aria-label', '我的收藏'); return b; }), rest = btn('', () => { turn('all'); box.scrollTop = 0; }, 'rest');
const turn = k => { if (k !== 'mine' && k !== 'all') find.value = ''; tab = k; fill(); }, view = () => tab === 'pick' && find.value.trim() ? 'all' : tab;
box.querySelector('.hunt').prepend(el('div', { class: 'seg', role: 'group', 'aria-label': '列哪些' }, ...tabs)); older.after(rest);
document.body.classList.add('film'); $('#hud').replaceChildren(el('section', { id: 'versus', 'aria-label': '交手双方' }, A.box, mid, B.box), word, bill, said, el('section', { id: 'deck', 'aria-label': '播放' }, about, el('div', { class: 'tape' }, seekBar, time), el('div', { class: 'knobs' }, prev, play, next, el('div', { class: 'seg', role: 'group', 'aria-label': '快慢' }, ...speeds), chain, sound.btn, share, star, more)), box);

const watching = tablet(null, !(own && FRIEND)), count = async () => { if (document.hidden || !document.documentElement.classList.contains('tab')) return; try { const r = await fetch(cv.dataset.count || '/roles', { cache: 'no-store' }), n = r.ok ? (await r.json()).watching : null; watching(n); } catch { watching(null); } };
if (!(own && FRIEND)) { count(); setInterval(count, 30000); document.addEventListener('visibilitychange', count); }
let hush; function tell(t) { const n = $('#net'); clearTimeout(hush); n.textContent = t; n.hidden = !t; hush = setTimeout(() => { n.hidden = true; }, 4000); }

// ---- 放 ----
// 手里这一场走到哪儿：先亮出谁对谁（bill），再放，放完歇一歇（rest）接下一场。顺序就是右边清单现在列着的顺序
const line = new Line(() => localStorage); let phase = '', due = 0, hops = 0; const stand = (p, ms = 0) => { phase = p; due = ms; };
let reel = null, row = null, going = false, speed = 1, V = performance.now(), was = V, held = false, want = 0;
function look(x, p, name) { const n = left(p); x.name.textContent = name; x.arm.textContent = p.weapon ? p.weapon.name : p.bare ? '空手' : ''; x.bar.style.transform = `scaleX(${n ?? 1})`; x.box.classList.toggle('blind', n == null); x.box.classList.toggle('low', n != null && n < .4); x.hurt.textContent = n == null ? '伤势还没看到' : p.qi ? `气血 ${p.qi[0]} / ${p.qi[1]}` : p.tierText; }
function paint() {
  if (!reel) return; look(A, reel.on.me, nameOf(reel.d.a)); look(B, reel.on.enemy, nameOf(reel.d.b)); mid.textContent = clockOf(reel.t); time.textContent = `${clockOf(reel.t)} / ${clockOf(reel.end)}`;
  if (!held) seekBar.value = String(Math.round(reel.t / reel.end * 1000)); seekBar.style.setProperty('--p', seekBar.value / 10 + '%'); seekBar.setAttribute('aria-valuetext', clockOf(reel.t));
  bill.hidden = phase !== 'bill'; word.hidden = !reel.over; if (reel.over) word.textContent = resultOf({ ...reel.d, ...reel.over });
  const s = reel.said && reel.t >= reel.said.at && reel.t - reel.said.at < 3500 ? reel.said : null; said.hidden = !s; if (s) said.textContent = `${nameOf(reel.d[s.on === 'me' ? 'a' : 'b'])}：${s.text}`;
  play.textContent = going ? '暂停' : reel.done ? '重放' : '播放';
}
function jump(ms) { reel.said = null; reel.seek(ms); const s = reel.shot(); for (const e of s.effects) e.at = performance.now(); stage.snapshot(s); stage.dirty = true; paint(); }
// 人一动手，正等着的换场就不算了
function stay() { ++hops; if (phase === 'wait') ++want; stand(''); }
function press() { stay(); toggle(); }
function toggle(on = !going) { if (!reel) return; stand(''); if (on && reel.done) jump(0); going = on; paint(); awake(); }
function link(on) { line.keep(on); chain.setAttribute('aria-pressed', String(on)); if (!reel) return; if (!on && (phase === 'rest' || phase === 'wait')) { stay(); going = false; } else if (on && reel.done && !going) { going = true; stand('rest', 400); } paint(); }
// 换场。清单到底了还有更早的就先取来；都放完了从头轮；碰上已经清掉的一场就再往下
async function hop(step) {
  const n = ++hops; if (phase === 'rest') stand('wait'); for (let i = 0; i < 5; i++) {
    const d = await near(step); if (n !== hops) return; if (!d) { if (phase === 'wait') { stand(''); going = false; paint(); } return tell('清单里没有录像，换一个清单看看。'); }
    const r = await open(d.id, true, true, true); if (r === undefined || r === true) return; if (r === null) break; line.drop(d.id); mark();
  }
  if (phase === 'wait') { stand(''); going = false; paint(); awake(); }
}
async function near(step) { if (line.last(step) && !older.hidden && view() !== 'mine') await fill(true); return line.near(step); }
let ready = null; function ahead() { const now = row; ready = { id: null }; const mine = ready; near(1).then(d => { if (!d || row !== now || ready !== mine) return; mine.id = d.id; mine.got = get('?id=' + encodeURIComponent(d.id)).catch(() => { if (ready === mine) mine.id = null; return undefined; }); }); }      // 快放完时先把下一场取来
// 手机连着看时别息屏；内网的网址不加密，浏览器不给这个权限
let lamp = null; async function awake() { if (!navigator.wakeLock) return; if (going && !lamp && !document.hidden) { lamp = {}; try { lamp = await navigator.wakeLock.request('screen'); lamp.onrelease = () => { lamp = null; }; if (!going) lamp.release(); } catch { lamp = null; } } else if (!going && lamp && lamp.release) lamp.release(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
function rate(n) { speed = n; sound.fast = n > 1; for (const b of speeds) b.setAttribute('aria-pressed', String(+b.dataset.n === n)); }
function feed([, type, d]) {
  if (type === 'say') return; if (type === 'over') { sound.hear(d.win && d.win !== 'draw' ? 'win' : 'lose'); return stage.on('combat.end', { result: 'stop' }); }
  if (type === 'arm') return d.on === 'me' ? stage.on('equip', { known: true, weapon: d.name ? { name: d.name, kind: d.kind } : null, worn: [] }) : stage.on('person.arm', { name: nameOf(reel.d.b), weapon: d.name ? { name: d.name, kind: d.kind } : null });
  if (type !== 'me.cond' && type !== 'foe.cond') stage.on(type, d);
}
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(100, Math.max(0, now - was)); was = now; if (document.hidden) return;
  if (phase) { V += dt; if (due > 0 && !held && (due -= dt) <= 0) { if (phase === 'rest') hop(1); else { stand(''); paint(); } } }
  else if (going && !held) { V += dt * speed; for (const e of reel.step(dt * speed)) feed(e); if (line.on && !ready && reel.end - reel.t < 15000 * speed) ahead(); if (reel.done) { if (line.on) stand('rest', REST); else { going = false; awake(); } } paint(); } else if (!reel || reel.done) V += dt;      // 放完了还让场上的人接着喘气
  sound.air(stage, going);
  stage.frame(V); const q = innerWidth > 640 || innerWidth > innerHeight ? $('#versus').getBoundingClientRect() : null; stage.inset = q ? q.bottom : 0;
}
seekBar.oninput = () => { if (!reel) return; held = true; stay(); jump(seekBar.value / 1000 * reel.end); }; seekBar.onchange = () => { held = false; };
for (const k of ['pointerup', 'pointercancel', 'blur']) seekBar.addEventListener(k, () => { held = false; });
addEventListener('keydown', e => { if (e.key === ' ' && !/^(INPUT|BUTTON|A)$/.test(e.target.tagName)) { e.preventDefault(); press(); } if (e.key === 'Escape') shelf(false); });

// 放哪一场。返回 true 放上了，false 没有这一场，null 没取到，undefined 半路又换了别的。auto：不是从清单里点的，清单开着就让它开着
async function open(id, go = true, push = true, auto = false) {
  if (!auto) ++hops; const n = ++want, kept = ready && ready.id === id ? ready.got : null; let g; try { g = kept && await kept || await get('?id=' + encodeURIComponent(id)); } catch { if (n !== want) return; tell('录像没取到，看看网络，再点一次。'); return null; } if (n !== want) return;
  if (!g) { if (!auto) tell('没有这一场，可能太旧，已经清掉了。'); return false; } ready = null;
  row = g.duel; if (!own) row.star = mine.has(row.id); reel = new Reel(row); document.title = `${nameOf(row.a)}对${nameOf(row.b)}　比武录像`; about.replaceChildren(el('b', {}, `${nameOf(row.a)} 对 ${nameOf(row.b)}`), el('span', {}, [when(row.at), resultOf(row), ...notes(row)].join('，')));
  if (push) history.replaceState(null, '', urlOf(row.id)); lit(); $('#hud').hidden = false; jump(0); toggle(go); bill.replaceChildren(el('b', {}, nameOf(row.a)), el('i', {}, '对'), el('b', {}, nameOf(row.b))); if (go) { stand('bill', BILL); paint(); } mark(); if (go && !auto && matchMedia('(max-width:1000px)').matches) shelf(false); return true;
}
async function copy() { const u = location.origin + urlOf(row && row.id); try { await navigator.clipboard.writeText(u); tell('网址已复制，发给别人就能看这一场。'); } catch { prompt('复制这个网址', u); } }
async function keep() {
  if (!row) return; const on = !row.star;
  if (own) { try { await (await import('./star.js')).star(row.id, on); } catch { return tell('没收藏上，看看网络，再点一次。'); } }
  else if (!mine.set(row, on)) return tell('这个浏览器不让存东西，收藏不了。');
  row.star = on; lit(); tell(!own ? on ? '收藏了，只记在你这个浏览器里。' : '不收藏了。' : on ? '收藏了，不会被自动清掉。' : '不收藏了，太旧时会清掉。'); if (view() === 'all') { const d = line.star(row.id, on), li = d && list.querySelector(`[data-id="${d.id}"]`); if (li) li.parentNode.replaceWith(item(d)); mark(); } else fill();
}
const lit = () => { star.setAttribute('aria-pressed', String(!!row.star)); star.textContent = row.star ? '已收藏' : '收藏'; };

// ---- 清单 ----
let last = null, asked = 0; 
function shelf(on) { box.classList.toggle('shut', !on); more.setAttribute('aria-expanded', String(on)); more.hidden = on; }
const mark = () => { if (row) line.at(row.id); for (const b of list.querySelectorAll('button')) b.setAttribute('aria-current', String(!!row && b.dataset.id === String(row.id))); };
const item = d => el('li', {}, el('button', { type: 'button', 'data-id': String(d.id), onclick: () => open(d.id) },
  el('span', { class: 'who' }, el('b', { class: d.win === 'a' ? 'won' : '' }, d.a || nameOf()), el('i', {}, '对'), el('b', { class: d.win === 'b' ? 'won' : '' }, d.b || nameOf())), el('em', {}, d.off ? '断线' : d.win === 'draw' ? '平手' : d.win ? (d[d.win] || '无名') + '胜' : '没看清'), el('small', {}, [when(d.at), clockOf(d.secs * 1000), ...notes(d), (own ? d.star : mine.has(d.id)) && '收藏'].filter(Boolean).join('　'))));
async function fill(on) {
  const v = view(); for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.tab === v)); rest.hidden = true;
  if (v === 'mine') {
    ++asked; const w = find.value.trim(), l = mine.all().filter(d => !w || [d.a, d.b].some(x => (x || '').includes(w))); list.replaceChildren(...l.map(item)); line.set(l, v); older.hidden = true;
    none.hidden = !!l.length; none.textContent = w ? `收藏里没有${w}的比武。` : '还没有收藏。放一场，点下面的“收藏”。'; mark(); return l;
  }
  const n = ++asked, q = new URLSearchParams(), name = find.value.trim(); if (v === 'pick') q.set('pick', '1'); if (name) q.set('name', name); if (on && last) q.set('before', String(last)); let g; try { g = await get('?' + q); } catch { g = null; } if (n !== asked) return;
  if (!g) { none.hidden = false; none.textContent = '清单没取到，看看网络，再打开一次。'; older.hidden = true; return []; }
  const total = g.all || 0;
  if (v === 'pick') {
    if (!own) { const s = mine.all(), has = new Set(s.map(d => d.id)); g.duels = [...s, ...g.duels.filter(d => !has.has(d.id))].sort((a, b) => b.at - a.at); }
    if (!g.duels.length && total) { tab = 'all'; return fill(); }      // 一场精彩的都还没有，就列全部
    rest.hidden = total <= g.duels.length; rest.textContent = `看全部 ${total} 场`;
  }
  if (on) list.append(...g.duels.map(item)); else list.replaceChildren(...g.duels.map(item)); line.set(g.duels, v + name, on); if (g.duels.length) last = g.duels.at(-1).id; older.hidden = !g.more; none.hidden = !!list.children.length; none.textContent = name ? `没有${name}的比武。` : '还没有录像。论剑台上有人比武，会自动录下来。'; mark(); return g.duels;
}
let typing; find.oninput = () => { clearTimeout(typing); typing = setTimeout(() => fill(), 250); };

rate(1); chain.setAttribute('aria-pressed', String(line.on)); stage.snapshot({ ...START, hero: {}, equip: {}, time: null, sky: { phase: 'day' } }); $('#hud').hidden = false; requestAnimationFrame(tick);
(async () => {
  const id = new URLSearchParams(location.search).get('duel'), l = fill(); shelf(!id); if (id && await open(id, true, false)) return;
  const g = await l; shelf(true); if (g && g.length) await open(g[0].id, false, !!id);
})();
