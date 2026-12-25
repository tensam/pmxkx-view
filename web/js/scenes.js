// 场景：房间类型 + 时段 + 区域风格 → 哪张背景。同一个房间每次都是同一张。
// 想换背景，改下面几张表就行，图在 assets/bg/，全部 640×360。
import { rng, hash, canvas } from './ink.js';
import { image } from './assets.js';
import { indoor, styleOf } from './build.js';
import { behind, outdoor } from './outdoor.js';
import { FRIEND } from './kit.js';

export const W = 640, H = 360, HZ = 214, FOOT = 316;

// 图片画的是什么时辰；没写的是白天。白天的图夜里用会调暗，反过来不行，所以夜景只在夜里出现
const HOUR = { night: 'lampstreet flowerstreet rainlane bamboonight nightbridge gravenight aurora oasis snowgate darkforest peaks library oldhouse corridor corridor2 crystal cave cave2 dragoncave cult cult2 inn palace prison tomb treasury boat', dusk: 'canaldusk cliff loulan market reeds stockade snow2' };
const FIXED = new Set('inn palace treasury prison cult cult2 tomb oldhouse cave cave2 crystal dragoncave boat corridor corridor2'.split(' '));   // 看不见天，不随时辰变
const hourOf = n => FIXED.has(n) ? 'any' : HOUR.night.split(' ').includes(n) ? 'night' : HOUR.dusk.split(' ').includes(n) ? 'dusk' : 'day';

