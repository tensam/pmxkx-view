// ============================================================
//  特效配置表。想改招式的样子，只改这个文件，存盘后刷新页面就生效。
//  一边改一边看：打开 /fxlab.html，点招名就放一遍。
// ============================================================
//
//  一招的样子由四层叠出来，后面的盖过前面的，没写的沿用前一层：
//    BASE  所有招的底子
//    KINDS 普通招按武功类别（指、掌、刀、剑……）
//    STYLES 专门的动效（一指乾坤、剑气、飞杖……）
//    ARTS  单独某一招（写编号或招名都行）
//  绝招还会在 KINDS 之上垫一层 ULT，所以没登记的绝招也有大字和蓄势。
//
//  每一项能写什么：
//    color   颜色，写 COLORS 里的名字
//    size    大小倍数，1 是原大
//    shape   打出去的样子：
//              beam 一道光柱   fly 飞出去的东西   slash 在对手身上划一下
//              palm 身前推出掌影   wave 一圈圈声波   spin 转着飞的兵器
//              rush 冲过去带一阵风   self 只在自己身上   none 不画
//    sprite  用哪个素材（assets/fx.webp 里的），可选：
//              sword_qi 剑气  qi_palm 掌影  array_seal 锁链法阵  moon_arc 月牙刀光  dragon_coil 盘龙
//              lotus 莲花  bell_ward 金钟  pill_light 旋光  ink_splash 迸溅  gale_vortex 旋风
//              ascend 光柱  phoenix 火凤  flying_sword 剑轮  frost_shard 冰晶  sword_rain 剑雨  taiji 太极
//              talisman 燃符  tiger_claw 爪痕  star_array 星阵  stone_spike 石刺  tribulation 落雷
//              soul_wisp 魂火  mirror_shatter 碎镜  crane 仙鹤
//    also    再叠一个素材（同样写素材名）
//    hit     打中时用的素材        hitSize 打中效果的大小倍数
//    shots   一次打出几发          spread  几发之间散开多少（0 是一条线）
//    near    true 表示要冲到跟前打，false 是站着隔空打
//    pose    出手姿势：cast 推掌 / weapon 挥兵器 / dash 冲刺
//    charge  蓄势几秒（只有绝招有）；aura 是蓄势时脚下的素材
//    fly     飞到对手身上要几秒     last 打中后效果留几秒
//    sparks  粒子数量              shake 震屏力度 0~1
//    dim     放招时背景压暗多少 0~1
//    mark    打中后留在对手身上的：lock 光环锁住 / bind 锁链缠住 / burn 着火 / blood 血雾，markLast 留几秒
//    title   大字招名，不写就用游戏里报出来的名字；游戏里也没报名字的，只放动效不放大字
//
//  例：想让一指乾坤变成紫色、光柱粗一倍 → 在 ARTS 的 qiankun 里写 color: 'violet', size: 2
//  例：新加一招 → gateway/arts.py 加一行认招，再在 ARTS 加一行配样子；不加也有通用画法

// 颜色：[高光, 主色, 暗色]
export const COLORS = {
  gold:   ['#fff6cf', '#f4c04e', '#a5661b'],
  azure:  ['#eafcff', '#63cdf0', '#1f6fa8'],
  amber:  ['#fff3d8', '#f2a54a', '#9c4a18'],
  fire:   ['#fff0b8', '#ff7a2a', '#b3220f'],
  blood:  ['#ffe3dc', '#e2392f', '#7d0f14'],
  jade:   ['#eaffe9', '#74cf8f', '#26714a'],
  violet: ['#f6e9ff', '#b57be8', '#5b2c94'],
  steel:  ['#ffffff', '#cfdde8', '#61758a'],
  poison: ['#f2ffd0', '#a4cf3a', '#46631a'],
};

export const BASE = {
  color: 'amber', size: 1, shape: 'slash', sprite: 'ink_splash', also: null, hit: 'ink_splash', hitSize: .6,
  shots: 1, spread: .3, near: true, pose: 'weapon', charge: 0, aura: 'ascend', fly: .04, last: .32,
  sparks: 7, shake: .15, dim: 0, mark: null, markLast: 1.6, title: null,
};

