"""把执行层的原始事件（文字行、角色命令、角色变量）变成语义事件和一份当前快照。

只写游戏文字里确实出现过的内容；没有出现的字段保持 None，由界面显示“未知”。
feed(事件) 返回 [(类型, 数据), ...]。类型见 docs/protocol.md。
"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import re
import time as _time
from collections import deque
from species import VETTED, is_player, is_thing, species
import arts
import cards
import gender
import sheet
import weapons
from world import LONG, norm_dir
try:
    from atlas import CHORES, DAILY, MISSIONS
except ImportError:
    CHORES, DAILY, MISSIONS = (set(), [], {})
SGR, PLAIN_SGR = (re.compile('\\x1b\\[([0-9;]*)m'), {'', '0', '00', '37;0'})
ANSI = re.compile('\\x1b\\[[0-9;?]*[A-Za-z]')
PROMPT = re.compile('^(?:> ?)+')
IPV4 = re.compile('\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b')
CN = _or({c: i for i, c in enumerate('零一二三四五六七八九')}, {'两': 2})

def cn_num(s):
    """中文数字 → int；认不出返回 None。"""
    if s.isdigit():
        return int(s)
    total = sec = n = 0
    for c in s:
        if c in CN:
            n = CN[c]
        elif c in '十百千':
            sec += (n or (1 if c == '十' else 0)) * {'十': 10, '百': 100, '千': 1000}[c]
            n = 0
        elif c == '万':
            total = (total + sec + n) * 10000
            sec = n = 0
        elif c == '亿':
            total = (total + sec + n) * 10 ** 8
            sec = n = 0
        else:
            return None
    return total + sec + n
TIERS = [('充满活力，一点也不累', 9, '充满活力'), ('似乎有些疲惫，但是仍然十分有活力', 8, '略显疲惫'), ('看起来可能有些累了', 7, '有些累了'), ('动作似乎开始有点不太灵光', 6, '动作迟滞'), ('气喘嘘嘘', 5, '气喘吁吁'), ('似乎十分疲惫', 4, '十分疲惫'), ('头重脚轻', 3, '头重脚轻'), ('力不从心', 2, '力不从心'), ('摇头晃脑', 1, '摇摇欲倒'), ('半昏迷', 0, '半昏迷'), ('气血充盈', 9, '气血充盈'), ('似乎受了点轻伤', 8, '受了轻伤'), ('受了几处伤', 6, '受了几处伤'), ('受伤不轻', 5, '受伤不轻'), ('伤势不轻', 4, '伤势不轻'), ('受了相当重的伤', 3, '身受重伤'), ('伤势过重', 2, '伤势过重'), ('奄奄一息', 1, '奄奄一息'), ('生命垂危', 1, '生命垂危')]

def tier_of(text):
    for k, v, short in TIERS:
        if k in text:
            return (v, short)
    return None
KINDS = [('finger', '食指|中指|拇指|指影|指尖|两指|指力|无形剑气|一指|戳'), ('music', '歌声|箫声|笛声|琴声|梵唱|曲声|啸声'), ('palm', '火焰刀|无形刀气|双手合十|掌缘|双掌'), ('claw', '爪|五指成钩|抓向'), ('palm', '掌'), ('fist', '拳'), ('leg', '腿|踢|飞脚'), ('dart', '暗器|飞镖|银针|毒针|金针|钢镖|石子|碧磷'), ('staff', '杖|棍|棒'), ('whip', '鞭|绫|拂尘'), ('spear', '枪|戟|矛'), ('hammer', '锤(?![去」]|$)|杵'), ('wheel', '轮|钹'), ('axe', '斧'), ('blade', '刀'), ('sword', '剑|刺出'), ('inner', '真气|内力|内劲|气浪|罡气')]
KINDS = [(k, re.compile(r)) for k, r in KINDS]
KIND_CN = {'finger': '指法', 'music': '音律', 'claw': '爪法', 'palm': '掌法', 'fist': '拳法', 'leg': '腿法', 'dart': '暗器', 'staff': '杖法', 'whip': '鞭法', 'spear': '枪法', 'hammer': '锤法', 'wheel': '轮法', 'axe': '斧法', 'blade': '刀法', 'sword': '剑法', 'inner': '内功', 'melee': '近身'}
ITEM_KINDS = [('sword', '剑'), ('blade', '刀'), ('staff', '杖|棍|棒'), ('music', '箫|笛|琴'), ('wheel', '轮'), ('hammer', '锤|杵'), ('whip', '鞭|拂尘|绫'), ('spear', '枪|戟|矛'), ('axe', '斧'), ('hook', '钩'), ('dart', '镖|针|石子')]
SLOT_BY_PREFIX = {'身穿': 'cloth', '装备': 'armor', '脚穿': 'boots', '手套': 'hands', '头戴': 'head', '佩戴': 'trinket', '腰系': 'belt', '披着': 'cloak', '披风': 'cloak', '背负': 'back', '护腕': 'hands', '护臂': 'hands', '盾牌': 'shield', '戒指': 'ring', '指套': 'ring', '项链': 'neck', '面具': 'face', '左手': 'weapon', '右手': 'weapon', '腰带': 'belt', '颈戴': 'neck'}
SLOT_CN = {'weapon': '兵器', 'cloth': '衣服', 'armor': '战衣', 'boots': '鞋靴', 'hands': '护手', 'head': '头冠', 'trinket': '佩饰', 'belt': '腰带', 'cloak': '披风', 'back': '背负', 'shield': '盾牌', 'ring': '戒指', 'neck': '颈饰', 'face': '面具'}
LOOKS = [('robe', '袈裟|僧袍|道袍|长袍|长衫|布衣|绸衣'), ('armor', '战衣|甲|铠'), ('fur', '皮|裘|貂')]
SLOT_BY_NAME = [(k, re.compile(r)) for k, r in (('head', '帽|冠$|盔|巾$|斗笠'), ('boots', '靴|鞋|履'), ('hands', '护手|护腕|护臂|手套'), ('ring', '戒指|指环|扳指'), ('neck', '项链|项圈'), ('trinket', '勋章|玉佩|香囊'), ('cloak', '披风|斗篷'), ('belt', '腰带'), ('shield', '盾'), ('face', '面具'), ('armor', '战衣|甲$|铠'), ('cloth', '衣$|袍$|衫$|裙$|袄$|袈裟|裘$'))]
WEAPONS = {k for k, _ in ITEM_KINDS}
BOOK = re.compile('书$|经$|谱$|诀$|秘[籍笈]|心法|图解|要旨|残[篇页]|下册|上册')
MED = re.compile('丹$|药|膏$|散$|人参|何首乌|雄黄|蛇胆|灵芝|雪莲|丸$')
COUNTED = re.compile('^([零一二三四五六七八九十百千万两]+)(两|枚|锭|张|文)(白银|黄金|铜钱|银票|金票)$')

def slot_of(name):
    return next((k for k, r in SLOT_BY_NAME if r.search(name)), None)

def category(name):
    """行囊分页：weapon 兵器、armor 防具、med 丹药、book 书、misc 杂物。只看名字。"""
    if BOOK.search(name) and (not re.search('文书$', name)):
        return 'book'
    if slot_of(name):
        return 'armor'
    if item_kind(name) in WEAPONS:
        return 'weapon'
    return 'med' if MED.search(name) else 'misc'
GEMS = {'jewel', 'jade', 'amber', 'agate', 'crystal', 'grayjade'}

def is_gear(name, iid=None):
    """有属性可看的东西：兵器、防具、宝石。"""
    return iid in GEMS or category(name) in ('weapon', 'armor')

def item_kind(name):
    for k, r in ITEM_KINDS:
        if re.search(r, name) and (not re.search('鞘|谱|经$|诀|战衣|护手|战靴|战帽|令$', name)):
            return k
    if re.search('尸体|骸骨|男尸|女尸', name):
        return 'corpse'
    if re.search('白银|黄金|铜钱|银票|金票', name):
        return 'money'
    if re.search('战衣|袈裟|袍|甲$|衫|裙|衣$|铠', name):
        return 'cloth'
    if re.search('帽|冠|盔|巾$', name):
        return 'head'
    if re.search('靴|鞋|履', name):
        return 'boots'
    if re.search('护手|护腕|护臂|手套', name):
        return 'hands'
    if re.search('留言板|公告|榜|板$', name):
        return 'board'
    if re.search('柜|箱|盒|袋|壶|桌|椅|匾|钟|鼎|炉|碑|像$', name):
        return 'fixture'
    if re.search('包子|鸡|酒|水|茶|饭|果|干粮|丹|药|膏|散$|花$|黄$', name):
        return 'supply'
    return 'thing'
ANIMAL = re.compile('马$|狗|犬|狼|虎|豹|蛇|蟒|猴|猿|鹿|兔|鸟|鹰|雕|鹤|雀|鸡$|鸭|鹅|牛|羊|猪|熊|狐|貂|驴|骡|骆驼|鱼|龟|蜂|蝎|蜘蛛|蜈蚣|蟾|乌鸦|燕子$|鸽|象$|狮|獒|蝴蝶|怪$')

def look_of(name, title=''):
    """给人物选外观类别（不是识别身份）。"""
    s = title + name
    if ANIMAL.search(name) and len(name) <= 6:
        for k, r in (('horse', '马|驴|骡|骆驼'), ('snake', '蛇|蟒'), ('bird', '鸟|鹰|雕|鹤|雀|鸡|鸭|鹅|乌鸦|燕|鸽|蜂|蝶'), ('beast', '.')):
            if re.search(r, name):
                return k
    for k, r in (('monk', '和尚|僧|喇嘛|头陀|禅师|大师|少林弟子|方丈|尼姑|师太|神尼|比丘|法王|罗汉|沙弥'), ('taoist', '道士|道长|道姑|真人|道童|全真|武当'), ('soldier', '官兵|宋兵|武将|士兵|侍卫|卫士|将军|亲兵|元兵|清兵|捕快|衙役|门卫|守军|都尉'), ('beggar', '丐|乞'), ('elder', '老者|老人|老头|老汉|婆|翁|老太'), ('child', '小孩|童|女孩|男孩'), ('merchant', '掌柜|老板|小二|商人|小贩|伙计|马夫|挑夫|店主|铁匠|裁缝|庄客|家丁|丫鬟|侍女'), ('lady', '姑娘|夫人|小姐|仙子|女子|少女|妇|娘$|女弟子|公主|王语嫣|小昭|黄蓉|小龙女|郡主|圣女')):
        if re.search(r, s):
            return k
    return 'monk' if re.match('(?:仪[和文清琳质]|灭绝|九难|定[逸闲静])$', name) else 'taoist' if name in ('孙不二', '李莫愁') else 'fighter'
SHICHEN = '子丑寅卯辰巳午未申酉戌亥'
PHASES = [(5 * 60, 'night'), (7 * 60, 'dawn'), (17 * 60, 'day'), (19 * 60, 'dusk'), (24 * 60 + 1, 'night')]
PHASE_CN = {'night': '夜里', 'dawn': '清晨', 'day': '白天', 'dusk': '黄昏'}
SKY = [('dawn', '天渐渐亮|东方.{0,8}(发白|微曦|泛白|鱼肚|升起)|晨光|朝阳|旭日|清晨|破晓'), ('dusk', '夕阳|傍晚|黄昏|西方的地平线|天色渐暗|晚霞|太阳.{0,6}(落|西沉|下山)|天渐渐(黑|暗)'), ('night', '夜幕|夜晚|夜色|深夜|午夜|月亮|明月|星光|星空|繁星|满天星|夜空|月光|夜里'), ('day', '正午|中午|烈日|太阳|阳光|当空|白天|早晨|上午|下午|日头')]
SKY = [(k, re.compile(r)) for k, r in SKY]
SKYLINE = re.compile('^\\s*(?:天|太阳|东方|西方|夕阳|夜|月|现在是?(?:正午|中午|傍晚|深夜|午夜|清晨)|一轮|满天|繁星|乌云|雨|雪|天空|正午|傍晚|午夜|夜幕|晴|阴|明月)[^「」『』:：]{3,60}[。！]$')
WEATHER = [('storm', '雷|暴雨|狂风'), ('rain', '(?<!风)雨(?!剑|衣|杖|伞)'), ('snow', '(下|飘|大|鹅毛|小)着?.{0,4}雪|雪花'), ('fog', '大雾|浓雾|雾气'), ('cloud', '乌云|阴沉|阴云|云层|多云'), ('clear', '晴|万里无云|没有(一丝|一点)云')]
WEATHER = [(k, re.compile(r)) for k, r in WEATHER]
WEATHER_CN = {'storm': '雷雨', 'rain': '下雨', 'snow': '下雪', 'fog': '起雾', 'cloud': '多云', 'clear': '晴'}

def job_of(doing):
    """李四的组队任务，角色报的是旧脚本的名字 mission_ttask2。"""
    return 'mission_ttask' if doing == 'mission_ttask2' else doing or None
DAILY_KEEP = 6 * 3600
MOVES = _or(set(LONG), set(LONG.values()))
CLOSE_COMBAT = 20

def hues(raw, names):
    """一行里几样东西的名字各是什么颜色（游戏的颜色 1-7，没上色是 None）。按先后找，同名的才不会混。"""
    col, text, at = (None, '', [])
    pos = 0
    for m in [*SGR.finditer(raw), None]:
        t = ANSI.sub('', raw[pos:m.start() if m else None])
        text += t
        at += [col] * len(t)
        if not m:
            break
        pos = m.end()
        k = [x for x in re.split('[;]', m[1]) if x]
        c = next((int(x) - 30 for x in reversed(k) if re.match('^3[1-7]$', x)), None)
        col = c if c or not k or '0' in k else col
    out, i = ([], 0)
    for n in names:
        j = text.find(n + '(', i)
        out.append(at[j] if j >= 0 else None)
        i = j + len(n) if j >= 0 else i
    return out

def tinted(raw):
    """整句带颜色：带色的字占一半以上。只有兵器名带色的不算。"""
    if '\x1b' not in raw:
        return False
    on, pos, n, k = (False, 0, 0, 0)
    for m in [*SGR.finditer(raw), None]:
        s = len(ANSI.sub('', raw[pos:m.start() if m else None]).strip(' >\r\n'))
        n += s
        k += s if on else 0
        if m:
            on, pos = (m[1] not in PLAIN_SGR, m.end())
    return n > 0 and k * 2 >= n

class Parser:

    def __init__(self, world, airport=None, clock=_time.time):
        self.w, self.airport, self.clock = (world, airport or {}, clock)
        self.known_npcs = {n for r in world.rooms.values() for n in r['npcs']} if world else set()
        self.talkers = {}
        self.kinds, self.odd = ({}, {})
        self.pending = deque(maxlen=60)
        self.held = ''
        self.block = None
        self.mode = None
        self.card = None
        self.full = ''
        self.said = deque(maxlen=4)
        self.outfits = {}
        self.arms = {}
        self.reward = None
        self.move_buf = None
        self.bot = {}
        self.seq = 0
        self.last_combat = 0
        self.just_look = 0
        self.chained = 0
        self.multi = None
        self.foes = {}
        self.sides, self.aims = ({}, {})
        self.opened = None
        self.act = None
        self.wind = None
        self.tint = False
        self.new_arts = {}
        self.unnamed = {}
        self.run = None
        self.asked = {}
        self.feigned = 0
        self.s = {'conn': {'state': 'offline', 'mode': 'observe', 'detail': '', 'want': False, 'loginFails': 0}, 'hero': {'id': None, 'name': None, 'title': None, 'sect': None, 'gender': None, 'level': None, 'exp': None, 'attack': None, 'defense': None, 'armor': None, 'potStored': None}, 'vitals': {'qi': None, 'jing': None, 'jingli': None, 'neili': None, 'food': None, 'water': None, 'pot': None, 'exp': None, 'tier': None, 'tierText': None}, 'posture': 'stand', 'room': None, 'people': [], 'items': [], 'equip': {'weapon': None, 'worn': [], 'bag': [], 'known': False, 'load': None}, 'combat': None, 'time': None, 'sky': {'phase': None, 'text': None, 'weather': None, 'weatherText': None, 'at': None}, 'mission': {'id': None, 'name': None, 'index': None, 'total': None, 'done': None, 'limit': None, 'target': None, 'place': None, 'double': None, 'robot': None, 'wait': None}, 'effects': [], 'skills': {}, 'enabled': {}, 'sheet': None, 'realm': None, 'support': None, 'log': []}
        self.sheet = sheet.Sheet()
        self.s['sheet'] = self.sheet.data
        self.sent_at = 0
        self.daily = {}
        self.realm_buf = None
        self.cards = cards.Cards()
        self.s['cards'] = []
        self.faces = gender.Faces()
        self.out = []

    def reset(self):
        """重新连上执行层时从头重放流水，先回到空白状态。"""
        c, f = (self.cards, self.faces)
        self.__init__(self.w, self.airport, self.clock)
        self.faces = f
        self.cards = c
        c.rewind()
        self.s['cards'] = c.view()

    def show_cards(self):
        self.s['cards'] = self.cards.view()
        self.emit('cards', self.s['cards'])

    def emit(self, t, d):
        self.out.append((t, d))

    def log(self, kind, text):
        e = {'kind': kind, 'text': text, 'ts': round(self.now, 1)}
        self.s['log'] = (self.s['log'] + [e])[-80:]
        self.emit('log', e)

    def snapshot(self):
        return _or(self.s, {'time': self.time_now(), 'effects': [_or(e, {'secs': round(e['until'] - self.now, 1)}) for e in self.s['effects'] if e['until'] > self.now]})

    def feed(self, e):
        self.out = []
        self.now = e.get('ts') or self.clock()
        t = e.get('t')
        if t == 'line':
            self.feed_line(e)
        elif t == 'sent':
            self.on_sent(e['cmd'], e.get('by'))
        elif t == 'bot':
            self.on_bot(e['v'])
        elif t == 'status':
            self.on_status(e)
        elif t == 'blocked':
            self.log('guard', '已拦下：%s（%s）' % (e['cmd'][:60], e['why']))
        elif t == 'note':
            self.log('note', e['text'])
        elif t == 'support':
            self.s['support'] = {'who': e.get('who'), 'what': e.get('what'), 'at': self.now}
            self.emit('support', self.s['support'])
            self.log('support', '帮%s：%s' % (e.get('who'), e.get('what')))
        elif t == 'hello':
            if e.get('bot'):
                self.on_bot(e['bot'])
            self.on_status(e)
        return self.out

    def tick(self, now=None):
        """定时调用：收尾没有后续文字的房间人物、超时的战斗。"""
        self.out = []
        self.now = now or self.clock()
        if self.block and self.block.get('exits') is not None and (self.now - self.block['ts'] > 0.6):
            self.close_block()
        c = self.s['combat']
        if c and self.now - self.last_combat > CLOSE_COMBAT:
            self.end_combat('timeout')
        if self.sheet.tick(self.now):
            self.new_sheet()
        if self.card and self.now - self.card['at'] > 5:
            self.close_card()
        return self.out

    def feed_line(self, e):
        s = e['s']
        if e.get('part'):
            p = ANSI.sub('', s)
            if re.fullmatch('(?:> ?)+', p) and (not self.held):
                if self.block and self.block.get('exits') is not None:
                    self.close_block()
                if self.mode == 'inv' and self.inv_n:
                    self.finish_inv()
                return
            self.held += s
            return
        full, self.held = (self.held + s, '')
        text = ANSI.sub('', full).rstrip()
        body = PROMPT.sub('', text)
        self.tint = tinted(full)
        self.full = full
        self.p_effect(body)
        if self.sheet.feed(body.strip(), self.now, self.s['hero']['sect']):
            self.new_sheet()
        self.line(body, prompt=body != text)
        self.tint = False

    def new_sheet(self):
        self.s['sheet'] = self.sheet.data
        self.emit('sheet', self.s['sheet'])

    def on_status(self, e):
        c = {'state': e.get('conn'), 'mode': e.get('mode'), 'detail': e.get('detail') or '', 'want': bool(e.get('want')), 'loginFails': e.get('login_fails') or 0, 'role': e.get('role') or self.s['conn'].get('role'), 'exit': e.get('exit') or self.s['conn'].get('exit')}
        if e.get('char'):
            self.s['hero']['id'] = e['char']
        if c != self.s['conn']:
            old, self.s['conn'] = (self.s['conn'], c)
            self.emit('conn', c)
            if c['state'] != 'online':
                self.pending.clear()
                if self.s['combat']:
                    self.end_combat('offline')
                self.set_posture('stand')
                self.cure('poison')
                self.cure('stuck')

    def on_bot(self, v):
        self.bot.update(v)
        b, m = (self.bot, dict(self.s['mission']))
        doing = job_of(b.get('doing'))
        if v.get('doing') and job_of(v['doing']) != m['id']:
            m['target'] = m['place'] = None
        m['id'], m['name'] = (doing, MISSIONS.get(doing, doing))
        num = lambda x: int(x) if str(x or '').lstrip('-').isdigit() else None
        m['index'], m['total'] = (num(b.get('idx')), num(b.get('mn')))
        m['done'], m['limit'] = self.today(doing)
        m['double'] = b.get('double') == '1' if 'double' in b else None
        m['robot'] = b.get('robot') == '1' if 'robot' in b else None
        w = str(b.get('wait') or '').split('|', 2)
        m['wait'] = {'since': int(w[0]), 'until': num(w[1]), 'text': w[2]} if len(w) == 3 and w[0].isdigit() else None
        w = str(b.get('say') or '').split('|', 1)
        m['say'] = {'until': num(w[0]), 'text': w[1]} if len(w) == 2 and w[1] else None
        if m['say'] and w[1] not in self.said:
            self.said.append(w[1])
            self.log('say', w[1])
        room = num(b.get('room'))
        if self.w and room in self.w.rooms:
            r = self.w.rooms[room]
            m['place'] = {'id': room, 'name': r['name'], 'area': self.w.view(room)['areaName']}
        if m != self.s['mission']:
            changed = m['id'] != self.s['mission']['id']
            self.s['mission'] = m
            self.emit('mission', m)
            if changed and m['name'] and (doing not in CHORES):
                self.log('mission', '开始：' + m['name'])
        vn = num(v.get('vnum'))
        cur = self.s['room']
        if vn and self.w and (vn in self.w.rooms) and cur and (cur['id'] is None) and (self.w.rooms[vn]['name'] == cur['name']):
            self.s['room'] = _or(self.w.view(vn), {'desc': cur['desc'] or self.w.rooms[vn]['desc'], 'via': cur.get('via'), 'moved': False})
            self.emit('room', self.s['room'])

    def today(self, kind):
        d = self.daily.get(kind)
        return d[:2] if d and self.now - d[2] < DAILY_KEEP else (None, None)

    def on_sent(self, cmd, by=None):
        c = cmd.strip().lower()
        w = c.split()
        if not w:
            return
        self.sent_at = self.now
        self.sheet.sent(c, self.now)
        if self.cards.sent(c, self.now, self.s['hero']['id']):
            self.show_cards()
        if c == 'jiasi':
            self.feigned = self.now
        for a in arts.ASKED:
            if a['auto'].search(c):
                self.asked[a['id']] = self.now
        if w[0] in ('l', 'look') and len(w) == 1:
            self.pending.append(('look', None))
        elif w[0] in MOVES and len(w) == 1:
            self.pending.append(('move', norm_dir(w[0])))
        elif w[0] == 'fly' and len(w) == 2:
            self.pending.append(('fly', w[1]))
        elif self.w and self.s['room'] and self.s['room']['id'] and self.w.step(self.s['room']['id'], c):
            self.pending.append(('move', c))
        elif w[0] == 'go' and len(w) == 2:
            self.pending.append(('move', norm_dir(w[1])))
        if w[0] in ('dazuo', 'tuna', 'jingzuo', 'sleep'):
            self.want_posture = w[0]

    def target_of(self, kind, arg, frm):
        if kind == 'look':
            return frm
        if kind == 'fly':
            return self.airport.get(arg)
        return self.w.step(frm, arg) if frm else None

    def resolve(self, name, exits=None):
        """新出现的房名对应哪个编号，以及怎么来的。按已发出的移动命令顺序对。"""
        cur = self.s['room']
        loc = cur['id'] if cur else None
        frm, via = (loc, None)
        items = list(self.pending)
        for i, (k, a) in enumerate(items):
            to = self.target_of(k, a, frm)
            ok = to in self.w.rooms and self.w.rooms[to]['name'] == name
            if ok and exits:
                ok = {norm_dir(x) for x in exits} <= {d for _, d, _ in self.w.rooms[to]['exits']} or len(self.w.by_name[name]) == 1
            if ok:
                for _ in range(i + 1):
                    self.pending.popleft()
                return (to, None if k == 'look' else 'fly' if k == 'fly' else a)
            if k == 'look' and cur and (cur['name'] == name):
                for _ in range(i + 1):
                    self.pending.popleft()
                return (loc, None)
        if exits is None:
            return ('skip', None)
        area = cur['area'] if cur else None
        if cur and cur['name'] == name and (not any((k != 'look' for k, _ in items))):
            return (loc, None)
        hit = self.w.locate(name, exits, None, area)
        if items:
            k, a = self.pending.popleft()
            via = 'fly' if k == 'fly' else a
        near = [to for to, d, _ in self.w.rooms[loc]['exits'] if to in self.w.rooms and self.w.rooms[to]['name'] == name] if loc else []
        if len(near) == 1:
            hit = near[0]
        return (hit, via)

    def enter(self, name, exits=None, desc='', people=None):
        if not self.w:
            return False
        rid, via = self.resolve(name, exits)
        if rid == 'skip':
            return False
        cur = self.s['room']
        moved = bool(via) or not cur or cur['name'] != name or (rid is not None and rid != cur['id'])
        if rid is not None:
            v = self.w.view(rid)
            if desc:
                v['desc'] = desc
            if exits is not None:
                have = {norm_dir(x) for x in exits}
                v['exits'] = [x for x in v['exits'] if x['dir'] in have or x['dir'] in ('enter', 'out')] + [x for x in self.w.unknown(name, sorted(have - {y['dir'] for y in v['exits']}))['exits']]
        else:
            v = self.w.unknown(name, [norm_dir(x) for x in exits or []], '', desc)
        if not moved and cur and (not desc):
            v['desc'] = cur['desc']
        v = _or(v, {'via': via, 'moved': moved})
        if moved or not cur or cur['exits'] != v['exits'] or (cur['id'] != v['id']):
            self.s['room'] = v
            if moved:
                self.s['people'], self.s['items'], self.arms = ([], [], {})
                self.sides, self.aims, self.act, self.wind = ({}, {}, None, None)
                if self.s['combat']:
                    self.end_combat('left')
                if self.s['posture'] not in ('stand',):
                    self.set_posture('stand')
            self.emit('room', v)
        return True

    def close_block(self):
        b, self.block = (self.block, None)
        if not b or b.get('exits') is None:
            return
        last = {p['name']: i for i, p in enumerate(b['people'])}
        b['people'] = [p if last[p['name']] == i or not p['weapon'] else _or(p, {'weapon': None}) for i, p in enumerate(b['people'])]
        if b['people'] != self.s['people'] or b['items'] != self.s['items']:
            self.s['people'], self.s['items'] = (b['people'], b['items'])
            self.emit('people', {'people': b['people'], 'items': b['items']})
    ENTITY = re.compile("^ {4}(?!\\s)(.+?)\\(([A-Z][A-Za-z\\' _-]*)\\)\\s*((?:<[^>]+>\\s*|\\[[^\\]]*\\]\\s*)*)$")

    def entity(self, line):
        m = self.ENTITY.match(line)
        if not m:
            return None
        full, eid, flags = (m[1].strip(), m[2], m[3].strip())
        kind = item_kind(full)
        parts = re.split('[ 」】]', full)
        name = parts[-1] or full
        title = full[:len(full) - len(name)].strip()
        npc, thing = (name in self.known_npcs, not title and is_thing(name, name in self.known_npcs))
        kin = '' if thing or self.talkers.get(name) == eid.lower().split()[-1] else species(name, eid, title, True, npc)
        counted = re.match('^[零一二三四五六七八九十百千万两]+[^ ]{0,1}(.+)$', full)
        beast = kin not in ('', 'unknown')
        personish = not thing and (bool(title) or npc or beast)
        is_item = thing or (kind in ('corpse', 'money', 'board', 'fixture', 'supply', 'cloth', 'head', 'boots', 'hands') and (not npc) and (not beast) and (not (title and kind in ('supply', 'thing')))) or (not personish and (kind != 'thing' or counted or eid.lower().split()[-1] in ('book', 'key', 'ling', 'pai', 'stone', 'lian', 'shu', 'zi', 'tu')))
        if is_item:
            return ('item', {'name': full, 'id': eid.lower(), 'kind': kind})
        state = 'fight' if '战斗中' in flags else 'offline' if '断线' in flags else 'idle' if '发呆' in flags else 'faint' if '昏迷' in flags else None
        return ('person', _or(_or({'name': name, 'id': eid.lower(), 'title': title, 'npc': npc or not is_player(title), 'look': look_of(name, title), 'species': self.kin(name, eid, title, kin), 'state': state, 'weapon': self.arms.get(name)}, {'worn': self.outfits[name]} if name in self.outfits else {}), self.faced(name, eid, title, npc or not is_player(title))))

    def kin(self, name, ident='', title='', got=None):
        """这个对象是哪种动物，'' 是人。带英文 id 判过的记住：进场和开打的句子里只有名字。认不出的记进待补名单。"""
        if got is None:
            got = self.kinds[name] if name in self.kinds else '' if name in self.talkers and name not in self.known_npcs and (name not in VETTED) else species(name, '', title, False, name in self.known_npcs)
        else:
            self.kinds[name] = got
        if len(self.kinds) > 2000:
            self.kinds = dict(list(self.kinds.items())[1000:])
        if got == 'unknown' and len(self.odd) < 500:
            self.odd.setdefault(name, (ident or '').lower())
        return got
    HEAD = re.compile('^(\\S.{0,18}?) - $|^(\\S.{0,18}?) -$')
    EXITS = re.compile('^\\s*这里(?:明显|唯一)的出口是\\s*(.+?)。')
    NOEXIT = re.compile('^\\s*这里没有任何明显的出路')
    FULLMAP = ['room']
    TALK = re.compile("^【[^】]{2,4}】([^\\s(（：]{1,14})\\(([A-Z][A-Za-z\\' _-]*)\\)：")

    def line(self, s, prompt=False):
        s = IPV4.sub('（地址已隐藏）', s)
        t = s.strip()
        m = self.TALK.match(t)
        if m:
            self.talkers.pop(m[1], None)
            self.talkers[m[1]] = m[2].lower().split()[-1]
            if len(self.talkers) > 2000:
                self.talkers = dict(list(self.talkers.items())[1000:])
        h = self.HEAD.match(s)
        if h and (not re.search('[（(:：]', h[1] or h[2])):
            self.close_block()
            self.block = {'name': h[1] or h[2], 'desc': [], 'exits': None, 'people': [], 'items': [], 'ts': self.now}
            if self.mode == 'inv':
                self.finish_inv()
            self.mode = None
            return
        b = self.block
        if b is not None:
            b['ts'] = self.now
            if b['exits'] is None:
                m = self.EXITS.match(s)
                if m or self.NOEXIT.match(s):
                    b['exits'] = [x for x in re.split('[、\\s]+|和', m[1]) if x] if m else []
                    self.enter(b['name'], b['exits'], ''.join((x.strip() for x in b['desc'])))
                    return
                if len(b['desc']) > 25:
                    self.block = None
                elif self.sky(t):
                    return
                else:
                    if t:
                        b['desc'].append(s)
                    return
            else:
                r = self.entity(s)
                if r:
                    (b['people'] if r[0] == 'person' else b['items']).append(r[1])
                    return
                if not t:
                    return
                self.close_block()
        if not t:
            return
        if self.brief(t):
            return
        self.others_arm(t)
        self.meet(t)
        self.p_taunt(t)
        for f in (self.p_realm, self.p_vitals, self.p_card, self.p_inv, self.p_score, self.p_combat, self.p_posture, self.p_people, self.p_gear, self.p_mission, self.p_time):
            if f(t, s):
                return
        if self.sky(t):
            return

    def faced(self, name, ident='', title='', npc=False):
        f = self.faces.person(name, ident, title, npc)
        return {'face': f} if f else {}

    def meet(self, t):
        """这行字写明了谁是男是女：记下，人就在眼前的马上换样子。"""
        k = self.faces.read(t)
        if k and self.reface():
            self.emit('people', {'people': self.s['people'], 'items': self.s['items']})

    def reface(self):
        """眼前的人按最新的资料重认一遍，返回有没有变。"""
        l = [_or({k: v for k, v in p.items() if k != 'face'}, self.faced(p['name'], p['id'], p['title'], p['npc'])) for p in self.s['people']]
        if l == self.s['people']:
            return False
        self.s['people'] = l
        return True

    def brief(self, t):
        """快速行走时游戏只给一行房名。"""
        if len(t) > 12 or not self.w or t not in self.w.by_name or (not self.pending):
            return False
        return self.enter(t)

    def sky(self, t):
        if not SKYLINE.match(t) or re.search('给|把|装备|离开|走了过来|说|你|手执', t):
            return False
        phase = next((k for k, r in SKY if r.search(t)), None)
        wx = next((k for k, r in WEATHER if r.search(t)), None)
        if not phase and (not wx):
            return False
        o = self.s['sky']
        n = dict(o)
        if phase:
            n = _or(n, {'phase': phase, 'text': t, 'at': self.now})
        if wx:
            n = _or(n, {'weather': wx, 'weatherText': WEATHER_CN[wx]})
        if (n['phase'], n['text'], n['weather']) != (o['phase'], o['text'], o['weather']):
            self.s['sky'] = n
            self.emit('sky', n)
        else:
            self.s['sky'] = n
        return True
    TIME = re.compile('现在是(\\S{2})年(\\S{1,3})月(\\S{1,3})日(\\S)时(?:(\\S)刻|正|整)?')

    def p_time(self, t, _):
        m = self.TIME.search(t)
        if not m or m[4] not in SHICHEN:
            return False
        mins = (SHICHEN.index(m[4]) * 120 - 60 + (CN.get(m[5], 0) if m[5] else 0) * 15) % 1440
        self.s['time'] = {'date': '%s年%s月%s日' % (m[1], m[2], m[3]), 'base': mins, 'readAt': self.now}
        self.emit('time', self.time_now())
        return True

    def time_now(self):
        """最近一次读到的时辰，加上之后的推算。推算值标 estimated。"""
        t = self.s['time']
        if not t:
            return None
        gap = max(0, getattr(self, 'now', t['readAt']) - t['readAt'])
        mins = int(t['base'] + gap) % 1440
        i = (mins + 60) // 120 % 12
        return _or(t, {'minutes': mins, 'shichen': SHICHEN[i] + '时', 'ke': (mins + 60) % 120 // 15, 'phase': next((p for lim, p in PHASES if mins < lim)), 'rate': 1, 'estimated': gap > 90})
    BAR = re.compile('【\\s*(精\\s*神|精\\s*力|气\\s*血|内\\s*力|食\\s*物|饮\\s*水|潜\\s*能|经\\s*验)\\s*】\\s*(-?\\d+)(?:\\s*/\\s*(\\d+))?(?:\\s*\\(\\s*(\\d+)%\\))?')
    BARKEY = {'精神': 'jing', '精力': 'jingli', '气血': 'qi', '内力': 'neili', '食物': 'food', '饮水': 'water', '潜能': 'pot', '经验': 'exp'}

    def p_vitals(self, t, _):
        found = False
        v = self.s['vitals']
        for m in self.BAR.finditer(t):
            k = self.BARKEY[re.sub('\\s', '', m[1])]
            found = True
            if k == 'exp':
                v['exp'] = self.s['hero']['exp'] = int(m[2])
            elif k == 'pot':
                v['pot'] = {'cur': int(m[2]), 'max': int(m[3]) if m[3] else None}
            elif m[3]:
                v[k] = _or({'cur': int(m[2]), 'max': int(m[3])}, {'healthy': int(m[4])} if m[4] else {})
        if found:
            self.emit('vitals', v)
        return found
    INV_ITEM = re.compile("(?:(\\S{2})([∶：→:]))?([^\\s()（）∶→]+)\\(([A-Za-z' _-]+)\\)")
    INV_HEAD = re.compile('你身上带着下列这些东西(?:\\s*\\(负重：(\\S+?)\\s+(\\d+)%\\))?')

    def p_inv(self, t, s):
        m = self.INV_HEAD.match(t)
        if m:
            self.mode, self.inv_n = ('inv', 0)
            self.inv = {'weapon': None, 'worn': [], 'bag': [], 'known': True, 'load': {'text': m[1], 'pct': int(m[2])} if m[1] else None}
            return True
        if self.mode != 'inv':
            return False
        items = list(self.INV_ITEM.finditer(t))
        if not items or re.sub('\\s', '', self.INV_ITEM.sub('', t)):
            if self.inv_n or t:
                self.finish_inv()
            return False
        self.inv_n += len(items)
        hue = hues(self.full, [m[3] for m in items])
        for m, q in zip(items, hue):
            it = _or(self.item(m[3], m[4].lower()), {'q': q})
            if m[2] == '→':
                self.inv['weapon'] = _or(it, {'prefix': m[1]})
            elif m[1]:
                self.inv['worn'].append(self.as_worn(it, SLOT_BY_PREFIX.get(m[1]) or slot_of(m[3]) or 'trinket', m[1]))
            else:
                self.put_bag(self.inv, it)
        self.inv_dirty = True
        return True

    def item(self, name, iid=None):
        m, it = (COUNTED.match(name), {'name': name, 'id': iid, 'kind': item_kind(name), 'cat': category(name), 'n': 1})
        return _or(it, {'name': m[3], 'n': cn_num(m[1]) or 1, 'unit': m[2]}) if m else it

    def as_worn(self, it, slot, prefix=None):
        return _or(it, {'slot': slot, 'slotName': SLOT_CN.get(slot, prefix), 'look': next((k for k, r in LOOKS if re.search(r, it['name'])), 'plain')})

    def put_bag(self, eq, it):
        """放进行囊；同名同色的叠成一格。"""
        it = _or({k: it.get(k) for k in ('name', 'id', 'kind', 'cat', 'n', 'q')}, {'unit': it['unit']} if it.get('unit') else {})
        bag = eq['bag']
        i = next((i for i, x in enumerate(bag) if x['name'] == it['name'] and (x.get('q') == it['q'] or None in (x.get('q'), it['q']))), None)
        eq['bag'] = bag + [it] if i is None else bag[:i] + [_or(bag[i], {'n': bag[i]['n'] + it['n'], 'id': bag[i]['id'] or it['id'], 'q': bag[i].get('q') or it['q']})] + bag[i + 1:]

    def take_bag(self, eq, name):
        """从行囊取出一件；行囊里没记着就现做一件。"""
        bag = eq['bag']
        i = next((i for i, x in enumerate(bag) if x['name'] == name), None)
        if i is None:
            return self.item(name)
        x = bag[i]
        eq['bag'] = bag[:i] + ([_or(x, {'n': x['n'] - 1})] if x['n'] > 1 else []) + bag[i + 1:]
        return _or(x, {'n': 1})

    def finish_inv(self):
        self.mode = None
        if getattr(self, 'inv_dirty', False) and self.inv != self.s['equip']:
            self.set_equip(self.inv)
        if self.inv_n and self.cards.inventory(self.inv, self.now):
            self.show_cards()
        self.inv_dirty = False

    def set_equip(self, eq):
        self.s['equip'] = eq
        self.emit('equip', eq)
    ONE = '一(?:件|只|双|枚|顶|条|把|柄|根|个|支|杆|对|面|张|块|本|颗|粒|领|袭|串|管|具|株|封|幅|卷|瓶)'
    WEAR = re.compile('^(\\S{1,12}?)(?:穿上|戴上|披上|系上)(?:了)?' + ONE + '?(\\S{1,12}?)。$')
    STRIP = re.compile('^(\\S{1,12}?)将(\\S{1,12}?)(?:脱|摘|解)了下来。$')
    WIELD = re.compile('^你(?:装备|握住|抽出|拿起|举起|拔出)(\\S{1,12}?)(?:作武器|作为武器|握在手中)')
    GAIN = [re.compile(r) for r in ('^(?!你)\\S{1,12}?(?:给|交给)你' + ONE + '(\\S{1,12}?)。$', '^你从.{1,16}身上(?:除下|搜出)' + ONE + '(\\S{1,12}?)。$', '^你捡起' + ONE + '(\\S{1,12}?)。$')]
    LOSE = [re.compile(r) for r in ('^你给\\S{1,12}?' + ONE + '(\\S{1,12}?)。$', '^你(?:扔下|丢下)' + ONE + '(\\S{1,12}?)。$', '^你把身上的(\\S{1,12}?)卖掉。$')]

    def p_gear(self, t, _):
        eq = dict(self.s['equip'])
        m = self.WIELD.match(t)
        if m:
            if eq['weapon'] and eq['weapon']['name'] == m[1]:
                return True
            it = self.take_bag(eq, m[1])
            if eq['weapon']:
                self.put_bag(eq, eq['weapon'])
            eq['weapon'] = it
            self.set_equip(eq)
            return True
        if re.match('^你(?:放下手中的|将手中的.{1,12}(?:插回|收回))', t):
            if eq['weapon']:
                self.put_bag(eq, eq['weapon'])
                eq['weapon'] = None
                self.set_equip(eq)
            return True
        m = self.WEAR.match(t)
        if m and m[1] != '你':
            return self.others_wear(m[1], m[2], True)
        if m:
            n = m[2]
            if any((x['name'] == n for x in eq['worn'])):
                return True
            slot = slot_of(n) or 'cloth'
            it = self.as_worn(self.take_bag(eq, n), slot)
            for x in eq['worn']:
                if x['slot'] == slot:
                    self.put_bag(eq, x)
            eq['worn'] = [x for x in eq['worn'] if x['slot'] != slot] + [it]
            self.set_equip(eq)
            return True
        m = self.STRIP.match(t)
        if m and m[1] != '你':
            return self.others_wear(m[1], m[2], False)
        if m:
            x = next((x for x in eq['worn'] if x['name'] == m[2]), None)
            if x:
                eq['worn'] = [y for y in eq['worn'] if y is not x]
                self.put_bag(eq, x)
                self.set_equip(eq)
            return True
        for rs, gain in ((self.GAIN, True), (self.LOSE, False)):
            m = next((m for r in rs for m in [r.match(t)] if m), None)
            if not m:
                continue
            n = m[1]
            if gain:
                self.put_bag(eq, self.item(n))
            elif any((x['name'] == n for x in eq['bag'])):
                self.take_bag(eq, n)
            else:
                return False
            self.set_equip(eq)
            return False
        return False

    def others_wear(self, who, what, on):
        """别人当面换装。穿着按名字记住，走了再来还认得。"""
        slot, p = (slot_of(what), next((p for p in self.s['people'] if p['name'] == who), None))
        if not slot or not (p or who in self.outfits):
            return False
        o = dict(self.outfits.get(who) or {})
        if on:
            o[slot] = what
        elif o.get(slot) == what:
            del o[slot]
        self.outfits.pop(who, None)
        self.outfits[who] = o
        while len(self.outfits) > 200:
            self.outfits.pop(next(iter(self.outfits)))
        if p and p.get('worn') != o:
            p = _or(p, {'worn': o})
            self.s['people'] = [p if x['name'] == who else x for x in self.s['people']]
            self.emit('person.gear', {'name': who, 'worn': o})
        return True

    def others_arm(self, t):
        """别人抽出、放下、脱手、夺走兵器。只看眼前的人；这句话别处还要用，不拦。"""
        got = weapons.take(t)
        if got and got[0] in self.names():
            self.arm(got[0], got[1])

    def arm(self, who, name, kind=None):
        """记下某人手里拿的是什么。name 是文字里写的，只按招式猜的没有 name；都没有就是空着手。"""
        w = {'name': name, 'kind': weapons.kind_of(name) if name else kind} if name or kind else None
        if who in self.arms and self.arms[who] == w:
            return
        old, self.arms[who] = (self.arms.get(who), w)
        l = self.s['people']
        i = max((i for i, p in enumerate(l) if p['name'] == who), default=None)
        if i is not None:
            self.s['people'] = [*l[:i], _or(l[i], {'weapon': w}), *l[i + 1:]]
        c = self.s['combat']
        if c and c['enemy']['name'] == who:
            c['enemy'] = _or(c['enemy'], {'weapon': w})
        if old != w:
            self.emit('person.arm', {'name': who, 'weapon': w})

    def arm_of_move(self, who, text, kind):
        """出招时的兵器：文字写了什么就换成什么；没写就沿用；从没写过的按招式类别猜，拳掌指爪不猜。"""
        name, now = (weapons.seen(text, who), self.arms.get(who))
        if name:
            self.arm(who, name)
        elif not (now and now['name']) and weapons.guess(kind, text):
            self.arm(who, None, kind)
    CARD_HEAD = re.compile("^(\\S{1,12}?)\\(([A-Za-z' _-]+)\\)。$")
    CARD_PART = re.compile('^★{3}[★\\w]+★{3}$')
    CARD_CELL = re.compile('【([^】]+)】\\s*[:：]\\s*([^【\\s]+(?:\\s*\\([^)]*\\))?)')
    CARD_PERK = re.compile('（已激活）【([^】]+)】$')

    def p_card(self, t, _):
        m = self.CARD_HEAD.match(t)
        if m and (is_gear(m[1], m[2].lower()) or self.cards.wants(m[2], self.now)):
            self.close_card()
            self.card = {'name': m[1], 'id': m[2], 'q': hues(self.full, [m[1]])[0], 'part': '', 'rows': [], 'at': self.now}
            return True
        c = self.card
        if not c:
            return False
        if self.now - c['at'] > 5:
            self.close_card()
            return False
        m = self.CARD_PART.match(t)
        if m:
            c['part'] = t.replace('★', '')
            c['end'] = c['part'] == '飘渺侠客行'
            return True
        m = re.match('^★+([○●★]*○[○●★]*)★*$', t)
        if m:
            c['rows'].append(['', '镶孔', str(t.count('○'))])
            return True
        m = re.match('^勋章等级:(\\d+), 有效等级:(\\d+)', t)
        if m:
            c['rows'] += [['', '勋章等级', m[1]], ['', '有效等级', m[2]]]
            return True
        cells = self.CARD_CELL.findall(t)
        m = self.CARD_PERK.search(t)
        if m:
            c['rows'].append([c['part'], re.sub('\\s', '', m[1]), ''])
            return True
        if not cells:
            if c.get('end'):
                self.close_card()
            return False
        for k, v in cells:
            k = re.sub('\\s', '', k)
            if k not in ('保存',) and v not in ('0', '0.00%'):
                c['rows'].append(['' if c.get('end') else c['part'], k, re.sub('\\s+', ' ', v)])
        if c['rows'] and c['rows'][-1][1] == '评价':
            self.close_card()
        return True

    def close_card(self):
        c, self.card = (self.card, None)
        if c and self.cards.put(c['id'], c['name'], c['q'], c['rows'], self.now):
            self.show_cards()
    SCORE = [('name', '姓\\s*名：(\\S+)'), ('title', '头\\s*衔：【\\s*(.+?)\\s*】'), ('sect', '门\\s*派：(\\S+)'), ('gender', '性\\s*别：(\\S+)'), ('level', '级\\s*别：(\\S+)'), ('master', '授业恩师：(\\S+)'), ('attack', '战斗攻击：\\s*(\\d+)'), ('defense', '战斗防御：\\s*(\\d+)'), ('armor', '盔甲保护：\\s*(\\d+)'), ('age', '年\\s*龄：(\\S+岁)'), ('weaponDamage', '兵器伤害：\\s*(\\d+)')]
    SCORE = [(k, re.compile(r)) for k, r in SCORE]
    SKILL = re.compile('^(★?)\\s*(\\S{2,10}) \\(([a-z][a-z-]+)\\)\\s+- (\\S+)\\s+(\\d+)/\\s*(\\d+)')
    ENABLE = re.compile('^\\S{2,4} \\(([a-z]+)\\)\\s*：\\s*(\\S+)\\s+有效等级：\\s*(\\d+)')

    def p_score(self, t, s):
        m = self.SKILL.match(t)
        if m:
            self.s['skills'][m[3]] = {'name': m[2], 'desc': m[4], 'level': int(m[5]), 'special': bool(m[1])}
            self.emit('skill', _or({'id': m[3]}, self.s['skills'][m[3]]))
            return True
        m = self.ENABLE.match(t)
        if m:
            self.s['enabled'][m[1]] = {'name': m[2], 'level': int(m[3])}
            return True
        if not t.startswith('┃'):
            return False
        ch = False
        for k, r in self.SCORE:
            m = r.search(t)
            if m:
                v = m[1].strip('┃ ')
                if k in ('attack', 'defense', 'armor', 'weaponDamage'):
                    v = int(v)
                if k == 'level':
                    v = cn_num(v) or v
                if self.s['hero'].get(k) != v:
                    self.s['hero'][k] = v
                    ch = True
        if ch:
            h = self.s['hero']
            y = cn_num((h.get('age') or '').rstrip('岁'))
            h['face'] = {**({'gender': gender.SEX[h['gender']]} if h.get('gender') in gender.SEX else {}), **({'years': y} if y else {})} or None
            self.emit('hero', h)
        return True
    REALM_REQ = re.compile('^【\\s*(.+?)\\s*】：\\s*(.*?)\\s*（(已达成|未达成|已完成|未完成)）$')

    def p_realm(self, t, _):
        m = re.match('^你当前武学境界：【\\s*(\\S+?)\\s*】', t)
        if m:
            self.realm_buf = {'current': m[1], 'next': None, 'limits': [], 'needs': [], 'gains': [], 'costs': [], 'at': self.now}
            self.realm_part = 'limits'
            return True
        b = self.realm_buf
        if b is None:
            return False
        if self.now - b['at'] > 15:
            self.realm_buf = None
            return False
        m = re.match('^下一武学境界：【\\s*(\\S+?)\\s*】', t)
        if m:
            b['next'] = m[1]
            return True
        for k, w in (('needs', '提升条件如下'), ('gains', '境界提升后效果'), ('costs', '境界提升影响')):
            if t.startswith(w):
                self.realm_part = k
                return True
        if t.startswith('满足所有境界提升条件后'):
            self.realm_buf = None
            self.s['realm'] = b
            self.emit('realm', b)
            return True
        m = self.REALM_REQ.match(t)
        if m and self.realm_part == 'needs':
            b['needs'].append({'name': re.sub('\\s', '', m[1]), 'need': m[2] or None, 'done': m[3][0] == '已'})
            return True
        m = re.match('^【\\s*(.+?)\\s*】：\\s*(\\S+)$', t)
        if m and self.realm_part == 'limits':
            b['limits'].append({'name': re.sub('\\s', '', m[1]), 'value': m[2]})
            return True
        m = re.match('^\\d+\\.\\s*(.+)$', t)
        if m and self.realm_part in ('gains', 'costs'):
            b[self.realm_part].append(m[1])
            return True
        return False
    COND = re.compile('\\(\\s*(.{1,14}?)(看起来|似乎|动作|气喘|已经|摇头|气血|受|伤|奄|生命)(.{2,40}?)。\\s*\\)(?:\\s*\\(\\s*(\\d+)\\s*/\\s*(\\d+)\\s*\\(\\s*(\\d+)%\\))?')
    DMG = re.compile('^(.{1,14}?)对(.{1,14}?)造成\\s*(\\d+)\\s*点(暴击)?伤害')
    DODGE = re.compile('躲过|避过|避开|闪开|闪过|躲开|让开|挪开了|落空|扑了个空|飘然纵出|躲了(过|开)去|没有击中|不知所踪|早已不在|借水而逝')
    PARRY = re.compile('^(?:但是|可是|却|结果|只听|不料|当).{0,24}?(?:格|挡|架|荡|拨|封|震|化解)(?:开|住|了|在)')
    HITLINE = re.compile('^(?:结果|只听)')
    OPENER = re.compile('^(.{1,14}?)淡然一笑，本就快捷绝伦的刀法')
    SEALED = re.compile('^(.{1,14}?)只觉全身一麻，已被一招点中「')
    MOVE = arts.MOVE
    COMBO = re.compile('^<{2,}>{2,}\\s*(.+?)[！!]*$')
    THROWN = re.compile('^突然间(.{1,8}?)自行向(.{1,14}?)的(.{1,4}?)猛然飞撞')

    def start_combat(self, enemy, mine=False):
        """开打，或者记下又来了一个。画面上只有一个主要敌人：正打着又有人动手，主要敌人不换，
        除非我转过去打那个人（mine），而主要敌人已经好几秒没动静了。"""
        c = self.s['combat']
        self.last_combat = self.now
        if not enemy:
            return c
        self.sides[enemy] = 'foe'
        old = c and c['enemy']['name']
        quiet = c and self.now - self.foes.get(old, 0) > (3 if mine else 6)
        self.foes[enemy] = self.now
        if c and (old == enemy or not quiet):
            return c
        p = next((x for x in self.s['people'] if x['name'] == enemy), None)
        c = {'enemy': _or({'name': enemy, 'title': p['title'] if p else '', 'look': p['look'] if p else look_of(enemy), 'species': p['species'] if p else self.kin(enemy), 'weapon': self.arms.get(enemy), 'tier': None, 'tierText': None}, ({'face': p['face']} if p.get('face') else {}) if p else self.faced(enemy, npc=enemy in self.known_npcs)), 'startedAt': self.now, 'dealt': 0, 'taken': 0}
        self.s['combat'] = c
        if self.s['posture'] != 'fight':
            self.set_posture('fight')
        self.emit('combat.start', c)
        self.log('fight', '与%s交手' % enemy)
        return c

    def end_combat(self, why):
        c, self.s['combat'] = (self.s['combat'], None)
        self.move_buf = self.multi = self.run = None
        if not c:
            return
        self.foes.pop(c['enemy']['name'], None)
        self.s['effects'] = [e for e in self.s['effects'] if e['on'] == 'me']
        self.emit('combat.end', {'result': why, 'enemy': c['enemy'], 'dealt': c['dealt'], 'taken': c['taken']})
        text = {'win': '击败了%s', 'enemy_left': '%s离开了战斗', 'left': '离开了与%s的战斗', 'faint': '被%s打昏', 'death': '死于%s之手', 'stop': '与%s停手', 'timeout': '与%s的战斗已停', 'offline': '断线，与%s的战斗中止'}
        self.log('fight', text.get(why, '与%s的战斗结束') % c['enemy']['name'])
        if self.s['posture'] == 'fight':
            self.set_posture('stand')

    def names(self):
        c = self.s['combat']
        n = [c['enemy']['name']] if c else []
        n += [x for x, at in self.foes.items() if x not in n and self.now - at < 60]
        n += [x for x, (_, at) in self.aims.items() if x not in n and self.now - at < 60]
        return n + [p['name'] for p in self.s['people'] if p['name'] not in n]

    def foe_on_me(self, who, t, ult=False):
        """who 不是主要敌人：这句是不是冲我来的。写了“你”就算；没写时，刚跟我动过手、又没提到别人才算。"""
        if self.sides.get(who) == 'ally':
            return False
        if '你' in t:
            return who in self.foes or (ult and who in self.names())
        if re.search('向(?!对手|[前后左右上下旁一]).{2,8}?攻去', t):
            return False
        return self.now - self.foes.get(who, -99) < 10 and (not any((n != who and n in t for n in self.names())))

    def at_other(self, who, t):
        """主要敌人这一招写明了打的是旁边的人。"""
        return '你' not in t and any((n != who and n in t.replace(who, '') for n in self.names()))

    def lead_of(self, t):
        """谁出的手：句子开头（去掉“只见”“突然”这类词）就是人名才算。名字一个包着另一个时取长的。"""
        t = arts.LEAD.sub('', t)
        return max((n for n in ['你'] + self.names() if n and t.startswith(n)), key=len, default=None)

    def who_in(self, t):
        """句子里最先出现的人物。"""
        best = None
        for n in ['你'] + self.names():
            i = t.find(n)
            if i >= 0 and (best is None or i < best[0]):
                best = (i, n)
        return best[1] if best else None

    def kind_of(self, text, name='', mine=False):
        for src in (text, name):
            for k, r in KINDS:
                if r.search(src):
                    return k
        w = self.s['equip']['weapon'] if mine else None
        return w['kind'] if w and w['kind'] in KIND_CN else 'melee'

    def shape(self, name, text, art, me=False):
        """这一招按哪一类兵器、哪种动效画。"""
        near = re.sub('的[左右][腿脚手臂]|不为你歌声所动[^！]*！|受到一记重锤[^！]*！', '', text)
        k, style = arts.NAMED.get(name) or (None, None)
        if k == 'palm' and re.search('手中.{1,6}刀', text):
            k = style = None
        k = art and art['kind'] or k or self.kind_of(near, name or '', me)
        style = art and art['style'] or style or k
        return (k, style)

    def emit_move(self, actor, name, text, thrown=None, art=None):
        """出招。ult=绝招，style=动效类别，art=招式编号（表里有才有），follow=上一招的后续，chain=连击。"""
        c = self.s['combat']
        if not c:
            return
        me = actor == '你'
        if not me:
            self.foes[actor] = self.now
            self.sides[actor] = 'foe'
        self.act = self.wind = None
        k, style = self.shape(name, text, art, me)
        self.nameless(actor, art, text, k, style)
        self.cur = {'by': 'me' if me else 'enemy', 'actor': self.s['hero']['name'] or '我' if me else actor, 'target': 'enemy' if me else 'me', 'name': name, 'kind': k, 'kindName': KIND_CN.get(k, '武功'), 'part': None, 'ult': bool(art and art['ult']), 'style': style, 'art': art and art['id'] or None}
        if not me and actor != c['enemy']['name']:
            self.cur['other'] = True
        if art and art.get('follow'):
            self.cur['follow'] = True
        if art and art.get('multi'):
            self.cur['multi'] = True
        auto = art and art.get('auto')
        if auto is True or (auto and me and (self.now - self.asked.get(art['id'], -99) > 3)):
            self.cur['auto'] = True
        if self.now - self.chained < 1.5:
            self.cur['chain'] = True
        self.chained = 0
        m = re.search('向.{1,14}?的([左右]?[肩臂腿脚手肋眼耳胸腰腹背颈头]\\S?|胸口|小腹|后心|咽喉|丹田|面门|腰间|颈部|后背)', text)
        if m:
            self.cur['part'] = m[1].strip('！!，,。 去划点')
        if thrown:
            self.cur['thrown'] = thrown
        if not me and (not thrown):
            self.arm_of_move(actor, text, k)
        self.emit('combat.move', dict(self.cur))

    def result(self, defender, kind, text, **extra):
        c = self.s['combat']
        if not c:
            return
        side = 'me' if defender == '你' else 'enemy'
        self.emit('combat.result', _or({'on': side, 'result': kind, 'text': text[:80]}, extra))

    def effect(self, on, id, name, secs, phase='on', **k):
        """on 身上多了（on）或没了（end）一种效果。写得出起止的（毒、动弹不得）记进快照，刷新页面还在。"""
        long = id in ('poison', 'stuck') and 'other' not in k
        if long:
            self.s['effects'] = [e for e in self.s['effects'] if e['until'] > self.now and (e['on'], e['id'], e['name']) != (on, id, name)]
        d = _or({'on': on, 'id': id, 'name': name, 'phase': phase, 'secs': secs, 'until': round(self.now + secs, 1)}, k)
        if long and phase == 'on':
            self.s['effects'].append({x: d[x] for x in ('on', 'id', 'name', 'until')})
        self.emit('effect', _or(d, {'long': True} if long else {}))

    def cure(self, id, name=None):
        for e in list(self.s['effects']):
            if e['on'] == 'me' and e['id'] == id and (name in (None, e['name'])):
                self.effect('me', id, e['name'], 0, 'end')

    def p_effect(self, t):
        """只看这句带来了什么效果，不拦下来，后面照常认招式和结果。"""
        m = arts.POISON_ON.match(t)
        if m or arts.POISON_HOT.match(t):
            self.effect('me', 'poison', arts.poison(m[1]) if m else '热毒', arts.POISON_LAST)
            return
        m = arts.POISON_OFF.match(t)
        if m or arts.POISON_NONE.match(t):
            self.cure('poison', m and arts.poison(m[1]))
            return
        if t.startswith('你现在不忙'):
            self.cure('stuck')
            return
        x = arts.effect(t)
        if not x:
            return
        id, name, secs, who = x
        c = self.s['combat']
        if who == '你':
            self.effect('me', id, name, secs)
        elif c and who == c['enemy']['name']:
            self.effect('enemy', id, name, secs)
        elif c and self.now - self.foes.get(who, -99) < 10:
            self.effect('enemy', id, name, secs, other=who)
        elif who in self.sides and who in self.names():
            self.emit('side.effect', {'on': who, 'team': self.sides[who], 'id': id, 'name': name, 'secs': secs})

    def p_inner(self, t, c):
        """内功：运功、护体、收功、调息。不在打架时也有，只报自己和当前敌人的。"""
        for phase, r in arts.INNER:
            m = r.match(t)
            if not m:
                continue
            who = 'me' if m[1] == '你' else 'enemy' if c and m[1] == c['enemy']['name'] else None
            if not who:
                if m[1] not in self.sides or m[1] not in self.names():
                    return False
                self.emit('side.inner', {'on': m[1], 'team': self.sides[m[1]], 'phase': phase, 'name': m[2] or None})
                return True
            if phase == 'breath' and c:
                self.last_combat = self.now if who == 'enemy' else self.last_combat
                self.emit('combat.heal', {'on': who})
            self.emit('inner', {'on': who, 'phase': phase, 'name': m[2] or None})
            return True
        return False

    def p_combat(self, t, _):
        h, self.opened = (self.opened, None)
        if h:
            to = '你' not in t and self.lead_of(t) == h[0] and max((n for n in self.names() if n != h[0] and n in t), key=len, default=None)
            if to and self.pair(h[0], to):
                self.run = (h[0], self.now)
                a = arts.find(h[1])
                self.side_move(h[0], to, a and arts.shown(a), h[1], a)
            else:
                self.p_fight(h[1])
        m = self.OPENER.match(t)
        if m and m[1] != '你' and (m[1] in self.names()) and ('ally' in self.sides.values() or any((not x['npc'] for x in self.s['people']))):
            self.opened = (m[1], t)
            return True
        return self.p_fight(t)

    def p_fight(self, t):
        m = re.search('看起来(.{1,14}?)想杀死你', t)
        if m:
            self.start_combat(m[1])
            return True
        m = re.match('^(.{1,14}?)(?:忽然|突然|猛地)?向你扑来', t)
        if m:
            self.start_combat(m[1])
            return True
        m = re.match('^你(?:对着|向|朝)(.{1,14}?)(?:大?喝|喊)道', t)
        if m and m[1] in self.names():
            self.start_combat(m[1])
            return True
        m = self.COND.search(t)
        if m:
            tier = tier_of(m[2] + m[3])
            if tier:
                self.last_combat = self.now
                if m[1] == '你':
                    v = self.s['vitals']
                    v['tier'], v['tierText'] = tier
                    if m[4]:
                        v['qi'] = {'cur': int(m[4]), 'max': int(m[5]), 'healthy': int(m[6])}
                    self.emit('vitals', v)
                else:
                    c = self.start_combat(m[1]) if not self.s['combat'] and m[1] in self.foes else self.s['combat']
                    if m[1] in self.foes:
                        self.foes[m[1]] = self.now
                    if c and c['enemy']['name'] == m[1]:
                        c['enemy']['tier'], c['enemy']['tierText'] = tier
                        self.emit('combat.condition', {'name': m[1], 'tier': tier[0], 'tierText': tier[1]})
                return True
        m = self.DMG.match(t)
        if m and '你' in (m[1], m[2]):
            n = int(m[3])
            mine = m[1] == '你'
            x = m[2] if mine else m[1]
            c = self.start_combat(x, mine)
            c['dealt' if mine else 'taken'] += n
            self.emit('combat.damage', _or({'on': 'enemy' if mine else 'me', 'amount': n, 'crit': bool(m[4])}, {'other': x} if x != c['enemy']['name'] else {}))
            return True
        if m:
            if self.pair(m[1], m[2]):
                if not self.act or (self.act['actor'], self.act['target']) != (m[1], m[2]) or self.now - self.act['ts'] > 1.5:
                    self.side_plain(m[1], m[2])
                self.act['ts'] = self.now
                self.emit('side.damage', {'by': m[1], 'on': m[2], 'team': self.sides[m[2]], 'amount': int(m[3]), 'crit': bool(m[4])})
            return False
        if re.search('^你只觉得头昏脑胀，眼前一黑|^你的眼前一黑', t):
            self.emit('faint', {'who': 'me'})
            self.log('danger', '昏过去了')
            self.end_combat('faint')
            self.set_posture('faint')
            return True
        if t.startswith('你在地上悄悄地翻了个身'):
            self.set_posture('stand')
            return True
        if re.match('你死了', t) and self.now - self.feigned < 15:
            self.feigned = 0
            self.log('note', '装死脱身')
            self.end_combat('stop')
            self.set_posture('faint')
            return True
        if re.search('鬼门关|^你(已经)?死了|你被.{1,14}杀死了', t):
            self.cure('poison')
            self.cure('stuck')
            self.emit('death', {'who': 'me'})
            self.log('danger', '角色死亡')
            self.end_combat('death')
            self.set_posture('faint')
            return True
        m = re.match('^(.{1,14}?)扑在地上.*死了', t) or re.match('^(.{1,14}?)(?:惨叫一声.*|倒在地上.*)死了', t)
        if m:
            self.people_leave(m[1], quiet=True)
            self.foes.pop(m[1], None)
            self.arms.pop(m[1], None)
            self.emit('death', {'who': m[1]})
            if self.s['combat'] and self.s['combat']['enemy']['name'] == m[1]:
                self.end_combat('win')
            return True
        m = re.match('^(.{1,14}?)(?:脚下一个不稳，跌在地上一动也不动了|摇晃了几下.*昏)', t)
        if m and m[1] != '你':
            self.emit('faint', {'who': m[1]})
            return True
        c = self.s['combat']
        if self.p_inner(t, c):
            return True
        if self.p_side(t, c and c['enemy']['name']):
            return True
        if not c:
            x = self.lead_of(t)
            a = x and x != '你' and ('你' in t) and (self.now - self.foes.get(x, -99) < 10) and (not arts.TALK.search(t)) and arts.find(t)
            if not a or not a['ult']:
                return False
            self.foes = {n: at for n, at in self.foes.items() if n == x}
            c = self.start_combat(x)
        foe = c['enemy']['name']
        if re.match('^你(?:身行)?向后一跃，跳出战圈|^你.{0,6}跳出战圈', t):
            self.end_combat('stop')
            return True
        if re.match(re.escape(foe) + '(?:向.{1,4}逃去|往.{1,4}(?:落荒而逃|离开)|.{0,6}跳出战圈)', t):
            self.emit('combat.flee', {'name': foe})
            if '逃去' not in t:
                self.end_combat('enemy_left')
            return True
        who = self.who_in(t)
        lead = self.lead_of(t)
        if self.multi and re.search(self.multi['until'], t):
            self.emit('combat.art_end', {'by': 'me' if t.startswith('你') else 'enemy', 'art': self.multi['id']})
            self.multi = None
            return True
        if arts.CHAIN.search(t):
            if lead in ('你', foe):
                self.chained = self.last_combat = self.now
            return True
        art = None if arts.TALK.search(t) else arts.find(t)
        if art and art.get('who'):
            lead = art['who']
        if art and art.get('on') in ('你', foe):
            lead = foe if art['on'] == '你' else '你'
        if art and (not lead) and art.get('after') and self.run and (self.now - self.run[1] < 3):
            lead = self.run[0]
        if art and '自行向' in t:
            to = t.split('自行向', 1)[1]
            lead = '你' if to.startswith(foe) else foe if to.startswith('你') else None
        if art and art.get('parry'):
            if lead == '你' or (lead == foe and (not self.at_other(lead, t))):
                self.last_combat = self.now
                self.result(lead, 'parry', t, name=art['name'])
            self.move_buf = None
            return True
        if art:
            if lead and art['ult'] and (not art.get('after')):
                self.run = (lead, self.now)
            if not lead or (lead != '你' and lead != foe and (not self.foe_on_me(lead, t, art['ult']))) or (lead == foe and self.at_other(lead, t)):
                return True
            self.last_combat = self.now
            m = self.THROWN.match(t) or re.search('将手中.*?的(.{1,8}?)脱手|赶上(.{1,8}?)伸掌', t)
            buf, self.move_buf = (self.move_buf, None)
            self.emit_move(lead, art['name'], (buf['text'] if buf and (not art['id']) and (buf['who'] == lead) and (self.now - buf['ts'] < 1.5) else '') + t, thrown=m and next((x for x in m.groups() if x)), art=art)
            if art.get('until'):
                self.multi = art
            return True
        if (self.DODGE.search(t) or (lead and arts.FOOTWORK.search(t))) and who:
            d = who
            nm = self.MOVE.search(t) or re.search('『(水遁)』', t)
            if d not in ('你', foe):
                return True
            self.last_combat = self.now
            self.result(d, 'dodge', t, **{'name': nm[1]} if nm else {})
            self.move_buf = None
            return True
        if self.PARRY.match(t):
            d = who if who else foe if getattr(self, 'cur', {}).get('by') == 'me' else '你'
            if '他' in t[:6] or '她' in t[:6]:
                d = foe if getattr(self, 'cur', {}).get('by', 'me') == 'me' else '你'
            self.last_combat = self.now
            self.result(d, 'parry', t)
            return True
        m = self.COMBO.match(t)
        if m and getattr(self, 'cur', None):
            self.last_combat = self.now
            blade = self.cur['kind'] == 'blade'
            self.emit_move('你' if self.cur['by'] == 'me' else self.cur['actor'], m[1].strip('！!'), '刀' if blade else '', art=blade and {'id': 'kuangdao', 'style': 'bloodblade', 'ult': True, 'kind': 'blade', 'follow': True, 'multi': True} or None)
            return True
        m = self.SEALED.match(t)
        if m:
            if m[1] in ('你', foe):
                self.last_combat = self.now
                self.result(m[1], 'control', t)
            return True
        if self.HITLINE.match(t):
            hurt = self.who_in(t)
            by = getattr(self, 'cur', None)
            self.last_combat = self.now
            self.result({'me': '你', 'enemy': foe}[by['target']] if by else hurt or foe, 'control' if re.search('不知所措|手忙脚乱|头晕|呆立|措手不及', t) else 'hit', t)
            return True
        if self.tint and lead and self.p_flash(lead, foe, t):
            return True
        nm = arts.said(t)
        aimed = re.search('向(你|%s)|(贯入|划向|刺向|劈向|拍向|拂向|按向)(你|%s)' % (re.escape(foe), re.escape(foe)), t)
        if nm and (not re.match('^你(经过|尚未|从现在|正)', t)) and (not t.startswith('(')) and (not arts.TALK.search(t)):
            prev = self.move_buf if self.move_buf and self.now - self.move_buf['ts'] < 1.5 else None
            tgt = aimed and (aimed[1] or aimed[3])
            if not lead and prev and (not (tgt == '你' and prev['who'] == '你')):
                lead = prev['who']
            if lead is None:
                lead = (who if who in self.foes else foe) if tgt == '你' else '你' if tgt == foe else who
            full = (prev['text'] if prev and prev['who'] == lead else '') + t
            if lead == '你' or (lead == foe and (not self.at_other(lead, full))) or (lead and lead != foe and self.foe_on_me(lead, full)):
                self.last_combat = self.now
                self.emit_move(lead, nm[1], full)
            self.move_buf = None
            return True
        if (who in ('你', foe) or (who and lead == who and self.foe_on_me(who, t))) and re.search('[，！]$|，', t) and (not re.match('^你(附近|正忙|对着空气|装备|放下)', t)):
            self.move_buf = {'who': who, 'text': t, 'ts': self.now}
            if who == foe or aimed:
                self.last_combat = self.now
        return False

    def pair(self, a, b):
        """a 打 b：各是哪一边的，记进 sides。跟我动过手的是对面，打他们的是帮我们的；都没打过交道就看是不是玩家。分不出返回 None。"""
        flip, s = ({'ally': 'foe', 'foe': 'ally'}, self.sides)
        x, y = (s.get(a), s.get(b))
        if not x and (not y):
            npc = {p['name']: p['npc'] or bool(p['title']) for p in self.s['people']}
            if npc.get(a) == npc.get(b) or None in (npc.get(a), npc.get(b)):
                return None
            x = 'foe' if npc[a] else 'ally'
        x = x or flip[y]
        y = y or flip[x]
        if x == y or '你' in (a, b):
            return None
        s[a], s[b] = (x, y)
        self.aims[a] = (b, self.now)
        self.aims.setdefault(b, (a, self.now))
        return (x, y)

    def side_move(self, a, b, name, text, art=None):
        """别人出的一招。team 是出手的人那一边；target 没写明就是 None。"""
        k, style = self.shape(name, text, art)
        self.nameless(a, art, text, k, style)
        d = {'actor': a, 'target': b, 'team': self.sides[a], 'name': name, 'kind': k, 'kindName': KIND_CN.get(k, '武功'), 'ult': bool(art and art['ult']), 'style': style, 'art': art and art['id'] or None}
        d = _or(d, {x: True for x in ('follow', 'multi', 'auto') if art and art.get(x)})
        self.act, self.wind = ({'actor': a, 'target': b, 'ts': self.now}, None)
        self.arm_of_move(a, text, k)
        self.emit('side.move', d)

    def side_plain(self, a, b):
        """没认出招名、只看见结果的一下，照铺垫的那句话猜用的什么。"""
        w = self.wind if self.wind and self.wind[0] == a and (self.now - self.wind[3] < 1.5) else None
        self.side_move(a, b, w and w[4], w[2] if w else '', w and w[5])

    def side_late(self, on):
        """先看见出招、没写打谁，也还不知道是哪边的；等结果写出挨打的是谁，再补报那一招。"""
        w = self.wind if self.wind and self.now - self.wind[3] < 1.5 else None
        on = w and (w[1] or on)
        if not on or on == w[0] or (not self.pair(w[0], on)):
            return None
        self.side_plain(w[0], on)
        return self.act

    def p_side(self, t, foe):
        """这句话说的是别人之间动手：认出来就报 side.*，不算到我和主要敌人头上。"""
        if t.startswith('(') or arts.TALK.search(t):
            return False
        lead, now = (self.lead_of(t), self.now)
        act = self.act if self.act and now - self.act['ts'] < 1.5 else None
        art = arts.find(t)
        if art and art.get('who'):
            lead = art['who'] if art['who'] in self.names() else lead
        if art and art.get('on') and act and (art['on'] in (act['target'], act['actor'])):
            lead = act['actor'] if art['on'] == act['target'] else act['target']
        if art and (not lead) and art.get('after') and act and self.run and (now - self.run[1] < 3) and (self.run[0] == act['actor']):
            lead = self.run[0]
        dodge, hit = (self.DODGE.search(t) or (lead and arts.FOOTWORK.search(t)), self.HITLINE.match(t))
        if '你' in t:
            return False
        if art and art.get('parry'):
            by = max((n for n in self.names() if n != lead and n in t.replace(lead or '', '')), key=len, default=None)
            if not lead or not by or (not self.pair(by, lead)):
                return False
            if act:
                act['ts'] = now
            self.emit('side.result', {'by': by, 'on': lead, 'team': self.sides[lead], 'result': 'parry', 'name': art['name']})
            return True
        sealed = self.SEALED.match(t)
        if sealed and act and (act['target'] == sealed[1]):
            act['ts'] = now
            self.emit('side.result', {'by': act['actor'], 'on': sealed[1], 'team': self.sides.get(sealed[1]), 'result': 'control'})
            return True
        if sealed and sealed[1] != foe:
            return True
        if hit or self.PARRY.match(t):
            who = next((n for n in sorted(self.names(), key=len, reverse=True) if n in t), None)
            act = act or self.side_late(who)
            if not act or not act['target']:
                return False
            if who and act.get('guess') and (who not in (act['actor'], act['target'])) and self.pair(act['actor'], who):
                act['target'] = who
            if who and who not in (act['actor'], act['target']):
                return False
            act['ts'] = now
            kind = 'parry' if not hit else 'control' if re.search('不知所措|手忙脚乱|头晕|呆立|措手不及', t) else 'hit'
            self.emit('side.result', {'by': act['actor'], 'on': act['target'], 'team': self.sides.get(act['target']), 'result': kind})
            return True
        if dodge:
            if not act and self.wind and (not self.wind[1]):
                act = self.side_late(self.who_in(t))
            if act and act['target'] and (self.who_in(t) in (act['target'], act['actor'])) and (lead == act['target'] or not lead):
                self.emit('side.result', {'by': act['actor'], 'on': act['target'], 'team': self.sides.get(act['target']), 'result': 'dodge'})
                return True
            return False
        combo = self.COMBO.match(t)
        if combo and act:
            self.side_move(act['actor'], act['target'], combo[1].strip('！!'), '', None)
            return True
        if not lead or lead == '你':
            return False
        rest = t.replace(lead, '')
        to = max((n for n in self.names() if n != lead and n in rest), key=len, default=None)
        named = bool(to)
        if not named:
            if self.sides.get(lead) != 'ally' and (lead == foe or self.foe_on_me(lead, t)):
                return False
            to = self.aims.get(lead, (None, 0))
            to = to[0] if now - to[1] < 8 else None
            if not to and self.sides.get(lead) == 'ally':
                to = foe
        if arts.CHAIN.search(t):
            return named and bool(self.pair(lead, to))
        nm = arts.said(t)
        nm = None if nm and re.search('[，！？。]', nm[1]) else nm
        if not art and self.tint:
            art = arts.flash(t, [n for n in self.names() if n in t])
        fighting = to and any((x in self.foes or now - self.aims.get(x, (0, 0))[1] < 20 for x in (lead, to)))
        if not art and (not (nm and fighting)):
            if to and re.search('[，！]', t):
                self.wind = (lead, to, t, now, nm and nm[1], None)
            return False
        if art and (not to) and (lead not in self.sides):
            self.wind = (lead, None, t, now, art['name'], art)
            return False
        if not (self.pair(lead, to) if to else lead in self.sides):
            return False
        if art and art['ult']:
            if not art.get('after') and (not art['id']) and self.run and (self.run[0] == lead) and (now - self.run[1] < 3):
                art = _or(art, {'follow': True})
            self.run = (lead, now)
        if art and art.get('follow') and (not to):
            return True
        self.side_move(lead, to, arts.shown(art) if art else nm[1], t, art)
        self.act['guess'] = not named
        return True

    def p_flash(self, lead, foe, t):
        """表里没有、整句带色的绝招。只认正在打我的人和我自己出手的；接着上一招的几句不另报招名。"""
        if arts.TALK.search(t) or (lead != '你' and lead != foe and (not self.foe_on_me(lead, t, True))) or (lead == foe and self.at_other(lead, t)):
            return False
        ours = [n for n in self.names() if n in t]
        art = arts.flash(t, ours)
        if not art:
            return False
        if not art['ult']:
            self.last_combat, self.move_buf = (self.now, None)
            self.emit_move(lead, art['name'], t, art=art)
            return True
        if self.run and self.run[0] == lead and (self.now - self.run[1] < 3):
            art['follow'] = True
        k = weapons.kind_of(weapons.seen(t, lead))
        if k in weapons.CAN:
            art['kind'] = k
        self.run, self.last_combat, self.move_buf = ((lead, self.now), self.now, None)
        self.emit_move(lead, arts.shown(art), t, art=art)
        s = self.masked(t, ours)
        if len(self.new_arts) < 300 and (not re.search('[向朝对往](?!你|某|前|后|左|右|上|下|外|对方|对手|方|来|空|四)[\\u4e00-\\u9fff]{2,4}(?:[，！。就]|$)', s)):
            self.new_arts.setdefault(re.sub('\\d+', 'N', s)[:140], ('' if art.get('guess') else art['name'] or '', self.cur['kind']))
        return True

    def masked(self, t, names):
        for n in sorted({*names, self.s['hero']['name'] or '你'}, key=len, reverse=True):
            t = t.replace(n, '你' if n == '你' else '某')
        return re.sub('\\d+', 'N', t)

    def nameless(self, who, art, t, kind, style):
        """记下一次叫不出名字、或者名字是暂定的绝招。只在内存里攒着，不影响画面。"""
        if not art or (art.get('name') and (not art.get('guess'))) or (not art['ult']) or art.get('follow') or art.get('after') or (not t):
            return
        s = self.masked(t, [n for n in self.names() if n in t])
        k = art.get('id') or s
        if k not in self.unnamed and len(self.unnamed) >= 100:
            return
        x = self.unnamed.setdefault(k, {'n': 0, 'text': s[:300], 'art': art.get('id') or '', 'who': self.s['hero']['name'] or '' if who == '你' else who, 'place': (self.s['room'] or {}).get('name') or '', 'kind': kind, 'style': style})
        x['n'] += 1

    def set_posture(self, p):
        if p != self.s['posture']:
            self.s['posture'] = p
            self.emit('posture', {'posture': p})

    def p_posture(self, t, _):
        if not t.startswith('你'):
            return False
        if re.search('盘膝坐下|盘膝而坐|坐下来?(运气|运功|开始)|开始打坐|闭目(运功|打坐)|手捏剑诀|摆开.*坐|气沉丹田|五心向天|盘腿坐下|运气用功', t) and (not re.search('站起', t)):
            self.set_posture('meditate')
            return True
        if re.search('开始(修炼|吐纳|静坐)|闭目静坐', t):
            self.set_posture('meditate')
            return True
        if re.search('站了?起来|收功|吐纳完毕|内力收回丹田|长长吐了一口气|长长地?(舒|吐)|睁开眼睛|缓缓站起|运功完毕|现在不忙', t):
            if self.s['posture'] == 'meditate':
                self.set_posture('stand')
            return True
        if re.search('你慢慢(?:地)?(?:醒|睁开)|悠悠醒|终于醒|知觉.*恢复|你.*清醒过来', t):
            self.set_posture('stand')
            return True
        if re.search('倒在.*睡着|往.*一躺|进入了?梦乡|躺下', t):
            self.set_posture('sleep')
            return True
        if re.search('一觉醒来|精神饱满.*起', t):
            self.set_posture('stand')
            return True
        return False
    COME = re.compile('^(?:.{0,16}的)?([^，。\\s的]{1,14}?)(?:赤膊精光地|一丝不挂地)?(?:(?:装备|身穿)([^，。]{1,10}?))?(?:手执([^，。]{1,10}?))?(?:[往向][^，。\\s]{1,6}?)?(?:走了过来|奔了过来|跑了过来|慢慢地走了过来)。$')
    LEAVE = re.compile('^([^，。\\s]{1,14}?)(?:往|向)(\\S{1,4})(?:离开|落荒而逃了|逃去|走去)。?$')

    def p_people(self, t, _):
        m = self.COME.match(t)
        if m:
            n = m[1]
            self.arms.pop(n, None)
            if m[3]:
                self.arms[n] = {'name': m[3], 'kind': weapons.kind_of(m[3])}
            if not any((p['name'] == n for p in self.s['people'])):
                p = _or({'name': n, 'id': None, 'title': '', 'npc': n in self.known_npcs, 'look': look_of(n), 'species': self.kin(n), 'state': None, 'weapon': self.arms.get(n)}, self.faced(n, npc=n in self.known_npcs))
                if m[2] and slot_of(m[2]):
                    self.outfits[n] = _or(self.outfits.get(n) or {}, {slot_of(m[2]): m[2]})
                if n in self.outfits:
                    p['worn'] = self.outfits[n]
                self.s['people'] = self.s['people'] + [p]
                self.emit('person.enter', p)
            return True
        m = self.LEAVE.match(t)
        if m and m[1] != '你':
            self.people_leave(m[1], m[2])
            return True
        return False

    def people_leave(self, name, to=None, quiet=False):
        self.arms.pop(name, None)
        for i, p in enumerate(self.s['people']):
            if p['name'] == name:
                self.s['people'] = self.s['people'][:i] + self.s['people'][i + 1:]
                self.emit('person.leave', {'name': name, 'id': p['id'], 'to': to, 'dead': quiet})
                return
    WHO = '[^，。！？；：:「」“”【】（）()\\s]{1,12}?'
    YELL = re.compile(f'^({WHO})对[着著]?({WHO})(啐了一口|猛吼一声|大吼一声|大喝一声|吼道|喝道|一声奸笑)[，,]?[：:]\\s*(.+)$')
    RETORT = re.compile(f'^({WHO})(?:恨恨地|气急败坏的|有气无力地|冷冷地|深吸口气，)?(?:(?:瞪大眼，)?(对你|对着你)(?:大声)?|对({WHO}))?(?:说道|叫道|喊道|嚷道|喝道|冷笑道)[：:，,]\\s*(.+)$')
    GLARE = re.compile(f'^({WHO})(?:额头青筋跳动，(冷哼)了一声.*向着你就冲了过去|一眼瞥见你，「(哼)」的一声冲了过来)')
    THREAT = re.compile('受死|认命|找死|命也拿来|命来|拿命|不耐烦|撒野|拼了|鱼死|走着瞧|教训|去死|点子硬|还不乖乖|纳命|送你上|祭日|死期|取你性命|留下.{0,4}钱财|大胆狂徒')

    def p_taunt(self, t):
        if t.startswith('【'):
            return
        m = self.GLARE.match(t)
        if m:
            return self.taunt(m[1], '你', '哼！', 'glare')
        m = self.YELL.match(t)
        if m:
            said = m[4].split('，只见')[0]
            if m[3] == '大喝一声' and '看招' in said:
                return self.taunt(m[1], m[2], '看招！', 'hit')
            kind = 'rob' if '钱财' in said else 'curse'
            if m[1] != '你' or m[2] != '你':
                self.taunt(m[1], m[2], said, kind)
            return
        m = self.RETORT.match(t)
        if m and m[1] != '你' and self.THREAT.search(m[4]):
            self.taunt(m[1], '你' if m[2] else m[3] or '', m[4], 'retort')

    def taunt(self, actor, target, text, kind):
        text = re.sub('！[，,]', '！', text.strip().strip('「」“”"')).strip('「」“” ')[:60]
        if not text or re.search('[「」]', text):
            return
        who = lambda n: 'me' if n in ('你', self.s['hero'].get('name')) else n
        self.emit('taunt', {'actor': who(actor), 'target': who(target) if target else '', 'text': text, 'kind': kind})

    def p_mission(self, t, _):
        m = re.match('^(?:> ?)*你今日已完成了\\s*(\\d+)\\s*/\\s*(\\d+)\\s*次(\\S+?)任务', t)
        if m:
            done, limit = (int(m[1]), int(m[2]))
            kind = next((k for r, k in DAILY if r.fullmatch(m[3])), None)
            x = self.s['mission']
            if kind:
                self.daily[kind] = (done, limit, self.now)
            if kind and x['id'] == kind:
                x['done'], x['limit'] = (done, limit)
                self.emit('mission', x)
            name = MISSIONS.get(kind, m[3]) + ('·' + m[3] if kind == 'mission_npc' else '')
            self.log('mission', '%s：今日第 %d 次' % (name, done) + ('，满额只有 %d 次，奖励大减' % limit if done > limit else ''))
            return True
        if t.startswith('你获得奖励'):
            self.reward = self.now
            return True
        if self.reward and self.now - self.reward < 2 and re.search('经验|潜能|白银|黄金|阅历', t):
            self.reward = None
            gains = [{'name': n, 'amount': cn_num(a)} for a, n in re.findall('([零一二三四五六七八九十百千万两]+)[点两文](实战经验|潜能|江湖阅历|白银|黄金|铜钱)', t)]
            self.emit('reward', {'text': t.rstrip('。'), 'gains': gains})
            self.log('reward', '获得' + t.rstrip('。'))
            return True
        m = re.match('^(.{1,14}?)最近出现在[:：]\\s*(\\S*)', t)
        if m:
            self.s['mission']['target'] = m[1]
            self.emit('mission', self.s['mission'])
            return True
        m = re.match('“(?:江洋大盗|近有扰民野兽)「(.{1,12}?)」(?:，悬赏捉拿|出没于)', t)
        if m:
            self.s['mission']['target'] = m[1]
            self.emit('mission', self.s['mission'])
            return True
        m = re.search('『(.{1,12}?)』(?:这个家伙|.{0,6}最近|.{0,6}碍眼)', t)
        if m and '对你' in t:
            self.s['mission']['target'] = m[1]
            self.emit('mission', self.s['mission'])
            return True
        if t.startswith('你发现事情不大对了') or '上次被杀' in t:
            return True
        if '这个方向没有出路' in t or '你的动作还没有完成，不能移动' in t or re.match('你(?:还)?.{0,6}不能(移动|离开)', t):
            for i, (k, _) in enumerate(self.pending):
                if k == 'move':
                    del self.pending[i]
                    break
            return True
        return False
