"""身上每件装备的属性：看过一次就记住，装备变了才再看。

游戏里用 look <英文名> [第几件] 看一件。属性只会跟着东西走：同名的两件可以不一样，所以按“英文名 + 第几件”分开记。
东西的件数变了、或对它发过送卖存取镶嵌一类的命令，第几件就可能换了东西，这个英文名下的都忘掉重看。
记在角色目录的 run/cards.json。只用标准库，朋友那边的程序用的也是这一份。
"""
import json, os, re
LOOK = re.compile("^(?:l|look) ([a-z][a-z' _-]*?)(?: (\\d{1,2}))?$")
KEEP = {'l', 'look', 'get', 'wield', 'unwield', 'wear', 'remove', 'hold', 'i', 'id', 'compare', 'ask', 'kill', 'perform', 'exert', 'yun'}
AWAY = {'give', 'sell', 'drop', 'put', 'dang', 'pawn', 'fenjie', 'donate'}
ANSWER, TRIES, AGAIN, LATER = (30, 3, 60, 6 * 3600)

def held(eq):
    """[(英文名, 名字, 件数)]，身上的在前。"""
    l = [x for x in [eq.get('weapon'), *(eq.get('worn') or []), *(eq.get('bag') or [])] if x and x.get('id')]
    return [(x['id'].lower(), x['name'], x.get('n') or 1) for x in l]

def count(eq):
    n = {}
    for i, _, k in held(eq):
        n[i] = n.get(i, 0) + k
    return n

class Cards:

    def __init__(self):
        self.d = {}
        self.at = self.base = 0
        self.asked, self.tries, self.path, self.dirty = ([], {}, None, False)

    def load(self, path):
        self.path = path
        try:
            with open(path, encoding='utf8') as f:
                return self.back(json.load(f))
        except (OSError, ValueError):
            return self.back(None)

    def dump(self):
        return {'at': self.at, 'cards': self.d}

    def back(self, v):
        try:
            self.d = {i: {'n': e['n'], 'c': {int(k): {'name': c['name'], 'q': c['q'], 'rows': c['rows'], 'at': c['at']} for k, c in e['c'].items()}} for i, e in v['cards'].items()}
            self.at = self.base = v['at']
        except (ValueError, KeyError, TypeError, AttributeError):
            self.d = {}
        return self

    def save(self):
        if not (self.path and self.dirty):
            return
        self.dirty = False
        t = self.path + '.new'
        with open(t, 'w', encoding='utf8') as f:
            json.dump(self.dump(), f, ensure_ascii=False, separators=(',', ':'))
        os.replace(t, self.path)

    def rewind(self):
        self.base, self.asked = (self.at, [])

    def changed(self, now):
        self.at, self.dirty = (now, True)

    def sent(self, cmd, now, me=None):
        """自己或旧脚本发了一条命令。返回记的东西变没变。"""
        if now <= self.base:
            return False
        c = cmd.strip().lower()
        m = LOOK.match(c)
        if m:
            self.asked = [a for a in self.asked if now - a[2] < ANSWER][-20:] + [(m[1], int(m[2] or 1), now)]
            return False
        w = c.split()
        if len(w) < 2 or w[0] in KEEP:
            return False
        if w[0] == 'give' and me and (w[1] == me or w[-1] == me):
            return False
        rest = ' '.join(w[1:]) + ' '
        gone = [i for i in self.d if w[0] in AWAY and w[1] == 'all' or (' ' + rest).find(' ' + i + ' ') >= 0 or (w[0] in AWAY and w[1] == i.split()[-1])]
        for i in gone:
            del self.d[i]
        if gone:
            self.changed(now)
        return bool(gone)

    def wants(self, iid, now):
        """这张牌是不是刚问过的。问法可能只写了最后一个词（look xunzhang）。返回第几件。"""
        iid = iid.lower()
        for a in self.asked:
            if now - a[2] < ANSWER and (a[0] == iid or a[0] in iid.split()):
                return a[1]
        return None

    def put(self, iid, name, q, rows, now):
        if now <= self.base:
            return False
        iid = iid.lower()
        nth = self.wants(iid, now)
        self.asked = [a for a in self.asked if not (a[0] == iid or a[0] in iid.split())] if nth is None else self.drop(iid)
        nth = nth or 1
        if not rows:
            t = self.tries.get((iid, nth), [0, 0])
            self.tries[iid, nth] = [t[0], now]
            if t[0] < 2:
                return False
        e = self.d.setdefault(iid, {'n': None, 'c': {}})
        old = e['c'].get(nth)
        if old and (old['name'], old['q'], old['rows']) == (name, q, rows):
            return False
        e['c'][nth] = {'name': name, 'q': q, 'rows': rows, 'at': round(now)}
        self.tries.pop((iid, nth), None)
        self.changed(now)
        return True

    def drop(self, iid):
        l = list(self.asked)
        i = next((i for i, a in enumerate(l) if a[0] == iid or a[0] in iid.split()))
        return l[:i] + l[i + 1:]

    def inventory(self, eq, now):
        """刚看完一遍行囊：件数对不上的忘掉。"""
        if now <= self.base:
            return False
        n, hit = (count(eq), False)
        for i, e in list(self.d.items()):
            k = n.get(i, 0)
            if e['n'] is None and k and (max(e['c']) <= k):
                e['n'] = k
                hit = True
            elif e['n'] != k or not k:
                del self.d[i]
                hit = True
        if hit:
            self.changed(now)
        return hit

    def view(self):
        """给界面的：一件一条，同名的挨着。"""
        return [{'name': c['name'], 'q': c['q'], 'rows': c['rows'], 'at': c['at']} for i, e in self.d.items() for _, c in sorted(e['c'].items())]

    def next(self, eq, is_gear, now):
        """接下来该看哪一件，没有就 None。"""
        n, seen = (count(eq), set())
        for i, name, _ in held(eq):
            if i in seen or not is_gear(name, i):
                continue
            seen.add(i)
            have = (self.d.get(i) or {'c': {}})['c']
            for k in range(1, min(n[i], 99) + 1):
                t = self.tries.get((i, k), [0, 0])
                if k not in have and now - t[1] > (0 if not t[0] else AGAIN if t[0] < TRIES else LATER):
                    return (i, k)
        return None

    def ask(self, i, k, now):
        t = self.tries.get((i, k), [0, 0])
        self.tries[i, k] = [t[0] + 1, now]
        return i if k == 1 else '%s %d' % (i, k)