// 普通招：按武功类别
export const KINDS = {
  finger: { color: 'azure', shape: 'fly', sprite: 'sword_qi', size: .8, near: false, pose: 'cast', fly: .13 },
  palm:   { color: 'amber', shape: 'palm', sprite: 'qi_palm', size: .75, pose: 'cast' },
  fist:   { color: 'amber', sprite: 'ink_splash', size: .8 },
  claw:   { color: 'steel', sprite: 'tiger_claw', size: .75 },
  leg:    { color: 'steel', sprite: 'moon_arc', size: .8 },
  blade:  { color: 'steel', sprite: 'moon_arc', size: 1.1 },
  sword:  { color: 'azure', sprite: 'moon_arc', size: 1 },
  staff:  { color: 'jade', sprite: 'moon_arc', size: 1.2, shake: .25 },
  spear:  { color: 'steel', sprite: 'sword_qi', size: 1.1 },
  hammer: { color: 'amber', sprite: 'stone_spike', size: .8, shake: .4 },
  axe:    { color: 'steel', sprite: 'moon_arc', size: 1.2, shake: .3 },
  whip:   { color: 'violet', sprite: 'moon_arc', size: 1.2, near: false, fly: .1 },
  wheel:  { color: 'gold', shape: 'spin', size: .8, near: false, pose: 'cast', fly: .2 },
  hook:   { color: 'steel', sprite: 'tiger_claw', size: .75 },
  dart:   { color: 'steel', shape: 'fly', sprite: 'sword_qi', size: .45, shots: 3, near: false, pose: 'cast', fly: .14, sparks: 4 },
  music:  { color: 'jade', shape: 'wave', size: .8, near: false, pose: 'cast', fly: .25, hit: 'soul_wisp' },
  inner:  { color: 'gold', shape: 'palm', sprite: 'pill_light', size: .8, near: false, pose: 'cast', fly: .1 },
  melee:  {},
};

// 绝招的底子：不管哪一类，都蓄势、压暗、变大、火花更多
export const ULT = { charge: .6, dim: .6, size: 1.7, hitSize: 1.3, sparks: 30, shake: .7, last: .55 };

