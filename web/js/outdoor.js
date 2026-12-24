// 用代码画的室外：街道、城门、山水、洞穴。没有背景图的版本（能单独分发的那种）全靠它。
// 坐标同 build.js 的老画法（高 900），scenes.js 负责缩到 640×360 并减色。全是自己画的，不含别人的图。
import { rng, hash, mix, dark, light, alpha, INK, canvas, vgrad, hgrad, poly, smooth, rect, line, oval, brush, vtext, KAI, TAU, mountains, mist, rock, tree, bambooClump, grass } from './ink.js';
import { styleOf, lattice, lantern, plaque, banner, pillar, brackets, jar, censer, weaponRack } from './build.js';
import { spot } from './scenes.js';

const H = 900, HZ = 606, short = s => (s || '').replace(/[（(].*/, '').slice(0, 7);
const BUILT = new Set(['inn', 'bank', 'pharmacy', 'smith', 'shop', 'wutemple', 'shrine', 'hall', 'hut', 'room', 'bedroom', 'kitchen', 'library', 'stable', 'prison', 'pagoda']);
const CITY = new Set(['street', 'square', 'gate', 'village']);

// ---- 房子和摆设 ----
function roof(c, x, y, w, h, tile, o = {}) {
  const up = o.up ?? 16, rw = w * (o.ridge ?? .74), over = o.over ?? 28, L = x - w / 2 - over, R = x + w / 2 + over, top = y - h;
  const edge = (t, s) => { const k = Math.pow(t, 1.65); return [x + s * (rw / 2 + (w / 2 + over - rw / 2) * (t * .55 + k * .45)), top + h * (1 - Math.pow(1 - t, 1.55)) - (t > .86 ? (t - .86) / .14 * up : 0)]; };
  const side = s => Array.from({ length: 13 }, (_, i) => edge(i / 12, s));
  const l = side(-1), r = side(1);
  const eave = []; for (let i = 0; i <= 16; i++) { const t = i / 16, d = Math.pow(Math.abs(t - .5) * 2, 5); eave.push([R + (L - R) * t, y - d * up]); }
  const path = () => { c.beginPath(); c.moveTo(...l[0]); r.forEach(p => c.lineTo(...p)); eave.forEach(p => c.lineTo(...p)); [...l].reverse().forEach(p => c.lineTo(...p)); c.closePath(); };
  // 檐下阴影
  c.fillStyle = alpha(INK, .34); c.beginPath(); c.moveTo(L + 26, y - 4); c.lineTo(R - 26, y - 4); c.lineTo(R - 44, y + 22); c.lineTo(L + 44, y + 22); c.fill();
  path(); c.fillStyle = vgrad(c, top, y, [dark(tile, .16), tile, light(tile, .12), dark(tile, .12)]); c.fill();
  c.save(); path(); c.clip();
  const n = Math.round((w + over * 2) / 15);
  for (let i = 0; i <= n; i++) {
    const u = i / n * 2 - 1, pts = [];
    for (let k = 0; k <= 7; k++) { const t = k / 7, e = edge(t, 1); pts.push([x + u * (e[0] - x), e[1] + 2]); }
    smooth(c, pts); c.strokeStyle = alpha(dark(tile, .55), .62); c.lineWidth = 4.6; c.stroke();
    c.save(); c.translate(-1.6, 0); smooth(c, pts); c.strokeStyle = alpha(light(tile, .42), .42); c.lineWidth = 1.8; c.stroke(); c.restore();
  }
  for (let k = 1; k < 9; k++) { const e = edge(k / 9, 1); line(c, 2 * x - e[0], e[1], e[0], e[1], alpha(dark(tile, .6), .16), 1.2); }
  if (o.snow) { c.fillStyle = alpha('#f4f8fa', .92); c.fillRect(L, top - 8, R - L, h * .5); const rr = rng(w | 0); for (let i = 0; i < 26; i++) oval(c, L + (R - L) * rr(), top + h * rr.r(.42, .58), rr.r(18, 44), rr.r(6, 14), alpha('#f4f8fa', .92)); }
  c.restore();
  eave.slice().reverse().forEach((p, i, a) => { if (!i) return; const q = a[i - 1]; for (let k = 0; k < 4; k++) { const t = k / 4, px = q[0] + (p[0] - q[0]) * t, py = q[1] + (p[1] - q[1]) * t; oval(c, px, py + 2, 4.3, 4.3, dark(tile, .3), alpha(INK, .5), 1); } });
  smooth(c, eave); c.strokeStyle = alpha(INK, .8); c.lineWidth = 2.4; c.stroke();
  for (const [p, s] of [[l, -1], [r, 1]]) { brush(c, p.map((q, i) => [q[0], q[1] - 3, .7 + .3 * i / 12]), 11, dark(tile, .32)); const e = p[12]; brush(c, [[e[0] - s * 6, e[1], 1], [e[0] + s * 7, e[1] - 7, .8], [e[0] + s * 11, e[1] - 20, .2]], 9, dark(tile, .38)); }
  // 正脊与吻兽
  rect(c, x - rw / 2 - 5, top - 11, rw + 10, 14, dark(tile, .3)); rect(c, x - rw / 2 - 5, top - 11, rw + 10, 3.5, light(tile, .2));
  for (const s of [-1, 1]) { const q = x + s * (rw / 2 + 2); brush(c, [[q, top + 4, 1], [q + s * 5, top - 14, .9], [q - s * 4, top - 27, .6], [q - s * 13, top - 25, .15]], 16, dark(tile, .4)); }
  if (o.orb) { oval(c, x, top - 19, 8, 9, '#c9a24b', alpha(INK, .6), 1.4); oval(c, x, top - 32, 4, 7, '#c9a24b', alpha(INK, .5), 1); }
}
function thatch(c, x, y, w, h, seed) {
  const r = rng(seed), L = x - w / 2 - 24, R = x + w / 2 + 24, g = '#b3935a';
  c.beginPath(); c.moveTo(x - w * .3, y - h); c.quadraticCurveTo(x, y - h - 12, x + w * .3, y - h); c.quadraticCurveTo(R - 26, y - h * .42, R, y + 6); c.quadraticCurveTo(x, y + 16, L, y + 6); c.quadraticCurveTo(L + 26, y - h * .42, x - w * .3, y - h); c.closePath();
  c.fillStyle = vgrad(c, y - h, y, [light(g, .15), g, dark(g, .3)]); c.fill(); c.save(); c.clip();
  for (let i = 0; i < w * .9; i++) { const u = r.r(-1, 1), t = r(), px = x + u * (w * .3 + (w * .5 + 24 - w * .3) * t), py = y - h + h * t; line(c, px, py, px + u * 13, py + r.r(16, 32), alpha(r.chance(.5) ? dark(g, .45) : light(g, .3), .42), r.r(1, 2.2)); }
  c.restore(); for (let i = 0; i <= 44; i++) { const px = L + (R - L) * i / 44; line(c, px, y + 8 + Math.sin(i / 44 * Math.PI) * 5, px + r.r(-2, 2), y + 17 + r.r(0, 8), dark(g, .3), 2.4); }
}
function house(c, o) {
  const S = styleOf(o.style), { x, y, w } = o, k = o.kind || 'home', r = rng(o.seed || hash(o.name || k)), g = o.glow || [], lit = o.lit || [];
  const grand = ['wutemple', 'shrine', 'hall', 'bank', 'pagoda'].includes(k), snow = /^snow/.test(o.style), hut = k === 'hut' || (k === 'home' && ['sea', 'mountain'].includes(o.style) && r.chance(.6));
  const plinth = grand ? 30 : 12, fh = hut ? 142 : grand ? 172 : 156, floors = o.floors || (k === 'inn' ? 2 : 1), wallC = k === 'wutemple' ? '#a8443a' : S.wall, tile = k === 'wutemple' && o.style !== 'imperial' ? '#3d5a5e' : S.tile;
  // 台基
  rect(c, x - w / 2 - 12, y - plinth, w + 24, plinth, vgrad(c, y - plinth, y, ['#c3c6ba', '#92988f']), alpha(INK, .55), 1.6);
  for (let i = 0; i < w / 46; i++) line(c, x - w / 2 + i * 46 + (i % 2) * 8, y - plinth + 3, x - w / 2 + i * 46 + (i % 2) * 8, y - 2, alpha(INK, .22), 1.2);
  if (grand) { for (let i = 0; i < 4; i++) rect(c, x - 74 - i * 7, y - plinth + i * 9, 148 + i * 14, 10, light('#a9aea3', .22 - i * .07), alpha(INK, .4), 1.1); }
  let by = y - plinth, fw = w;
  for (let f = 0; f < floors; f++) {
    const top = by - fh * (f ? .82 : 1), h = by - top, bays = Math.max(3, Math.round(fw / 92)) | 1, bw = fw / bays;
    rect(c, x - fw / 2, top, fw, h, vgrad(c, top, by, [dark(wallC, .2), wallC, wallC, dark(wallC, .1)]), alpha(INK, .5), 1.8);
    for (let i = 0; i < 7; i++) oval(c, x + r.r(-.46, .46) * fw, by - r.r(4, 34), r.r(18, 50), r.r(5, 14), alpha(dark(wallC, .5), .07));
    if (o.style === 'dali' && !f) rect(c, x - fw / 2, by - 36, fw, 30, alpha('#3c6fa0', .5));
    for (let i = 0; i < bays; i++) {
      const bx = x - fw / 2 + i * bw, mid = i === (bays - 1) / 2, wx = bx + bw * .14, ww = bw * .72;
      if (mid && !f) {
        const dw = Math.min(bw * .9, 96), dh = h * .83, dx = x - dw / 2, dy = by - dh;
        if (o.open !== false && k !== 'home') {   // 开着的门：能看见里面的暖光
          rect(c, dx, dy, dw, dh, vgrad(c, dy, by, ['#2b2a2a', '#4a382b', '#6d5036']), dark(S.wood, .3), 5); lit.push([dx, dy, dw, dh, .5]); inside(c, k, x, by, dw, dh, S);
          for (const s of [-1, 1]) { const px = s < 0 ? dx : dx + dw; poly(c, [[px, dy], [px + s * 25, dy + 7], [px + s * 25, by + 3], [px, by]], S.door, alpha(INK, .6), 1.6); lattice(c, Math.min(px + s * 5, px + s * 21), dy + 18, 16, dh * .46, S.door); }
        } else { for (const s of [0, 1]) { const px = dx + s * dw / 2; rect(c, px, dy, dw / 2, dh, S.door, dark(S.wood, .4), 2.6); if (k === 'home') lattice(c, px + 7, dy + 11, dw / 2 - 14, dh * .5, S.door, '#e6dcc0', 0); oval(c, x + (s ? 9 : -9), dy + dh * .62, 4, 4, '#c9a24b', INK, 1); } if (k === 'home') lit.push([dx + 7, dy + 11, dw - 14, dh * .5, .55]); }
      } else if (k === 'smith' && !f && i < bays / 2) {   // 敞棚炉火
        rect(c, bx + 6, top + 26, bw - 12, h - 26, vgrad(c, top, by, ['#241f1f', '#4a2b20'])); const fx = bx + bw / 2;
        poly(c, [[fx - 27, by], [fx - 21, by - 60], [fx + 21, by - 60], [fx + 27, by]], '#6b5a50', INK, 1.6); oval(c, fx, by - 30, 15, 12, '#ff9a3c'); oval(c, fx, by - 28, 9, 7, '#ffe08a'); g.push({ x: fx, y: by - 30, r: 130, c: '#ff7e2e', always: 1 });
      } else if (!hut || i % 2 === 0) {
        const wh = h * (f ? .5 : .42), wy = top + h * .24; lattice(c, wx, wy, ww, wh, S.wood, '#ece2c8', (o.seed || 0) % 3); lit.push([wx, wy, ww, wh, .75]);
        if (!f && !hut) rect(c, wx, wy + wh + 8, ww, by - wy - wh - 16, alpha(S.door, .72), dark(S.wood, .3), 1.8);
      }
    }
    if (!hut) for (let i = 0; i <= bays; i++) pillar(c, x - fw / 2 + i * bw, top, by, grand ? 15 : 10, S.pillar);
    if (f && floors > 1) { const ry = by - 4; for (let i = 0; i <= fw / 17; i++) line(c, x - fw / 2 + i * 17, ry - 32, x - fw / 2 + i * 17, ry, dark(S.pillar, .1), 3); line(c, x - fw / 2 - 9, ry - 32, x + fw / 2 + 9, ry - 32, S.pillar, 6); line(c, x - fw / 2 - 9, ry - 2, x + fw / 2 + 9, ry - 2, S.pillar, 6); }
    if (!hut) brackets(c, x, top + 1, fw, S.trim);
    const last = f === floors - 1, rh = hut ? 96 : last ? (grand ? 118 : 88) : 38;
    if (o.style === 'desert' && !grand) { rect(c, x - fw / 2 - 15, top - 30, fw + 30, 36, vgrad(c, top - 30, top + 6, [light(S.wall, .15), dark(S.wall, .12)]), alpha(INK, .55), 1.8); for (let i = 0; i < fw / 40; i++) oval(c, x - fw / 2 + 20 + i * 40, top + 3, 5, 5, dark(S.wood, .1), INK, 1); }
    else if (hut) thatch(c, x, top + 6, fw, rh, o.seed || 3);
    else {
      if (o.style === 'jiangnan' && last && !grand) for (const s of [-1, 1]) {   // 马头墙
        const px = x + s * (fw / 2 + 5); for (let i = 0; i < 3; i++) { const hh = 34 + i * 25, ww = 21, qx = px + s * (2 - i) * 2; rect(c, qx - ww / 2, top - hh + 12, ww, hh, S.wall, alpha(INK, .4), 1.2); }
        rect(c, px - 18, top - 78, 36, 9, dark(tile, .25)); brush(c, [[px - s * 13, top - 78], [px + s * 13, top - 81], [px + s * 25, top - 93]], 7, dark(tile, .35));
      }
      roof(c, x, top + 8, fw + (last ? 0 : 12), rh, tile, { ridge: last ? .8 : .97, up: grand ? 25 : 16, snow, orb: k === 'wutemple' || k === 'shrine' });
      if (last && k === 'wutemple') { const u = top - rh * .78; rect(c, x - fw * .3, u - 36, fw * .6, 46, S.pillar, INK, 1.4); brackets(c, x, u - 40, fw * .6, S.trim); roof(c, x, u - 33, fw * .6, 80, tile, { up: 22, orb: 1, snow }); }
    }
    by = top; fw *= .88;
  }
  // 用途标记
  const top1 = y - plinth - fh, name = o.name ? o.name.replace(/[（(].*/, '') : '';
  if (name) plaque(c, x, top1 + (grand ? 42 : 36), name, name.length > 4 ? 21 : 26, k === 'wutemple' ? { bg: '#1f3f73', fg: '#f2dc96' } : {});
  const sx = x + w / 2 - 34, hang = (s, col) => banner(c, sx + 26, top1 + 34, s, col);
  if (k === 'inn') { hang(/茶/.test(name) ? '茶' : '酒', '#b23b2b'); for (const s of [-1, 1]) lantern(c, x + s * Math.min(w * .3, 96), top1 + 54, 17, g); for (let i = 0; i < 3; i++) jar(c, x - w / 2 + 30 + i * 30, y - plinth + 2, 17, r); }
  else if (k === 'bank') { hang('錢', '#2f5f68'); for (const s of [-1, 1]) lion(c, x + s * 112, y + 2, s); }
  else if (k === 'pharmacy') { hang('藥', '#4b7a4e'); oval(c, x - w / 2 + 26, top1 + 68, 13, 16, '#c79a3a', INK, 1.4); oval(c, x - w / 2 + 26, top1 + 48, 8, 9, '#c79a3a', INK, 1.4); }
  else if (k === 'smith') hang('鐵', '#54443c'); else if (k === 'shop') hang(/布|绸|衣|裁/.test(name) ? '布' : /书/.test(name) ? '書' : '貨', r.pick(['#8a5a2f', '#3f6f73', '#7a3f56']));
  else if (k === 'wutemple' || k === 'shrine') { for (const s of [-1, 1]) lantern(c, x + s * 92, top1 + 58, 17, g); censer(c, x, y + 34, 1, g); }
  else if (k === 'hall') for (const s of [-1, 1]) lantern(c, x + s * 74, top1 + 56, 15, g);
  else if (r.chance(.4) && !hut) lantern(c, x - 62, top1 + 52, 12, g);
  if (snow) for (let i = 0; i < 9; i++) oval(c, x + r.r(-.55, .55) * w, y + r.r(-2, 6), r.r(22, 52), r.r(5, 10), '#f2f6f8');
  return { x, y };
}
function inside(c, k, x, by, w, h, S) {
  const y = by - 4;
  if (k === 'wutemple' || k === 'shrine') { oval(c, x, y - 82, 13, 15, '#c9a24b'); poly(c, [[x - 27, y - 30], [x - 17, y - 72], [x + 17, y - 72], [x + 27, y - 30]], '#c08a34', INK, 1.2); rect(c, x - 34, y - 30, 68, 26, '#8c2f28', INK, 1.2); for (const s of [-24, 24]) { line(c, x + s, y - 30, x + s, y - 46, '#f0e3c0', 3); oval(c, x + s, y - 50, 2.6, 5, '#ffcf6e'); } }
  else if (k === 'inn') { rect(c, x - 30, y - 34, 60, 30, '#7a5238', INK, 1.2); for (const s of [-17, 0, 17]) oval(c, x + s, y - 41, 6, 8, '#3d5a5e', INK, 1); }
  else if (k === 'bank') { rect(c, x - 34, y - 46, 68, 42, '#5b3b2b', INK, 1.2); for (let i = -3; i <= 3; i++) line(c, x + i * 9, y - 92, x + i * 9, y - 46, '#8a6a3c', 2.6); }
  else if (k === 'pharmacy') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rect(c, x - 32 + j * 16, y - 100 + i * 16, 14, 14, '#8a6242', INK, 1); 
  else { rect(c, x - 26, y - 38, 52, 6, '#7a5238'); line(c, x - 21, y - 32, x - 21, y - 4, '#5c3d2a', 4); line(c, x + 21, y - 32, x + 21, y - 4, '#5c3d2a', 4); oval(c, x, y - 45, 6, 7, '#5a8a90', INK, 1); }
}
function lion(c, x, y, s = 1, col = '#a8ada2') {
  rect(c, x - 21, y - 30, 42, 30, vgrad(c, y - 30, y, [light(col, .2), dark(col, .2)]), alpha(INK, .6), 1.5);
  c.save(); c.translate(x, y - 30); c.scale(-s, 1); c.fillStyle = hgrad(c, -20, 20, [light(col, .25), dark(col, .15)]); c.strokeStyle = alpha(INK, .65); c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(-17, 0); c.quadraticCurveTo(-23, -30, -5, -42); c.lineTo(13, -34); c.lineTo(14, 0); c.fill(); c.stroke();
  oval(c, 5, -51, 17, 16, light(col, .12), alpha(INK, .65), 1.6); for (let i = 0; i < 7; i++) { const a = 1.7 + i * .5; oval(c, 3 + Math.cos(a) * 16, -51 + Math.sin(a) * 15, 5, 5, dark(col, .08), alpha(INK, .45), 1.1); }
  oval(c, 10, -54, 2.4, 2.8, INK); oval(c, 19, -48, 5, 4, dark(col, .2)); line(c, 11, -42, 20, -43, INK, 1.8); c.restore();
}
function paifang(c, x, y, w, name, style) {   // 牌坊
  const S = styleOf(style), h = 268, xs = [-w / 2, -w * .24, w * .24, w / 2];
  for (const p of xs) { rect(c, x + p - 19, y - 24, 38, 26, '#a7aca0', alpha(INK, .6), 1.5); pillar(c, x + p, y - h + (Math.abs(p) > w * .3 ? 54 : 0), y - 22, 20, S.pillar); }
  rect(c, x - w * .24, y - h + 28, w * .48, 24, S.trim, INK, 1.4); rect(c, x - w * .24, y - h + 78, w * .48, 18, S.pillar, INK, 1.4); if (name) plaque(c, x, y - h + 64, name.slice(0, 6), 27, { bg: '#1f3f73', fg: '#f2dc96' });
  for (const s of [-1, 1]) { rect(c, x + s * w * .37 - w * .13, y - h + 88, w * .26, 18, S.trim, INK, 1.4); roof(c, x + s * w * .37, y - h + 78, w * .25, 44, S.tile, { over: 15, up: 13 }); }
  roof(c, x, y - h + 26, w * .52, 66, S.tile, { up: 22, orb: 1 });
}
function citygate(c, x, y, w, name, style, glow, lit, seed = 1) {
  const S = styleOf(style), H = 250, r = rng(seed), brick = style === 'imperial' ? '#a3564a' : style === 'desert' ? '#c69c65' : '#8b9189';
  c.fillStyle = vgrad(c, y - H, y, [light(brick, .14), brick, dark(brick, .22)]); poly(c, [[x - w / 2, y], [x - w / 2 + 20, y - H], [x + w / 2 - 20, y - H], [x + w / 2, y]], c.fillStyle, alpha(INK, .7), 2);
  for (let j = 0; j < H / 17; j++) for (let i = 0; i < w / 38; i++) if (r.chance(.62)) rect(c, x - w / 2 + 24 + i * 38 + (j % 2) * 18, y - H + j * 17, 36, 15, alpha(r.chance(.5) ? dark(brick, .4) : light(brick, .3), r.r(.06, .22)));
  for (let i = 0; i < w / 44; i++) rect(c, x - w / 2 + 16 + i * 44, y - H - 30, 28, 32, vgrad(c, y - H - 30, y - H, [light(brick, .2), brick]), alpha(INK, .6), 1.5);
  const aw = 74, ah = 158; c.beginPath(); c.moveTo(x - aw, y); c.lineTo(x - aw, y - ah + aw); c.arc(x, y - ah + aw, aw, Math.PI, 0); c.lineTo(x + aw, y); c.closePath(); c.fillStyle = vgrad(c, y - ah, y, ['#20262a', '#46504e', '#8c9184']); c.fill(); c.strokeStyle = light(brick, .3); c.lineWidth = 12; c.stroke(); c.strokeStyle = alpha(INK, .7); c.lineWidth = 2; c.stroke();
  for (const s of [-1, 1]) { poly(c, [[x + s * aw, y], [x + s * aw, y - ah + aw - 10], [x + s * (aw - 32), y - ah + aw], [x + s * (aw - 32), y - 7]], '#8c2f28', INK, 1.8); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) oval(c, x + s * (aw - 9 - j * 14), y - 22 - i * 17, 3, 3.4, '#c9a24b'); }
  if (name) plaque(c, x, y - ah - 24, name.replace(/[（(].*/, ''), 31, { bg: '#1f3f73', fg: '#f2dc96' });
  const ty = y - H - 22, tw = w * .52; rect(c, x - tw / 2, ty - 98, tw, 98, S.pillar, INK, 1.8); const n = 7; for (let i = 0; i < n; i++) { const bx = x - tw / 2 + i * tw / n; lattice(c, bx + 7, ty - 74, tw / n - 14, 50, S.wood, '#ece2c8', 1); lit.push([bx + 7, ty - 74, tw / n - 14, 50, .7]); } for (let i = 0; i <= n; i++) pillar(c, x - tw / 2 + i * tw / n, ty - 98, ty, 10, S.pillar);
  brackets(c, x, ty - 97, tw, S.trim); roof(c, x, ty - 88, tw, 100, S.tile, { up: 26, orb: 1, snow: /^snow/.test(style) }); for (const s of [-1, 1]) lantern(c, x + s * (aw + 40), y - ah + 32, 19, glow);
}
function pagoda(c, x, y, h, style, lit, n = 7) {
  const S = styleOf(style); let w = h * .3, by = y; const fh = h / (n + 1.4);
  rect(c, x - w * .72, y - 16, w * 1.44, 16, '#a7aca0', alpha(INK, .6), 1.6);
  by -= 16; for (let i = 0; i < n; i++) { rect(c, x - w / 2, by - fh, w, fh, hgrad(c, x - w / 2, x + w / 2, [dark(S.wall, .28), S.wall, dark(S.wall, .34)]), alpha(INK, .6), 1.5); const dw = w * .24; c.fillStyle = '#2f2a28'; c.beginPath(); c.moveTo(x - dw / 2, by - 3); c.lineTo(x - dw / 2, by - fh * .5); c.arc(x, by - fh * .5, dw / 2, Math.PI, 0); c.lineTo(x + dw / 2, by - 3); c.fill(); lit.push([x - dw / 2, by - fh * .72, dw, fh * .66, .7]); for (const s of [-.48, 0.48]) pillar(c, x + s * w, by - fh, by, 6, S.pillar); roof(c, x, by - fh + 7, w * 1.02, fh * .44, S.tile, { over: w * .15, up: 11, ridge: .86 }); by -= fh; w *= .9; }
  for (let i = 0; i < 6; i++) oval(c, x, by - 20 - i * 9, 10 - i * 1.3, 4, '#c9a24b', INK, 1.1); line(c, x, by - 6, x, by - 86, '#b08a3c', 4); oval(c, x, by - 88, 5, 7, '#e0bd62', INK, 1);
}
function pavilion(c, x, y, w, style, name, glow) {
  const S = styleOf(style); rect(c, x - w / 2 - 14, y - 22, w + 28, 22, vgrad(c, y - 22, y, ['#c0c4b8', '#8f958c']), alpha(INK, .6), 1.6); for (const p of [-.46, -.16, .16, .46]) pillar(c, x + p * w, y - 194, y - 20, 14, S.pillar);
  for (const s of [-1, 1]) { const a = x + s * w * .17, b = x + s * w * .46; line(c, a, y - 62, b, y - 62, S.pillar, 7); for (let i = 0; i < 6; i++) line(c, a + (b - a) * i / 5, y - 62, a + (b - a) * i / 5, y - 24, S.pillar, 3.4); }
  brackets(c, x, y - 196, w * .96, S.trim); const sn = /^snow/.test(style); roof(c, x, y - 187, w, 104, S.tile, { ridge: .1, up: 34, orb: 1, over: 36, snow: sn }); if (name) plaque(c, x, y - 164, name, 25); lantern(c, x - w * .3, y - 142, 14, glow);
}
function wall(c, x0, x1, y, h, style, o = {}) {   // 院墙，瓦顶
  const S = styleOf(style); rect(c, x0, y - h, x1 - x0, h, vgrad(c, y - h, y, [dark(S.wall, .16), S.wall, dark(S.wall, .14)]), alpha(INK, .45), 1.6); rect(c, x0, y - 24, x1 - x0, 24, '#9aa096');
  if (o.windows) for (let x = x0 + 110; x < x1 - 60; x += 210) { c.save(); c.beginPath(); c.arc(x, y - h * .54, 35, 0, TAU); c.fillStyle = '#5f8a78'; c.fill(); c.clip(); for (let i = -36; i < 40; i += 14) { line(c, x + i, y - h, x + i + 10, y, dark(S.wood, .2), 2.4); line(c, x + i + 10, y - h, x + i, y, dark(S.wood, .2), 2.4); } c.restore(); oval(c, x, y - h * .54, 35, 35, null, dark(S.tile, .1), 6); }
  rect(c, x0 - 4, y - h - 13, x1 - x0 + 8, 17, S.tile, alpha(INK, .5), 1.2); for (let x = x0; x < x1; x += 13) { line(c, x, y - h - 12, x, y - h + 3, dark(S.tile, .4), 2.4); oval(c, x + 6, y - h + 4, 4, 4, dark(S.tile, .3)); } rect(c, x0 - 4, y - h - 21, x1 - x0 + 8, 9, dark(S.tile, .3));
}
function stall(c, x, y, seed, glow) {   // 路边摊
  const r = rng(seed), col = r.pick(['#b5533c', '#3f7a80', '#b98b34', '#5e7f4d']); for (const s of [-54, 54]) line(c, x + s, y, x + s, y - 132, '#6d4c36', 6); rect(c, x - 60, y - 48, 120, 46, '#8a6242', INK, 1.6); for (let i = 0; i < 5; i++) line(c, x - 60 + i * 30, y - 46, x - 60 + i * 30, y - 3, alpha(INK, .3), 1.4);
  for (let i = 0; i < 9; i++) oval(c, x - 48 + i * 12, y - 53 - (i % 2) * 4, 7, 6, r.pick(['#c8583c', '#d9a441', '#7a9a55', '#e8dcc0']), alpha(INK, .6), 1.1);
  for (let i = 0; i < 6; i++) poly(c, [[x - 66 + i * 22, y - 144], [x - 44 + i * 22, y - 144], [x - 48 + i * 24.6, y - 108], [x - 74 + i * 24.6, y - 108]], i % 2 ? '#eee4cc' : col, alpha(INK, .45), 1.3); if (r.chance(.6)) lantern(c, x + 62, y - 92, 11, glow);
}
function cart(c, x, y) { for (const s of [-34, 34]) { oval(c, x + s, y - 25, 25, 25, null, '#5c4030', 6); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; line(c, x + s - Math.cos(a) * 22, y - 25 - Math.sin(a) * 22, x + s + Math.cos(a) * 22, y - 25 + Math.sin(a) * 22, '#6d4c36', 3); } } rect(c, x - 74, y - 66, 148, 26, '#8a6242', INK, 1.6); line(c, x + 74, y - 52, x + 126, y - 38, '#6d4c36', 6); for (let i = 0; i < 4; i++) oval(c, x - 48 + i * 32, y - 78, 21, 15, i % 2 ? '#cbb78a' : '#bda673', alpha(INK, .5), 1.3); }
function well(c, x, y) { for (const s of [-1, 1]) line(c, x + s * 43, y - 6, x + s * 30, y - 112, '#6d4c36', 7); line(c, x - 40, y - 100, x + 40, y - 100, '#6d4c36', 9); line(c, x, y - 98, x, y - 48, '#c9b98c', 2.4); oval(c, x, y - 36, 46, 15, '#2d3a40', INK, 1.8); c.fillStyle = hgrad(c, x - 46, x + 46, ['#7f867f', '#b9beb2', '#767d77']); c.beginPath(); c.moveTo(x - 46, y - 36); c.lineTo(x - 46, y - 6); c.quadraticCurveTo(x, y + 13, x + 46, y - 6); c.lineTo(x + 46, y - 36); c.quadraticCurveTo(x, y - 14, x - 46, y - 36); c.fill(); c.strokeStyle = alpha(INK, .6); c.stroke(); }
function boat(c, x, y, s = 1, sail) { c.save(); c.translate(x, y); c.scale(s, s); if (sail) { line(c, 12, -30, 12, -290, '#6d4c36', 8); c.fillStyle = hgrad(c, -90, 130, ['#d8c496', '#efe3bf', '#c9b281']); c.beginPath(); c.moveTo(-86, -276); c.lineTo(112, -262); c.quadraticCurveTo(132, -150, 104, -64); c.lineTo(-92, -70); c.quadraticCurveTo(-72, -170, -86, -276); c.fill(); c.strokeStyle = alpha(INK, .6); c.lineWidth = 1.6; c.stroke(); for (let i = 1; i < 5; i++) line(c, -82, -276 + i * 42, 118, -262 + i * 41, '#7a5a3c', 3); }
  c.fillStyle = '#b3935a'; c.beginPath(); c.moveTo(-98, -34); c.quadraticCurveTo(-88, -108, -12, -108); c.quadraticCurveTo(66, -108, 76, -34); c.fill(); c.strokeStyle = alpha(INK, .6); c.stroke(); for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(-92 + i * 20, -34); c.quadraticCurveTo(-84 + i * 18, -100, -30 + i * 6, -107); c.strokeStyle = alpha(dark('#b3935a', .5), .4); c.lineWidth = 1.6; c.stroke(); } c.fillStyle = '#3a2f2a'; c.beginPath(); c.ellipse(74, -34, 17, 42, .1, Math.PI, 0); c.fill();
  c.fillStyle = vgrad(c, -40, 16, ['#8a6242', '#523727']); c.beginPath(); c.moveTo(-210, -56); c.quadraticCurveTo(-150, -34, 0, -34); c.quadraticCurveTo(150, -34, 214, -62); c.quadraticCurveTo(170, 16, 104, 16); c.lineTo(-110, 16); c.quadraticCurveTo(-172, 12, -210, -56); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); for (const k of [-18, -2]) { c.beginPath(); c.moveTo(-184, k - 14); c.quadraticCurveTo(0, k + 4, 188, k - 16); c.strokeStyle = alpha(INK, .35); c.lineWidth = 1.6; c.stroke(); } c.restore(); }

