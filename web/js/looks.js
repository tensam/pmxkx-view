// 长相：性别、年龄段、发型、胡须、脸色、衣服底色。取值表和依据见 docs/looks.md。
// 同一个人不管拿什么兵器、换哪套身体，头脸都是同一副：每一帧先抹掉素材原来的头发和脸，再照头的位置画上他自己的。
import { hash } from './ink.js';
import { hsl, rgb, unhsl } from './assets.js';

export const VALUES = {
  gender: { m: '男', f: '女' }, age: { teen: '少年', young: '青年', middle: '中年', old: '老年' },
  hair: { topknot: '束发', crown: '发冠', loose: '披发', ponytail: '马尾', bun: '发髻', 'twin-bun': '双髻', long: '长发', bald: '光头', cap: '僧帽' },
  beard: { none: '无', short: '短须', long: '长须' }, face: { fair: '白净', tan: '微黑', ruddy: '红润' },
  dye: { white: '白', grey: '灰', black: '黑', red: '红', orange: '橙', yellow: '黄', green: '绿', teal: '青', blue: '蓝', purple: '紫', pink: '粉', brown: '褐' },
};
export const HAIR_OF = { m: ['topknot', 'crown', 'loose', 'ponytail', 'bald', 'cap'], f: ['bun', 'twin-bun', 'long', 'ponytail', 'cap'] };
export const DYES = { white: '#e6e6e2', grey: '#8e929c', black: '#3e3f4c', red: '#b8403c', orange: '#cc7a3c', yellow: '#d8b04a', green: '#5c8f58', teal: '#4f9a94', blue: '#4f72a8', purple: '#7e62a6', pink: '#d98a9c', brown: '#8a6644' };
// 年龄分界（score 的岁数）：不到 20 少年，不到 40 青年，不到 60 中年，往上老年。老板看过图要调，改这里
export const AGES = [[20, 'teen'], [40, 'young'], [60, 'middle'], [Infinity, 'old']];
export const ageOf = n => typeof n === 'number' && n > 0 ? AGES.find(r => n < r[0])[1] : null;

const INK = '#2a2830';
// ---- 自动选形象：同一个名字每次算出来都一样，和拿什么兵器、穿什么、在哪台设备看无关 ----
// face 是网关给的 { gender, years 岁数, age 年龄段, hair, beard, face, dye }，只写知道的；老板改过的也写在里面，照用。
// 性别不知道按男身画、不加胡须；年龄不知道先画青年，known.age 为 false，编辑页会标明是默认
const AUTO = {
  hair: { m: { teen: ['ponytail', 'topknot'], young: ['topknot', 'crown', 'ponytail', 'loose'], middle: ['topknot', 'crown'], old: ['topknot', 'crown', 'loose'] }, f: { teen: ['twin-bun'], young: ['long', 'ponytail', 'bun'], middle: ['bun'], old: ['bun'] } },
  beard: { middle: ['short', 'long'], old: ['long', 'long', 'short'] }, face: { m: ['fair', 'fair', 'tan', 'ruddy'], f: ['fair'] },
};
// hash 的末几位只跟字码的奇偶走，直接取余的话发型、脸色、发色会一起变，全天下只有四种脸；先搅匀
const stir = h => { h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return (h ^ h >>> 15) >>> 0; };
const HUES = [INK, INK, '#3a2e2c', '#33323e'];
export function faceOf(name, face, sect = '') {
  const f = face || {}, one = (k, l) => l[stir(hash(`${name || ''}|${k}`)) % l.length], has = (k, l) => l.includes(f[k]) ? f[k] : null;
  const gender = f.gender === 'f' ? 'f' : 'm', own = has('age', Object.keys(VALUES.age)) || ageOf(f.years), age = own || 'young';
  const hair = has('hair', HAIR_OF[gender]) || (gender === 'm' && /少林/.test(sect) ? 'bald' : one('髻', AUTO.hair[gender][age]));
  const beard = gender === 'f' ? 'none' : has('beard', Object.keys(VALUES.beard)) || (f.gender === 'm' && AUTO.beard[age] ? one('胡子', AUTO.beard[age]) : 'none');
  const o = { gender, age, hair, beard, face: has('face', Object.keys(VALUES.face)) || one('脸色', AUTO.face[gender]), hue: one('hue', HUES) };
  if (Object.hasOwn(DYES, f.dye || '')) o.dye = f.dye; return { ...o, known: { gender: f.gender === 'm' || f.gender === 'f', age: !!own } };
}
// 把这个人的头脸穿到一身衣服上：头发、胡须换成他自己的，女子穿长裙。worn 是有没有真穿着衣服
export function put(o, F, worn) {
  const { known, dye, ...face } = F; o.face = face; delete o.hair; delete o.beard; if (dye) o.body = DYES[dye];
  if (face.beard !== 'none') o.beard = { c: hairColor(face), ...(face.beard === 'long' && { long: 1 }) };
  if (face.gender === 'f' && (!worn || !o.skirt || o.skirt === 'long')) { o.skirt = 'gown'; if (!o.under && worn) o.under = '#' + mixTo(rgb(o.body), [255, 255, 255], .42).map(v => v.toString(16).padStart(2, '0')).join(''); }
  return o;
}