// 专门的动效。gateway/arts.py 里每一招写了用哪个
export const STYLES = {
  lockfinger: { color: 'gold', shape: 'beam', near: false, pose: 'cast', fly: .1, last: .6, charge: .7, aura: 'taiji', hit: 'array_seal', hitSize: 1.4, sparks: 34, shake: .8, mark: 'lock', markLast: 2.4 },
  swordqi:    { color: 'azure', shape: 'fly', sprite: 'sword_qi', near: false, pose: 'cast', fly: .13, shots: 3, spread: .35, aura: 'flying_sword', hit: 'ink_splash' },
  firepalm:   { color: 'fire', shape: 'palm', sprite: 'qi_palm', also: 'phoenix', pose: 'cast', hit: 'phoenix', mark: 'burn', aura: 'talisman' },
  palm:       { color: 'amber', shape: 'palm', sprite: 'qi_palm', pose: 'cast', shots: 3, spread: .5, aura: 'array_seal', hit: 'qi_palm' },
  grapple:    { color: 'violet', shape: 'slash', sprite: 'tiger_claw', pose: 'cast', mark: 'bind', markLast: 2, hit: 'dragon_coil' },
  dual:       { color: 'azure', shape: 'self', sprite: 'taiji', near: false, pose: 'cast', charge: .5, last: .6, aura: 'taiji', shake: .2 },
  lotus:      { color: 'fire', shape: 'self', sprite: 'lotus', also: 'phoenix', near: false, pose: 'cast', last: 1, aura: 'array_seal', shake: .3 },
  bloodblade: { color: 'blood', shape: 'slash', sprite: 'moon_arc', also: 'tiger_claw', size: 1.9, charge: .5, aura: 'soul_wisp', hit: 'ink_splash', mark: 'blood' },
  bloodmist:  { color: 'blood', shape: 'wave', near: false, pose: 'cast', fly: .3, hit: 'soul_wisp', hitSize: 1, mark: 'blood', markLast: 1 },
  music:      { color: 'jade', shape: 'wave', near: false, pose: 'cast', fly: .35, shots: 1, aura: 'crane', hit: 'soul_wisp', mark: 'bind', markLast: 1.6, shake: .2 },
  dash:       { color: 'azure', shape: 'rush', sprite: 'gale_vortex', also: 'crane', pose: 'dash', fly: .1, charge: .45, aura: 'gale_vortex', hit: 'gale_vortex', shake: .4 },
  // 下面这些多半是敌人在用
  threefinger:{ color: 'amber', shape: 'beam', near: false, pose: 'cast', fly: .09, size: 1.2, charge: .5, aura: 'ascend', hit: 'pill_light', hitSize: 1.2, shake: .5 },
  yinyang:    { color: 'violet', shape: 'palm', sprite: 'taiji', also: 'frost_shard', pose: 'cast', aura: 'taiji', hit: 'taiji' },
  frog:       { color: 'poison', shape: 'wave', near: false, pose: 'cast', fly: .2, size: 1.5, aura: 'stone_spike', hit: 'stone_spike', shake: .9 },
  clawstorm:  { color: 'poison', shape: 'slash', sprite: 'tiger_claw', also: 'soul_wisp', shots: 2, spread: .5, pose: 'dash', aura: 'soul_wisp', hit: 'tiger_claw' },
  breeze:     { color: 'jade', shape: 'fly', sprite: 'gale_vortex', near: false, pose: 'cast', fly: .16, shots: 3, spread: .5, size: 1, aura: 'lotus', hit: 'array_seal' },
  shadow:     { color: 'violet', shape: 'rush', sprite: 'gale_vortex', also: 'mirror_shatter', pose: 'dash', charge: .45, aura: 'mirror_shatter', hit: 'ink_splash', shake: .5 },
  reflect:    { color: 'azure', shape: 'palm', sprite: 'mirror_shatter', also: 'star_array', near: false, pose: 'cast', aura: 'star_array', hit: 'mirror_shatter' },
  roar:       { color: 'gold', shape: 'wave', near: false, pose: 'cast', fly: .28, size: 2, aura: 'bell_ward', hit: 'gale_vortex', shake: 1 },
  thunder:    { color: 'azure', shape: 'slash', sprite: 'moon_arc', also: 'tribulation', shots: 2, spread: .6, charge: .45, fly: .05, aura: 'flying_sword', hit: 'tribulation', shake: .8 },
  swordstorm: { color: 'steel', shape: 'fly', sprite: 'sword_qi', also: 'sword_rain', near: false, pose: 'weapon', fly: .12, shots: 5, spread: .7, size: 1.4, aura: 'flying_sword', hit: 'ink_splash' },
  sorrow:     { color: 'violet', shape: 'slash', sprite: 'moon_arc', also: 'soul_wisp', shots: 3, spread: .5, aura: 'lotus', hit: 'soul_wisp', mark: 'bind' },
  rings:      { color: 'gold', shape: 'wave', near: false, pose: 'weapon', fly: .26, size: 1.6, aura: 'taiji', hit: 'array_seal', mark: 'bind', markLast: 1.8 },
  bladestorm: { color: 'steel', shape: 'slash', sprite: 'moon_arc', also: 'gale_vortex', shots: 5, spread: .8, size: 1.6, charge: .45, aura: 'gale_vortex', hit: 'ink_splash', mark: 'blood', markLast: 1, shake: .8 },
  arrows:     { color: 'jade', shape: 'fly', sprite: 'sword_qi', near: false, pose: 'cast', fly: .16, shots: 7, spread: .5, size: .8, aura: 'star_array', hit: 'ink_splash' },
  arrow:      { color: 'jade', shape: 'fly', sprite: 'sword_qi', near: false, pose: 'cast', fly: .15, size: .6, sparks: 5 },
  step:       { color: 'azure', shape: 'self', sprite: 'gale_vortex', also: 'crane', near: false, pose: 'dash', charge: .3, last: .5, aura: 'gale_vortex', shake: .1, dim: .35 },
  flystaff:   { color: 'jade', shape: 'spin', near: false, pose: 'cast', fly: .24, charge: .5, aura: 'dragon_coil', hit: 'ink_splash', hitSize: .9 },
};

