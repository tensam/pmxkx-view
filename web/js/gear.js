// 装备配置表：装备名 → 穿在人身上什么样、图标用哪个。加新装备只改这个文件。
// 游戏文字里只有名字，没有外观，这里的颜色和款式是按名字配的。没登记的按类别兜底：名字里有颜色字眼就用那个颜色，没有就按名字固定挑一种，同名永远一样。
//
// 衣服 style：body 主色  trim 镶边  pat 纹样（scale 鳞 lamel 札甲 cloud 云 ray 芒 fur 毛 patch 补丁）  skirt 下摆（tasset 战裙 mid 及膝 long 到脚）
//   shoulder 肩（plate 圆甲 spike 尖角 fur 毛领）  mirror 护心镜  open 开襟露里  collar 交领  belt 腰带  legs 裤子  cape 披风  sleeve:false 露胳膊
// 帽 hat：k 是 outfit.js 里 HATS 的名字（helm moon crest coronet scarf scholar official straw band hood pin bamboo），c 主色，t 镶边
import { hash } from './ink.js';

const WORDS = [[/紫/, '#7a58a0'], [/红|赤|朱|火|血|绛|丹/, '#b04038'], [/蓝|碧|海|水/, '#3f6fb0'], [/青|翠|绿|竹/, '#3f8a6c'], [/白|雪|素|鹤|银|霜|冰/, '#d4dae4'], [/黑|夜|墨|乌|玄|幽|影/, '#3d4258'], [/黄|金|龙|日|阳/, '#c99a3a'], [/铁|钢|石/, '#7c8794'], [/布|麻|草/, '#a08a68'], [/皮|革/, '#8a6242']];
const POOL = ['#5f7fa8', '#8f5a4a', '#5f8a6a', '#7a6a9a', '#a8843e', '#4f6f7f', '#9a4f5f', '#8a8478'];
// 名字里写明穿什么颜色的人（红衣武士、黑衣人），衣服照着来
export const clothHue = n => { const m = /(.)(?:衣|袍|衫|裙)/.exec(n || ''); return m ? colorOf(m[1], m[1] === '灰' ? '#7d7f86' : null) : null; };
export const colorOf = (s, d) => { for (const [r, c] of WORDS) if (r.test(s || '')) return c; return d; };
const pick = (n, l) => l[hash(n) % l.length], tint = n => colorOf(n) || pick(n, POOL);

