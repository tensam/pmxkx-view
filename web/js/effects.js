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
//    vfx     绝招换用特效库里的一招（vfx.js 的 LIB：chains 金链 curse 缚咒 flame 烈焰 blast 爆炸 quake 震波
//              thunder 落雷 rain 万剑 crescent 月牙剑气 bolt 指劲 palm 螺旋掌 glaive 暗影刃 gale 旋风）。只有绝招生效，写 null 用老画法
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
//    title   大字招名，写了就一定用它
//    name    网关没给名字时用的招名；连它也没有，就按兵器写“无名剑招”这样的字。绝招一定有字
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
  color: 'amber', size: 1, vfx: null, shape: 'slash', sprite: 'ink_splash', also: null, hit: 'ink_splash', hitSize: .6,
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

// 没登记专门样子的绝招，按类别用特效库里哪一招
export const ULTKIND = { finger: 'bolt', palm: 'palm', fist: 'quake', inner: 'palm', claw: 'glaive', hook: 'glaive', sword: 'crescent', blade: 'crescent', spear: 'bolt', staff: 'quake', hammer: 'quake', axe: 'quake' };

// 专门的动效。gateway/arts.py 里每一招写了用哪个
export const STYLES = {
  lockfinger: { vfx: 'chains', color: 'gold', shape: 'beam', near: false, pose: 'cast', fly: .1, last: .6, charge: .7, aura: 'taiji', hit: 'array_seal', hitSize: 1.4, sparks: 34, shake: .8, mark: 'lock', markLast: 2.4 },
  swordqi:    { vfx: 'crescent', color: 'azure', shape: 'fly', sprite: 'sword_qi', near: false, pose: 'cast', fly: .13, shots: 3, spread: .35, aura: 'flying_sword', hit: 'ink_splash' },
  firepalm:   { vfx: 'flame', color: 'fire', shape: 'palm', sprite: 'qi_palm', also: 'phoenix', pose: 'cast', hit: 'phoenix', mark: 'burn', aura: 'talisman' },
  palm:       { vfx: 'palm', color: 'amber', shape: 'palm', sprite: 'qi_palm', pose: 'cast', shots: 3, spread: .5, aura: 'array_seal', hit: 'qi_palm' },
  grapple:    { vfx: 'curse', color: 'violet', shape: 'slash', sprite: 'tiger_claw', pose: 'cast', mark: 'bind', markLast: 2, hit: 'dragon_coil' },
  dual:       { vfx: null, color: 'azure', shape: 'self', sprite: 'taiji', near: false, pose: 'cast', charge: .5, last: .6, aura: 'taiji', shake: .2 },
  lotus:      { vfx: 'blast', color: 'fire', shape: 'self', sprite: 'lotus', also: 'phoenix', near: false, pose: 'cast', last: 1, aura: 'array_seal', shake: .3 },
  bloodblade: { vfx: 'crescent', color: 'blood', shape: 'slash', sprite: 'moon_arc', also: 'tiger_claw', size: 1.9, charge: .5, aura: 'soul_wisp', hit: 'ink_splash', mark: 'blood' },
  bloodmist:  { vfx: 'curse', color: 'blood', shape: 'wave', near: false, pose: 'cast', fly: .3, hit: 'soul_wisp', hitSize: 1, mark: 'blood', markLast: 1 },
  music:      { vfx: null, color: 'jade', shape: 'wave', near: false, pose: 'cast', fly: .35, shots: 1, aura: 'crane', hit: 'soul_wisp', mark: 'bind', markLast: 1.6, shake: .2 },
  dash:       { vfx: 'gale', color: 'azure', shape: 'rush', sprite: 'gale_vortex', also: 'crane', pose: 'dash', fly: .1, charge: .45, aura: 'gale_vortex', hit: 'gale_vortex', shake: .4 },
  // 下面这些多半是敌人在用
  threefinger:{ vfx: 'bolt', color: 'amber', shape: 'beam', near: false, pose: 'cast', fly: .09, size: 1.2, charge: .5, aura: 'ascend', hit: 'pill_light', hitSize: 1.2, shake: .5 },
  yinyang:    { vfx: 'palm', color: 'violet', shape: 'palm', sprite: 'taiji', also: 'frost_shard', pose: 'cast', aura: 'taiji', hit: 'taiji' },
  frog:       { vfx: 'quake', color: 'poison', shape: 'wave', near: false, pose: 'cast', fly: .2, size: 1.5, aura: 'stone_spike', hit: 'stone_spike', shake: .9 },
  clawstorm:  { vfx: 'glaive', color: 'poison', shape: 'slash', sprite: 'tiger_claw', also: 'soul_wisp', shots: 2, spread: .5, pose: 'dash', aura: 'soul_wisp', hit: 'tiger_claw' },
  breeze:     { vfx: 'gale', color: 'jade', shape: 'fly', sprite: 'gale_vortex', near: false, pose: 'cast', fly: .16, shots: 3, spread: .5, size: 1, aura: 'lotus', hit: 'array_seal' },
  shadow:     { vfx: 'glaive', color: 'violet', shape: 'rush', sprite: 'gale_vortex', also: 'mirror_shatter', pose: 'dash', charge: .45, aura: 'mirror_shatter', hit: 'ink_splash', shake: .5 },
  reflect:    { vfx: null, color: 'azure', shape: 'palm', sprite: 'mirror_shatter', also: 'star_array', near: false, pose: 'cast', aura: 'star_array', hit: 'mirror_shatter' },
  roar:       { vfx: 'quake', color: 'gold', shape: 'wave', near: false, pose: 'cast', fly: .28, size: 2, aura: 'bell_ward', hit: 'gale_vortex', shake: 1 },
  thunder:    { vfx: 'thunder', color: 'azure', shape: 'slash', sprite: 'moon_arc', also: 'tribulation', shots: 2, spread: .6, charge: .45, fly: .05, aura: 'flying_sword', hit: 'tribulation', shake: .8 },
  swordstorm: { vfx: 'rain', color: 'steel', shape: 'fly', sprite: 'sword_qi', also: 'sword_rain', near: false, pose: 'weapon', fly: .12, shots: 5, spread: .7, size: 1.4, aura: 'flying_sword', hit: 'ink_splash' },
  sorrow:     { vfx: 'curse', color: 'violet', shape: 'slash', sprite: 'moon_arc', also: 'soul_wisp', shots: 3, spread: .5, aura: 'lotus', hit: 'soul_wisp', mark: 'bind' },
  rings:      { vfx: 'chains', color: 'gold', shape: 'wave', near: false, pose: 'weapon', fly: .26, size: 1.6, aura: 'taiji', hit: 'array_seal', mark: 'bind', markLast: 1.8 },
  bladestorm: { vfx: 'gale', color: 'steel', shape: 'slash', sprite: 'moon_arc', also: 'gale_vortex', shots: 5, spread: .8, size: 1.6, charge: .45, aura: 'gale_vortex', hit: 'ink_splash', mark: 'blood', markLast: 1, shake: .8 },
  arrows:     { vfx: null, color: 'jade', shape: 'fly', sprite: 'sword_qi', near: false, pose: 'cast', fly: .16, shots: 7, spread: .5, size: .8, aura: 'star_array', hit: 'ink_splash' },
  arrow:      { vfx: null, color: 'jade', shape: 'fly', sprite: 'sword_qi', near: false, pose: 'cast', fly: .15, size: .6, sparks: 5 },
  step:       { vfx: null, color: 'azure', shape: 'self', sprite: 'gale_vortex', also: 'crane', near: false, pose: 'dash', charge: .3, last: .5, aura: 'gale_vortex', shake: .1, dim: .35 },
  flystaff:   { vfx: null, color: 'jade', shape: 'spin', near: false, pose: 'cast', fly: .24, charge: .5, aura: 'dragon_coil', hit: 'ink_splash', hitSize: .9 },
};

