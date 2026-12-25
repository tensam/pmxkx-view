// 换装：在素材人物身上按像素换衣服。素材是整张画好的，这里先认出头发、皮肤、衣服、腿、靴、兵器，再换色、画甲片、加袍摆、肩甲、帽子、披风、胡须。
// 一身衣服（outfit）的写法见 gear.js。结果由 assets.js 按帧存着，同一身只算一次。
import { hsl, rgb, unhsl, keep } from './assets.js';
import { drawArms } from './arms.js';
import { build, groom } from './looks.js';

const EDGE = [20, 18, 28], PAD = 14;
// 各套素材的底子：衣服区、腿区、靴区的平均亮度（换色时按它算明暗），steel 兵器是不是铁的，wood 杆子的 [色相起, 止, 最低饱和度]
const BODY = {
  archer: { torso: .29, legs: .16, boots: .27, wood: [10, 32, .3] }, fanscholar: { torso: .66, legs: .7, boots: .25, wood: [0, 30, .3] }, heroine: { torso: .32, legs: .16, boots: .13, steel: 1 }, monk: { torso: .48, legs: .48, boots: .4, wood: [18, 34, .3] },
  saber: { torso: .17, legs: .12, boots: .11, steel: 1, bare: 1 }, spearman: { torso: .25, legs: .24, boots: .1, steel: 1 }, staffbeggar: { torso: .32, legs: .36, boots: .4, wood: [52, 95, .25] }, swordsman: { torso: .27, legs: .19, boots: .1, steel: 1 }, twinblade: { torso: .3, legs: .2, boots: .13, steel: 1 },
};

// 抬起来的胳膊、肩头会伸到头旁边，按衣料的颜色认，不当头发
const CLOTH = { heroine: (h, s, l) => (h > 330 || h < 12) && s > .55 && l > .1, swordsman: (h, s, l) => h > 205 && h < 250 && s > .28 && l > .12, twinblade: (h, s, l) => h > 240 && h < 300 && s > .3 && l > .14, archer: (h, s, l) => h > 180 && h < 215 && s > .4 && l > .14 };

// 帽子：19 格宽，第 9 列对准头的正中，* 号那行压在眉毛上。o 描边 1 暗 2 中 3 亮 t 镶边 T 镶边亮 r 红 R 亮红 w 白 h 用头发色 空格透明
const HATS = {
  helm: { brow: 11, art: ['         r', '        rRr', '        rRr', '         r', '        oTo', '      oo232oo', '     o1223332o', '    o112233322o', '   o11122333322o', '   o11122233322o', '   ottttttTTttto', '   otttttTrRTtttTo', '   o1121ooooo ooo', '   o1121o', '   o1121o', '   o112o', '    o11o', '     oo'] },
  moon: { brow: 11, art: ['    ww     ww', '    www   www', '     wwwwwww', '      wwwww', '      oowoo', '      oo2oo', '     o12232oo', '    o11222332o', '   o11122223322o', '   o11112222322o', '   ottttwwwttttto', '   o11twwwwwt222to', '   o112ooooo ooo', '   o1121o', '   o1121o', '   o1112o', '   o1112o', '    oooo'] },
  crest: { brow: 13, art: [' rr', 'r  rr', 'r    rr', 'R      r    rr', ' R      r  r  r', '  R     orro   r', '        oTTo', '      ooT22To', '     oT12TT2Too', '    oT112TT22TTo', '    o1112rR2233o', '   ot111trRt223to', '   otttttTTttttto', '   oTtTtTtTtTtTTo', '   o11oooooo ooo', '   o11o', '   o1o', '    o'] },
  coronet: { brow: 11, dx: -4, art: ['         o', '        oTo', '       oTtTo', '       ottto', '      oTtttTo', '       ooooo'] },
  scarf: { brow: 9, art: ['       ooo', '     oo222oo', '    o1222332o', '   o11222333oo', '   o11222233322o', '   o11122222322o', '   o1111222222oo', '   ott1111122tto', ' oootttttttttto', 'o11o', 'o112o', ' o11o', ' o121o', '  o11o', '   oo'] },
  scholar: { brow: 9, art: ['     ooooooo', '    o1222233o', '    o1222233o', '    o1122233o', '   o11122233oo', '   o111222333o', '   ott1122ttto', '   ottttttttto', ' oo1ooo', 'o11o', 'o11o', 'o1o', ' o'] },
  official: { brow: 9, art: ['     ooooo', '    o11223o', '   o1112233o', '   o1112233ooo', '   o11122223322o', '   o11112222332o', 'oooo1111222tT2ooooo', '111111111222222222o', 'oootttttttttttooooo', '   oooooo'] },
  straw: { brow: 10, art: ['         o', '        o3o', '       o233o', '      o22333o', '     o1223333o', '    o122233333o', '   o11222223333o', '  o1122222233333o', ' o112222222333333o', 'o11122222222333333o', ' oo1111111111111oo', '   ooooooooooooo'] },
  band: { brow: 7, art: ['', '', '', '', '', '', '   oo11223332oo', '  oo1122tT332o', ' o1oooooooooo', 'o11o', ' o1o'] },
  hood: { brow: 10, art: ['       oooo', '     oo2233oo', '    o11222333o', '   o1122222333o', '  o11222222233o', '  o1122222oo33o', '  o112222oo ooo', '  o11222oo', '  o11222o', '  o11222o', '  o11222o', '  o111222o', '  o1112222oo', '   o11112222oo', '    oooooooo'] },
  buyao: { brow: 8, art: ['  T   r', ' TtT rRr', '  TtTTrTTtT', '   otttttttTo', '  rT       TtT', '  r         r t', '  T         T r', '              T'] },
  pin: { brow: 6, art: ['   T', '  TrTo', '   TttT', '     o T', '', ''] },
  bamboo: { brow: 9, art: ['     ooooooo', '     o33333o', '     o23233o', '     o22233o', '    o1222233o', '    o1222233o', '   o11222333oo', '   otttttttTto', '   ootttttto'] },
};
const BEARD = ['   hhhhh', '    hhhh', '    hhhh', '     hhh', '     hhh', '     hh', '      h'], GOATEE = ['    hhh', '     hh', '     h'];

