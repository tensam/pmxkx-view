// 人物：谁用哪套像素动画、穿什么颜色、每个动作取哪几帧。改长相改前半段的几张表就行。
import { rng, hash, mix, dark, light, INK, vgrad, poly, line, oval, brush, clamp } from './ink.js';
import { canvas, frame, count, fps, flat, mul, over } from './assets.js';
import { wear } from './outfit.js';
import { FAMOUS, SECT, LOOKS, clothHue, outfitOf, colorOf, GEAR } from './gear.js';

// 门派 → 空着手、又没见过兵器时用哪套身体 [男, 女]。衣服在 gear.js
const SECTS = [[/密宗|血刀|少林/, 'monk', 'twinblade'], [/逍遥|桃花|慕容|大理|段/, 'fanscholar', 'heroine'], [/丐/, 'staffbeggar', 'heroine'], [/明教|日月|铁掌|白驼/, 'saber', 'twinblade'], [/星宿|神龙|朝廷|官/, 'spearman', 'twinblade'], [/古墓|灵鹫/, 'swordsman', 'twinblade']];
// 兵器种类 → 身体。素材的兵器和人画在一起，换一类兵器就是换一套动作
const BY_WEAPON = { sword: ['swordsman', 'heroine'], blade: ['saber', 'twinblade'], staff: ['staffbeggar', 'spearman'], spear: ['spearman', 'spearman'], dart: ['archer', 'archer'], axe: ['saber', 'twinblade'], hammer: ['saber', 'twinblade'], whip: ['fanscholar', 'heroine'], music: ['fanscholar', 'heroine'] };

// 怪物：名字 → [素材, 颜色处理, 大小]。只对 NPC 用，玩家名字里带这些字也不会变怪
const MOBS = [
  [/狐/, 'foxdemon', null, .8], [/蝙蝠|蝠/, 'bat'], [/蟾|蛤蟆|蛙/, 'toad', null, .8], [/僵尸/, 'jiangshi'], [/骷髅|白骨精|骨兵/, 'skeleton'], [/水鬼|水妖|女鬼|厉鬼/, 'waterghost'], [/鬼魂|幽灵|亡魂|冤魂|小鬼|恶鬼|游魂|幽魂/, 'ghost'],
  [/鬼火|磷火/, 'foxfire'], [/石人|石像|石怪|石头人|巨石|铜人|木人|金刚兽/, 'golem'], [/树妖|树精|树人/, 'treant'], [/纸人/, 'paperdoll'], [/花妖|花精|桃妖|花仙/, 'peachspirit'], [/剑灵|剑魂|剑魔幻/, 'swordspirit'],
];
const BEASTS = [
  [/蛇|蟒|蝮/, 'snake', null, .62], [/雕|鹰|鹫/, 'thunderbird', [1.5, 1.1, .8], 1], [/虎/, 'wolf', [2.6, 1.6, .7], .8], [/豹|狮/, 'wolf', [2.3, 1.7, 1], .72], [/熊|罴/, 'wolf', [1.3, .95, .75], .88], [/狼/, 'wolf', null, .68], [/狗|犬|獒/, 'wolf', [1.9, 1.5, 1.1], .46],
];
// 名字像动物的真人：姓开头、两三个字的，或带“人”“传人”的
const HUMAN = /^(彭连虎|童百熊|胡青牛|云中鹤|令狐.|赵.{0,2}|[钱孙李周吴郑王冯陈张杨朱秦许何吕曹金魏姜谢邹苏潘葛范彭鲁韦马苗方任袁柳史唐薛雷贺汤殷罗毕郝安常乐于傅卞康伍余元顾孟黄穆萧尹姚邵汪毛狄戴宋庞熊纪屠项祝董梁杜阮蓝闵季贾路江童郭梅林钟徐邱骆高夏蔡田樊胡凌霍万柯卢莫经房裘缪干解应宗丁宣邓郁单杭洪包诸左石崔吉龚程]..?)$|人$|徒$|客$|侠|舞/;
// 名字带“人”却真是怪的，和“黄狗”“金蛇”这种姓氏撞上颜色的
const NOTHUMAN = /(石|铜|木|纸|树|雪|泥)人$|石(像|怪|兽)|金刚兽|僵尸|骷髅|白骨精|^(黄|金|毛|花|石|小|大|老|白|黑|灰)(金|色|毛|花|斑)?(狗|犬|狼|蛇|蟒|虎|豹|熊|雕|鹰|狐|马|牛|羊|猪|鹿|兔|鸡|鸭|鹤|猫|猴)$/;
export const isPerson = n => HUMAN.test(n) && !NOTHUMAN.test(n);

