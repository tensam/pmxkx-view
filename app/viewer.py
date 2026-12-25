"""界面进程：从标准输入收旁路抄来的内容，解析成画面数据，给浏览器看。

和转发不在一个进程，这里出任何错都碰不到游戏连接。只用 Python 标准库（最低 3.6）。
只看不操作：网页发来的东西除了“要不要看原文”以外一律不理，也没有任何通往游戏的路。
"""
import asyncio, base64, codecs, collections, copy, hashlib, hmac, importlib.util, ipaddress, json, os, re, resource, socket, struct, sys, time
from urllib.parse import parse_qs

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, HERE)
from world import World      # world、parser 两份解析代码


def plain(s): return IPV4.sub('（地址已隐藏）', PROMPT.sub('', ANSI.sub('', s)))[:400]      # 原文页的一行


def load(name, file):
    """旧版 Python 自带一个也叫 parser 的模块，按文件名装才不会拿错。"""
    s = importlib.util.spec_from_file_location(name, os.path.join(HERE, file)); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m


_p = sys.modules['parser'] = load('game_parser', 'parser.py'); ANSI, IPV4, Parser = _p.ANSI, _p.IPV4, _p.Parser
import film, duels
from push import Push, accept, pack      # 里面也要用上一行装好的 parser；要在换成没权限的用户之前装完

FRAME = struct.Struct('>IcI')
PROMPT = re.compile(r'^(?:> ?)+')
NAME = re.compile(r'姓\s*名：')
KEEP_EVENTS, KEEP_CHARS = 5000, 20
TYPES = {'.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8'}
dumps = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))


class Char:
    """一个角色：一份解析状态，和正在看它的网页。"""

    def __init__(self, id, gate):
        self.world = World(None); self.id, self.p, self.raw, self.seen, self.live = id, Parser(self.world), collections.deque(maxlen=300), time.time(), False
        self.watch, self.seq, self.pub, self.gate = set(), 0, None, gate      # pub：给大家共用网页的那一份，没加入就没有

    @property
    def name(self): return self.p.s['hero']['name']

    def envelope(self, t, d): self.seq += 1; return dumps({'v': 1, 'seq': self.seq, 'ts': round(time.time(), 3), 'char': self.id, 'type': t, 'data': d})

    def snapshot(self):
        s = dict(self.p.snapshot()); s['hero'] = dict(s['hero'], id=self.id); s.update(linked=True, serverTime=time.time(), build=BUILD, kit=KIT); return s

    def push(self, t, d, raw=False):
        if self.pub and not raw: self.gate.give(self, t, d)
        if self.watch:
            m = self.envelope(t, d)
            for w in list(self.watch): (not raw or w.raw) and w.put(m)

    def feed(self, e):
        """一条事件。解析器认不出或出错都只丢这一条。"""
        try: out = self.p.feed(e)
        except Exception: STAT['errors'] += 1; return
        for t, d in out: self.push(t, d)

    def online(self, on):
        self.live, self.seen = on, time.time()
        self.feed({'t': 'status', 'ts': time.time(), 'conn': 'online' if on else 'offline', 'mode': 'observe'})

    def save(self): return {'id': self.id, 's': self.p.s, 'daily': self.p.daily, 'outfits': self.p.outfits, 'cards': self.p.cards.dump(), 'raw': list(self.raw), 'live': self.live, 'seen': self.seen}

    def back(self, d):
        """接回旧进程记着的画面。新版多出来的项目用默认值，旧版没有也不要紧。"""
        for k, v in d['s'].items(): self.p.s[k] = dict(self.p.s[k], **v) if isinstance(v, dict) and isinstance(self.p.s.get(k), dict) else v
        self.p.daily = {k: tuple(v) for k, v in d.get('daily', {}).items()}; self.p.outfits = d.get('outfits', {}); self.p.cards.back(d.get('cards')); self.p.s['cards'] = self.p.cards.view(); self.raw.extend(d.get('raw', ())); self.live, self.seen = d['live'], d['seen']; return self

    def busy(self): return bool(self.watch or self.pub and self.pub.viewers)

    def brief(self):
        h, r = self.p.s['hero'], self.p.s['room'] or {}
        return {'id': self.id, 'name': h['name'], 'title': h['title'], 'state': 'online' if self.live else 'offline', 'mode': 'observe', 'detail': '', 'room': r.get('name'), 'linked': True}


