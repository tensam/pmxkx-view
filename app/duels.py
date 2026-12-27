import gzip, json, os, re, time
LEAD, TAIL, AFTER = (2000, 3000, 4)
LIMIT, LONGEST, MOST = (181, 240, 4000)
GLUE, SETTLE = (2, 270)
KEEP, ROOM = (5000, 50 * 1024 * 1024)
PICK_SECS, PICK_ULTS, PICK_MOST = (150, 11, 12)
BIG = 256 * 1024
ANSI = re.compile('\\x1b\\[[0-9;]*m')
GHOST = '的鬼魂'
CN = re.compile('[\\u4e00-\\u9fff·]{1,10}$')
BEGIN = re.compile('^(?:> ?)*你向(.{1,14}?)发起了挑战，比武时间限定')
BACK = re.compile('^(?:> ?)*云台峰 -\\s*$')
LOSE = re.compile('向后退了几步，说道：这场比试算我输了|向后一纵，躬身做揖说道：阁下武艺不凡|向后一纵，恨恨地说道：君子报仇|脸色一寒，说道：算了算了|纵声而笑，叫道：“你运气好|脸色微变，说道：佩服')
WIN = re.compile('哈哈大笑，说道：承让了|胜了这招，向后跃开三尺，笑道：承让|双手一拱，笑著说道：(?:承让|知道我的利害了吧)')
OFF = re.compile('断线了。?$')
SAY = re.compile('(?:说道|叫道|笑道|喝道|骂道)[：:]?\\s*[“「『]?([^”」』“「『]{1,60})')
MASTERS = set('黄药师 慕容博 任我行 虚竹 杨过 小龙女 金轮法王 宋远桥 梅超风 玄难大师 定闲师太 向问天 陈近南 封不平 杨逍 独臂神尼 黄钟公 何太冲 达而巴 枯荣大师 洪七公 丁春秋 欧阳锋 郭靖 黄蓉 令狐冲 风清扬 张三丰 灭绝师太 左冷禅 岳不群'.split())

def bare(s):
    return ANSI.sub('', s).strip()

def wide(s):
    return sum((2 if ord(c) > 11904 else 1 for c in s))

def plain(n):
    """名字里只留本名：去掉“的鬼魂”，“三国▲蔡文姬”这样带装饰的取后面一截。"""
    if n.endswith(GHOST) and len(n) > len(GHOST):
        n = n[:-len(GHOST)]
    return re.split('[^\\u4e00-\\u9fff·]', n)[-1] or n

def verdict(t, who):
    """收尾的一句 → 赢的是谁。不是收尾返回 None。who 是两个人的名字。"""
    t = re.sub('^(?:> ?)+', '', t)
    for i, n in enumerate(who):
        if t.startswith(n) and len(t) < 90:
            r = t[len(n):]
            if LOSE.match(r):
                return who[1 - i]
            if WIN.match(r):
                return n
    return None

def unfold(lines):
    """转播里长句按八十列折成几行，接回一句。短的标题行（^^玉进天池^^）不能接。"""
    out, open_ = ([], False)
    for t, s in lines:
        b = bare(s)
        if not b:
            continue
        if open_ and t - out[-1][0] < 0.3:
            out[-1][1] += s.strip()
        else:
            out.append([t, s.strip()])
        open_ = wide(b) >= 44 and b[-1] not in '。！？!?」”』）)…~：:.^'
    return out

def pair(who, ours=(), npcs=()):
    """谁站左边。上台的玩家站左边，守擂的站右边；我们和朋友的角色总在左边。"""
    a, b = who
    side = lambda n: 0 if n in ours else 2 if n in npcs or n in MASTERS else 1
    return (b, a) if side(b) < side(a) else (a, b)

def ended(row):
    """最后几句里有没有收尾的话，或有人断线。"""
    for _, s in row['lines'][-20:]:
        t = bare(s)
        for n in row['who']:
            t = t.replace(n, plain(n))
        if verdict(t, list(map(plain, row['who']))) or (OFF.search(t) and any((t.startswith(plain(n)) for n in row['who']))):
            return True
    return False