// ---- 登记过的装备 ----
export const GEAR = {
  千芒战衣: { body: '#d8dcea', trim: '#e8b440', pat: 'ray', shoulder: 'spike', skirt: 'tasset', belt: '#8a2f2a', legs: '#4a4a60', icon: 'plate' },
  蓝云战衣: { body: '#3f6fb0', trim: '#cfe4f4', pat: 'cloud', skirt: 'long', collar: '#e8eef8', belt: '#b83a30', legs: '#2c3350', icon: 'robe' },
  雁翎战衣: { body: '#8a7a5a', trim: '#e0c88a', pat: 'scale', shoulder: 'plate', skirt: 'mid', belt: '#5a3a2a', legs: '#3a3a46', icon: 'scale' },
  夜月战帽: { k: 'moon', c: '#39406a', t: '#e8b440', icon: 'helm' }, 鸿门战帽: { k: 'crest', c: '#a83a30', t: '#e8b440', icon: 'crest' }, 双星战帽: { k: 'helm', c: '#5f7a9a', t: '#f0d878', icon: 'helm' }, 千仞战帽: { k: 'helm', c: '#6d7480', t: '#c0c8d0', icon: 'helm' },
  青陽护手: { c: '#4f9a78' }, 凝霜护手: { c: '#a8d4ec' }, 影残护手: { c: '#4a4666' }, 白鶴战靴: { c: '#e8e4dc' }, 九幽战靴: { c: '#5a4a80' }, 地羽战靴: { c: '#8a6a42' },
  日月戒指: { c: '#f0d060' }, 浩气戒指: { c: '#7fc8e8' }, 缥缈勋章: { c: '#a8d8d0' },
  天秤剑: { c: '#ecd27a' }, 神光刀: { c: '#8fe4f0' }, 魔竹剑: { c: '#8fc07a' }, 青云剑: { c: '#9fd0e0' }, 春雨刀: { c: '#a8d8b8' }, 猛虎刀: { c: '#e0b080' },
};
// ---- 没登记的，按类别兜底 ----
const WAR = [{ pat: 'lamel', shoulder: 'plate', mirror: 1, skirt: 'mid', icon: 'plate' }, { pat: 'scale', shoulder: 'plate', skirt: 'tasset', icon: 'scale' }, { pat: 'cloud', skirt: 'long', collar: '#e8e0d0', icon: 'robe' }, { pat: 'ray', shoulder: 'spike', skirt: 'tasset', icon: 'plate' }];
const CLOTHES = [   // 名字 → 款式
  [/袈裟|僧袍/, { skirt: 'long', sleeve: false, trim: '#e0b850', icon: 'robe' }], [/道袍/, { skirt: 'long', collar: '#ece8dc', trim: '#e0dccc', icon: 'robe' }], [/战衣/, null], [/甲$|铠/, { pat: 'lamel', shoulder: 'plate', mirror: 1, skirt: 'mid', icon: 'plate' }],
  [/皮|裘|貂/, { pat: 'fur', shoulder: 'fur', skirt: 'tasset', trim: '#5e3c26', icon: 'fur' }], [/袍|衫|裙|绸/, { skirt: 'long', collar: '#ece8dc', icon: 'robe' }], [/袄/, { skirt: 'tasset', shoulder: 'fur', icon: 'fur' }], [/布衣|./, { icon: 'coat' }],
];
const HATS = [[/斗笠/, { k: 'straw', c: '#c89a5a', t: '#8a5a34', icon: 'straw' }], [/战帽|盔/, null], [/冠/, { k: 'coronet', icon: 'crest' }], [/巾|./, { k: 'scarf', icon: 'hat' }]];
const known = n => Object.hasOwn(GEAR, n) ? GEAR[n] : null;
export function clothOf(n) { const g = known(n); if (g) return g; const s = CLOTHES.find(r => r[0].test(n))[1] || pick(n, WAR); return { body: tint(n), trim: '#d9a441', belt: '#5a3a2a', ...s }; }
export function hatOf(n) { const g = known(n); if (g) return g; const s = HATS.find(r => r[0].test(n))[1] || pick(n, [{ k: 'helm', icon: 'helm' }, { k: 'crest', icon: 'crest' }, { k: 'moon', icon: 'helm' }]); return { c: tint(n), t: '#d9a441', ...s }; }
export const hueOf = n => (known(n) || {}).c || tint(n);

// [{ slot, name }] → 一身衣服；base 是没穿的部位的样子
export function outfitOf(list, base = {}) {
  const at = k => { const x = list.find(x => x.slot === k); return x && x.name; }, o = { ...base }, body = at('armor') || at('cloth'), put = (k, v) => { if (v) o[k] = v; };
  if (body) { const { icon, c, ...s } = clothOf(body); for (const k of ['pat', 'shoulder', 'skirt', 'mirror', 'open', 'collar', 'belt']) delete o[k]; Object.assign(o, s); }
  if (at('head')) { const { icon, ...h } = hatOf(at('head')); o.hat = h; } if (at('boots')) o.boots = /布鞋|麻鞋|草鞋/.test(at('boots')) ? '#6a5a48' : hueOf(at('boots')); if (at('hands')) o.hands = hueOf(at('hands')); put('cape', at('cloak') && hueOf(at('cloak'))); put('belt', at('belt') && hueOf(at('belt'))); return o;
}

