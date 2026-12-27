// 舞台：把语义事件演成画面。只读模型和事件，不向服务端要任何东西。
// 坐标都是背景图的像素（640×360）。先画到小画布，再整数倍放大，最后在大画布上写字。
import { clamp, lerp, hash, canvas } from './ink.js';
import { W, H, HZ, FOOT, buildScene, backdrop, layout, phaseOf, opposite, spot } from './scenes.js';
import { drawFigure, heroDress, npcDress, heightOf, bodyOf } from './figures.js';
import { onLoad, sheet } from './assets.js';
import { INNER, RESULT, FOE, EFFECTS, AUTO, colorsOf, effectOf } from './effects.js';
import { Queue, plan } from './director.js';
import { Fx } from './fx.js';
import { said, Talk, lines } from './say.js';
import { Taunts } from './taunt.js';

const t0 = (at, t) => t - (at ?? -9);
const PH = { night: 1320, dawn: 375, day: 720, dusk: 1090 }, SLOT = [-84, 84, -134, 134, 43, -43, -183, 183], MAXP = 8, FONT = 'FusionPx, "PingFang SC", "Noto Sans CJK SC", sans-serif';
const R = Math.round, ease = k => 1 - (1 - k) ** 3, over = (a, n) => a.dress && a.dress.species ? heightOf(a) + n - 74 : n, rnd = i => { const x = Math.sin(i * 91.7 + 1.3) * 43758.5; return x - Math.floor(x); };

// 组队时的站位：离中间多远、往后（负）还是往前站，一边一套，先近后远
const RANK = [[0, 4], [44, -24], [22, 24], [78, 6], [80, -34], [56, 30]], FRESH = 8, plainName = '#ffeeb4', foeName = '#ffc9b8';

export class Stage {
  constructor(cv, calm = false) {
    this.cv = cv; this.c = cv.getContext('2d'); this.calm = calm; this.fx = new Fx(); this.taunts = new Taunts(this); this.lo = canvas(8, 8); this.men = canvas(8, 8); this.old = canvas(8, 8); this.t = 0; this.real = 0; this.t0 = performance.now(); this.last = 0; this.hold = 0;
    this.hero = { key: 'me', x: 320, y: FOOT, tx: 320, ty: FOOT, face: 1, base: 'stand', dress: heroDress({}, {}), name: '' }; this.arms = {};
    this.actors = new Map(); this.main = { queue: new Queue(), beat: null }; this.tracks = new Map(); this.by = {}; this.shouts = new Map(); this.sideAt = this.sideFrom = -99; this.grouped = false; this.scene = null; this.pend = null; this.trans = null; this.lastSwap = -9; this.lastRoom = -9; this.combat = false; this.foe = null; this.fade = null; this.extra = 0; this.named = {}; this.dual = {}; this.hear = null; this.cry = null;
    onLoad(() => { this.dirty = true; }); sheet('fx');   // 特效图先载好，免得第一招放空
    if (document.fonts) document.fonts.load('12px FusionPx', '江湖').then(() => { this.dirty = true; }).catch(() => {});
    this.resize(); new ResizeObserver(() => this.resize()).observe(cv);
  }
  // 单打一条队列，你一下我一下；组队时各走各的（tracks），谁也不等谁
  get queue() { return this.main.queue; }
  get beat() { return this.main.beat; }
  set beat(b) { this.main.beat = b; }
  all() { return [this.main, ...this.tracks.values()]; }
  track(a) { let T = this.tracks.get(a); if (!T) this.tracks.set(a, T = { queue: new Queue(), beat: null }); return T; }
  beatOf(a) { for (const T of this.all()) if (T.beat && T.beat.a === a) return T.beat; return null; }
  crowd() { const t = this.t; return t - this.sideAt < FRESH && (this.grouped || this.combat || t - this.sideFrom > .8); }   // 换对手的空当不算散场
  resize() {
    const w = this.cv.clientWidth || 1, h = this.cv.clientHeight || 1, d = Math.min(devicePixelRatio || 1, 3, 2600 / w), cw = this.cv.width = R(w * d), ch = this.cv.height = R(h * d);
    // 手机竖屏画面又窄又高：取盖得住的最小倍数，左右多看一点；比背景高出来的几行（不到 20）由天空补上
    this.Z = w <= 640 && h > w ? Math.max(1, Math.ceil(cw / W), Math.ceil(ch / (H + 20))) : Math.max(1, R(ch / 290), Math.ceil(cw / W), Math.ceil(ch / H)); this.vw = Math.ceil(cw / this.Z); this.vh = Math.ceil(ch / this.Z); this.top = H - this.vh; this.u = Math.max(1, Math.ceil(d - .2), R(this.Z / 2));   // u：字号是 12 的几倍
    for (const q of [this.lo, this.men]) { q.width = this.vw; q.height = this.vh; } this.dirty = true;
    if (this.scene) { this.relay(); this.hero.x = this.hero.tx = this.home(); for (const a of this.actors.values()) if (!a.gone) a.x = a.tx = this.slotX(a.slot, a); if (this.combat || this.grouped) this.square(true); }
  }

  // ---- 声音 ----
  // 演到了才出声：谁在听（sound.js）由外面接上。d 是哪一拍，a 是声音从谁身上来
  sing(what, a, d = {}, wait = 0) { if (this.hear && a) this.hear(what, d, (a.x - this.home()) / Math.max(1, this.vw / 2), wait); }
  // 喊招名：谁喊、男女声、在画面哪一边
  yell(a, s) { if (this.cry && a && s && !(a.dress && a.dress.species)) this.cry(s, a.name || a.key, !!(a.dress && a.dress.female), (a.x - this.home()) / Math.max(1, this.vw / 2)); }
  noise(b, more) { const a = b.a, w = a && (a === this.hero ? this.held : a.p && a.p.weapon), v = b.d && (b.d === this.hero ? this.held : b.d.p && b.d.p.weapon); return { kind: b.kind, arm: w && w.kind, guard: v && v.kind, beast: b.beast, ult: b.ult && !b.follow, dual: b.style === 'dual' || b.twice, foe: b.side ? this.sideOf(a) > 0 : b.by === 'enemy', ...more }; }