def glue(a, b):
    """同一场被切成两段的接起来。接不上返回 None。"""
    gap = b['ts'] - a['ts'] - a['secs']
    who = sorted(map(plain, a['who']))
    if len(who) != 2 or sorted(map(plain, b['who'])) != who or (not -1 < gap <= GLUE) or (b['ts'] + b['secs'] - a['ts'] > LONGEST):
        return None
    if ended(a):
        return None
    d = b['ts'] - a['ts']
    arms = {}
    for x in (a, b):
        for n, l in (x.get('arms') or {}).items():
            k = arms.setdefault(plain(n), [])
            k += [w for w in l if w not in k]
    return {'ts': a['ts'], 'secs': round(d + b['secs'], 1), 'who': who, 'arms': arms, 'lines': a['lines'] + [[round(t + d, 2), s] for t, s in b['lines']]}

def over(row):
    """这一段已经完整：分出了胜负，或打满三分钟。"""
    return row['secs'] >= 172 or ended(row)

class Own:
    """自己上台的那一场。逐行喂，打完返回一整段；平时什么都不留。"""

    def __init__(self, bad=None):
        self.bad, self.b = (bad, None)

    def line(self, ts, s):
        t = bare(s)
        b = self.b
        m = BEGIN.match(t)
        if m:
            self.b = {'ts': ts, 'secs': 0, 'who': ['你', m.group(1)], 'arms': {}, 'lines': [], 'first': True}
            return None
        if not b:
            return None
        done = bool(BACK.match(t))
        if done or ts - b['ts'] > LONGEST:
            self.b = None
            b['secs'] = round(min(ts - b['ts'], LONGEST), 1)
            return b if done and b['lines'] else None
        if t and len(b['lines']) < MOST and (not (self.bad and self.bad(t))):
            b['lines'].append([round(ts - b['ts'], 2), s])
        return None

    def drop(self):
        self.b = None

def fighter(d, name):
    """画人要用的几项。"""
    o = {'name': name}
    for k in ('sect', 'look', 'species', 'face', 'weapon', 'npc'):
        if d.get(k):
            o[k] = d[k]
    return o
KEEPS = {'inner', 'effect', 'combat.move', 'combat.result', 'combat.damage', 'combat.heal', 'combat.art_end', 'combat.condition'}

