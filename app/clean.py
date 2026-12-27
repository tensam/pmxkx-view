def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
import arts
import gender
import mazes
import sheet
import weapons
from mazes import maze_of
from species import ALL as SPECIES
from parser import MISSIONS, SLOT_CN, TIERS, WEATHER_CN
from veil import GLYPH, INSIDE, MONEY as COINS, TALK
from world import AREAS, DIR_CN, STYLE_HINT
WAIT = re.compile('(?!)')
_N, _T = ('『[一-龥「」]{1,16}』', '(?:\\d{1,3} 分 \\d{1,2} 秒|\\d{1,3} 分钟|\\d{1,2} 秒)')
SAY = re.compile('(?!)')
ITEM = re.compile('^[\\u4e00-\\u9fff]{1,10}$')
NAME = re.compile(f'^[{GLYPH}]{{1,10}}$')
CJK = re.compile('^[\\u4e00-\\u9fff]{1,8}$')
KNACK = re.compile('^[\\u4e00-\\u9fff]字诀$')
PLACES = set()
try:
    with open(HERE + '/moves.txt', encoding='utf8') as _f:
        MORE = set(_f.read().split('\n')) - {''}
except OSError:
    MORE = set()
try:
    with open(os.path.join(os.path.dirname(os.path.abspath(arts.__file__)), 'pfm.json'), encoding='utf8') as _f:
        MORE = _or(MORE, {re.sub('[「」]', '', x['name']) for x in json.load(_f)['items'] if x['name']} if MORE else set())
except (OSError, ValueError, KeyError):
    pass
MOVES = _or(_or(_or(_or({a['name'] for a in arts.ARTS if a['name']}, arts.PARTS), set(arts.NAMED)), arts.NONAME), MORE)
ART_IDS = {a['id'] for a in arts.ARTS}
KINDS = {'finger', 'palm', 'fist', 'claw', 'leg', 'blade', 'sword', 'staff', 'spear', 'hammer', 'axe', 'whip', 'wheel', 'hook', 'dart', 'music', 'inner', 'melee'}
STYLES = _or(_or(KINDS, {a['style'] for a in arts.ARTS}), {'lockfinger', 'swordqi', 'firepalm', 'grapple', 'dual', 'lotus', 'bloodblade', 'bloodmist', 'dash', 'flystaff'})
LOOKS = {'monk', 'taoist', 'soldier', 'beggar', 'elder', 'child', 'merchant', 'lady', 'fighter', 'horse', 'beast', 'snake', 'bird'}
ROOM_STYLES = _or(_or({a[1] for a in AREAS.values()}, {k for k, _ in STYLE_HINT}), {'jiangnan'})
AREA_NAMES = {a[0] for a in AREAS.values()}
TIER = {n: t for _, n, t in reversed(TIERS)}
TIER_TEXT = {t for _, _, t in TIERS}
INNER = {'龙象功', '降妖伏魔咒', '小无相功', '北冥神功', '真气流转'}
POSTURES = {'stand', 'fight', 'faint', 'death', 'meditate', 'sleep'}
CATS = {'weapon', 'armor', 'med', 'book', 'misc'}
WEAR = {'head', 'cloth', 'body', 'corpse', 'money', *KINDS, *SLOT_CN}
UNITS = set('件枚两锭张文把柄套顶双副块颗粒本册卷只个株朵瓶包')
MONEY = re.compile('白银|黄金|铜钱|银票|金票')
ROW = re.compile('^[\\u4e00-\\u9fff]{0,8}$')
VALUE = re.compile('^(?:[+-]?\\d+(?:\\.\\d+)?%? ?(?:\\([+-]?\\d+(?:\\.\\d+)?%?(?:,[+-]?\\d+(?:\\.\\d+)?%?)*\\))?)?$')
HUES = set(range(1, 8))
LOAD = re.compile('^[零一二两三四五六七八九十百千万斤钱]{1,16}$')
SECTS = '武当 全真 华山 峨嵋 峨眉 古墓 灵鹫 丐帮 明教 日月 铁掌 白驼 星宿 神龙 少林 昆仑 铁剑门 云龙门 朝廷 逍遥 桃花 慕容 燕子坞 大理 密宗 血刀'.split()
ARM = {'sword', 'blade', 'staff', 'spear', 'whip', 'wheel', 'music', 'bow', 'hammer', 'axe', 'hook', 'dart'}
ARM_NAME = re.compile('^[\\u4e00-\\u9fff]{1,6}$')
_HAN, _INT, _TWO = ('[\\u4e00-\\u9fff]{1,10}', '\\d{1,15}', '\\d{1,5}/\\d{1,5}')
CARD = {**dict.fromkeys(('头衔', '姓名', '门派', '性别', '婚姻状况', '授业恩师', '级别'), _HAN), '称号': '[\\u4e00-\\u9fff]{1,8}(?: [\\u4e00-\\u9fff]{1,14})?', '': '出家人六根清静、不堕红尘！', '体重': '[零一二三四五六七八九十百千万两斤钱]{1,24}', '年龄': '[零一二三四五六七八九十百千]{1,8}岁(?:[零一二三四五六七八九十]{1,3}个月)?', '生辰': '[A-Z][a-z]{2} [A-Z][a-z]{2} \\d{1,2} \\d\\d:\\d\\d:\\d\\d \\d{4}', **dict.fromkeys(('力量', '才智', '体质', '身法'), _TWO), '潜能': f'{_INT}/{_INT}/{_INT}', **dict.fromkeys(('实战经验', '江湖阅历', '杀人总数', '杀死玩家', '杀死好人', '杀死坏人', '总死亡数', '离奇死亡', '兵器伤害'), _INT), **dict.fromkeys(('战斗攻击', '战斗防御'), f'{_INT}(?: [\\u4e00-\\u9fff]{{4}})?'), '盔甲保护': '\\d{1,9}\\(\\d{1,3}%\\)', '物理伤害': '\\d{1,9} - \\d{1,9}', '物理暴击': '\\d{1,3}\\.\\d%\\(\\d{1,4}\\.\\d%\\)'}
CARD2 = dict.fromkeys('内功增效效果 双重增效效果 战斗攻击等级 战斗闪避等级 战斗招架等级 战斗攻击加成 战斗闪避加成 战斗招架加成 战斗闪避几率 战斗招架几率 战斗破闪几率 战斗破招几率\n        招式伤害加成 武功伤害加成 物理伤害提高 金系伤害提高 木系伤害提高 水系伤害提高 火系伤害提高 土系伤害提高 所受物理伤害减少 所受物理伤害降低 所受五行伤害降低 物理暴击几率 物理暴击伤害\n        绝招命中几率 绝招看破几率 攻击连击几率 无视物理防御比例 无视五行防御比例 物理伤害免疫几率 五行伤害免疫几率 打坐速度提高 吐纳速度提高 疗伤效果提高 解毒效果提高'.split(), '-?\\d{1,7}(?:\\.\\d)?%?')
CARD, CARD2 = ({k: re.compile(v) for k, v in c.items()} for c in (CARD, CARD2))
SLAYER = re.compile('([\\u4e00-\\u9fff]{1,8})(?:\\([A-Za-z ]+\\))?$')
ART_KINDS = {k for x in sheet.GROUPS.values() for k in x['kind']}
SHORT = re.compile('[\\u4e00-\\u9fff]{1,8}(?:·[\\u4e00-\\u9fff]{1,6})?\\Z')
SEATS = '一二三四五六七八九'