const sheetOf = (kind, sect, female) => { const row = SECTS.find(r => r[0].test(sect || '')), k = Object.hasOwn(BY_WEAPON, kind || '') && BY_WEAPON[kind], q = female ? 1 : 0; return row && row[1] === 'monk' && !q && (!k || kind === 'staff') ? 'monk' : k ? k[q] : row ? row[q + 1] : ['swordsman', 'heroine'][q]; };
// 空着手用的身体：这五套把兵器抹掉后最干净，其余身体的刀剑抹不净
const EMPTY = { monk: 'monk', fanscholar: 'fanscholar', staffbeggar: 'staffbeggar', heroine: 'heroine', twinblade: 'heroine' };
const armsOf = n => n ? Object.hasOwn(GEAR, n) ? GEAR[n].c : colorOf(n, null) : null;
// 主角：按身上真实的装备穿。last 是上一把拿过的兵器，刚放下时先不换身体，免得来回跳；确实空着手就把画上的兵器抹掉
export function heroDress(hero, eq, last) {
  const h = hero || {}, w = eq && eq.weapon || last, female = /女/.test(h.gender || ''), base = SECT.find(r => r[0].test(h.sect || '')), list = eq && eq.worn || [], o = outfitOf(list, base ? base[1] : { body: '#5f7fa8', trim: '#c8d4e4' });
  const arms = armsOf(w && w.name); if (arms) o.arms = arms; if (list.some(x => x.slot === 'armor')) o.sleeve = true;
  const bare = !!(eq && eq.known && !w), sheet = sheetOf(w && w.kind, h.sect, female); if (bare) o.bare = true;
  return dressed(bare ? EMPTY[sheet] || (female ? 'heroine' : 'swordsman') : sheet, o, { look: 'hero', weapon: w && w.kind || null, bare });
}
const dressed = (sheet, outfit, o) => ({ sheet: 'hero/' + sheet, paint: outfit ? wear(outfit) : null, outfit, legs: outfit ? outfit.skirt === 'long' ? outfit.body : outfit.legs || null : null, scale: 1, human: true, ...o });
const beast = (sheet, m, scale, o) => ({ sheet: 'mob/' + sheet, paint: m ? mul(...m) : null, scale: scale || 1, mob: true, ...o });
export function npcDress(p) {
  const n = p.name || '', s = hash(n || p.id || ''), r = rng(s), look = p.look || 'fighter', o = { look, seed: s }, known = Object.values(p.worn || {}).some(Boolean) || /第.{1,4}代|弟子|家臣/.test(p.title || ''), npc = p.npc !== false && !known;   // 穿着衣服的、有门派辈分的一定是人
  const wk = p.weapon && (p.weapon.kind || (/剑/.test(p.weapon) ? 'sword' : /刀/.test(p.weapon) ? 'blade' : /杖|棍|棒/.test(p.weapon) ? 'staff' : /枪|戟/.test(p.weapon) ? 'spear' : null)); o.weapon = wk || null;
  if (npc) {
    const m = MOBS.find(q => q[0].test(n)); if (m && !isPerson(n)) return beast(m[1], m[2], m[3], o);
    if (['horse', 'beast', 'snake', 'bird'].includes(look) && !isPerson(n)) { const b = look !== 'horse' && BEASTS.find(q => q[0].test(n)); if (b) return beast(b[1], b[2], b[3], o); return { ...o, draw: look, mob: true, scale: 1 }; }   // 没素材的马、羊、鸡这些自己画
  }
  // 当面见过他换装的，按真穿的画；名人有自己的样子；其余按门派、身份从几套里挑，同一个名字每次一样
  const worn = Object.entries(p.worn || {}).filter(e => e[1]).map(([slot, name]) => ({ slot, name })), hue = clothHue(n), dress = (sheet, f, q) => dressed(sheet, f || hue ? outfitOf(worn, hue ? { ...f, body: hue } : f) : null, q || o), any = l => ({ ...r.pick(l) });
  const star = FAMOUS.find(f => f[0].test(n)); if (star && p.npc !== false) return dressed(star[1], outfitOf(worn, star[2]), { ...o, scale: star[3] || 1 });
  const sect = SECT.find(q => q[0].test(p.title || '')), sf = sect && look !== 'child' ? sect[1] : null, kin = l => sf && r.chance(.7) ? { ...sf } : any(l), hair = r.pick([null, null, '#4a3a2e', '#3a3f4a']), man = f => (hair && !f.hair ? f.hair = hair : 0, !f.beard && r.chance(.22) ? f.beard = { c: '#2e2826' } : 0, f);
  switch (look) {
    case 'monk': return dress('monk', r.pick([null, { body: '#8f7d5c', trim: '#c9b384', sleeve: false }, { body: '#a5502f', trim: '#e8b440', skirt: 'long', sleeve: false }, { body: '#7a7486', trim: '#c0bccc', skirt: 'long', sleeve: true }]));
    case 'taoist': return dress('swordsman', man(kin(LOOKS.taoist)));
    case 'soldier': return r.chance(.85) ? dress('spearman', any(LOOKS.soldier)) : beast('soldier', null, 1, o);
    case 'beggar': return dress('staffbeggar', any(LOOKS.beggar));
    case 'elder': return dress(r.pick(['fanscholar', 'fanscholar', 'staffbeggar']), any(LOOKS.elder), { ...o, old: true });
    case 'child': return dress(r.chance(.5) ? 'fanscholar' : 'heroine', any(LOOKS.child), { ...o, scale: .7 });
    case 'merchant': return dress('fanscholar', any(LOOKS.merchant));
    case 'lady': return dress((BY_WEAPON[wk] || [0, r.chance(.6) ? 'heroine' : 'twinblade'])[1], kin(LOOKS.lady));
    default: return dress((BY_WEAPON[wk] || [r.pick(['swordsman', 'saber', 'spearman', 'staffbeggar', 'fanscholar', 'swordsman', 'saber'])])[0], man(kin(LOOKS.fighter)));
  }
}