def shoot(row, parser, cleaner, me=None, ours=(), npcs=(), hour=None, bad=None, kind=None):
    """一段文字 → 一份录像。parser(clock) 给一个新的解析器，cleaner(名字) 给一个新的过滤器，两样都由调用的人带来。
    me 是亲历那一方的名字；hour(ts) 给游戏里的时辰（一天的第几分钟），不知道就是 None；bad(t) 说这句能不能给人看；kind(兵器名) 是哪类兵器。"""
    first = bool(row.get('first'))
    who = [plain(me if n == '你' and me else n) for n in row['who']]
    if len(who) != 2 or who[0] == who[1] or (not all((CN.match(n) for n in who))):
        return None
    a, b = who if first else pair(who, ours, npcs)
    lines = [[t, s] for t, s in row['lines'] if t <= LIMIT]
    for n in row['who']:
        if n != plain(n):
            lines = [[t, s.replace(n, plain(n))] for t, s in lines]
    if not first:
        lines = unfold(([t, s.replace(GHOST, '')] for t, s in lines))
    if not first:
        k = next((i for i, (_, s) in enumerate(lines) if a in bare(s) or b in bare(s)), 0)
        lines = lines[k:]
    now = [row['ts']]
    p = parser(lambda: now[0])
    c = cleaner(a)
    p.now = now[0]
    ev, win, end, late, off, hurt, put = ([], None, None, False, None, set(), lambda t, k, d: ev.append([int(t * 1000) + LEAD, k, d]))

    def fight():
        if not p.s['combat']:
            p.start_combat(b)
    p.out = []
    fight()
    s = json.loads(json.dumps(p.snapshot()))
    arm = {}
    foe = c.enemy(s['combat']['enemy'], s)
    hero = c.hero(dict({'name': a}, **p.faced(a)))
    for t, raw in lines:
        if end is not None and t - end > AFTER or t > LONGEST or len(ev) >= MOST:
            break
        txt = bare(raw)
        now[0] = row['ts'] + t
        w = None if end is not None else verdict(txt.replace('你', a) if first else txt, (a, b))
        talk = SAY.search(txt)
        by = 'me' if txt.startswith(a) or (first and txt.startswith('你')) else 'enemy' if txt.startswith(b) else None
        if talk and by and (not (bad and bad(txt))):
            x = talk.group(1).strip(' ，,')
            x and put(t, 'say', {'on': by, 'text': x[:40]})
        if w:
            win, end = ('a' if w == a else 'b', t)
            put(t, 'over', {'win': win})
            continue
        o = next((k for k, n in (('a', a), ('b', b)) if re.match('(?:> ?)*' + n + OFF.pattern, txt)), None) if end is None else None
        if o:
            off, end = (o, t)
            put(t, 'over', {'off': o})
            continue
        y = raw if first else raw.replace(a, '你')
        got = p.feed({'t': 'line', 's': y, 'ts': now[0]})
        for k, d in got:
            if k in ('combat.start', 'combat.end') and s.get('combat'):
                continue
            if k == 'vitals':
                v = d.get('qi') if first else None
                o = {'tier': d.get('tier'), 'tierText': d.get('tierText')}
                if v and v.get('cur') is not None:
                    o['qi'] = [v['cur'], v.get('max')]
                if o['tier'] is not None and o['tier'] < 9 and (t < 3) and ('me' not in hurt):
                    late = True
                if (o['tier'] is not None or 'qi' in o) and arm.get('cond') != o:
                    arm['cond'] = o
                    put(t, 'me.cond', o)
                continue
            if k == 'combat.condition' and (d.get('tier') or 0) < 9 and (t < 3) and ('enemy' not in hurt):
                late = True
            if k == 'combat.damage':
                hurt.add(d.get('on'))
            for k2, d2 in c.event(s, k, d, now[0]):
                if k2 in KEEPS:
                    put(t, k2, {x: v for x, v in d2.items() if v is not None and v is not False})
        m = re.match('^(?:> ?)*(.{1,12}?)(?:装备|抽出|拔出)(.{1,10}?)作(?:武器|兵器)', txt)
        if m and kind and kind(m.group(2)):
            o, n = ('me' if m.group(1) in (a, '你') else 'enemy' if m.group(1) == b else None, m.group(2))
            if o and arm.get(o) != n and CN.match(n):
                g = {'name': n, 'kind': kind(n)}
                if o not in arm:
                    (hero if o == 'me' else foe)['weapon'] = g
                else:
                    put(t, 'arm', dict(g, on=o))
                arm[o] = n
        fight()
        s['combat'] = s.get('combat') or json.loads(json.dumps(p.s['combat']))
        p.out = []
    if not any((e[1].startswith('combat.') for e in ev)):
        return None
    last = max([e[0] for e in ev] + [int(min(row['secs'], LIMIT) * 1000) + LEAD if end is None else 0])
    full = end is None and row['secs'] >= 172
    if full:
        win = 'draw'
        ev.append([last, 'over', {'win': 'draw'}])
    face = fighter(hero, a)
    face['weapon'] = hero.get('weapon')
    d = {'v': 1, 'id': int(row['ts']), 'at': round(row['ts'], 1), 'secs': round((last + TAIL) / 1000.0, 1), 'a': face, 'b': fighter(foe, b), 'win': win, 'off': off, 'src': 'own' if first else 'relay', 'late': late, 'est': bool(row.get('est')), 'hour': hour(row['ts']) if hour else None, 'ev': ev}
    return check(d)

def _n(x, top=1 << 40):
    return x if isinstance(x, (int, float)) and (not isinstance(x, bool)) and (0 <= x < top) else None
WORD = re.compile('[A-Za-z0-9_.-]{1,40}$')
TEXT = re.compile('[\\u3000-\\u303f\\u4e00-\\u9fff\\uff00-\\uffef·—…“”‘’0-9 ,.!?~、-]{1,40}$')

def _w(x):
    return x if isinstance(x, str) and WORD.match(x) else None

def _t(x):
    return x if isinstance(x, str) and TEXT.match(x) else None

def _b(x):
    return True if x is True else None

