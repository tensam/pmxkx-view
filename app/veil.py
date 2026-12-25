import re, unicodedata
from parser import MISSIONS
COLOR = re.compile('\\x1b\\[[\\d;]*m')
OTHER = re.compile('[\\x00-\\x08\\x0b-\\x1f\\x7f]')
OPEN = {'闲聊', '谣言', '江湖逸事', '江湖传闻', '传闻', '侠客行', '系统公告', '前线告急', '自然奇观', '窗外', '泥潭闲语', '朝廷急报', '神书系统'}
TALK = re.compile('告诉你|^\\W*你告诉|回答你|^\\W*你回答|耳边|耳语|悄悄.{0,8}说|(?:tell|reply|whisper)\\b')
CHAN = re.compile('^\\s*[★☆※◆]?\\s*[【\\[〖『「（(<](.{1,12}?)[】\\]〗』」）)>]\\s*(.*)$')
SAID = re.compile('^[^：:]{1,24}\\([A-Za-z][A-Za-z ]*\\)\\s*[：:]|^[^：:，。\\s]{1,12}[：:]')
GROUP = re.compile('帮|派|门|队|会|师|巫师|同盟|好友|家族')
MONEY = re.compile('白银|黄金|铜钱|铜板|银票|金票|存款|银子|两银|钱庄|文钱|\\b(?:silver|gold|coin|cash)\\b', re.I)
INSIDE = re.compile('(?<!\\d)\\d{1,3}(?:\\.\\d{1,3}){3}(?!\\d)|https?:|www\\.|地址已隐藏|[\\w-]+\\.(?:com|net|cn|org|tin|py|json|jsonl|map|sock)\\b|密码|口令|passw|proxy|代理(?:IP|出口|服务|异常|断|连)|出口IP|连线|来自.{0,6}\\d|/(?:app|data|home|usr|tmp|etc|var|root|proc)\\b|localhost|docker|容器|runner|Traceback|Exception|Errno|#(?:ERROR|SYN|WARN|FATAL)|File "|\\b5678\\b', re.I)
VERBS = set()
CMD = re.compile("^[A-Za-z0-9_\\u4e00-\\u9fff .,*+'-]{1,60}$")
_N, _T, _J = ('『[^』A-Za-z/\\\\]{1,16}』', '(?:\\d{1,3} 分 \\d{1,2} 秒|\\d{1,3} 分钟|\\d{1,2} 秒|\\d+ 秒)', '[一-龥]{2,10}')
STATE = re.compile('(?!)')
SENT = re.compile('^半分钟里把 (.{1,40}) 发了 (\\d+) 次$')
GLYPH = '\\u4e00-\\u9fff\\u3041-\\u30ffA-Za-z0-9０-９Ａ-Ｚａ-ｚ·★☆●○▲△◆◇■□×'
NAME = re.compile(f'^[{GLYPH}]{{1,12}}$')
ART = re.compile('^[# ]{0,60}$')
KINDS = {'still', 'repeat', 'bounce', 'place', 'lost', 'restart'}
BY = {'game', 'bot', 'state', 'alarm'}

def wide(s):
    return sum((2 if unicodedata.east_asian_width(c) in 'WF' else 1 for c in s))

def num(x):
    return x if isinstance(x, (int, float)) and (not isinstance(x, bool)) else None

def name(x):
    return x if isinstance(x, str) and NAME.match(x) else None

def private(t):
    if TALK.search(t):
        return True
    m = CHAN.match(t)
    if not m or m[1].strip() in OPEN or m[1] != m[1].strip():
        return False
    return bool(SAID.match(m[2]) or (GROUP.search(m[1]) and re.search('[：:]', m[2])))

def command(s):
    return s if CMD.match(s) and s.split(' ')[0] in VERBS and (not MONEY.search(s)) and (not INSIDE.search(s)) and (not TALK.search(s)) else None

def words(t):
    if not isinstance(t, str) or len(t) > 90:
        return None
    m = SENT.match(t)
    if m:
        return t if command(m[1]) else '半分钟里同一条指令发了 %s 次' % m[2]
    return None if INSIDE.search(t) or MONEY.search(t) or TALK.search(t) or re.search('[/\\\\<>{}$#=]|[A-Za-z]{3}', re.sub('『[^』]{1,16}』', '', t)) else t

class Veil:

    def __init__(self):
        self.cut = False

    def row(self, r):
        by, s, ts = (r.get('by'), r.get('s'), num(r.get('ts')))
        if by not in BY or not isinstance(s, str) or ts is None:
            return None
        t = COLOR.sub('', s)
        if by == 'game':
            if self.cut and (not CHAN.match(t)):
                self.cut = wide(t) >= 70
                return None
            self.cut = False
            if private(t):
                self.cut = wide(t.rstrip()) >= 70
                return None
            if MONEY.search(t) or INSIDE.search(t) or OTHER.search(t):
                return None
        elif by == 'bot':
            s = command(t)
        elif by == 'state':
            s = t if STATE.match(t) else '自己停下了，等人来看' if t.startswith('已自动暂停') else None
        else:
            s = words(t)
        return None if s is None else {'ts': ts, 'by': by, 's': s[:600], 'o': r.get('o') if r.get('o') in (0, 1, 2) else 0}

    def rows(self, l):
        return [x for x in map(self.row, l) if x]

def track(t):
    if not isinstance(t, dict):
        return None
    p, z, w = (t.get('place') or {}, t.get('zone'), t.get('wait'))
    said = lambda x, **k: {'text': words(x.get('text')), 'at': num(x.get('at')), **k} if x and words(x.get('text')) else None
    area = p.get('area') if isinstance(p.get('area'), str) and words(p['area']) else None
    return {'name': t['name'] if t.get('name') in MISSIONS.values() else None, 'target': name(t.get('target')), 'place': {'area': area, 'room': words(p.get('room'))} if area else None, 'zone': {'ok': bool(z.get('ok')), 'name': words(z.get('name')), 'art': [a for a in (z.get('art') or [])[:17] if isinstance(a, str) and ART.match(a)]} if isinstance(z, dict) else None, 'took': num(t.get('took')), 'until': num(t.get('until')), 'step': words(t.get('step')), 'wait': {'text': words(w.get('text')), 'since': num(w.get('since')), 'until': num(w.get('until'))} if w and words(w.get('text')) and num(w.get('since')) else None, 'prev': said(t.get('prev'), ok=bool((t.get('prev') or {}).get('ok'))), 'why': said(t.get('why')), 'hand': [{'name': h['name'], 'target': name(h.get('target'))} for h in t.get('hand') or [] if words(h.get('name'))], 'alarms': [{'id': str(a['id'])[:24], 'ts': num(a.get('ts')), 'kind': a['kind'], 'text': words(a['text'])} for a in (t.get('alarms') or [])[-8:] if a.get('kind') in KINDS and words(a.get('text'))]}