// 打法 → 用哪几段动作。cast 是推掌，其余轮着来
const SWING = { cast: [['cast', 1, 1]], fist: [['combo1', 2, 6], ['combo2', 3, 7]], weapon: [['combo1', 2, 7], ['combo2', 2, 7], ['combo3', 2, 7]], dash: [['dash', 0, 0]] };
// 空手时的拳脚：每套身体挑抹得干净、手往前伸的几帧。guard 架势，idle 只在这几帧里来回
const PALM = [['cast', 0], ['cast', 1], ['cast', 1]];
export const BARE = {
  swordsman: { guard: ['combo2', 4], block: ['block', 0], hits: [[['combo2', 3], ['combo3', 6], ['combo3', 7]], PALM, [['combo1', 4], ['combo1', 5], ['combo3', 7]]] },
  heroine: { guard: ['combo2', 2], block: ['block', 0], hits: [[['combo2', 2], ['combo2', 4], ['combo2', 4]], PALM, [['combo2', 3], ['combo3', 3], ['combo3', 5]]] },
  fanscholar: { guard: ['combo3', 3], block: ['cast', 0], hits: [[['combo3', 3], ['combo2', 5], ['combo2', 7]], PALM, [['combo3', 4], ['combo3', 2], ['combo3', 0]]] },
  staffbeggar: { guard: ['combo1', 2], block: ['block', 0], hits: [[['combo1', 3], ['combo1', 4], ['combo1', 5]], PALM, [['combo2', 7], ['combo2', 8], ['combo3', 1]]] },
  monk: { guard: ['block', 0], block: ['block', 0], idle: [5, 15], hits: [PALM, [['block', 0], ['cast', 1], ['cast', 1]], [['dash', 0], ['cast', 1], ['cast', 1]]] },
};
function barePose(d, a, t, act, u, loop) {
  const B = BARE[d.sheet.split('/')[1]], still = () => { if (!B.idle) return loop('idle'); const [x, y] = B.idle, n = y - x, k = Math.floor(t * 8) % (n * 2); return ['idle', x + (k > n ? n * 2 - k : k)]; };
  if (act && t < act.at + act.dur && t >= act.at) switch (act.name) {
    case 'charge': return act.pose === 'dash' ? ['dash', 0] : ['cast', 0];
    case 'strike': { if (act.pose === 'dash') return ['dash', 0]; const l = act.pose === 'cast' ? PALM : B.hits[(act.i || 0) % B.hits.length]; return l[Math.min(2, Math.floor(clamp(u * 1.6, 0, 1) * 3))]; }
    case 'parry': return B.block; case 'dodge': return u < .6 ? ['jump', 0] : still(); case 'hit': return ['hurt', 0]; case 'bound': return Math.floor(t * 7) % 2 ? ['hurt', 0] : B.block;
  }
  if (a.walk) return loop('walk', a.fast ? 1.7 : 1.15); return a.base === 'meditate' ? ['hurt', 0] : a.base === 'guard' ? B.guard : still();
}
// 当前该画哪一帧。a.act = { name, at, dur, pose, i }
export function poseOf(a, t) {
  const d = a.dress, n = d.sheet, loop = (k, sp = 1) => [k, Math.floor((t + (d.seed || 0) % 7) * fps(n, k) * sp) % Math.max(1, count(n, k))], act = a.act, u = act ? clamp((t - act.at) / act.dur, 0, 1) : 1;
  if (d.mob) { if (a.base === 'faint') return ['death', Math.min(count(n, 'death') - 1, Math.floor((t - (a.fell ?? -9)) * 9))]; if (act && act.name === 'strike' && u < 1) return ['attack', Math.floor(u * count(n, 'attack'))]; return a.walk ? loop('move', 1.2) : loop('idle'); }
  if (a.base === 'faint') return t - (a.fell ?? -9) < .16 ? ['hurt', 0] : ['fall', 0];
  if (d.bare) return barePose(d, a, t, act, u, loop);
  if (act && t < act.at + act.dur && t >= act.at) switch (act.name) {
    case 'charge': return act.pose === 'dash' ? ['dash', 0] : act.pose === 'weapon' ? ['combo1', Math.min(1, Math.floor(u * 3))] : ['cast', 0];
    case 'strike': { const l = SWING[act.pose] || SWING.weapon, [k, x, y] = l[(act.i || 0) % l.length]; return [k, Math.min(count(n, k) - 1, x + Math.floor(clamp(u * 1.25, 0, 1) * (y - x + .99)))]; }
    case 'parry': return ['block', 0]; case 'dodge': return u < .6 ? ['jump', 0] : loop('idle'); case 'hit': return ['hurt', 0]; case 'bound': return [Math.floor(t * 7) % 2 ? 'hurt' : 'block', 0];
  }
  if (a.walk) return loop('walk', a.fast ? 1.7 : 1.15); if (a.base === 'meditate') return ['idle', 0];
  return a.base === 'guard' ? ['combo1', 0] : loop('idle');
}
// 名字该写多高
export function heightOf(a) { const d = a.dress; if (d.draw) return (d.draw === 'horse' ? 72 : d.draw === 'beast' ? 40 : 30) * d.scale; const f = frame(d.sheet, 'idle', 0, d.paint), h = f ? Math.min(82, -f.dy - (d.paint && d.paint.pad ? 14 : 0) + (d.outfit && d.outfit.hat ? 5 : 0)) : 74; return (a.base === 'faint' ? Math.min(24, h) : a.base === 'meditate' ? h - 24 : h) * d.scale; }

