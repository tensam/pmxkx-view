// 兵器造型：素材的兵器和人画在一起，素材里没有的（鬼头刀、斧、锤、鞭、拂尘、轮、琴箫、钩……）先把原来的刀剑抹掉，再照手的位置画一把。
// 加一种兵器：在 SHAPE 里写它的样子，在 ART 里写哪些名字用它。
// 手位表 [横, 纵, 朝向度数]，相对脚底，是刀刃从手里伸出来的那一点；由素材里刀刃的像素量出来，被剑光盖住的几帧手工改过。后面几帧相同就只写一次
const HAND = {
  saber: { idle: [[-5, -24, 15], [-5, -24, 15], [-5, -24, 15], [-5, -24, 15], [-5, -24, 15], [-5, -24, 15], [-5, -24, 15], [-5, -24, 14], [-4, -23, 13], [-4, -24, 13], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 15], [-4, -24, 14], [-4, -24, 14], [-4, -24, 15], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 14], [-4, -24, 16], [-4, -24, 16], [-4, -24, 16], [-4, -24, 16], [-4, -24, 15], [-4, -24, 16], [-5, -24, 14], [-5, -24, 14], [-4, -24, 14], [-4, -24, 13], [-3, -24, 14], [-3, -24, 14], [-3, -24, 15], [-2, -24, 14], [-3, -24, 14], [-3, -24, 14], [-4, -24, 14]], walk: [[17, -37, -46], [20, -37, -54], [14, -33, -41], [8, -31, -31], [-4, -29, -14], [-7, -28, -1], [-8, -28, 12], [-9, -27, 18], [-9, -25, 15], [-7, -26, 2], [-3, -28, -16], [10, -34, -32]], combo1: [[-5, -25, 15], [-5, -26, 4], [-26, -43, -178], [-19, -40, -178], [16, -38, -12], [18, -33, -3], [20, -32, -3], [22, -31, -3], [30, -29, -3]], combo2: [[30, -29, -3], [30, -29, -4], [25, -30, 0], [17, -44, -16], [-5, -63, -60], [-20, -47, 180], [-23, -39, 96], [-19, -39, 97], [-15, -50, 106]], combo3: [[-15, -50, 106], [-10, -57, 121], [32, -53, -91], [30, -36, -37], [2, -19, 68], [-24, -40, -160], [-24, -50, -135], [-22, -57, -118], [-5, -24, 15]], cast: [[-6, -24, 15]], block: [[19, -46, -96]], dash: [[-25, -29, 162]], jump: [[-3, -21, 15]], fall: [[-5, -28, 15]], hurt: [[-7, -24, 15]] },
  swordsman: { idle: [[-3, -31, 27], [-4, -31, 28], [-6, -31, 29], [-6, -31, 30], [-7, -31, 30], [-8, -31, 31], [-7, -31, 31], [-6, -31, 32], [-5, -31, 30], [-5, -31, 29], [-5, -31, 28], [-5, -31, 27], [-6, -31, 28], [-6, -31, 28], [-6, -31, 30], [-6, -31, 30], [-6, -31, 29], [-6, -31, 29], [-6, -31, 28], [-5, -31, 28], [-4, -31, 27], [-4, -31, 28], [-5, -31, 28], [-6, -31, 29], [-6, -31, 29], [-7, -31, 30], [-7, -31, 31], [-7, -31, 32], [-7, -31, 30], [-6, -31, 29], [-5, -31, 29], [-4, -31, 28]], walk: [[13, -36, -12], [8, -33, -7], [3, -32, 1], [-1, -33, 6], [-4, -33, 9], [-4, -33, 15], [-5, -32, 19], [-4, -31, 16], [-3, -31, 10], [0, -32, 3], [3, -34, -4], [9, -36, -9]], combo1: [[-5, -31, 29], [-5, -31, 29], [-7, -28, 35], [-16, -29, 72], [-25, -38, 152], [-24, -53, -131], [-19, -67, -72], [-13, -67, -30]], combo2: [[-13, -67, -30], [-14, -65, -35], [-19, -55, -117], [1, -40, -160], [20, -28, 20]], combo3: [[20, -28, 20], [20, -28, 20], [-19, -61, -126], [-18, -55, -170], [-7, -52, 171], [17, -55, -137], [20, -55, -108], [21, -54, -100], [-5, -31, 27]], cast: [[-6, -31, 31]], block: [[6, -61, -52]], dash: [[-17, -31, 159]], jump: [[-5, -33, -16]], fall: [[-20, -40, 64]], hurt: [[-6, -31, 29]] },
  heroine: { idle: [[-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-2, -29, 31], [-1, -29, 31], [0, -29, 31], [0, -29, 31], [0, -29, 31], [0, -29, 31], [-1, -29, 31]], walk: [[8, -34, -9], [6, -33, -4], [4, -31, 3], [2, -30, 15], [-2, -30, 24], [-7, -30, 32], [-8, -30, 37], [-7, -29, 35], [-3, -29, 26], [0, -31, 16], [1, -32, 6], [6, -33, -3]], combo1: [[-2, -29, 31], [-5, -29, 36], [25, -33, 29], [27, -32, 26], [18, -50, 7], [2, -65, -24], [-7, -66, -50], [-15, -62, -83]], combo2: [[-15, -62, -83], [-20, -48, -145], [-7, -32, 154], [21, -30, 82], [34, -46, 28], [32, -63, -45], [22, -68, -90], [19, -69, -130], [-13, -62, -32]], combo3: [[-13, -62, -32], [-16, -58, -75], [-11, -53, 177], [30, -54, -34], [37, -44, 0], [37, -44, 0], [37, -44, 0], [-1, -29, 31]], cast: [[-4, -29, 31]], block: [[-4, -39, -46]], dash: [[-12, -32, 140]], jump: [[1, -37, 180]], fall: [[-1, -32, 31]], hurt: [[-4, -29, 31]] },
};
const EDGE = [20, 18, 28], hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))));
const GOLD = '#c99a3a', WOOD = '#7a5436', RED = '#b8322c';
// 每种兵器：u 沿着刀身往外（0 是握手处），v 是横过来的方向（正的是刀刃一侧）。返回颜色，不在兵器上返回 null。m 金属 [暗, 中, 亮]
const grip = (u, v, a, b, r = 1) => u >= a && u < b && Math.abs(v) <= r ? (Math.round(u) % 3 ? hex(WOOD) : mix(hex(WOOD), .7)) : null;
const SHAPE = {
  // 鬼头刀：刀身从护手起一路变宽，刀头最厚，刀背上翘一个角，刀柄末端带环系红绸
  ghost: (u, v, m) => { if (u >= 4 && u <= 37) { const s = (u - 4) / 33, back = u > 27 ? -3 - (u - 27) * .28 : -2.4 - s * .6, edge = u > 31 ? 8 - (u - 31) * 1.15 : 2.6 + s * 6.2; if (v >= back && v <= edge) return v > edge - 1.6 ? m[2] : v < back + 1.3 ? m[0] : Math.abs(v - 1) < .6 && u > 9 && u < 28 ? m[0] : m[1]; if (u >= 24 && u <= 27 && v >= -5 && v < back) return m[0]; return null; }
    if (u >= 2 && u < 4 && Math.abs(v) <= 3.6) return hex(GOLD); if (u >= -9 && u < 2) return grip(u, v, -9, 2, 1.2); const d = Math.hypot(u + 11, v); if (d <= 2.8 && d >= 1.2) return hex(GOLD); return u < -12 && u >= -20 && Math.abs(v - Math.sin(u * .7) * 1.4) <= 1.3 ? hex(RED) : null; },
  blade: (u, v, m) => u >= 4 && u <= 31 ? v >= -1.6 + Math.max(0, u - 20) * .02 && v <= 2.4 + u * .03 - Math.max(0, u - 26) * .7 ? v > 1.4 ? m[2] : m[1] : null : u >= 2 && u < 4 && Math.abs(v) <= 3 ? hex(GOLD) : grip(u, v, -7, 2),
  dagger: (u, v, m) => u >= 3 && u <= 15 && Math.abs(v) <= 1.7 - Math.max(0, u - 11) * .35 ? v > 0 ? m[2] : m[1] : u >= 2 && u < 3 && Math.abs(v) <= 2.5 ? hex(GOLD) : grip(u, v, -4, 2),
  axe: (u, v, m) => { const r = Math.hypot(u - 23, v + 3); if (v > 1.4 && r <= 13 && Math.abs(u - 23) <= 3 + v * .75) return r > 11 ? m[2] : m[1]; if (u >= 20 && u <= 26 && v >= -4 && v <= 1.4) return m[0]; return grip(u, v, -10, 29, 1); },
  hammer: (u, v, m) => { const d = Math.hypot((u - 23) / 7.5, v / 6.6); if (d <= 1) return Math.abs(v) < .7 || Math.abs(Math.abs(v) - 4) < .6 ? m[0] : v < -1.5 ? m[2] : m[1]; return u >= 30 && u <= 33 && Math.abs(v) <= 1 ? hex(GOLD) : grip(u, v, -9, 16, 1); },
  wheel: (u, v, m) => { const x = u - 8, r = Math.hypot(x, v), a = Math.atan2(v, x); if (r >= 6 && r <= 9) return r > 7.6 ? m[2] : m[1]; if (r > 9 && r <= 11.5 && Math.cos(a * 8) > .35) return m[2]; return r < 6 && Math.abs(v) <= .8 ? m[0] : null; },
  hook: (u, v, m) => { if (u >= 4 && u <= 26 && Math.abs(v) <= 1.3) return v > 0 ? m[2] : m[1]; const r = Math.hypot(u - 26, v - 4.5); if (u >= 26 && r >= 3.4 && r <= 6) return m[1]; return u >= 0 && u < 4 && Math.abs(v) >= 2 && Math.abs(v) <= 5 ? m[0] : grip(u, v, -6, 4); },
  flute: (u, v, m) => u >= -8 && u <= 22 && Math.abs(v) <= 1.3 ? u > 4 && Math.round(u) % 4 === 0 && Math.abs(v) < .6 ? EDGE : u < -6 || u > 20 ? hex(GOLD) : v < 0 ? m[2] : m[1] : null,
  zither: (u, v, m) => u >= -6 && u <= 30 && v >= -3 && v <= 4 - (u > 24 ? 1 : 0) ? u < -4 || u > 28 ? m[0] : Math.abs(v - Math.round(v)) < .26 && Math.round(v) % 2 === 0 ? hex('#efe6c8') : v > 2.5 ? m[0] : m[1] : null,
  staff: (u, v, m) => u >= -24 && u <= 36 && Math.abs(v) <= 1.2 ? u > 33 || u < -21 ? hex(GOLD) : v < 0 ? m[2] : m[1] : null,
  spear: (u, v, m) => u > 34 && u <= 44 && Math.abs(v) <= Math.min(2.4, (44 - u) * .4) ? m[2] : u > 30 && u <= 34 && Math.abs(v) <= 2.6 ? hex(RED) : u >= -22 && u <= 34 && Math.abs(v) <= 1 ? hex(WOOD) : null,
};
// 软的：握手处有把，后面一条往下垂 [多长, 粗, 几股]
const SOFT = { whip: [46, 1, 1], whisk: [22, 1, 5] };
const ART = [[/鬼头刀/, 'ghost'], [/匕首|短剑|短刀/, 'dagger'], [/拂尘/, 'whisk'], [/琴|琵琶/, 'zither'], [/箫|笛/, 'flute']], KIND = { axe: 'axe', hammer: 'hammer', wheel: 'wheel', hook: 'hook', whip: 'whip', music: 'flute' };
// 兵器类别 → 素材自带的身体 [男, 女]；写 null 的用空手身体再照样子画一把
const BODY = { sword: ['swordsman', 'heroine'], blade: ['saber', 'twinblade'], staff: ['staffbeggar', null], spear: ['spearman', null], bow: ['archer', 'archer'] };
export const PROPS = [...Object.keys(SHAPE), ...Object.keys(SOFT), 'needle'], hasHand = n => Object.hasOwn(HAND, n);
// 拿着这样兵器该用哪套身体、要不要另画一把。{ body, prop }；没兵器、或是藏在手里的暗器，返回 null
export function holding(w, female) {
  if (!w || !w.kind && !w.name) return null; const q = female ? 1 : 0;
  if (/针/.test(w.name || '')) return { body: q ? 'heroine' : 'swordsman', prop: 'needle' };   // 男女各用自己的身子；红衣绣客另在 figures.js 里认
  const own = ART.find(a => a[0].test(w.name || '')), k = w.kind;
  if (own) return { body: q ? 'heroine' : 'swordsman', prop: own[1] };
  if (Object.hasOwn(BODY, k || '') && BODY[k][q]) return { body: BODY[k][q], prop: null };
  const prop = Object.hasOwn(BODY, k || '') ? k : Object.hasOwn(KIND, k || '') ? KIND[k] : null; return prop ? { body: q ? 'heroine' : 'swordsman', prop } : null;
}
// 在抹掉原兵器的那一帧上画。skin(i) 是手的像素，留在兵器前面
export function drawArms(p, { w, h, ox, oy, name, anim, i }, prop, color, skin) {
  const T = Object.hasOwn(HAND, name) && HAND[name], l = T && (T[anim] || T.idle), at = l && l[Math.min(i || 0, l.length - 1)]; if (!at) return;
  const a = at[2] * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), gx = ox + at[0] - cs * 4, gy = oy + at[1] - sn * 4, flip = cs < 0 ? -1 : 1, c = hex(color || (prop === 'zither' || prop === 'flute' ? '#8a5a34' : prop === 'staff' ? '#8a6242' : '#aeb8c6')), m = [mix(c, .55), c, mix(c, 1.5)], ink = new Map();
  if (prop === 'needle') return needles(p, w, h, gx, gy, a, skin);
  if (Object.hasOwn(SOFT, prop)) {
    const [len, r, n] = SOFT[prop], put = (x, y, q) => { x = Math.round(x); y = Math.round(y); if (x > 0 && y > 0 && x < w - 1 && y < h - 1) ink.set(y * w + x, q); }, hair = prop === 'whisk' ? hex('#ece8dc') : null;
    for (let s = 0; s < n; s++) { let x = gx + cs * 9, y = gy + sn * 9, d = a + (s - (n - 1) / 2) * .16; for (let k = 0; k < len; k++) { const down = Math.PI / 2, turn = Math.atan2(Math.sin(down - d), Math.cos(down - d)); d += turn * (hair ? .075 : .035) + (hair ? 0 : Math.sin(k * .32) * .1); x += Math.cos(d); y += Math.sin(d); if (y > oy - 2) y = oy - 2; for (let e = 0; e < r + (k < len * .6 ? 1 : 0); e++) put(x, y + e, hair ? mix(hair, s % 2 ? .82 : 1) : k % 4 ? m[1] : m[0]); } }
    for (let u = -7; u < 10; u++) for (const e of [0, 1]) put(gx + cs * u - sn * e, gy + sn * u + cs * e, u > 7 ? hex(GOLD) : hex(WOOD));
  } else { const f = SHAPE[prop]; if (!f) return; for (let y = Math.max(1, Math.floor(gy - 48)); y < Math.min(h - 1, gy + 48); y++) for (let x = Math.max(1, Math.floor(gx - 48)); x < Math.min(w - 1, gx + 48); x++) { const X = x - gx, Y = y - gy, q = f(X * cs + Y * sn, (Y * cs - X * sn) * flip, m); if (q) ink.set(y * w + x, q); } }
  const hand = j => { const x = j % w - gx, y = (j / w | 0) - gy; return x * x + y * y < 22 && skin(j); }, set = (j, q) => { if (hand(j)) return; p[j * 4] = q[0]; p[j * 4 + 1] = q[1]; p[j * 4 + 2] = q[2]; p[j * 4 + 3] = 255; };
  for (const j of ink.keys()) for (const d of [-w, -1, 1, w]) if (!ink.has(j + d)) set(j + d, EDGE);
  for (const [j, q] of ink) set(j, q);
}
// 指间拈三根绣花针，针尾拖一条红线往身后飘。(x, y) 是手
function needles(p, w, h, x, y, a, skin) {
  const ink = new Map(), put = (X, Y, c) => { X = Math.round(X); Y = Math.round(Y); if (X > 0 && Y > 0 && X < w - 1 && Y < h - 1) ink.set(Y * w + X, c); }, steel = hex('#f6fbff'), thread = hex('#ff2f45'), deep = hex('#a80f2c');
  for (const d of [-.34, 0, .34]) for (let u = 0; u < (d ? 7 : 11); u++) put(x + Math.cos(a + d) * u, y + Math.sin(a + d) * u, u > (d ? 4 : 8) ? [255, 255, 255] : steel);
  for (let k = 0; k < 44; k++) { const u = k / 43, X = x - k * .78 - Math.sin(u * 3) * 3, Y = Math.min(h - 3, y + Math.sin(u * 7.5) * (2 + u * 7) + u * u * 16); put(X, Y, k % 9 < 6 ? thread : deep); put(X, Y + 1, deep); }
  const set = (j, c) => { const X = j % w - x, Y = (j / w | 0) - y; if (X * X + Y * Y < 8 && skin(j)) return; p[j * 4] = c[0]; p[j * 4 + 1] = c[1]; p[j * 4 + 2] = c[2]; p[j * 4 + 3] = 255; };
  for (const [j, c] of ink) set(j, c);
}