// ---- 地面、远山 ----
function paving(c, W, S, r, kind) {
  const [a, b] = S.ground; c.fillStyle = vgrad(c, HZ, H, [dark(a, .12), a, b, dark(b, .22)]); c.fillRect(0, HZ, W, H - HZ);
  const rows = 9; let y = HZ;
  for (let j = 0; j < rows; j++) {
    const h = 12 + j * 5.6, y1 = y + h, sz = 62 + j * 24, cx = W / 2, off = (j % 2) * .5;
    line(c, 0, y1, W, y1, alpha(INK, .2), 1.2 + j * .1);
    for (let i = -Math.ceil(W / sz); i < W / sz; i++) {
      const u = (i + off) * sz, x0 = cx + u, x1 = cx + u * 1.1; if (x0 < -80 || x0 > W + 80) continue;
      if (r.chance(.34)) poly(c, [[x0, y + 1], [x0 + sz, y + 1], [x0 + sz * 1.05 + u * .05, y1], [x1, y1]], alpha(r.chance(.5) ? dark(a, .5) : light(a, .5), r.r(.05, .17)));
      line(c, x0, y, x1, y1, alpha(INK, .17), 1.2);
      if (r.chance(.12)) grass(c, x1, y1, 8, r, '#6f8d5a');
    }
    y = y1;
  }
  if (kind === 'wet') for (let i = 0; i < 9; i++) oval(c, r() * W, r.r(HZ + 60, H - 30), r.r(40, 120), r.r(5, 13), alpha('#d7e6ea', .25));
}
function earth(c, W, pal, r, path, tuft = '#6d9560') {
  c.fillStyle = vgrad(c, HZ, H, [mix(pal[0], '#dfe6da', .22), pal[0], pal[1], dark(pal[1], .22)]); c.fillRect(0, HZ, W, H - HZ);
  for (let i = 0; i < 70; i++) { const y = HZ + 8 + Math.pow(r(), 1.3) * (H - HZ), s = (y - HZ) / 200 + .25; oval(c, r() * W, y, r.r(50, 170) * s, r.r(4, 14) * s, alpha(r.chance(.5) ? dark(pal[1], .35) : light(pal[0], .35), r.r(.06, .17))); }
  if (path) {
    const g = path === 1 ? '#bba57c' : path; c.beginPath(); c.moveTo(-10, 716);
    for (let x = 0; x < W + 60; x += 60) c.lineTo(x, 716 + Math.sin(x / 170) * 8 + r.r(-3, 3)); c.lineTo(W + 10, 850); for (let x = W; x > -60; x -= 60) c.lineTo(x, 846 + Math.sin(x / 210 + 1) * 9 + r.r(-4, 4)); c.closePath();
    c.fillStyle = vgrad(c, 700, 850, [light(g, .12), g, dark(g, .18)]); c.fill();
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r.r(728, 838); oval(c, x, y, r.r(2, 9), r.r(1, 3), alpha(r.chance(.6) ? dark(g, .4) : light(g, .4), .4)); }
    for (let x = 0; x < W; x += 13) { if (r.chance(.6)) grass(c, x, 720 + r.r(-3, 6), r.r(9, 19), r, tuft); if (r.chance(.4)) grass(c, x, 850 + r.r(-3, 8), r.r(12, 24), r, tuft); }
  }
  for (let i = 0; i < W / 26; i++) { const y = HZ + 10 + r() * (path ? 90 : 260); grass(c, r() * W, y, 8 + (y - HZ) * .08, r, tuft); }
}
function water(c, W, y0, y1, col, r) {
  c.fillStyle = vgrad(c, y0, y1, [light(col, .45), light(col, .1), col, dark(col, .25)]); c.fillRect(0, y0, W, y1 - y0);
  for (let i = 0; i < W / 9; i++) { const t = r(), y = y0 + 6 + t * (y1 - y0 - 8), w = r.r(16, 60) * (.4 + t * 1.6), x = r() * W; c.strokeStyle = alpha(r.chance(.55) ? '#eef6f2' : dark(col, .4), r.r(.12, .42)); c.lineWidth = 1 + t * 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 4 - t * 4, x + w, y); c.stroke(); }
}
function reeds(c, x, y, n, r) { for (let i = 0; i < n; i++) { const px = x + r.r(-60, 60), h = r.r(50, 130), l = r.r(-18, 18); brush(c, [[px, y, .8], [px + l * .4, y - h * .5, .7], [px + l, y - h, .2]], 4, r.pick(['#7f9a54', '#94a860', '#647f48'])); if (r.chance(.35)) oval(c, px + l, y - h, 4, 13, '#8a5a38', null, 0, l / 90); } }
function flowers(c, x, y, w, r, cols = ['#d9566a', '#f0c24d', '#f3ece0', '#a472b8']) { for (let i = 0; i < w / 7; i++) { const px = x + r() * w, py = y + r.r(-14, 8), k = r.pick(cols); line(c, px, py, px, py - 13, '#5c8450', 1.6); for (let j = 0; j < 5; j++) oval(c, px + Math.cos(j * 1.26) * 4, py - 15 + Math.sin(j * 1.26) * 3.4, 3.2, 2.7, k); oval(c, px, py - 15, 1.8, 1.8, '#f4d060'); } }
const PAL = { green: [['#3f7f8c', '#6fa39a', '#b9cdb6'], ['#2f6f78', '#5f9a86', '#a9c4a0'], ['#7a5f48', '#6d9470', '#96b487']], snow: [['#dfe9ef', '#a9bfcc', '#dde6ea'], ['#eef4f7', '#8fa9ba', '#cfdbe2'], ['#f4f8fa', '#7c97a8', '#d6e0e6']], sand: [['#c99a63', '#dcbb86', '#ecd9b0'], ['#b9834f', '#d1a86c', '#e8cf9e'], ['#a87444', '#c89c60', '#e2c48f']] };
function far(W, room, scale, r) {
  const cv = canvas(W * scale, H * scale), c = cv.getContext('2d'); c.scale(scale, scale);
  const st = room.style, pal = st === 'desert' || room.type === 'desert' ? PAL.sand : /^snow/.test(st) || room.type === 'snowfield' ? PAL.snow : PAL.green, t = room.type, sd = hash(room.area || 'x');
  const high = ['mountain', 'cliff', 'steps', 'waterfall', 'pagoda'].includes(t) ? 1.35 : CITY.has(t) ? .62 : ['sea', 'beach', 'dock', 'lake', 'river', 'boat'].includes(t) ? .55 : .95;
  mountains(c, W, HZ + 12, 330 * high, sd + 1, pal[0]); mist(c, W, HZ - 90, 90, '#eef2ea', .62);
  mountains(c, W, HZ + 14, 210 * high, sd + room.id % 7 + 9, pal[1]); mist(c, W, HZ - 30, 62, '#eef2ea', .72);
  if (!CITY.has(t) && st !== 'sea') { mountains(c, W, HZ + 16, 108 * high, sd + room.id % 11 + 23, pal[2]); if (st !== 'desert' && !/^snow/.test(st)) for (let i = 0; i < W / 48; i++) { const x = r() * W, y = HZ + 8 - r() * 46 * high; oval(c, x, y, r.r(14, 36), r.r(9, 20), alpha(r.pick(['#56876c', '#6d9a6a', '#44786a']), .72)); } }
  else if (CITY.has(t)) { const S = styleOf(st); for (let x = 20; x < W; x += r.r(100, 190)) { const w = r.r(80, 150), h = r.r(26, 62); c.globalAlpha = .55; rect(c, x - w / 2, HZ - h, w, h + 10, light(S.wall, .1)); roof(c, x, HZ - h, w, 34, light(S.tile, .22), { over: 9, up: 6 }); c.globalAlpha = 1; } mist(c, W, HZ - 8, 38, '#eef2ea', .55); }
  return cv;
}

