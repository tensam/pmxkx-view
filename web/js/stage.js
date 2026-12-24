// 舞台：把语义事件演成画面。只读模型和事件，不向服务端要任何东西。
// 坐标都是背景图的像素（640×360）。先画到小画布，再整数倍放大，最后在大画布上写字。
import { clamp, lerp, hash, canvas } from './ink.js';
import { W, H, HZ, FOOT, buildScene, backdrop, layout, phaseOf, opposite, spot } from './scenes.js';
import { drawFigure, heroDress, npcDress, heightOf } from './figures.js';
import { onLoad, sheet } from './assets.js';
import { INNER, RESULT, colorsOf } from './effects.js';
import { Queue, plan } from './director.js';
import { Fx } from './fx.js';

const PH = { night: 1320, dawn: 375, day: 720, dusk: 1090 }, SLOT = [-84, 84, -134, 134, 43, -43, -183, 183], MAXP = 8, FONT = 'FusionPx, "PingFang SC", "Noto Sans CJK SC", sans-serif';
const R = Math.round, ease = k => 1 - (1 - k) ** 3, rnd = i => { const x = Math.sin(i * 91.7 + 1.3) * 43758.5; return x - Math.floor(x); };

export class Stage {
  constructor(cv, calm = false) {
    this.cv = cv; this.c = cv.getContext('2d'); this.calm = calm; this.fx = new Fx(); this.lo = canvas(8, 8); this.men = canvas(8, 8); this.old = canvas(8, 8); this.t = 0; this.real = 0; this.t0 = performance.now(); this.last = 0; this.hold = 0;
    this.hero = { key: 'me', x: 320, y: FOOT, tx: 320, ty: FOOT, face: 1, base: 'stand', dress: heroDress({}, {}), name: '' };
    this.actors = new Map(); this.queue = new Queue(); this.beat = null; this.scene = null; this.pend = null; this.trans = null; this.lastSwap = -9; this.lastRoom = -9; this.combat = false; this.foe = null; this.fade = null; this.extra = 0; this.named = {}; this.dual = {};
    onLoad(() => { this.dirty = true; }); sheet('fx');   // 特效图先载好，免得第一招放空
    if (document.fonts) document.fonts.load('12px FusionPx', '江湖').then(() => { this.dirty = true; }).catch(() => {});
    this.resize(); new ResizeObserver(() => this.resize()).observe(cv);
  }
  resize() {
    const w = this.cv.clientWidth || 1, h = this.cv.clientHeight || 1, d = Math.min(devicePixelRatio || 1, 3, 2600 / w), cw = this.cv.width = R(w * d), ch = this.cv.height = R(h * d);
    this.Z = Math.max(1, R(ch / 290), Math.ceil(cw / W), Math.ceil(ch / H)); this.vw = Math.ceil(cw / this.Z); this.vh = Math.ceil(ch / this.Z); this.top = H - this.vh; this.u = Math.max(1, Math.ceil(d - .2), R(this.Z / 2));   // u：字号是 12 的几倍
    for (const q of [this.lo, this.men]) { q.width = this.vw; q.height = this.vh; } this.dirty = true;
    if (this.scene) { this.relay(); this.hero.x = this.hero.tx = this.home(); for (const a of this.actors.values()) if (!a.gone) a.x = a.tx = this.slotX(a.slot); if (this.combat) this.square(true); }
  }

