"""把过滤后的画面送到大家共用的网页：这台服务器自己连出去，不开任何口，也不收任何指令。

画面在这里先过滤（role、clean、veil），完整的画面仍然要访问码、走另一个口。没有加入时不连，过滤也不做。
那边只会回一种话：{"see":[[几号角色,1 只看画面|2 连滚屏,第几次要整份],…],"pace":1|5}，意思是哪几个有人在看、几秒发一次。
别的一律丢掉；这句话也只决定发不发、发多勤，到不了游戏那边。没人看时只发名单。
"""
import asyncio, base64, copy, hashlib, json, os, random, re, socket, ssl, struct, time
from clean import Cleaner
from role import Role, Viewer

VER = os.path.basename(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))      # 装好后放在 v/版本号/app 里
AGENT = 'pmxkx-view' + ('/' + VER if re.match(r'\d{12}-[0-9a-f]{8}\Z', VER) else '')
GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
ROLES, SMALL, BEAT, QUIET, GAP = 10, 200000, 25, 80, .4      # 最多送几个角色；一条最长多少字；多久报一次平安、多久没回音算断了、两条之间至少隔多久
LONG, DAY = 4096, 21600                                       # 收到的一条最长多少；最久隔多久再试
STOP = ('code', 'blocked', 'paused', 'full')                  # 对方说清楚了不让进，马上再试也没用


def pack(op, d):
    """一条发给网页的 WebSocket 消息。"""
    n = len(d); return bytes((0x80 | op,)) + (bytes((n,)) if n < 126 else b'\x7e' + struct.pack('>H', n) if n < 65536 else b'\x7f' + struct.pack('>Q', n)) + d


def accept(key): return base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()