const scratch = canvas(8, 8), sc = scratch.getContext('2d');
// 画一个人到低分辨率画布上。o: rot 倾斜 / sx sy 伸缩 / flash 闪白 / rim 描边颜色 / ghost 残影颜色 / fade
export function drawFigure(c, a, t, x, y, o = {}) {
  const d = a.dress, dir = a.face || 1, k = d.scale || 1, fade = o.fade ?? 1; if (fade <= .02) return; x = Math.round(x); y = Math.round(y); const lay = a.base === 'faint' && !d.mob, since = t - (a.fell ?? -9);
  if (!o.ghost) { c.globalAlpha = .34 * fade; c.fillStyle = '#0b0d1a'; const w = Math.round((lay ? 34 : d.mob ? 26 : 17) * k), sy = Math.round(a.y); c.fillRect(x - w, sy - 1, w * 2, 3); c.fillRect(x - w + 4, sy - 2, w * 2 - 8, 5); }
  if (d.draw) { const p = beastArt(d); c.save(); c.globalAlpha = fade; c.translate(x, y + (a.base === 'faint' ? 0 : Math.round(Math.sin(t * 3 + d.seed) * .5 - .5))); c.scale(dir, a.base === 'faint' ? -.5 : 1); c.drawImage(o.flash ? white(p) : p, -p.width / 2, a.base === 'faint' ? 0 : -p.height + 2); c.restore(); c.globalAlpha = 1; return; }
  const [n, i] = poseOf(a, t), f = frame(d.sheet, n, i, d.paint);
  if (!f) return;   // 图还没到，先只有影子和名字
  let rot = o.rot || 0, sx = o.sx || 1, sy = o.sy || 1, ox = 0, oy = 0;
  if (lay) { const e = clamp((since - .08) / .3, 0, 1), b = since > .38 && since < .62 ? Math.sin((since - .38) / .24 * Math.PI) * 5 : 0; rot = -1.5 * e * e; oy = -Math.sin(e * Math.PI) * 10 - b - 7 * e; ox = -dir * -26 * e; }
  else if (a.walk && !d.mob) { rot = a.fast ? .1 : .04; oy = -Math.abs(Math.sin(t * (a.fast ? 15 : 10))) * (a.fast ? 2 : 1); }
  const put = img => { c.save(); c.translate(x + Math.round(ox), y + Math.round(oy)); c.scale(dir * k * sx, k * sy); if (rot) c.rotate(rot); c.drawImage(img, f.dx, f.dy); c.restore(); };
  if (o.ghost) { c.globalAlpha = fade; put(frame(d.sheet, n, i, over(d.paint, flat(o.ghost))).cv); c.globalAlpha = 1; return; }
  if (a.base === 'meditate' && !a.walk && !(a.act && t < a.act.at + a.act.dur)) return sit(c, f, x, y, dir, k, d, t, fade, o);
  if (o.rim) { c.globalAlpha = fade * (o.rimA ?? .8); const r = frame(d.sheet, n, i, over(d.paint, flat(o.rim))).cv; for (const [p, q] of [[-1, 0], [1, 0], [0, -1]]) { c.save(); c.translate(p, q); put(r); c.restore(); } }
  c.globalAlpha = fade; put(f.cv); if (o.flash) { c.globalAlpha = fade * o.flash; put(frame(d.sheet, n, i, over(d.paint, flat('#ffffff'))).cv); } c.globalAlpha = 1;
}
// 盘腿坐：素材里没有，用站姿的上半身配一双盘起来的腿
function sit(c, f, x, y, dir, k, d, t, fade, o) {
  const h = -f.dy, cut = h - 26, br = Math.sin(t * 1.6) > .3 ? 1 : 0, w = f.cv.width; let col = d.legs; if (!col) { const p = f.cv.getContext('2d').getImageData(0, Math.max(0, h - 34), w, 6).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 200) { for (let j = 0; j < 3; j++) s[j] += p[i + j]; n++; } col = d.legs = '#' + s.map(v => Math.round(v / Math.max(1, n)).toString(16).padStart(2, '0')).join(''); }
  c.save(); c.globalAlpha = fade; c.translate(x, y); c.scale(dir * k, k); if (o.rim) { c.fillStyle = o.rim; c.globalAlpha = fade * .5; c.fillRect(-20, -11, 40, 11); c.globalAlpha = fade; }
  c.drawImage(f.cv, 0, 0, w, cut, f.dx, -cut - 7 + br, w, cut); const e = '#1a1822', L = (x0, y0, w0, h0, q) => { c.fillStyle = q; c.fillRect(x0, y0, w0, h0); };
  // 一行一行叠出两条盘着的腿：[离地多高, 半宽]
  const row = [[10, 9], [9, 13], [8, 16], [7, 18], [6, 19], [5, 19], [4, 19], [3, 18], [2, 16], [1, 13]];
  for (const [q, w0] of row) L(-w0 - 1, -q - 1, w0 * 2 + 2, 3, e); for (const [q, w0] of row) L(-w0, -q, w0 * 2, 1, q > 7 ? light(col, .18) : q > 4 ? col : dark(col, .25));
  for (let j = 0; j < 9; j++) { L(-10 + j * 2, -7 + (j >> 1), 2, 1, dark(col, .55)); L(8 - j * 2, -5 + (j >> 2), 2, 1, dark(col, .45)); }
  L(-15, -3, 5, 2, '#e8b98f'); L(10, -3, 5, 2, '#e8b98f'); c.restore(); c.globalAlpha = 1;
}
function white(p) { if (scratch.width !== p.width || scratch.height !== p.height) { scratch.width = p.width; scratch.height = p.height; } sc.globalCompositeOperation = 'copy'; sc.drawImage(p, 0, 0); sc.globalCompositeOperation = 'source-in'; sc.fillStyle = '#fff'; sc.fillRect(0, 0, p.width, p.height); return scratch; }