class Conn:
    """一个游戏连接：拼行、解码，登录成功后认领一个角色。"""

    def __init__(self, sid, hub):
        self.sid, self.hub, self.char, self.old, self.events = sid, hub, None, None, []
        self.duel = duels.Own(film.bad)          # 正在台上打的那一场
        self.rows, self.keep = [], []            # 名字认准之前：这次连接给大家共用网页的滚屏、借用的角色原来的滚屏
        self.dec, self.tail, self.head, self.skip, self.timer = codecs.getincrementaldecoder('gb18030')('replace'), '', '', False, None

    def login(self):
        if self.char: return
        self.char, self.old = self.hub.claim()
        if self.char.pub: self.keep = list(self.char.pub.lines) + self.char.pub.pend
        self.char.online(True)

    def game(self, data):
        c = self.char
        if not c: return
        if self.timer: self.timer.cancel(); self.timer = None
        text = self.tail + self.dec.decode(data).replace('\r', '').replace('\0', ''); rows = text.split('\n'); self.tail = rows.pop()
        if self.skip and rows: rows.pop(0); self.skip = False       # 丢过一段以后，第一行多半是半截的
        for r in rows: self.line(r)
        if len(self.tail) > 65536: self.line(self.tail, True); self.tail = ''
        if self.tail and not self.skip: self.timer = asyncio.get_event_loop().call_later(.08 if PROMPT.match(ANSI.sub('', self.tail)) else .6, self.part)

    def part(self):
        self.timer = None; t, self.tail = self.tail, ''; self.head = (self.head + t)[-4096:]; self.event({'t': 'line', 'ts': time.time(), 's': t[:4096], 'part': True})

    def line(self, s, torn=False):
        """torn：太长，硬切开的一行。"""
        whole, self.head = self.head + s, ''
        self.event({'t': 'line', 'ts': time.time(), 's': s[:4096]})
        r = {'s': plain(whole), 'by': 'game'}; c = self.char
        if r['s'].strip(): c.raw.append(r); c.push('raw', r, True)
        if c.pub:
            s = PROMPT.sub('', whole); l = self.hub.gate.line(c, s, torn); self.hub.gate.films.line(self.duel, c, s, bool(l))
            if self.events is not None: self.rows = (self.rows + l)[-200:]

    def event(self, e):
        if self.events is not None:
            self.events.append(e)
            if len(self.events) > KEEP_EVENTS: self.events = None        # 太久没认出名字，以后认出来也不倒回去补了
        was = self.char.name; self.char.feed(e); now = self.char.name
        if now and now != was: self.hub.named(self, was, e)
        if now and NAME.search(e.get('s') or ''): self.events = self.old = None       # 亲眼看到名字才算认准；接回来的旧名字不算

    def gap(self):
        if self.char and self.char.pub: self.char.pub.veil.cut = True
        self.duel.drop(); self.dec.reset(); self.tail = self.head = ''; self.skip = True

    def close(self):
        if self.timer: self.timer.cancel()
        if self.char and self.hub.owner.get(self.char.id) is self: self.char.online(False)