def _q(x):
    return [_n(x[0]), _n(x[1])] if isinstance(x, list) and len(x) == 2 and (_n(x[0]) is not None) else None

def _s(x):
    return x if x in ('me', 'enemy') else None

def _arm(x):
    return {'name': _t(x.get('name')), 'kind': _w(x.get('kind'))} if isinstance(x, dict) and _w(x.get('kind')) else None

def _face(x):
    return dict([(k, _w(v)) for k, v in x.items() if k in ('gender', 'age', 'hair', 'beard', 'face', 'dye') and isinstance(v, str) and _w(v)] + ([('years', x['years'])] if type(x.get('years')) is int and 0 < x['years'] < 1000 else [])) or None if isinstance(x, dict) else None
WINS = ('a', 'b', 'draw')
_off = lambda x: x if x in ('a', 'b') else None
SHAPE = {'say': {'on': _s, 'text': _t}, 'over': {'win': lambda x: x if x in WINS else None, 'off': _off}, 'arm': {'on': _s, 'name': _t, 'kind': _w}, 'me.cond': {'tier': _n, 'tierText': _t, 'qi': _q}, 'foe.cond': {'qi': _q}, 'inner': {'on': _s, 'phase': _w, 'name': _t}, 'effect': {'on': _s, 'id': _w, 'name': _t, 'secs': _n, 'phase': _w}, 'combat.move': {'by': _s, 'actor': _t, 'name': _t, 'kind': _w, 'style': _w, 'art': _w, 'ult': _b, 'follow': _b, 'multi': _b, 'chain': _b, 'thrown': _b, 'auto': _b}, 'combat.result': {'on': _s, 'result': _w, 'name': _t}, 'combat.damage': {'on': _s, 'amount': _n, 'crit': _b}, 'combat.heal': {'on': _s}, 'combat.art_end': {'by': _s, 'art': _w}, 'combat.condition': {'tier': _n, 'tierText': _t}}
MAN = {'name': lambda x: x if isinstance(x, str) and CN.match(x) else None, 'sect': _t, 'look': _w, 'species': _w, 'npc': _b, 'face': _face, 'weapon': _arm}

def _pick(shape, d):
    return {k: v for k, v in ((k, f(d.get(k))) for k, f in shape.items()) if v is not None}

def check(d):
    if not isinstance(d, dict) or not isinstance(d.get('a'), dict) or (not isinstance(d.get('b'), dict)) or (not isinstance(d.get('ev'), list)):
        return None
    a, b = (_pick(MAN, d['a']), _pick(MAN, d['b']))
    if not a.get('name') or not b.get('name') or type(d.get('id')) is not int or (not 1000000000.0 < d['id'] < 100000000000.0) or (not _n(d.get('at'))) or (not _n(d.get('secs'), 600)):
        return None
    ev, last = ([], 0)
    for e in d['ev'][:MOST + 10]:
        if not isinstance(e, list) or len(e) != 3 or type(e[0]) is not int or (not last <= e[0] < 600000) or (not isinstance(e[1], str)) or (e[1] not in SHAPE) or (not isinstance(e[2], dict)):
            continue
        x = _pick(SHAPE[e[1]], e[2])
        if x:
            last = e[0]
            ev.append([e[0], e[1], x])
    return {'v': 1, 'id': d['id'], 'at': d['at'], 'secs': d['secs'], 'a': a, 'b': b, 'win': d.get('win') if d.get('win') in WINS else None, 'off': _off(d.get('off')), 'src': 'own' if d.get('src') == 'own' else 'relay', 'late': d.get('late') is True, 'est': d.get('est') is True, 'hour': _n(d.get('hour'), 1440), 'ev': ev} if ev else None

def pack(d):
    return gzip.compress(json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode('utf8'), 9)

def unpack(b):
    """解开一份。先限大小再解，防着一小包解出来撑爆内存。"""
    import zlib
    if len(b) > BIG:
        return None
    try:
        z = zlib.decompressobj(31)
        s = z.decompress(b, 8 * 1024 * 1024)
        return check(json.loads(s.decode('utf8'))) if z.eof else None
    except (ValueError, RecursionError, zlib.error):
        return None
HOLD = 1200