// 选图顺序：房名里有明确字样 → 区域（地貌风格或区域代号）+ 类型 → 类型的通用图。
// 样子特别的图（蒙古包、雷暴群山、云上天门、红叶、古树）只放在说得通的地方，不进通用候选。
// 房间类型 → 三个时段的候选。写两遍的更常见；没写黄昏、夜里就拿白天的图调色。'@' 是用代码画的室内
const TYPE = {
  mountain: ['mountain', 'cliff mountain', ''], cliff: ['mountain ropebridge', 'cliff', ''], steps: ['sectgate taoist', '', ''], waterfall: ['waterfall'],
  road: ['mountain forestinn', 'cliff mountain', 'mountain darkforest'], forest: ['forest forest forestinn', '', 'darkforest forest'], bamboo: ['bamboo', '', 'bamboonight'], plum: ['peach peach2'],
  street: ['yamen teahouse', 'market', 'lampstreet'], square: ['yamen training', 'market', 'lampstreet market'], gate: ['citygate'], village: ['teahouse herbs', '', ''],
  courtyard: ['herbs yamen', '', 'corridor yamen'], garden: ['herbs lotus peach', 'peach2 lotus', 'lotus herbs'], pavilion: ['lotus'], pagoda: ['pagoda', '', 'library'], field: ['mountain herbs', 'reeds', ''],
  lake: ['lake lotus', 'reeds', 'lake'], river: ['dock', 'reeds', 'dock'], bridge: ['bridge', '', 'nightbridge'], dock: ['dock'], boat: ['dock', '', 'boat'], beach: ['sea'],
  desert: ['desert', 'loulan', 'oasis'], snowfield: ['snow ice', 'snow2 snow', 'aurora snow'], tomb: ['stele', '', 'gravenight'], training: ['training arena'], stable: ['teahouse', 'stockade', ''],
};
const INSIDE = { cave: ['cave cave2'], tomb: ['tomb'], prison: ['prison'], inn: ['inn'], corridor: ['@', 'corridor corridor2', 'corridor corridor2'], pagoda: ['library'] };
// 区域盖过类型：[风格或 @区域代号, 类型, 三个时段]。区域代号见 gateway/atlas.py 的 AREAS
const STYLE = [
  [/@thd/, /road|forest|garden|courtyard|gate|field|village|mountain|plum/, ['peach peach2']], [/@hmy/, /cliff|mountain/, ['mountain ropebridge', 'cliff', 'peaks']],
  [/@(lz|gw)\b/, /field/, ['grassland']], [/@gcmg/, /./, ['desert', 'loulan', 'oasis']],
  [/desert/, /cliff|gate|courtyard|village/, ['desert grotto', 'loulan', 'oasis']], [/desert/, /road|mountain|field|street|square|desert|river|garden|steps|stable|pavilion|lake|training|bridge/, ['desert', 'loulan', 'oasis']],
  [/west/, /road|field|desert/, ['desert', 'loulan', 'oasis']], [/west/, /gate|square|courtyard|street/, ['stockade sectgate', 'stockade', 'stockade']],
  [/snow/, /gate|courtyard|square|street|village|training|stable/, ['snow', 'snow2', 'snowgate']], [/snow/, /waterfall|lake|river|bridge/, ['ice', 'snow2', 'aurora']], [/snow/, /./, ['snow snow ice', 'snow2', 'aurora']],
  [/imperial/, /square|courtyard/, ['temple yamen whitebridge', 'yamen', 'corridor yamen']], [/imperial/, /street/, ['yamen teahouse', 'market', 'lampstreet']], [/imperial/, /garden|bridge|pavilion|lake/, ['whitebridge']],
  [/temple/, /gate|steps/, ['sectgate sectgate steps2', 'sectgate', 'sectgate']], [/temple/, /square|courtyard/, ['taoist temple pagoda']],
  [/mountain/, /gate/, ['sectgate']], [/mountain/, /square|courtyard/, ['taoist training']], [/mountain|temple/, /bridge/, ['ropebridge bridge', '', 'ropebridge nightbridge']], [/mountain|temple/, /river/, ['waterfall']],
  [/sea/, /beach|cliff|dock|river/, ['sea']], [/sea/, /road|mountain|field/, ['mountain sea', '', '']], [/sea/, /gate/, ['sectgate']],
  [/jiangnan|south|dali/, /street/, ['canal canal teahouse', 'canaldusk market', 'lampstreet lampstreet flowerstreet']], [/jiangnan|south|dali/, /bridge/, ['canal', 'canaldusk', 'nightbridge']], [/jiangnan|south|dali/, /river/, ['canal dock', 'canaldusk reeds', 'dock']], [/jiangnan|south|dali/, /village/, ['teahouse canal', 'canaldusk teahouse', 'teahouse']],
  [/jiangnan|south|dali/, /road/, ['teahouse herbs mountain', 'canaldusk reeds', 'teahouse mountain']], [/north/, /road/, ['mountain teahouse', 'reeds', 'mountain teahouse']],
];
const INSTYLE = [[/@gm/, /./, ['tomb']], [/@(mj|hmy)/, /hall|shrine/, ['cult cult2 @']], [/imperial/, /hall|shrine/, ['palace @']], [/snow/, /corridor/, ['@']]];
// 名字里有这些字就用这张：[字样, 室内外 in/out/all, 三个时段, 哪些地貌除外]
const NAME = [
  [/论剑台/, 'all', ['training']],      // 云台峰顶的比武台：石台、石栏、旗子，后面牌楼和云海群山。直播和录像回放都按这个名字认
  [/桃花|桃林|樱/, 'out', ['peach peach2']], [/竹篓/, 'out', ['ropebridge']], [/戏台/, 'out', ['teahouse', 'market', 'lampstreet']], [/[鼓钟]楼.层/, 'out', ['pagoda']], [/沙滩/, 'out', ['sea'], /desert/], [/沙潭/, 'out', ['lake']], [/竹/, 'out', ['bamboo', '', 'bamboonight']], [/剑冢/, 'all', ['swordtomb']], [/坟|墓|陵/, 'out', ['stele', '', 'gravenight']], [/荷|藕|莲花?[池塘]/, 'out', ['lotus'], /snow/], [/枫|红叶/, 'out', ['maple']], [/擂台/, 'out', ['arena']], [/演武|练武|武道场|校场|校武/, 'out', ['training']],
  [/榕|古树|神木|银杏|大树/, 'out', ['ancient']], [/天梯|南天门|升仙|凌霄/, 'out', ['steps steps2'], /imperial/], [/皇宫.*门|紫禁|午门|天安门/, 'out', ['citygate']], [/[寺观宫庵院教].*门|山门|牌坊/, 'out', ['sectgate'], /snow|desert|imperial/],
  [/衙门|府衙|县衙|大门口?$/, 'out', ['yamen'], /snow|desert/], [/茶/, 'out', ['teahouse']], [/石窟|千佛|佛像/, 'out', ['grotto']], [/瀑/, 'out', ['waterfall']], [/药[圃田园]|菜[园地]/, 'out', ['herbs']], [/蒙古|草原|帐篷|毡帐|牧场/, 'out', ['grassland']], [/军营|营寨|山寨|寨门|营门/, 'out', ['stockade']],
  [/圣火|光明顶|明教|日月|黑木崖|魔/, 'in', ['cult cult2']], [/宝库|宝藏|密室|金库|银库/, 'in', ['treasury']], [/石室|墓道|甬道|地宫/, 'in', ['tomb']], [/井|潭|龙|水帘|海/, 'in', ['dragoncave'], /imperial|sea/], [/熔岩/, 'in', ['cave2']], [/湖底迷宫|^湖心$/, 'in', ['crystal dragoncave']], [/水晶|迷洞/, 'all', ['crystal cave2']], [/金銮|太和|乾清|皇宫|王府/, 'in', ['palace']], [/破庙|荒|废/, 'in', ['oldhouse']], [/酒楼|客店|客栈|酒店|饭/, 'in', ['inn']], [/冰/, 'all', ['ice']], [/青楼|花街|丽春|妓/, 'out', ['flowerstreet']],
];
// 飘在空中的小东西
const AIR = { peach: 'petal', peach2: 'petal', flowerstreet: 'petal', corridor2: 'petal', maple: 'maple', pagoda: 'gold', ancient: 'gold', forest: 'leaf', bamboo: 'leaf', herbs: 'leaf', cult: 'ember', cult2: 'ember', stockade: 'ember', tomb: 'wisp', gravenight: 'wisp', bamboonight: 'fly', darkforest: 'wisp', cave: 'wisp', crystal: 'wisp', dragoncave: 'wisp', desert: 'sand', loulan: 'sand', reeds: 'gold', lampstreet: 'fly', inn: 'dust', palace: 'dust', oldhouse: 'dust', '@': 'dust' };