// ---- 图标 ----
const WEAPON = [[/笛|箫/, 'flute'], [/琴|琵琶/, 'flute'], [/扇/, 'fan'], [/拂尘/, 'whisk'], [/笔/, 'brush'], [/如意/, 'sceptre'], [/弓|弩/, 'bow'], [/戟/, 'halberd'], [/叉/, 'fork'], [/钩/, 'hook'], [/斧/, 'axe'], [/锤/, 'flail'], [/鞭|绫|索/, 'whip'], [/锏/, 'mace'], [/枪|矛/, 'spear'], [/轮|环/, 'wheel'], [/刀/, 'blade'], [/剑/, 'sword'], [/杖|棍|棒/, 'club'], [/镖|针|梭|刺|钉|石子/, 'dart']];
const BY_KIND = { sword: 'sword', blade: 'blade', staff: 'club', spear: 'spear', axe: 'axe', hammer: 'flail', whip: 'whip', dart: 'dart', music: 'flute' };
const SLOT = { boots: 'boots', hands: 'gloves', ring: 'ring', trinket: 'medal', neck: 'neck', cloak: 'cloak', belt: 'belt', shield: 'shield', face: 'mask', back: 'cloak' };
const THINGS = [[/铜钱/, 'coin'], [/黄金|金票/, 'silver', '#f0c040'], [/白银|银票/, 'silver', '#dfe6ee'], [/人参|首乌/, 'ginseng'], [/灵芝/, 'lingzhi'], [/雪莲/, 'peach'], [/雄黄|丹|药|膏|散|丸|胆/, 'pill'], [/地图/, 'map'], [/信|文书|公文|手绢/, 'letter'], [/铜牌|令牌|令$|腰牌/, 'token'], [/火折/, 'fire'], [/盒|箱/, 'box'], [/珠宝|琥珀|宝石|玉$|玉石|水晶|珍珠/, 'gem'], [/玉佩|玉璧/, 'jade'], [/念珠|佛珠/, 'beads'], [/酒|葫芦|水袋/, 'gourd'], [/灯/, 'lantern'], [/绳/, 'rope'], [/镜/, 'mirror'], [/铃/, 'bell'], [/炉|鼎/, 'furnace'], [/符/, 'talisman'], [/尸|首级|人头/, 'body'], [/罗盘/, 'compass'], [/桃/, 'peach']];
// 包里的防具只有名字，按名字认部位，和 parser.py 的 SLOT_BY_NAME 一致
const PART = [['armor', /战衣$|甲$|铠/], ['cloth', /衣$|袍$|衫$|裙$|袄$|袈裟|裘$/], ['head', /帽|冠$|盔|巾$|斗笠/], ['boots', /靴|鞋|履/], ['hands', /护手|护腕|护臂|手套/], ['ring', /戒指|指环|扳指/], ['neck', /项链|项圈/], ['trinket', /勋章|玉佩|香囊/], ['cloak', /披风|斗篷/], ['belt', /腰带/], ['shield', /盾/], ['face', /面具/]];
export const slotOf = x => x.slot || (x.cat === 'weapon' ? 'weapon' : x.cat === 'armor' ? (PART.find(p => p[1].test(x.name)) || [])[0] : null);
// 物品 → [图标名, 染什么色]
export function iconOf(x) {
  const n = x.name || '', s = slotOf(x);
  if (x.cat === 'weapon' || s === 'weapon') return [(WEAPON.find(r => r[0].test(n)) || [0, BY_KIND[x.kind] || 'sword'])[1], (known(n) || {}).c || colorOf(n)];
  if (x.cat === 'book') return ['book', tint(n)];
  if (s === 'armor' || s === 'cloth') { const c = clothOf(n); return [c.icon, c.body]; } if (s === 'head') { const h = hatOf(n); return [h.icon, h.icon === 'straw' ? null : h.c]; }
  if (s === 'boots' && /鞋|履/.test(n)) return ['shoes', colorOf(n, '#8a7a62')]; if (s === 'trinket' && /玉佩|香囊/.test(n)) return ['jade', colorOf(n, '#6fb88a')]; if (SLOT[s]) return [SLOT[s], hueOf(n)];
  const t = THINGS.find(r => r[0].test(n)); return t ? [t[1], t[2] || (['gem', 'jade'].includes(t[1]) ? tint(n) : null)] : ['sack', null];
}

