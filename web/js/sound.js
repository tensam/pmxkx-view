// 音效：默认不出声，按钮点开才下载、才响，选择记在浏览器里。舞台演到哪一下就叫一声 hear，配什么声音看 pick。
// 招名喊声在 assets/voice/（tools/voice_pack.py 合成），喊到哪条才下载哪条；没有的招只显示文字。
// 声音在 assets/sfx.mp3（一段段接在一起，sfx.json 记起止），由 tools/pack_sounds.py 打包。风声雨声是现场合成的，不占下载。
import { el } from './dom.js';
const ROOT = new URL('../assets/', import.meta.url).href, KEY = 'pmx.sound', MOST = 12;
const ARM = { sword: 'sword', hook: 'sword', wheel: 'sword', blade: 'blade', axe: 'heavy', staff: 'heavy', hammer: 'heavy', spear: 'heavy', whip: 'whip', palm: 'palm', inner: 'palm', finger: 'zip', dart: 'zip', music: 'ring', fist: 'punch', claw: 'punch', leg: 'punch' };
const METAL = new Set(['sword', 'blade', 'heavy']);
export const family = m => m.beast ? 'bite' : ARM[m.kind] || ARM[m.arm] || 'punch';

// 一件事配哪几声：[哪一种, 多响, 音高, 晚几秒]。没有该出的声音就是空的
export function pick(what, d = {}) {
  const f = family(d), foe = d.foe ? .93 : 1, k = d.ult ? 1.25 : 1;
  switch (what) {
    case 'charge': return [['charge', .8, foe], ...f === 'sword' || f === 'blade' ? [['draw', .5, foe, .12]] : []];
    case 'swing': return [[f, .5 * k, foe * (d.ult ? .9 : 1)], ...d.ult && f !== 'palm' ? [['palm', .5, foe * .9]] : [], ...d.dual ? [[f, .4, foe * 1.06, .11]] : []];
    case 'shot': return [[f, .28, foe * 1.05]];
    case 'hit': return d.ult || d.crit ? [['smash', d.ult ? 1 : .8, foe]] : [[METAL.has(f) || f === 'whip' ? 'cut' : 'thud', d.soft ? .32 : .62, foe]];      // 没写打中没打中的，轻一点
    case 'parry': return [[METAL.has(f) || METAL.has(ARM[d.guard]) ? 'clang' : 'block', .55, foe]];
    case 'dodge': return [['dodge', .5, foe]];
    case 'bound': return [['ring', .4, .8]];
    case 'fall': return [['fall', d.main ? .85 : .45, foe, .22]];
    case 'inner': return [['charge', .4, 1.15]];
    case 'step': return [[d.inside ? 'wood' : 'step', d.main ? .2 : .07, d.fast ? 1.08 : 1]];
    case 'door': return [['door', .3, 1]];
    case 'win': case 'lose': return [[what, .6, 1]];
    default: return [];
  }
}
// 同一种声音隔多久才再响一次（秒）：刷怪一分钟赢好几场，鼓不能一直敲
const GAP = { win: 20, lose: 3, door: 1.5, step: .12, wood: .12, charge: .25 };
export class Pace {
  constructor() { this.at = new Map(); this.busy = 0; }
  ok(name, now) { if (this.busy >= MOST && name !== 'smash' && name !== 'win' || now - (this.at.get(name) ?? -99) < (GAP[name] || .06)) return false; this.at.set(name, now); return true; }
}

const ICON = on => `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M1 6h3v4H1zM4 5h1v6H4zM5 4h1v8H5zM6 3h1v10H6zM7 2h1v12H7z${on ? 'M10 6h1v4h-1zM12 4h1v8h-1zM14 2h1v12h-1z' : 'M10 5h1v1h-1zM11 6h1v1h-1zM12 7h1v2h-1zM11 9h1v1h-1zM10 10h1v1h-1zM13 6h1v1h-1zM14 5h1v1h-1zM13 9h1v1h-1zM14 10h1v1h-1z'}"/></svg>`;
const APPLE = /iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent || '') || globalThis.navigator?.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