class Shape:

    def __contains__(self, x):
        return isinstance(x, str) and bool(SHORT.match(x)) and (not COINS.search(x.replace('钱庄', ''))) and (not INSIDE.search(x)) and (not TALK.search(x))

def num(x):
    return x if isinstance(x, (int, float)) and (not isinstance(x, bool)) else None

def one(x, allowed):
    return x if isinstance(x, str) and x in allowed else None

def kin(x):
    return one(x, SPECIES) or ('unknown' if x else '')

def merge(s, t, d):
    if t in ('conn', 'hero', 'vitals', 'room', 'equip', 'cards', 'time', 'sky', 'mission', 'sheet', 'today', 'party', 'maze'):
        s[t] = d
    if t == 'room':
        s['people'] = []
    elif t == 'people':
        s['people'] = list(d['people'])
    elif t == 'person.enter':
        s['people'] = [*(s.get('people') or []), d]
    elif t == 'person.leave':
        i = whom(s, d)
        if i is not None:
            s['people'] = s['people'][:i] + s['people'][i + 1:]
    elif t == 'person.gear':
        s['people'] = [_or(p, {'worn': d['worn']}) if p.get('name') == d['name'] else p for p in s.get('people') or []]
    elif t == 'person.arm':
        l = s.get('people') or []
        i = max((i for i, p in enumerate(l) if p.get('name') == d['name']), default=None)
        if i is not None:
            s['people'] = [*l[:i], _or(l[i], {'weapon': d['weapon']}), *l[i + 1:]]
        if s.get('combat') and s['combat']['enemy']['name'] == d['name']:
            s['combat']['enemy']['weapon'] = d['weapon']
    elif t == 'posture':
        s['posture'] = d['posture']
    elif t == 'link':
        s['linked'] = d['linked']
    elif t == 'combat.start':
        s['combat'] = _or(_or({'dealt': 0, 'taken': 0}, d), {'enemy': dict(d['enemy'])})
    elif t == 'combat.end':
        s['combat'] = None
        s['effects'] = [e for e in s.get('effects') or [] if e['on'] == 'me']
    elif t == 'effect' and d.get('long'):
        s['effects'] = [e for e in s.get('effects') or [] if (e['on'], e['id'], e['name']) != (d['on'], d['id'], d['name'])] + ([{k: d[k] for k in ('on', 'id', 'name', 'until')}] if d['phase'] == 'on' else [])
    elif t == 'combat.damage' and s.get('combat'):
        s['combat']['taken' if d['on'] == 'me' else 'dealt'] += d.get('amount') or 0
    elif t == 'combat.condition' and s.get('combat') and (not d.get('name') or d['name'] == s['combat']['enemy']['name']):
        s['combat']['enemy'] = _or(s['combat']['enemy'], {'tier': d['tier'], 'tierText': d['tierText']})