class Hub:
    def __init__(self): self.conns, self.chars, self.owner, self.n, self.gate = {}, collections.OrderedDict(), {}, 0, Push(self, STAT)

    def save(self):
        """整份交给下一个画面进程：只走内存里的管道，不落盘。"""
        def conn(k): b, f = k.dec.getstate(); return {'sid': k.sid, 'char': k.char and k.char.id, 'tail': k.tail, 'head': k.head, 'skip': k.skip, 'dec': [b.hex(), f], 'old': k.old, 'events': k.events, 'duel': k.duel.b}
        return dumps({'n': self.n, 'films': self.gate.films.save(), 'chars': [c.save() for c in self.chars.values()], 'conns': [conn(k) for k in self.conns.values()]}).encode()

    def back(self, d):
        for x in d.get('chars', ()): self.chars[x['id']] = c = Char(x['id'], self.gate).back(x); self.gate.fit(c, cut=True)
        self.n = d.get('n', 0); self.gate.films.back(d.get('films'))
        for x in d.get('conns', ()):
            k = self.conns[x['sid']] = Conn(x['sid'], self); k.char = self.chars.get(x['char']); k.tail, k.head, k.skip, k.old, k.events, k.duel.b = x['tail'], x['head'], x['skip'], x['old'], x['events'], x.get('duel'); k.dec.setstate((bytes.fromhex(x['dec'][0]), x['dec'][1]))
        self.own()

    def new(self): self.n += 1; c = self.chars['c%d' % self.n] = Char('c%d' % self.n, self.gate); self.gate.fit(c); return c

    def claim(self):
        """刚登录还不知道是谁：只有一个断开的角色时，先当成它回来了（留底，名字不对再还原）；否则另开一个。"""
        off = [c for c in self.chars.values() if not c.live]
        if len(off) != 1: return self.new(), None
        c = off[0]; return c, (copy.deepcopy(c.p.s), list(c.raw))

    def named(self, conn, was, e):
        """读到名字了。和原来认的不是同一个人就拆开；别处已有同名的就并过去。"""
        me, name = conn.char, conn.char.name; same = next((c for c in self.chars.values() if c is not me and c.name == name), None)
        if was is None and not same: return
        ev = conn.events or [e]
        if was is not None:                         # 认错了：旧角色还原，这次连接的内容搬走
            if same is None and conn.old is None: return     # 不是刚登录，那就是改了名字
            to = same or self.new()
            if conn.old: self.restore(me, *conn.old); self.gate.fit(me, conn.keep)
        else:
            to = same; self.owner.pop(me.id, None); self.chars.pop(me.id, None)
        conn.char = to; self.own(); to.online(True)
        for e in ev:
            to.feed(e)
            if e['t'] == 'line' and not e.get('part'):
                s = plain(e['s'])
                if s.strip(): to.raw.append({'s': s, 'by': 'game'})
        self.gate.fit(to, (list(to.pub.lines) + conn.rows if to.pub else []), cut=True)
        if was is not None: me.online(False)
        for w in list(me.watch): w.bye(4001, to.id)

    def restore(self, c, s, raw): c.p.reset(); c.p.s = s; c.raw = collections.deque(raw, maxlen=300)

    def own(self): self.owner = {k.char.id: k for k in self.conns.values() if k.char}

    def frame(self, sid, kind, data):
        k = self.conns.get(sid)
        if kind == b'O': k or self.conns.update({sid: Conn(sid, self)}); return
        if not k: return
        if kind == b'L': k.login(); self.own()
        elif kind == b'G': k.game(data)
        elif kind == b'C' and k.char: k.event({'t': 'sent', 'ts': time.time(), 'cmd': data.decode('ascii', 'replace'), 'by': 'me'})
        elif kind == b'P': k.gap()
        elif kind == b'X': k.close(); self.conns.pop(sid, None); self.own()

    def tick(self):
        now = time.time()
        for c in list(self.chars.values()):
            if c.live:
                try: out = c.p.tick()
                except Exception: STAT['errors'] += 1; continue
                for t, d in out: c.push(t, d)
            elif not c.busy() and now - c.seen > 600 and not c.name: self.chars.pop(c.id, None)
        for c in [c for c in self.chars.values() if not c.live and not c.busy()][:max(0, len(self.chars) - KEEP_CHARS)]: self.chars.pop(c.id, None)

    def current(self): return max(self.chars.values(), key=lambda c: (c.live, c.seen)).id if self.chars else None


# ---- 网页服务 ----
class Socket:
    """一个看画面的网页（WebSocket）。跟不上就清掉积压，补一份完整快照。"""

    def __init__(self, reader, writer, char): self.r, self.w, self.char, self.raw, self.q, self.wake, self.end = reader, writer, char, False, collections.deque(), asyncio.Event(), None

    def put(self, m):
        if len(self.q) > 400: self.q.clear(); m = self.char.envelope('snapshot', self.char.snapshot())
        self.q.append(m); self.wake.set()

    def bye(self, code, why=''): self.end = struct.pack('>H', code) + why.encode(); self.wake.set()

    pack = staticmethod(pack)

    async def drain(self): await asyncio.wait_for(self.w.drain(), 30)

    async def send(self):
        beat = time.monotonic()
        while True:
            try: await asyncio.wait_for(self.wake.wait(), 25)
            except asyncio.TimeoutError: pass
            self.wake.clear()
            while self.q: self.w.write(self.pack(1, self.q.popleft().encode())); await self.drain()
            if self.end is not None: self.w.write(self.pack(8, self.end)); await self.drain(); return
            if time.monotonic() - beat > 20: beat = time.monotonic(); self.w.write(self.pack(9, b'')); await self.drain()

    async def recv(self):
        while True:
            a, b = await asyncio.wait_for(self.r.readexactly(2), 90); n = b & 127
            if n == 126: n = struct.unpack('>H', await self.r.readexactly(2))[0]
            if not b & 128 or n > 4096: return
            k = await self.r.readexactly(4); d = bytes(x ^ k[i & 3] for i, x in enumerate(await self.r.readexactly(n))); op = a & 15
            if op == 8: return
            if op == 9: self.w.write(self.pack(10, d))
            if op != 1: continue
            try: m = json.loads(d.decode())
            except ValueError: continue
            if isinstance(m, dict) and m.get('type') == 'raw':
                self.raw = bool(m.get('on'))
                if self.raw: self.put(self.char.envelope('raw.history', list(self.char.raw)))

    async def run(self):
        self.char.watch.add(self); self.put(self.char.envelope('snapshot', self.char.snapshot())); jobs = [asyncio.ensure_future(f()) for f in (self.send, self.recv)]
        try: await asyncio.wait(jobs, return_when=asyncio.FIRST_COMPLETED)
        finally:
            self.char.watch.discard(self)
            for j in jobs: j.cancel()
            await asyncio.gather(*jobs, return_exceptions=True)