export const BACKDROPS = () => new Set([...Object.values(TYPE), ...Object.values(INSIDE), ...[...STYLE, ...INSTYLE].map(r => r[2]), ...NAME.map(r => r[2])].flat().join(' ').split(' ').filter(n => n && n !== '@').concat('rainlane'));
const OUTSIDE = new Set('mountain forest road street square courtyard garden river lake boat bridge cliff steps field village gate pavilion beach desert waterfall dock snowfield bamboo plum'.split(' '));
export const isInside = room => room.type === 'cave' || (room.indoor ?? !(room.type in TYPE)) && !OUTSIDE.has(room.type);
export const phaseOf = min => min == null ? 'day' : min < 330 || min >= 1170 ? 'night' : min < 420 ? 'dawn' : min >= 1030 ? 'dusk' : 'day';

// 选图：返回 { name, grade } grade 是要不要把白天的图调成别的时辰
export function pickBackdrop(room, phase = 'day', weather) {
  if (FRIEND) return { name: '@', inside: isInside(room), flip: false, grade: phase };
  const inside = isInside(room), t = room.type, i = phase === 'night' ? 2 : phase === 'dusk' ? 1 : 0, id = room.id || hash(room.name || ''), wet = /rain|storm/.test(weather || '');
  const where = `${room.style || ''} @${room.area || ''}`, by = T => { const r = T.find(r => r[0].test(where) && (r[1].source === '.' || (r[1].exec(t || '') || [])[0] === t)); return r && r[2]; };
  let row = NAME.find(r => r[0].test(room.name || '') && (r[1] === 'all' || (r[1] === 'in') === inside) && !(r[3] && r[3].test(where))); row = row && row[2];
  if (!row) row = inside ? by(INSTYLE) || INSIDE[t] || (t in TYPE && !room.indoor ? null : ['@']) : null; if (!row) row = by(STYLE) || TYPE[t] || TYPE.road;
  if (!inside && wet && i === 2 && t === 'street' && !/^(snow|desert)/.test(room.style || '')) row = ['', '', 'rainlane'];
  const list = (row[i] || row[0]).split(' '), name = list[(id * 7 + (id >> 3)) % list.length], own = name === '@' ? 'any' : hourOf(name);
  return { name, inside, flip: name !== '@' && (id * 5 >> 2) % 2 === 1, grade: own === 'any' || own === phase || own === 'night' ? null : own === 'dusk' && phase !== 'night' ? null : phase };
}