// 谁用哪个嗓子：女子 eve；男子按名字固定分 rex、leo
export const voiceOf = (who, female) => female ? 'e' : [...String(who)].reduce((n, c) => n + c.codePointAt(0), 0) % 2 ? 'l' : 'r';
export const voiceFile = (name, v) => `voice/${{ r: 'rex', l: 'leo', e: 'eve' }[v]}/${[...name].map(c => c.codePointAt(0).toString(16)).join('-')}.mp3`;
const LATE = 1.2, CRIES = 3;      // 下载太慢就不喊了；同时最多几个人喊

export class Sound {
  constructor(tell = () => {}) {
    this.tell = tell; this.on = false; this.ctx = null; this.clips = null; this.pace = new Pace(); this.fast = false; this.scene = ''; this.book = null; this.voices = new Map(); this.said = new Map(); this.crying = 0;
    try { this.on = localStorage.getItem(KEY) === '1'; } catch { /* 无痕窗口记不住 */ }
    this.btn = el('button', { id: 'sound', type: 'button', class: 'act', onclick: () => this.press() }); this.btn.hidden = !globalThis.AudioContext;
    // 浏览器要人碰一下才许出声；切出去、来电话之后也可能要再碰一下。按钮自己的点击由 press 管
    for (const k of ['pointerup', 'touchend', 'keydown']) addEventListener(k, e => { if (this.on && !this.live && !this.btn.contains(e.target)) this.wake(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { const c = this.ctx; if (!c || !this.on) return; if (document.hidden) c.suspend().catch(() => {}); else c.resume().catch(() => {}); });
    if (this.on) this.wake(); this.label();
  }
  get live() { return !!this.ctx && this.ctx.state === 'running'; }
  label() {
    const s = !this.on ? 'off' : this.live ? 'on' : 'wait'; if (this.btn.dataset.s === s) return; this.btn.dataset.s = s;
    this.btn.innerHTML = ICON(s === 'on'); this.btn.append(el('b', {}, { off: '开声音', on: '有声音', wait: '点一下' }[s])); this.btn.setAttribute('aria-pressed', String(s === 'on')); this.btn.setAttribute('aria-label', { off: '声音关着，点一下打开', on: '声音开着，点一下关掉', wait: '点一下出声' }[s]);
  }
  press() {
    if (this.on && this.live) { this.on = false; this.ctx.suspend().catch(() => {}); } else { const fresh = !this.on; this.on = true; this.wake(); if (fresh) this.tell(APPLE ? '声音开了。没听见的话，看看静音键和音量。' : '声音开了。'); }
    try { this.on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { /* 只管这一次 */ } this.label();
  }
  wake() {
    if (!globalThis.AudioContext) return; if (!this.ctx) this.build(); this.ctx.resume().then(() => this.label(), () => {}); if (!this.clips) this.load();
  }
  build() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* 老系统没有 */ }      // 不打断正在放的音乐，也听静音键的
    const c = this.ctx = new AudioContext(), z = c.createDynamicsCompressor(), g = this.out = c.createGain(); c.onstatechange = () => this.label();
    z.threshold.value = -14; z.ratio.value = 5; z.attack.value = .003; z.release.value = .2; g.gain.value = .9; g.connect(z); z.connect(c.destination);
    // 风和雨：一段循环的杂音，过一遍滤波；风一阵大一阵小
    const n = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), x = n.getChannelData(0); let b = 0; for (let i = 0; i < x.length; i++) { b = b * .97 + (Math.random() * 2 - 1) * .1; x[i] = b; } for (let i = 0; i < 2000; i++) x[x.length - 2000 + i] = x[x.length - 2000 + i] * (1 - i / 2000) + x[i] * (i / 2000); 
    const s = c.createBufferSource(), low = this.low = c.createBiquadFilter(), sway = c.createGain(), lfo = c.createOscillator(), deep = c.createGain(); s.buffer = n; s.loop = true; s.loopStart = 2000 / c.sampleRate; low.type = 'lowpass'; low.frequency.value = 420; lfo.frequency.value = .11; deep.gain.value = .45; sway.gain.value = 1; lfo.connect(deep); deep.connect(sway.gain);
    this.wind = c.createGain(); this.wind.gain.value = 0; s.connect(low); low.connect(sway); sway.connect(this.wind); this.wind.connect(c.destination); s.start(); lfo.start(); this.scene = '';
  }
  async load() {
    const m = this.clips = new Map(), c = this.ctx;
    try {
      const [book, data] = await Promise.all([fetch(ROOT + 'sfx.json').then(r => { if (!r.ok) throw 0; return r.json(); }), fetch(ROOT + 'sfx.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })]);
      await Promise.all(Object.entries(book).map(async ([k, [a, z]]) => {
        const buf = await c.decodeAudioData(data.slice(a, z)), x = buf.getChannelData(0); let i = 0; while (i < x.length && Math.abs(x[i]) < .012) i++;      // 压缩会在前面垫几十毫秒空白，跳过去才和画面对得上
        const f = k.replace(/\d+$/, ''); if (!m.has(f)) m.set(f, []); m.get(f).push([buf, Math.max(0, i / buf.sampleRate - .004)]);
      }));
    } catch { if (this.clips === m) this.clips = null; if (this.on && !m.size) this.tell('声音没取到，看看网络，再点一下画面。'); }
  }
  // what：发生了什么；d：谁、用什么；at：在画面哪一边（-1 左 1 右）；wait：晚几秒
  hear(what, d, at = 0, wait = 0) {
    if (!this.on || !this.live || !this.clips || document.hidden || this.fast && what === 'step') return;
    const c = this.ctx, now = c.currentTime;
    for (const [name, vol, rate, late = 0] of pick(what, d)) {
      const l = this.clips.get(name); if (!l || !this.pace.ok(name, now)) continue; const [buf, from] = l[Math.floor(Math.random() * l.length)], s = c.createBufferSource(), g = c.createGain(); let end = g;
      s.buffer = buf; s.playbackRate.value = rate * (name === 'win' || name === 'lose' ? 1 : .94 + Math.random() * .12); g.gain.value = vol; s.connect(g); if (c.createStereoPanner) { end = c.createStereoPanner(); end.pan.value = Math.max(-1, Math.min(1, at)) * .6; g.connect(end); } end.connect(this.out);
      this.pace.busy++; s.onended = () => { this.pace.busy--; end.disconnect(); }; s.start(now + wait + late, from);
    }
  }
  async cry(name, who, female, at = 0) {
    if (!this.on || !this.live || document.hidden) return;
    const c = this.ctx, from = c.currentTime, v = voiceOf(who, female), key = who + '\n' + name; if (from - (this.said.get(key) ?? -99) < 2) return; this.said.set(key, from);
    this.book ||= fetch(ROOT + 'voice/index.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => (this.book = null, {}));
    const book = await this.book; if (!Object.hasOwn(book, name) || !book[name].includes(v)) return;
    const file = voiceFile(name, v); let got = this.voices.get(file);
    if (!got) this.voices.set(file, got = fetch(ROOT + file).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => c.decodeAudioData(b)).catch(() => (this.voices.delete(file), null)));
    const buf = await got; if (!buf || !this.on || !this.live || document.hidden || c.currentTime - from > LATE || this.crying >= CRIES) return;
    const s = c.createBufferSource(), g = c.createGain(); let end = g; s.buffer = buf; g.gain.value = .95; s.connect(g); if (c.createStereoPanner) { end = c.createStereoPanner(); end.pan.value = Math.max(-1, Math.min(1, at)) * .5; g.connect(end); } end.connect(this.out);
    this.crying++; s.onended = () => { this.crying--; end.disconnect(); }; s.start();
  }
  // 环境：屋里没有，野外一点风，下雨换成雨声；停着看就不出
  air(stage, going = true) {
    if (!this.live) return; const s = stage.scene, w = stage.sky && stage.sky.weather || '', wet = /rain|storm/.test(w), k = !going || !this.on || !s || s.inside ? '' : wet ? 'rain' : 'wind'; if (k === this.scene) return; this.scene = k;
    const t = this.ctx.currentTime; this.low.frequency.setTargetAtTime(k === 'rain' ? 5200 : 420, t, .3); this.wind.gain.setTargetAtTime(k === 'rain' ? .11 : k ? .07 : 0, t, .8);
  }
}