// ---- 各种地方 ----
const homeKinds = ['home', 'home', 'home', 'shop', 'room'];
function streetScene(k) {
  const { c, W, room, r, S, glow, lit, back } = k, snow = /^snow/.test(room.style), narrow = /巷|胡同|弄/.test(room.name);
  paving(c, W, S, r, null);
  const xs = [W * .105, W * .3, W * .5, W * .7, W * .895], slot = Array(5).fill(null), idx = { w: 0, nw: 1, n: 2, ne: 3, e: 4 };
  for (const e of back) { let i = idx[spot(e.dir).key] ?? 2; if (e.indoor || BUILT.has(e.type)) { if (slot[i]) i = slot.findIndex(v => !v); if (i >= 0) slot[i] = e; } else if (i === 2 || i === 1 || i === 3) slot[i] = { lane: e }; }
  for (const e of k.sides) if (e.indoor || BUILT.has(e.type)) { const i = spot(e.dir).key === 'w' ? 0 : 4; slot[i] ||= e; }
  slot.forEach((e, i) => {
    const x = xs[i], y = HZ + 26, sd = room.id * 7 + i;
    if (e && !e.lane) { house(c, { x, y, w: 330, kind: BUILT.has(e.type) ? e.type : 'room', style: room.style, name: short(e.name), seed: sd, glow, lit }); k.door[e.dir] = x; return; }
    if (e && e.lane) { for (let j = 0; j < 3; j++) tree(c, x + (j - 1) * 74, HZ + 8, 150 + r.r(0, 60), sd + j, room.style === 'jiangnan' ? 'willow' : snow ? 'bare' : 'broad'); paifang(c, x, HZ + 40, 280, short(e.lane.name), room.style); k.door[e.lane.dir] = x; return; }
    if (!narrow && r.chance(.16)) { wall(c, x - 180, x + 180, HZ + 14, 128, room.style, { windows: 1 }); tree(c, x + r.r(-60, 60), HZ + 14, 330, sd, snow ? 'bare' : r.pick(['broad', 'willow', 'blossom'])); return; }
    house(c, { x, y: HZ + r.r(16, 24), w: r.r(290, 350), kind: r.pick(homeKinds), style: room.style, name: '', seed: sd, floors: r.chance(.32) ? 2 : 1, open: false, glow, lit });
  });
  for (const x of [W * .2, W * .4, W * .6, W * .8]) { const d = r(); if (d < .26 && !snow) tree(c, x, HZ + 34, r.r(230, 300), room.id + x | 0, room.style === 'jiangnan' ? 'willow' : 'broad'); else if (d < .5) stall(c, x, HZ + 62, room.id + x | 0, glow); else if (d < .6) cart(c, x, HZ + 58); else if (d < .68) well(c, x, HZ + 56); else if (d < .86) { rect(c, x - 4, HZ - 128, 8, 172, '#5c4030', INK, 1); line(c, x, HZ - 122, x + 32, HZ - 122, '#5c4030', 5); lantern(c, x + 30, HZ - 88, 16, glow); } }
}
function squareScene(k) {
  const { c, W, room, r, S, glow, lit, back, sides, text } = k, snow = /^snow/.test(room.style); paving(c, W, S, r);
  const xs = [W * .1, W * .28, W * .72, W * .9]; const doors = [...back, ...sides].filter(e => e.indoor || BUILT.has(e.type));
  const pos = { nw: 1, ne: 2, w: 0, e: 3, n: 1 }, used = {};
  for (const e of doors) { let i = pos[spot(e.dir).key] ?? 0; while (used[i] && i < 4) i++; if (i < 4) used[i] = e; }
  xs.forEach((x, i) => { const e = used[i]; house(c, { x, y: HZ + 18, w: 300, kind: e ? (BUILT.has(e.type) ? e.type : 'room') : 'home', style: room.style, name: e ? short(e.name) : '', seed: room.id + i, floors: !e && i % 3 ? 2 : 1, open: !!e, glow, lit }); if (e) k.door[e.dir] = x; });
  const n = back.find(e => spot(e.dir).key === 'n'); paifang(c, W / 2, HZ + 38, 330, short(n ? n.name : room.name), room.style); if (n) k.door[n.dir] ??= W / 2;
  if (/槐|榕|樟|大树|古树|柏/.test(text)) { tree(c, W * .39, HZ + 66, 470, room.id, 'broad', '#4f8258'); poly(c, [[W * .39 - 84, HZ + 78], [W * .39 - 74, HZ + 52], [W * .39 + 74, HZ + 52], [W * .39 + 84, HZ + 78]], '#a9aea3', INK, 1.6); } else if (!snow) tree(c, W * .39, HZ + 40, 300, room.id, room.style === 'jiangnan' ? 'willow' : 'broad');
  stall(c, W * .19, HZ + 78, room.id, glow); stall(c, W * .81, HZ + 74, room.id + 3, glow); if (/井/.test(text)) well(c, W * .62, HZ + 74); else for (const s of [-1, 1]) lion(c, W / 2 + s * 210, HZ + 62, s);
}
function gateScene(k) {
  const { c, W, room, r, S, glow, lit } = k; paving(c, W, S, r); const x = W / 2;
  const br = room.style === 'imperial' ? '#a3564a' : room.style === 'desert' ? '#c69c65' : '#8b9189';
  for (const s of [-1, 1]) { const x0 = s < 0 ? -10 : x + 250, w = x - 240; rect(c, x0, HZ - 186, w, 214, vgrad(c, HZ - 186, HZ + 28, [light(br, .1), br, dark(br, .25)]), alpha(INK, .6), 2); for (let j = 0; j < 12; j++) for (let i = 0; i < w / 40; i++) if (r.chance(.5)) rect(c, x0 + i * 40 + (j % 2) * 18, HZ - 182 + j * 17.4, 37, 15, alpha(r.chance(.5) ? dark(br, .4) : light(br, .3), r.r(.05, .2))); for (let i = 0; i < w / 46; i++) rect(c, x0 + i * 46 + 6, HZ - 214, 30, 30, light(br, .08), alpha(INK, .6), 1.4); for (let i = 0; i < 3; i++) { const fx = x0 + w * (i + .5) / 3; line(c, fx, HZ - 214, fx, HZ - 340, '#5c4030', 5); poly(c, [[fx, HZ - 338], [fx + 74, HZ - 322], [fx + 60, HZ - 304], [fx + 76, HZ - 282], [fx, HZ - 286]], '#b23b2b', alpha(INK, .5), 1.3); } }
  citygate(c, x, HZ + 32, 520, short(room.name), room.style, glow, lit, room.id);
  for (const e of k.back) k.door[e.dir] = x; stall(c, W * .16, HZ + 82, room.id, glow); cart(c, W * .82, HZ + 82); for (const s of [-1, 1]) lion(c, x + s * 300, HZ + 58, s);
}
const treeFor = (st, r) => /^snow/.test(st) ? r.pick(['pine', 'bare', 'pine']) : st === 'jiangnan' ? r.pick(['willow', 'broad', 'broad']) : st === 'desert' ? 'bare' : st === 'temple' || st === 'mountain' ? r.pick(['pine', 'pine', 'broad']) : r.pick(['broad', 'broad', 'pine']);
const groundPal = st => /^snow/.test(st) ? ['#e8eef0', '#c5d2d9'] : st === 'desert' ? ['#e0c48c', '#c39c60'] : st === 'sea' ? ['#dccb9e', '#bda878'] : ['#a3b386', '#7f9468'];
function wild(k) {
  const { c, W, room, r, glow, lit, text } = k, t = room.type, st = room.style, snow = /^snow/.test(st) || t === 'snowfield', pal = groundPal(snow ? 'snow' : t === 'desert' ? 'desert' : st), tf = snow ? '#a9b8b4' : st === 'desert' ? '#a89a58' : '#6d9560', id = room.id;
  const trees = (n, h0, h1, kind, y0 = 0, y1 = 44) => { const a = Array.from({ length: n }, (_, i) => [(i + r.r(.15, .85)) / n * W, HZ + r.r(y0, y1), r.r(h0, h1)]).sort((a, b) => a[1] - b[1]); const mid = ['pavilion', 'pagoda', 'courtyard', 'garden', 'stable', 'steps'].includes(t) ? 330 : 0; a.forEach(([x0, y, h], i) => { const d = x0 - W / 2, x = Math.abs(d) < mid ? W / 2 + (d < 0 ? -1 : 1) * (mid + Math.abs(d) * .5) : x0; tree(c, x, y, h, id * 3 + i, kind || (snow ? treeFor('snow', r) : treeFor(st, r))); }); };
  if (['lake', 'river', 'dock', 'beach', 'boat', 'bridge'].includes(t)) {
    const sea = st === 'sea' || t === 'beach' || /海/.test(text), wc = sea ? '#3f8f9f' : '#5c9c9c'; water(c, W, HZ - 26, H, wc, r);
    if (t !== 'boat') {
      if (t === 'bridge') {
        const L = -20, R = W + 20, top = x => 742 - Math.cos((x - W / 2) / (W * .5) * 1.35) * 92 + 40, pts = [], S = k.S; for (let x = L; x <= R; x += 30) pts.push([x, top(x)]);
        const iron = /索|铁|吊/.test(room.name); if (!iron) { for (const q of [.3, .5, .7]) { const x = W * q; c.fillStyle = alpha(dark(wc, .5), .5); oval(c, x, 868, 90, 16, alpha(dark(wc, .55), .45)); } }
        smooth(c, [...pts, [R, H], [L, H]], true); c.save(); c.clip(); c.fillStyle = iron ? '#7a5a3e' : vgrad(c, 640, H, ['#c9ccc0', '#a3a89c', '#7f867e']); c.fillRect(L, 600, R - L, 320);
        for (let x = L; x < R; x += iron ? 24 : 58) line(c, x, 600, x + (x - W / 2) * .03, H, alpha(INK, .28), 1.6);
        if (iron) for (let x = L; x < R; x += 24) rect(c, x, 600, 20, 300, alpha(r.chance(.5) ? '#5c4030' : '#94704c', .3)); c.restore();
        smooth(c, pts); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
        for (let x = 30; x < W; x += 104) { const y = top(x); rect(c, x - 9, y - 76, 18, 80, iron ? '#5c4030' : '#b4b8ac', alpha(INK, .7), 1.6); if (!iron) oval(c, x, y - 82, 10, 11, '#c3c7ba', alpha(INK, .7), 1.5); const y2 = top(x + 104); for (const d of [58, 28]) line(c, x, y - d, x + 104, y2 - d, iron ? '#4a4f52' : '#a4a99d', iron ? 4 : 10); }
        for (let i = 0; i < 2; i++) boat(c, W * (.18 + i * .62), HZ + 24, .42, i);
      } else {
        const g = t === 'beach' ? ['#e6d4a4', '#c9b07c'] : pal; c.beginPath(); c.moveTo(-5, 706); for (let x = 0; x < W + 70; x += 70) c.lineTo(x, 704 + Math.sin(x / 130 + id) * 11); c.lineTo(W + 5, H); c.lineTo(-5, H); c.closePath(); c.fillStyle = vgrad(c, 700, H, [light(g[0], .1), g[0], g[1]]); c.fill(); c.strokeStyle = alpha('#f4f8f2', .8); c.lineWidth = 5; c.stroke();
        for (let i = 0; i < 60; i++) oval(c, r() * W, r.r(730, 890), r.r(3, 26), r.r(1, 5), alpha(dark(g[1], .3), .16));
        if (t === 'dock') { for (const x of [W * .3, W * .68]) { for (let i = 0; i < 5; i++) rect(c, x - 58 + i * 26, 640, 12, 100, '#5c4030', INK, 1); rect(c, x - 70, 664, 142, 26, '#94704c', INK, 1.6); for (let i = 0; i < 6; i++) line(c, x - 70 + i * 24, 664, x - 70 + i * 24, 690, INK, 1); } boat(c, W * .5, 668, .95, 1); boat(c, W * .86, 640, .6); for (let i = 0; i < 4; i++) jar(c, W * .13 + i * 40, 742, 20, r); }
        else { if (t === 'beach') for (let i = 0; i < 6; i++) rock(c, r() * W, r.r(712, 742), r.r(60, 150), r.r(34, 84), id + i); else { for (let i = 0; i < 6; i++) reeds(c, r() * W, r.r(712, 726), 12, r); boat(c, W * r.r(.3, .7), HZ + 40, .55); trees(3, 260, 350, st === 'jiangnan' ? 'willow' : null, 110, 124); if (t === 'lake') for (let i = 0; i < 16; i++) { const x = r() * W, y = r.r(HZ + 26, 690); oval(c, x, y, 26, 7, '#5f9a68', alpha(INK, .3), 1); if (r.chance(.4)) for (let j = -2; j <= 2; j++) oval(c, x + j * 5, y - 9, 4, 9, '#e8a0ae', null, 0, j * .35); } }
          for (let x = 0; x < W; x += 22) if (r.chance(.5)) grass(c, x, r.r(712, 884), 18, r, tf); }
      }
    } else { const d = c; boat(d, W * .16, HZ + 26, .4, 1); boat(d, W * .84, HZ + 12, .34, 1); d.fillStyle = vgrad(d, 690, H, ['#a57c54', '#7a5638']); d.beginPath(); d.moveTo(-10, 716); d.quadraticCurveTo(W / 2, 672, W + 10, 716); d.lineTo(W + 10, H); d.lineTo(-10, H); d.fill(); d.strokeStyle = INK; d.lineWidth = 3; d.stroke(); for (let i = 0; i < 9; i++) line(d, 0, 726 + i * 20, W, 726 + i * 20, alpha(INK, .28), 1.8); line(d, W * .5, 700, W * .5, 60, '#6d4c36', 20); const sail = (x0, w, y0, h, n) => { const top = i => y0 + h * i / n, wid = i => w * (.72 + .28 * Math.sin((i / n) * 2.2 + .5)); for (let i = 0; i < n; i++) { const a = top(i), b = top(i + 1), w0 = wid(i), w1 = wid(i + 1); poly(d, [[x0 - w0 * .3, a + 16], [x0 + w0 * .7, a - 18], [x0 + w1 * .7, b - 18], [x0 - w1 * .3, b + 16]], hgrad(d, x0 - w * .3, x0 + w * .7, ['#c79a62', '#ead6a6', '#d3ab70']), alpha(INK, .45), 1.4); } for (let i = 0; i <= n; i++) line(d, x0 - wid(i) * .3 - 12, top(i) + 18, x0 + wid(i) * .7 + 12, top(i) - 20, '#6d4c36', 6); }; sail(W * .5, 520, 96, 440, 7); line(d, W * .5 - 150, 560, W * .16, 720, alpha(INK, .5), 2.4); line(d, W * .5 + 370, 520, W * .92, 716, alpha(INK, .5), 2.4); for (let x = 40; x < W; x += 120) { rect(d, x - 6, 652, 12, 60, '#6d4c36', INK, 1.2); line(d, x, 660, x + 120, 660, '#8a6242', 8); } }
    return;
  }
  if (t === 'desert') { earth(c, W, pal, r, 0, tf); for (let i = 0; i < 6; i++) { const y = HZ + 20 + i * 36; c.beginPath(); c.moveTo(0, y + 26); c.quadraticCurveTo(W * r.r(.2, .4), y - r.r(8, 32), W * r.r(.5, .6), y + 14); c.quadraticCurveTo(W * .8, y + 34, W, y); c.lineTo(W, y + 44); c.lineTo(0, y + 44); c.fillStyle = alpha(i % 2 ? '#d8b679' : '#caa264', .6); c.fill(); } for (let i = 0; i < 5; i++) rock(c, r() * W, HZ + r.r(24, 80), r.r(60, 170), r.r(40, 130), id + i, ['#cf9f68', '#a8744a', '#8a5c3c']); trees(2, 160, 220, 'bare'); return; }
  if (t === 'cave') return cave(k);
  const path = t === 'steps' ? 0 : snow ? '#dbe4e8' : t === 'field' ? '#b49a6c' : 1; earth(c, W, pal, r, path, tf);
  if (t === 'bamboo') { for (let i = 0; i < 9; i++) bambooClump(c, (i + .5) / 9 * W + r.r(-40, 40), HZ + r.r(0, 14), r.r(420, 560), id + i, 5, '#7fae78'); mist(c, W, HZ - 20, 120, '#e6efe0', .42); for (let i = 0; i < 6; i++) bambooClump(c, (i + r.r(.1, .9)) / 6 * W, HZ + r.r(50, 84), r.r(520, 700), id * 5 + i, 6); }
  else if (t === 'forest') { trees(11, 270, 390, null, 0, 14); mist(c, W, HZ - 30, 110, '#dfe9dd', .42); trees(6, 400, 560, null, 50, 92); }
  else if (t === 'plum') { trees(5, 260, 330, 'blossom', 0, 20); trees(4, 330, 430, 'blossom', 56, 90); for (let i = 0; i < 150; i++) oval(c, r() * W, r.r(HZ + 40, H), 3.4, 2, alpha('#eba9b4', .8), null, 0, r() * 3); }
  else if (t === 'cliff' || t === 'mountain' || t === 'steps' || t === 'waterfall') {
    const rp = snow ? ['#e9eff2', '#9fb0ba', '#7a8c97'] : undefined;
    for (let i = 0; i < 5; i++) rock(c, (i + r()) / 5 * W, HZ + r.r(12, 40), r.r(230, 420), r.r(160, 330), id + i, rp); mist(c, W, HZ - 12, 60, '#eef2ea', .38); trees(5, 220, 340, snow ? 'pine' : null, 20, 60);
    if (t === 'waterfall') { const x = W * .56; rock(c, x - 190, HZ + 40, 330, 470, id + 8, rp); rock(c, x + 200, HZ + 44, 340, 430, id + 9, rp); c.fillStyle = hgrad(c, x - 66, x + 66, ['#a8c8cc', '#f4fafa', '#d5e8ea', '#ffffff', '#a8c8cc']); c.beginPath(); c.moveTo(x - 44, HZ - 420); c.lineTo(x + 40, HZ - 420); c.quadraticCurveTo(x + 58, HZ - 180, x + 74, HZ + 56); c.lineTo(x - 78, HZ + 56); c.quadraticCurveTo(x - 58, HZ - 180, x - 44, HZ - 420); c.fill(); for (let i = 0; i < 40; i++) { const u = r.r(-.9, .9); line(c, x + u * 40, HZ - 410 + r() * 200, x + u * 62, HZ - 80 + r() * 120, alpha(r.chance(.5) ? '#ffffff' : '#7fb0b8', .5), r.r(1, 4)); } oval(c, x, HZ + 66, 230, 30, '#74aeb2'); mist(c, W, HZ + 40, 46, '#f6fbfb', .55); }
    if (t === 'steps') { const x = W / 2; for (let i = 0; i < 17; i++) { const y = HZ - 150 + i * 18 + i * i * .28, w = 190 + i * 19; rect(c, x - w / 2, y, w, 19 + i * .6, vgrad(c, y, y + 19, ['#cfd1c4', '#8f958b']), alpha(INK, .5), 1.4); } }
    if (t === 'cliff') { for (const [d, col] of [[0, '#5f6d68'], [26, '#8fa39c'], [54, '#c4d2ca']]) { c.fillStyle = col; c.beginPath(); c.moveTo(W + 2, 640 + d * .5); c.lineTo(W - 210 + d, 700 + d * .4); c.lineTo(W - 168 + d, 762); c.lineTo(W - 236 + d, 824); c.lineTo(W - 190 + d, H + 2); c.lineTo(W + 2, H + 2); c.fill(); } mist(c, W, H, 70, '#eef2ea', .3); for (let i = 0; i < 4; i++) rock(c, W - 236 + i * 14, 716 + i * 56, 90, 54, id + i, rp); tree(c, W * .8, HZ + 90, 330, id, 'pine'); }
    if (/门|关|寨/.test(room.name)) paifang(c, W / 2, HZ + 44, 340, short(room.name), st);
  }
  else if (t === 'tomb') { trees(5, 260, 360, r.chance(.5) ? 'bare' : 'pine'); for (let i = 0; i < 5; i++) { const x = (i + .5) / 5 * W + r.r(-30, 30), y = HZ + r.r(30, 72); oval(c, x + 60, y - 10, 76, 48, dark(pal[1], .08), alpha(INK, .4), 1.6); poly(c, [[x - 34, y + 16], [x - 34, y - 78], [x, y - 100], [x + 34, y - 78], [x + 34, y + 16]], hgrad(c, x - 34, x + 34, ['#a9aea3', '#7f857c']), INK, 2); vtext(c, '之墓', x, y - 50, 20, '#30383a'); } }
  else if (t === 'snowfield') { trees(6, 240, 380, null); for (let i = 0; i < 8; i++) oval(c, r() * W, r.r(HZ + 20, 700), r.r(120, 300), r.r(12, 30), alpha('#f7fafb', .85)); }
  else if (t === 'field') { for (let j = 0; j < 7; j++) { const y = HZ + 10 + j * 15; for (let x = (j % 2) * 9; x < W; x += 17) line(c, x, y, x + 4 + r.r(-3, 5), y - 15 - j * 1.6, r.pick(['#c0a84a', '#a4a84e', '#d2b95e']), 2.4); } trees(3, 220, 300); if (r.chance(.6)) house(c, { x: W * .78, y: HZ + 12, w: 240, kind: 'hut', style: st, seed: id, glow, lit, open: false }); }
  else if (t === 'village' || t === 'courtyard' || t === 'garden' || t === 'pavilion' || t === 'pagoda' || t === 'stable') {
    if (t === 'village') { [.13, .37, .66, .9].forEach((q, i) => { const e = k.back[i]; house(c, { x: q * W, y: HZ + 24, w: 260, kind: 'hut', style: st, seed: id + i, name: e && e.indoor ? short(e.name) : '', open: !!(e && e.indoor), glow, lit }); if (e) k.door[e.dir] = q * W; }); trees(3, 260, 330, null, 30, 50); well(c, W * .52, HZ + 76); }
    else {
      wall(c, -10, W + 10, HZ + 12, 150, st, { windows: t === 'garden' }); const n = k.back.find(e => e.indoor) || k.back[0];
      if (t === 'pavilion') pavilion(c, W / 2, HZ + 60, 360, st, short(room.name), glow); else if (t === 'pagoda') pagoda(c, W / 2, HZ + 46, 560, st, lit); else if (n && n.indoor) { house(c, { x: W / 2, y: HZ + 30, w: 460, kind: BUILT.has(n.type) ? n.type : 'hall', style: st, name: short(n.name), seed: id, glow, lit }); k.door[n.dir] = W / 2; } else { const x = W / 2; c.beginPath(); c.arc(x, HZ - 66, 78, 0, TAU); c.fillStyle = '#c9d8bf'; c.fill(); c.strokeStyle = '#8b9189'; c.lineWidth = 13; c.stroke(); bambooClump(c, x, HZ + 6, 120, id, 2); if (n) k.door[n.dir] = x; }
      trees(t === 'garden' ? 4 : 3, 260, 370, t === 'garden' ? r.pick(['blossom', 'willow', 'broad']) : null, 24, 60); if (t === 'garden') { rock(c, W * .27, HZ + 80, 210, 170, id); flowers(c, W * .56, HZ + 90, 300, r); flowers(c, W * .06, HZ + 86, 240, r); } else { for (const x of [.24, .76]) { if (/武|练|操/.test(text)) weaponRack(c, x * W, HZ + 74); else jar(c, x * W, HZ + 74, 32, r); } }
      if (t === 'stable') { for (let i = 0; i < 3; i++) { const x = W * (.2 + i * .3); thatch(c, x, HZ - 90, 260, 70, id + i); for (const s of [-110, 110]) line(c, x + s, HZ - 90, x + s, HZ + 36, '#5c4030', 10); rect(c, x - 90, HZ + 4, 180, 30, '#7a5638', INK, 1.6); } }
    }
  } else { trees(5, 260, 390, null, 0, 48); if (r.chance(.4)) rock(c, r.r(.2, .8) * W, HZ + 56, 170, 100, id, snow ? ['#eef3f5', '#a3b3bc', '#81929c'] : undefined); if (r.chance(.3) && !snow) flowers(c, r.r(.1, .7) * W, HZ + 82, 260, r); if (r.chance(.22)) pavilion(c, W * r.pick([.24, .78]), HZ + 44, 220, st, '', glow); }
}
function cave(k) {
  const { c, W, r, room, glow } = k; k.sealed = true; c.fillStyle = vgrad(c, 0, H, ['#2c3638', '#4b5856', '#6d736a', '#4e524c']); c.fillRect(0, 0, W, H);
  oval(c, W * .5, 470, W * .3, 230, alpha('#93a39a', .35)); for (let i = 0; i < 9; i++) rock(c, (i + r()) / 9 * W, HZ + r.r(6, 46), r.r(200, 380), r.r(180, 420), room.id + i, ['#7d8c86', '#55645f', '#3f4a47']);
  c.fillStyle = vgrad(c, HZ, H, ['#5f665f', '#7f8479', '#565b54']); c.fillRect(0, HZ + 30, W, H); for (let i = 0; i < 60; i++) oval(c, r() * W, r.r(HZ + 40, H), r.r(10, 90), r.r(2, 9), alpha(r.chance(.5) ? '#30383a' : '#a9aea3', .2));
  for (let i = 0; i < W / 44; i++) { const x = i * 44 + r.r(-14, 14), h = r.r(50, 240), w = r.r(24, 58); poly(c, [[x - w, -5], [x + w, -5], [x + r.r(-4, 4), h]], hgrad(c, x - w, x + w, ['#5a6764', '#35403f']), alpha(INK, .6), 1.6); }
  for (const x of [W * .24, W * .76]) { line(c, x, HZ - 60, x + 12, HZ - 126, '#5c4030', 9); for (let i = 0; i < 4; i++) oval(c, x + 12 + r.r(-5, 5), HZ - 138 - i * 9, 11 - i * 2, 14 - i * 2, ['#ff7a2c', '#ffa640', '#ffd26a', '#fff0b0'][i]); glow.push({ x: x + 12, y: HZ - 142, r: 280, c: '#ff9a44', always: 1, flick: 1 }); }
}