// 单独某一招。左边写编号（gateway/arts.py）或招名
export const ARTS = {
  qiankun:  { title: '一指乾坤' },
  jianqi:   { title: '剑气纵横', shots: 5, spread: .6, also: 'sword_rain' },
  liumai: { name: '六脉神剑', shots: 2, spread: .3, size: .85 },
  xiuluo:   { title: '修罗焰' },
  fofa:     { title: '佛法无边', color: 'gold', shots: 5 },
  fen:      { title: '焚心以火', color: 'blood', aura: 'phoenix' },
  honglian: { title: '红莲火' },
  kuangdao: { title: '血祭狂刀' },
  fanchang: { title: '梵唱', color: 'gold' },
  tianma:   { title: '天马行空' },
  feizhang: { title: '飞杖降魔' },
  feizhang_push: { name: '飞杖续推', size: .9, sparks: 10, shake: .3 },
  feizhang_fly: { name: '飞杖', size: .9, sparks: 10, shake: .3 },
  fugu:     { title: '附骨缠身' },
  hubo:     { title: '双手互搏' },
  // title 一律照写；name 是游戏没报名字、旧录像里也没存名字时写的（和 gateway/arts.py 一致），网关给了名字就用网关的
  sandie: { name: '阳关三叠' }, sandie_next: { name: '阳关三叠', size: .9, sparks: 12, shake: .3 }, yinyang: { name: '阴阳双掌' }, gugu: { name: '蛤蟆功' }, zhua: { name: '亡魂一击' }, fuxue: { name: '兰花拂穴' }, fenshen: { name: '分身无影' },
  douzhuan: { name: '斗转星移' }, shihou: { name: '狮子吼' }, changxiao: { name: '狮子吼', color: 'amber' }, meiren: { name: '美人三招', color: 'blood', aura: 'lotus' }, yingxiong: { name: '英雄三式', color: 'amber' }, sanzhao: { sparks: 12, shake: .3 },
  xunlei: { name: '迅雷' }, jiushi: { name: '九式合一', color: 'gold', shots: 6 }, jiushi_na: { color: 'gold', size: 1 }, jiushi_cuo: { color: 'gold', size: 1 }, jiushi_next: { color: 'gold', size: 1 }, jiushi_end: { name: '剑气式', color: 'gold' },
  dangjian: { name: '荡剑式', color: 'azure' }, yujian: { name: '御剑术', color: 'azure', also: 'tribulation' }, longjuan: { name: '龙卷暴伸', color: 'poison', also: 'gale_vortex' }, xiangsi: { name: '长相思' }, baihong: { name: '白虹贯日' }, guangquan: { name: '三个光圈', color: 'azure' }, qinjian: { name: '琴剑合一', color: 'jade', aura: 'crane' }, sanhua: { name: '天女散花', color: 'violet', also: 'lotus' },
  kuaidao: { name: '二十一刀' }, kuaidao_end: { name: '二十一刀', sparks: 16 }, huanying: { name: '无形幻影', color: 'steel' }, ruyi: { name: '如意八刀', color: 'azure' }, luanhuan: { name: '乱环', also: 'taiji' }, bianwu: { name: '殷红如血', color: 'blood' },
  liuxing: { name: '反转流星', size: 1.3 }, liuxing_next: { name: '反转流星', size: 1, sparks: 12 }, jianlian: { name: '七箭连珠' }, qijian: { name: '七剑连环指', color: 'jade', shots: 7 }, kuaijian: { name: '快剑', color: 'azure', shots: 6 }, miejian: { name: '灭剑', color: 'blood', shots: 1, size: 1.8 }, tianwai: { name: '天外清音' }, raozhi: { name: '绕指柔剑', color: 'jade' },
  kuangfeng: { name: '狂风绝技', color: 'jade' }, wuse: { name: '无色无相' }, yueying: { name: '天山月影', color: 'azure' }, yangsheng: { name: '阳盛阴衰' }, qishang: {}, lingkong: { name: '凌空指穴' }, leiting: { name: '雷霆一击', color: 'amber' },
  taohai: { name: '桃海茫茫', color: 'blood' }, fuxuelan: { name: '兰花拂穴', color: 'violet' }, jinglei: { name: '弹指惊雷', color: 'azure' }, jinfeng: { name: '灵犀一指', color: 'jade' }, qifeng: { name: '天山奇峰', color: 'steel' }, huagong: { name: '化功大法' }, huagong_next: { name: '化功大法', color: 'poison' }, danzhong: { name: '化功大法', color: 'poison' },
  huoqiang: { name: '火墙', color: 'poison', size: 1.8 }, huoqiu: { name: '火球', color: 'poison' }, huoxian: { name: '抽髓掌', color: 'poison', size: 1 }, lingbo: { name: '洛神凌波', also: 'lotus' }, mengyu: { name: '梦遇凌波' },
  // 天女散花（天羽奇剑）：先是漫天剑花，再聚成一道穿过去；慕容剑法那招同名，是上面的 sanhua。金蛇万道：金色的剑影盘着龙蛇一起扑
  tianyusan: { name: '天女散花', color: 'azure', shots: 9, spread: 1.1, size: 1.1, aura: 'lotus' }, tianyusan_next: { name: '天女散花', color: 'azure', shots: 1, spread: 0, size: 2, sparks: 16, shake: .5 },
  wandao: { name: '金蛇万道', color: 'gold', also: 'dragon_coil', shots: 7, spread: .9, aura: 'dragon_coil' },
  // 2026-12-25 从论剑台原文归纳出来的一批，次数和出处见 docs/kb/combat/ring-arts.md；带 _next 的是同一招的后半句，效果小一号
  zuobi: { name: '斗转星移' }, guangquan_next: { name: '三个光圈', color: 'azure', size: 1, sparks: 12 }, zhanzi: { name: '粘字诀' }, wuse_next: { size: 1, sparks: 12, shake: .3 },
  canghai: { name: '沧海一笑', color: 'azure', also: 'gale_vortex' }, lingshe: { name: '灵蛇缠身', color: 'poison' }, shexing: { name: '刁手蛇形', color: 'poison' }, shexing_up: { name: '刁手蛇形', color: 'poison' },
  tuxin: { name: '灵蛇吐信', color: 'poison', size: 1.3 }, saoluo: { name: '狂风扫落叶', also: 'gale_vortex' }, saoluo_next: { name: '狂风扫落叶', size: 1, sparks: 12, shake: .3 }, hebi: { name: '双剑合璧', color: 'jade', shots: 6, aura: 'taiji' },
  foguang: { name: '佛光普照', color: 'gold' }, foguang_next: { name: '佛光普照', color: 'gold', size: 1, sparks: 12, shake: .3 }, lashou: { name: '辣手化骨', color: 'poison', mark: 'blood' },
  wanshe: { name: '万蛇诀', color: 'poison', aura: 'dragon_coil' }, changxian: { name: '唱仙法', color: 'violet' }, fenglei: { name: '风雷剑诀', color: 'azure' }, fenglei_go: { size: 1, sparks: 12 },
  fenglei_ghost: { name: '衡山剑法', color: 'violet', size: 1 }, fenglei_blood: { name: '衡山剑法', color: 'blood', size: 1 }, fenglei_rain: { name: '衡山剑法', color: 'steel', size: 1 }, sanlian: { name: '三连刺', color: 'violet', shots: 3 },
  xiaohun: { name: '黯然消魂', also: 'qi_palm' }, diezhang: { name: '昆山叠掌', color: 'steel', shots: 4 }, qinjue: { name: '琴剑双绝', color: 'jade', also: 'sword_qi' }, quantui: { name: '拳腿双绝', color: 'amber' },
  juding: { name: '三花聚顶', color: 'gold' }, tiandi: { name: '天地同仁', color: 'steel', shots: 2, mark: 'blood' }, daodao: { name: '刀刀相连', shots: 6 }, daodao_next: { name: '刀刀相连', size: 1, sparks: 12, shake: .3 },
  kuangdao_next: { name: '血祭狂刀', size: 1.2, sparks: 14 }, xiangsi_next: { name: '长相思', size: 1, sparks: 12 }, jingshi: { name: '精失诀', color: 'amber', mark: null }, liuyang: { name: '白虹掌力', color: 'gold' },
  shengsi: { name: '生死符', color: 'azure', also: 'frost_shard', mark: 'bind' }, huifeng: { name: '回风拂柳', color: 'jade', size: 1 }, dangjian_next: { name: '荡剑式', color: 'azure', size: 1 }, jiuyin: { color: 'violet' },
  qiankun_up: { color: 'gold' }, yunqi: {}, jianjue: { color: 'steel', aura: 'flying_sword' }, dingyangzhen: { name: '定阳针', color: 'gold', shots: 1, size: 1.6 }, jianyi: { name: '剑意连环', shots: 5 },
  qixing: { name: '璀璨七星', color: 'azure', aura: 'star_array' }, luandan: { name: '痛打落水狗', shots: 3 }, zuijian: { name: '醉剑', color: 'amber' }, wugu: { name: '五谷月华', color: 'jade' }, shenghuo: { name: '熊熊圣火', aura: 'phoenix' },
  sanfu: { name: '秋风三赋', color: 'amber', shots: 3 }, wulun: { name: '五轮大法', color: 'gold', shape: 'spin', near: false, pose: 'cast', fly: .22, shots: 5, spread: .6 },
  wulun_next: { color: 'gold', shape: 'spin', near: false, pose: 'cast', fly: .2, size: 1, sparks: 12, shake: .3 }, zhugong: { name: '拂尘助攻', color: 'steel' }, sanhui: { name: '亢龙三悔', color: 'gold', also: 'dragon_coil' },
  sanhui_next: { name: '亢龙有悔', color: 'gold', also: 'dragon_coil', shots: 1, size: 1.2 }, hama: { name: '蛤蟆功' }, hama_next: { name: '蛤蟆功', size: 1, sparks: 12, shake: .4 }, zhenzi: { name: '震字诀', also: 'taiji' },
  zhenzi_next: { name: '震字诀', size: 1, sparks: 12, shake: .3 }, liuyang_all: { name: '六阳融雪', color: 'gold', also: 'frost_shard' }, bamen: { name: '八门金锁阵', aura: 'star_array' }, mohun: { color: 'violet', size: 1 },
  fanyong_next: { name: '斗转星移' }, xingyi: { name: '斗转星移' }, yueguang: { name: '月光如影', color: 'azure' }, yihun: { name: '移魂大法', color: 'violet' }, chaye: { name: '茶叶暗器', color: 'jade' },
  kuaiqiang: { name: '快剑抢攻', color: 'azure', shots: 6 }, juhou: { name: '雷霆万钧', color: 'violet', shape: 'wave', near: false, pose: 'cast', fly: .28 }, huajie: { name: '斗转星移' }, huaqu: { name: '斗转星移' }, fanyong: { name: '斗转星移' },
  longyin: { name: '剑声龙吟', color: 'azure', also: 'sword_qi' }, peijiangjun: { name: '裴将军诗', also: 'ink_splash' }, dagou: { name: '天下无狗', shots: 5, spread: .8 }, dagou_next: { name: '天下无狗', size: 1, sparks: 12 },
  dagou_zi: { size: 1, sparks: 12 }, guiying: { name: '召唤鬼影', also: 'soul_wisp' }, bailong: { name: '血白龙', color: 'blood', also: 'dragon_coil' }, bailong_next: { color: 'blood', size: 1 },
  diexue: { name: '喋血疯魔', color: 'blood', mark: 'blood' }, bianzhi: { name: '鞭似杆棒', color: 'violet', shots: 1 }, tiaojian: { name: '半空挑剑', shots: 1, size: 1.6 }, lingxu: { name: '无形剑气', color: 'azure', mark: null },
  shenyuan: { name: '神元指风', color: 'steel', mark: null }, xiaosheng: { name: '箫声' }, yinhuo: { name: '银火', color: 'steel' }, feijian: { name: '飞剑长虹', shots: 1, size: 1.8 }, jianmang: { name: '满天剑芒', color: 'azure', shots: 9 },
  zixue: { name: '喷血催力' }, xudian: { name: '凌空虚点', color: 'azure', shots: 3 }, cizi: { name: '刺字诀', color: 'steel', shots: 1, size: 1.4 }, kuangjian: { name: '狂风快剑', color: 'steel', also: 'gale_vortex', shots: 7 },
  kuangjian_next: { name: '狂风快剑', color: 'steel', size: 1, sparks: 12, shake: .3 }, liuding: { name: '六丁开山', color: 'azure', also: 'sword_qi' }, qinjiandao: { name: '琴剑齐到', color: 'jade', also: 'sword_qi', aura: 'flying_sword', mark: null }, zhemei: { name: '天山折梅手', color: 'azure' },
  cimu: { name: '直刺双目', color: 'violet', shots: 2 }, bashi_next: { name: '八式合一', size: 1, sparks: 12, shake: .3 }, sanlian_next: { name: '三连刺', color: 'violet', size: 1, sparks: 12 }, wuyue_next: { size: 1, sparks: 12 },
  yunwu: { name: '云雾十三式', color: 'steel', size: 1, sparks: 12 }, hubo_next: { name: '双手互博', size: 1, sparks: 12 }, shenghuo_next: { name: '熊熊圣火', size: 1, sparks: 12, shake: .3 }, huoqiang_up: { name: '火墙', color: 'poison', size: 1, sparks: 12 },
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
// 绝招没有名字时写什么，和 gateway/arts.py 的 BLANK 一致。接着上一招的后半句不算新的一招，不写
const BLANK = { sword: '无名剑招', blade: '无名刀招', staff: '无名杖招', whip: '无名鞭招', hammer: '无名锤招', music: '无名琴招', finger: '无名指招', claw: '无名爪招', leg: '无名腿招', fist: '无名拳招', palm: '无名掌招' };
const words = (m, own) => m.name || (own && own.name) || (m.ult && !m.follow ? has(BLANK, m.kind) || '无名绝招' : null);
// 一次出招 → 最终的样子。m 是 combat.move 事件，beast 是出手的动物怎么咬人
export function effectOf(m) {
  if (m.beast) { const e = { ...BASE, ...(m.ult ? ULT : {}), ...BEAST, ...m.beast, title: words(m) }; if (m.ult) e.size = 1.5; return e; }
  const kind = has(KINDS, m.kind) || KINDS.melee, own = has(ARTS, m.art) || has(ARTS, m.name);
  const e = { ...BASE, ...kind, ...(m.ult ? { ...ULT, vfx: has(ULTKIND, m.kind) } : {}), ...(has(STYLES, m.style) || {}), ...(own || {}) };
  if (!m.ult) { e.charge = 0; e.dim = 0; e.vfx = null; }
  e.title ||= words(m, own); return e;
}
// 敌人的大字一律红底白字，不跟招式颜色走，一眼就和我方的黑底分开
export const FOE = { bg: '#8c1016', line: '#ff5a48', streak: '#5c080d', text: '#ffffff', edge: '#2b0306', tag: '#d9251d', tagText: '#fff4d6' };
export const colorsOf = n => COLORS[n] || COLORS.amber;