// 单独某一招。左边写编号（gateway/arts.py）或招名
export const ARTS = {
  qiankun:  { title: '一指乾坤' },
  jianqi:   { title: '剑气纵横', shots: 5, spread: .6, also: 'sword_rain' },
  liumai:   { shots: 2, spread: .3, size: .85 },
  xiuluo:   { title: '修罗焰' },
  fofa:     { title: '佛法无边', color: 'gold', shots: 5 },
  fen:      { title: '焚心以火', color: 'blood', aura: 'phoenix' },
  honglian: { title: '红莲火' },
  kuangdao: { title: '血祭狂刀' },
  fanchang: { title: '梵唱', color: 'gold' },
  tianma:   { title: '天马行空' },
  feizhang: { title: '飞杖降魔' },
  feizhang_push: { size: .9, sparks: 10, shake: .3 },
  feizhang_fly:  { size: .9, sparks: 10, shake: .3 },
  fugu:     { title: '附骨缠身' },
  hubo:     { title: '双手互搏' },
  // 没写 title 的，大字用游戏里报的名字；网关也没给名字的只放动效，不放大字
  sandie: {}, sandie_next: { size: .9, sparks: 12, shake: .3 }, yinyang: {}, gugu: {}, zhua: {}, fuxue: {}, fenshen: {},
  douzhuan: {}, shihou: {}, changxiao: { color: 'amber' }, meiren: { color: 'blood', aura: 'lotus' }, yingxiong: { color: 'amber' }, sanzhao: { sparks: 12, shake: .3 },
  xunlei: {}, jiushi: { color: 'gold', shots: 6 }, jiushi_na: { color: 'gold', size: 1 }, jiushi_cuo: { color: 'gold', size: 1 }, jiushi_next: { color: 'gold', size: 1 }, jiushi_end: { color: 'gold' },
  dangjian: { color: 'azure' }, yujian: { color: 'azure', also: 'tribulation' }, longjuan: { color: 'poison', also: 'gale_vortex' }, xiangsi: {}, baihong: {}, guangquan: { color: 'azure' }, qinjian: { color: 'jade', aura: 'crane' }, sanhua: { color: 'violet', also: 'lotus' },
  kuaidao: {}, kuaidao_end: { sparks: 16 }, huanying: { color: 'steel' }, ruyi: { color: 'azure' }, luanhuan: { also: 'taiji' }, bianwu: { color: 'blood' },
  liuxing: { size: 1.3 }, liuxing_next: { size: 1, sparks: 12 }, jianlian: {}, qijian: { color: 'jade', shots: 7 }, kuaijian: { color: 'azure', shots: 6 }, miejian: { color: 'blood', shots: 1, size: 1.8 }, tianwai: {}, raozhi: { color: 'jade' },
  kuangfeng: { color: 'jade' }, wuse: {}, yueying: { color: 'azure' }, yangsheng: {}, qishang: {}, lingkong: {}, leiting: { color: 'amber' },
  taohai: { color: 'blood' }, fuxuelan: { color: 'violet' }, jinglei: { color: 'azure' }, jinfeng: { color: 'jade' }, qifeng: { color: 'steel' }, huagong: {}, huagong_next: { color: 'poison' }, danzhong: { color: 'poison' },
  huoqiang: { color: 'poison', size: 1.8 }, huoqiu: { color: 'poison' }, huoxian: { color: 'poison', size: 1 }, lingbo: { also: 'lotus' }, mengyu: {},
  // 天女散花（天羽奇剑）：先是漫天剑花，再聚成一道穿过去；慕容剑法那招同名，是上面的 sanhua。金蛇万道：金色的剑影盘着龙蛇一起扑
  tianyusan: { color: 'azure', shots: 9, spread: 1.1, size: 1.1, aura: 'lotus' }, tianyusan_next: { color: 'azure', shots: 1, spread: 0, size: 2, sparks: 16, shake: .5 },
  wandao: { color: 'gold', also: 'dragon_coil', shots: 7, spread: .9, aura: 'dragon_coil' },
};