const EDGE = [20, 18, 28];
// ---- 头脸：朝右。0 描边 1 2 3 头发暗中亮 a b c d e 皮肤由亮到暗 w 眼白 E 眼珠 L 唇；第一行是头顶，最后一行是下巴 ----
const HEAD = {
  f: { w: 14, art: ['    0000000', '  00122222100', ' 01122222222210', ' 011222332222220', '0112223322332210', '01122112221cd0', '01111111111ad0', '01111111011bd0', ' 1110db0ecee0d0', ' 110 db0cawEad0', '  1010d0caaaabe', '   100eecaaaL0', '    0cccdbaac0', '     0cbd0dd0'] },
  m: { w: 12, art: ['  00000000', ' 01122222100', '011222332210', '01122211cbd0', '011211baaad0', '011111bccac0', '011e1cad0dc0', '01dbecacEbd0', '01ebdcaabac0', ' 10ecbaaaac0', '  1eebaaabd', '  0dbdcaab0', '   0dbbdedd0', '   0dcbd000'] },
};
// 头发另外的部分：以脸的左上角为零点画，v 为负就是头顶上面。r 发带 t 簪子
const TOP = {
  topknot: [2, -4, ['  000', ' 02320', ' 01220', ' 0rrr0', '  000']],
  crown: [1, -7, ['    0', '   0t0', '  0tTt0', '  0ttt0', ' 0tTtTt0', ' 0ttttt0', '  00000']],
  bun: [0, -6, ['   00000', '  0123320', ' 011223320', ' 0112222210', ' T0rrrrr0Tt', '  00111000']],
  'twin-bun': [-2, -4, [' 0000     0000', '012320   012320', '0112210 0112210', '0rr1100 0011rr0', ' r00       00r', ' r           r']],
  long: [2, -5, ['   0000', '  012330', ' 0110010', ' 010  010', '  01rr10', '   0000']],
};
const LOW_BUN = [-4, 4, [' 0000', '012310', '0122210', '0112210', ' 011100', '  000']];
const CAP = { f: [-1, -4, ['     00000', '   0033333000', '  012233333330', ' 0112223333320', ' 01122223333220', ' 01122222233220', ' 0333333333330', ' 012222222220', ' 0110000000', ' 01110', ' 011110', ' 011110', '  0000']], m: [-2, -4, ['     0000000', '   00223333300', '  0122223333330', ' 011222222333330', ' 011222222222230', ' 0rrrrrrrrrrrrr0', ' 011110000000000', '  0110', '   00']] };

const mixTo = (c, d, k) => c.map((v, i) => Math.round(v + (d[i] - v) * k)), mul = (c, k) => c.map(v => Math.min(255, Math.round(v * k)));
const SKIN = { fair: { a: [255, 211, 176], b: [241, 188, 152], c: [206, 142, 112], d: [150, 92, 76], e: [92, 52, 48] }, tan: { a: [226, 170, 122], b: [206, 146, 100], c: [168, 110, 76], d: [118, 74, 56], e: [74, 44, 40] }, ruddy: { a: [252, 188, 150], b: [236, 152, 122], c: [206, 112, 92], d: [146, 78, 66], e: [92, 48, 44] } };
const strands = col => { const c = rgb(col), l = hsl(...c)[2]; return l > .4 ? [mul(c, .38), mul(c, .62), mul(c, .82), c] : [EDGE, mul(c, .72), c, mixTo(c, [150, 150, 190], .22)]; };
// 白发按年纪，其余按各人
export const hairColor = f => f.age === 'old' ? '#c9c9c4' : f.age === 'middle' && f.beard === 'long' ? '#4a464c' : f.hue || INK;

