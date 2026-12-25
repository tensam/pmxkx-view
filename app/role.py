import asyncio, collections, json, time
from veil import Veil, track
QUEUE, RECENT, BATCH, EVERY, BEHIND = (200, 200, 60, 0.5, 600)
KEYS = ('conn', 'linked', 'hero', 'vitals', 'room', 'people', 'equip', 'cards', 'time', 'sky', 'mission', 'posture', 'combat', 'effects', 'sheet', 'today', 'party', 'maze')
FRESH = 600
STUCK, SLOW = (150, 420)
SHOW, LAST, PLAY = (2, 12, 60)
WORN = ('armor', 'cloth', 'head', 'cloak', 'belt', 'hands')

class Viewer:

    def __init__(self, screen=False):
        self.q, self.lost, self.screen, self.wait = (asyncio.Queue(QUEUE), False, screen, None)

    def put(self, text):
        try:
            self.q.put_nowait(text)
        except asyncio.QueueFull:
            while not self.q.empty():
                self.q.get_nowait()
            self.lost = True

    def first(self, role, new=True):
        return [role.snapshot() if role.raw else role.pack('wait', {})] + (role.replay() if new else []) + ([role.recent()] if self.screen else [])

    def after(self, role, x):
        if not self.lost:
            return [x]
        self.lost = False
        return self.first(role, False)