  // ---- 模型 ----
  snapshot(s) { const f = this.hear, c = this.cry; this.hear = this.cry = null; try { this.lay(s); } finally { this.hear = f; this.cry = c; } }
  lay(s) {
    this.s = s; this.setTime(s.time); this.sky = s.sky || {}; this.queue.clear(); this.beat = null; this.calmDown(); this.fx.clear(); this.combat = false; this.foe = null; this.actors.clear(); this.taunts.clear(); this.trans = null; this.pend = null; this.pendPeople = null; this.ending = null; this.banner = null; this.dual = {}; this.mission = s.mission;
    const h = this.hero; h.name = (s.hero && s.hero.name) || ''; this.held = this.arm = this.suitSig = this.emptyAt = null; this.suit(s.hero, s.equip); h.act = null; h.rim = null; h.base = 'stand'; h.markId = (h.markId || 0) + 1;
    this.enter(s.room); this.place(s.people || [], true); this.posture(s.posture); h.fell = -9; if (s.combat && s.combat.enemy) this.fight(s.combat.enemy, true);
    h.marks = []; for (const e of s.effects || []) this.affect(e.on === 'me' ? h : this.foe, { ...e, long: true });
  }
  setTime(t) { this.time = t && t.minutes != null ? { m: t.minutes, at: performance.now(), r: t.rate || 1 } : null; }
  minutes() { if (this.force != null) return this.force; if (this.time) return (this.time.m + (performance.now() - this.time.at) / 1000 * this.time.r) % 1440; return this.sky && this.sky.phase ? PH[this.sky.phase] : null; }
  on(type, d) {
    const t = this.t, who = k => k === 'me' ? this.hero : this.foe;
    switch (type) {
      case 'room': if (!this.pend) this.pendAt = t; this.pend = d; this.pendPeople = null; this.quick = t - this.lastRoom < 1.1; this.lastRoom = t; break;
      case 'people': if (this.pend) this.pendPeople = d.people || d; else this.place(d.people || d); break;
      case 'person.enter': if (!this.pend) this.arrive(d); else if (this.pendPeople) this.pendPeople = [...this.pendPeople, d]; break;
      case 'person.leave': if (!this.pend) this.leave(d); else if (this.pendPeople) this.pendPeople = this.pendPeople.filter(p => !(d.id ? p.id === d.id : p.name === d.name)); break;
      case 'posture': this.posture(d.posture); break;
      case 'equip': if (this.s) this.s.equip = d; this.suit(this.s && this.s.hero, d, true); break;
      case 'person.gear': for (const a of this.actors.values()) if (a.name === d.name && a.dress.human) { const p = { ...a.p, worn: d.worn }, o = a.dress; a.p = p; a.dress = npcDress(p); if (a.dress.paint?.key !== o.paint?.key) this.change(a); } break;
      case 'person.arm': { this.arms[d.name] = d.weapon; const a = this.foe && this.foe.name === d.name ? this.foe : this.find({ name: d.name }); if (a) this.rearm(a, d.weapon); break; }
      case 'hero': this.hero.name = d.name || this.hero.name; if (this.s) this.s.hero = d; this.suit(d, this.s && this.s.equip); break;
      case 'time': this.setTime(d); break;
      case 'sky': this.sky = d; break;
      case 'mission': this.mission = d; this.posture(this.pos); break;
      case 'support': if (/heal|疗|治/.test(JSON.stringify(d))) this.inner(this.hero, 'heal'); break;
      case 'inner': this.inner(who(d.on), d.phase, d.name); break;
      case 'effect': this.affect(d.other ? this.another(d.other) : who(d.on), d); break;
      case 'taunt': if (this.pend) this.swap(true); this.taunts.say(d); break;
      case 'combat.start': if (this.pend) this.swap(true); this.fight(d.enemy || d); break;   // 换了地方就动手：先把新地方摆好
      case 'combat.move': { const by = d.by || 'me', foe = d.other ? this.another(d.actor || '对手') : this.foe, many = this.crowd() && foe, T = this.by[by] = many ? this.track(by === 'me' ? this.hero : foe) : this.main, m = { ...d, by, kind: d.kind || 'melee', other: d.other ? d.actor || '对手' : null, foe, at: t, hits: [] }; T.queue.push(m); if (many && m.ult) this.shout(m, by === 'me' ? this.hero : foe); break; }
      case 'side.move': { if (this.pend) this.swap(true); const a = this.someone(d.actor, d.team, true), v = d.target ? this.someone(d.target, d.team === 'ally' ? 'foe' : 'ally') : null; if (!a) break; this.stir(); if (d.ult) this.sideFrom = Math.min(this.sideFrom, t - 1);   // 队友放绝招，不用再等等看，马上按组队站
        const m = { ...d, by: d.team === 'ally' ? 'me' : 'enemy', side: true, kind: d.kind || 'melee', a, foe: v || a, at: t, hits: [] }; this.track(a).queue.push(m); if (m.ult) this.shout(m, a); break; }
      case 'side.result': this.sideHit(d, { res: d.result, name: d.result === 'parry' && d.name }); break;
      case 'side.damage': this.sideHit(d, { dmg: d }); break;
      case 'side.effect': this.affect(this.someone(d.on, d.team), { ...d, phase: 'on' }); break;
      case 'side.inner': this.inner(this.find({ name: d.on }), d.phase, d.name); break;
      case 'combat.result': this.strike(d.on, { res: d.result, name: d.result === 'parry' && d.name }); break;
      case 'combat.damage': this.strike(d.on, { dmg: d }); break;
      case 'combat.heal': this.inner(who(d.on), 'heal'); break;
      case 'combat.art_end': { const a = who(d.by === 'me' ? 'enemy' : 'me'); if (a) a.markId = (a.markId || 0) + 1; this.dual[d.by] = false; break; }
      case 'combat.end': for (const T of this.all()) if (T === this.main || T === this.by.me || T === this.by.enemy) T.queue.settle(true); this.ending = { d, t }; break;
      case 'faint': case 'death': if (d.who === 'me') this.drop(this.hero); break;
    }
  }
  // 命中、伤害记到刚才那一下上；那一下已经打完就当场演
  strike(on, x) {
    const by = on === 'me' ? 'enemy' : 'me', T = this.by[by] || this.main, q = T.queue.last, other = x.dmg && x.dmg.other || null; if (q && by === 'me' && other && q.by === by && !q.other && !q.hits.some(h => h.dmg)) { q.other = other; q.foe = this.another(other); }   // 我这一下打的是旁边那个
    // 伤害写明了是旁边哪个人的，就只记到那个人的那一下上
    const own = b => b.by === by && (!x.dmg || (b.other || null) === other), b = q ? own(q) ? q : null : T.beat && own(T.beat) && !T.beat.over ? T.beat : null, l = b && b.hits[b.hits.length - 1];
    if (!b) return void T.queue.push({ by, kind: 'melee', quiet: true, other, foe: other ? this.another(other) : this.foe, at: this.t, hits: [x] });
    if (l && x.dmg && !l.dmg && !l.shown) Object.assign(l, x); else { b.hits.push(x); if (b.landed) this.suffer(b, x, 0); }
  }
  // 别人打别人的结果：记到出手那个人自己的那一下上
  sideHit(d, x) {
    let T = null, b = null; for (const [a, q] of this.tracks) for (const m of [q.beat, ...q.queue.q]) if (m && m.side && a.name === d.by && !m.over && (!b || m.at >= b.at)) { b = m; T = q; }
    this.sideAt = this.t; if (!b) { const v = x.name && this.someone(d.on, d.team); if (v) this.suffer({ d: v }, x, 0); return; } if (d.on && (b.foe || {}).name !== d.on && !b.hits.length) { const v = this.someone(d.on, d.team); if (v) { b.foe = v; if (T.beat === b) b.d = v; } }   // 出招时没写打谁，看见结果才知道
    const l = b.hits.at(-1); if (l && x.dmg && !l.dmg && !l.shown) Object.assign(l, x); else { b.hits.push(x); if (b.landed) this.suffer(b, x, 0); }
  }
  // 组队时场上的一个人。同名的有好几个时，挑手上没活的那个
  someone(name, team, acts) {
    if (!name) return null; let l = [...this.actors.values()].filter(a => !a.gone && a.name === name && a.base !== 'faint'); if (l.length > 1) l = l.filter(a => a !== this.foe);
    const idle = a => { const T = this.tracks.get(a); return !T || !T.beat && !T.queue.length; }, a = acts && l.findLast(idle) || l.at(-1) || this.another(name), fresh = a.team !== team || this.t - (a.fought ?? -99) > FRESH;
    a.team = team; a.fought = this.t; if (fresh && this.grouped) this.square(); return a;
  }
  stir() { const t = this.t; if (t - this.sideAt > FRESH) this.sideFrom = t; this.sideAt = t; }
  calmDown() { this.tracks.clear(); this.by = {}; this.shouts.clear(); this.sideAt = this.sideFrom = -99; this.grouped = false; }
  fights(a) { return a === this.foe || a.team && this.t - (a.fought ?? -99) < FRESH || this.t - (a.at ?? -99) < FRESH; }
  inner(a, phase, name) {
    const e = INNER[phase]; if (!a || !e) return; const t = this.t; if (phase === 'up' || phase === 'shield' || phase === 'heal') this.sing('inner', a); this.fx.inner(e, a, t, this.calm); if (phase === 'up') this.fx.lib({ vfx: 'aura' }, a, a, t, t + .3, this.calm, this.grouped); if (e.glow) a.rim = { col: colorsOf(e.color)[1], to: t + e.glow }; else if (phase === 'end') a.rim = null;
    if (name && phase !== 'breath') this.fx.word(name, a.x, a.y - 96, t, colorsOf(e.color)[0], { tag: 'inner' + a.key, dur: 1.4 });
  }

  // 特殊效果挂到人身上，到时候自己掉；最多三块，先丢短的
  affect(a, d) {
    if (!a) return; const t = this.t, e = EFFECTS[d.id] || { color: 'steel' }, left = d.secs - (d.at ? (performance.now() - d.at) / 1000 : 0), l = a.marks = (a.marks || []).filter(m => m.to > this.real && m.name !== d.name);
    if (a.rim && a.rim.by === d.name) a.rim = null; if (d.phase === 'end' || !(left > 0)) return; if (d.other) a.at = t;
    l.push({ name: d.name, text: d.id === 'poison' && !d.name.endsWith('毒') ? '毒·' + d.name : d.name, col: colorsOf(e.color), at: this.real, to: this.real + left, long: !!d.long }); if (l.length > 3) l.splice(Math.max(0, l.findIndex(m => !m.long)), 1);
    if (a.base === 'faint') return; if (e.rim) a.rim = { col: colorsOf(e.color)[1], to: t + left, by: d.name }; if (e.mark) this.fx.mark(e.mark, e.color, a, t, Math.min(left, 3), this.calm);
  }
  suit(hero, eq, live) {
    const h = this.hero, was = this.suitSig, w = eq && eq.weapon; if (w) { this.held = this.arm = w; this.emptyAt = null; } else if (eq && eq.known) { this.emptyAt ??= this.t; if (!live && !was || this.t - this.emptyAt >= 2) this.held = null; }
    h.dress = heroDress(hero, eq, this.held); if (!eq || !eq.known) return;
    const now = Object.fromEntries((eq.worn || []).map(x => [x.slot, x.name])); now.weapon = this.arm && this.arm.name; this.suitSig = { ...was, ...now }; if (!live || !was) return;   // 摘下又戴回同一件的不算换
    const on = Object.keys(now).filter(k => now[k] && now[k] !== was[k]), big = on.filter(k => k !== 'weapon'); if (!on.length) return;
    if (big.length) this.change(h); this.newGear = [...(this.t - (this.gearAt ?? -9) < 1.5 ? this.newGear || [] : []), ...on.map(k => now[k])]; this.gearAt = this.t; const l = this.newGear; this.fx.word('换上 ' + (l.length > 2 ? `${l.at(-1)} 等 ${l.length} 件` : l.join('、')), h.x, h.y - 98, this.t, '#ffe08a', { tag: 'gear', dur: 1.6 });
  }
  change(a) { a.changed = this.t; if (!this.calm) this.fx.burst(14, 'steel', a.x, a.y - 30, this.t, { rx: 26, ry: 50, an: -1.57, spread: .5, v0: 10, v1: 45, g: -30, l0: .3, l1: .7 }); }
  drop(a) { if (a.base !== 'faint') { a.base = 'faint'; a.fell = this.t; a.act = null; this.sing('fall', a, { main: a === this.hero || a === this.foe, foe: a !== this.hero }); if (!this.calm) this.fx.burst(9, 'steel', a.x, a.y - 2, this.t + .34, { rx: 40, ry: 2, an: -1.57, spread: 2.4, v0: 8, v1: 40, g: 60 }); } }
  posture(p) {
    this.pos = p; const h = this.hero, m = this.mission && this.mission.id, sit = /^(research|learn|practice|full_force|dazuo|jingzuo|tuna|study)$/.test(m || '') && p === 'stand';
    if (p === 'faint' || p === 'sleep') this.drop(h); else h.base = p === 'fight' ? 'guard' : p === 'meditate' || sit ? 'meditate' : this.combat ? 'guard' : 'stand';
  }

