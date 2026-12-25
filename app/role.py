import asyncio, collections, json, time
from veil import Veil, track
QUEUE, RECENT, BATCH, EVERY, BEHIND = (200, 200, 60, 0.5, 600)
KEYS = ('conn', 'linked', 'hero', 'vitals', 'room', 'people', 'equip', 'cards', 'time', 'sky', 'mission', 'posture', 'combat', 'effects', 'sheet', 'today', 'party', 'maze')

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

    def first(self, role):
        return [role.snapshot() if role.raw else role.pack('wait', {})] + ([role.recent()] if self.screen else [])

    def after(self, role, x):
        if not self.lost:
            return [x]
        self.lost = False
        return self.first(role)

class Role:

    def __init__(self, cleaner):
        self.c, self.raw, self.viewers = (cleaner, {}, set())
        self.veil, self.track, self.lines, self.pend = (Veil(), None, collections.deque(maxlen=RECENT), [])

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

    def take(self, m):
        t, d = (m.get('type'), m.get('data'))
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
            self.cast(self.snapshot())
        elif self.raw and (isinstance(d, dict) or (t == 'cards' and isinstance(d, list))):
            for k, x in self.c.event(self.raw, t, d, time.time()):
                self.cast(self.pack(k, x))
