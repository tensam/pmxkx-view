// 绝招用的特效库：888wing/pixel-vfx-codex（MIT，全文见 assets/licenses/pixel-vfx-codex-MIT.txt）。vfx/ 里是原样拷来的文件，改样子改这里和 effects.js。
// 库里的一招在自己的小画布上按它的时间轴画，再放大两倍贴到舞台上；只用 2D 正面视角、透明底、不画示意道具。
import './vfx/pxfx.js';
import './vfx/kit.js';
import './vfx/fx/golden-chain-rain.js';
import './vfx/fx/binding-curse.js';
import './vfx/fx/flame-surge.js';
import './vfx/fx/fire-explosion.js';
import './vfx/fx/shockwave.js';
import './vfx/fx/thunder-strike.js';
import './vfx/fx/sword-rain.js';
import './vfx/fx/crescent-fang.js';
import './vfx/fx/finger-bolt.js';
import './vfx/fx/spiral-palm-wave.js';
import './vfx/fx/shadow-glaive.js';
import './vfx/fx/spiral-gale.js';
import './vfx/fx/golden-aura-armor.js';

const PX = 2, W = 220, H = 160, FOOTROW = 128, FAR = 2.2;   // 特效一个像素占舞台几个像素；库里挨打的人站在 x=2.2
// id 库里的编号；hit 它时间轴上打中的时刻（秒）；tail 打中后再放几秒；on 画在对手 d 还是出手的人 a 身上；
// far 表示是飞过去的招（原点在两人中间），否则原点就是那个人脚下；s 一个世界单位几个特效像素
export const LIB = {
  chains:  { id: 'golden-chain-rain', hit: .55, tail: 1.3 },
  curse:   { id: 'binding-curse', hit: 1, tail: 1.3, s: 26 },
  flame:   { id: 'flame-surge', hit: .8, tail: .9 },
  blast:   { id: 'fire-explosion', hit: .05, tail: 1.1, s: 19 },
  quake:   { id: 'shockwave', hit: .05, tail: .5, s: 15, alpha: .6 },
  thunder: { id: 'thunder-strike', hit: .22, tail: 1.1, s: 24 },
  rain:    { id: 'sword-rain', hit: 3, tail: 1, s: 20 },
  crescent:{ id: 'crescent-fang', hit: 1.62, tail: .7, far: true, tone: 215,   // 原样是黑底蓝边的月牙，在亮场景上像一团墨，改成亮色
    palette: { body: ['#1c3a78', '#2e5fb8', '#4a92e8', '#8cc8ff'], smoke: ['#5a6e92', '#7c90b4', '#a4b6d4', '#cfdcf0'] } },
  bolt:    { id: 'finger-bolt', hit: 1.6, tail: .8, far: true, tone: 215 },
  palm:    { id: 'spiral-palm-wave', hit: 1.78, tail: .8, far: true, tone: 215 },
  glaive:  { id: 'shadow-glaive', hit: 1.5, tail: .7, far: true },
  gale:    { id: 'spiral-gale', hit: 1.5, tail: .7, far: true },
  aura:    { id: 'golden-aura-armor', hit: 1, tail: 1.6, on: 'a', alpha: .6 },
};

// tone 是库里这招本来的色相；招式的颜色（effects.js 的 COLORS 名字）不同就整招转色。灰烟、石头不变
const HUE = { gold: 45, amber: 32, fire: 18, blood: 0, jade: 140, violet: 270, poison: 85 };

function viewOf(spec, color, size) {
  const def = globalThis.PXFX && globalThis.PXFX.get(spec.id); if (!def) return null;
  if (spec.palette) Object.assign(def.palette, spec.palette);
  const cv = document.createElement('canvas'), v = new globalThis.PXFX.View(cv, W, H), camera = v.camera, s = (spec.s || 23) * size;
  v.mode = '2d'; v.transparent = true; v.noProps = true; v.api.crowd = () => []; v.api.blackFlame = () => {};   // 库里示范用的敌兵群、月牙背后那团黑焰不要
  if (spec.tone != null && color in HUE) v.hue = (spec.tone - HUE[color] + 360) % 360;
  v.camera = function (d) { camera.call(this, d); this.S = s; this.OX = W / 2; this.OY = FOOTROW - this.Tz * s; };
  return { def, v, cv, s, tm: globalThis.PXFX.timing(def, { shake: 0 }) };
}

// 放一招：hitAt 是舞台上打中的时刻，now 是现在。早于现在的部分直接跳过。
// crowd 是组队打斗：几招常叠在一起，每招缩小、调淡，不然挨打的人全被盖住
export function lib(fx, name, color, a, d, now, hitAt, crowd) {
  const spec = LIB[name]; if (!spec) return false;
  let made = null, last = -1, lead = 0;
  // 库里的时间轴带顿帧，打中时刻要换算成播放时间
  const def = globalThis.PXFX && globalThis.PXFX.get(spec.id); if (!def) return false;
  const tm = globalThis.PXFX.timing(def, { shake: 0 }); while (lead < tm.length && tm.at(lead).t < spec.hit) lead += .02;
  const start = hitAt - lead, t0 = Math.max(now, start), end = hitAt + spec.tail, dir = a.x <= d.x ? 1 : -1;
  fx.add(t0, end - t0, (c, k, T) => {
    made ||= viewOf(spec, color, crowd ? .7 : 1); if (!made) return;
    const tau = Math.min(T - start, tm.length - .01), n = Math.floor(tau * 24); if (n !== last) { last = n; made.v.renderAt(made.def, n / 24, made.tm, { noShake: true }); }
    const who = spec.on === 'a' ? a : d, x = who.x + (who.ox || 0), y = who.y, ox = W / 2 + (spec.far ? FAR * made.s : 0);
    c.imageSmoothingEnabled = false; c.globalAlpha = (spec.alpha ?? 1) * (crowd ? .85 : 1) * Math.min(1, (end - T) / .25);
    c.translate(Math.round(x), Math.round(y)); c.scale(dir * PX, PX); c.drawImage(made.cv, -Math.round(ox), -FOOTROW);
  });
  return true;
}
