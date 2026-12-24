"""旁路：从转发的字节里抄一份给界面。登录成功以前的内容一个字都不往外抄。

转发线程只做一件事：把刚发完的字节往队列里一放（feed/typed）。放不下就丢，绝不等。
拆协商字节、解压、判断登录、写给界面，都在这里自己的线程里做，出什么错都碰不到转发。
只用 Python 标准库。
"""
import collections, re, struct, threading, time, zlib

IAC, DONT, DO, WONT, WILL, SB, SE = 255, 254, 253, 252, 251, 250, 240
ECHO, MCCP1, MCCP2 = 1, 85, 86
ANSI = re.compile(rb'\x1b\[[0-9;?]*[A-Za-z]')
gb = lambda s: s.encode('gb18030')
# 游戏确认登录成功的那一行；新建的角色没有这一行，等自己第一次看 hp
IN = re.compile(b'|'.join(map(gb, ('你上次光临飘渺侠客行是', '重新连线完毕'))) + b'|' + gb('【') + rb'\s*' + gb('气') + rb'\s*' + gb('血') + rb'\s*' + gb('】') + rb'\s*\d')
ASK = re.compile(gb('密码'))
# 自己输入的命令只认这几种（走路、看、打坐），用来对上房间和姿势；别的一概不抄，聊天和密码都到不了界面
WAYS = 'n|s|e|w|u|d|ne|nw|se|sw|nu|nd|su|sd|eu|ed|wu|wd|north|south|east|west|up|down|northeast|northwest|southeast|southwest|northup|northdown|southup|southdown|eastup|eastdown|westup|westdown|enter|out'
CMD = re.compile(r'(?:l|look|jiasi|%s|go (?:%s))$' % (WAYS, WAYS))
SIT = re.compile(r'(dazuo|tuna|jingzuo|sleep)(?: \d{1,9})?$')

OPEN, LOGIN, GAME, TYPED, GAP, CLOSE = b'O', b'L', b'G', b'C', b'P', b'X'
HAND, STATE, PAGE = b'H', b'S', b'N'        # 连接号写 0：交出画面、接回画面、给画面的几句话
FRAME = struct.Struct('>IcI')


class Telnet:
    """去掉协商字节，跟着解压；只看不答。echo 为真时对方要求不回显（在输密码）。"""

    def __init__(self):
        self.buf, self.z, self.echo, self.dead = b'', None, False, False

    def feed(self, data):
        out = bytearray()
        while data and not self.dead:
            if self.z:
                try:
                    while True:       # 一次最多吐 64KB，吐完为止
                        part = self.z.decompress(data, 1 << 16); data = self.z.unconsumed_tail
                        self.plain(part, out, False)
                        if self.z.eof or not part and not data: break
                except zlib.error: self.dead = True; break
                data = b''
                if self.z.eof: data, self.z = self.z.unused_data, None
            else: data = self.plain(data, out, True)
        return bytes(out)

    def plain(self, data, out, may_zip):
        """处理没压缩的字节，追加到 out。遇到“以下开始压缩”就把剩下的还回去。"""
        data, self.buf, i = self.buf + data, b'', 0
        while True:
            j = data.find(b'\xff', i)
            if j < 0: out += data[i:]; return b''
            out += data[i:j]; i = j
            if i + 1 >= len(data): break
            c = data[i + 1]
            if c == IAC: out.append(IAC); i += 2
            elif DONT >= c >= WILL:
                if i + 2 >= len(data): break
                if data[i + 2] == ECHO and c in (WILL, WONT): self.echo = c == WILL
                i += 3
            elif c == SB:
                e = data.find(b'\xff\xf0', i + 2)
                v1 = data[i + 2:i + 3] == bytes((MCCP1,)) and data[i + 3:i + 5] == bytes((WILL, SE))    # 老式写法，没有 IAC
                if v1: e = i + 3
                if e < 0:
                    if len(data) - i > 1 << 16: return b''      # 没完没了的子协商，扔掉
                    break
                kind, i = data[i + 2], e + 2
                if may_zip and (v1 or kind == MCCP2): self.z = zlib.decompressobj(); return data[i:]
            else: i += 2
        self.buf = data[i:]; return b''


class Line:
    """一个连接的旁路状态。"""

    def __init__(self, sid):
        self.sid, self.down, self.up = sid, Telnet(), Telnet()
        self.inside, self.queued, self.lost, self.gap, self.closed, self.hush, self.tail, self.typed = False, 0, False, False, False, 0, b'', b''