// 没有素材的牲口：矢量画一遍，再压成硬边的小图
const arts = new Map();
function beastArt(d) {
  const key = d.draw + d.seed % 12; if (arts.has(key)) return arts.get(key); const s = d.draw === 'horse' ? .42 : .4, cv = canvas(120, 84), c = cv.getContext('2d', { willReadFrequently: true }); c.translate(56, 80); c.scale(s, s); animal(c, d.draw, 0, d.seed);
  const g = c.getImageData(0, 0, 120, 84), p = g.data; for (let i = 0; i < p.length; i += 4) { p[i + 3] = p[i + 3] > 110 ? 255 : 0; for (let j = 0; j < 3; j++) p[i + j] = Math.round(p[i + j] / 28) * 28; } c.putImageData(g, 0, 0); arts.set(key, cv); return cv;
}
function limb(c, a, b, d, w0, w1, col) {   // 两段肢体，圆润
  c.strokeStyle = INK; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = w0 + 3; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.lineWidth = w1 + 3; c.beginPath(); c.moveTo(...b); c.lineTo(...d); c.stroke();
  c.strokeStyle = col; c.lineWidth = w0; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.lineWidth = w1; c.beginPath(); c.moveTo(...b); c.lineTo(...d); c.stroke();
}
function animal(c, k, t, seed) {
  const r = rng(seed), b = Math.sin(t * 2 + seed % 6), st = () => { c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); };
  if (k === 'horse' || k === 'beast') {
    const H = k === 'horse', col = H ? r.pick(['#8a5a38', '#6b4a3a', '#d8d2c4', '#4a4442']) : r.pick(['#a8804e', '#7d7a72', '#5f564c']), s = H ? 1 : .62; c.scale(s, s);
    for (const [x, o] of [[-46, 0], [40, 1], [-33, 1], [52, 0]]) { const q = Math.sin(t * 1.1 + o * 2) * 2; limb(c, [x, -74], [x + q - 3, -38], [x + q, -5], 17, 9, o ? col : dark(col, .24)); poly(c, [[x + q - 7, -6], [x + q + 8, -6], [x + q + 9, 1], [x + q - 8, 1]], '#2f2a28'); }
    brush(c, [[-60, -100, .8], [-82, -84, 1], [-85 + b * 5, -34, .2]], H ? 21 : 13, dark(col, .4)); c.beginPath(); c.moveTo(-63, -92); c.quadraticCurveTo(-62, -122, -28, -119); c.quadraticCurveTo(8, -108, 40, -121); c.quadraticCurveTo(68, -122, 66, -88); c.quadraticCurveTo(62, -60, 28, -58); c.quadraticCurveTo(-10, -49, -44, -60); c.quadraticCurveTo(-64, -66, -63, -92); c.fillStyle = vgrad(c, -122, -52, [light(col, .16), col, dark(col, .28)]); c.fill(); st();
    if (H) { c.beginPath(); c.moveTo(36, -114); c.quadraticCurveTo(58, -152, 74, -172 + b); c.quadraticCurveTo(88, -184 + b, 100, -166 + b); c.lineTo(122, -136 + b); c.quadraticCurveTo(121, -124 + b, 108, -125 + b); c.quadraticCurveTo(92, -138 + b, 88, -132); c.quadraticCurveTo(80, -96, 60, -80); c.closePath(); c.fillStyle = col; c.fill(); st(); poly(c, [[76, -172 + b], [77, -190 + b], [88, -176 + b]], col, INK, 1.8); oval(c, 95, -160 + b, 2.6, 3, INK); for (let i = 0; i < 7; i++) brush(c, [[74 - i * 6, -172 + i * 9 + b, 1], [60 - i * 5, -164 + i * 9, .8], [52 - i * 4 + b * 2, -142 + i * 10, .1]], 10, dark(col, .5)); poly(c, [[-22, -119], [18, -115], [14, -86], [-20, -86]], '#a5352c', INK, 1.6); line(c, -20, -102, 16, -100, '#c9a24b', 3); }
    else { oval(c, 82, -112 + b, 31, 26, col, INK, 2); oval(c, 107, -103 + b, 16, 12, light(col, .22), INK, 1.8); oval(c, 119, -108 + b, 4.5, 4, INK); for (const x of [66, 86]) poly(c, [[x, -130 + b], [x + 5, -152 + b], [x + 17, -133 + b]], dark(col, .15), INK, 1.7); oval(c, 90, -117 + b, 2.8, 3.2, INK); }
  } else if (k === 'snake') { const col = r.pick(['#5f8a4c', '#a8804e', '#4a5a5e']); for (const [w, q] of [[25, INK], [21, col], [8, light(col, .35)]]) { c.strokeStyle = q; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(-72, -8); c.bezierCurveTo(-34, -46, -22, 26, 10, -10); c.bezierCurveTo(26, -34, 12, -62, 32, -78 + b * 4); c.stroke(); } oval(c, 41, -83 + b * 4, 18, 11, col, INK, 2); oval(c, 46, -87 + b * 4, 2.2, 2.6, INK); line(c, 58, -82 + b * 4, 74, -79 + b * 6, '#c23b2b', 2); }
  else { const col = r.pick(['#8a7058', '#c9c4b4', '#5a6a72']), y = -34; for (const x of [-4, 7]) line(c, x, -14, x + 2, 0, '#b8803a', 3); oval(c, 0, y, 30, 21, col, INK, 2); brush(c, [[-22, y, 1], [-46, y - 8 + b * 3, .8], [-58, y - 2 + b * 4, .1]], 18, dark(col, .28)); brush(c, [[8, y - 4, .8], [-10, y + 4, 1], [-28, y - 2, .1]], 20, dark(col, .2)); oval(c, 27, y - 23 + b, 13, 12, light(col, .1), INK, 1.8); poly(c, [[38, y - 26 + b], [53, y - 21 + b], [38, y - 18 + b]], '#d99a3c', INK, 1.4); oval(c, 30, y - 26 + b, 2, 2.3, INK); }
  return { hand: [40, -70], chest: [0, -70] };
}