# 网址里 # 后面带着访问码：# 后面的内容浏览器不会发给任何服务器，这里读出来换成 cookie，再从地址栏抹掉
SCRIPT = "var c=decodeURIComponent(location.hash.slice(1)),f=document.forms[0];if(c){history.replaceState(null,'','/');f.hidden=true;f.code.value=c;f.submit()}"
LOGIN = '''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>请输入访问码</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#12101f;color:#f4e9d2;font:18px/1.6 sans-serif}form{width:min(320px,86vw)}input,button{box-sizing:border-box;width:100%%;min-height:48px;margin-top:10px;font-size:18px;border:2px solid #6b5a86;background:#241f38;color:#f4e9d2;padding:0 12px}button{background:#a8322a;border-color:#a8322a}p{color:#ff9d86;min-height:1.6em}</style>
<form method="post" action="/login"><label for="c">访问码</label><input id="c" name="code" autocomplete="off" autocapitalize="characters" autofocus><button>打开</button><p role="alert">%s</p></form><script>''' + SCRIPT.replace('%', '%%') + '</script></html>'
SUM = base64.b64encode(hashlib.sha256(SCRIPT.encode()).digest()).decode()


class Web:
    GUESTS, SEATS = 60, 200                         # 没过访问码的、过了的，最多各占多少个连接

    def __init__(self, hub):
        self.hub, self.code, self.key, self.fails, self.files, self.guests, self.open = hub, None, None, collections.OrderedDict(), {}, collections.OrderedDict(), 0
        root = os.path.join(os.path.dirname(HERE), 'web')
        for at, _, fs in os.walk(root):           # 启动时全读进来；不在表里的路径一律没有
            for f in fs:
                t = TYPES.get(os.path.splitext(f)[1])
                if t:
                    with open(os.path.join(at, f), 'rb') as h: d = h.read()
                    self.files['/' + os.path.relpath(os.path.join(at, f), root).replace(os.sep, '/')] = (t, d, '"%s"' % hashlib.md5(d).hexdigest())
        self.files['/'] = self.files['/index.html']

    def page(self, d):
        """看护给的几句话。访问码换了，正开着的旧网页一律断开。"""
        global KIT
        code, kit = d.get('code'), {k: d.get(k) for k in ('version', 'say')}; self.hub.gate.set(d.get('join'))
        if code != self.code:
            self.code, self.key = code, code and hmac.new(code.encode(), b'pmxkx-view', hashlib.sha256).hexdigest(); self.fails.clear()
            for c in self.hub.chars.values(): [w.bye(4003) for w in list(c.watch)]
        if kit != KIT: KIT = kit; [c.push('kit', kit) for c in self.hub.chars.values()]

    def head(self, status, h, n, host):
        base = {'Content-Length': str(n), 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-cache',
                'Content-Security-Policy': "default-src 'self'; script-src 'self' 'sha256-%s'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://%s wss://%s; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" % (SUM, host, host)}
        base.update(h); return ('HTTP/1.1 %s\r\n' % status + ''.join('%s: %s\r\n' % x for x in base.items()) + '\r\n').encode()

    def try_code(self, code, who):
        """→ None 对；否则是给人看的原因。同一个来源一分钟猜错十次就先停一停，不连累别人。"""
        now = time.monotonic(); l = self.fails.setdefault(who, collections.deque()); self.fails.move_to_end(who)
        while len(self.fails) > 2000: self.fails.popitem(False)
        while l and now - l[0] > 60: l.popleft()
        if len(l) >= 10: return '试错太多次，一分钟后再来。'
        if hmac.compare_digest(re.sub(r'[\s-]', '', code).upper().encode(), self.code.encode()): return None
        l.append(now); return '访问码不对，或者网址换过了。在服务器上输入 pmxkx-view 看现在的网址。'

    @staticmethod
    def who(w, h):
        """是谁在试：经网址进来的看网址那边报的来源，直接连上来的看它自己的地址。"""
        a = (w.get_extra_info('peername') or ('?',))[0]; near = a.startswith('127.')
        if near and h.get('cf-connecting-ip'): a = h['cf-connecting-ip'][:45]
        try: i = ipaddress.ip_address(a); a = str(ipaddress.ip_network('%s/64' % a, False)) if i.version == 6 else a
        except ValueError: pass
        return a, near

    async def client(self, r, w):
        self.open += 1; self.guests[w] = 1
        if len(self.guests) > self.GUESTS: old, _ = self.guests.popitem(False); old.transport.abort()       # 占着不说话的先让位
        try:
            if self.open <= self.SEATS + self.GUESTS:
                s = w.get_extra_info('socket')
                if s is not None:
                    try: s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
                    except OSError: pass
                while await self.one(r, w): pass
        except (OSError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ValueError, UnicodeError): pass
        finally: self.open -= 1; self.guests.pop(w, None); w.close()

    async def one(self, r, w):
        raw = await asyncio.wait_for(r.readuntil(b'\r\n\r\n'), 10 if w in self.guests else 60); rows = raw.decode('latin-1').split('\r\n'); method, target, _ = rows[0].split(' ', 2)
        h = {k.strip().lower(): v.strip() for k, v in (x.split(':', 1) for x in rows[1:] if ':' in x)}; n = int(h.get('content-length') or 0); host = h.get('host', '')
        if n > 4096 or n < 0 or 'transfer-encoding' in h: return False
        body = await asyncio.wait_for(r.readexactly(n), 10) if n else b''; path, _, query = target.partition('?')
        async def reply(status, data=b'', **more):
            x = {k.replace('_', '-'): v for k, v in more.items()}; data = data.encode() if isinstance(data, str) else data
            w.write(self.head(status, x, len(data), host) + (b'' if method == 'HEAD' else data)); await asyncio.wait_for(w.drain(), 60); return h.get('connection', '').lower() != 'close'
        err = lambda status, t: reply(status, dumps({'error': t}), Content_Type='application/json')
        if not self.code: return await err('503 Service Unavailable', '正在启动，过几秒再试')
        if not re.match(r'[\w.\-]+(:\d+)?$|\[[0-9a-fA-F:.]+\](:\d+)?$', host): return await err('421 Misdirected Request', '网址不对')
        origin = h.get('origin')
        if origin is not None and origin not in ('http://' + host, 'https://' + host) or h.get('sec-fetch-site') == 'cross-site' and path.startswith('/api/'): return await err('403 Forbidden', '来源不被允许')
        if method == 'POST' and path == '/login':
            who, near = self.who(w, h); why = self.try_code((parse_qs(body.decode('utf-8', 'replace')).get('code') or [''])[0], who)
            if why: return await reply('403 Forbidden', LOGIN % why, Content_Type=TYPES['.html'])
            return await reply('303 See Other', Location='/', Set_Cookie='view_key=%s; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000' % self.key + ('; Secure' if near and h.get('x-forwarded-proto') == 'https' else ''))
        got = [x.strip()[9:] for x in h.get('cookie', '').split(';') if x.strip().startswith('view_key=')]
        if not any(hmac.compare_digest(x.encode(), self.key.encode()) for x in got):
            return await (err('401 Unauthorized', '网址换过了，在服务器上输入 pmxkx-view 看新的') if path.startswith('/api/') else reply('200 OK' if path in ('/', '/login') else '401 Unauthorized', LOGIN % '', Content_Type=TYPES['.html']))
        self.guests.pop(w, None)
        if method not in ('GET', 'HEAD'): return await err('405 Method Not Allowed', '这里只能看，不能操作')
        if path == '/api/v1/characters': return await reply('200 OK', dumps({'characters': [c.brief() for c in self.hub.chars.values()], 'current': self.hub.current()}), Content_Type='application/json')
        if path == '/api/v1/push': return await reply('200 OK', dumps({'state': self.hub.gate.state, 'at': (self.hub.gate.conf or {}).get('at')}), Content_Type='application/json')      # 看护来问送出去没有
        if path == '/api/v1/stream': return await self.stream(r, w, h, query, origin, err)
        f = self.files.get(path)
        if not f: return await err('404 Not Found', '没有这个页面')
        if h.get('if-none-match') == f[2]: return await reply('304 Not Modified', ETag=f[2])
        return await reply('200 OK', f[1], Content_Type=f[0], ETag=f[2])

    async def stream(self, r, w, h, query, origin, err):
        key = h.get('sec-websocket-key'); m = re.search(r'(?:^|&)c=(\w+)', query); c = self.hub.chars.get(m.group(1)) if m else None
        if not key or h.get('upgrade', '').lower() != 'websocket' or origin is None: return await err('400 Bad Request', '这个地址只给画面用')
        w.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n' % accept(key)).encode())
        if not c: w.write(Socket.pack(8, struct.pack('>H', 4001) + (self.hub.current() or '').encode())); await w.drain(); return False    # 小程序重启过，编号变了
        await Socket(r, w, c).run(); return False


