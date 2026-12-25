"""给观战网站看的那一个口：只有角色名单和过滤后的画面，没有别的页面，也不收任何东西。

只听本机，经固定网址的隧道才到得了外面。画面在这里先过滤（role、clean、veil），完整的画面仍然要访问码、走另一个口。
没有配置固定网址时，这个口不开，过滤也不做。
"""
import asyncio, base64, collections, copy, hashlib, ipaddress, json, re, struct, time
from clean import Cleaner
from role import Role, Viewer

GUID, PATH = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', re.compile(r'(?:^|&)(c|screen)=(\d{1,9})(?=&|\Z)')
ALL, PER, OPEN, FLOOD, LONG = 60, 4, 160, 200, 1024      # 一共几个人看、同一处几个、连接最多几条、最多收几条消息、每条最长多少


def pack(op, d):
    """一条发给网页的 WebSocket 消息。"""
    n = len(d); return bytes((0x80 | op,)) + (bytes((n,)) if n < 126 else b'\x7e' + struct.pack('>H', n) if n < 65536 else b'\x7f' + struct.pack('>Q', n)) + d


def accept(key): return base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()


class Gate:
    def __init__(self, hub, stat):
        self.hub, self.stat, self.conf, self.srv = hub, stat, None, None
        self.ips, self.open = collections.Counter(), {}

    # ---- 开和关 ----
    def set(self, conf):
        """conf 是 {port, hosts, sites}；None 就是关掉。"""
        if conf is not None and not (isinstance(conf.get('port'), int) and conf.get('hosts') and conf.get('sites')): conf = None
        if conf == self.conf: return
        self.conf = conf; self.close()
        for c in self.hub.chars.values(): self.fit(c, cut=True)

    def close(self):
        if self.srv: self.srv.close()
        self.srv = None
        for w in list(self.open): w.transport.abort()

    async def tick(self):
        """半秒一次：口没开就开（换新版时要等旧的让出来），再把攒着的滚屏发掉。"""
        if self.conf and not self.srv:
            try: self.srv = await asyncio.start_server(self.client, '127.0.0.1', self.conf['port'], limit=8192)
            except OSError: pass
        for c in list(self.hub.chars.values()):
            if c.pub: c.pub.flush()

    # ---- 每个角色的公开画面 ----
    def fit(self, c, lines=None, cut=False):
        """按现在的画面从头建一份。lines：过滤过的滚屏，不给就沿用；cut：前面可能断在一句私聊中间，先丢到下一行为止。"""
        was, c.pub = c.pub, None
        if not self.conf: return
        try:
            if lines is None: lines = list(was.lines) + was.pend if was else []
            r = Role(Cleaner(int(c.id[1:]), None, c.world))
            if was: r.viewers, r.veil = was.viewers, was.veil
            r.lines += lines; r.veil.cut = r.veil.cut or cut; r.take({'type': 'snapshot', 'data': copy.deepcopy(c.p.snapshot())}); r.cast(r.recent(), True); c.pub = r
        except Exception: self.stat['errors'] += 1         # 这一份建不出来就先不对外，朋友自己看的画面和游戏照常

    def give(self, c, t, d):
        """一份改动。过滤要改自己手里的那份，所以先抄一份；出错只丢这一条。"""
        try: c.pub.take({'type': t, 'data': copy.deepcopy(d)})
        except Exception: self.stat['errors'] += 1

    def line(self, c, s, torn=False):
        """滚屏一整行 → 放出去的那几行。太长的可能缺了头，看不出是不是私聊，连同下一行一起不给。"""
        if torn or len(s) >= 4096: c.pub.veil.cut = True; return []
        try: l = c.pub.veil.rows([{'ts': round(time.time(), 3), 'by': 'game', 's': s, 'o': 0}])
        except Exception: self.stat['errors'] += 1; c.pub.veil.cut = True; return []
        c.pub.queue(l); return l

    # ---- 对外 ----
    def roles(self, who):
        l = [c for c in self.hub.chars.values() if c.pub and c.name]; n = sum(self.ips.values())
        return {'roles': [{'no': c.pub.c.no, 'name': c.pub.c.name, 'online': bool(c.live)} for c in l], 'watching': n, 'full': n >= ALL or self.ips[who] >= PER}

    @staticmethod
    def who(h):
        """隧道报的访客地址；IPv6 一家人常占一整段，按段算。"""
        try: i = ipaddress.ip_address(h.get('cf-connecting-ip', '')); return str(ipaddress.ip_network('%s/64' % i, False) if i.version == 6 else i)
        except ValueError: return '?'

    async def client(self, r, w):
        self.open[w] = 1
        try:
            if len(self.open) <= OPEN and self.conf:
                while await self.one(r, w): pass
        except (OSError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ValueError, KeyError, UnicodeError): pass
        finally: self.open.pop(w, None); w.close()

    async def one(self, r, w):
        rows = (await asyncio.wait_for(r.readuntil(b'\r\n\r\n'), 20)).decode('latin-1').split('\r\n'); method, target, _ = rows[0].split(' ', 2); path, _, query = target.partition('?')
        h = {k.strip().lower(): v.strip() for k, v in (x.split(':', 1) for x in rows[1:] if ':' in x)}; origin, conf = h.get('origin'), self.conf
        async def reply(status, d, keep=True):
            b = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode()
            top = {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': str(len(b)), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Vary': 'Origin',
                   'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'"}
            if origin in conf['sites']: top['Access-Control-Allow-Origin'] = origin
            keep = keep and h.get('connection', '').lower() != 'close'
            if not keep: top['Connection'] = 'close'
            w.write(('HTTP/1.1 %s\r\n' % status + ''.join('%s: %s\r\n' % x for x in top.items()) + '\r\n').encode() + (b'' if method == 'HEAD' else b)); await asyncio.wait_for(w.drain(), 20); return keep
        if h.get('host') not in conf['hosts']: return await reply('421 Misdirected Request', {'error': '网址不对'}, False)
        if method not in ('GET', 'HEAD'): return await reply('405 Method Not Allowed', {'error': '这里只能看'}, False)      # 带来的内容不读，直接挂断
        if h.get('content-length', '0') != '0' or 'transfer-encoding' in h: return False
        if origin is not None and origin not in conf['sites']: return await reply('403 Forbidden', {'error': '这里进不来'}, False)
        who = self.who(h)
        if path == '/roles': return await reply('200 OK', self.roles(who))
        if path != '/live': return await reply('404 Not Found', {'error': '没有这个页面'})
        if method != 'GET' or origin is None or h.get('upgrade', '').lower() != 'websocket' or not h.get('sec-websocket-key'): return await reply('403 Forbidden', {'error': '这里进不来'}, False)
        q = dict(PATH.findall(query)); c = self.hub.chars.get('c' + q.get('c', ''))
        if not c or not c.pub or not c.name: return await reply('404 Not Found', {'error': '没有这个角色'})
        if sum(self.ips.values()) >= ALL or self.ips[who] >= PER: return await reply('503 Service Unavailable', {'error': '人满了，等会儿再来'}, False)
        self.ips[who] += 1
        try: await self.live(r, w, h['sec-websocket-key'], c, q.get('screen') == '1')
        finally:
            self.ips[who] -= 1
            if not self.ips[who]: del self.ips[who]
        return False

    async def live(self, r, w, key, c, screen):
        w.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n' % accept(key)).encode())
        v = Viewer(screen); c.pub.viewers.add(v)

        async def put(l):
            for x in l: w.write(x)
            await asyncio.wait_for(w.drain(), 20)

        async def send():
            await put([pack(1, x.encode()) for x in v.first(c.pub)]); beat = time.monotonic()
            while True:
                if v.wait is None: v.wait = asyncio.ensure_future(v.q.get())
                done, _ = await asyncio.wait([v.wait], timeout=5); l = []
                if done: x, v.wait = v.wait.result(), None; l = v.after(c.pub, x)
                if self.hub.chars.get(c.id) is not c or not c.pub: return await put([pack(8, struct.pack('>H', 4001))])      # 这个编号并到别处去了，网页按名字重新找
                if time.monotonic() - beat > 20: beat = time.monotonic(); await put([pack(9, b'')])
                await put([pack(1, x.encode()) for x in l])

        async def recv():
            """发来什么都不看，只数数；太多、太长就请出去。"""
            n_in = 0
            while True:
                a, b = await asyncio.wait_for(r.readexactly(2), 90); n = b & 127
                if n == 126: n = struct.unpack('>H', await r.readexactly(2))[0]
                if not b & 128 or n > LONG: return
                await r.readexactly(4 + n)
                if a & 15 == 8: return
                n_in += a & 15 != 10
                if n_in > FLOOD: return
        jobs = [asyncio.ensure_future(f()) for f in (send, recv)]
        try: await asyncio.wait(jobs, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for x in list(self.hub.chars.values()): x.pub and x.pub.viewers.discard(v)
            jobs += [v.wait] if v.wait else []
            for j in jobs: j.cancel()
            await asyncio.gather(*jobs, return_exceptions=True)
