// 人物：谁用哪套像素动画、穿什么颜色、每个动作取哪几帧。改长相改前半段的几张表就行。
import { rng, hash, light, dark, clamp } from './ink.js';
import { frame, count, fps, flat, mul, over } from './assets.js';
import { wear } from './outfit.js';
import { holding } from './arms.js';
import { ageOf, faceOf, put } from './looks.js';
import { NEEDLE, FAMOUS, SECT, LOOKS, clayOf, clothHue, outfitOf, colorOf, GEAR } from './gear.js';

// 门派 → 空着手、又没见过兵器时用哪套身体 [男, 女]。衣服在 gear.js
const SECTS = [[/密宗|血刀|少林/, 'monk', 'twinblade'], [/逍遥|桃花|慕容|大理|段/, 'fanscholar', 'heroine'], [/丐/, 'staffbeggar', 'heroine'], [/明教|日月|铁掌|白驼/, 'saber', 'twinblade'], [/星宿|神龙|朝廷|官/, 'spearman', 'twinblade'], [/古墓|灵鹫/, 'swordsman', 'twinblade']];
// 兵器种类 → 身体。素材的兵器和人画在一起，换一类兵器就是换一套动作
const BY_WEAPON = { sword: ['swordsman', 'heroine'], blade: ['saber', 'twinblade'], staff: ['staffbeggar', 'spearman'], spear: ['spearman', 'spearman'], dart: ['archer', 'archer'], axe: ['saber', 'twinblade'], hammer: ['saber', 'twinblade'], whip: ['fanscholar', 'heroine'], music: ['fanscholar', 'heroine'] };

// 不是人的：是哪一种由网关判断（gateway/species.py，字段 species），这里只管长什么样。[素材, 换色, 大小, 咬人抓人时的样子]
// 换色是红绿蓝各乘几倍；出处、哪些是拿相近动物改的，见 docs/art-sources.md 第十二节
const CLAW = { sprite: 'tiger_claw', color: 'steel' }, BITE = { sprite: 'ink_splash', color: 'amber' }, VENOM = { sprite: 'ink_splash', color: 'poison' };
export const SPECIES = {
  deer: ['deer', null, 1, BITE], doe: ['doe', null, 1, BITE], gazelle: ['goat', [1.25, 1, .7], 1, BITE], goat: ['goat', null, 1, BITE], sheep: ['sheep', null, 1, BITE], camel: ['camel', null, 1, BITE],
  horse: ['horse', null, 1, BITE], horsewhite: ['horsewhite', null, 1, BITE], horseblack: ['horseblack', null, 1, BITE], horsegold: ['horsegold', null, 1, BITE], horsepurple: ['horse', [.8, .72, 1.15], 1, BITE], horsegrey: ['horsewhite', [.8, .9, 1], 1, BITE], donkey: ['donkey', null, 1, BITE],
  ox: ['ox', null, 1, BITE], buffalo: ['buffalo', null, 1, BITE], yak: ['buffalo', [.75, .62, .6], 1, BITE], boar: ['boar', null, 1, BITE],
  tiger: ['tiger', null, 1, CLAW], leopard: ['leopard', null, 1, CLAW], lion: ['lion', null, 1, CLAW], bear: ['bear', null, 1, CLAW], bearblack: ['bearblack', null, 1, CLAW], bearwhite: ['bearwhite', null, 1, CLAW],
  wolf: ['wolf', null, .68, CLAW], wolfwhite: ['wolf', [1.9, 2, 2.1], .68, CLAW], fox: ['fox', null, 1, CLAW], foxwhite: ['foxwhite', null, 1, CLAW], dog: ['dog', null, 1, CLAW], dogwhite: ['dogwhite', null, 1, CLAW], dogblack: ['dogblack', null, 1.25, CLAW], cat: ['cat', null, 1, CLAW],
  monkey: ['monkey', null, 1, CLAW], rabbit: ['rabbit', null, 1, BITE], rabbitwhite: ['rabbitwhite', null, 1, BITE], squirrel: ['squirrel', null, 1, BITE],
  snake: ['snake', null, .62, VENOM], snakegold: ['snake', [1.9, 1.3, .5], .62, VENOM], snakewhite: ['snake', [1.7, 1.6, 1.8], .62, VENOM], snakedark: ['snake', [.65, .6, .75], .62, VENOM], snakeflower: ['snake', [1.4, 1, .8], .62, VENOM],
  python: ['snake', [1.1, .95, .7], .95, BITE], pythonred: ['snake', [1.6, .6, .5], .95, BITE], pythonblack: ['snake', [.5, .5, .6], .95, BITE], pythonpurple: ['snake', [1.2, .65, 1.5], .95, BITE],
  eagle: ['eagle', null, 1, CLAW], condor: ['thunderbird', [1.5, 1.1, .8], 1, CLAW], crane: ['crane', null, 1, BITE], egret: ['egret', null, 1, BITE], crow: ['crow', null, 1, BITE], sparrow: ['sparrow', null, 1, BITE], dove: ['dove', null, 1, BITE], duck: ['duck', null, 1, BITE], chicken: ['chicken', null, 1, BITE],
  fish: ['fish', null, 1, BITE], crab: ['crab', null, 1, CLAW], toad: ['toad', null, .8, VENOM], bee: ['bee', null, 1, VENOM], beewhite: ['bee', [1.15, 1.25, 1.7], 1, VENOM], beered: ['bee', [1.3, .6, .5], 1.2, VENOM], spider: ['spider', null, 1, VENOM], scorpion: ['scorpion', null, 1, VENOM], centipede: ['centipede', null, 1, VENOM], sandworm: ['sandworm', null, 1, VENOM], bat: ['bat', null, 1, CLAW],
  // 精怪和木石人：不是动物，出招照武功类别走
  foxdemon: ['foxdemon', null, .8], golem: ['golem'], bronze: ['golem', [1.35, 1.05, .6]], dummy: ['golem', [1.2, .85, .55], .85], rubber: ['golem', [1.3, .75, .75], .85], treant: ['treant'], elf: ['treant', [.95, 1.15, .85], .8], jiangshi: ['jiangshi'], skeleton: ['skeleton'], ghost: ['ghost'], waterghost: ['waterghost'], foxfire: ['foxfire'], paperdoll: ['paperdoll'], peachspirit: ['peachspirit'], swordspirit: ['swordspirit'],
  unknown: ['unknown', null, 1, BITE],   // 认不出的：一小团暗影，不当人画，也不画问号；名字总写着（stage.js 的 shown）
};