// 内功：up 运功 / shield 护体 / breath 调息回气 / end 收功 / heal 治疗
export const INNER = {
  up:     { color: 'gold', sprite: 'dragon_coil', size: 1.5, last: 1.4, sparks: 40, glow: 8 },   // glow：身上留一圈光，几秒
  shield: { color: 'azure', sprite: 'bell_ward', size: 1.4, last: 1.2, sparks: 16, glow: 6 },
  breath: { color: 'jade', sprite: 'pill_light', size: 1.3, last: .9, sparks: 14, glow: 0 },
  end:    { color: 'steel', sprite: 'pill_light', size: .9, last: .6, sparks: 8, glow: 0 },
  heal:   { color: 'jade', sprite: 'pill_light', size: 1.4, last: 1.2, sparks: 18, glow: 0 },
};

// 挨打的反应
export const RESULT = {
  dodge:   { word: '闪', color: 'steel' },
  parry:   { word: '挡', color: 'gold', sprite: 'bell_ward', size: .9, last: .4, sparks: 8 },
  control: { word: '定', color: 'gold', mark: 'bind', markLast: 1.8 },
};

// 特殊效果：中了以后挂在这个人脚下的小牌。名字和显示几秒由网关给（gateway/arts.py 的 EFFECTS）
// rim：身上描一圈光；mark：同上面招式的 mark
export const EFFECTS = {
  poison: { color: 'poison', rim: true }, drain: { color: 'violet', rim: true },
  freeze: { color: 'azure', rim: true }, burn: { color: 'fire', mark: 'burn' }, stun: { color: 'gold' }, wound: { color: 'blood', mark: 'blood' }, crit: { color: 'amber' },
  seal: { color: 'violet', mark: 'lock' }, mute: { color: 'violet' }, stuck: { color: 'gold', mark: 'bind' }, slow: { color: 'jade' }, lost: { color: 'blood' }, held: { color: 'violet', mark: 'bind' },
  daze: { color: 'amber' }, dizzy: { color: 'violet' }, charm: { color: 'violet' }, blind: { color: 'steel' }, disarm: { color: 'steel' },
  recoil: { color: 'amber' }, immune: { color: 'steel' }, chain: { color: 'gold' }, counter: { color: 'gold' },
};
// 自己触发的绝招：名字多久最多写一次（秒），六脉这类几乎每下都触发，写太勤看不清
export const AUTO = { every: 2, big: 1.5, last: 1.3 };

// 节奏：普通招一下多少秒、最快压到多少；绝招打完停多久；排队超过几拍就合并普通招
export const PACE = { normal: .62, fastest: .24, after: .3, queue: 5 };

const has = (t, k) => k != null && Object.prototype.hasOwnProperty.call(t, k) ? t[k] : null;
// 动物出招：一律扑上去抓一下、咬一下，不管游戏里那一招算什么武功，也不出兵器。样子写在 figures.js 的 SPECIES
export const BEAST = { shape: 'slash', near: true, pose: 'weapon', size: .8 };
// 一次出招 → 最终的样子。m 是 combat.move 事件，beast 是出手的动物怎么咬人
export function effectOf(m) {
  if (m.beast) { const e = { ...BASE, ...(m.ult ? ULT : {}), ...BEAST, ...m.beast, title: m.name || null }; if (m.ult) e.size = 1.5; return e; }
  const kind = has(KINDS, m.kind) || KINDS.melee, own = has(ARTS, m.art) || has(ARTS, m.name);
  const e = { ...BASE, ...kind, ...(m.ult ? ULT : {}), ...(has(STYLES, m.style) || {}), ...(own || {}) };
  if (!m.ult) { e.charge = 0; e.dim = 0; }
  e.title ||= m.name || null; return e;
}
// 敌人的大字一律红底白字，不跟招式颜色走，一眼就和我方的黑底分开
export const FOE = { bg: '#8c1016', line: '#ff5a48', streak: '#5c080d', text: '#ffffff', edge: '#2b0306', tag: '#d9251d', tagText: '#fff4d6' };
export const colorsOf = n => COLORS[n] || COLORS.amber;