// 抹掉素材原来的头，画上这个人的。kind 见 outfit.js；画完交还哪些像素是头
export function groom(p, at, f, kind, { trim, cap, hatted }) {
  const { w, h, ox, oy, head, name, anim, i: step } = at, [hx, hy, hw, hh] = head, F = HEAD[f.gender === 'f' ? 'f' : 'm'], X = hx + ox + hw - F.w, chin = hy + oy + hh, Y = chin - F.art.length + 1, S = SKIN[f.face] || SKIN.fair, H = strands(hairColor(f)), R = [EDGE, mul(trim, .6), trim, mixTo(trim, [255, 255, 255], .3)];
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h, wipe = i => { p[i * 4 + 3] = 0; kind[i] = 0; };
  // 原来的马尾、发髻、头巾尾巴：头这一带的头发全擦掉；垂到肩后的从头发往下顺着暗色找
  const tail = [];
  for (let y = 0; y < chin; y++) for (let x = Math.max(0, X - 26); x < Math.min(w, X + F.w + 3); x++) { const i = y * w + x; if (kind[i] === 2 || kind[i] === 1 && x > X - 3 || kind[i] && kind[i] !== 6 && y < chin - 3 && x > X - 3 && x < X + F.w - 2) { if (x < X + 2) tail.push(i); wipe(i); } }
  if (name === 'heroine' || name === 'twinblade') { const deep = chin + (name === 'heroine' ? 14 : 7); while (tail.length) { const i = tail.pop(); for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) { const j = i + d, x = j % w, y = j / w | 0; if (!inside(x, y) || !kind[j] || x > X + (y < chin ? 3 : 0) || y > deep) continue; const [, s, l] = hsl(p[j * 4], p[j * 4 + 1], p[j * 4 + 2]); if (l < .24 && s < .5 || y < chin && kind[j] !== 6) { wipe(j); tail.push(j); } } } }
  // 擦剩的零星几点
  { const seen = new Uint8Array(w * h), x0 = Math.max(1, X - 30), x1 = X + 8, y1 = Math.min(h - 1, chin + 16); for (let y = 1; y < y1; y++) for (let x = x0; x < x1; x++) { const a = y * w + x; if (seen[a] || !p[a * 4 + 3]) continue; const st = [a], all = [a]; seen[a] = 1; while (st.length) { const i = st.pop(); for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) { const j = i + d; if (j >= 0 && j < w * h && p[j * 4 + 3] && !seen[j]) { seen[j] = 1; st.push(j); all.push(j); } } } if (all.length < 14) all.forEach(wipe); } }
  const set = (x, y, c, k = 2, under) => { x = Math.round(x); y = Math.round(y); if (!inside(x, y)) return; const i = y * w + x; if (kind[i] === 6 || under && kind[i]) return; p[i * 4] = c[0]; p[i * 4 + 1] = c[1]; p[i * 4 + 2] = c[2]; p[i * 4 + 3] = 255; kind[i] = k; };
  const bald = f.hair === 'bald', shaved = bald || f.hair === 'cap';
  const stamp = (art, x, y, C = H, g = 1) => art.forEach((row, v) => { for (let u = 0; u < row.length; u++) { const k = row[u]; if (k === ' ') continue; set(x + u, y + v, k === 'r' ? R[2] : k === 't' ? [201, 154, 58] : k === 'T' ? [255, 226, 140] : C[+k] || EDGE, 2); } });
  // 垂下来的头发：从 (x,y) 往下 len 行，w0 到 w1 宽，跑动时往后飘
  const fast = { walk: .42, dash: 1.1, jump: .7, fall: .7, combo1: .3, combo2: .3, combo3: .34, hurt: .3 }[anim] || .1, fall = (x, y, len, w0, w1, rib) => { for (let v = 0; v < len; v++) { const u = v / len, sway = Math.sin((step || 0) * .52 + u * 3) * u * 1.3, l = x - v * fast * (.5 + u * .5) + sway, q = u < .15 ? w0 * .8 : u > .8 ? w1 * (1 - (u - .8) * 3.2) : w0 + (w1 - w0) * u, a = Math.round(l - q / 2), b = Math.round(l + q / 2); for (let k = a; k <= b; k++) set(k, y + v, k === a || k === b || v === len - 1 ? H[0] : rib && v < 3 ? R[2] : (k - a) % 3 === 1 ? H[3 - (v >> 2) % 2] : (k + (v >> 3)) % 3 ? H[2] : H[1]); } };
  const drop = Math.round(1 / (1 + fast) * 24);
  if (f.hair === 'long') fall(X + 3, Y + 6, drop + 7, 6, 7); else if (f.hair === 'loose') fall(X + 2, Y + 6, 15, 6, 6);
  F.art.forEach((row, v) => { for (let u = 0; u < row.length; u++) { const k = row[u]; if (k === ' ') continue; let c = k === '0' ? H[0] : k >= '1' && k <= '3' ? H[+k] : k === 'w' ? [246, 238, 230] : k === 'E' ? [52, 44, 64] : k === 'L' ? mixTo(S.b, [200, 60, 66], .62) : S[k]; if (shaved && k >= '0' && k <= '3' && !(k === '0' && (v < 2 || u < 2 || u > 11))) c = k === '3' ? S.a : k === '2' ? S.b : S.c; set(X + u, Y + v, c, k >= '0' && k <= '3' ? 2 : 1); } });
  // 年纪：眼角、嘴边的皱纹，老人眉毛白
  const g = f.gender === 'f' ? 0 : -2;
  if (f.age === 'old') { set(X + 8 + g, Y + 11, S.d, 1); set(X + 10 + g, Y + 11, S.c, 1); set(X + 7 + g, Y + 9, S.d, 1); set(X + 9 + g, Y + 7, H[3], 1); set(X + 10 + g, Y + 7, H[3], 1); } else if (f.age === 'middle') { set(X + 8 + g, Y + 11, S.c, 1); set(X + 7 + g, Y + 9, S.c, 1); }
  if (!hatted) {
    if (f.hair === 'cap') { const [x, y, art] = CAP[f.gender === 'f' ? 'f' : 'm']; stamp(art, X + x, Y + y, [EDGE, mul(cap, .6), cap, mixTo(cap, [255, 255, 255], .2)]); }
    else if (f.hair === 'ponytail') { fall(X, Y + 1, drop, 4, 5, 1); stamp(['000', '0r20', '0r210', ' 000'], X - 1, Y - 1); }
    else if (f.hair === 'bun' && f.age === 'old') stamp(LOW_BUN[2], X + LOW_BUN[0], Y + LOW_BUN[1]);
    else if (Object.hasOwn(TOP, f.hair)) { const [x, y, art] = TOP[f.hair]; stamp(art, X + x, Y + y); }
  }
  return { X, Y, chin, hair: H };
}
// 体型：少年矮一截，老人背驼、矮一点，中年身子宽。整行整列地增减，像素还是一格一格的
export function build(p, at, f, neck, waist) {
  const { w, h, oy } = at, age = f.age; if (age === 'young') return; const src = p.slice(), cut = age === 'teen' ? 8 : age === 'old' ? 4 : 0, lean = age === 'old' ? 4 : 0, wide = age === 'middle' ? 1 : 0, lo = neck + 4, hi = Math.max(lo + 12, oy - 7), gone = new Set(); for (let k = 0; k < cut; k++) gone.add(Math.round(lo + (k + .5) * (hi - lo) / cut));
  const cx = Math.round(at.head[0] + at.ox + at.head[2] / 2); p.fill(0); let to = h - 1;
  for (let y = h - 1; y >= 0; y--) { if (gone.has(y)) continue; const s = lean && y < waist ? Math.round(Math.min(1, (waist - y) / Math.max(6, waist - neck)) * lean) : 0, fat = wide && y > neck + 3 && y < oy - 9 ? 1 : 0;
    for (let x = 0; x < w; x++) { let q = x - s; if (fat) q = x < cx - 5 ? x + 1 : x > cx + 4 ? x - 1 : x; if (q < 0 || q >= w) continue; const i = (y * w + q) * 4, j = (to * w + x) * 4; p[j] = src[i]; p[j + 1] = src[i + 1]; p[j + 2] = src[i + 2]; p[j + 3] = src[i + 3]; } to--; }
}
