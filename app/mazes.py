"""迷宫：从房名认出在哪个迷宫，从刷怪模块写的记录（journal/maze.jsonl）里读这一趟走到哪了。只读，不向游戏发任何命令。

迷宫里的房间不在地图资料里，每次开放连法也不同，所以没有编号，只有游戏给的房名。
"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import json, os, re, time
from collections import Counter
ROOMS = [(re.compile(r), n) for r, n in (('秦皇陵', '秦皇陵'), ('熔岩炼狱|熔岩之心$', '熔岩炼狱'), ('湖底迷宫|湖心$', '湖底迷宫'), ('精灵通道$|精灵峡谷|精灵森林', '精灵森林'), ('万蛇窟', '万蛇窟'))]
NAMES = {n for _, n in ROOMS}
LOOK = {'秦皇陵': ('tomb', True), '精灵森林': ('forest', False), '熔岩炼狱': ('cave', True), '湖底迷宫': ('cave', True), '万蛇窟': ('cave', True)}
STALE = 900
INSIDE = {'walk', 'fight', 'rest', 'prep', 'boss', 'loot'}

def maze_of(room):
    return next((n for r, n in ROOMS if r.match(room or '')), None)
SIZE = (11, 16, 21)
MOST = 40
STEP = {'north': (0, -1), 'south': (0, 1), 'west': (-1, 0), 'east': (1, 0)}

def cell(p):
    return tuple(p) if isinstance(p, (list, tuple)) and len(p) == 2 and all((type(v) is int and 0 <= v < MOST for v in p)) else None

class Floor:
    """一层的图。坐标是方格，往东 x 加一，往南 y 加一。"""

    def __init__(self, i):
        self.i, self.seen, self.gone, self.east, self.south, self.gates, self.foes, self.into, self.out, self.boss = (i, set(), set(), set(), set(), set(), Counter(), None, None, None)

    def add(self, d):
        self.seen = _or(self.seen, {c for c in map(cell, d.get('rooms') or []) if c})
        self.gates = _or(self.gates, {c for c in map(cell, d.get('gates') or []) if c})
        for l in d.get('links') or []:
            if isinstance(l, list) and len(l) == 3 and cell(l[:2]) and (l[2] in ('east', 'south')):
                (self.east if l[2] == 'east' else self.south).add(cell(l[:2]))

    def walk(self, a, d):
        """从 a 往 d 走，返回到了哪。"""
        self.seen.add(a)
        self.gone.add(a)
        b = STEP.get(d) and cell((a[0] + STEP[d][0], a[1] + STEP[d][1]))
        if b and d in ('east', 'west'):
            self.east.add(min(a, b))
        elif b:
            self.south.add(min(a, b))
        return b or a

    def view(self):
        """一格一个十六进制数：1 看见了，2 走过，4 和东边连着，8 和南边连着。没探到的是 0。"""
        seen = _or(self.seen, self.gone)
        side = max([SIZE[self.i] if self.i < len(SIZE) else 0, *(v + 1 for c in seen for v in c)])
        ends = self.gates - {self.into}
        last = self.i + 1 >= len(SIZE)
        return {'floor': self.i + 1, 'w': side, 'grid': ''.join(('%x' % ((c in seen) + 2 * (c in self.gone) + 4 * (c in self.east) + 8 * (c in self.south)) for y in range(side) for x in range(side) for c in ((x, y),))), 'in': self.into and list(self.into), 'out': [list(c) for c in sorted({self.out} if self.out else set() if last else ends)], 'boss': [list(c) for c in sorted({self.boss} if self.boss else ends if last else set())], 'foes': [[*c, n] for c, n in sorted(self.foes.items())]}

class Trip:
    """这一趟。inside() 为空表示不在迷宫里。done 是走完的几趟，由调用的人取走。"""

    def __init__(self, data):
        self.log, self.pos, self.file = (data + '/journal/maze.jsonl', 0, None)
        self.clear()

    def clear(self):
        self.name, self.ph, self.floor, self.ts, self.done, self.old = (None, None, 0, 0, [], None)
        self.start()

    def start(self):
        self.t0, self.grade, self.steps, self.kills, self.king, self.at, self.floors, self.recalled = (None, None, 0, 0, None, None, {}, False)

    def on(self, i):
        if i not in self.floors:
            self.floors[i] = Floor(i)
        return self.floors[i]

    def take(self, d):
        k = d.get('k')
        self.ts = d.get('ts') or self.ts
        if not isinstance(k, str):
            return
        if k == 'notice' and d.get('kind') in ('opening', 'open') and (d.get('name') in NAMES) and (self.ph not in INSIDE):
            self.name = d['name']
        if k == 'phase':
            ph = d.get('phase') if isinstance(d.get('phase'), str) else None
            if ph == 'enter':
                self.start()
                self.t0 = self.ts
            self.ph = ph
        if type(d.get('floor')) is int:
            self.floor = d['floor']
        if type(d.get('grade')) is int:
            self.grade = d['grade']
        if k == 'grade' and type(d.get('refused')) is int:
            self.grade = d['refused'] + 1
        if k == 'recall' and self.old and (self.old[0] == self.name) and (not self.floors):
            self.floors, self.recalled = (self.old[1], True)
        at, i = (cell(d.get('at')), d.get('area') if k == 'step' else self.floor - 1)
        if type(i) is not int or not 0 <= i < 9:
            return self.end(d) if k == 'end' else None
        if k == 'step':
            f, was = (self.on(i), self.at and self.at[0])
            if at:
                if was is not None and i == was + 1:
                    self.floors[was].out = self.last
                if f.into is None and was != i:
                    f.into = at
                f.add(d)
                self.last = at
                self.at = (i, f.walk(at, d.get('d')))
            self.steps = d['n'] if type(d.get('n')) is int else self.steps + 1
            self.floor = i + 1
        elif k == 'floor' and at:
            f = self.on(i)
            if self.at and self.at[0] == i - 1:
                self.floors[i - 1].out = self.last
            if f.into is None:
                f.into = at
            f.gone.add(at)
            self.at, self.last = ((i, at), at)
        elif k == 'found' and at:
            self.on(i).boss = at
            self.at = (i, at)
        elif k == 'king' and isinstance(d.get('name'), str):
            self.king = d['name']
        elif k == 'mob':
            self.kills += 1
            if at:
                f = self.on(i)
                f.foes[at] += 1
                f.gone.add(at)
        elif k == 'end':
            self.end(d)

    def end(self, d):
        """这一趟完了，存一份。没进去的不算。"""
        if self.t0 and self.floors and self.name:
            for k in ('steps', 'kills'):
                if type(d.get(k)) is int:
                    setattr(self, k, d[k])
            self.done.append({'from': self.t0, 'to': self.ts, 'name': self.name, 'grade': self.grade, 'why': d.get('why') if isinstance(d.get('why'), str) else None, 'steps': self.steps, 'kills': self.kills, 'king': self.king, 'again': self.recalled, 'floors': [f.view() for _, f in sorted(self.floors.items())]})
        if self.floors:
            self.old = (self.name, self.floors)
        self.t0 = None

    def read(self):
        """接着上次读到的地方往后读。最后半行留到下次。"""
        try:
            st = os.stat(self.log)
        except OSError:
            return None
        if st.st_ino != self.file or st.st_size < self.pos:
            self.file, self.pos = (st.st_ino, 0)
            self.clear()
        if st.st_size > self.pos:
            with open(self.log, 'rb') as f:
                f.seek(self.pos)
                b = f.read()
            b = b[:b.rfind(b'\n') + 1]
            self.pos += len(b)
            for l in b.splitlines():
                try:
                    d = json.loads(l)
                except ValueError:
                    continue
                if isinstance(d, dict):
                    self.take(d)
        return self.inside()

    def inside(self):
        if self.ph not in INSIDE or time.time() - self.ts >= STALE or (not self.name):
            return None
        m = {'name': self.name, 'floor': self.floor or None, 'grade': self.grade, 'steps': self.steps, 'kills': self.kills, 'since': self.t0, 'at': None, 'map': None}
        if self.at:
            i, at = self.at
            m = _or(m, {'floor': i + 1, 'at': list(at), 'map': self.floors[i].view()})
        return m
WHY = {'won': '首领已打败', 'found': '找到首领，没去打', 'full': '本周挑战次数已满', 'noboss': '首领没有出现', 'closing': '迷宫快关了', 'hurt': '伤重退出', 'dead': '死了', 'tired': '休息不过来', 'drained': '打首领时内力不够', 'noway': '没找到首领', 'entry': '没能进去', 'out': '离开了迷宫', 'lost': '掉线后回不去', 'timeout': '超时', 'hunted': '今天的怪打够数了', 'spent': '今天的全额奖励已经拿完', 'bare': '整个迷宫走遍了', 'stopped': '手动停止'}
KING = re.compile('[\\u4e00-\\u9fff·]{2,10}$')
FILE = 'mazes.jsonl'

def _n(x, top=1 << 40):
    return x if isinstance(x, (int, float)) and (not isinstance(x, bool)) and (0 <= x < top) else None

def view_ok(v):
    """一层的图重拼一遍：只留认得的栏目，坐标都在图里。看不懂就不要。"""
    if not isinstance(v, dict):
        return None
    w, g, f = (v.get('w'), v.get('grid'), v.get('floor'))
    if type(w) is not int or not 0 < w <= MOST or type(f) is not int or (not 0 < f < 10) or (not isinstance(g, str)) or (not re.fullmatch('[0-9a-f]{%d}' % (w * w), g)):
        return None
    at = lambda p: (lambda c: list(c) if c and max(c) < w else None)(cell(p))
    many = lambda k: [c for c in map(at, v[k][:60]) if c] if isinstance(v.get(k), list) else []
    return {'floor': f, 'w': w, 'grid': g, 'in': at(v.get('in')), 'out': many('out'), 'boss': many('boss'), 'foes': [[*at(q[:2]), q[2]] for q in (v.get('foes') if isinstance(v.get('foes'), list) else [])[:900] if isinstance(q, list) and len(q) == 3 and at(q[:2]) and (type(q[2]) is int) and (0 < q[2] < 1000)]}

def trip_ok(d):
    """存下来的一趟，拿出去之前重拼一遍。"""
    if not isinstance(d, dict) or d.get('name') not in NAMES or (not _n(d.get('from'))):
        return None
    fs = [v for v in map(view_ok, d['floors'][:9]) if v] if isinstance(d.get('floors'), list) else []
    return {'from': _n(d['from']), 'to': _n(d.get('to')), 'name': d['name'], 'grade': _n(d.get('grade'), 1000), 'why': WHY.get(d.get('why')) if isinstance(d.get('why'), str) else None, 'steps': _n(d.get('steps')), 'kills': _n(d.get('kills')), 'king': d['king'] if isinstance(d.get('king'), str) and KING.match(d['king']) else None, 'again': d.get('again') is True, 'floors': fs} if fs else None

class Book:
    """runtime/mazes.jsonl，一行一趟。网关往里添，网关和观战服务都从里面读。"""

    def __init__(self, data):
        self.path, self.at, self.rows = (os.path.join(data, FILE), None, {})

    def load(self):
        try:
            st = os.stat(self.path)
        except OSError:
            self.at, self.rows = (None, {})
            return self.rows
        if (st.st_mtime_ns, st.st_size, st.st_ino) != self.at:
            rows = {}
            with open(self.path, encoding='utf8', errors='replace') as f:
                for l in f:
                    try:
                        d = json.loads(l)
                    except ValueError:
                        continue
                    t = trip_ok(d)
                    if t and isinstance(d.get('char'), str):
                        rows.setdefault((d['char'], int(t['from'])), t)
            self.at, self.rows = ((st.st_mtime_ns, st.st_size, st.st_ino), rows)
        return self.rows

    def keep(self, char, trips):
        """存过的不再存。网关重启后会把记录从头读一遍，靠角色和开始时间认出来。"""
        had = self.load()
        new = [d for d in trips if trip_ok(d) and (char, int(d['from'])) not in had]
        if new:
            with open(self.path, 'a', encoding='utf8') as f:
                f.write(''.join((json.dumps(_or({'char': char}, d), ensure_ascii=False, separators=(',', ':')) + '\n' for d in new)))
        return len(new)

    def listing(self, who):
        """有哪几趟，新的在前。who 是 {角色 id: (给人看的编号, 名字)}，不在里面的不给。图另外一趟一趟取。"""
        l = [_or(_or({'id': f'{who[c][0]}-{t}', 'who': who[c][1]}, {k: v for k, v in d.items() if k != 'floors'}), {'floors': [_or({k: f[k] for k in ('floor', 'w', 'in', 'out', 'boss')}, {'gone': sum((int(x, 16) >> 1 & 1 for x in f['grid']))}) for f in d['floors']]}) for (c, t), d in self.load().items() if c in who]
        return sorted(l, key=lambda d: -d['from'])[:300]

    def one(self, who, i):
        m = re.fullmatch('([\\w-]{1,40})-(\\d{9,11})', i or '', re.A)
        c = m and next((c for c, x in who.items() if str(x[0]) == m[1]), None)
        return self.load().get((c, int(m[2]))) if c else None

    def ask(self, who, i=None):
        """两边接口共用的回答：不带 id 给清单，带 id 给那一趟的图。没有这一趟是 None。"""
        if i is None:
            return {'trips': self.listing(who)}
        d = self.one(who, i)
        return d and {'trip': d}