class Tap:
    """send(帧字节, 能不能丢) → 是否收下。由 viewer 那边提供，不许阻塞。"""
    LIMIT = 8 << 20            # 这一步很快，正常攒不起来；丢了压缩流就接不上，所以留宽些

    def __init__(self, send, clock=time.monotonic):
        self.send, self.clock, self.q, self.wake, self.lock, self.lines, self.stop = send, clock, collections.deque(), threading.Event(), threading.Lock(), {}, False
        self.errors = 0; self.thread = threading.Thread(target=self.run, name='tap', daemon=True)

    def start(self): self.thread.start(); return self

    # ---- 转发线程调用：只排队 ----
    def put(self, l, kind, data=b''):
        with self.lock:
            if kind in 'gc' and l.queued + len(data) > self.LIMIT: l.lost = True; return
            l.queued += len(data); self.q.append((l, kind, data))
        self.wake.set()

    def open(self, sid): l = Line(sid); self.put(l, 'o'); return l
    def close(self, l): l.closed = True; self.put(l, 'x')
    def game(self, l, data): self.put(l, 'g', data)

    def typed(self, l, data):
        if l.inside and not l.closed: self.put(l, 'c', data)       # 登录成功以前，输入的东西连队列都不进

    # ---- 自己的线程 ----
    def run(self):
        while not self.stop:
            self.wake.wait(1); self.wake.clear()
            while self.q:
                l, kind, data = self.q.popleft()
                if kind == 'r': self.again(); continue
                with self.lock: l.queued -= len(data)
                try: self.one(l, kind, data)
                except Exception: self.errors += 1

    def out(self, l, kind, data=b''):
        for i in range(0, max(1, len(data)), 1 << 15):
            part = data[i:i + (1 << 15)]
            if l.gap and kind in (GAME, TYPED):
                if not self.send(FRAME.pack(l.sid, GAP, 0), True): return
                l.gap = False
            if not self.send(FRAME.pack(l.sid, kind, len(part)) + part, kind in (GAME, TYPED)): l.gap = True

    def one(self, l, kind, data):
        if kind == 'o': self.lines[l.sid] = l; self.out(l, OPEN)
        elif kind == 'x': self.lines.pop(l.sid, None); self.out(l, CLOSE)
        elif kind == 'g':
            if l.lost:                # 前面丢过一段：明文可以接着看，压缩的接不上了
                l.lost = False; l.gap = True; l.tail = l.tail if l.inside else b''
                if l.down.z: l.down.dead = True
            text = l.down.feed(data)
            if not text: return
            if l.inside:
                if ASK.search(text): l.hush = self.clock() + 60       # 改密码之类的提示，这一分钟里输入的不抄
                self.out(l, GAME, text)
            else: self.gate(l, text)
        elif kind == 'c': self.command(l, data)

    def gate(self, l, text):
        """登录闸门：看到登录成功那一整行，从下一行开始放行。那一行带着上次的来源地址，也不放。"""
        l.tail += text
        while not l.inside:
            i = l.tail.find(b'\n')
            if i < 0: l.tail = l.tail[-4096:]; return
            row, l.tail = l.tail[:i], l.tail[i + 1:]
            if IN.search(ANSI.sub(b'', row)): l.inside = True
        rest, l.tail = l.tail, b''; self.out(l, LOGIN)
        if rest: self.out(l, GAME, rest)

    def command(self, l, data):
        l.typed += l.up.feed(data)
        while True:
            i = l.typed.find(b'\n')
            if i < 0: l.typed = l.typed[-256:]; return
            row, l.typed = l.typed[:i], l.typed[i + 1:]
            if l.down.echo or self.clock() < l.hush: continue
            c = row.strip(b'\r\0 ').decode('ascii', 'replace').lower()
            if c.startswith('passwd'): l.hush = self.clock() + 60; continue
            m = SIT.match(c); c = m.group(1) if m else c if CMD.match(c) else None
            if c: self.out(l, TYPED, c.encode())

    def replay(self):
        """界面进程（重新）起来了：排到自己的线程里，补告诉它现在有哪些连接。"""
        self.q.append((None, 'r', b'')); self.wake.set()

    def again(self):
        for l in list(self.lines.values()):
            self.out(l, OPEN)
            if l.inside: self.out(l, LOGIN); l.gap = True
