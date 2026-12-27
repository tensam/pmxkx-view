// 入口：收消息、合并模型、分发给舞台和面板。
import { $, el, api } from './dom.js';
import { Stage } from './stage.js';
import { setMap } from './map.js';
import * as hud from './hud.js';
import { Panels } from './panels.js';
import { Drawer, around } from './drawer.js';
import { Sound } from './sound.js';
import { FRIEND } from './kit.js';
import { tablet } from './tablet.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = { s: null, char: null, team: null, trail: [], ws: null, tries: 0, wantRaw: false };
const stage = new Stage($('#stage'), calm); app.stage = stage;
app.pos = () => ({ here: app.s && app.s.room && app.s.room.id, trail: app.trail });

// ---- 模型合并：每种事件改快照里的哪一块 ----
const WHOLE = { conn: 'conn', hero: 'hero', vitals: 'vitals', room: 'room', equip: 'equip', cards: 'cards', time: 'time', sky: 'sky', mission: 'mission', realm: 'realm', support: 'support', track: 'track', sheet: 'sheet', today: 'today', maze: 'maze', kit: 'kit', party: 'party' };
export function merge(s, type, d) {
  if (WHOLE[type]) s[WHOLE[type]] = d;
  else if (type === 'people') { s.people = d.people; s.items = d.items; }
  else if (type === 'person.enter') s.people = [...(s.people || []), d];
  else if (type === 'person.leave') { const i = (s.people || []).findIndex(p => d.id ? p.id === d.id : p.name === d.name); if (i >= 0) s.people.splice(i, 1); }
  else if (type === 'person.gear') { for (const p of s.people || []) if (p.name === d.name) p.worn = d.worn; }
  else if (type === 'person.arm') { const p = (s.people || []).findLast(p => p.name === d.name); if (p) p.weapon = d.weapon; if (s.combat && s.combat.enemy && s.combat.enemy.name === d.name) s.combat.enemy.weapon = d.weapon; }
  else if (type === 'posture') s.posture = d.posture;
  else if (type === 'skill') { const { id, ...x } = d; (s.skills ||= {})[id] = x; }
  else if (type === 'log') { (s.log ||= []).push(d); if (s.log.length > 80) s.log.splice(0, s.log.length - 80); }
  else if (type === 'link') s.linked = d.linked;
  else if (type === 'combat.start') s.combat = { dealt: 0, taken: 0, ...d };
  else if (type === 'combat.end') s.combat = null;
  else if (s.combat && type === 'combat.damage') s.combat[d.on === 'me' ? 'taken' : 'dealt'] += d.amount || 0;
  else if (s.combat && type === 'combat.condition' && s.combat.enemy && (!d.name || d.name === s.combat.enemy.name)) Object.assign(s.combat.enemy, { tier: d.tier, tierText: d.tierText });
  if (type === 'effect' && d.long) s.effects = [...(s.effects || []).filter(e => e.on !== d.on || e.id !== d.id || e.name !== d.name), ...d.phase === 'on' ? [d] : []];
  if (type === 'combat.end') s.effects = (s.effects || []).filter(e => e.on === 'me');
  if (type === 'room') { s.people = []; s.items = []; }
}
function walked(r) { if (r && r.id && app.trail.at(-1) !== r.id) { app.trail.push(r.id); if (app.trail.length > 40) app.trail.shift(); } }