const shade = (c, k) => { const [h, s, l] = hsl(...c); return unhsl(h, Math.min(1, s * (k > 1 ? .92 : 1)), Math.max(.03, Math.min(.96, l * k))); };
const ramp = col => { const c = rgb(col), pale = hsl(...c)[2] > .68; return pale ? { 0: shade(c, .42), 1: shade(c, .72), 2: shade(c, .9), 3: c, 4: shade(c, 1.08) } : { 0: shade(c, .36), 1: shade(c, .6), 2: c, 3: shade(c, 1.3), 4: shade(c, 1.6) }; };
// 一身衣服 → assets.frame 的 paint
export const wear = o => { const key = 'W' + JSON.stringify(o); return keep(key, () => ({ key, pad: PAD, fn: (p, at) => dressUp(p, at, o) })); };

function dressUp(p, at, o) {
  const { w, h, ox, oy, name, head, anim } = at;
  const B = BODY[name]; if (!B || !head) return; const n = w * h, [hx, hy, hw, hh] = head, X0 = hx + ox, Y0 = hy + oy, cx = X0 + hw / 2, neck = Y0 + hh, foot = oy;   // 都换成图里的坐标
  const waist = Math.min(foot - 14, neck + (name === 'spearman' ? 15 : 18)), knee = Math.round(waist + (foot - waist) * .42), boot = Math.round(foot - Math.max(7, (foot - waist) * .37));
  const solid = new Uint8Array(n), er = new Uint8Array(n), body = new Uint8Array(n), kind = new Uint8Array(n);   // kind: 1 皮肤 2 头发 3 上身 4 腿 5 靴 6 兵器 7 腰带
  for (let i = 0; i < n; i++) solid[i] = p[i * 4 + 3] > 60 ? 1 : 0;
  // 细长的（杆、刃、弦、飘带）和身体分开：先缩两圈再胀三圈
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let ok = 1; for (let a = -2; a < 3 && ok; a++) for (let b = -2; b < 3; b++) if (!solid[(y + a) * w + x + b]) { ok = 0; break; } er[y * w + x] = ok; }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (er[y * w + x]) for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) { const yy = y + a, xx = x + b; if (yy >= 0 && yy < h && xx >= 0 && xx < w && solid[yy * w + xx]) body[yy * w + xx] = 1; }
  for (let i = 0; i < n; i++) {
    if (!solid[i]) continue; const x = i % w, y = (i / w) | 0, q = i * 4, [H, S, L] = hsl(p[q], p[q + 1], p[q + 2]), inHead = x > X0 - 12 && x < X0 + hw + 3 && y < neck + 1, skin = H > 8 && H < 34 && S > .3 && L > (name === 'monk' ? .5 : .46) && p[q] > 150;
    const far = Math.abs(x - cx), steel = B.steel && S < .3 && L > .34 && (name !== 'spearman' || far > 11 || L > .72), wood = B.wood && S > B.wood[2] && H >= B.wood[0] && H <= B.wood[1] && !skin && (name !== 'monk' || far > 13 && L < .55);
    if (inHead && !skin && CLOTH[name] && (x > X0 + hw - 2 || y > neck - 4) && CLOTH[name](H, S, L)) kind[i] = 3;
    else if (inHead) kind[i] = skin ? 1 : x > X0 - 12 && L < .34 && !(wood && !body[i]) ? 2 : body[i] ? 2 : 6;
    else if (skin && !(name === 'monk' && S > .72 && H > 28)) kind[i] = 1;
    else if (steel || !body[i] || wood && name !== 'archer') kind[i] = 6;
    else if (name === 'swordsman' && (H > 340 || H < 12) && S > .45) kind[i] = 7;
    else kind[i] = y <= waist + 8 ? 3 : y < boot ? 4 : 5;
  }
  if (name === 'swordsman') for (let i = 0; i < n; i++) if (kind[i] === 6) { const [H, S] = hsl(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); if ((H > 340 || H < 12) && S > .4) kind[i] = 7; }
  if (name === 'heroine') for (let i = 0; i < n; i++) if (kind[i] === 6 && (((i / w) | 0) > neck - 4 || i % w > X0 + hw - 2)) { const [H, S] = hsl(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); if ((H > 330 || H < 8) && S > .45) kind[i] = 3; }   // 伸直的胳膊、飘带太细，按颜色认回衣服
  // 零星几点像皮肤的（葫芦、镶边）归到旁边的衣服里
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (kind[i] !== 1 || y < neck + 6) continue; let q = 0; for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) if (kind[i + d] === 1) q++; if (q < 3) kind[i] = y <= waist + 8 ? 3 : y < boot ? 4 : 5; }
  if (o.bare || o.prop) {
    // 头发上沾着的竹杖绿边、女侠头顶的紫色剑光，不归在兵器里会留下来
    if (name === 'staffbeggar' || name === 'heroine') for (let i = 0; i < n; i++) if (kind[i] && ((i / w) | 0) < neck + 1) { const q = i * 4, [H, S, L] = hsl(p[q], p[q + 1], p[q + 2]); if (name === 'heroine') { if (H > 280 && H < 328 && S > .3 && L > .2 || kind[i] !== 1 && L > .6) kind[i] = 6; } else if (kind[i] !== 1 && H > 45 && H < 170 && S > .18) { const g = Math.round(255 * Math.min(L, .2)); p[q] = g; p[q + 1] = g - 2; p[q + 2] = g; kind[i] = body[i] ? 2 : 6; } }
    if (name === 'monk') for (let i = 0; i < n; i++) if (kind[i] && !body[i] && Math.abs(i % w - cx) > 13) kind[i] = 6; disarm(p, w, h, kind, solid, er); }
  const set = (i, c) => { const q = i * 4; p[q] = c[0]; p[q + 1] = c[1]; p[q + 2] = c[2]; p[q + 3] = 255; }, lum = i => hsl(p[i * 4], p[i * 4 + 1], p[i * 4 + 2])[2];
  const main = ramp(o.body), trim = ramp(o.trim || '#d9a441'), legs = ramp(o.legs || o.skirt === 'gown' && (o.under || o.trim) || '#3a3a46'), boots = ramp(o.boots || '#33303c'), glove = o.hands ? ramp(o.hands) : null;
  const tone = (R, l, mean) => { const k = l / mean; return l < .07 ? EDGE : k < .55 ? R[0] : k < .85 ? R[1] : k < 1.22 ? R[2] : k < 1.6 ? R[3] : R[4]; };
  // 光膀子的那套（刀客）穿了甲就把上臂也盖住，只留小臂和手
  const sleeve = o.sleeve !== false && (B.bare || name === 'monk' && o.sleeve);
  // ---- 换色 ----
  for (let i = 0; i < n; i++) {
    const k = kind[i]; if (!k) continue; const x = i % w, y = (i / w) | 0, l = lum(i);
    if (k === 3) set(i, pattern(o.pat, x - Math.round(cx), y - neck, tone(main, l, B.torso), l, main, trim, B.torso));
    else if (name === 'fanscholar' && k > 3 && k < 6 && y < foot - 7) set(i, tone(main, l, B.torso)); else if (k === 4) set(i, tone(legs, l, B.legs)); else if (k === 5) set(i, tone(boots, l, B.boots)); else if (k === 7) set(i, tone(trim, l, .33));
    else if (k === 1 && y > neck + 1) { if (sleeve && y < neck + 17) set(i, tone(main, l * .42, B.torso)); else if (glove && (name !== 'monk' || sleeve)) set(i, tone(glove, l, .66)); }
    else if (k === 2 && o.hair && body[i] && l < .4) set(i, l < .07 ? EDGE : shade(rgb(o.hair), .62 + Math.min(.3, l) * 1.5));
    else if (k === 6 && o.arms) { const [, S, L] = hsl(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); if (L > .12 && L < .9 && (S < .35 || B.wood)) { const a = rgb(o.arms), m = B.steel ? .62 : .32, [H2, S2, L2] = hsl(...a); set(i, unhsl(H2, S2, Math.min(.95, L / m * L2))); } }
  }
  // ---- 袍摆、战裙：一行一行填在两腿之间，兵器和手留在前面 ----
  const drawn = new Uint8Array(n);
  if (o.skirt) {
    const gown = o.skirt === 'gown', S2 = gown ? ramp(o.under || o.trim || '#d9a441') : main, end = gown ? foot - 1 : o.skirt === 'long' ? foot - 6 : o.skirt === 'mid' ? knee + 7 : knee + 1, top = gown ? waist - 7 : waist - 1; let sum = 0, cnt = 0;
    for (let y = waist - 5; y < waist + 5; y++) for (let x = Math.round(cx) - 22; x < cx + 22; x++) if (er[y * w + x] && kind[y * w + x] === 3) { sum += x; cnt++; }
    const hip = cnt ? Math.max(cx - 12, Math.min(cx + 12, sum / cnt)) : cx; const girth = gown ? 6 : 9, step = gown ? 2.4 : 1.3; let pl = hip - girth, pr = hip + girth;
    for (let y = top; y < Math.min(h - 1, end); y++) {
      // 腿张多开裙子就跟多开；胳膊、飘带不算
      let a = hip, b = hip; if (y > waist + 6) for (let x = Math.round(hip) - 34; x < hip + 34; x++) { const i = y * w + x; if (x > 0 && x < w && er[i] && (kind[i] === 4 || kind[i] === 5)) { a = Math.min(a, x - 2); b = Math.max(b, x + 2); } }
      const u = (y - top) / Math.max(1, end - top), out = gown ? 14 : o.skirt === 'long' ? 11.5 : 11, l = Math.round(pl = Math.max(pl - step, Math.min(pl, a, hip - girth - u * (out - girth)))), r = Math.round(pr = Math.min(pr + step, Math.max(pr, b, hip + girth + u * (out - girth))));
      for (let x = Math.max(1, l); x <= Math.min(w - 2, r); x++) {
        const i = y * w + x; if (solid[i] && (kind[i] === 6 && !(gown && lum(i) < .3) || kind[i] === 7 || kind[i] === 1 && y < knee)) continue; const v = (x - l) / Math.max(1, r - l), last = y >= end - 1, hem = y >= end - 3;
        let c = x === l || x === r || last ? EDGE : hem ? (gown ? v < .3 ? main[1] : main[2] : v < .3 ? trim[1] : trim[2]) : gown && y < top + 4 ? (y === top ? EDGE : y === top + 1 ? trim[4] : trim[1]) : v < .2 ? S2[1] : v > .8 ? S2[3] : S2[2];
        if (!hem && x !== l && x !== r && !(gown && y < top + 4)) { const fold = Math.sin(v * (gown ? 15 : 9) + (y - top) * .06); if (fold > .8) c = S2[1]; else if (gown && fold < -.85) c = S2[3]; if (o.open && Math.abs(v - .62) < .1 + u * .08) c = Math.abs(v - .62) > .07 + u * .08 ? trim[2] : legs[2]; if (o.skirt === 'tasset' || o.pat === 'lamel' || o.pat === 'scale') { const g = pattern(o.pat === 'plain' ? 'lamel' : o.pat, x - Math.round(cx), y - neck, c, .3, main, trim, .3); c = g; } }
        set(i, c); drawn[i] = 1;
      }
      // 长裙外面不露裤腿、衣角
      if (gown && y > waist + 6 && y < end - 1) for (let x = Math.max(0, l - 24); x < Math.min(w, r + 25); x++) { const i = y * w + x; if ((x < l || x > r) && (kind[i] === 4 || kind[i] === 5 || kind[i] === 3 && er[i])) { p[i * 4 + 3] = 0; solid[i] = kind[i] = 0; } }
    }
  }
  if (o.beads) for (let q = 0; q <= 14; q++) { const u = q / 14, x = Math.round(cx - 5 + u * 11), y = Math.round(neck + 2 + Math.sin(u * Math.PI) * 9), i = y * w + x; if (kind[i] === 3 || drawn[i]) set(i, q % 2 ? [84, 48, 34] : [150, 92, 60]); }
  // 腰带
  if (o.belt) { const R = ramp(o.belt), y0 = waist - 3; for (let y = y0; y < y0 + 3; y++) for (let x = Math.round(cx) - 13; x < cx + 14; x++) { const i = y * w + x; if (x < 0 || x >= w || kind[i] !== 3) continue; set(i, y === y0 + 2 ? R[1] : R[2]); if (Math.abs(x - cx - 2) < 2) set(i, trim[3]); } }
  const plot = (x, y, c, under) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return; const i = y * w + x; if (under && (solid[i] || drawn[i])) return; set(i, c); if (!under) drawn[i] = 1; };
  // ---- 肩甲、护心镜、毛领 ----
  const front = i => kind[i] === 6, ball = (x, y, a, b, R, fn) => { for (let v = -b; v <= b; v++) for (let u = -a; u <= a; u++) { const d = (u * u) / (a * a) + (v * v) / (b * b); if (d > 1.08) continue; const i = Math.round(y + v) * w + Math.round(x + u); if (front(i)) continue; plot(x + u, y + v, d > .72 ? EDGE : fn ? fn(u, v) : u + v < -a * .5 ? R[3] : u + v > a * .6 ? R[1] : R[2]); } };
  const sy = neck + 4;
  if (o.shoulder === 'plate') { for (const s of [1, -1]) { const x = cx + (s > 0 ? 7 : -8), a = s > 0 ? 3 : 5; ball(x, sy + 2, a, 4, main); for (let u = -a + 1; u < a; u++) { plot(x + u, sy + 4, trim[2]); } plot(x - 1, sy, main[4]); plot(x, sy, main[4]); } }
  if (o.shoulder === 'spike') for (const s of [1, -1]) { const x = cx + (s > 0 ? 7 : -8), a = s > 0 ? 3 : 5; ball(x, sy + 2, a, 3, main); for (let q = 0; q < 5; q++) for (let u = 0; u < 4 - (q >> 1); u++) plot(x + s * (a - 1 + (q >> 1)) - s * u, sy - 1 - q, !u || u === 3 - (q >> 1) || q === 4 ? EDGE : trim[u === 1 ? 4 : 2]); for (let u = -a + 1; u < a; u++) plot(x + u, sy + 4, trim[2]); }
  if (o.shoulder === 'fur') { const F = ramp(o.fur || '#d8cfc0'); for (let u = -10; u <= 9; u++) { const b = 2 + ((u * 7 + 90) % 3 === 0 ? 1 : 0), y = sy - 2 + Math.abs(u) * .28; for (let v = -b; v <= b; v++) { const i = Math.round(y + v) * w + Math.round(cx + u); if (!front(i)) plot(cx + u, y + v, v === -b || v === b || u === -10 || u === 9 ? EDGE : (u + v) % 3 ? F[2] : F[3]); } } }
  if (o.mirror) ball(cx + 3, neck + 9, 4, 4, trim, (u, v) => u + v < -1 ? [255, 250, 225] : u + v > 3 ? trim[1] : trim[2]);
  if (o.collar) { const C = ramp(o.collar); for (let q = 0; q < 9; q++) for (const e of [0, 1]) { const i = Math.round(neck + 1 + q) * w + Math.round(cx + 7 - q * .9 + e); if (kind[i] === 3) set(i, e ? C[3] : C[2]); } }
  // ---- 头脸 ----
  const F = o.face; if (F) groom(p, at, F, kind, { trim: rgb(o.trim || '#d9a441'), cap: rgb(o.body), hatted: o.hat && o.hat.k !== 'pin' && o.hat.k !== 'band' }), n && solid.forEach((_, i) => { solid[i] = p[i * 4 + 3] > 60 ? 1 : 0; });
  // ---- 胡须、帽子 ----
  const stamp = (art, x, y, R, H, t = trim) => art.forEach((row, v) => { for (let u = 0; u < row.length; u++) { const k = row[u]; if (k === ' ') continue; const c = k === 'o' ? EDGE : k === 't' ? t[2] : k === 'T' ? t[4] : k === 'r' ? [160, 40, 34] : k === 'R' ? [232, 92, 66] : k === 'w' ? [240, 236, 214] : k === 'h' ? H[(u + v) % 3 ? 2 : 1] : R[k] || R[2]; plot(x + u, y + v, c); } });
  if (o.beard && name !== 'monk') stamp(o.beard.long ? BEARD : GOATEE, cx - 1, neck - 2, main, ramp(o.beard.c));
  const hat = o.hat && HATS[o.hat.k]; if (hat && name !== 'monk') {
    const brow = Y0 + Math.round(hh * .42), hairTop = () => { const x = Math.round(cx) + hat.dx; for (let y = 0; y < brow; y++) for (let u = -2; u < 3; u++) if (solid[y * w + x + u]) return y; return brow - 8; }, top = hat.dx ? hairTop() - 3 : brow - hat.brow, full = !['coronet', 'band', 'pin'].includes(o.hat.k);
    if (full) for (let y = 0; y < brow + 2; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (kind[i] === 2 && (y < Y0 + 3 || o.hat.k === 'hood' || x < X0 + 1 && y < Y0 + 8)) { p[i * 4 + 3] = 0; solid[i] = 0; } }   // 帽子里装不下的发髻收进去
    stamp(hat.art, Math.round(cx) - 9 + (hat.dx || 0), top, ramp(o.hat.c), ramp('#222222'), o.hat.t ? ramp(o.hat.t) : trim);
  }
  // ---- 披风：画在人后面 ----
  if (o.cape) { const C = ramp(o.cape), y0 = neck + 1, y1 = foot - 9; for (let y = y0; y < y1; y++) { const u = (y - y0) / (y1 - y0), l = cx - 11 - u * (anim === 'walk' ? 13 : 8) + Math.sin(u * 5) * 1.2, r = cx + 4 + u * 3; for (let x = Math.round(l); x <= r; x++) { const v = x - l; plot(x, y, v < 1 || y >= y1 - 1 ? EDGE : y >= y1 - 3 ? trim[2] : Math.sin(v * .9 + u * 2) > .5 ? C[1] : C[2], true); } } }
  if (o.clay) fire(p, w, h, o.clay, i => o.arms && kind[i] === 6 && !drawn[i], X0, Y0);
  if (o.prop) drawArms(p, at, o.prop, o.arms, i => kind[i] === 1);
  if (F) build(p, at, F, neck, waist);
}
// 烧成陶俑：整个人只留明暗，换成陶土色，剩一点当年的彩绘，再裂几道缝、沾些土。铜兵器不变
function fire(p, w, h, o, metal, X0, Y0) {
  const [H, S, L] = hsl(...rgb(o.c)), a = o.paint ?? .16;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, q = i * 4; if (!p[q + 3] || metal(i)) continue; const l = hsl(p[q], p[q + 1], p[q + 2])[2]; if (l < .09) { p[q] = 38; p[q + 1] = 27; p[q + 2] = 26; continue; }
    const u = x - Math.round(X0), v = y - Math.round(Y0), n = ((u * 73 ^ v * 151) >>> 0) % 97, zig = (k, at) => Math.abs(u - at - Math.abs(((v * k + 40) % 8) - 4) * .8) < .6;
    const crack = zig(1, 3) && v > 4 && v < 17 || zig(3, 11) && v > 21 && v < 33 || zig(1, 0) && v > 38 && v < 52, k = crack ? .5 : n < 5 ? .82 : n > 92 ? 1.14 : 1, c = unhsl(H, S, Math.max(.1, Math.min(.86, L * (.42 + l * 1.15) * k)));
    for (let j = 0; j < 3; j++) p[q + j] = c[j] * (1 - a) + p[q + j] * a;
  }
}
// 空着手：把兵器那些像素抹掉。压在身上的用旁边的衣料补上，露在外面的擦成透明，再清掉剩下的描边和碎点
function disarm(p, w, h, kind, solid, er) {
  const n = w * h, gone = new Uint8Array(n), near = new Uint8Array(n), wipe = i => { p[i * 4 + 3] = 0; solid[i] = 0; kind[i] = 0; };
  for (let i = 0; i < n; i++) if (!solid[i]) p[i * 4 + 3] = 0; else if (kind[i] === 6) gone[i] = 1;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (gone[y * w + x]) for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) near[(y + a) * w + x + b] = 1;
  const keep = i => solid[i] && !gone[i] && kind[i], find = (i, d) => { for (let k = 1; k < 7; k++) if (keep(i + d * k)) return i + d * k; return -1; }, fill = [];
  for (let y = 7; y < h - 7; y++) for (let x = 7; x < w - 7; x++) { const i = y * w + x; if (!gone[i]) continue; let best = -1; for (const d of [1, w, w + 1, w - 1]) { const a = find(i, d), b = find(i, -d); if (a >= 0 && b >= 0 && er[a] + er[b]) { best = er[a] ? a : b; break; } } if (best >= 0) fill.push([i, best]); }
  const src = p.slice(); for (const [i, j] of fill) { for (let k = 0; k < 4; k++) p[i * 4 + k] = src[j * 4 + k]; kind[i] = kind[j]; gone[i] = 0; }
  for (let i = 0; i < n; i++) if (gone[i]) wipe(i);
  // 兵器的描边：贴着抹掉的地方、又细又孤的
  for (let r = 0; r < 4; r++) { const cut = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!solid[i] || !near[i] || kind[i] === 1) continue; let q = 0; for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) if (solid[i + d]) q++; if (q < 4) cut.push(i); } cut.forEach(wipe); }
  // 只留最大的一整块，飞在外面的剑光、碎点不要
  const id = new Int32Array(n), size = [0]; for (let i = 0; i < n; i++) if (solid[i] && !id[i]) { const k = size.length, st = [i]; id[i] = k; let c = 0; while (st.length) { const j = st.pop(); c++; for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) { const e = j + d; if (e >= 0 && e < n && solid[e] && !id[e]) { id[e] = k; st.push(e); } } } size.push(c); }
  const top = size.indexOf(Math.max(...size)); for (let i = 0; i < n; i++) if (solid[i] && id[i] !== top) wipe(i);
}
// 衣料纹样，按离脖子的距离取格，走路时跟着人走
function pattern(k, x, y, c, l, R, T, mean) {
  if (l < .07 || l / mean < .4) return c; const m = (a, b) => ((a % b) + b) % b;
  if (k === 'scale') { const r = Math.floor(y / 3), u = m(x + (r % 2 ? 2 : 0), 4), v = m(y, 3); return v === 2 && u !== 1 ? shade(c, .62) : v === 0 && u === 1 ? shade(c, 1.45) : c; }
  if (k === 'lamel') { const u = m(x, 4), v = m(y, 5); return v === 4 ? shade(c, .55) : m(x + (Math.floor(y / 5) % 2) * 2, 4) === 3 ? shade(c, .74) : v === 0 ? shade(c, 1.25) : c; }
  if (k === 'cloud') { const u = m(x + (Math.floor(y / 7) % 2) * 5, 10), v = m(y, 7); return v === 3 && u > 1 && u < 7 || v === 2 && (u === 3 || u === 4) || v === 4 && (u === 6 || u === 7) ? T[3] : c; }
  if (k === 'ray') return m(Math.abs(x) + y, 9) === 0 ? T[3] : m(Math.abs(x) + y, 9) === 1 ? shade(c, .8) : c;
  if (k === 'patch') return (m(x, 9) < 4 && m(y, 11) < 5) ? shade(c, .72) : c;
  if (k === 'fur') return m(x * 3 + y * 5, 7) < 2 ? shade(c, .7) : m(x * 3 + y * 5, 7) === 3 ? shade(c, 1.25) : c;
  return c;
}