STAT, BUILD, KIT = {'errors': 0}, '', {}


def humble():
    """用 root 装的：监听口和文件都到手以后，换成什么权限都没有的用户再干活。"""
    if os.geteuid(): return
    import pwd
    try: u = pwd.getpwnam('nobody'); u, g = u.pw_uid, u.pw_gid
    except KeyError: u = g = 65534
    os.setgroups([]); os.setgid(g); os.setuid(u)


async def main():
    global BUILD
    loop = asyncio.get_event_loop(); pipe = asyncio.StreamReader(limit=1 << 18); await loop.connect_read_pipe(lambda: asyncio.StreamReaderProtocol(pipe), sys.stdin.buffer)
    conf = json.loads((await pipe.readline()).decode()); hub = Hub(); web = Web(hub); humble()
    async def frame(): sid, kind, n = FRAME.unpack(await pipe.readexactly(FRAME.size)); return sid, kind, await pipe.readexactly(n) if n else b''
    web.page(json.loads((await frame())[2].decode()))              # 头两帧一定是：几句话、上一个画面进程记着的内容
    try: hub.back(json.loads((await frame())[2].decode()))
    except (ValueError, KeyError, TypeError, AttributeError): STAT['errors'] += 1; was = hub.gate.conf; hub.__init__(); hub.gate.set(was)
    BUILD = hashlib.md5(''.join(sorted(k + v[2] for k, v in web.files.items())).encode()).hexdigest()[:12]
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM, 0, conf['fd']); s.setblocking(False); await asyncio.start_server(web.client, sock=s, limit=16384)

    async def beat():
        n = 0
        while True:
            if n % 4 == 0: os.write(1, b'.')      # 告诉主进程自己还活着
            n += 1; hub.tick(); await hub.gate.tick(); await asyncio.sleep(.5)
    asyncio.ensure_future(beat()); rest = time.monotonic()
    while True:
        try: sid, kind, data = await frame()
        except asyncio.IncompleteReadError: return          # 主进程没了，跟着退出
        if kind == b'H':
            x = hub.save(); d = memoryview(b'S' + struct.pack('>I', len(x)) + x)
            while d: d = d[os.write(1, d):]
            return
        try: web.page(json.loads(data.decode())) if kind == b'N' else hub.frame(sid, kind, data)
        except Exception: STAT['errors'] += 1
        if time.monotonic() - rest > .03: await asyncio.sleep(0); rest = time.monotonic()     # 滚屏很猛时也让网页有机会


def run(f):
    """自己开一个循环：Python 3.14 起不再自动给，3.6 又没有 asyncio.run。"""
    loop = asyncio.new_event_loop(); asyncio.set_event_loop(loop); loop.run_until_complete(f)


async def check(): Web(Hub())        # 自检：循环开得起来，网页文件读得到


if __name__ == '__main__':
    if sys.argv[1:] == ['--check']: sys.exit(run(check()))
    try: os.nice(5); resource.setrlimit(resource.RLIMIT_AS, (1 << 30, 1 << 30))
    except (OSError, ValueError): pass
    run(main())
