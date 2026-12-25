"""自己上台比武的那一场，打完转成一份录像，排队等着送去给大家回看。

只听已经放给大家看的那些行，私聊、帮派、钱本来就不在里面；存的是招式、伤势、台词和兵器，不存游戏原文。
只放在内存里，不写硬盘。送不出去就留着，下次连上再送；最多留 KEEP 场，再多就丢最旧的。
"""
import asyncio, base64, time
import duels, veil, weapons
from clean import Cleaner
from world import World

KEEP, BIG, DAY = 20, 64 * 1024, 40            # 最多留几场、一场多大、一天最多送几场


def bad(t): return veil.private(t) or veil.MONEY.search(t) or veil.INSIDE.search(t)


def shoot(row, name, clock):
    """在另一个线程里跑，不挡画面。→ 压缩好的一份，或者 None。"""
    from parser import Parser
    world = World(None)
    def hour(ts): return int(clock['base'] + ts - clock['readAt']) % 1440 if clock and abs(ts - clock['readAt']) < 10800 else None
    d = duels.shoot(row, lambda c: Parser(world, clock=c), lambda n: Cleaner(1, n, world, n), me=name, hour=hour, bad=bad, kind=weapons.kind_of); b = d and duels.pack(d)
    return base64.b64encode(b).decode() if b and len(b) <= BIG else None


class Films:
    def __init__(self, stat): self.stat, self.l, self.day, self.n = stat, [], 0, 0; self.fresh()

    def fresh(self): self.out, self.asked, self.heard = None, 0, 0      # 新连上：送到一半的重新送。out：正在送的那一场，和送完后第几次报平安
    def clear(self): self.l = []; self.fresh()

    def line(self, own, c, s, ok):
        """滚屏一整行。ok：这一行放给大家看了；没放的只当过了一行。"""
        try:
            t = duels.bare(s); row = own.line(time.time(), s if ok or duels.BEGIN.match(t) or duels.BACK.match(t) else '')
            if row and c.name: asyncio.ensure_future(self.make(row, c.name, c.p.s.get('time')))
        except Exception: self.stat['errors'] += 1; own.drop()

    async def make(self, row, name, clock):
        try: s = await asyncio.get_event_loop().run_in_executor(None, shoot, row, name, dict(clock) if clock else None)
        except Exception: self.stat['errors'] += 1; return
        if s: self.l = (self.l + [s])[-KEEP:]

    def next(self):
        """这会儿要送的一场，没有就是 None。上一场还没说收到，就先等。"""
        day = int(time.time() // 86400)
        if day != self.day: self.day, self.n = day, 0
        if self.out or not self.l or self.n >= DAY: return None
        self.n += 1; self.out = [self.l[0], self.asked + 1]; return {'film': [int(time.time() * 1000), self.l[0]]}

    def pong(self):
        """对方回了一声平安：在它之前送的都到了。"""
        self.heard += 1
        if self.out and self.heard >= self.out[1]:
            if self.out[0] in self.l: self.l.remove(self.out[0])
            self.out = None

    def save(self): return {'l': self.l, 'day': self.day, 'n': self.n}
    def back(self, d):
        if isinstance(d, dict): self.l, self.day, self.n = [x for x in d.get('l', ()) if isinstance(x, str)][-KEEP:], d.get('day', 0), d.get('n', 0)