def whom(s, d):
    return next((i for i, p in enumerate(s.get('people') or []) if (p.get('id') == d['id'] if d.get('id') else p.get('name') == d.get('name'))), None)
TITLES = {a['id']: a['name'] for a in arts.ARTS if a['ult'] and a['name']}
_CUSS = '(?:直娘贼|臭贼|臭书呆子|小书呆子|小王八蛋|死秃驴|老秃驴|小贱人|老匹夫|死牛鼻子|老贼尼|小贼尼|小贼秃|小妖女|小娘皮|贼婆娘|老杂毛|老童生|死老太婆)'
_ME = '(?:大和尚我|你爷爷我|老道我|老佛爷我|老夫子我|老娘|老子|本仙姑|大爷我|本相公|贫尼)'
TAUNTS = {'curse': re.compile(f'大胆狂徒，竟敢在这撒野！！|{_CUSS}！(?:怪你生不逢时，{_ME}今天看你极不顺眼，认命吧！！|明年的今天就是你的祭日，让{_ME}送你上路吧！！|你死期已到，今天就让{_ME}送你上西天吧！|你记好{_ME}的名字，死后到阴司去告我一状吧！！|别看你平时耀武扬威，今天{_ME}就要取你性命！！)'), 'rob': re.compile(f'[{GLYPH}]{{1,10}}在此！留下你们的钱财来！'), 'hit': re.compile('看招！'), 'glare': re.compile('哼！'), 'retort': re.compile(f'你活得不耐烦了，竟敢到铁掌帮来撒野！！！|{_ME}还会回来的，走着瞧．．．|左右是个死，{_ME}跟你拼了！|听说你要找我麻烦，今天就让我教训教训你！|大胆狂徒，受死吧！|小子，你东西丢了,命也拿来吧！！！|师兄，点子硬的很，我来帮你！！！|想要救木婉清？你去死吧！|想跑，认命吧！！！|想跑，还不乖乖就范！！！|杀人不过头点地，你一再苦苦向逼，大爷今天就和你拼个鱼死亡破。')}

