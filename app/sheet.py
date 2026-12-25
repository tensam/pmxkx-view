"""武功清单和个人资料卡：把 skills、enable、score、score2 的整段输出读成一份，给“武功”和“人物”两个面板用。

每读完一段就整份换掉，忘掉的武功、变了的栏目不会留在里面；半截的不算。
武功按游戏自己的“武功技能大全”（help skill_list）分类，表在 skill_groups.json；表里没有的归“没有分类”。
修为只有“已练点数”，升一级要多少点游戏没写，实录里也对不出规律，所以不算百分比。
"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import json, os, re
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skill_groups.json'), encoding='utf8') as _f:
    GROUPS = json.load(_f)
OTHER = '没有分类'
ORDER = list(dict.fromkeys((g for x in GROUPS.values() for g in x['in']))) + [OTHER]
COMMON = {'基本武技', '基本知识', '吐纳心法'}
SKILL = re.compile('^(★?)\\s*(\\S{2,12}) \\(([a-z][a-z-]+)\\)\\s+- (\\S+)\\s+(\\d+)/\\s*(\\d+)')
ENABLE = re.compile('^(\\S{2,4}) \\(([a-z]+)\\)\\s*：\\s*(\\S+)\\s+有效等级：\\s*(\\d+)')
LABEL = re.compile('(?:(?<=[┃│║\\s])|^)([\\u4e00-\\u9fff]\\s+[\\u4e00-\\u9fff]|[\\u4e00-\\u9fff]{2,8})[：:]')
TOP, END, WALL, RULE = (re.compile('^[┏╔┌]'), re.compile('^[┗╚└]'), re.compile('[┃│║]'), re.compile('^≡[─═]+'))
SLAIN = re.compile('^上次被杀：(.+)$')
TITLE = re.compile('^[【〖].{1,24}?[】〗]\\s*(\\S.{0,30}?)\\s+\\S+\\([A-Za-z]+\\)$')
ASKED = 6
FRAME = re.compile('[┏┓┗┛┣┫┳┻━─]+')

def squeeze(v):
    """去掉边框、垫的空格和整个包住内容的括号；说法本身不改。"""
    v = re.sub('\\(\\s+', '(', re.sub('\\s+', ' ', FRAME.sub('', v))).strip()
    m = re.fullmatch('[「【〖]([^「」【】〖〗]*)[」】〗]', v)
    if not m:
        return v
    v = m[1].strip()
    return v.replace(' ', '') if re.fullmatch('[一-鿿 ]+', v) else v

def cells(line):
    """一行资料 → [[栏目, 内容]]。没有栏目名的整句（“出家人六根清静……”）栏目写空。"""
    out = []
    for part in WALL.split(line):
        at = list(LABEL.finditer(part))
        head = squeeze(part[:at[0].start()] if at else part)
        if re.search('[一-鿿]', head):
            out.append(['', head])
        out += [[re.sub('\\s', '', m[1]), squeeze(part[m.end():at[i + 1].start() if i + 1 < len(at) else None]).rstrip('.')] for i, m in enumerate(at)]
    return out

def group(i, sect):
    """同一门武功列在几处时：基本功归基本，其余先看是不是自己门派的。"""
    l = GROUPS[i]['in'] if i in GROUPS else [OTHER]
    if l[0] in COMMON:
        return l[0]
    return next((g for g in l if sect and g.startswith(sect[:2])), l[0])

class Sheet:

    def __init__(self):
        self.data = {'skills': None, 'enable': None, 'score': None, 'score2': None}
        self.want, self.part, self.last, self.tail = ([], None, '', None)

    def sent(self, cmd, now):
        if cmd in ('score', 'score2'):
            self.want = [w for w in self.want if now - w[1] < ASKED] + [(cmd, now)]

    def feed(self, t, now, sect=None):
        """喂一行。有一份读完了就返回 True。"""
        p, last, self.last = (self.part, self.last, t)
        if self.tail and t:
            row, self.tail = (self.tail, None)
            m = SLAIN.match(t)
            if m and now - row['at'] < ASKED:
                row['rows'].append(['上次被杀', squeeze(m[1])])
                return True
        if t.startswith('你目前所掌握的技能'):
            self.part = {'k': 'skills', 'at': now, 'l': [], 'rules': 0}
            return False
        if t.startswith('以下是你目前使用中的特殊技能'):
            self.part = {'k': 'enable', 'at': now, 'l': []}
            return False
        if TOP.match(t):
            self.want = [w for w in self.want if now - w[1] < ASKED]
            asked = [w[0] for w in self.want]
            k = 'score' if '个人资料卡' in t and (not asked or 'score' in asked) else 'score2' if '个人状态加成' in t and (not asked or 'score2' in asked) else None
            if k:
                self.want = [w for w in self.want if w[0] != k]
                m = TITLE.match(last)
                self.part = {'k': k, 'at': now, 'l': [['称号', squeeze(m[1])]] if m and k == 'score' else []}
            return False
        if not p:
            return False
        if now - p['at'] > ASKED:
            self.part = None
            return False
        if p['k'] == 'skills':
            m = SKILL.match(t)
            if m:
                p['l'].append({'id': m[3], 'name': m[2], 'desc': m[4], 'level': int(m[5]), 'points': int(m[6]), 'on': bool(m[1]), 'group': group(m[3], sect), 'kind': (GROUPS.get(m[3]) or {}).get('kind') or []})
            elif RULE.match(t):
                p['rules'] += 1
                if p['rules'] == 2:
                    return self.done({'at': now, 'list': sorted(p['l'], key=lambda x: ORDER.index(x['group']))})
        elif p['k'] == 'enable':
            m = ENABLE.match(t)
            if m:
                p['l'].append({'slot': m[1], 'name': m[3], 'level': int(m[4])})
            else:
                return self.done({'at': p['at'], 'list': p['l']})
        elif END.match(t):
            r = {'at': now, 'rows': p['l']}
            self.tail = r if p['k'] == 'score' else None
            return self.done(r)
        elif WALL.match(t):
            p['l'] += cells(t)
        return False

    def tick(self, now):
        """激发清单没有结尾，后面没有别的文字时靠这里收。"""
        p = self.part
        return bool(p and p['k'] == 'enable' and (now - p['at'] > 1.5)) and self.done({'at': p['at'], 'list': p['l']})

    def done(self, d):
        self.data = _or(self.data, {self.part['k']: d})
        self.part = None
        return True