  // ---- 站位 ----
  home() { const s = this.scene, m = Math.max(0, (W - this.vw) / 2); return W / 2 + (s && !s.inside ? clamp(((s.id || 0) % 5 - 2) * 24, -m, m) : 0); }
  most() { return clamp(Math.floor(this.vw / 46), 4, MAXP); }   // 屏幕窄就少站几个，其余的写人数
  slotX(i, a) {   // 牲口身子长，离主角再远一点，免得头压在人身上；屏幕太窄时宁可尾巴出去一点
    const lim = Math.max(56, this.vw / 2 - 28), n = this.most(), o = SLOT[i % 8] * Math.min(1, lim / (n > 6 ? 183 : 134)), w = a ? bodyOf(a).half : 0;
    return this.home() + (w > 17 ? Math.sign(o) * Math.max(Math.abs(o), Math.min(w + 24, this.vw / 2 - w * .4)) : o);
  }
  reach() { return Math.min(66, this.vw * .22); }
  actor(p, i) { return { key: p.id || p.name, id: p.id, p, name: p.name, dress: npcDress(p), npc: p.npc, state: p.state, slot: i, x: 0, y: FOOT + (i === 4 || i === 5 ? -26 : i % 4 === 1 ? -11 : i % 4 === 2 ? 14 : 2), base: p.state === 'faint' ? 'faint' : 'stand', fell: -9, born: this.t }; }
  place(list, now) {
    const old = this.actors, m = new Map(), used = new Set(), n = {}, me = this.s && this.s.hero; list = list.filter(p => p && p.name && !(p.id && me && p.id === me.id));
    const rows = list.slice(0, this.most()).map(p => { const b = p.id || p.name; return [b + '#' + (n[b] = (n[b] || 0) + 1), p]; }); for (const [k] of rows) if (old.has(k)) used.add(old.get(k).slot);
    for (const [k, p] of rows) {
      let a = old.get(k); if (a) { a.state = p.state; a.gone = null; if (p.weapon !== undefined) this.rearm(a, p.weapon); this.reface(a, p.face); if (p.state === 'faint') this.drop(a); else a.base = a === this.foe || this.grouped && this.fights(a) ? 'guard' : 'stand'; }
      else { let i = 0; while (used.has(i)) i++; used.add(i); a = this.actor(p, i); a.x = a.tx = this.slotX(i, a); if (now) a.born = -9; }
      a.key = k; m.set(k, a);
    }
    for (const [k, a] of old) if (!m.has(k) && a.gone) m.set(k, a); if (this.foe && ![...m.values()].includes(this.foe)) m.set('foe', this.foe); this.actors = m; this.extra = Math.max(0, list.length - this.most()); if (this.combat || this.grouped) this.square();
  }
  arrive(p) {
    const live = [...this.actors.values()].filter(a => !a.gone); if (live.length >= this.most()) { this.extra++; return; } const u = new Set(live.map(a => a.slot)); let i = 0, q = 1; while (u.has(i)) i++;
    const a = this.actor(p, i), g = Math.sign(SLOT[i]); a.tx = this.slotX(i, a); a.x = a.tx + g * 50; while (this.actors.has((p.id || p.name) + '#' + q)) q++; a.key = (p.id || p.name) + '#' + q; this.actors.set(a.key, a); if (this.combat || this.grouped) this.square();
  }
  // 换一件兵器：衣服、站的地方都不动
  rearm(a, w) { const o = a.p.weapon; if ((o && o.name) === (w && w.name) && (o && o.kind) === (w && w.kind)) return; a.p = { ...a.p, weapon: w || null }; a.dress = npcDress(a.p); }
  // 知道了是男是女、多大年纪，或者老板改了形象：人在原地换个样子
  reface(a, face) { if (JSON.stringify(a.p.face || null) === JSON.stringify(face || null)) return; a.p = { ...a.p, face }; a.dress = npcDress(a.p); }
  find(d) { return [...this.actors.values()].filter(a => !a.gone && (d.id && a.id === d.id || a.name === d.name)).pop(); }
  leave(d) { const a = this.find(d); if (!a) { if (this.extra) this.extra--; return; } a.gone = { t: this.t, dead: d.dead }; if (d.dead) this.drop(a); else { const e = d.to && this.scene && this.scene.exits[d.to]; a.tx = e ? e.x : a.x + (a.x < this.hero.x ? -1 : 1) * 100; } }

  // 主要对手以外、也在跟我动手的人。没在场上的先给他站个位置；at 是最近一次动手，名字靠它显示
  another(name) {
    let a = this.find({ name }); if (!a || a.base === 'faint') { const u = new Set([...this.actors.values()].filter(b => !b.gone).map(b => b.slot)); let i = 0; while (u.has(i) && i < 7) i++; a = this.actor({ name, look: 'fighter', npc: true, weapon: this.arms[name] }, i); a.key = 'foe' + this.t + name; a.extra = true; a.x = a.tx = this.slotX(i, a); this.actors.set(a.key, a); if (this.combat) this.square(); }
    a.at = this.t; return a;
  }
  fight(e, now) {
    if (!e) return; if (this.ending) this.finish(this.ending.d); const n = e.name || '对手'; let a = this.find({ id: e.id, name: n });
    if (!a || a.base === 'faint') { a = this.actor({ name: n, look: e.look || 'fighter', species: e.species, npc: e.npc ?? true, weapon: e.weapon, face: e.face }, 1); a.key = 'foe' + this.t; a.extra = true; a.x = this.home() + this.reach() * 2.2; this.actors.set(a.key, a); }
    else if (e.weapon !== undefined) this.rearm(a, e.weapon);
    if (this.foe && this.foe !== a && this.foe.base !== 'faint' && !this.grouped) this.foe.base = 'stand'; this.foe = a; a.base = 'guard'; a.y = a.ty = FOOT + 2; this.combat = true; if (this.hero.base !== 'faint') this.hero.base = 'guard'; this.square(now);
    for (const b of this.queue.q) b.foe ||= a;
  }
  square(now) { if (this.grouped) return this.form(now); const h = this.home(), r = this.reach(); this.hero.tx = h - r; this.hero.ty = FOOT + 2; if (this.foe) this.foe.tx = h + r + Math.max(0, bodyOf(this.foe).half + 24 - 2 * r); for (const a of this.actors.values()) if (a !== this.foe && !a.gone) { const o = this.slotX(a.slot, a) - h; a.tx = h + Math.sign(o || 1) * Math.max(Math.abs(o), r + 62); if (now) a.x = a.tx; } if (now) { this.hero.x = this.hero.tx; if (this.foe) this.foe.x = this.foe.tx; } }
  // 组队：我们在左，对手在右，前后错开；看热闹的退到后排，画淡一点
  form(now) {
    const h = this.home(), r = this.reach() * .8, lim = this.vw / 2 - 20, k = clamp((lim - r) / 80, .4, 1), men = [...this.actors.values()].filter(a => !a.gone && a.base !== 'faint'), foes = men.filter(a => this.fights(a) && a.team !== 'ally').sort((a, b) => (b === this.foe) - (a === this.foe)), ours = [this.hero, ...men.filter(a => this.fights(a) && a.team === 'ally')];
    const put = (l, g) => { let more = 0; l.forEach((a, i) => { const [dx, dy] = RANK[i % RANK.length], wide = Math.max(0, bodyOf(a).half - 17); a.y0 ??= a.y; a.tx = h + g * Math.min(lim, r + dx * k + wide + more); a.ty = FOOT + dy; more += wide * 2; if (a !== this.hero) a.base = 'guard';
      if ((a.x - h) * g < -6) { a.x = a.tx; a.y = a.ty; a.born = this.t; } }); }; put(ours, -1); put(foes, 1);   // 站在对面那边的不走过去，直接到自己这边现身，免得从人身上穿过
    let n = 0; for (const a of men) if (!ours.includes(a) && !foes.includes(a)) { a.y0 ??= a.y; a.base = 'stand'; const g = n % 2 ? -1 : 1; a.tx = h + g * Math.min(lim, r + 30 + (n >> 1) * 34); a.ty = FOOT - 46; n++; }
    if (now) for (const a of [this.hero, ...men]) { a.x = a.tx; a.y = a.ty; }
  }
  // 组队打完：各回各位，临时补的人走开
  part() {
    for (const T of this.tracks.values()) if (T.beat && !T.beat.side && !this.main.beat) this.main.beat = T.beat; for (const T of this.tracks.values()) this.queue.q.push(...T.queue.q.filter(b => !b.side)); this.tracks.clear(); this.by = {};
    for (const a of this.actors.values()) { a.team = null; if (a.y0 != null) { a.ty = a.y0; a.y0 = null; } if (a.gone) continue; if (a !== this.foe && a.base !== 'faint') a.base = 'stand'; if (a.extra && a !== this.foe && this.t - (a.at ?? -99) > 5) a.gone = { t: this.t }; }
    if (this.combat) this.square(); else { this.hero.tx = this.home(); this.hero.ty = FOOT; for (const a of this.actors.values()) if (!a.gone) a.tx = this.slotX(a.slot, a); }
  }
  finish(d) {
    if (d.result === 'win') this.sing('win', this.hero); else if (d.result === 'faint' || d.result === 'death') this.sing('lose', this.hero);
    this.ending = null; const f = this.foe; this.hero.marks = (this.hero.marks || []).filter(m => m.long); if (f) { f.marks = []; f.rim = null; if (d.result === 'win') { this.drop(f); if (f.extra) f.gone = { t: this.t + .8, dead: true }; } else if (f.base !== 'faint') { f.base = 'stand'; if (f.extra) f.gone = { t: this.t }; } }
    for (const a of this.actors.values()) if (a.extra && a !== f && !a.gone && !(this.grouped && this.fights(a))) a.gone = { t: this.t };
    this.combat = false; this.foe = null; this.queue.settle(); if (d.result === 'faint' || d.result === 'death') this.drop(this.hero); else if (this.hero.base !== 'faint') this.posture(this.pos === 'fight' ? 'stand' : this.pos);
    if (this.grouped) return this.form(); this.hero.tx = this.home(); this.hero.ty = FOOT; for (const a of this.actors.values()) if (!a.gone) a.tx = this.slotX(a.slot, a);
  }