class Cleaner:

    def __init__(self, no, account, world, name=None, sect=None, gender=None):
        self.no, self.account, self.world = (no, account and account.lower(), world)
        self.default = {'name': name if name and CJK.match(name) else '角色' + (SEATS[no - 1] if no <= len(SEATS) else str(no)), 'sect': sect, 'gender': gender}
        self.places = Shape() if getattr(world, 'blank', False) else _or({r['name'] for r in world.rooms.values()}, PLACES)
        self.names = Shape()
        self.npcs = Shape() if getattr(world, 'blank', False) else {n for r in world.rooms.values() for n in r['npcs']}
        self.moves = MOVES if MORE else Shape()
        self.ids, self.n, self.feed = ({}, 0, [])
        self.seats = {}

    @staticmethod
    def foe(name):
        return name if isinstance(name, str) and NAME.match(name) else '对手'

    def move(self, name):
        return name if isinstance(name, str) and KNACK.match(name) else one(name, arts.LEARNED['names']) or one(name, self.moves)

    def called(self, d):
        return self.move(d.get('name')) or (TITLES.get(d.get('art')) or arts.BLANK.get(d.get('kind'), '无名绝招') if d.get('ult') and (not d.get('follow')) else None)

    def guard(self, d):
        n = d.get('result') == 'parry' and self.move(d.get('name'))
        return {'name': n} if n else {}

    def pid(self, p):
        k = p.get('id') or p.get('name')
        if k not in self.ids:
            if len(self.ids) > 3000:
                self.ids = dict(list(self.ids.items())[1500:])
            self.n += 1
            self.ids[k] = 'p%d' % self.n
        return self.ids[k]

    @staticmethod
    def held(w):
        w = w if isinstance(w, dict) else {}
        k, n = (one(w.get('kind'), ARM), w.get('name'))
        return {'name': n if isinstance(n, str) and ARM_NAME.match(n) and (weapons.kind_of(n) == k) else None, 'kind': k} if k else None

    def person(self, p):
        n, ident, title = (p.get('name') or '', p.get('id'), p.get('title') or '')
        if (ident or '').lower() == self.account or n == self.name:
            return None
        if not NAME.match(n) or (ident and p.get('npc') and (not title) and (not p.get('species')) and (n not in self.npcs)):
            return None
        look = one(p.get('look'), LOOKS) or 'fighter'
        return _or({'id': self.pid(p), 'name': n, 'npc': bool(p.get('npc')), 'look': look, 'species': kin(p.get('species')), 'state': one(p.get('state'), {'fight', 'offline', 'idle', 'faint'}), 'weapon': self.held(p.get('weapon')), 'worn': self.worn(p.get('worn')), 'title': self.sect(title)}, self.face(p.get('face')))

    @staticmethod
    def face(f):
        f = f if isinstance(f, dict) else {}
        y = f.get('years')
        o = _or(gender.look(f) or {}, {'years': y} if type(y) is int and 0 < y < 1000 else {})
        return {'face': o} if o else {}

    @staticmethod
    def worn(w):
        return {k: n for k, n in (w or {}).items() if k in SLOT_CN and isinstance(n, str) and ITEM.match(n)}

    @staticmethod
    def sect(title):
        t = re.split('「', title)[0]
        s = next((x for x in SECTS if x in t), '')
        return s + ('弟子' if re.search('第.{1,4}代|弟子|家臣', t) else '')
    name = property(lambda self: self._name if getattr(self, '_name', None) else self.default['name'])

    def hero(self, h):
        h = h or {}
        n = h.get('name')
        self._name = n if isinstance(n, str) and CJK.match(n) else None
        s, g = (h.get('sect'), h.get('gender'))
        return {'name': self.name, 'sect': s if isinstance(s, str) and CJK.match(s) else self.default['sect'], 'gender': one(g, {'男性', '女性'}) or self.default['gender'], 'level': num(h.get('level')), **{k: num(h.get(k)) for k in ('attack', 'defense', 'armor', 'weaponDamage')}, **self.face(h.get('face'))}

    def vitals(self, v):
        v = v or {}
        bar = lambda x: {'cur': num(x.get('cur')), 'max': num(x.get('max'))} if isinstance(x, dict) else None
        return {k: bar(v.get(k)) for k in ('qi', 'jing', 'neili', 'food', 'water')}

    def place(self, i):
        r = self.world.rooms.get(i) if isinstance(i, int) else None
        if not r:
            return None
        a = AREAS.get(r['area'])
        return {'id': i, 'name': r['name'], 'area': a[0] if a else ''}

    def off_map(self, p):
        n = one((p or {}).get('name'), self.names)
        return {'id': None, 'name': n, 'area': maze_of(n) or one(p.get('area'), AREA_NAMES) or ''} if n else None

    def exits(self, l):
        return [{'dir': e['dir'], 'dirName': DIR_CN[e['dir']], 'to': e['to'] if e.get('to') in self.world.rooms else None, 'name': one(e.get('name'), self.places) or '', 'type': e['type'] if re.fullmatch('[a-z]{2,12}', e.get('type') or '') else 'road', 'indoor': bool(e.get('indoor'))} for e in l or [] if e.get('dir') in DIR_CN]

    def room(self, r):
        r = r or {}
        i = r.get('id')
        via = r.get('via')
        src = self.world.view(i) if i in self.world.rooms else r
        area = src.get('area') if src.get('area') in AREAS else None
        return {'id': i if i in self.world.rooms else None, 'name': one(src.get('name'), self.places if i in self.world.rooms else self.names) or '', 'maze': None if i in self.world.rooms else maze_of(src.get('name')), 'area': area, 'areaName': one(src.get('areaName'), AREA_NAMES) or '', 'style': one(src.get('style'), ROOM_STYLES) or 'north', 'type': src['type'] if re.fullmatch('[a-z]{2,12}', src.get('type') or '') else 'road', 'indoor': bool(src.get('indoor')), 'exits': self.exits(src.get('exits')), 'via': via if via in DIR_CN or via == 'fly' else None, 'moved': bool(r.get('moved'))}

    @staticmethod
    def maze(m):
        n = one((m or {}).get('name'), mazes.NAMES)
        v = mazes.view_ok(m.get('map')) if n else None
        at = mazes.cell(m.get('at')) if v else None
        return {'name': n, **{k: num(m.get(k)) for k in ('floor', 'grade', 'steps', 'kills', 'since')}, 'at': list(at) if at and max(at) < v['w'] else None, 'map': v} if n else None

    def item(self, x):
        n = x.get('name')
        if not isinstance(n, str) or not ITEM.match(n) or MONEY.search(n):
            return None
        return _or({'name': n, 'n': num(x.get('n')) or 1, 'unit': one(x.get('unit'), UNITS), 'cat': one(x.get('cat'), CATS), 'kind': one(x.get('kind'), WEAR), 'slot': one(x.get('slot'), SLOT_CN)}, {'q': x['q']} if x.get('q') in HUES else {})

    def equip(self, e):
        e = e or {}
        items = lambda l: [y for y in map(self.item, l or []) if y]
        load = e.get('load') or {}
        w = items([e['weapon']] if e.get('weapon') else [])
        worn, bag = (items(e.get('worn')), items(e.get('bag')))
        have = {x['name'] for x in w + worn + bag}
        return {'known': bool(e.get('known')), 'weapon': w[0] if w else None, 'worn': worn, 'bag': bag, 'stats': {n: self.rows(r) for n, r in (e.get('stats') or {}).items() if n in have}, 'load': {'text': load['text'], 'pct': num(load.get('pct'))} if LOAD.match(load.get('text') or '') else None}

    def cards(self, l, e):
        e = e or {}
        have = {x.get('name') for x in [e.get('weapon') or {}, *(e.get('worn') or []), *(e.get('bag') or [])]}
        return [{'name': c['name'], 'q': c['q'] if c.get('q') in HUES else None, 'rows': self.rows(c.get('rows'))} for c in l or [] if c.get('name') in have and ITEM.match(c['name'])]

    @staticmethod
    def rows(l):
        return [[a, k, v] for a, k, v in l or [] if ROW.match(a or '') and k and ROW.match(k) and VALUE.match(v or '')]

    def time(self, t, now):
        if not t:
            return None
        m = (t['base'] + max(0, now - t['readAt'])) % 1440 if num(t.get('base')) is not None and num(t.get('readAt')) is not None else num(t.get('minutes'))
        return None if m is None else {'minutes': int(m), 'rate': 1}

    def sky(self, s):
        s = s or {}
        w = one(s.get('weather'), WEATHER_CN)
        return {'phase': one(s.get('phase'), {'night', 'dawn', 'day', 'dusk'}), 'weather': w, 'weatherText': WEATHER_CN.get(w)}

    def mission(self, m):
        m = m or {}
        i = one(m.get('id'), MISSIONS)
        if not i and (not (m.get('id') and MISSIONS)):
            return None
        if not i:
            m = {k: m.get(k) for k in ('wait', 'say')}
        t = m.get('target')
        return {'id': i or 'other', 'name': MISSIONS.get(i, '忙别的事'), 'done': num(m.get('done')), 'limit': num(m.get('limit')), 'double': bool(m.get('double')), 'target': t if isinstance(t, str) and NAME.match(t) else None, 'place': self.place((m.get('place') or {}).get('id')), 'wait': self.wait(m.get('wait')), 'say': self.say(m.get('say'))}

    def today(self, t):
        if not isinstance(t, dict) or num(t.get('day')) is None:
            return None
        n = lambda x: {k: num(x.get(k)) or 0 for k in ('ok', 'fail', 'cut')}

        def spot(p):
            return p if isinstance(p, str) and all((x in self.places or x in AREA_NAMES for x in p.split('·'))) else None
        return {'day': t['day'], 'since': num(t.get('since')), **n(t), 'kinds': [{'id': k['id'], 'name': MISSIONS[k['id']], **n(k)} for k in t.get('kinds') or [] if one(k.get('id'), MISSIONS)], 'open': [{'id': o['id'], 'name': MISSIONS[o['id']], 'target': o['target'] if isinstance(o.get('target'), str) and NAME.match(o['target']) else None, 'place': spot(o.get('place')), 'took': o['took'], 'limit': num(o.get('limit'))} for o in t.get('open') or [] if one(o.get('id'), MISSIONS) and num(o.get('took')) is not None]}

    def party(self, p):
        p = p if isinstance(p, dict) else {}
        l, r = ([], p.get('round') if isinstance(p.get('round'), dict) else {})
        for m in p.get('mates') or []:
            n = m.get('name')
            no = self.seats.get(m.get('id'))
            x = {'no': no, 'name': n if isinstance(n, str) and NAME.match(n) else '队友', 'lead': bool(m.get('lead')), 'me': bool(m.get('me'))}
            if no:
                j = m.get('job') or {}
                i = one(j.get('id'), MISSIONS)
                t = j.get('target')
                x = _or(x, {'online': bool(m.get('online')), 'place': self.place((m.get('place') or {}).get('id')) or self.off_map(m.get('place')), 'foe': self.foe(m['foe']) if m.get('foe') else None, 'job': {'id': i, 'name': MISSIONS[i], 'target': t if isinstance(t, str) and NAME.match(t) else None} if i else {'id': 'other', 'name': '忙别的事', 'target': None} if j.get('id') and MISSIONS else None})
            l.append(x)
        t = p.get('tt') if isinstance(p.get('tt'), dict) else {}
        i, n = (one((t.get('next') or {}).get('id'), MISSIONS), num(t.get('nth')))
        return _or({'tt': {'nth': n, 'next': {'id': i, 'name': MISSIONS[i]}}} if l and i and n else {}, {'mates': l, 'round': {'done': r['done'], 'of': r['of'], 'now': bool(r.get('now'))} if l and type(r.get('done')) is int and (type(r.get('of')) is int) else None})

    def wait(self, w):
        t = (w or {}).get('text')
        if not isinstance(t, str) or not WAIT.match(t) or num(w.get('since')) is None:
            return None
        return {'since': w['since'], 'until': num(w.get('until')), 'text': t}

    def say(self, w):
        t = (w or {}).get('text')
        return {'until': num(w.get('until')), 'text': t} if isinstance(t, str) and SAY.match(t) else None

    def sheet(self, d):
        d = d or {}
        han = lambda x, n: x if isinstance(x, str) and re.fullmatch('[一-鿿]{1,%d}' % n, x) else None

        def part(k, f, key):
            p = d.get(k)
            return {'at': num(p.get('at')), key: [y for y in map(f, p.get(key) or []) if y]} if p else None

        def art(x):
            return {'name': x['name'], 'desc': han(x.get('desc'), 8) or '', 'level': num(x.get('level')), 'points': num(x.get('points')), 'on': bool(x.get('on')), 'group': one(x.get('group'), set(sheet.ORDER)) or sheet.OTHER, 'kind': [k for k in x.get('kind') or [] if k in ART_KINDS]} if han(x.get('name'), 12) else None

        def used(x):
            return {'slot': x['slot'], 'name': x['name'], 'level': num(x.get('level'))} if han(x.get('slot'), 4) and han(x.get('name'), 12) else None

        def row(table):

            def f(r):
                k, v = r
                if k == '上次被杀' and table is CARD:
                    m = SLAYER.search(v)
                    return [k, m[1]] if m else None
                return [k, v] if k in table and table[k].fullmatch(v) else None
            return f
        return {'skills': part('skills', art, 'list'), 'enable': part('enable', used, 'list'), 'score': part('score', row(CARD), 'rows'), 'score2': part('score2', row(CARD2), 'rows')}

    def enemy(self, e, s):
        n = e.get('name')
        i = whom(s, {'name': n})
        tier = e.get('tier') if e.get('tier') in TIER else None
        p = self.person(s['people'][i]) if i is not None else None
        return _or({'id': p and p['id'], 'name': self.foe(n), 'npc': p['npc'] if p else True, 'look': one(e.get('look'), LOOKS) or 'fighter', 'species': kin(e.get('species')), 'weapon': self.held(e.get('weapon')), 'tier': tier, 'tierText': one(e.get('tierText'), TIER_TEXT) if tier is not None else None}, self.face(e.get('face')))

    def online(self, s):
        return {'online': s.get('linked') is not False and (s.get('conn') or {}).get('state') == 'online'}

    def snapshot(self, s, now):
        h = self.hero(s.get('hero'))
        c = s.get('combat')
        return {'no': self.no, 'hero': h, 'conn': self.online(s), 'vitals': self.vitals(s.get('vitals')), 'room': self.room(s.get('room')), 'people': [q for q in map(self.person, s.get('people') or []) if q], 'equip': self.equip(s.get('equip')), 'cards': self.cards(s.get('cards'), s.get('equip')), 'time': self.time(s.get('time'), now), 'sky': self.sky(s.get('sky')), 'mission': self.mission(s.get('mission')), 'sheet': self.sheet(s.get('sheet')), 'today': self.today(s.get('today')), 'party': self.party(s.get('party')), 'maze': self.maze(s.get('maze')), 'posture': one(s.get('posture'), POSTURES) or 'stand', 'combat': {'enemy': self.enemy(c['enemy'], s), 'dealt': num(c.get('dealt')) or 0, 'taken': num(c.get('taken')) or 0} if c else None, 'feed': list(self.feed), 'effects': [_or(q, {'secs': round(e['until'] - now, 1)}) for e in s.get('effects') or [] if e['until'] > now for q in [self.effect(e)] if q]}

    def event(self, s, t, d, now):
        i = whom(s, d) if t == 'person.leave' else None
        gone = self.person(s['people'][i]) if i is not None else None
        fighting, foe = (s.get('combat'), (s.get('combat') or {}).get('enemy', {}).get('name'))
        had = self.cards(s.get('cards'), s.get('equip')) if t == 'equip' else None
        job = (s.get('mission') or {}).get('id')
        merge(s, t, d)
        out = []
        if t in ('conn', 'link'):
            out.append(('conn', self.online(s)))
        elif t == 'hero':
            out.append((t, self.hero(d)))
        elif t == 'cards':
            out.append((t, self.cards(d, s.get('equip'))))
        elif t in ('vitals', 'room', 'equip', 'sky', 'mission', 'sheet', 'today', 'party', 'maze'):
            out.append((t, getattr(self, t)(d)))
        elif t == 'time':
            out.append((t, self.time(d, now)))
        elif t == 'people':
            out.append((t, {'people': [q for q in map(self.person, s['people']) if q]}))
        elif t == 'person.enter':
            q = self.person(d)
            q and out.append((t, q))
        elif t == 'person.leave' and gone:
            out.append((t, {'id': gone['id'], 'name': gone['name'], 'to': one(d.get('to'), DIR_CN), 'dead': bool(d.get('dead'))}))
        elif t == 'person.gear':
            q = next((q for p in s.get('people') or [] if p.get('name') == d.get('name') for q in [self.person(p)] if q), None)
            q and out.append((t, {'name': q['name'], 'worn': q['worn']}))
        elif t == 'person.arm':
            q = next((q for p in reversed(s.get('people') or []) if p.get('name') == d.get('name') for q in [self.person(p)] if q), None)
            if q or d.get('name') == foe:
                out.append((t, {'name': q['name'] if q else self.foe(foe), 'weapon': self.held(d.get('weapon'))}))
        elif t == 'posture':
            out.append((t, {'posture': one(d.get('posture'), POSTURES) or 'stand'}))
        elif t == 'inner':
            out.append((t, {'on': self.side(d.get('on')), 'phase': one(d.get('phase'), {'breath', 'up', 'end', 'shield'}), 'name': one(d.get('name'), INNER)}))
        elif t == 'effect':
            e = self.effect(d)
            e and out.append((t, _or(_or(_or(e, {'phase': 'end' if d.get('phase') == 'end' else 'on', 'secs': num(d.get('secs')) or 0}), {'long': True} if d.get('long') else {}), {'other': self.foe(d['other'])} if d.get('other') else {})))
        elif t == 'combat.start':
            out.append((t, {'enemy': self.enemy(d['enemy'], s), 'dealt': num(d.get('dealt')) or 0, 'taken': num(d.get('taken')) or 0}))
        elif t == 'combat.end':
            out.append((t, {'result': one(d.get('result'), {'win', 'enemy_left', 'left', 'faint', 'death', 'stop', 'timeout', 'offline'})}))
        elif t in ('combat.move', 'combat.result', 'combat.damage', 'combat.heal', 'combat.art_end', 'combat.condition') and fighting:
            if t == 'combat.condition':
                if d.get('name') and d['name'] != foe:
                    return []
                e = self.enemy(s['combat']['enemy'], s)
                out.append((t, {'tier': e['tier'], 'tierText': e['tierText']}))
            elif t == 'combat.move':
                me = d.get('by') == 'me'
                m = {'by': 'me' if me else 'enemy', 'actor': self.name if me else self.foe(d.get('actor') if d.get('other') else foe), 'name': self.called(d), 'kind': one(d.get('kind'), KINDS) or 'melee', 'style': one(d.get('style'), STYLES), 'art': one(d.get('art'), ART_IDS)}
                out.append((t, _or(m, {k: True for k in ('ult', 'follow', 'multi', 'chain', 'thrown', 'other', 'auto') if d.get(k)})))
            elif t == 'combat.result':
                out.append((t, _or({'on': self.side(d.get('on')), 'result': one(d.get('result'), {'hit', 'dodge', 'parry', 'control'})}, self.guard(d))))
            elif t == 'combat.damage':
                out.append((t, _or({'on': self.side(d.get('on')), 'amount': num(d.get('amount')), 'crit': bool(d.get('crit'))}, {'other': self.foe(d['other'])} if d.get('other') else {})))
            elif t == 'combat.heal':
                out.append((t, {'on': self.side(d.get('on'))}))
            else:
                out.append((t, {'by': self.side(d.get('by')), 'art': one(d.get('art'), ART_IDS)}))
        elif t == 'taunt':
            k, x = (d.get('kind'), d.get('text'))
            if k in TAUNTS and isinstance(x, str) and TAUNTS[k].fullmatch(x):
                who = lambda n: n if n in ('me', '') else 'me' if n == self.name else self.foe(n)
                out.append((t, {'actor': who(d.get('actor')), 'target': who(d.get('target')), 'text': x, 'kind': k}))
        elif t.startswith('side.'):
            out += self.aside(t, d)
        elif t in ('faint', 'death') and d.get('who') == 'me':
            out.append((t, {'who': 'me'}))
        if t == 'equip':
            has = self.cards(s.get('cards'), s.get('equip'))
            if has != had:
                out.append(('cards', has))
        w = self.words(t, d, foe, job)
        if w:
            self.feed = [*self.feed, w][-6:]
            out.append(('feed', w))
        return out

    def aside(self, t, d):
        team = one(d.get('team'), {'ally', 'foe'})
        no = {'ally': 'foe', 'foe': 'ally'}
        who = lambda n, side: self.foe(n) if self.foe(n) == n else '队友' if side == 'ally' else '对手'
        if not team:
            return []
        if t == 'side.move':
            m = {'actor': who(d.get('actor'), team), 'target': who(d['target'], no[team]) if d.get('target') else None, 'team': team, 'name': self.called(d), 'kind': one(d.get('kind'), KINDS) or 'melee', 'style': one(d.get('style'), STYLES), 'art': one(d.get('art'), ART_IDS)}
            return [(t, _or(m, {k: True for k in ('ult', 'follow', 'multi', 'auto') if d.get(k)}))]
        on = {'on': who(d.get('on'), team), 'team': team}
        by = {'by': who(d.get('by'), no[team])}
        if t == 'side.result':
            return [(t, _or(_or(_or(by, on), {'result': one(d.get('result'), {'hit', 'dodge', 'parry', 'control'})}), self.guard(d)))]
        if t == 'side.damage':
            return [(t, _or(_or(by, on), {'amount': num(d.get('amount')), 'crit': bool(d.get('crit'))}))]
        if t == 'side.inner':
            return [(t, _or(on, {'phase': one(d.get('phase'), {'breath', 'up', 'end', 'shield'}), 'name': one(d.get('name'), INNER)}))]
        if t == 'side.effect':
            e = self.effect(d)
            return [(t, _or(_or(e, on), {'secs': num(d.get('secs')) or 0}))] if e else []
        return []

    def effect(self, e):
        i = one(e.get('id'), arts.EFFECT_IDS)
        n = one(e.get('name'), _or(arts.EFFECT_NAMES, arts.POISONS)) or ('中毒' if i == 'poison' else None)
        return {'on': self.side(e.get('on')), 'id': i, 'name': n} if i and n else None

    @staticmethod
    def side(x):
        return 'me' if x == 'me' else 'enemy'

    def words(self, t, d, foe, job):
        if t == 'combat.start':
            return {'kind': 'fight', 'text': '和%s交上了手' % self.foe(d['enemy'].get('name'))}
        if t == 'combat.end' and d.get('result') == 'win':
            return {'kind': 'reward', 'text': '打倒了%s' % self.foe(foe)}
        if t == 'combat.move' and d.get('ult') and (not d.get('follow')):
            return {'kind': 'fight', 'text': '%s使出「%s」' % (self.name if d.get('by') == 'me' else self.foe(d.get('actor') if d.get('other') else foe), self.called(d))}
        if t == 'side.move' and d.get('ult') and (not d.get('follow')):
            return {'kind': 'fight', 'text': '%s使出「%s」' % (self.foe(d.get('actor')) if self.foe(d.get('actor')) == d.get('actor') else '队友' if d.get('team') == 'ally' else '对手', self.called(d))}
        if t in ('faint', 'death') and d.get('who') == 'me':
            return {'kind': 'danger', 'text': '%s%s' % (self.name, '昏了过去' if t == 'faint' else '倒下了')}
        if t == 'mission' and d.get('id') != job and (d.get('id') in MISSIONS) and str(d['id']).startswith(('mission_', 'tiaozhan', 'maze')):
            return {'kind': 'job', 'text': '去做' + MISSIONS[d['id']]}