class Role:

    def __init__(self, cleaner):
        self.c, self.raw, self.viewers = (cleaner, {}, set())
        self.veil, self.track, self.lines, self.pend = (Veil(), None, collections.deque(maxlen=RECENT), [])
        self.woe = None
        self.stir = 0
        self.duel, self.acts = (None, collections.deque(maxlen=PLAY))

    def snapshot(self):
        return self.pack('snapshot', dict(self.c.snapshot(self.raw, time.time()), track=self.track))

    def recent(self):
        return self.pack('screen.history', list(self.lines))

    @staticmethod
    def pack(t, d):
        return json.dumps({'type': t, 'data': d}, ensure_ascii=False, separators=(',', ':'))

    def cast(self, text, screen=False):
        for v in list(self.viewers):
            if v.screen or not screen:
                v.put(text)

    def replay(self):
        l = [[t, d] for at, t, d in self.acts if time.time() - at <= LAST] if self.raw.get('combat') else []
        return [self.pack('replay', l)] if l else []

    def fight(self, now=None):
        s, c, d, now = (self.raw, self.c, self.duel, now or time.time())
        if not s or not d or (not s.get('combat')) or (not c.online(s)['online']):
            return None
        z, r = (c.maze(s.get('maze')), c.room(s.get('room')))
        den = bool(z and z['at'] and z['map'] and (z['at'] in [list(x) for x in z['map'].get('boss') or []]))
        if now - d['at'] < SHOW and (not d['ult']) and (not den):
            return None
        f, m, q = (s['combat'].get('enemy') or {}, c.mission(s.get('mission')) or {}, (c.vitals(s.get('vitals')) or {}).get('qi') or {})
        full = q.get('max') if q.get('max') and q['max'] > 0 else None
        b = {'foe': c.foe(f.get('name')), 'at': (z or r)['name'][:20], 'for': max(0, int(now - d['at'])), 'job': m.get('name'), 'goal': m.get('target'), 'den': den, 'ult': min(99, d['ult']), 'left': f['tier'] if type(f.get('tier')) is int and 0 <= f['tier'] <= 9 else None, 'hp': min(100, max(1, int(q['cur'] * 100 / full))) if full and q.get('cur') is not None else None, 'hurt': min(999, int(d['hurt'] * 100 / full)) if full else None, 'mates': len([x for x in c.party(s.get('party'))['mates'] if not x['me']])}
        return {k: v for k, v in b.items() if v or (k == 'left' and v == 0)}

    def act(self, t, d):
        now = time.time()
        if t == 'combat.start':
            self.duel = {'at': now, 'ult': 0, 'hurt': 0}
            self.acts.clear()
        elif t in ('combat.end', 'snapshot') or (t == 'conn' and (not d.get('online'))):
            self.duel = None
            self.acts.clear()
        elif t.startswith(('combat.', 'side.')) and self.duel:
            self.acts.append((now, t, d))
            if t == 'combat.move' and d.get('by') == 'enemy' and d.get('ult') and (not d.get('follow')):
                self.duel['ult'] += 1
            if t == 'combat.damage' and d.get('on') == 'me':
                self.duel['hurt'] += d.get('amount') or 0

    def scroll(self, rows):
        self.queue(self.veil.rows(rows))

    def queue(self, rows):
        self.pend += rows
        if len(self.pend) > BEHIND:
            self.pend = self.pend[-BATCH:]

    def flush(self):
        if self.pend:
            l, self.pend = (self.pend[:BATCH], self.pend[BATCH:])
            self.lines += l
            self.cast(self.pack('screen', l), True)

    async def pour(self):
        while True:
            await asyncio.sleep(EVERY)
            self.flush()

    def brief(self, now=None):
        s, c, now = (self.raw, self.c, now or time.time())
        if not s:
            return {}
        up, h, q, r = (c.online(s)['online'], c.hero(s.get('hero')), (c.vitals(s.get('vitals')) or {}).get('qi') or {}, c.room(s.get('room')))
        e = c.equip({k: (s.get('equip') or {}).get(k) for k in ('known', 'weapon', 'worn')})
        w = e['weapon'] or {}
        z = c.maze(s.get('maze'))
        at = '%s第 %d 层' % (z['name'], z['floor']) if z and type(z['floor']) is int else z['name'] if z else r['name'] if r['name'].startswith(r['areaName']) else r['areaName'] + ' ' + r['name']
        b = {'lv': h['level'], 'at': at.strip()[:20], 'worn': [[x['slot'], x['name']] for x in e['worn'] if x['slot'] in WORN][:5], 'arm': [w['name'], w['kind']] if w else None, 'bare': e['known'] and (not w)}
        woe = self.woe[0] if self.woe and 0 <= now - self.woe[1] < FRESH else None
        if not up:
            b['bad'] = woe if woe in ('drop', 'death') else None
        else:
            t = self.track or {}
            al = [(x['kind'], now - x['ts']) for x in t.get('alarms') or [] if x['ts'] and 0 <= now - x['ts'] < FRESH]
            k = {x for x, _ in al}
            idle = not (s.get('combat') or {}).get('enemy') and s.get('posture') not in ('meditate', 'sleep')
            done = (t.get('prev') or {}).get('at')
            stuck = idle and any((x == 'still' and now - ago > self.stir or (x in ('repeat', 'bounce') and ago < STUCK and done and (now - done > SLOW)) for x, ago in al))
            m, f = (c.mission(s.get('mission')) or {}, (s.get('combat') or {}).get('enemy'))
            hp = min(100, max(5, int(round(q['cur'] / q['max'] * 20)) * 5)) if q.get('max') and q.get('cur') is not None and (q['max'] > 0) else None
            b.update({'hp': hp, 'job': m.get('name'), 'goal': m.get('target'), 'foe': c.foe(f.get('name')) if f else None, 'pose': s.get('posture') if s.get('posture') in ('meditate', 'sleep') else None, 'mates': [x['name'] for x in c.party(s.get('party'))['mates'] if not x['me']][:4], 'bad': woe if woe in ('death', 'faint') else 'low' if hp is not None and hp <= 20 else 'stuck' if stuck else 'lost' if 'lost' in k else None})
        return {k: v for k, v in b.items() if v}

    def take(self, m):
        t, d = (m.get('type'), m.get('data'))
        was = self.raw and self.c.online(self.raw)['online']
        if t in ('room', 'combat.start'):
            self.stir = time.time()
        try:
            self.took(t, d)
        finally:
            if t in ('faint', 'death') and isinstance(d, dict) and (d.get('who') == 'me'):
                self.woe = (t, time.time())
            elif was and self.raw and (not self.c.online(self.raw)['online']):
                self.woe = self.woe if self.woe and self.woe[0] == 'death' and (time.time() - self.woe[1] < FRESH) else ('drop', time.time())

    def took(self, t, d):
        if t == 'screen':
            return self.scroll(d)
        if t == 'screen.history':
            self.veil, self.pend = (Veil(), [])
            self.lines.clear()
            self.lines += self.veil.rows(d)
            return self.cast(self.recent(), True)
        if t == 'track':
            self.track = track(d)
            return self.cast(self.pack('track', self.track)) if self.raw else None
        if t == 'snapshot':
            self.track = track(d.get('track'))
            self.raw = {k: d.get(k) for k in KEYS}
            self.raw['people'] = list(d.get('people') or [])
            self.act('snapshot', None)
            self.cast(self.snapshot())
            if self.raw.get('combat'):
                self.duel = {'at': time.time(), 'ult': 0, 'hurt': 0}
        elif self.raw and (isinstance(d, dict) or (t == 'cards' and isinstance(d, list))):
            for k, x in self.c.event(self.raw, t, d, time.time()):
                self.act(k, x)
                self.cast(self.pack(k, x))