  // ---- 换房间 ----
  relay() { if (this.scene) layout(this.scene, this.home(), this.vw, this.bd?.door); }
  enter(room, via) {
    room ||= { id: 0, name: '', type: 'road', exits: [] }; this.arms = {}; this.room = room; this.scene = buildScene({ style: 'jiangnan', type: 'road', exits: [], ...room, id: room.id || hash(room.name || '') % 9973 + 1 }); this.bd = null; this.bdKey = null; this.relay();
    const h = this.hero, o = via && spot(opposite(via)); h.tx = this.home(); h.ty = FOOT; h.x = h.tx; h.y = h.ty;
    if (o) { const g = this.vw * .34; h.x += o.side === 'left' ? -g : o.side === 'right' ? g : (o.f - .5) * g * 1.4; h.y = o.side === 'back' ? HZ + 50 : o.side === 'front' ? FOOT + 34 : FOOT; } this.lastSwap = this.t;
  }
  swap(fast) {
    const r = this.pend; this.pend = null; if (!r) return; if (fast) this.sing('door', this.hero);
    if (fast && !this.calm && this.scene) { this.bare = true; this.draw(this.t, 0); this.bare = false; }   // 淡出用的旧画面不带路牌
    if (this.ending) this.finish(this.ending.d); this.combat = false; this.foe = null; for (const T of this.tracks.values()) { if (T.beat && T.beat.ult && !T.beat.side && !this.beat) this.beat = T.beat; this.queue.q.push(...T.queue.q.filter(b => !b.side)); } this.calmDown(); this.queue.settle(); this.actors.clear(); this.taunts.clear(); this.extra = 0; if (this.beat && !this.beat.ult) this.beat = null; if (!this.beat) this.fx.clear();
    if (fast && !this.calm) { this.old.width = this.vw; this.old.height = this.vh; this.old.getContext('2d').drawImage(this.lo, 0, 0); this.fade = this.t; }
    this.enter(r, r.via); this.place(this.pendPeople || (this.s && this.s.room === r && this.s.people) || [], true); this.pendPeople = null; if (this.hero.base !== 'faint') this.posture('stand');
    for (const b of [this.beat, ...this.queue.q]) if (b && b.foe) b.foe.x = b.foe.tx = this.home() + this.reach();   // 没演完的绝招接着演
  }
  step(dt) {
    const h = this.hero, t = this.t;
    if (this.emptyAt != null && this.held && t - this.emptyAt >= 2) this.suit(this.s.hero, this.s.equip, true);
    if (this.pend) {
      const r = this.pend, same = this.room && r.id === this.room.id && !r.moved, busy = this.all().some(T => T.beat && T.beat.ult && !T.beat.side || T.queue.q.some(b => b.ult && !b.side)) && t - this.pendAt < 2.5;
      if (same) { this.pend = null; this.room = r; const o = this.scene; if (Object.keys(o.exits).join() !== (r.exits || []).map(e => e.dir).join()) { const x = h.x, y = h.y; this.enter(r); h.x = x; h.y = y; if (this.combat) this.square(); } if (this.pendPeople) { this.place(this.pendPeople); this.pendPeople = null; } }
      else if (!this.trans && !busy && t - this.lastSwap > .6) {
        const e = this.scene && this.scene.exits[r.via]; if (this.ending) this.finish(this.ending.d);
        if (this.quick || !e || r.maze && this.room && this.room.maze) this.swap(true); else { this.sing('door', this.hero); this.trans = { k: 'out', t, dur: .5, g: e.side === 'left' ? -1 : 1 }; h.tx = e.x; h.ty = e.y; const far = this.vw * .34; if (Math.abs(h.tx - h.x) > far) h.x = h.tx - Math.sign(h.tx - h.x) * far; }
      }
    }
    if (this.trans) { const T = this.trans, k = (t - T.t) / T.dur; if (T.k === 'out' && k >= 1) { this.swap(false); this.trans = { k: 'in', t, dur: .4, g: T.g }; } else if (T.k === 'in' && k >= 1) this.trans = null; }
    if (this.crowd() !== this.grouped) { this.grouped = !this.grouped; if (this.grouped) this.form(); else this.part(); }
    if (this.ending && (!this.all().some(T => T.beat && !T.beat.side || T.queue.q.some(b => !b.side)) && t > this.ending.t + .1 || t > this.ending.t + 6)) this.finish(this.ending.d);
    let moving = false;
    for (const a of this.actors.values()) if (!a.sized && !bodyOf(a).wait) { a.sized = true; if (a.dress.species && !a.gone) { if (this.combat) this.square(); else a.tx = this.slotX(a.slot, a); if (t - a.born < 1 || a.born < 0) a.x = a.tx; } }   // 动物的图下载完才知道多宽，再站一次
    for (const a of [h, ...this.actors.values()]) {
      const dx = (a.tx ?? a.x) - a.x, dy = (a.ty ?? a.y) - a.y, L = Math.hypot(dx, dy * 2); a.walk = L > 1.5 && a.base !== 'faint'; if (a.walk) a.fast = a.fast && L > 6 || L > 58; else a.fast = false;
      if (a.walk) { const k = Math.min(1, (this.trans ? 330 : a.fast ? 230 : 120) * dt / L); a.x += dx * k; a.y += dy * k; if (t > (a.tread ?? 0)) { a.tread = t + (this.trans ? .19 : a.fast ? .21 : .31); this.sing('step', a, { main: a === h, fast: a.fast, inside: this.scene && this.scene.inside }); } if (Math.abs(dx) > 1) a.face = Math.sign(dx); moving = true; if (a.fast && !this.calm && Math.random() < dt * 16) this.fx.burst(1, 'steel', a.x - a.face * 8, a.y - 1, t, { an: -1.57 - a.face * .8, spread: .8, v0: 10, v1: 30, g: 40 }); }
      else if (a === h) a.face = this.combat || this.grouped ? 1 : a.face; else a.face = a === this.foe || this.grouped && a.team === 'foe' ? -1 : this.grouped && a.team === 'ally' ? 1 : a.x > h.x ? -1 : 1;
      if (a.act && t > a.act.at + a.act.dur) a.act = null; if (a.rim && t > a.rim.to) a.rim = null; if (a.gone && t - a.gone.t > (a.gone.dead ? 2.4 : .9)) { this.actors.delete(a.key); this.tracks.delete(a); }
    }
    for (const T of this.all()) this.play(T); this.taunts.step(); if (moving || this.taunts.busy() || this.combat || this.grouped || this.shouts.size || this.all().some(T => T.beat || T.queue.length) || this.fx.busy() || this.trans || this.pend || this.banner || this.fade != null || t - (this.bdAt || -9) < .6 || h.base === 'faint' && t - h.fell < 1) this.live = this.real + .4;
  }