// 调色：白天 → 夜、黄昏、清晨；再叠阴雨
const GRADE = { night: { m: [.4, .5, .86], s: .8, g: 1.22 }, dusk: { m: [1.02, .8, .74], s: 1, g: 1.05 }, dawn: { m: [.98, .9, .94], s: .85, g: 1 } }, WET = { cloud: [.9, .75], rain: [.78, .6], storm: [.66, .5], fog: [.98, .6] };
function grade(p, name, wx) {
  const G = GRADE[name], w = WET[wx]; if (!G && !w) return; const lut = [0, 1, 2].map(j => Uint8ClampedArray.from({ length: 256 }, (_, v) => Math.pow(v / 255, G ? G.g : 1) * 255 * (G ? G.m[j] : 1) * (w ? w[0] : 1))), sat = (G ? G.s : 1) * (w ? w[1] : 1), night = name === 'night';
  for (let i = 0; i < p.length; i += 4) { const r = p[i], g = p[i + 1], b = p[i + 2], l = r * .3 + g * .59 + b * .11, warm = night && r > 185 && r - b > 85 && g < r * .82; let a = l + (r - l) * sat, d = l + (g - l) * sat, e = l + (b - l) * sat; if (warm) { p[i] = r * .92; p[i + 1] = g * .8; p[i + 2] = b * .7; continue; } p[i] = lut[0][a < 0 ? 0 : a > 255 ? 255 : a | 0]; p[i + 1] = lut[1][d < 0 ? 0 : d > 255 ? 255 : d | 0]; p[i + 2] = lut[2][e < 0 ? 0 : e > 255 ? 255 : e | 0]; }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// 没有背景图的室内：矢量家具画大图 → 缩小 → 减色抖动，和素材的像素风对上
function drawn(room, phase, text, back, sides) {
  const S = 640 / 1560, cv = canvas(W, H), c = cv.getContext('2d', { willReadFrequently: true }), glow = [], lit = [], door = {}, k = { c, W: 1560, room, r: rng(room.id * 13 + 5), S: styleOf(room.style), glow, lit, day: [], door, text, back, sides }, out = !isInside(room) || room.type === 'cave';
  const put = f => { c.save(); c.translate(0, -9); c.scale(S, S); f(); c.restore(); };
  if (!out) put(() => indoor(k)); else if (room.type === 'cave') put(() => outdoor(k));
  else {   // 室外分两层：天和远山不压暗，近处的地面房子按时辰调色后叠上去
    const near = canvas(W, H), n = near.getContext('2d'); n.translate(0, -9); n.scale(S, S); outdoor({ ...k, c: n }); n.setTransform(1, 0, 0, 1, 0, 0);
    n.globalCompositeOperation = 'source-atop'; n.fillStyle = { day: 'rgba(0,0,0,0)', dawn: 'rgba(120,90,110,.2)', dusk: 'rgba(120,60,50,.26)', night: 'rgba(16,24,62,.56)' }[phase]; n.fillRect(0, 0, W, H);
    put(() => { const f = behind(c, 1560, room, phase); c.globalAlpha = phase === 'night' ? .3 : .85; c.drawImage(f, 0, 0, 1560, 900); c.globalAlpha = 1; }); c.drawImage(near, 0, 0);
  }
  const env = (out ? { cave: '#cfd2e6' }[room.type] : { day: '#f3e6cf', dawn: '#dccfc4', dusk: '#e3b896', night: '#8f86a0' }[phase]) || '#ffffff'; c.globalCompositeOperation = 'multiply'; c.fillStyle = env; c.fillRect(0, 0, W, H); if (phase === 'night') { c.fillStyle = '#4a5a86'; for (const [x, y, w, h] of k.day) c.fillRect(x * S, y * S - 9, w * S, h * S); }
  c.globalCompositeOperation = 'lighter'; for (const g of glow) { const x = g.x * S, y = g.y * S - 9, R = g.r * S * 1.25, q = c.createRadialGradient(x, y, 0, x, y, R), a = phase === 'night' ? .5 : .22; q.addColorStop(0, g.c + Math.round(a * 255).toString(16).padStart(2, '0')); q.addColorStop(1, g.c + '00'); c.fillStyle = q; c.fillRect(x - R, y - R, R * 2, R * 2); } c.globalCompositeOperation = 'source-over';
  const d = c.getImageData(0, 0, W, H), p = d.data, st = 22; for (let i = 0; i < p.length; i += 4) { const n = i >> 2, o = (BAYER[(n % W & 3) + ((n / W | 0) & 3) * 4] / 16 - .5) * st; for (let j = 0; j < 3; j++) { const v = (p[i + j] - 128) * 1.12 + 128; p[i + j] = Math.round((v + o) / st) * st; } } c.putImageData(d, 0, 0);
  for (const q in door) door[q] = Math.round(door[q] * S); return { cv, door };
}

const PLACE = { w: .05, nw: .21, n: .5, ne: .79, e: .95, sw: .24, s: .5, se: .76 };
// 出口方向归到画面上的位置：side=left/right/back/front
export function spot(dir, i = 0) {
  const d = String(dir).toLowerCase().replace(/^(east|west|north|south)(up|down)$/, (_, a, b) => a[0] + b[0]);
  const m = { nu: 'n', nd: 'n', su: 's', sd: 's', eu: 'e', ed: 'e', wu: 'w', wd: 'w', u: 'n', up: 'n', d: 's', down: 's', enter: 'n', out: 's', north: 'n', south: 's', east: 'e', west: 'w', northwest: 'nw', northeast: 'ne', southwest: 'sw', southeast: 'se' }[d] || (PLACE[d] ? d : ['ne', 'nw', 'n'][i % 3]);
  return { key: m, f: PLACE[m], side: m === 'w' ? 'left' : m === 'e' ? 'right' : m[0] === 'n' ? 'back' : 'front', climb: /u$/.test(d) || d === 'up' ? 1 : /d$/.test(d) && d !== 'd' || d === 'd' || d === 'down' ? -1 : 0 };
}
export const opposite = dir => ({ n: 's', s: 'n', e: 'w', w: 'e', ne: 'sw', sw: 'ne', nw: 'se', se: 'nw' })[spot(dir).key] || 's';
const WAY = { boat: '乘船', ship: '乘船', chuan: '乘船', yun: '乘云', pa: '攀爬', jump: '跃下', down: '下', up: '上', enter: '进', out: '出' };
const short = s => (s || '').replace(/[（(].*/, '').slice(0, 7);

const PALE = new Set(['training']);   // 地面太亮的图：下半截压暗，伤害数字、招式名才看得清；天色不动
const done = new Map();   // 调好色的背景，最近几张
export function backdrop(sc, phase, weather) {
  const wx = sc.inside ? null : weather in WET ? weather : null, b = pickBackdrop(sc.room, phase, weather), ph = sc.inside ? phase === 'dawn' ? 'day' : phase : b.grade, k = b.name === '@' ? `@${sc.key}|${ph}` : `${b.name}|${ph}|${wx}|${b.flip}`; let r = done.get(k); if (r) { done.delete(k); done.set(k, r); return r; }
  if (b.name === '@') { const q = drawn(sc.room, ph, sc.text, Object.values(sc.exits).filter(e => e.side === 'back'), Object.values(sc.exits).filter(e => e.side === 'left' || e.side === 'right')); r = { k, name: '@', cv: q.cv, door: q.door }; }
  else { const img = image(`bg/${b.name}.webp`); if (!img) return null; const cv = canvas(W, H), c = cv.getContext('2d', { willReadFrequently: true }); if (b.flip) { c.translate(W, 0); c.scale(-1, 1); } c.drawImage(img, 0, 0, W, H); if (PALE.has(b.name)) { const g = c.createLinearGradient(0, 150, 0, 235); g.addColorStop(0, '#fff'); g.addColorStop(1, '#a39cab'); c.globalCompositeOperation = 'multiply'; c.fillStyle = g; c.fillRect(0, 0, W, H); } if (b.grade || wx) { const d = c.getImageData(0, 0, W, H); grade(d.data, b.grade, wx); c.putImageData(d, 0, 0); } r = { k, name: b.name, cv }; }
  // 人物脚下那片地的颜色，拿来给人物打光
  const p = r.cv.getContext('2d').getImageData(120, 250, 400, 80).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < p.length; i += 64) { for (let j = 0; j < 3; j++) s[j] += p[i + j]; n++; } const a = s.map(v => v / n), l = a[0] * .3 + a[1] * .59 + a[2] * .11;
  r.shade = [a.map(v => Math.round(v * .35)), Math.min(.34, Math.max(0, (135 - l) / 135 * .42))]; r.dark = l < 90; r.air = AIR[b.name === '@' ? { plum: 'peach', cave: 'cave', forest: 'forest', bamboo: phase === 'night' ? 'bamboonight' : 'bamboo', desert: 'desert' }[sc.room.type] : b.name] || null; done.set(k, r); if (done.size > 6) done.delete(done.keys().next().value); return r;
}
export function buildScene(room) {
  const exits = {}; (room.exits || []).forEach((e, i) => { const sp = spot(e.dir, i); exits[e.dir] = { ...e, sp, side: sp.side, label: [/^[a-z ]*$/i.test(e.dirName || '') ? WAY[e.dir] || '' : e.dirName, short(e.name)].filter(Boolean).join(' ') }; });
  return { id: room.id, room, exits, inside: isInside(room), text: `${room.name || ''}${room.desc || ''}`, key: `${room.id}${room.name}${Object.keys(exits)}` };
}
// 出口摆在看得见的范围里。home 是人站的地方，vw 是看得见多宽
export function layout(sc, home, vw, door = {}) {
  const half = vw / 2, rows = { left: [], right: [], back: [], front: [] }; for (const [d, e] of Object.entries(sc.exits)) rows[e.side].push([d, e]);
  for (const s of ['left', 'right']) rows[s].forEach(([, e], i) => { const g = s === 'left' ? -1 : 1; e.sx = home + g * (half - 6); e.sy = 262 - i * 24; e.x = home + g * (half + 30); e.y = FOOT - i * 6; });
  for (const s of ['back', 'front']) { const l = rows[s]; l.forEach(([d, e]) => { e.sx = s === 'back' && Math.abs((door[d] ?? 1e9) - home) < half - 36 ? door[d] : home + (e.sp.f - .5) * vw * .72; }); l.sort((a, b) => a[1].sx - b[1].sx); const gap = Math.min(74, (vw - 40) / Math.max(1, l.length)); for (let i = 1; i < l.length; i++) l[i][1].sx = Math.max(l[i][1].sx, l[i - 1][1].sx + gap); const over = l.length ? Math.max(0, l[l.length - 1][1].sx - (home + half - 38)) : 0; l.forEach(([, e]) => { e.sx = Math.round(e.sx - over); e.sy = s === 'back' ? 212 : 350; e.x = e.sx; e.y = s === 'back' ? HZ + 44 : FOOT + 42; }); }
}
