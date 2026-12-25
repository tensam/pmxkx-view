// “武功”和“人物”两个面板：内网界面和观战版共用。只把已经读到的写出来，点开不向游戏发任何命令。
import { el, clock } from './dom.js';
const many = n => n == null ? '' : n.toLocaleString('zh-CN');
// 隔天的写上日期，免得把昨天的当成今天的
const stamp = at => { const d = new Date(at * 1000); return (d.toDateString() === new Date().toDateString() ? '' : `${d.getMonth() + 1} 月 ${d.getDate()} 日 `) + clock(at); };
const when = (...l) => el('p', { class: 'note' }, l.map(([n, p]) => p && p.at ? `${n} ${stamp(p.at)} 更新` : `${n}还没读到`).join('，') + '。');

export function artsView(sheet, more = []) {
  const { skills, enable } = sheet || {}, list = skills ? skills.list : [], groups = [...new Set(list.map(x => x.group))];
  // 激发清单没读过时，用武功清单里带星的代替，只是没有有效等级
  const used = enable && enable.list.length ? enable.list : list.filter(x => x.on).map(x => ({ slot: x.kind[0] || '', name: x.name, level: null }));
  const most = Math.max(1, ...list.map(x => x.level || 0));
  return [when(['武功', skills], ['激发', enable]),
    used.length ? [el('h3', {}, '正在激发'), el('ul', { class: 'used' }, ...used.map(x => el('li', {}, el('span', {}, x.slot), el('b', {}, x.name), x.level != null ? el('i', { title: '有效等级' }, many(x.level)) : null)))] : null,
    ...groups.flatMap(g => [el('h3', {}, g), el('ul', { class: 'arts' }, ...list.filter(x => x.group === g).sort((a, b) => b.level - a.level).map(x => el('li', x.on ? { class: 'on' } : {},
      el('b', {}, x.name), el('i', {}, `${many(x.level)} 级`), el('span', {}, [x.kind.join('、'), x.desc].filter(Boolean).join('　')), el('span', { class: 'pts' }, x.points ? `已练 ${many(x.points)} 点` : ''),
      el('em', { style: `width:${Math.max(2, Math.round((x.level || 0) / most * 100))}%` }))))]),
    list.length ? el('p', { class: 'note' }, '亮着的是激发中的武功。横条是和自己最高的一门比。升一级要练多少点，游戏没写。') : null, ...more].flat().filter(Boolean);
}

const BLOCKS = [['出身', ['称号', '头衔', '姓名', '门派', '授业恩师', '级别', '性别', '年龄', '生辰', '婚姻状况', '', '体重']], ['天资', ['力量', '才智', '体质', '身法']], ['战斗', ['战斗攻击', '战斗防御', '兵器伤害', '盔甲保护', '物理伤害', '物理暴击']],
  ['历练', ['实战经验', '江湖阅历', '潜能']], ['生死', ['杀人总数', '杀死玩家', '杀死好人', '杀死坏人', '总死亡数', '离奇死亡', '上次被杀']], ['存款', ['钱庄存款', '潜能存款']]];
// score2 的五段，分法和游戏里的横线一样
const PLUS = [['内功加成', /^(内功|双重)增效/], ['攻防加成', /^战斗/], ['伤害加成', /伤害(加成|提高|减少|降低)$/], ['暴击、绝招和免疫', /(几率|比例|暴击伤害)$/], ['练功和疗伤', /^(打坐|吐纳|疗伤|解毒)/]];
// 纯数字加千分位，其余照原文
const nice = v => v.replace(/\d{5,}/g, n => Number(n).toLocaleString('zh-CN')).replace(/\//g, ' / ');
const table = (title, rows, cls = '') => rows.length ? [el('h3', {}, title), el('dl', { class: 'card ' + cls }, ...rows.map(([k, v]) => el('div', k ? {} : { class: 'whole' }, k ? el('dt', {}, k) : null, el('dd', {}, nice(v)))))] : [];
function plus(rows) {
  const at = r => PLUS.findIndex(p => p[1].test(r[0]));
  return [...PLUS.flatMap(([t], i) => table(t, rows.filter(r => at(r) === i))), ...table('其他加成', rows.filter(r => at(r) < 0))];
}
export function cardView(sheet) {
  const { score, score2 } = sheet || {}, rows = score ? score.rows : [], known = new Set(BLOCKS.flatMap(b => b[1]));
  return [when(['资料', score], ['加成', score2]),
    ...BLOCKS.flatMap(([t, l]) => table(t, rows.filter(r => l.includes(r[0])), t === '天资' ? 'four' : '')), ...table('其他', rows.filter(r => !known.has(r[0]))),
    ...plus(score2 ? score2.rows : [])].flat().filter(Boolean);
}