// ---- 名人：名字 → [人物, 衣服, 大小, 长相]。先认全名；写了长相的是女子，字段同 looks.js ----
const grey = '#b8b8b0', white = '#e4e4de';
// 东方不败和使针的女子、阴柔角色：原创的“红绣客”——大红云纹长袍、墨紫里裙、金步摇、长发
export const NEEDLE = { body: '#d01c32', trim: '#ffd36a', under: '#b3122c', skirt: 'gown', pat: 'cloud', cape: '#8c0f33', belt: '#ffd36a', hat: { k: 'buyao', c: '#d01c32', t: '#ffd36a' }, prop: 'needle' };
export const FAMOUS = [
  [/段延庆/, 'staffbeggar', { body: '#3c4a46', trim: '#7a8468', skirt: 'long', legs: '#2a302e', boots: '#26262a', hair: grey, beard: { c: '#c0c0b8', long: 1 }, arms: '#59616c' }],
  [/叶二娘/, 'twinblade', { body: '#a86a7a', trim: '#e0c0b0', under: '#5a3a46' }, 1, { age: 'middle' }], [/岳老三|南海鳄神/, 'saber', { body: '#8a7a3a', trim: '#5a4a2a', pat: 'scale', shoulder: 'fur', fur: '#6a5a3a', beard: { c: '#3a2e26' }, legs: '#4a3e2e' }], [/云中鹤/, 'fanscholar', { body: '#8fa0a8', trim: '#4a545c', hat: { k: 'scholar', c: '#3a424a' } }],
  [/洪七公/, 'staffbeggar', { body: '#8a7050', trim: '#c0a070', pat: 'patch', legs: '#5a5648', hair: grey, beard: { c: '#c8c8c0' }, arms: '#4f9a5a' }], [/黄药师/, 'fanscholar', { body: '#4f8a78', trim: '#d8e4d0', beard: { c: '#3a3a3a' }, hat: { k: 'coronet', c: '#4f8a78', t: '#d8e4d0' } }], [/欧阳锋|欧阳峰/, 'spearman', { body: '#d8d4c4', trim: '#8a6a3a', skirt: 'long', beard: { c: '#7a5a3a', long: 1 }, arms: '#6a7a3a' }],
  [/欧阳克/, 'fanscholar', { body: '#eceae0', trim: '#c9a24b', hat: { k: 'coronet', c: '#eceae0', t: '#c9a24b' } }], [/周伯通/, 'staffbeggar', { body: '#7a7f8a', trim: '#c0c4cc', hair: white, beard: { c: white, long: 1 } }], [/郭靖/, 'saber', { body: '#7a5a3a', trim: '#c9a06a', shoulder: 'fur', fur: '#c8b490', belt: '#8a3a2a', legs: '#4a3e34' }], [/黄蓉/, 'heroine', { body: '#e4c868', trim: '#fff2c0', under: '#f4ecc8', hat: { k: 'pin', c: '#e4c868' } }, 1, { age: 'young', hair: 'bun' }],
  [/张三丰|张三峰/, 'swordsman', { body: '#d8d4c8', trim: '#6a7480', skirt: 'long', hair: white, beard: { c: white, long: 1 }, hat: { k: 'coronet', c: '#6a7480' } }], [/张无忌/, 'swordsman', { body: '#e4e0d4', trim: '#c04a3a', skirt: 'mid', belt: '#b83a30' }], [/丘处机|马钰|王处一|郝大通/, 'swordsman', { body: '#5a6f86', trim: '#e0dccc', skirt: 'long', collar: '#ece8dc', beard: { c: '#3a3a3e', long: 1 }, hat: { k: 'coronet', c: '#3a424e' } }],
  [/令狐冲/, 'swordsman', { body: '#6a8a9a', trim: '#c0d0d4', skirt: 'tasset', belt: '#7a5a3a' }], [/岳不群/, 'fanscholar', { body: '#6a5a9a', trim: '#d8cce8', beard: { c: '#2e2a30', long: 1 }, hat: { k: 'scholar', c: '#3a3450' } }], [/东方不败/, 'heroine', NEEDLE, 1, { age: 'young', hair: 'long' }], [/任我行/, 'saber', { body: '#3a3a4a', trim: '#8a2f2a', skirt: 'long', cape: '#5a1e22', beard: { c: '#3a3436', long: 1 } }], [/风清扬/, 'swordsman', { body: '#5f7468', trim: '#c0c8b8', skirt: 'long', hair: white, beard: { c: white, long: 1 } }],
  [/乔峰|萧峰/, 'saber', { body: '#6a5444', trim: '#a88860', shoulder: 'fur', fur: '#8a7458', skirt: 'tasset', beard: { c: '#2a2422' } }], [/段誉/, 'fanscholar', { body: '#dcd8c0', trim: '#5f9a80', hat: { k: 'scholar', c: '#5f9a80' } }], [/段正淳|段正明/, 'swordsman', { body: '#c9a040', trim: '#f0e0a0', skirt: 'long', beard: { c: '#2e2a28' }, hat: { k: 'coronet', c: '#c9a040', t: '#f0e0a0' } }], [/慕容复|慕容博/, 'swordsman', { body: '#7f93c9', trim: '#e8ecf8', skirt: 'long', hat: { k: 'coronet', c: '#7f93c9', t: '#e8ecf8' } }],
  [/丁春秋/, 'fanscholar', { body: '#6a8a5a', trim: '#e0d890', hair: white, beard: { c: white, long: 1 } }], [/天山童姥/, 'heroine', { body: '#a83a5a', trim: '#f0d070', under: '#e8b0a0' }, .7, { age: 'teen' }], [/李秋水/, 'heroine', { body: '#e8e8ee', trim: '#b0b8d0', under: '#c8cede', hat: { k: 'hood', c: '#e8e8ee' } }, 1, { age: 'young', hair: 'long' }], [/灭绝/, 'heroine', { body: '#7a7a86', trim: '#c8c4b8', under: '#5e5e6a', beads: 1 }, 1, { age: 'middle', hair: 'cap' }], [/小龙女/, 'heroine', { body: '#f0f0f0', trim: '#c8d4e0', under: '#dde4ea' }, 1, { age: 'young', hair: 'long' }], [/杨过/, 'swordsman', { body: '#46505c', trim: '#8a9098', skirt: 'mid', arms: '#4a4e58' }],
  [/韦小宝/, 'swordsman', { body: '#b8862e', trim: '#f0d890', skirt: 'long', belt: '#3f6fb0', hat: { k: 'official', c: '#2a2830', t: '#c0382e' } }, .85], [/陈近南/, 'swordsman', { body: '#5f6f86', trim: '#d0d8e0', skirt: 'long', beard: { c: '#2a2a2e', long: 1 }, hat: { k: 'scholar', c: '#3a4450' } }], [/康熙|皇帝/, 'fanscholar', { body: '#e0b030', trim: '#b83a30', pat: 'cloud', hat: { k: 'official', c: '#2a2830', t: '#c0382e' } }],
];
// 门派、身份的衣服。各写几套，按名字固定挑
export const SECT = [
  [/武当|全真|道/, { body: '#5a7486', trim: '#e0dccc', skirt: 'long', collar: '#ece8dc', hat: { k: 'coronet', c: '#3a424e' } }], [/华山/, { body: '#4a5fa0', trim: '#c8d0e8', skirt: 'tasset' }], [/峨[眉嵋]/, { body: '#5a9a94', trim: '#e0ece4', skirt: 'long' }], [/古墓/, { body: '#d6dbe0', trim: '#9aa4b4', skirt: 'long' }], [/灵鹫/, { body: '#8a5fb0', trim: '#e0d0f0', skirt: 'mid', cape: '#5a3a7a' }],
  [/丐/, { body: '#8a6a48', trim: '#b89868', pat: 'patch' }], [/明教|日月/, { body: '#e0d8c8', trim: '#c0402e', skirt: 'mid', belt: '#c0402e' }], [/铁掌/, { body: '#4a4a52', trim: '#8a8a92', skirt: 'tasset' }], [/白驼/, { body: '#d6d2c0', trim: '#8a6a3a', shoulder: 'fur', hat: { k: 'band', c: '#8a6a3a' } }], [/星宿/, { body: '#7a4f9a', trim: '#c0d060', skirt: 'mid' }], [/神龙/, { body: '#5a8a3a', trim: '#e0c040', pat: 'scale' }],
  [/少林/, { body: '#b8863a', trim: '#7a4a2a', skirt: 'mid', belt: '#7a3a2a' }], [/昆仑/, { body: '#dfe6ee', trim: '#5a7aa8', skirt: 'mid', shoulder: 'fur' }], [/铁剑门/, { body: '#5a6270', trim: '#b8c0cc', pat: 'lamel', skirt: 'tasset', shoulder: 'plate' }], [/云龙门/, { body: '#3a6a8a', trim: '#e0c060', pat: 'cloud', skirt: 'long' }],
  [/朝廷|官/, { body: '#8c3a32', trim: '#e0b040', skirt: 'long', hat: { k: 'official', c: '#2a2830' } }], [/逍遥/, { body: '#9fc4d8', trim: '#f0f4f8' }], [/桃花/, { body: '#6fb39a', trim: '#f0d8e0' }], [/慕容|燕子坞/, { body: '#7f93c9', trim: '#e8ecf8' }], [/大理|段/, { body: '#d8cfae', trim: '#5f9a80' }], [/密宗|血刀/, { body: '#b8402c', trim: '#e8b440' }],
];
// 秦皇陵的兵马俑，按名字认。士兵：战袍束发，没有甲；守卫：札甲、裹头巾，青灰；精英：鱼鳞甲、披膊、戴冠，砖红；队长和将军再加披风、盔缨，高一头
const CLAY = [
  [/将军|统领|队长/, { body: '#8a4a3a', trim: '#e8c060', pat: 'scale', skirt: 'mid', shoulder: 'plate', mirror: 1, belt: '#3f6a5a', cape: '#7a2c2a', hat: { k: 'crest', c: '#9a7040' }, clay: { c: '#b06a48', paint: .38 } }, 1.12],
  [/精英/, { body: '#a04a38', trim: '#e0b868', pat: 'scale', skirt: 'mid', shoulder: 'plate', belt: '#4a3a30', hat: { k: 'helm', c: '#8a5a40' }, clay: { c: '#a9694d', paint: .2 } }, 1.05],
  [/守卫/, { body: '#5f7a72', trim: '#c8c0a0', pat: 'lamel', skirt: 'tasset', belt: '#3a3a34', hat: { k: 'scarf', c: '#5a6a64' }, clay: { c: '#8f9080', paint: .2 } }, 1],
  [/./, { body: '#c0a070', trim: '#7a5a3a', skirt: 'mid', belt: '#6a4a30', hair: '#6a4a34', clay: { c: '#c2a078', paint: .06 } }, 1],
];
export const clayOf = n => /^兵马俑/.test(n) ? CLAY.find(r => r[0].test(n)).slice(1) : null;
export const LOOKS = {
  taoist: [{ body: '#5a7486', trim: '#e0dccc', skirt: 'long', hat: { k: 'coronet', c: '#3a424e' } }, { body: '#c9ccc4', trim: '#5a6a78', skirt: 'long', hat: { k: 'coronet', c: '#5a6a78' } }, { body: '#46606c', trim: '#c9a24b', skirt: 'mid', beard: { c: '#3a3a3e' } }],
  soldier: [{ body: '#7c4038', trim: '#c9a24b', pat: 'lamel', skirt: 'mid', shoulder: 'plate', hat: { k: 'helm', c: '#7c8794' } }, { body: '#3f566c', trim: '#a8b4c0', pat: 'scale', skirt: 'tasset', hat: { k: 'helm', c: '#5a6472' } }, { body: '#4f6a48', trim: '#c9b384', skirt: 'tasset', hat: { k: 'official', c: '#33303c' } }],
  beggar: [{ body: '#7a6a54', trim: '#a08a68', pat: 'patch' }, { body: '#6a6f5a', trim: '#8a8a70', pat: 'patch', hat: { k: 'straw', c: '#b08a52', t: '#7a5a34' } }],
  elder: [{ body: '#8a8378', trim: '#c8c0b0', hair: white, beard: { c: white, long: 1 } }, { body: '#6f7f78', trim: '#c0ccc0', hair: grey, beard: { c: grey, long: 1 }, hat: { k: 'scarf', c: '#5a5a52' } }, { body: '#9a8a68', trim: '#5e4a32', hair: grey, beard: { c: grey } }],
  merchant: [{ body: '#7a6a50', trim: '#c9b384', hat: { k: 'scarf', c: '#4a4a52' } }, { body: '#5a7a86', trim: '#e0d8c0', beard: { c: '#3a322c' }, hat: { k: 'scholar', c: '#33404a' } }, { body: '#8a6a44', trim: '#e8c878', pat: 'cloud', hat: { k: 'official', c: '#3a302a' } }],
  lady: [{ body: '#d98a94', trim: '#fbe8e0', under: '#f0d0c0', hat: { k: 'pin', c: '#d98a94' } }, { body: '#8fb8b0', trim: '#eef4ec', skirt: 'long' }, { body: '#b79acb', trim: '#f0e4f4', skirt: 'mid' }, { body: '#d9b26a', trim: '#fff0c8', under: '#a85a4a' }, { body: '#7fa8c4', trim: '#eaf2f8' }],
  // 女子按年纪和身份：少女、中年、年长、尼姑、道姑
  girl: [{ body: '#e09a5a', trim: '#fff0d0', under: '#f4dcb8' }, { body: '#7fb88a', trim: '#f0f4dc', under: '#d8e8c8' }, { body: '#e0909c', trim: '#fdeee6', under: '#f6d4d0' }, { body: '#7fa8d0', trim: '#f0f4fa', under: '#cfe0ee' }],
  matron: [{ body: '#7a5a8a', trim: '#d8c4e0', under: '#4e3e5e' }, { body: '#5a7468', trim: '#d0dccc', under: '#3e5048' }, { body: '#96574f', trim: '#e8ccb4', under: '#5e3a3a' }, { body: '#52688a', trim: '#ccd8e4', under: '#38465e' }],
  granny: [{ body: '#7a7466', trim: '#b8a888', under: '#5a544c' }, { body: '#5e6470', trim: '#a8acb4', under: '#444852' }, { body: '#7e5e56', trim: '#c0a490', under: '#57433e' }],
  nun: [{ body: '#8a8c94', trim: '#c8b890', under: '#74767e', beads: 1 }, { body: '#8f836c', trim: '#cbbd98', under: '#776c58', beads: 1 }],
  priestess: [{ body: '#5a7486', trim: '#e0dccc', under: '#e4e0d2', collar: '#ece8dc' }, { body: '#c9ccc4', trim: '#5a6a78', under: '#5a6a78', collar: '#5a6a78' }],
  child: [{ body: '#c8583c', trim: '#f0c860' }, { body: '#5a9a8c', trim: '#e0ece4' }, { body: '#d9a441', trim: '#a8403a' }],
  fighter: [{ body: '#4f7f93', trim: '#c8d8dc', skirt: 'tasset', hat: { k: 'band', c: '#33505e' } }, { body: '#8c4a45', trim: '#d9a441', pat: 'lamel', skirt: 'tasset' }, { body: '#5f7d5a', trim: '#c9b384', hat: { k: 'straw', c: '#c89a5a', t: '#8a5a34' } }, { body: '#6d5a86', trim: '#d0c4e0', skirt: 'long' }, { body: '#a37a3e', trim: '#5e3c26', pat: 'fur', shoulder: 'fur', skirt: 'tasset', beard: { c: '#2e2622' } }, { body: '#48586e', trim: '#8a98ac', skirt: 'mid', cape: '#2e3848' }, { body: '#3a3a46', trim: '#8a2f2a', skirt: 'tasset', hat: { k: 'scarf', c: '#3a3a46' } }, { body: '#b0a890', trim: '#6a5a44' }],
};