const sheetOf = (kind, sect, female) => { const row = SECTS.find(r => r[0].test(sect || '')), k = Object.hasOwn(BY_WEAPON, kind || '') && BY_WEAPON[kind], q = female ? 1 : 0; return row && row[1] === 'monk' && !q && (!k || kind === 'staff') ? 'monk' : k ? k[q] : row ? row[q + 1] : ['swordsman', 'heroine'][q]; };
// 没给衣服的和尚：黄褐僧衣
const PLAIN = { monk: { body: '#b98a4a', trim: '#e0c080', sleeve: false } };
// 空着手用的身体：这五套把兵器抹掉后最干净，其余身体的刀剑抹不净
const EMPTY = { monk: 'monk', fanscholar: 'fanscholar', staffbeggar: 'staffbeggar', heroine: 'heroine', twinblade: 'heroine', saber: 'swordsman', spearman: 'swordsman', archer: 'swordsman', swordsman: 'swordsman' };
const armsOf = n => n ? Object.hasOwn(GEAR, n) ? GEAR[n].c : colorOf(n, null) : null;
// 红衣绣客（gear.js 的 NEEDLE）只给使针的女子、阴柔角色和东方不败；别的使针男子还是男装，只换针法。男女以游戏文字为准
const SOFTLY = /东方不败|阴柔|不男不女/;
const embroiderer = (name, face, female, q) => dressed('heroine', put({ ...NEEDLE }, faceOf(name, { ...face, gender: 'f', age: 'young', hair: 'long' }), false), { ...q, bare: false, female });
// 主角：按身上真实的装备穿，头脸是他自己的（looks.js）。last 是上一把拿过的兵器，刚放下时先不换身体，免得来回跳；确实空着手就把画上的兵器抹掉
export function heroDress(hero, eq, last) {
  const h = hero || {}, w = eq && eq.weapon || last, said = /女/.test(h.gender || '') ? 'f' : /男/.test(h.gender || '') ? 'm' : null, F = faceOf(h.name, { ...(said && { gender: said }), ...h.face }, h.sect), female = F.gender === 'f';
  const base = SECT.find(r => r[0].test(h.sect || '')), list = eq && eq.worn || [], { hat, ...own } = base ? base[1] : { body: '#5f7fa8', trim: '#c8d4e4' }, o = outfitOf(list, own), dressy = list.some(x => x.slot === 'armor' || x.slot === 'cloth');
  const arms = armsOf(w && w.name); if (arms) o.arms = arms; if (list.some(x => x.slot === 'armor')) o.sleeve = true; put(o, F, dressy);
  const bare = !!(eq && eq.known && !w), q = { look: 'hero', weapon: w && w.kind || null, bare, female }; if (bare) o.bare = true;
  // 素材里拿杖、枪、弓的都是男子：女子拿这些，用女侠的身子另画一把
  const needle = !bare && /针/.test(w && w.name || '');
  if (needle && female) return embroiderer(h.name, h.face, true, q);
  if (needle) { o.prop = 'needle'; return dressed('swordsman', o, q); }
  if (female) { const g = !bare && holding(w, true), body = !g || g.body === 'archer' ? 'heroine' : g.body; if (g && g.prop) o.prop = g.prop; return dressed(body, o, q); }
  let sheet = sheetOf(w && w.kind, h.sect, false); if (sheet === 'monk' && F.hair !== 'bald') sheet = bare ? 'swordsman' : 'staffbeggar';   // 僧人的身子只给光头的用
  return dressed(bare ? EMPTY[sheet] || 'swordsman' : sheet, o, q);
}
const dressed = (sheet, outfit, o) => ({ sheet: 'hero/' + sheet, paint: outfit ? wear(outfit) : null, outfit, legs: outfit ? outfit.skirt === 'gown' ? outfit.under || outfit.trim : outfit.skirt === 'long' ? outfit.body : outfit.legs || null : null, scale: 1, human: true, ...o, needle: !!outfit && outfit.prop === 'needle' });
const beast = (sheet, m, scale, o) => ({ sheet: 'mob/' + sheet, paint: m ? mul(...m) : null, scale: scale || 1, mob: true, ...o });
export function npcDress(p) {
  const n = p.name || '', s = hash(n || p.id || ''), r = rng(s), look = p.look || 'fighter', clay = clayOf(n), face = p.face || {}, known = !!clay || Object.values(p.worn || {}).some(Boolean), arm = p.weapon || null, o = { look, seed: s, weapon: arm && arm.kind || null };   // 穿着衣服的一定是人
  if (p.species && !known) { const k = Object.hasOwn(SPECIES, p.species) ? p.species : 'unknown', [q, m, z, bite] = SPECIES[k]; return beast(q, m, z, { look, seed: s, species: k, bite: bite || null }); }
  // 当面见过他换装的，按真穿的画；名人有自己的样子；其余按门派、身份从几套里挑，同一个名字每次一样（抽签的次序和有没有兵器无关，换兵器不换衣服）
  const worn = Object.entries(p.worn || {}).filter(e => e[1]).map(([slot, name]) => ({ slot, name })), hue = clothHue(n), any = l => ({ ...r.pick(l) });
  // 兵器跟着文字走：知道拿什么就换成那一样；不知道就空着手，不替他编一件
  const dress = (sheet, f, q, F) => {
    const female = F ? F.gender === 'f' : /^(heroine|twinblade)$/.test(sheet), soft = p.npc !== false && SOFTLY.test(n + (p.title || ''));
    if (!clay && /针/.test(arm && arm.name || '') && (female || soft)) return embroiderer(n, face, face.gender !== 'm', q || o);
    const h = holding(arm, female), keep = h && !h.prop && arm.kind === 'staff' && sheet === 'monk', body = keep ? 'monk' : h ? h.body : EMPTY[sheet] || 'swordsman', fit = outfitOf(worn, hue ? { ...f, body: hue } : f || PLAIN[sheet] || PLAIN.monk);
    if (f && f.prop) { fit.prop = f.prop; delete fit.arms; } else if (!h) { fit.bare = true; delete fit.arms; } else { fit.arms = armsOf(arm.name) || (arm.name && /[钢铁]/.test(arm.name) ? '#9aa4b2' : arm.kind === 'staff' ? /竹/.test(arm.name || '') ? '#4f9a5a' : '#8a6242' : null); if (!fit.arms) delete fit.arms; if (h.prop) fit.prop = h.prop; }
    if (F) put(fit, F, worn.some(x => x.slot === 'armor' || x.slot === 'cloth'));
    return dressed(body, fit, { ...(q || o), bare: !h && !fit.prop, female: f && f.prop && face.gender === 'm' ? false : female });
  };
  if (clay) { const d = dress('spearman', { ...clay[0] }, { ...o, scale: clay[1], clay: true }); if (d.outfit.arms) { d.outfit.arms = '#6f9080'; d.paint = wear(d.outfit); } return d; }      // 陶俑：铜绿的兵器
  const star = FAMOUS.find(f => f[0].test(n)); if (star && p.npc !== false) return dress(star[1], star[2], { ...o, scale: star[3] || 1 }, star[4] && faceOf(n, { gender: 'f', ...star[4] }));
  const sect = SECT.find(q => q[0].test(p.title || '')), sf = sect && look !== 'child' ? sect[1] : null, kin = l => sf && r.chance(.7) ? { ...sf } : any(l), hair = r.pick([null, null, '#4a3a2e', '#3a3f4a']), man = f => (hair && !f.hair ? f.hair = hair : 0, face.gender === 'm' && !f.beard && r.chance(.22) ? f.beard = { c: '#2e2826' } : 0, f);
  // 女子：尼姑、道姑、婆婆、中年、年轻、少女各有各的样子
  if (face.gender === 'f' || look === 'lady' && face.gender !== 'm') {
    const nun = look === 'monk', age = face.age || ageOf(face.years) || (look === 'child' ? 'teen' : look === 'elder' ? 'old' : 'young'), F = faceOf(n, { ...(nun && { hair: 'cap' }), ...(look === 'taoist' && { hair: 'bun' }), ...face, gender: 'f', age });
    const f = nun ? any(LOOKS.nun) : look === 'taoist' ? any(LOOKS.priestess) : age === 'old' ? any(LOOKS.granny) : age === 'middle' ? kin(LOOKS.matron) : age === 'teen' ? any(LOOKS.girl) : kin(LOOKS.lady); if (f.hat && f.hat.k !== 'pin') delete f.hat; if (nun) delete f.hat;
    return dress('heroine', f, { ...o, scale: look === 'child' ? .8 : 1 }, F);
  }
  // 别的玩家：和我们的角色一样，头脸按名字固定
  if (p.npc === false && look !== 'monk') { const { hat, ...f } = kin(look === 'taoist' ? LOOKS.taoist : LOOKS.fighter); return dress('swordsman', f, o, faceOf(n, face, p.title)); }
  switch (look) {
    case 'monk': return dress('monk', r.pick([null, { body: '#8f7d5c', trim: '#c9b384', sleeve: false }, { body: '#a5502f', trim: '#e8b440', skirt: 'long', sleeve: false }, { body: '#7a7486', trim: '#c0bccc', skirt: 'long', sleeve: true }]));
    case 'taoist': return dress('swordsman', man(kin(LOOKS.taoist)));
    case 'soldier': r.chance(.85); return dress('spearman', any(LOOKS.soldier));
    case 'beggar': return dress('staffbeggar', any(LOOKS.beggar));
    case 'elder': return dress(r.pick(['fanscholar', 'fanscholar', 'staffbeggar']), any(LOOKS.elder), { ...o, old: true });
    case 'child': return dress('fanscholar', any(LOOKS.child), { ...o, scale: .7 });
    case 'merchant': return dress('fanscholar', any(LOOKS.merchant));
    default: r.pick([0]); return dress('swordsman', man(kin(LOOKS.fighter)));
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
    case 'taunt': return act.angry ? B.guard : u % .34 < .2 ? ['cast', 0] : still(); case 'parry': return B.block; case 'dodge': return u < .6 ? ['jump', 0] : still(); case 'hit': return ['hurt', 0]; case 'bound': return Math.floor(t * 7) % 2 ? ['hurt', 0] : B.block;
  }
  if (a.walk) return loop('walk', a.fast ? 1.7 : 1.15); return a.base === 'meditate' ? ['hurt', 0] : a.base === 'guard' ? B.guard : still();
}
// 当前该画哪一帧。a.act = { name, at, dur, pose, i }
export function poseOf(a, t) {
  const d = a.dress, n = d.sheet, loop = (k, sp = 1) => [k, Math.floor((t + (d.seed || 0) % 7) * fps(n, k) * sp) % Math.max(1, count(n, k))], act = a.act, u = act ? clamp((t - act.at) / act.dur, 0, 1) : 1;
  if (d.mob) {
    if (a.base === 'faint') return ['death', Math.min(count(n, 'death') - 1, Math.floor((t - (a.fell ?? -9)) * 9))]; const hurt = count(n, 'hurt') ? ['hurt', Math.min(count(n, 'hurt') - 1, Math.floor(u * count(n, 'hurt')))] : ['idle', 0];
    if (act && t >= act.at && u < 1) switch (act.name) { case 'strike': return ['attack', Math.floor(u * count(n, 'attack'))]; case 'charge': return ['attack', 0]; case 'hit': case 'bound': case 'parry': return hurt; }
    return a.walk ? loop('move', a.fast ? 1.8 : 1.2) : loop('idle');
  }
  if (a.base === 'faint') return t - (a.fell ?? -9) < .16 ? ['hurt', 0] : ['fall', 0];
  if (d.bare) return barePose(d, a, t, act, u, loop);
  if (act && t < act.at + act.dur && t >= act.at) switch (act.name) {
    case 'charge': return act.pose === 'dash' ? ['dash', 0] : act.pose === 'weapon' ? ['combo1', Math.min(1, Math.floor(u * 3))] : ['cast', 0];
    case 'strike': { const l = SWING[act.pose] || SWING.weapon, [k, x, y] = l[(act.i || 0) % l.length]; return [k, Math.min(count(n, k) - 1, x + Math.floor(clamp(u * 1.25, 0, 1) * (y - x + .99)))]; }
    case 'taunt': return act.angry ? ['combo1', 0] : u % .34 < .2 ? ['cast', 0] : loop('idle'); case 'parry': return ['block', 0]; case 'dodge': return u < .6 ? ['jump', 0] : loop('idle'); case 'hit': return ['hurt', 0]; case 'bound': return [Math.floor(t * 7) % 2 ? 'hurt' : 'block', 0];
  }
  if (a.walk) return loop('walk', a.fast ? 1.7 : 1.15); if (a.base === 'meditate') return ['idle', 0];
  return a.base === 'guard' ? ['combo1', 0] : loop('idle');
}
// 名字该写多高
export function heightOf(a) {
  const d = a.dress; if (d.species) { const n = a.base === 'faint' ? count(d.sheet, 'death') - 1 : 0, f = frame(d.sheet, n > 0 ? 'death' : 'idle', Math.max(0, n), d.paint); return Math.max(12, f ? -f.dy : 40) * d.scale; }
  const f = frame(d.sheet, 'idle', 0, d.paint), h = f ? Math.min(82, -f.dy - (d.paint && d.paint.pad ? 14 : 0) + (d.outfit && d.outfit.hat ? 5 : 0)) : 74; return (a.base === 'faint' ? Math.min(24, h) : a.base === 'meditate' ? h - 24 : h) * d.scale;
}
// 身子中间离地多高（特效打在这儿）、半个身子多宽（站位和扑上去停在哪儿）。人固定是 42 和 17
export function bodyOf(a) { const d = a.dress; if (!d || !d.species) return { mid: 42, half: 17 }; const f = frame(d.sheet, 'idle', 0, d.paint); return f ? { mid: Math.round((-f.dy - f.cv.height / 2) * d.scale), half: Math.round(clamp(f.cv.width / 2 * d.scale, 6, 92)) } : { mid: 24, half: 24, wait: true }; }

// 画一个人到低分辨率画布上。o: rot 倾斜 / sx sy 伸缩 / flash 闪白 / rim 描边颜色 / ghost 残影颜色 / fade
export function drawFigure(c, a, t, x, y, o = {}) {
  const d = a.dress, dir = a.face || 1, k = d.scale || 1, fade = o.fade ?? 1; if (fade <= .02) return; x = Math.round(x); y = Math.round(y); const lay = a.base === 'faint' && !d.mob, since = t - (a.fell ?? -9);
  if (!o.ghost) { c.globalAlpha = .34 * fade; c.fillStyle = '#0b0d1a'; const w = d.species ? Math.max(6, Math.round(bodyOf(a).half * .8)) : Math.round((lay ? 34 : 17) * k), sy = Math.round(a.y); c.fillRect(x - w, sy - 1, w * 2, 3); if (w > 9) c.fillRect(x - w + 4, sy - 2, w * 2 - 8, 5); }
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
