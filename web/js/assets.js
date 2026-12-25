// 素材：图和帧表按需加载，换色、描边的结果按帧存着，不重复算。
const ROOT = new URL('../assets/', import.meta.url).href;
const imgs = new Map(), sheets = new Map(), frames = new Map(), MAX = 900;
let changed = () => {};
export const onLoad = f => { changed = f; };
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

// 图：没到就返回 null，到了会叫一声 changed；断网时隔几秒再试
export function image(path) {
  let m = imgs.get(path); if (m && (m.ok || !m.bad || performance.now() - m.bad < 5000)) return m.ok ? m.img : null;
  m = { img: new Image(), ok: false, bad: 0 }; imgs.set(path, m); m.img.onload = () => { m.ok = true; changed(path); }; m.img.onerror = () => { m.bad = performance.now(); }; m.img.src = ROOT + path; return null;
}
// 角色或特效的整套动画：{ img, map }
export function sheet(name) {
  let s = sheets.get(name); if (!s || s.bad && performance.now() - s.bad > 5000) { s = { map: null, bad: 0 }; sheets.set(name, s); const me = s; fetch(ROOT + name + '.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(m => { me.map = m; changed(name); }).catch(() => { me.bad = performance.now(); }); }
  const img = image(name + '.webp'); return s.map && img ? { img, map: s.map } : null;
}
// 取一帧，paint 是换色办法 { key, fn(像素数组) }。返回 { cv, dx, dy }，dx/dy 是相对脚底的偏移
// 换装的 paint 还带 pad（四周留白，给帽子、披风）和 on（在另一个 paint 的结果上再画，描边残影用），fn 另收 { w, h, ox, oy, head, name, anim, i 第几帧 }
export function frame(name, anim, i, paint) {
  const k = `${name}|${anim}|${i}|${paint ? paint.key : ''}`, old = frames.get(k); if (old) { frames.delete(k); frames.set(k, old); return old; }
  const s = sheet(name), pad = paint && paint.pad || 0, hs = pad ? heads() : null; if (!s || pad && !hs) return null;
  let r; if (paint && paint.on) {
    const f = frame(name, anim, i, paint.on); if (!f) return null; const cv = canvas(f.cv.width, f.cv.height), c = cv.getContext('2d'), d = f.cv.getContext('2d').getImageData(0, 0, cv.width, cv.height); paint.fn(d.data); c.putImageData(d, 0, 0); r = { cv, dx: f.dx, dy: f.dy };
  } else {
    const key = s.map[anim] ? anim : s.map.idle ? 'idle' : Object.keys(s.map)[0], an = s.map[key], n = Math.min(i, an.f.length - 1), f = an.f[n], cv = canvas(f[2] + pad * 2, f[3] + pad * 2), c = cv.getContext('2d', paint ? { willReadFrequently: true } : undefined), id = name.split('/')[1], h = hs && hs[id];
    c.drawImage(s.img, f[0], f[1], f[2], f[3], pad, pad, f[2], f[3]); if (paint) { const d = c.getImageData(0, 0, cv.width, cv.height); paint.fn(d.data, { w: cv.width, h: cv.height, ox: pad - f[4], oy: pad - f[5], name: id, anim: key, i: n, head: h ? [...(h[key] || h.idle)[n], ...h.box] : null }); c.putImageData(d, 0, 0); }
    r = { cv, dx: f[4] - pad, dy: f[5] - pad };
  }
  frames.set(k, r); if (frames.size > MAX) frames.delete(frames.keys().next().value); return r;
}
// 每一帧头在哪儿，戴帽子、披甲用
let headMap = null, headAt = -9e9;
export function heads() { if (!headMap && performance.now() - headAt > 5000) { headAt = performance.now(); fetch(ROOT + 'hero/heads.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(m => { headMap = m; changed('heads'); }).catch(() => {}); } return headMap; }
export const count = (name, anim) => { const s = sheet(name); return s && s.map[anim] ? s.map[anim].f.length : 0; };
export const fps = (name, anim) => { const s = sheet(name); return s && s.map[anim] ? s.map[anim].fps || 12 : 12; };

export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), memo = new Map(); export const keep = (k, f) => memo.get(k) || (memo.set(k, f()), memo.get(k));
// 整个涂成一个颜色：描边、残影、闪白
export const flat = col => keep('f' + col, () => { const q = rgb(col); return { key: 'f' + col, fn: p => { for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; } } }; });
// 灰度素材染色，亮处偏白
export const tint = col => keep('t' + col, () => { const q = rgb(col); return { key: 't' + col, fn: p => { for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { const l = Math.min(1, Math.max(p[i], p[i + 1], p[i + 2]) / 235), u = Math.max(0, (l - .72) / .28); for (let j = 0; j < 3; j++) { const v = q[j] * (.34 + .72 * l); p[i + j] = v + (255 - v) * u * .75; } } } }; });
export function hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const a = Math.max(r, g, b), z = Math.min(r, g, b), l = (a + z) / 2, d = a - z; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)), h = a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
export const unhsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
// 在换好装的人身上再涂一层
export const over = (paint, top) => paint && paint.pad ? keep('o' + paint.key + top.key, () => ({ key: paint.key + '>' + top.key, on: paint, fn: top.fn })) : top;
export const mul = (r, g, b) => keep(`m${r},${g},${b}`, () => ({ key: `m${r},${g},${b}`, fn: p => { for (let i = 0; i < p.length; i += 4) { p[i] = Math.min(255, p[i] * r); p[i + 1] = Math.min(255, p[i + 1] * g); p[i + 2] = Math.min(255, p[i + 2] * b); } } }));