  // ---- 模型 ----
  snapshot(s) {
    this.s = s; this.setTime(s.time); this.sky = s.sky || {}; this.queue.clear(); this.beat = null; this.fx.clear(); this.combat = false; this.foe = null; this.actors.clear(); this.trans = null; this.pend = null; this.pendPeople = null; this.ending = null; this.banner = null; this.dual = {}; this.mission = s.mission;
    const h = this.hero; h.name = (s.hero && s.hero.name) || ''; this.held = this.arm = this.suitSig = this.emptyAt = null; this.suit(s.hero, s.equip); h.act = null; h.rim = null; h.base = 'stand'; h.markId = (h.markId || 0) + 1;
    this.enter(s.room); this.place(s.people || [], true); this.posture(s.posture); h.fell = -9; if (s.combat && s.combat.enemy) this.fight(s.combat.enemy, true);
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
      case 'hero': this.hero.name = d.name || this.hero.name; if (this.s) this.s.hero = d; this.suit(d, this.s && this.s.equip); break;
      case 'time': this.setTime(d); break;
      case 'sky': this.sky = d; break;
      case 'mission': this.mission = d; this.posture(this.pos); break;
      case 'support': if (/heal|疗|治/.test(JSON.stringify(d))) this.inner(this.hero, 'heal'); break;
      case 'inner': this.inner(who(d.on), d.phase, d.name); break;
      case 'combat.start': if (this.pend) this.swap(true); this.fight(d.enemy || d); break;   // 换了地方就动手：先把新地方摆好
      case 'combat.move': this.queue.push({ ...d, by: d.by || 'me', kind: d.kind || 'melee', foe: this.foe, at: t, hits: [] }); break;
      case 'combat.result': this.strike(d.on, { res: d.result }); break;
      case 'combat.damage': this.strike(d.on, { dmg: d }); break;
      case 'combat.heal': this.inner(who(d.on), 'heal'); break;
      case 'combat.art_end': { const a = who(d.by === 'me' ? 'enemy' : 'me'); if (a) a.markId = (a.markId || 0) + 1; this.dual[d.by] = false; break; }
      case 'combat.end': this.queue.settle(true); this.ending = { d, t }; break;
      case 'faint': case 'death': if (d.who === 'me') this.drop(this.hero); break;
    }
  }
  // 命中、伤害记到刚才那一下上；那一下已经打完就当场演
  strike(on, x) {
    const by = on === 'me' ? 'enemy' : 'me', q = this.queue.last, b = q ? q.by === by ? q : null : this.beat && this.beat.by === by && !this.beat.over ? this.beat : null, l = b && b.hits[b.hits.length - 1];
    if (!b) return void this.queue.push({ by, kind: 'melee', quiet: true, foe: this.foe, at: this.t, hits: [x] });
    if (l && x.dmg && !l.dmg && !l.shown) Object.assign(l, x); else { b.hits.push(x); if (b.landed) this.suffer(b, x, 0); }
  }
  inner(a, phase, name) {
    const e = INNER[phase]; if (!a || !e) return; const t = this.t; this.fx.inner(e, a, t, this.calm); if (e.glow) a.rim = { col: colorsOf(e.color)[1], to: t + e.glow }; else if (phase === 'end') a.rim = null;
    if (name && phase !== 'breath') this.fx.word(name, a.x, a.y - 96, t, colorsOf(e.color)[0], { tag: 'inner' + a.key, dur: 1.4 });
  }

  suit(hero, eq, live) {
    const h = this.hero, was = this.suitSig, w = eq && eq.weapon; if (w) { this.held = this.arm = w; this.emptyAt = null; } else if (eq && eq.known) { this.emptyAt ??= this.t; if (!live && !was || this.t - this.emptyAt >= 2) this.held = null; }
    h.dress = heroDress(hero, eq, this.held); if (!eq || !eq.known) return;
    const now = Object.fromEntries((eq.worn || []).map(x => [x.slot, x.name])); now.weapon = this.arm && this.arm.name; this.suitSig = { ...was, ...now }; if (!live || !was) return;   // 摘下又戴回同一件的不算换
    const on = Object.keys(now).filter(k => now[k] && now[k] !== was[k]), big = on.filter(k => k !== 'weapon'); if (!on.length) return;
    if (big.length) this.change(h); this.newGear = [...(this.t - (this.gearAt ?? -9) < 1.5 ? this.newGear || [] : []), ...on.map(k => now[k])]; this.gearAt = this.t; const l = this.newGear; this.fx.word('换上 ' + (l.length > 2 ? `${l.at(-1)} 等 ${l.length} 件` : l.join('、')), h.x, h.y - 98, this.t, '#ffe08a', { tag: 'gear', dur: 1.6 });
  }
  change(a) { a.changed = this.t; if (!this.calm) this.fx.burst(14, 'steel', a.x, a.y - 30, this.t, { rx: 26, ry: 50, an: -1.57, spread: .5, v0: 10, v1: 45, g: -30, l0: .3, l1: .7 }); }
  drop(a) { if (a.base !== 'faint') { a.base = 'faint'; a.fell = this.t; a.act = null; if (!this.calm) this.fx.burst(9, 'steel', a.x, a.y - 2, this.t + .34, { rx: 40, ry: 2, an: -1.57, spread: 2.4, v0: 8, v1: 40, g: 60 }); } }
  posture(p) {
    this.pos = p; const h = this.hero, m = this.mission && this.mission.id, sit = /^(research|learn|practice|full_force|dazuo|jingzuo|tuna|study)$/.test(m || '') && p === 'stand';
    if (p === 'faint' || p === 'sleep') this.drop(h); else h.base = p === 'fight' ? 'guard' : p === 'meditate' || sit ? 'meditate' : this.combat ? 'guard' : 'stand';
  }

  // ---- 站位 ----
  home() { const s = this.scene, m = Math.max(0, (W - this.vw) / 2); return W / 2 + (s && !s.inside ? clamp(((s.id || 0) % 5 - 2) * 24, -m, m) : 0); }
  most() { return clamp(Math.floor(this.vw / 46), 4, MAXP); }   // 屏幕窄就少站几个，其余的写人数
  slotX(i) { const lim = Math.max(56, this.vw / 2 - 28), n = this.most(); return this.home() + SLOT[i % 8] * Math.min(1, lim / (n > 6 ? 183 : 134)); }
  reach() { return Math.min(66, this.vw * .22); }
  actor(p, i) { return { key: p.id || p.name, id: p.id, p, name: p.name, dress: npcDress(p), npc: p.npc, state: p.state, slot: i, x: 0, y: FOOT + (i === 4 || i === 5 ? -26 : i % 4 === 1 ? -11 : i % 4 === 2 ? 14 : 2), base: p.state === 'faint' ? 'faint' : 'stand', fell: -9, born: this.t }; }
  place(list, now) {
    const old = this.actors, m = new Map(), used = new Set(), n = {}, me = this.s && this.s.hero; list = list.filter(p => p && p.name && !(p.id && me && p.id === me.id));
    const rows = list.slice(0, this.most()).map(p => { const b = p.id || p.name; return [b + '#' + (n[b] = (n[b] || 0) + 1), p]; }); for (const [k] of rows) if (old.has(k)) used.add(old.get(k).slot);
    for (const [k, p] of rows) {
      let a = old.get(k); if (a) { a.state = p.state; a.gone = null; if (p.state === 'faint') this.drop(a); else a.base = a === this.foe ? 'guard' : 'stand'; }
      else { let i = 0; while (used.has(i)) i++; used.add(i); a = this.actor(p, i); a.x = a.tx = this.slotX(i); if (now) a.born = -9; }
      a.key = k; m.set(k, a);
    }
    for (const [k, a] of old) if (!m.has(k) && a.gone) m.set(k, a); if (this.foe && ![...m.values()].includes(this.foe)) m.set('foe', this.foe); this.actors = m; this.extra = Math.max(0, list.length - this.most()); if (this.combat) this.square();
  }
  arrive(p) {
    const live = [...this.actors.values()].filter(a => !a.gone); if (live.length >= this.most()) { this.extra++; return; } const u = new Set(live.map(a => a.slot)); let i = 0, q = 1; while (u.has(i)) i++;
    const a = this.actor(p, i), g = Math.sign(SLOT[i]); a.tx = this.slotX(i); a.x = a.tx + g * 50; while (this.actors.has((p.id || p.name) + '#' + q)) q++; a.key = (p.id || p.name) + '#' + q; this.actors.set(a.key, a); if (this.combat) this.square();
  }
  find(d) { return [...this.actors.values()].filter(a => !a.gone && (d.id && a.id === d.id || a.name === d.name)).pop(); }
  leave(d) { const a = this.find(d); if (!a) { if (this.extra) this.extra--; return; } a.gone = { t: this.t, dead: d.dead }; if (d.dead) this.drop(a); else { const e = d.to && this.scene && this.scene.exits[d.to]; a.tx = e ? e.x : a.x + (a.x < this.hero.x ? -1 : 1) * 100; } }

  fight(e, now) {
    if (!e) return; if (this.ending) this.finish(this.ending.d); const n = e.name || '对手'; let a = this.find({ id: e.id, name: n });
    if (!a || a.base === 'faint') { a = this.actor({ name: n, look: e.look || 'fighter', npc: e.npc ?? true }, 1); a.key = 'foe' + this.t; a.extra = true; a.x = this.home() + this.reach() * 2.2; this.actors.set(a.key, a); }
    if (this.foe && this.foe !== a && this.foe.base !== 'faint') this.foe.base = 'stand'; this.foe = a; a.base = 'guard'; a.y = FOOT + 2; this.combat = true; if (this.hero.base !== 'faint') this.hero.base = 'guard'; this.square(now);
    for (const b of this.queue.q) b.foe ||= a;
  }
  square(now) { const h = this.home(), r = this.reach(); this.hero.tx = h - r; this.hero.ty = FOOT + 2; if (this.foe) this.foe.tx = h + r; for (const a of this.actors.values()) if (a !== this.foe && !a.gone) { const o = this.slotX(a.slot) - h; a.tx = h + Math.sign(o || 1) * Math.max(Math.abs(o), r + 62); if (now) a.x = a.tx; } if (now) { this.hero.x = this.hero.tx; if (this.foe) this.foe.x = this.foe.tx; } }
  finish(d) {
    this.ending = null; const f = this.foe; if (f) { if (d.result === 'win') { this.drop(f); if (f.extra) f.gone = { t: this.t + .8, dead: true }; } else if (f.base !== 'faint') { f.base = 'stand'; if (f.extra) f.gone = { t: this.t }; } }
    this.combat = false; this.foe = null; this.queue.settle(); if (d.result === 'faint' || d.result === 'death') this.drop(this.hero); else if (this.hero.base !== 'faint') this.posture(this.pos === 'fight' ? 'stand' : this.pos);
    this.hero.tx = this.home(); this.hero.ty = FOOT; for (const a of this.actors.values()) if (!a.gone) a.tx = this.slotX(a.slot);
  }

  // ---- 换房间 ----
  relay() { if (this.scene) layout(this.scene, this.home(), this.vw, this.bd?.door); }
  enter(room, via) {
    room ||= { id: 0, name: '', type: 'road', exits: [] }; this.room = room; this.scene = buildScene({ style: 'jiangnan', type: 'road', exits: [], ...room, id: room.id || hash(room.name || '') % 9973 + 1 }); this.bd = null; this.bdKey = null; this.relay();
    const h = this.hero, o = via && spot(opposite(via)); h.tx = this.home(); h.ty = FOOT; h.x = h.tx; h.y = h.ty;
    if (o) { const g = this.vw * .34; h.x += o.side === 'left' ? -g : o.side === 'right' ? g : (o.f - .5) * g * 1.4; h.y = o.side === 'back' ? HZ + 50 : o.side === 'front' ? FOOT + 34 : FOOT; } this.lastSwap = this.t;
  }
  swap(fast) {
    const r = this.pend; this.pend = null; if (!r) return;
    if (fast && !this.calm && this.scene) { this.bare = true; this.draw(this.t, 0); this.bare = false; }   // 淡出用的旧画面不带路牌
    if (this.ending) this.finish(this.ending.d); this.combat = false; this.foe = null; this.queue.settle(); this.actors.clear(); this.extra = 0; if (this.beat && !this.beat.ult) this.beat = null; if (!this.beat) this.fx.clear();
    if (fast && !this.calm) { this.old.width = this.vw; this.old.height = this.vh; this.old.getContext('2d').drawImage(this.lo, 0, 0); this.fade = this.t; }
    this.enter(r, r.via); this.place(this.pendPeople || (this.s && this.s.room === r && this.s.people) || [], true); this.pendPeople = null; if (this.hero.base !== 'faint') this.posture('stand');
    for (const b of [this.beat, ...this.queue.q]) if (b && b.foe) b.foe.x = b.foe.tx = this.home() + this.reach();   // 没演完的绝招接着演
  }
  step(dt) {
    const h = this.hero, t = this.t;
    if (this.emptyAt != null && this.held && t - this.emptyAt >= 2) this.suit(this.s.hero, this.s.equip, true);
    if (this.pend) {
      const r = this.pend, same = this.room && r.id === this.room.id && !r.moved, busy = (this.queue.ults || this.beat && this.beat.ult) && t - this.pendAt < 2.5;
      if (same) { this.pend = null; this.room = r; const o = this.scene; if (Object.keys(o.exits).join() !== (r.exits || []).map(e => e.dir).join()) { const x = h.x, y = h.y; this.enter(r); h.x = x; h.y = y; if (this.combat) this.square(); } if (this.pendPeople) { this.place(this.pendPeople); this.pendPeople = null; } }
      else if (!this.trans && !busy && t - this.lastSwap > .6) {
        const e = this.scene && this.scene.exits[r.via]; if (this.ending) this.finish(this.ending.d);
        if (this.quick || !e) this.swap(true); else { this.trans = { k: 'out', t, dur: .5, g: e.side === 'left' ? -1 : 1 }; h.tx = e.x; h.ty = e.y; const far = this.vw * .34; if (Math.abs(h.tx - h.x) > far) h.x = h.tx - Math.sign(h.tx - h.x) * far; }
      }
    }
    if (this.trans) { const T = this.trans, k = (t - T.t) / T.dur; if (T.k === 'out' && k >= 1) { this.swap(false); this.trans = { k: 'in', t, dur: .4, g: T.g }; } else if (T.k === 'in' && k >= 1) this.trans = null; }
    if (this.ending && (!this.queue.length && !this.beat && t > this.ending.t + .1 || t > this.ending.t + 6)) this.finish(this.ending.d);
    let moving = false;
    for (const a of [h, ...this.actors.values()]) {
      const dx = (a.tx ?? a.x) - a.x, dy = (a.ty ?? a.y) - a.y, L = Math.hypot(dx, dy * 2); a.walk = L > 1.5 && a.base !== 'faint'; if (a.walk) a.fast = a.fast && L > 6 || L > 58; else a.fast = false;
      if (a.walk) { const k = Math.min(1, (this.trans ? 330 : a.fast ? 230 : 120) * dt / L); a.x += dx * k; a.y += dy * k; if (Math.abs(dx) > 1) a.face = Math.sign(dx); moving = true; if (a.fast && !this.calm && Math.random() < dt * 16) this.fx.burst(1, 'steel', a.x - a.face * 8, a.y - 1, t, { an: -1.57 - a.face * .8, spread: .8, v0: 10, v1: 30, g: 40 }); }
      else if (a === h) a.face = this.combat ? 1 : a.face; else a.face = a === this.foe ? -1 : a.x > h.x ? -1 : 1;
      if (a.act && t > a.act.at + a.act.dur) a.act = null; if (a.rim && t > a.rim.to) a.rim = null; if (a.gone && t - a.gone.t > (a.gone.dead ? 2.4 : .9)) this.actors.delete(a.key);
    }
    this.play(); if (moving || this.combat || this.beat || this.queue.length || this.fx.busy() || this.trans || this.pend || this.banner || this.fade != null || t - (this.bdAt || -9) < .6 || h.base === 'faint' && t - h.fell < 1) this.live = this.real + .4;
  }

  // ---- 演一拍 ----
  play() {
    const t = this.t; let b = this.beat;
    if (!b && this.queue.length) {
      const n = this.queue.q[0]; if (!n.ult && !this.combat) return void this.queue.shift(); if (this.hero.walk && this.combat && t - n.at < 1) return; if (t - n.at < .1 && !n.hits.length && !n.ult) return;
      this.queue.shift(); this.begin(n); b = n;
    }
    if (!b) return; const { p, a, d } = b, e = p.e, s = t - b.t0, n = p.shots * (b.twice ? 2 : 1);
    if (!b.quiet && !b.swung && s >= p.strike - .08) { b.swung = 1; if (a.base !== 'faint') a.act = { name: 'strike', at: t, dur: Math.max(.3, Math.min(.6, p.hit - p.strike + .34)), pose: e.pose, i: b.i }; if (b.ult && !b.follow && e.shake && !this.calm) this.jolt(e.shake * .35); }
    while (!b.quiet && (b.shot || 0) < n && s >= p.strike + p.gap * (b.shot || 0) * (b.twice ? .5 : 1)) this.fx.release(e, b, a, d, t, b.shot++, n);
    if (!b.landed && s >= p.hit) {
      b.landed = 1; if (!b.quiet && e.shape !== 'self' && !b.hits.some(h => h.res === 'dodge' || h.res === 'parry')) this.fx.impact(e, b, a, d, t, this.calm);
      if (!b.hits.length && !b.quiet && e.shape !== 'self') this.react(d, 'hit', .3, true); b.hits.forEach((h, i) => this.suffer(b, h, i * .06)); if (e.mark && !b.quiet && !b.hits.some(h => h.res === 'dodge')) this.fx.mark(e.mark, e.color, d, t, e.markLast, this.calm);
      if (b.ult) { if (e.style === 'dual' || b.style === 'dual') this.dual[b.by] = true; if (!this.calm && !b.follow) { this.jolt(e.shake); this.hold = .07; this.flash = this.real; } }
    }
    if (s >= p.end) { b.over = 1; this.beat = null; }
  }
  begin(b) {
    const t = this.t, h = this.hero, foe = b.foe || this.foe || { key: '?', x: this.home() + this.reach(), y: FOOT + 2, face: -1, base: 'guard' }, me = b.by !== 'enemy'; this.beat = b; b.a = me ? h : foe; b.d = me ? foe : h; b.t0 = t; b.p = plan(b, this.queue.length, this.calm); b.shot = 0; b.i = this.turn = (this.turn || 0) + 1; const e = b.p.e, a = b.a; if (b.quiet) return;
    if (this.dual[b.by] && b.style !== 'dual') { this.dual[b.by] = false; b.twice = true; }
    if (b.ult && !b.follow) { this.banner = { s: e.title, who: b.actor || a.name || '', col: colorsOf(e.color), at: this.real, dur: Math.max(.95, b.p.hit + .2), foe: !me }; this.dim = { at: t, to: t + b.p.hit + .25, k: e.dim }; if (a.base !== 'faint') a.act = { name: 'charge', at: t, dur: b.p.strike, pose: e.pose }; this.fx.charge(e, a, t, b.p.charge, this.calm); }
    else { const s = b.name || (b.ult ? e.title : null); if (s && (b.ult || t - (this.named[b.by] ?? -9) > .5)) { this.named[b.by] = t; this.fx.word(s + (b.n > 2 ? ` ×${b.n}` : ''), a.x, a.y - 100, t, b.ult ? colorsOf(e.color)[1] : me ? '#ffeeb4' : '#ffc9b8', { tag: 'name' + b.by, dur: b.ult ? .8 : 1, big: b.ult ? 1.6 : 1 }); } }
  }
  jolt(k) { this.shake = { at: this.real, k }; }
  react(d, name, dur, soft) { if (d.base === 'faint' || !d.dress) return; if (d === this.beat?.a) return; d.act = { name, at: this.t, dur, soft }; }
  suffer(b, h, wait) {
    h.shown = 1; const d = b.d, t = this.t + wait, r = h.res || (h.dmg ? 'hit' : null), me = d === this.hero, w = RESULT[r]; if (!d) return;
    if (r === 'dodge') { this.react(d, 'dodge', .45); this.fx.burst(this.calm ? 0 : 6, 'steel', d.x, d.y - 4, t, { an: -1.57, spread: 2.6, v0: 20, v1: 60 }); } else if (r === 'parry') { this.react(d, 'parry', .45); this.fx.play(w.sprite, w.color, d.x, d.y, t, w.last, { size: w.size }); if (!this.calm) this.fx.burst(w.sparks, w.color, d.x - (d.face || -1) * -12, d.y - 44, t); } else if (r === 'control') { this.react(d, 'bound', 1); this.fx.mark(w.mark, w.color, d, t, w.markLast, this.calm); } else if (r === 'hit') this.react(d, 'hit', b.ult ? .55 : .34);
    if (w && w.word) this.fx.word(w.word, d.x, d.y - 92, t, colorsOf(w.color)[0], { big: 1.2, dur: .7 });
    if (h.dmg && h.dmg.amount) this.fx.word(String(h.dmg.amount), d.x + (me ? -8 : 8), d.y - 102, t, h.dmg.crit || b.ult ? me ? '#ff5d4d' : '#ffb63a' : me ? '#ff8d7d' : '#fff3c9', { big: h.dmg.crit || b.ult ? 2 : 1.35, crit: h.dmg.crit, dur: b.ult ? 1.2 : .85 });
  }
  // 出手的人往前扑、挨打的人往后退
  shift(a, t) {
    let x = 0, y = 0; const b = this.beat; if (b && b.a === a && !b.quiet && b.p.e.near && a.base !== 'faint') { const p = b.p, s = t - b.t0, dir = a.x < b.d.x ? 1 : -1, far = Math.max(0, Math.abs(b.d.x - a.x) - 42), i = clamp((s - p.charge) / Math.max(.05, p.strike - p.charge), 0, 1), o = clamp((s - p.hit - .08) / Math.max(.1, Math.min(.3, p.end - p.hit - .08)), 0, 1); x = dir * far * ease(i) * (1 - o * o); if (b.p.e.pose === 'dash') y = -Math.sin(Math.min(1, i) * Math.PI) * 16; }
    const k = a.act; if (k) { const u = clamp((t - k.at) / k.dur, 0, 1), g = -(a.face || 1); if (k.name === 'dodge') { x += g * 20 * Math.sin(u * Math.PI); y -= 13 * Math.sin(Math.min(1, u * 1.5) * Math.PI); } else if (k.name === 'hit') x += g * (k.soft ? 3 : 8) * (1 - u) * Math.min(1, u * 8); else if (k.name === 'charge' && !this.calm) x += Math.round(Math.sin(t * 60)) * .6 * u; }
    a.ox = x; a.oy = y;
  }

  // ---- 画 ----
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
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.imageSmoothingEnabled = m.imageSmoothingEnabled = false; if (g) c.drawImage(g.cv, -cam, -top); else { c.fillStyle = s.inside ? '#2c2622' : '#5f7f86'; c.fillRect(0, 0, vw, HZ - top); c.fillStyle = s.inside ? '#4a3c30' : '#6d7a56'; c.fillRect(0, HZ - top, vw, vh); }
    if (this.prev) { const k = (t - this.bdAt) / .5; if (k < 1) { c.globalAlpha = 1 - k; c.drawImage(this.prev.cv, -cam, -top); c.globalAlpha = 1; } else this.prev = null; }
    const D = this.dim, dim = D ? D.k * clamp((t - D.at) / .15, 0, 1) * clamp((D.to + .3 - t) / .3, 0, 1) : 0; if (D && t > D.to + .3) this.dim = null;
    // 走路换场时整块路牌都不画：字写在大画布上，盖不住也擦不掉，单剩一块空木板更难看
    const signs = this.trans || this.bare ? [] : this.signs(s); for (const q of signs) this.board(c, q); if (dim) { c.fillStyle = `rgba(9,6,22,${dim})`; c.fillRect(0, 0, vw, vh); }
    c.save(); c.translate(-cam, -top); this.fx.draw(c, t, true); c.restore();
    const list = [h, ...this.actors.values()].sort((a, b) => a.y - b.y); m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, vw, vh); m.save(); m.translate(-cam, -top); for (const a of list) this.fig(m, a, t, false); m.restore();
    if (g && g.shade[1] > .02 && !dim) { m.globalCompositeOperation = 'source-atop'; m.globalAlpha = g.shade[1]; m.fillStyle = `rgb(${g.shade[0]})`; m.fillRect(0, 0, vw, vh); m.globalAlpha = 1; m.globalCompositeOperation = 'source-over'; } c.drawImage(this.men, 0, 0);
    c.save(); c.translate(-cam, -top); this.fx.draw(c, t, false); if (h.base === 'meditate' && !h.walk && !calm) for (let i = 0; i < 7; i++) { const v = (t * .3 + i / 7) % 1; c.fillStyle = `rgba(190,240,200,${.8 * (1 - v)})`; c.fillRect(R(h.x + Math.sin(i * 2.4 + v * 5) * 20), R(h.y - 6 - v * 64), v < .4 ? 2 : 1, 2); } c.restore();
    this.air(c, t, s.inside ? null : wx, g && g.air);
    if (this.flash != null) { const k = 1 - (this.real - this.flash) / .13; if (k > 0) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,240,210,${k * .28})`; c.fillRect(0, 0, vw, vh); c.globalCompositeOperation = 'source-over'; } else this.flash = null; }
    if (this.fade != null) { const k = 1 - (t - this.fade) / .24; if (k > 0) { c.globalAlpha = k; c.drawImage(this.old, 0, 0); c.globalAlpha = 1; } else this.fade = null; } if (this.trans) this.wipe(c, t);
    // 放大到屏幕，再写字
    const C = this.c; let sx = 0, sy = 0; if (this.shake) { const k = 1 - (this.real - this.shake.at) / .32; if (k > 0) { const q = this.shake.k * 5 * k * k; sx = R(Math.sin(this.real * 97) * q) * Z; sy = R(Math.cos(this.real * 83) * q * .7) * Z; } else this.shake = null; }
    C.setTransform(1, 0, 0, 1, 0, 0); C.globalAlpha = 1; C.imageSmoothingEnabled = false; if (sx || sy) C.drawImage(this.lo, 0, 0, vw * Z, vh * Z); C.drawImage(this.lo, sx, sy, vw * Z, vh * Z);
    for (const q of signs) this.text(q.s, (q.X + q.w / 2) * Z + sx, (q.y + q.hh / 2) * Z + sy, this.u, '#fbe9c2', { a: 1 - dim * .9, edge: '#2a1a10' });
    for (const a of list) this.label(a, sx, sy); if (this.banner) this.plate(C); this.fx.drawWords((w, k, z, dy, al) => this.text((w.crit ? '暴击 ' : '') + w.s, (w.x - cam) * Z + sx, (w.y - top + dy) * Z + sy, this.u * w.big * z, w.col, { a: al }), t);
    if (this.extra && !this.combat) { const m = vw / 2, y = signs.reduce((y, q) => q.X < m + 34 && q.X + q.w > m - 34 && q.y + q.hh > vh - 18 ? Math.min(y, q.y - 7) : y, vh - 9); this.text(`此处还有 ${this.extra} 人`, this.cv.width / 2, y * Z, this.u, '#f4f1e2'); }   // 底下有路牌就写在牌子上方 C.setTransform(1, 0, 0, 1, 0, 0);
  }
  fig(m, a, t) {
    this.shift(a, t); let f = 1; if (a.born > 0) f = clamp((t - a.born) / .35, 0, 1); if (a.gone) f = 1 - clamp((t - a.gone.t - (a.gone.dead ? 1.4 : .2)) / .7, 0, 1); const x = a.x + a.ox, y = a.y + a.oy, k = a.act, b = this.beat, o = { fade: f };
    if (k && k.name === 'hit' && !k.soft && !this.calm) o.flash = clamp(1 - (t - k.at) / .12, 0, 1) * (b && b.ult ? .8 : .42);   // 普通招打得密，闪白要轻
    if (a.rim) { o.rim = a.rim.col; o.rimA = Math.min(.85, a.rim.to - t) * (this.calm ? .7 : .7 + .3 * Math.sin(t * 5)); } if (k && k.name === 'charge' && b && b.p) { o.rim = colorsOf(b.p.e.color)[1]; o.rimA = .9; }
    if (b && b.a === a && b.ult && Math.abs(a.ox) > 6) for (const q of [.6, .3]) drawFigure(m, a, t, a.x + a.ox * q, y, { ghost: colorsOf(b.p.e.color)[1], fade: q * .6 }); if (b && b.a === a && b.twice) for (const q of [-1, 1]) drawFigure(m, a, t, x + q * 15, y - 3, { ghost: '#8fe0ff', fade: .5 });
    drawFigure(m, a, t, x, y, o);
  }
  // 路牌摆哪儿：先照出口方位，再躲开面板、人物和别的牌子；原来的地方还空着就不挪，免得跳来跳去
  signs(s) {
    const C = this.c, { Z, u, cam, top, vw, vh } = this, hh = Math.ceil(u * 12 / Z) + 6, k = this.cv.width / (this.cv.clientWidth || 1) / Z, hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const ui = (this.blocks || []).map(b => [b[0] * k - 2, b[1] * k - 2, b[2] * k + 2, b[3] * k + 2]), men = [this.hero, ...this.actors.values()].filter(a => !a.gone).map(a => { const x = (a.tx ?? a.x) - cam, y = a.y - top, w = this.combat && a !== this.hero && a !== this.foe ? 14 : Math.max(16, a.name.length * u * 6 / Z); return [x - w, y - heightOf(a) - 14, x + w, y + 4]; }), done = [];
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
  // 描边像素字。z 是 12 像素的几倍
  text(s, x, y, z, col, o = {}) {
    const C = this.c, px = Math.max(8, R(z * 12)), e = Math.max(1, R(z)); if ((o.a ?? 1) <= .02) return; C.font = `${px}px ${FONT}`; C.textAlign = 'center'; C.textBaseline = 'middle'; C.globalAlpha = o.a ?? 1; const w = C.measureText(s).width / 2, m = this.u * 3; if (w * 2 < this.cv.width - m * 2) x = clamp(x, w + m, this.cv.width - w - m); x = R(x); y = R(y);
    C.fillStyle = o.edge || '#14101c'; for (const [p, q] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) C.fillText(s, x + p * e, y + q * e); C.fillStyle = col; C.fillText(s, x, y); C.globalAlpha = 1;
  }
  label(a, sx, sy) {
    if (a.gone || !a.name || this.trans && a !== this.hero) return; const me = a === this.hero, foe = a === this.foe; if (!me && this.combat && !foe) return; const s = a.name.slice(0, 8) + (a.state === 'offline' ? '（离线）' : '');
    this.text(s, (a.x + (a.ox || 0) - this.cam) * this.Z + sx, (a.y - heightOf(a) - 7 - this.top) * this.Z + sy, this.u, me ? '#ffe7a6' : foe ? '#ffb5a2' : a.npc === false ? '#b9ece2' : '#f6f3e6', { a: a.y < FOOT - 20 && !me ? .85 : 1 });
  }
  // 绝招大字。inset 是上方面板占到多低（网页像素），大字躲在它下面，也不压到两人的名字，地方不够就把字缩小。side：竖屏时小地图从哪儿开始，大字写在它左边
  plate(C) {
    const B = this.banner, k = this.real - B.at, cw = this.cv.width, ch = this.cv.height; if (k > B.dur) { this.banner = null; return; } const i = this.calm ? 1 : ease(clamp(k / .16, 0, 1)), o = clamp((B.dur - k) / .22, 0, 1), n = Math.max(2, B.s.length), dp = cw / (this.cv.clientWidth || cw), room = this.side ? this.side * dp - this.u * 4 : cw, mid = room / 2, up = (this.inset || 0) * dp + this.u * 17, low = Math.min(...[this.hero, this.foe].filter(Boolean).map(a => (Math.min(a.y, FOOT) - heightOf(a) - 9 - this.top) * this.Z - this.u * 7)), U = Math.max(this.u + 1, Math.floor(Math.min(room * (this.side ? .94 : .74) / n, ch * .15, (low - up) / 1.5) / 12)), hh = U * 12, y = R(Math.max(up + hh * .72, Math.min(ch * .31, low - hh * .75))), [lt, md, dk] = B.col, st = Math.max(2, this.Z);
    C.globalAlpha = .72 * o; C.fillStyle = '#0c0916'; const wide = R(cw * i), x0 = B.foe ? cw - wide : 0; C.fillRect(x0, y - R(hh * .72), wide, R(hh * 1.44)); C.globalAlpha = o; C.fillStyle = md; C.fillRect(x0, y - R(hh * .72) - st, wide, st); C.fillRect(x0, y + R(hh * .72), wide, st); C.fillStyle = dk; for (let q = 0; q < 26; q++) { const w = R(cw * (.05 + rnd(q) * .16)), X = ((rnd(q + 40) * cw * 1.3 + (this.calm ? 0 : k * cw * (.7 + rnd(q + 9))) * (B.foe ? -1 : 1)) % (cw * 1.3) + cw * 1.3) % (cw * 1.3) - cw * .15; C.fillRect(R(X), y - R(hh * .62) + R(rnd(q + 80) * hh * 1.2 / st) * st, w, st); }
    const off = (1 - i) * cw * .3 * (B.foe ? 1 : -1), z = U * (1 + (1 - i) * .5); this.text(B.s, mid + off + U, y + U, z, dk, { a: o, edge: dk }); this.text(B.s, mid + off, y, z, lt, { a: o, edge: '#1a0f14' }); if (B.who) this.text(B.who, mid, y - R(hh * .72) - this.u * 9, this.u, md, { a: o * i });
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