// 天：按时段涂一层，再放日月和几缕云
const SKY = { day: ['#7fb0c8', '#b9d6d6', '#e9eede'], dawn: ['#7f8fb4', '#d9b3b0', '#f4dcc0'], dusk: ['#5b5a8c', '#c9797a', '#f2b878'], night: ['#0f1430', '#1d2a50', '#3b4a70'] };
function sky(c, W, phase, r) {
  const s = SKY[phase] || SKY.day; c.fillStyle = vgrad(c, 0, HZ + 20, s); c.fillRect(0, 0, W, HZ + 24);
  if (phase === 'night') { for (let i = 0; i < 110; i++) oval(c, r() * W, r() * HZ * .8, r.r(1.2, 2.6), r.r(1.2, 2.6), alpha('#f4efd8', r.r(.3, .95))); oval(c, W * .74, 150, 46, 46, '#f3ecd0'); oval(c, W * .74 + 18, 140, 40, 40, s[0]); }
  else { if (phase !== 'day') oval(c, W * (phase === 'dusk' ? .24 : .78), HZ - 150, 52, 52, phase === 'dusk' ? '#ffcf8a' : '#fff0d0'); for (let i = 0; i < 7; i++) { const x = r() * W, y = r.r(50, 300); for (let j = 0; j < 4; j++) oval(c, x + j * 44 - 66, y + r.r(-7, 7), r.r(40, 90), r.r(7, 17), alpha('#ffffff', phase === 'day' ? .38 : .22)); } }
}
// 背后的天和远山单独画：夜里要按月光压暗，天本身已经是夜色，不能再压一遍
export function behind(c, W, room, phase) { sky(c, W, phase, rng(room.id + 9)); return far(W, room, .5, rng(room.id + 3)); }
// 近处的地面、房子和树。k 由 scenes.js 备好；宽度用 k.W
export function outdoor(k) {
  const { c, W, room, r } = k, t = room.type; if (t === 'cave') return cave(k);
  if (t === 'street') streetScene(k); else if (t === 'square') squareScene(k); else if (t === 'gate') gateScene(k);
  else if (BUILT.has(t) && t !== 'stable' && t !== 'pagoda') {   // 算室外、名字却是一座房子
    paving(c, W, k.S, r); wall(c, -10, W + 10, HZ + 12, 150, room.style); house(c, { x: W / 2, y: HZ + 34, w: 520, kind: t, style: room.style, name: short(room.name), seed: room.id, glow: k.glow, lit: k.lit });
    for (const s of [-1, 1]) tree(c, W / 2 + s * 480, HZ + 40, 340, room.id + s, treeFor(room.style, r)); for (const e of k.back) k.door[e.dir] = W / 2;
  } else wild(k);
}