let panels, dirty = true;
function take(m) {
  if (m.type === 'snapshot' || m.type === 'effect') for (const e of m.type === 'effect' ? [m.data] : m.data.effects || []) e.at = performance.now();   // 收到的时刻，切回页面时好算还剩几秒
  if (m.type === 'team') { app.team = m.data; return panels.update('team'); }
  if (m.type === 'raw') return panels.rawAdd([m.data]);
  if (m.type === 'raw.history') return panels.rawAdd(m.data, true);
  if (m.type === 'snapshot') { if (newer(m.data.build)) return; app.s = m.data; $('#hud').hidden = false; if (!FRIEND) loadMap(); app.trail = []; walked(app.s.room); hud.forget(); stage.snapshot(app.s); document.title = (app.s.hero && app.s.hero.name || '') + '　飘渺侠客行'; }
  else { if (!app.s) return; merge(app.s, m.type, m.data); if (m.type === 'room') walked(m.data); if (!document.hidden) stage.on(m.type, m.data); }
  if (FRIEND && (m.type === 'snapshot' || m.type === 'kit')) kitNote(app.s.kit || {});
  dirty = true; panels.update(m.type);
}
// 角落里的版本号，和新版本在等什么
function kitNote(k) { let n = $('#kit'); if (!n) document.body.append(n = el('p', { id: 'kit' })); n.textContent = [k.say, k.version && '版本 ' + k.version].filter(Boolean).join('　'); }
let toastT; function toast(t, ok, secs = ok && 3) { const n = $('#net'); clearTimeout(toastT); n.textContent = t || ''; n.hidden = !t; n.classList.toggle('ok', !!ok); if (secs) toastT = setTimeout(() => { n.hidden = true; }, secs * 1000); }
const sound = new Sound(t => toast(t, true, 5)); stage.hear = (...x) => sound.hear(...x); stage.cry = (...x) => sound.cry(...x); $('#tabs').prepend(sound.btn);
const drawer = app.drawer = new Drawer('#tabs');
const watching = tablet('#tabs', !FRIEND);
// 网页上有几个人在看：内网页面自己不知道，问网关
if (!FRIEND) { const count = () => { if (!document.hidden && document.documentElement.classList.contains('tab')) api('/watching').then(d => watching(d.watching), () => watching(null)); }; setTimeout(count); setInterval(count, 30000); document.addEventListener('visibilitychange', count); }
app.toast = toast; app.busy = () => drawer.up || !!(panels && panels.open) || !$('#chars').hidden; app.redraw = () => { dirty = true; };
let retry; function link() {
  clearTimeout(retry); if (app.ws) { app.ws.onclose = null; app.ws.close(); }
  const w = app.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/stream?c=${app.char}`);
  w.onopen = () => { app.tries = 0; toast(''); if (app.wantScreen) w.send('{"type":"screen","on":true}'); if (app.wantRaw) w.send('{"type":"raw","on":true}'); };
  w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.char && m.char !== app.char && m.type !== 'team') return; take(m); };
  w.onclose = e => { app.ws = null; if (FRIEND && e.code === 4003) return void location.reload(); if (FRIEND && e.code === 4001) return void (e.reason ? app.pick(e.reason) : enter()); app.tries++; if (app.tries > 1) toast(FRIEND ? '画面断了，正在重连。游戏不受影响。' : navigator.onLine === false ? '手机没有网络，等网络恢复。' : '画面断了，正在重连。角色照常在玩。'); retry = setTimeout(link, Math.min(15000, 700 * 2 ** app.tries)); };
}
app.screen = on => { app.wantScreen = on; if (app.ws && app.ws.readyState === 1) app.ws.send(JSON.stringify({ type: 'screen', on })); };
app.raw = on => { app.wantRaw = on; if (app.ws && app.ws.readyState === 1) app.ws.send(JSON.stringify({ type: 'raw', on })); };
app.control = async (action, id = app.char, extra = {}) => { try { await api('/control?c=' + id, { body: { action, ...extra } }); toast('已发出', true); } catch (e) { toast(e.message); toastT = setTimeout(() => toast(''), 6000); } };
app.pick = (id, auto) => { app.char = id; if (!auto) try { localStorage.setItem('char', id); } catch { /* 无痕模式 */ } if (!auto && app.chose) app.chose(); const k = panels.open; panels.close(true); app.s = null; link(); if (k && k !== 'team') return; };

// 网关换了版本，网页也跟着换，免得新旧混用。正开着面板时不打断。
function newer(b) { if (!b) return false; app.build ||= b; if (b === app.build) return false; if (panels && panels.open) { app.stale = true; return false; } location.reload(); return true; }
// 地图最大，等画面出来再载入；没载到就隔一会儿再试。
let mapState = 0;
function loadMap() {
  if (mapState) return; mapState = 1;
  setTimeout(() => api('/map').then(m => { setMap(m); mapState = 2; hud.forget(); dirty = true; panels.update('room'); }).catch(e => { mapState = 0; toast(e.net ? '地图还没载入，网络太慢，稍后再试。' : '地图没载入：' + e.message); setTimeout(loadMap, 10000); }), 300);
}
let enters = 0;
async function enter() {
  try {
    const { characters, current } = await api('/characters'); let c = new URLSearchParams(location.search).get('c'); try { c ||= localStorage.getItem('char'); } catch { /* 无痕模式 */ }
    if (!characters.length) { $('#hud').hidden = true; toast('等客户端连上来。角色登录成功后，画面会自己出现。'); return void setTimeout(enter, 2000); } if (FRIEND && !app.s) toast('');
    app.char = characters.some(x => x.id === c) ? c : current || characters[0].id; enters = 0; panels ||= new Panels(app); link();
  } catch (e) { if (FRIEND && e.status === 401) return void location.reload(); toast((e.net ? '网页没连上服务器：' : '服务器在，但接口出错：') + e.message); setTimeout(enter, Math.min(15000, 2000 * 1.5 ** enters++)); }
}
if (!FRIEND) $('#mini').onclick = () => panels.toggle('map');
$('#party').onclick = () => panels.toggle('party');
document.addEventListener('pointerdown', e => { if (!$('#chars').hidden && !e.target.closest('#chars,#who,#swap')) { $('#chars').hidden = true; $('#who').setAttribute('aria-expanded', 'false'); } });
$('#who').onclick = async () => {
  const b = $('#chars'), w = $('#who'); if (!b.hidden) { b.hidden = true; w.setAttribute('aria-expanded', 'false'); return; }
  try { const { characters } = await api('/characters'); b.replaceChildren(...characters.map(c => el('button', { type: 'button', role: 'option', 'aria-selected': String(c.id === app.char), onclick: () => { b.hidden = true; w.setAttribute('aria-expanded', 'false'); if (c.id !== app.char) app.pick(c.id); } }, el('b', {}, c.name || (FRIEND ? '无名侠客' : '还没认出名字')), el('span', {}, c.team ? el('em', {}, '组队中') : null, hud.modeText(c))))); b.hidden = false; w.setAttribute('aria-expanded', 'true'); } catch (e) { toast(e.message); }
};
let lastMin = 0, seen = null;
// 绝招演完才换场，换场前地名和小地图也留在原处，不能比画面先走
const onStage = () => stage.pend && stage.room && stage.room.name ? { ...app.s, room: stage.room } : app.s;
function tick(now) {
  if (document.hidden) return void (looping = false); requestAnimationFrame(tick); if (app.stale && !panels.open) return void location.reload(); stage.frame(now); sound.air(stage);
  if (seen !== stage.room) { seen = stage.room; dirty = true; }
  if (app.s && (dirty || now - lastMin > 5000)) { lastMin = now; dirty = false; const m = $('#mini'); hud.render(onStage(), { minutes: stage.minutes(), trail: app.trail, size: m.clientWidth + 'x' + m.clientHeight }); around(stage); hud.control(app.s.conn || {}, app.s.linked !== false, (a, n) => { n.disabled = true; app.control(a, app.char, a === 'connect' ? { run: true } : {}).finally(() => { n.disabled = false; }); }); drawer.tell($('#mode').classList.contains('ok') ? '' : $('#mode').textContent); }
}
let looping = true; requestAnimationFrame(tick);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !looping) { looping = true; if (app.s) stage.snapshot(app.s); dirty = true; requestAnimationFrame(tick); } });
addEventListener('resize', () => { dirty = true; });
if (new URLSearchParams(location.search).has('debug')) window.app = app;
stage.snapshot({ room: { id: 12, name: '', type: 'gate', style: 'jiangnan', exits: [] }, people: [], posture: 'stand', hero: {}, equip: {}, time: null });
if (FRIEND) { const bare = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); }; bare(); addEventListener('hashchange', bare); }   // 网址里带着访问码，进来以后抹掉
toast('正在进入江湖'); enter();