  // ---- 演一拍 ----
  play(T) {
    const t = this.t; let b = T.beat;
    if (!b && T.queue.length) {
      const n = T.queue.q[0]; if (!n.ult && !n.side && !this.combat) return void T.queue.shift(); if ((n.side ? n.a : this.hero).walk && (n.side || this.combat) && t - n.at < (this.grouped ? .5 : 1)) return; if (t - n.at < .1 && !n.hits.length && !n.ult) return;
      T.queue.shift(); this.begin(n, T); b = n;
    }
    if (!b) return; const { p, a, d } = b, e = p.e, s = t - b.t0, n = p.shots * (b.twice ? 2 : 1);
    if (!b.quiet && !b.swung && s >= p.strike - .08) { b.swung = 1; if (a.base !== 'faint') a.act = { name: 'strike', at: t, dur: Math.max(.3, Math.min(.6, p.hit - p.strike + .34)), pose: e.pose, i: b.i }; this.sing('swing', a, this.noise(b)); if (a.dress && a.dress.needle && d !== a) this.fx.stitch(a, d, t, b.ult, this.calm); if (b.ult && !b.follow && e.shake && !this.calm) this.jolt(e.shake * .35); }
    while (!b.quiet && (b.shot || 0) < n && s >= p.strike + p.gap * (b.shot || 0) * (b.twice ? .5 : 1)) { if (b.shot) this.sing('shot', a, this.noise(b)); if (a.dress && a.dress.needle && !b.ult) b.shot = (b.shot || 0) + 1; else if (b.lib) b.shot++; else this.fx.release(e, b, a, d, t, b.shot++, n); }
    if (!b.landed && s >= p.hit) {
      b.landed = 1; if (!b.quiet && e.shape !== 'self' && !b.hits.some(h => h.res === 'dodge' || h.res === 'parry')) this.fx.impact(b.lib ? { ...e, hit: null } : e, b, a, d, t, this.calm);
      if (!b.hits.length && !b.quiet && e.shape !== 'self') { this.react(d, 'hit', .3, true); this.sing('hit', d, this.noise(b, { soft: true })); } b.hits.forEach((h, i) => this.suffer(b, h, i * .06)); if (e.mark && !b.quiet && !b.hits.some(h => h.res === 'dodge')) this.fx.mark(e.mark, e.color, d, t, e.markLast, this.calm);
      if (b.ult) { if (e.style === 'dual' || b.style === 'dual') this.dual[b.side ? a.key : b.by] = true; if (!this.calm && !b.follow && this.grouped) this.jolt(e.shake * .4); else if (!this.calm && !b.follow) { this.jolt(e.shake); this.hold = .07; this.flash = this.real; } }
    }
    if (s >= p.end) { b.over = 1; T.beat = null; }
  }
  begin(b, T = this.main) {
    const t = this.t, h = this.hero, foe = b.foe || this.foe || { key: '?', x: this.home() + this.reach(), y: FOOT + 2, face: -1, base: 'guard' }, me = b.by !== 'enemy'; T.beat = b; if (b.side) b.d = foe; else { b.a = me ? h : foe; b.d = me ? foe : h; } b.t0 = t; b.shot = 0; b.beast = b.a.dress && b.a.dress.bite || null; b.i = this.turn = (this.turn || 0) + 1; b.p = plan(b, T.queue.length, this.calm); this.size(b.a); this.size(b.d); const e = b.p.e, a = b.a; if (b.quiet) return;
    if (e.near && b.d !== a) { const used = new Set(this.all().map(T => T.beat).filter(q => q && q !== b && q.lane != null && q.d !== q.a && q.a.x < q.d.x === a.x < b.d.x).map(q => q.lane)); b.lane = 0; while (used.has(b.lane)) b.lane++; }
    if (b.other) a.at = t; const tag = b.other || b.side ? a.key : b.by, dk = b.side ? a.key : b.by;
    if (this.dual[dk] && !b.other && b.style !== 'dual') { this.dual[dk] = false; b.twice = true; }
    const many = this.grouped || b.side; if (many) this.shout(b, a); if (b.ult && !b.follow) { if (!many) this.yell(a, b.name || e.title); if (many) this.banner = null; else if (e.title) this.banner = { s: e.title, who: b.actor || a.name || '', col: colorsOf(e.color), at: this.real, dur: Math.max(.95, b.p.hit + .2), foe: !me, auto: b.auto }; else this.banner = null; if (!many) this.dim = { at: t, to: t + b.p.hit + .25, k: e.dim }; if (a.base !== 'faint') a.act = { name: 'charge', at: t, dur: b.p.strike, pose: e.pose }; this.fx.charge(e, a, t, b.p.charge, this.calm); b.lib = this.fx.lib(e, a, b.d, t, t + b.p.hit, this.calm, this.grouped); this.sing('charge', a, this.noise(b)); }
    else if (many) return;
    else if (b.auto && b.name) { const k = 'auto' + tag + b.name; if (t - (this.named[k] ?? -9) > AUTO.every) { this.named[k] = t; this.fx.word(b.name, a.x, a.y - over(a, 116), t, me ? colorsOf(e.color)[1] : '#ff9583', { tag: 'auto' + tag, dur: AUTO.last, big: AUTO.big, auto: true }); } }
    else { const s = b.name || (b.ult ? e.title : null); if (s && (b.ult || t - (this.named[tag] ?? -9) > .5)) { this.named[tag] = t; this.fx.word(s + (b.n > 2 ? ` ×${b.n}` : ''), a.x, a.y - over(a, 100), t, !me ? b.ult ? '#ff9583' : '#ffc9b8' : b.ult ? colorsOf(e.color)[1] : '#ffeeb4', { tag: 'name' + tag, dur: b.ult ? .8 : 1, big: b.ult ? 1.6 : 1 }); } }
  }
  // 组队时招名写在各人头上。绝招一条都不能少：同一个人连着放两个就叠两条；普通招名只有一条，绝招还亮着就不写
  shout(b, a) {   // 绝招一来就喊，不等动作排到；轮到动作时再续上
    const e = effectOf(b), tag = a.key, me = b.by !== 'enemy', s = b.name || (b.ult ? e.title : null), rank = b.ult ? 2 : b.auto ? 1 : 0, key = a.key + '#' + (rank === 2 ? s : rank), k = 'shout' + key, mine = [...this.shouts.values()].filter(q => q.a === a && this.real < q.at + q.dur); if (!s || b.follow && mine.some(q => q.s === s)) return;
    if (!rank && (mine.some(q => q.rank) || t0(this.named[tag], this.t) < .5) || rank === 1 && t0(this.named[k], this.t) < 1.2 || rank < 2 && mine.some(q => q.rank === 2 && q.s === s)) return;
    if (rank) this.shouts.delete(a.key + '#0'); if (rank === 2 && !b.follow) this.yell(a, s); this.named[tag] = this.named[k] = this.t; this.shouts.set(key, { key, a, rank, s: s + (b.n > 2 && !rank ? ` ×${b.n}` : ''), auto: !!b.auto, foe: !me, col: colorsOf(e.color), at: this.real, dur: rank === 2 ? 1.8 : rank ? 1.3 : 1 });
  }
  size(a) { if (a.dress) Object.assign(a, bodyOf(a)); }   // 身子中点和半宽，特效和扑击按它算
  jolt(k) { this.shake = { at: this.real, k }; }
  react(d, name, dur, soft) { if (d.base === 'faint' || !d.dress) return; if (this.beatOf(d)) return; d.act = { name, at: this.t, dur, soft }; }
  suffer(b, h, wait) {
    h.shown = 1; const d = b.d, t = this.t + wait, r = h.res || (h.dmg ? 'hit' : null), me = d === this.hero, w = RESULT[r]; if (!d) return; this.sing(r === 'control' ? 'bound' : r, d, this.noise(b, { crit: h.dmg && h.dmg.crit }), wait);
    if (r === 'dodge') { this.react(d, 'dodge', .45); this.fx.burst(this.calm ? 0 : 6, 'steel', d.x, d.y - 4, t, { an: -1.57, spread: 2.6, v0: 20, v1: 60 }); } else if (r === 'parry') { this.react(d, 'parry', .45); this.fx.play(w.sprite, w.color, d.x, d.y, t, w.last, { size: w.size, mid: d.mid }); if (!this.calm) this.fx.burst(w.sparks, w.color, d.x - (d.face || -1) * -12, d.y - (d.mid ?? 42) - 2, t); } else if (r === 'control') { this.react(d, 'bound', 1); this.fx.mark(w.mark, w.color, d, t, w.markLast, this.calm); } else if (r === 'hit') this.react(d, 'hit', b.ult ? .55 : .34);
    if (w && w.word) this.fx.word(w.word, d.x, d.y - over(d, 92), t, colorsOf(w.color)[0], { big: 1.2, dur: .7 });
    if (h.name) this.yell(d, h.name); if (h.name) this.fx.word(h.name, d.x, d.y - over(d, 136), t, me || d.team === 'ally' ? '#ffeeb4' : '#ffc9b8', { tag: 'guard' + d.key, big: AUTO.big, dur: 1.2 });   // 有名字的招架：名字写在“挡”上面（“挡”会往上飘 20），不像绝招那样放大字
    if (h.dmg && h.dmg.amount) this.fx.word(String(h.dmg.amount), d.x + (me ? -8 : 8), d.y - over(d, 102), t, h.dmg.crit || b.ult ? me ? '#ff5d4d' : '#ffb63a' : me ? '#ff8d7d' : '#fff3c9', { big: h.dmg.crit || b.ult ? 2 : 1.35, crit: h.dmg.crit, dur: b.ult ? 1.2 : .85 });
  }
  sideOf(a) { return a === this.hero || this.fights(a) && a.team === 'ally' ? -1 : this.fights(a) ? 1 : 0; }   // 我们在左 -1，对手在右 1
  // 往前扑多远。几个人同时扑一个人，后来的停在后面一点；对面有人先扑过来了，就在他跟前停住，不换位
  dash(b, a, dir, t) {
    const gap = q => 8 + (a.half ?? 17) + (q.half ?? 17); let far = Math.abs(b.d.x - a.x) - gap(b.d) - Math.ceil((b.lane || 0) / 2) * 26;
    if (this.grouped) for (const q of [this.hero, ...this.actors.values()]) if (q !== a && q !== b.d && !q.gone && q.base !== 'faint' && this.sideOf(q) === dir && (q.x - a.x) * dir > 0) far = Math.min(far, (q.x - a.x) * dir - gap(q) - Math.ceil((b.lane || 0) / 2) * 26);   // 打的是后排，就停在前排跟前，不从人身上穿过去
    if (this.grouped) for (const { beat: q } of this.all()) if (q && q !== b && q.lane != null && q.i < b.i && (q.a.x - a.x) * dir > 0 && q.a.x < q.d.x !== a.x < b.d.x) { this.shift(q.a, t); far = Math.min(far, (q.a.x + q.a.ox - a.x) * dir - gap(q.a)); }
    return Math.max(0, far);
  }
  // 出手的人往前扑、挨打的人往后退
  shift(a, t) {
    let x = 0, y = 0; const b = this.beatOf(a); if (b && !b.quiet && b.d !== a && b.p.e.near && a.base !== 'faint') { const p = b.p, s = t - b.t0, dir = a.x < b.d.x ? 1 : -1, far = this.dash(b, a, dir, t), i = clamp((s - p.charge) / Math.max(.05, p.strike - p.charge), 0, 1), o = clamp((s - p.hit - .08) / Math.max(.1, Math.min(.3, p.end - p.hit - .08)), 0, 1); x = dir * far * ease(i) * (1 - o * o); if (this.grouped) y = (b.d.y - a.y + (b.lane ? b.lane % 2 ? -12 : 12 : 0)) * ease(i) * (1 - o * o); if (b.p.e.pose === 'dash') y -= Math.sin(Math.min(1, i) * Math.PI) * 16; if (a.dress && a.dress.needle) y -= Math.sin(i * Math.PI * 3) * 13 * (1 - o); }   // 拿针的穿花步：忽高忽低地欺近
    const k = a.act; if (k && k.name === 'taunt') { const u = clamp((t - k.at) / k.dur, 0, 1); if (u < 1 && !this.calm) { if (k.angry) x += Math.round(Math.sin(t * 55)) * 2 * (1 - u); else { const hop = Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u * .5); x += (a.face || 1) * 9 * hop; y -= 7 * hop; } } } else if (k) { const u = clamp((t - k.at) / k.dur, 0, 1), g = -(a.face || 1); if (k.name === 'dodge') { x += g * 20 * Math.sin(u * Math.PI); y -= 13 * Math.sin(Math.min(1, u * 1.5) * Math.PI); } else if (k.name === 'hit') x += g * (k.soft ? 3 : 8) * (1 - u) * Math.min(1, u * 8); else if (k.name === 'charge' && !this.calm) x += Math.round(Math.sin(t * 60)) * .6 * u; }
    a.ox = x; a.oy = y;
  }

  // ---- 画 ----
  // 谁画在前面：放绝招的、绝招名还亮着的最前，其次是正在出手的，再按远近
  front(a) { const b = this.beatOf(a); if (b && b.ult && !b.quiet) return 2; for (const q of this.shouts.values()) if (q.a === a && q.rank === 2 && this.real < q.at + q.dur) return 2; return this.grouped && b && !b.quiet ? 1 : 0; }
  order() { return [this.hero, ...this.actors.values()].map(a => [a, this.front(a)]).sort((a, b) => a[1] - b[1] || a[0].y - b[0].y).map(q => q[0]); }
  shown(a) { const foe = a === this.foe; if (a.gone || !a.name || this.trans && a !== this.hero) return false; return a === this.hero || foe || a.dress && a.dress.species === 'unknown' || !(this.combat || this.grouped) || this.t - (a.at ?? -9) < 5 || this.grouped && this.fights(a) || this.taunts.names(a); }
  // 名字写多高（屏幕像素）。几个人挤在一处时，放绝招的原地写，别人的往上让
  names(sx, sy) {
    const u = this.u, done = []; for (const a of this.order().reverse()) {
      if (!this.shown(a)) { a.ny = null; continue; } const x = (a.x + (a.ox || 0) - this.cam) * this.Z + sx, w = a.name.length * u * 6 + u * 2; let y = (a.y + (a.oy || 0) - heightOf(a) - 7 - this.top) * this.Z + sy;
      if (this.combat || this.grouped) for (let n = 0; n < 12; n++) { const q = done.find(q => Math.abs(q.x - x) < q.w + w && Math.abs(q.y - y) < u * 13); if (!q) break; y = q.y - u * 13; } done.push({ x, y, w }); a.ny = y;
    }
  }
  frame(now) {
    const real = (now - this.t0) / 1000, idle = real > (this.live || 0), gap = this.calm && idle ? .25 : idle ? .083 : .03; if (real - this.last < gap && !this.dirty) return;
    let dt = Math.min(.12, Math.max(0, real - this.last)); this.last = this.real = real; this.dirty = false; if (this.hold > 0) { const k = Math.min(this.hold, dt); this.hold -= k; dt -= k; } this.t += dt; this.step(dt); if (this.scene) this.draw(this.t, dt);
  }
  ground() {
    const s = this.scene, ph = phaseOf(this.minutes()), wx = this.sky && this.sky.weather, k = `${s.key}|${ph}|${s.inside ? '' : wx}`; if (this.bdKey === k && this.bd) return this.bd;
    const n = backdrop(s, ph, wx); if (n && n !== this.bd) { if (this.bd && this.bdKey) { this.prev = this.bd; this.bdAt = this.t; } else this.prev = null; this.bd = n; this.relay(); } if (n) this.bdKey = k; return this.bd;
  }
  draw(t, dt) {
    const { vw, vh, top, Z, calm } = this, s = this.scene, h = this.hero, c = this.lo.getContext('2d'), m = this.men.getContext('2d'), g = this.ground(), wx = this.sky && this.sky.weather; this.cam = clamp(R(this.home() - vw / 2), 0, Math.max(0, W - vw)); const cam = this.cam;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.imageSmoothingEnabled = m.imageSmoothingEnabled = false; const back = q => { c.drawImage(q, -cam, -top); if (top < 0) c.drawImage(q, 0, 0, q.width, 1, -cam, 0, q.width, -top); }; if (g) back(g.cv); else { c.fillStyle = s.inside ? '#2c2622' : '#5f7f86'; c.fillRect(0, 0, vw, HZ - top); c.fillStyle = s.inside ? '#4a3c30' : '#6d7a56'; c.fillRect(0, HZ - top, vw, vh); }
    if (this.prev) { const k = (t - this.bdAt) / .5; if (k < 1) { c.globalAlpha = 1 - k; back(this.prev.cv); c.globalAlpha = 1; } else this.prev = null; }
    const D = this.dim, dim = D ? D.k * clamp((t - D.at) / .15, 0, 1) * clamp((D.to + .3 - t) / .3, 0, 1) : 0; if (D && t > D.to + .3) this.dim = null;
    // 走路换场时整块路牌都不画：字写在大画布上，盖不住也擦不掉，单剩一块空木板更难看
    const signs = this.trans || this.bare ? [] : this.clear(this.signs(s)); for (const q of signs) this.board(c, q); if (dim) { c.fillStyle = `rgba(9,6,22,${dim})`; c.fillRect(0, 0, vw, vh); }
    c.save(); c.translate(-cam, -top); this.fx.draw(c, t, true); c.restore();
    const list = this.order(); m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, vw, vh); m.save(); m.translate(-cam, -top); for (const a of list) this.fig(m, a, t, false); m.restore();
    if (g && g.shade[1] > .02 && !dim) { m.globalCompositeOperation = 'source-atop'; m.globalAlpha = g.shade[1]; m.fillStyle = `rgb(${g.shade[0]})`; m.fillRect(0, 0, vw, vh); m.globalAlpha = 1; m.globalCompositeOperation = 'source-over'; } c.drawImage(this.men, 0, 0);
    c.save(); c.translate(-cam, -top); this.fx.draw(c, t, false); if (h.base === 'meditate' && !h.walk && !calm) for (let i = 0; i < 7; i++) { const v = (t * .3 + i / 7) % 1; c.fillStyle = `rgba(190,240,200,${.8 * (1 - v)})`; c.fillRect(R(h.x + Math.sin(i * 2.4 + v * 5) * 20), R(h.y - 6 - v * 64), v < .4 ? 2 : 1, 2); } c.restore();
    this.air(c, t, s.inside ? null : wx, g && g.air);
    if (this.flash != null) { const k = 1 - (this.real - this.flash) / .13; if (k > 0) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,240,210,${k * .28})`; c.fillRect(0, 0, vw, vh); c.globalCompositeOperation = 'source-over'; } else this.flash = null; }
    if (this.fade != null) { const k = 1 - (t - this.fade) / .24; if (k > 0) { c.globalAlpha = k; c.drawImage(this.old, 0, 0); c.globalAlpha = 1; } else this.fade = null; } if (this.trans) this.wipe(c, t);
    // 放大到屏幕，再写字
    const C = this.c; let sx = 0, sy = 0; if (this.shake) { const k = 1 - (this.real - this.shake.at) / .32; if (k > 0) { const q = this.shake.k * 5 * k * k; sx = R(Math.sin(this.real * 97) * q) * Z; sy = R(Math.cos(this.real * 83) * q * .7) * Z; } else this.shake = null; }
    C.setTransform(1, 0, 0, 1, 0, 0); C.globalAlpha = 1; C.imageSmoothingEnabled = false; if (sx || sy) C.drawImage(this.lo, 0, 0, vw * Z, vh * Z); C.drawImage(this.lo, sx, sy, vw * Z, vh * Z);
    for (const q of signs) this.text(q.s, (q.X + q.w / 2) * Z + sx, (q.y + q.hh / 2) * Z + sy, this.u, '#fbe9c2', { a: 1 - dim * .9, edge: '#2a1a10' });
    this.names(sx, sy); for (const a of list) { this.label(a, sx, sy); this.badges(C, a, sx, sy); } this.speak(C, sx, sy); this.words(sx, sy, t); if (this.banner) this.plate(C); if (this.shouts.size) this.cries(C, sx, sy); this.taunts.draw(C, sx, sy);
    if (this.extra && !this.combat) { const m = vw / 2, y = signs.reduce((y, q) => q.X < m + 34 && q.X + q.w > m - 34 && q.y + q.hh > vh - 18 ? Math.min(y, q.y - 7) : y, vh - 9); this.text(`此处还有 ${this.extra} 人`, this.cv.width / 2, y * Z, this.u, '#f4f1e2'); }   // 底下有路牌就写在牌子上方 C.setTransform(1, 0, 0, 1, 0, 0);
  }
  fig(m, a, t) {
    this.shift(a, t); let f = 1; if (a.born > 0) f = clamp((t - a.born) / .35, 0, 1); if (a.gone) f = 1 - clamp((t - a.gone.t - (a.gone.dead ? 1.4 : .2)) / .7, 0, 1); const x = a.x + a.ox, y = a.y + a.oy, k = a.act, b = this.beatOf(a), o = { fade: this.grouped && a !== this.hero && !this.fights(a) ? f * .5 : f };
    if (k && k.name === 'hit' && !k.soft && !this.calm) o.flash = clamp(1 - (t - k.at) / .12, 0, 1) * (k.dur > .5 ? .8 : .42);   // 普通招打得密，闪白要轻
    if (a.rim) { o.rim = a.rim.col; o.rimA = Math.min(.85, a.rim.to - t) * (this.calm ? .7 : .7 + .3 * Math.sin(t * 5)); } if (k && k.name === 'charge' && b && b.p) { o.rim = colorsOf(b.p.e.color)[1]; o.rimA = .9; }
    if (b && b.ult && Math.abs(a.ox) > 6) for (const q of [.6, .3]) drawFigure(m, a, t, a.x + a.ox * q, y, { ghost: colorsOf(b.p.e.color)[1], fade: q * .6 }); if (b && b.twice) for (const q of [-1, 1]) drawFigure(m, a, t, x + q * 15, y - 3, { ghost: '#8fe0ff', fade: .5 });
    if (a.dress && a.dress.needle && !this.calm && (Math.abs(a.ox) > 6 || k && k.name === 'strike' && t < k.at + k.dur)) for (const [q, up] of [[30, -9], [17, 7]]) drawFigure(m, a, t, x - (a.face || 1) * q, y + up, { ghost: q > 20 ? '#8c0f33' : '#ff4058', fade: .34 * f });
    drawFigure(m, a, t, x, y, o);
  }
  // 单打时两人之间那一段：出招会扑过去，牌子立在中间一定被踩到
  lane() { const a = this.hero, b = this.foe; if (!this.combat || this.grouped || !b || b.gone) return null; const X = [a, b].map(q => (q.tx ?? q.x) - this.cam), Y = [a, b].map(q => (q.ty ?? q.y) - this.top); return [Math.min(...X) - 16, Math.min(...Y) - 70, Math.max(...X) + 16, Math.max(...Y) + 4]; }
  // 组队时场子中间都是人和招名，挡着他们的路牌先收起来，打完再立；单打时躲不开的也收
  clear(signs) {
    const L = this.lane(); if (L) signs = signs.filter(q => q.X >= L[2] || q.X + q.w <= L[0] || q.y >= L[3] || q.y + q.hh <= L[1]);
    if (!this.grouped) return signs; const men = [this.hero, ...this.actors.values()].filter(a => a === this.hero || this.fights(a)), X = men.map(a => (a.tx ?? a.x) - this.cam), Y = men.map(a => (a.ty ?? a.y) - this.top), l = Math.min(...X) - 24, r = Math.max(...X) + 24, t = Math.min(...Y) - 120, b = Math.max(...Y) + 6;
    return signs.filter(q => q.X + q.w < l || q.X > r || q.y + q.hh < t || q.y > b);
  }
  // 路牌摆哪儿：先照出口方位，再躲开面板、人物和别的牌子；原来的地方还空着就不挪，免得跳来跳去
  signs(s) {
    const C = this.c, { Z, u, cam, top, vw, vh } = this, hh = Math.ceil(u * 12 / Z) + 6, k = this.cv.width / (this.cv.clientWidth || 1) / Z, hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const ui = (this.blocks || []).map(b => [b[0] * k - 2, b[1] * k - 2, b[2] * k + 2, b[3] * k + 2]), men = [this.hero, ...this.actors.values()].filter(a => !a.gone).map(a => { const x = (a.tx ?? a.x) - cam, y = a.y - top, w = this.combat && a !== this.hero && a !== this.foe ? 14 : Math.max(16, a.dress.species ? bodyOf(a).half : 0, a.name.length * u * 6 / Z); return [x - w, y - heightOf(a) - 14, x + w, y + 4]; }), L = this.lane(), done = []; if (L) men.push(L);
    C.font = `${u * 12}px ${FONT}`;
    return Object.values(s.exits).map(e => {
      const w = Math.ceil(C.measureText(e.label).width / Z) + 10, side = e.side === 'left' || e.side === 'right', all = w + (side ? 7 : 0), ends = vh - hh - (e.side === 'front' ? 8 : 3), x0 = e.side === 'left' ? 4 : e.side === 'right' ? vw - 4 - all : clamp(R(e.sx - cam - w / 2), 4, vw - w - 4), y0 = clamp(e.sy - top - hh / 2, 8, ends) | 0;
      const box = (x, y) => [x - 2, y - (e.side === 'back' ? 8 : 2), x + all + 2, y + hh + (e.side === 'front' ? 8 : 3)], bad = (x, y) => (ui.some(b => hit(box(x, y), b)) ? 100 : 0) + (done.some(b => hit(box(x, y), b)) ? 60 : 0) + (men.some(b => hit(box(x, y), b)) ? 30 : 0);
      const key = [vw, vh, w, x0, y0].join(); let q = e.spot; if (!q || q.key !== key || bad(q.x, q.y)) {
        const [up, down, wide] = side ? [110, 80, 0] : e.side === 'back' ? [90, 24, 150] : [50, 6, 150]; let best = null;
        for (let dy = -up; dy <= down; dy += 3) for (let dx = -wide; dx <= wide; dx += 6) { const x = x0 + dx, y = y0 + dy; if (x < 4 || x + all > vw - 4 || y < 8 || y > ends) continue; const cost = Math.abs(dx) + Math.abs(dy) * 1.4 + bad(x, y) * 10; if (!best || cost < best.cost) best = { x, y, cost, key }; }
        q = e.spot = best || { x: x0, y: y0, key };
      }
      done.push(box(q.x, q.y)); return { s: e.label, side: e.side, X: e.side === 'left' ? q.x + 7 : q.x, y: q.y, w, hh };
    });
  }
  // 路牌的木板；字等放大以后再写
  board(c, { side, X, y, w, hh }) {
    const r = (a, b, p, q, col) => { c.fillStyle = col; c.fillRect(a, b, p, q); };
    if (side !== 'front') { r(X + (w >> 1) - 2, y + hh, 4, side === 'back' ? 9 : 15, '#2a1a10'); r(X + (w >> 1) - 1, y + hh, 2, side === 'back' ? 8 : 14, '#7a5231'); }
    r(X - 1, y, w + 2, hh, '#2a1a10'); r(X, y - 1, w, hh + 2, '#2a1a10'); r(X, y, w, hh, '#6b452a'); r(X, y, w, 1, '#a87647'); r(X, y + hh - 1, w, 1, '#4a2e1b');
    for (let i = 0; i < 5; i++) { if (side === 'left') r(X - 2 - i, y + (hh >> 1) - 5 + i, 1, 10 - i * 2, '#f0c060'); else if (side === 'right') r(X + w + 1 + i, y + (hh >> 1) - 5 + i, 1, 10 - i * 2, '#f0c060'); else { const up = side === 'back'; r(X + (w >> 1) - 5 + i, up ? y - 3 - i : y + hh + 1 + i, 10 - i * 2, 1, '#f0c060'); } }
  }
  // 飘起来的数字。碰到绝招大字条或上方面板就往下让，让到名字下面，几个数字之间也不压；让过的不再跳回去
  words(sx, sy, t) {
    const C = this.c, u = this.u, cw = this.cv.width, dp = cw / (this.cv.clientWidth || cw), wall = (this.blocks || []).filter(b => b[1] * dp < this.cv.height * .4).map(b => b.map(v => v * dp)), put = [], B = this.banner && this.real - this.banner.at <= this.banner.dur && this.band();
    if (B) wall.push([0, B.y - B.hh * .72 - B.st - u * 16, cw, B.y + B.hh * .72 + B.st]);
    const names = [this.hero, ...this.actors.values()].filter(a => a && a.ny != null && this.shown(a)).map(a => { const x = (a.x + (a.ox || 0) - this.cam) * this.Z + sx, w = a.name.length * u * 6 + u; return [x - w, a.ny - u * 7, x + w, a.ny + u * 7]; });
    this.fx.drawWords((w, k, z, dy, al) => {
      const s = (w.crit ? '暴击 ' : '') + w.s, y0 = (w.y - this.top + dy) * this.Z + sy, f = u * w.big, h = f * 6 + u; C.font = `${Math.max(8, R(f * 12))}px ${FONT}`; const half = C.measureText(s).width / 2, x = clamp((w.x - this.cam) * this.Z + sx, Math.min(half + u * 3, cw / 2), Math.max(cw - half - u * 3, cw / 2));
      let y = y0 + (w.low || 0); for (let n = 0; n < 12; n++) { const q = [...wall, ...(w.low ? [...names, ...put] : put.filter(q => q.low))].find(q => q[0] < x + half && q[2] > x - half && q[1] < y + h && q[3] > y - h); if (!q) break; y = q[3] + h + 1; w.low = y - y0; }
      const box = [x - half, y - h, x + half, y + h]; box.low = w.low; put.push(box); this.text(s, x, y, f * z, w.col, { a: al, auto: w.auto });
    }, t);
  }
  // 描边像素字。z 是 12 像素的几倍
  text(s, x, y, z, col, o = {}) {
    const C = this.c, px = Math.max(8, R(z * 12)), e = Math.max(1, R(z)); if ((o.a ?? 1) <= .02) return; C.font = `${px}px ${FONT}`; C.textAlign = 'center'; C.textBaseline = 'middle'; C.globalAlpha = o.a ?? 1; const w = C.measureText(s).width / 2, m = this.u * 3; if (w * 2 < this.cv.width - m * 2) x = clamp(x, w + m, this.cv.width - w - m); x = R(x); y = R(y);
    C.fillStyle = o.edge || '#14101c'; for (const [p, q] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) C.fillText(s, x + p * e, y + q * e); C.fillStyle = col; C.fillText(s, x, y); if (o.auto) this.chip(C, '自动', x + w + this.u * 3, y - R(px * .3), Math.max(this.u * .8, z * .3), o.a ?? 1); C.globalAlpha = 1;
  }
  // 小牌：深底彩边。x 是左边，y 是中线；放不下就往左收
  chip(C, s, x, y, z, a, col = ['#14240f', '#b9f27c', '#e9ffd0']) {
    C.font = `${Math.max(8, R(z * 12))}px ${FONT}`; const w = R(C.measureText(s).width + z * 8), h = R(z * 16), e = Math.max(1, R(z)); x = R(clamp(x, e, Math.max(e, this.cv.width - w - e))); y = R(y - h / 2);
    C.globalAlpha = a; C.fillStyle = col[1]; C.fillRect(x - e, y - e, w + e * 2, h + e * 2); C.fillStyle = col[0]; C.fillRect(x, y, w, h); C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillStyle = col[2]; C.fillText(s, x + R(w / 2), y + R(h / 2)); C.globalAlpha = 1; return w;
  }
  // 脚下的特殊效果，一行一块
  badges(C, a, sx, sy) {
    if (a.gone || !a.marks || !a.marks.length || this.trans) return; a.marks = a.marks.filter(m => m.to > this.real); const u = this.u, x = (a.x + (a.ox || 0) - this.cam) * this.Z + sx, half = u * 8 + Math.max(1, R(u)), dp = this.cv.width / (this.cv.clientWidth || this.cv.width), L = a.marks.map(m => { C.font = `${Math.max(8, R(u * 12))}px ${FONT}`; return [m, C.measureText(m.text).width + u * 8]; }), wide = Math.max(...L.map(l => l[1])) / 2;
    // 下面有按钮、播报或者到了画面底边，整叠往上让，盖住小腿也比看不见字好
    let y = (a.y + 7 - this.top) * this.Z + sy; const low = Math.min(this.cv.height, ...(this.blocks || []).filter(b => b[0] * dp < x + wide && b[2] * dp > x - wide && b[3] * dp > y && b[1] * dp > y - this.Z * 40).map(b => b[1] * dp)); y = Math.min(y, low - u * 3 - half - (L.length - 1) * u * 20);
    for (const [m, w] of L) { this.chip(C, m.text, x - w / 2, y, u, .92 * clamp((m.to - this.real) / .3, 0, 1) * clamp((this.real - m.at) / .1, .3, 1), ['#17131f', m.col[1], m.col[0]]); y += u * 20; }
  }
  label(a, sx, sy) {
    if (!this.shown(a)) return; const me = a === this.hero, foe = a === this.foe, pal = this.grouped && a.team === 'ally' && this.fights(a), on = !me && !foe && (this.t - (a.at ?? -9) < 5 || this.grouped && this.fights(a)), s = a.name.slice(0, 8) + (a.state === 'offline' ? '（离线）' : '');
    this.text(s, (a.x + (a.ox || 0) - this.cam) * this.Z + sx, a.ny ?? (a.y - heightOf(a) - 7 - this.top) * this.Z + sy, this.u, me ? '#ffe7a6' : pal ? '#a9f0c8' : foe || on ? '#ffb5a2' : a.npc === false ? '#b9ece2' : '#f6f3e6', { a: a.y < FOOT - 20 && !me ? .85 : 1 });
  }
  // 头顶一句话：没打架时才写，写在名字上面
  speak(C, sx, sy) {
    if (this.combat || !this.talk) this.talk = new Talk(); if (this.combat || this.taunts.has(this.hero)) return; const s = this.talk.next(said(this.mission), this.real); if (!s) return; const a = this.hero, u = this.u, p = u * 4, h = u * 15; C.font = `${Math.max(8, R(u * 12))}px ${FONT}`;
    const L = lines(s, Math.min(this.cv.width - u * 24, u * 260), q => C.measureText(q).width), w = Math.max(...L.map(q => C.measureText(q).width)) + p * 2, x = clamp((a.x + (a.ox || 0) - this.cam) * this.Z + sx, w / 2 + p, this.cv.width - w / 2 - p), y = R(Math.max(u * 6 + h * L.length, (a.y - heightOf(a) - 7 - this.top) * this.Z + sy - u * 13));
    C.globalAlpha = .78; C.fillStyle = '#14101c'; C.fillRect(R(x - w / 2), y - h * L.length, R(w), h * L.length + u * 2); C.globalAlpha = 1; L.forEach((q, i) => this.text(q, x, y - h * (L.length - i - .5) + u, u, '#fff3c9'));
  }
  // 组队时各人头上的招名。先摆绝招，再摆普通招；挤到一起就往上让，牵一条线指回本人
  cries(C, sx, sy) {
    const u = this.u, cw = this.cv.width, dp = cw / (this.cv.clientWidth || cw), roof = (this.inset || 0) * dp + u * 3, done = [], hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], X = a => (a.x + (a.ox || 0) * .3 - this.cam) * this.Z + sx, Y = a => a.ny ?? (a.y - heightOf(a) - 7 - this.top) * this.Z + sy;
    for (const a of [this.hero, ...this.actors.values()]) if (a.name && !a.gone && (a === this.hero || this.fights(a))) { const w = a.name.length * u * 6 + u * 2; done.push([X(a) - w, Y(a) - u * 8, X(a) + w, Y(a) + u * 7]); }
    for (const q of [...this.shouts.values()].sort((a, b) => b.rank - a.rank || a.at - b.at)) {
      const k = this.real - q.at, a = q.a; if (k > q.dur || a.gone && !a.gone.dead) { this.shouts.delete(q.key); continue; }
      const z = q.rank === 2 ? Math.min(u * 2, Math.max(u * 1.5, cw * .3 / 12 / Math.max(2, q.s.length))) : q.rank ? u * 1.5 : u, px = Math.max(8, R(z * 12)), al = clamp((q.dur - k) / .25, 0, 1), pop = this.calm ? 1 : 1 + .5 * (1 - clamp(k / .14, 0, 1)); C.font = `${px}px ${FONT}`; const tip = q.auto ? u * 26 : 0, w = C.measureText(q.s).width + u * 10 + tip, h = px + u * 6, x = clamp(X(a) - w / 2, u * 2, Math.max(u * 2, cw - w - u * 2));
      let y = Y(a) - u * 11 - h; const at = y => [x - u, y - u, x + w + u, y + h + u]; for (let n = 0; n < 40; n++) { const b = done.find(b => hit(at(y), b)); if (!b) break; y = b[1] - h - u * 2; } if (y < roof) { y = roof; for (let n = 0; n < 40; n++) { const b = done.find(b => hit(at(y), b)); if (!b) break; y = b[3] + u * 2; } } done.push(at(y));
      const [lt, md] = q.foe ? [FOE.text, FOE.line] : q.col; if (q.rank) { C.globalAlpha = al * (q.rank === 2 ? .86 : .7); C.fillStyle = md; C.fillRect(R(x - u), R(y - u), R(w + u * 2), R(h + u * 2)); const lo = Y(a) - u * 9; if (lo > y + h + u) C.fillRect(R(clamp(X(a), x + u, x + w - u) - u / 2), R(y + h), Math.max(1, R(u)), R(lo - y - h)); C.fillStyle = q.foe ? FOE.bg : '#0c0916'; C.fillRect(R(x), R(y), R(w), R(h)); C.globalAlpha = 1; }
      this.text(q.s, x + (w - tip) / 2, y + h / 2, z * pop, q.rank ? lt : q.foe ? foeName : plainName, { a: al }); if (q.auto) this.chip(C, '自动', x + w - tip, y + h / 2, u * .8, al);
    }
  }
  // 绝招大字。inset 是上方面板占到多低（网页像素），大字躲在它下面，也不压到两人的名字，地方不够就把字缩小。side：竖屏时小地图从哪儿开始，大字写在它左边
  band() {
    const B = this.banner, cw = this.cv.width, ch = this.cv.height, n = Math.max(2, B.s.length), dp = cw / (this.cv.clientWidth || cw), room = this.side ? this.side * dp - this.u * 4 : cw, mid = room / 2, up = (this.inset || 0) * dp + this.u * (B.foe ? 25 : 17), low = Math.min(...[this.hero, this.foe].filter(Boolean).map(a => (Math.min(a.y, FOOT) - heightOf(a) - 9 - this.top) * this.Z - this.u * 7)), U = Math.max(this.u + 1, Math.floor(Math.min(room * (this.side ? .94 : .74) / n, ch * .15, (low - up) / 1.5) / 12)), hh = U * 12, y = R(Math.max(up + hh * .72, Math.min(ch * .31, low - hh * .75))); return { U, hh, y, mid, st: Math.max(2, this.Z) };
  }
  plate(C) {
    const B = this.banner, k = this.real - B.at, cw = this.cv.width; if (k > B.dur) { this.banner = null; return; } const i = this.calm ? 1 : ease(clamp(k / .16, 0, 1)), o = clamp((B.dur - k) / .22, 0, 1), { U, hh, y, mid, st } = this.band(), [lt, md, dk] = B.foe ? [FOE.text, FOE.line, FOE.streak] : B.col;
    C.globalAlpha = (B.foe ? .9 : .72) * o; C.fillStyle = B.foe ? FOE.bg : '#0c0916'; const wide = R(cw * i), x0 = B.foe ? cw - wide : 0; C.fillRect(x0, y - R(hh * .72), wide, R(hh * 1.44)); C.globalAlpha = o; C.fillStyle = md; C.fillRect(x0, y - R(hh * .72) - st, wide, st); C.fillRect(x0, y + R(hh * .72), wide, st); C.fillStyle = dk; for (let q = 0; q < 26; q++) { const w = R(cw * (.05 + rnd(q) * .16)), X = ((rnd(q + 40) * cw * 1.3 + (this.calm ? 0 : k * cw * (.7 + rnd(q + 9))) * (B.foe ? -1 : 1)) % (cw * 1.3) + cw * 1.3) % (cw * 1.3) - cw * .15; C.fillRect(R(X), y - R(hh * .62) + R(rnd(q + 80) * hh * 1.2 / st) * st, w, st); }
    const off = (1 - i) * cw * .3 * (B.foe ? 1 : -1), z = U * (1 + (1 - i) * .5); this.text(B.s, mid + off + U, y + U, z, dk, { a: o, edge: dk }); this.text(B.s, mid + off, y, z, lt, { a: o, edge: B.foe ? FOE.edge : '#1a0f14', auto: B.auto }); if (B.foe) this.tag(C, B.who || '对手', mid, y - R(hh * .72) - st, o * i); else if (B.who) this.text(B.who, mid, y - R(hh * .72) - this.u * 9, this.u, md, { a: o * i });
  }
  // 敌人的名牌：红底，前面一个“敌”字，压在大字条的上沿。y 是牌子的下边
  tag(C, who, x, y, a) {
    const u = this.u, z = u * 1.5, h = u * 20, s = who.slice(0, 8); C.font = `${R(z * 12)}px ${FONT}`; const w = C.measureText(s).width + u * 12, k = h, all = w + k; x = R(clamp(x - all / 2, u * 3, this.cv.width - all - u * 3)); y = R(y - h);
    C.globalAlpha = a; C.fillStyle = FOE.edge; C.fillRect(x - u, y - u, R(all) + u * 2, h + u); C.fillStyle = FOE.tag; C.fillRect(x, y, R(all), h); C.fillStyle = FOE.tagText; C.fillRect(x, y, k, h);
    C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillStyle = FOE.bg; C.fillText('敌', x + R(k / 2), y + R(h / 2)); C.fillStyle = FOE.tagText; C.fillText(s, x + k + R(w / 2), y + R(h / 2)); C.globalAlpha = 1;
  }
  // 换地方：一格一格盖上去
  wipe(c, t) { const T = this.trans, u = clamp((t - T.t) / T.dur, 0, 1), k = T.k === 'out' ? clamp((u - .35) / .65, 0, 1) : 1 - u, { vw, vh } = this; if (k <= 0) return; c.fillStyle = '#14141f'; if (this.calm) { c.globalAlpha = k; c.fillRect(0, 0, vw, vh); c.globalAlpha = 1; return; } const S = 16; for (let x = 0; x * S < vw; x++) for (let y = 0; y * S < vh; y++) { let q = x * S / vw; if ((T.g < 0) === (T.k === 'out')) q = 1 - q; if (T.k === 'in') q = 1 - q; if (k * 1.4 > (1 - q) * .9 + rnd(x * 31 + y * 7) * .4) c.fillRect(x * S, y * S, S, S); } }
  air(c, t, wx, kind) {
    if (this.calm) return; const { vw, vh } = this;
    if (wx === 'rain' || wx === 'storm') { const n = wx === 'storm' ? 110 : 70; for (let i = 0; i < n; i++) { const s = 1 + rnd(i) * .6, y = ((rnd(i + 200) + t * s * 1.3) % 1) * (vh + 20) - 10, x = (rnd(i + 400) * (vw + 60) - y * .18 + 60) % (vw + 40); c.fillStyle = i % 3 ? 'rgba(190,212,235,.45)' : 'rgba(225,238,250,.6)'; c.fillRect(R(x), R(y), 1, 7); c.fillRect(R(x) - 1, R(y) + 6, 1, 4); } if (wx === 'storm') { const q = t % 7; if (q < .07 || q > .14 && q < .2) { c.fillStyle = 'rgba(225,232,255,.26)'; c.fillRect(0, 0, vw, vh); } } return; }
    if (wx === 'snow') { for (let i = 0; i < 80; i++) { const s = i % 4 ? 1 : 2, y = ((rnd(i) + t * (.05 + rnd(i + 9) * .07)) % 1) * vh, x = (rnd(i + 300) * vw + Math.sin(t * .8 + i) * 8 + vw) % vw; c.fillStyle = 'rgba(248,251,255,.88)'; c.fillRect(R(x), R(y), s, s); } return; }
    if (wx === 'fog') for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { c.fillStyle = 'rgba(226,234,234,.055)'; const w = 200 + i * 40, x = ((i * 170 + t * (5 + i * 2)) % (vw + w * 2)) - w; c.fillRect(R(x - j * 9), 215 - this.top + i * 24 + j * 3 - 40, w + j * 18, 30 - j * 2); }
    if (!kind) return; const A = AIR[kind], n = A.n; for (let i = 0; i < n; i++) { const v = (rnd(i) + t * A.v * (.6 + rnd(i + 5))) % 1, x = ((rnd(i + 70) * vw + v * A.dx + Math.sin(t * A.w + i * 2) * A.sway) % vw + vw) % vw, y = A.up ? vh * (1 - v) : A.hover ? vh * (.35 + rnd(i + 33) * .5) + Math.sin(t * .9 + i) * 8 : v * vh; c.globalAlpha = A.a * (A.blink ? .5 + .5 * Math.sin(t * 2.2 + i * 1.7) : Math.min(1, v * 6, (1 - v) * 6)); c.fillStyle = A.c[i % A.c.length]; c.fillRect(R(x), R(y), A.s[i % A.s.length], A.up || A.hover ? A.s[i % A.s.length] : 1 + (Math.sin(t * 5 + i) > 0 ? 1 : 0)); } c.globalAlpha = 1;
  }
  shot() { return this.cv; }
}
// 飘在空中的东西：n 多少个 / v 快慢 / dx 横着飘多远 / sway 摇摆 / up 往上 / hover 原地浮动 / blink 忽明忽暗
const AIR = {
  petal: { n: 22, v: .06, dx: 90, w: .9, sway: 10, a: .95, c: ['#ffc4d4', '#ff9fb9', '#ffe3ea'], s: [3, 2] }, leaf: { n: 10, v: .06, dx: 60, w: .8, sway: 12, a: .8, c: ['#b7cf6a', '#7fa84e'], s: [3, 2] }, maple: { n: 18, v: .06, dx: 80, w: .8, sway: 12, a: .95, c: ['#e8603a', '#f2a23c', '#c23b2b'], s: [3, 2] }, gold: { n: 14, v: .05, dx: 80, w: .8, sway: 10, a: .9, c: ['#f0c65a', '#d99a3a'], s: [3, 2] },
  ember: { n: 20, v: .12, dx: 20, w: 2, sway: 7, up: true, a: .9, c: ['#ffd06a', '#ff7a2a'], s: [1, 2, 1] }, wisp: { n: 12, v: .03, dx: 0, w: .5, sway: 16, hover: true, blink: true, a: .7, c: ['#a9f0e0', '#8fc6ff'], s: [1, 2] }, fly: { n: 14, v: .03, dx: 0, w: .4, sway: 20, hover: true, blink: true, a: .9, c: ['#f4f08a', '#ffd27a'], s: [1, 2] }, dust: { n: 14, v: .02, dx: 10, w: .3, sway: 12, hover: true, blink: true, a: .4, c: ['#fff0cc'], s: [1] }, sand: { n: 34, v: .22, dx: 420, w: .5, sway: 4, a: .5, c: ['#f0d9a0', '#e0bd7c'], s: [4, 2, 6] },
};