def masked(op, d):
    """连出去的那一头，每条都要蒙一层。"""
    b = bytearray(pack(op, d)); n = len(d); k = os.urandom(4); b[1] |= 0x80; at = len(b) - n; whole = (k * (n // 4 + 1))[:n]
    return bytes(b[:at]) + k + (int.from_bytes(d, 'big') ^ int.from_bytes(whole, 'big')).to_bytes(n, 'big')


def whole(x, a, b): return type(x) is int and a <= x <= b


def order(text):
    """对方唯一能说的那句话。→ ({几号: (要不要滚屏, 第几次)}, 几秒发一次)；差一点都不认，返回 None。"""
    try: m = json.loads(text)
    except (ValueError, RecursionError): return None
    if type(m) is not dict or set(m) != {'see', 'pace'} or type(m['see']) is not list or len(m['see']) > ROLES or type(m['pace']) is not int or m['pace'] not in (1, 5): return None
    out = {}
    for x in m['see']:
        if type(x) is not list or len(x) != 3 or not (whole(x[0], 1, 999999) and whole(x[1], 1, 2) and whole(x[2], 0, 1 << 53)) or x[0] in out: return None
        out[x[0]] = (x[1] == 2, x[2])
    return out, m['pace']


DIGIT, UNIT = {c: i for i, c in enumerate('零一二三四五六七八九')}, {'十': 10, '百': 100}
DIGIT['两'] = 2


def years(s):
    """“一百六十八岁四个月” → 168；看不懂就是 None。"""
    m = re.match('([零一二两三四五六七八九十百]{1,8})岁', s); total, n = 0, None
    if not m: return None
    for c in m.group(1):
        if c in DIGIT: n = DIGIT[c]
        else: total += (1 if n is None else n) * UNIT[c]; n = None
    return total + (n or 0) or None


def traits(s, name):
    """画人物用的几样：性别、岁数、门派。只从资料卡（score）里读，卡上的名字对得上才算；读不到的不写，不猜，也不会为了它去发命令。"""
    try: r = dict(((s.get('sheet') or {}).get('score') or {}).get('rows') or ())
    except (TypeError, ValueError, AttributeError): return {}
    if r.get('姓名') != name: return {}
    g, a, k = {'男性': 'm', '女性': 'f'}.get(r.get('性别') if isinstance(r.get('性别'), str) else None), years(str(r.get('年龄') or '')), str(r.get('门派') or '')
    out = {'gender': g, 'age': a, 'sect': k if re.match('[\u4e00-\u9fff]{2,6}\\Z', k) else None}; return {k: v for k, v in out.items() if v}


def short(l):
    """太长就从最旧的滚屏开始丢。"""
    l = list(l)
    while sum(map(len, l)) > SMALL:
        i = max(range(len(l)), key=lambda i: len(l[i])); m = json.loads(l[i])
        if m['type'].startswith('screen') and len(m['data']) > 1: l[i] = Role.pack(m['type'], m['data'][len(m['data']) // 2 + 1:])
        else: l.pop(i)
    return l


class Refused(Exception):
    def __init__(self, state, wait): Exception.__init__(self, state); self.state, self.wait = state, wait


class Push:
    def __init__(self, hub, stat):
        self.hub, self.stat, self.conf, self.job = hub, stat, None, None
        self.state, self.eyes, self.pace, self.roles, self.wake = 'off', {}, 1, None, None      # eyes：几号 → [替那边收着的一份, 上次给整份是第几次, 现在要第几次]

    # ---- 开和关 ----
    def set(self, conf):
        """conf 是 {site, code, own}；None 就是没有加入。"""
        if not (isinstance(conf, dict) and all(conf.get(k) and isinstance(conf[k], str) for k in ('site', 'code', 'own'))): conf = None
        if conf == self.conf: return
        self.conf = conf; self.state = 'wait' if conf else 'off'; self.close()
        for c in self.hub.chars.values(): self.fit(c, cut=True)

    def close(self):
        if self.job: self.job.cancel()
        self.job = None

    async def tick(self):
        """半秒一次：没在连就连，再把攒着的滚屏放出来。"""
        if self.conf and (not self.job or self.job.done()): self.job = asyncio.ensure_future(self.run(self.conf))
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

    # ---- 送出去 ----
    def mine(self):
        """要送的角色：在线的优先，再按最近。"""
        l = sorted((c for c in self.hub.chars.values() if c.pub and c.name), key=lambda c: (c.live, c.seen), reverse=True)[:ROLES]; return {c.pub.c.no: c for c in l}

    def look(self, see):
        """那边现在在看哪几个。"""
        for n in [n for n in self.eyes if n not in see]: self.shut(n)
        for n, (screen, serial) in see.items():
            e = self.eyes.setdefault(n, [Viewer(screen), -1, 0]); e[0].screen, e[2] = screen, max(e[2], serial)

    def shut(self, n):
        v = self.eyes.pop(n)[0]
        for c in self.hub.chars.values(): c.pub and c.pub.viewers.discard(v)

    def batch(self):
        """这一阵要发的几条。"""
        out, now = [], self.mine(); roles = [[n, now[n].name, bool(now[n].live), traits(now[n].p.s, now[n].name)] for n in sorted(now)]; dumps = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
        if roles != self.roles: self.roles = roles; out.append(dumps({'roles': roles}))
        parts = []
        for n, e in list(self.eyes.items()):
            c, v = now.get(n), e[0]
            if not c: continue
            for x in self.hub.chars.values():
                if x is not c and x.pub: x.pub.viewers.discard(v)
            c.pub.viewers.add(v); more, first = [], []
            while not v.q.empty(): more += v.after(c.pub, v.q.get_nowait())
            if e[1] < 0: more = []                                     # 头一回只要整份
            if e[2] > e[1]: e[1] = e[2]; first = short(v.first(c.pub))
            more = short(more)
            if more or first: parts.append('[%d,[%s],%d,[%s]]' % (n, ','.join(more), e[1], ','.join(first)))
        while parts:
            l, size = [], 0
            while parts and (not l or size + len(parts[0]) < SMALL): size += len(parts[0]); l.append(parts.pop(0))
            out.append('{"c":[%s]}' % ','.join(l))
        return out

    async def run(self, conf):
        """一直连着；断了越等越久，对方说停就很久才再试一次。"""
        wait = 5
        while True:
            t = time.monotonic()
            try: await self.once(conf); state, rest = 'net', 0
            except Refused as e: state, rest = e.state, e.wait
            except asyncio.CancelledError: raise
            except ssl.SSLError as e: state, rest = 'cert' if 'CERTIFICATE' in str(e).upper() else 'net', 0
            except (OSError, asyncio.TimeoutError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, ValueError, UnicodeError): state, rest = 'net', 0
            except Exception: self.stat['errors'] += 1; state, rest = 'net', 60
            finally:
                for n in list(self.eyes): self.shut(n)
            self.state = state
            if time.monotonic() - t > 60: wait = 5
            pause = max(rest, wait); wait = min(300, wait * 2); await asyncio.sleep(pause * random.uniform(1, 1.2))

    async def once(self, conf):
        host, port, tls = conf['site'], 443, True; to = re.match(r'http://(127\.0\.0\.1):(\d+)\Z', conf.get('to') or '')      # to 只在测试时用，而且只能是本机
        if to: host, port, tls = to.group(1), int(to.group(2)), False
        more = {'ssl': ssl.create_default_context(), 'server_hostname': host} if tls else {}; dial = lambda family: asyncio.wait_for(asyncio.open_connection(host, port, limit=16384, family=family, **more), 30)
        try: r, w = await dial(socket.AF_INET)                 # 有的服务器有 IPv6 地址却不通，先走 IPv4
        except ssl.SSLError: raise
        except (OSError, asyncio.TimeoutError): r, w = await dial(socket.AF_UNSPEC)
        try:
            await self.greet(r, w, conf); self.state, self.roles, self.pace, self.wake, self.heard = 'on', None, 1, asyncio.Event(), time.monotonic()
            jobs = [asyncio.ensure_future(f) for f in (self.recv(r, w), self.send(w))]
            try:
                done, _ = await asyncio.wait(jobs, return_when=asyncio.FIRST_COMPLETED)
                for j in done: j.result()
            finally:
                for j in jobs: j.cancel()
                await asyncio.gather(*jobs, return_exceptions=True)
        finally: w.close()

    async def greet(self, r, w, conf):
        key = base64.b64encode(os.urandom(16)).decode()
        w.write(('GET /friends/push HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: %s\r\nAuthorization: Bearer %s\r\nX-Machine: %s\r\nUser-Agent: %s\r\n\r\n' % (conf['site'], key, conf['code'], conf['own'], AGENT)).encode())
        rows = (await asyncio.wait_for(r.readuntil(b'\r\n\r\n'), 30)).decode('latin-1').split('\r\n'); status = int(rows[0].split(' ')[1]); h = {k.strip().lower(): v.strip() for k, v in (x.split(':', 1) for x in rows[1:] if ':' in x)}
        if status == 101:
            if h.get('sec-websocket-accept') != accept(key): raise ValueError
            return
        try: later = min(DAY, max(60, int(h.get('retry-after', ''))))
        except ValueError: later = 0
        n = h.get('content-length', ''); body = await asyncio.wait_for(r.readexactly(int(n)), 15) if n.isdigit() and int(n) <= LONG else await asyncio.wait_for(r.read(LONG), 15) if status == 503 else b''
        if status == 403 and b'\xe5\x8a\xa0\xe5\x85\xa5\xe7\xa0\x81' in body: raise Refused('code', 3600)       # 说的是“加入码”，不是路上别的什么拦的
        if status == 410: raise Refused('blocked', DAY)
        if status == 503 and b'"paused":true' in body: raise Refused('paused', later or 3600)
        if status == 503 and later >= 3600: raise Refused('full', later)
        raise Refused('net', later or 60)

    async def recv(self, r, w):
        while True:
            a, b = await r.readexactly(2); n = b & 127; op = a & 15
            if n == 126: n = struct.unpack('>H', await r.readexactly(2))[0]
            if b & 128 or a & 0x70 or not a & 128 or n > LONG: return       # 不合规矩的一律断开
            d = await asyncio.wait_for(r.readexactly(n), 30); self.heard = time.monotonic()
            if op == 8:
                code = struct.unpack('>H', d[:2])[0] if n > 1 else 0
                if code == 4001: raise Refused('same', 60)
                raise Refused('paused' if code == 4010 else 'net', 90 if code in (4008, 4010) else 5)
            if op == 9: w.write(masked(10, d))
            if op != 1 or d == b'pong': continue
            try: m = order(d.decode())
            except UnicodeError: m = None
            if m: self.look(m[0]); self.pace = m[1]; self.wake.set()

    async def send(self, w):
        beat = time.monotonic()
        while True:
            self.wake.clear(); now = time.monotonic()
            if now - self.heard > QUIET: return
            if now - beat > BEAT: beat = now; w.write(masked(1, b'ping'))
            for x in self.batch(): w.write(masked(1, x.encode('utf-8', 'replace')))
            await asyncio.wait_for(w.drain(), 30); await asyncio.sleep(GAP)
            try: await asyncio.wait_for(self.wake.wait(), self.pace - GAP)
            except asyncio.TimeoutError: pass
