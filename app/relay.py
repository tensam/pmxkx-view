"""转发器：客户端 ⇄ 本机端口 ⇄ 游戏服务器，原样双向搬字节，一个都不改、不加、不少。

这是最要紧的进程，角色的连接都在它手里，所以它只做转发，别的事都在别的进程：
画面在 viewer.py，卡死、崩溃、被杀都只影响画面；看护在 guard.py，管接线、网址和升级。
只换画面时，它把旧画面进程换成新的，游戏连接不断。
每个连接两个线程，各管一个方向，收到就发。发给客户端之后才抄一份给旁路。
"""
import collections, json, os, signal, socket, struct, subprocess, sys, threading, time

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, HERE)
import disk
import tap as T

BUF, MAX_CONNS, PORTS = 65536, 64, (5678, 5000, 6000)
MARK = 0x706d                                  # 自己发出的连接带这个记号，接线规则见了就放过，不会绕回来
ASK, NEAR, HI = '192.0.2.1', '127.0.0.9', b'pmxkx-view ok\n'       # 看护用这两个地址来问“还在不在”，不去游戏


def quiet(f, *a):
    try: return f(*a)
    except Exception: return None


def tune(s):
    s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    quiet(s.setsockopt, socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
    quiet(s.setsockopt, socket.SOL_SOCKET, socket.SO_OOBINLINE, 1)
    for k, v in (('TCP_KEEPIDLE', 60), ('TCP_KEEPINTVL', 20), ('TCP_KEEPCNT', 6)):
        if hasattr(socket, k): quiet(s.setsockopt, socket.IPPROTO_TCP, getattr(socket, k), v)


def meant(s):
    """这个连接原来要去哪：被规则接过来的返回 (IP, 端口)；本来就连本机的返回 None。"""
    try: port, ip = struct.unpack('!2xH4s8x', s.getsockopt(0, 80, 16))
    except (OSError, struct.error): return None
    to = (socket.inet_ntoa(ip), port); return None if to == s.getsockname()[:2] else to


class Conn:
    def __init__(self, relay, sid, client, game):
        self.relay, self.id, self.client, self.game, self.up, self.since, self.state, self.line, self.mine = relay, sid, client, game, None, time.time(), 'dialing', None, None

    def dial(self):
        """连游戏。先占好本机端口再连，万一又绕回自己，认得出来。"""
        r, err = self.relay, None
        for af, kind, proto, _, to in socket.getaddrinfo(self.game[0], self.game[1], 0, socket.SOCK_STREAM):
            s = socket.socket(af, kind, proto)
            try:
                marked = quiet(lambda: s.setsockopt(socket.SOL_SOCKET, 36, MARK) or True)
                if self.taken and not marked: raise OSError(1, '做不了记号')
                s.settimeout(10); s.bind(('', 0)); self.mine = s.getsockname()[1]; r.mine.add(self.mine); s.connect(to); return s
            except OSError as e: err = e; s.close(); r.mine.discard(self.mine)
        raise err or OSError('没有地址')

    def run(self):
        r, why = self.relay, '客户端或游戏断开'
        try:
            to, peer = meant(self.client), self.client.getpeername(); self.taken = bool(to)
            if to and to[0] == ASK or not to and peer[0] == NEAR: self.client.sendall(HI); return
            if to:
                if peer[1] in r.mine: r.loop = True; r.note('连接绕回来了，已断开'); return
                if to[1] not in PORTS: return
                self.game = to
            with r.lock: r.n += 1; self.id = r.n
            r.conns[self.id] = self; tune(self.client)
            try: self.up = self.dial()
            except OSError as e: r.note('连不上游戏服务器（%s），已让客户端断开' % (e.strerror or type(e).__name__)); r.last_error = '连不上游戏服务器：%s' % (e.strerror or '超时'); return
            self.up.settimeout(None); tune(self.up); r.last_error = None; self.state = 'linked'; r.touch()
            self.line = quiet(r.tap.open, self.id); r.note('第 %d 个连接接通' % self.id)
            t = threading.Thread(target=self.pump, args=(self.client, self.up, True), name='up%d' % self.id, daemon=True); t.start()
            self.pump(self.up, self.client, False); self.state = 'closing'; r.touch()
            if self.line: quiet(r.tap.close, self.line)              # 界面上马上显示离线
            t.join(60)                                               # 再给客户端一分钟自己收尾
        except Exception as e: r.note('第 %d 个连接出错：%s' % (self.id, type(e).__name__))
        finally:
            for s in (self.client, self.up): s and quiet(s.close)
            if self.line and not self.line.closed: quiet(r.tap.close, self.line)
            if self.state == 'closing': r.note('第 %d 个连接结束' % self.id)
            r.mine.discard(self.mine)
            if r.conns.pop(self.id, None): r.touch()

    def pump(self, src, dst, typed):
        """一个方向。typed：客户端→游戏，先抄再发，保证命令排在它引起的回应前面。"""
        recv, sendall, copy, line = src.recv, dst.sendall, self.relay.tap.typed if typed else self.relay.tap.game, self.line
        try:
            while True:
                data = recv(BUF)
                if not data: break
                if typed and line:
                    try: copy(line, data)
                    except Exception: line = None
                sendall(data)
                if not typed and line:
                    try: copy(line, data)
                    except Exception: line = None
            quiet(dst.shutdown, socket.SHUT_WR)          # 这头说完了，把“说完了”也转过去
            if typed: threading.Thread(target=self.linger, daemon=True).start()
        except OSError:
            for s in (src, dst): quiet(s.shutdown, socket.SHUT_RDWR)

    def linger(self):
        """客户端走了而游戏一直不断开，一分钟后收掉，免得留下空连接。"""
        time.sleep(60)
        if self.id in self.relay.conns: quiet(self.up.shutdown, socket.SHUT_RDWR)


class Viewer:
    """画面进程的看护：有界队列写给它，太慢就丢；没心跳就杀掉重来；换版本时把旧进程记着的画面交给新进程。"""
    LIMIT, SILENT = 1 << 20, 30      # 1MB 约三万行；再多界面也追不上，不如跳过去看最新的

    def __init__(self, dir, bind, note):
        self.dir, self.bind, self.note, self.q, self.size, self.cond = dir, bind, note, collections.deque(), 0, threading.Condition()
        self.proc, self.beat, self.starts, self.up, self.stop, self.on_start, self.hold, self.busy = None, 0, 0, False, False, None, False, False
        self.root, self.good, self.failed, self.page, self.blob, self.got, self.host, self.again, self.first = None, None, None, b'{}', None, threading.Event(), None, False, b''

    def start(self):
        for f in (self.watch, self.write): threading.Thread(target=f, name='viewer-' + f.__name__, daemon=True).start()

    def send(self, frame, droppable):
        """旁路线程调用。不等人。"""
        with self.cond:
            if not self.proc and not self.hold or self.size > self.LIMIT * 2: return False
            if droppable and self.size + len(frame) > self.LIMIT: self.shed()
            self.q.append(frame); self.size += len(frame); self.cond.notify()
        return True

    def shed(self):
        """积压太多：丢最旧的一半，留最新的；每个丢过内容的连接补一个“这里缺了一段”。"""
        keep, cut = collections.deque(), set()
        for f in self.q:
            sid, kind, _ = T.FRAME.unpack_from(f)
            if kind in (T.GAME, T.TYPED):
                if self.size > self.LIMIT // 2: self.size -= len(f); cut.add(sid); continue
                if sid in cut: cut.discard(sid); keep.append(T.FRAME.pack(sid, T.GAP, 0)); self.size += T.FRAME.size
            keep.append(f)
        for sid in cut: keep.append(T.FRAME.pack(sid, T.GAP, 0)); self.size += T.FRAME.size
        self.q = keep

    def show(self, page):
        """给画面的几句话（版本、提示、访问码），看护写好，这里原样转交。"""
        self.page = page; self.send(T.FRAME.pack(0, T.PAGE, len(page)) + page, False)

    def want(self): return os.path.realpath(os.path.join(self.dir, 'now'))

    def spawn(self, root, blob, miss):
        env = {k: v for k, v in os.environ.items() if k in ('PATH', 'HOME', 'LANG', 'LC_ALL', 'TZ', 'LD_LIBRARY_PATH')}
        fd = self.bind(); host = fd.getsockname()[0]
        p = subprocess.Popen([sys.executable, '-I', '-B', os.path.join(root, 'app/viewer.py')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, pass_fds=[fd.fileno()], env=env, bufsize=0, cwd='/')
        p.stdin.write((json.dumps({'fd': fd.fileno()}) + '\n').encode()); frame = lambda kind, d: T.FRAME.pack(0, kind, len(d)) + d
        with self.cond:
            if not blob: self.q.clear(); self.size = 0
            self.first = frame(T.PAGE, self.page) + frame(T.STATE, blob or b'{}'); self.beat = time.monotonic(); self.starts += 1; self.up = False; self.proc, self.root, self.host, self.hold = p, root, host, False; self.cond.notify()
        threading.Thread(target=self.listen, args=(p,), daemon=True).start()
        if (miss or not blob) and self.on_start: self.on_start()

    def listen(self, p):
        try:
            while True:
                b = p.stdout.read(1)
                if not b: return
                if b == b'S':
                    n, d = struct.unpack('>I', p.stdout.read(4))[0], bytearray()
                    while len(d) < n:
                        x = p.stdout.read(min(65536, n - len(d)))
                        if not x: return
                        d += x
                    self.blob = bytes(d); self.got.set()
                if p is self.proc: self.beat = time.monotonic(); self.up = True
        except (OSError, ValueError, struct.error): pass

    def write(self):
        while not self.stop:
            with self.cond:
                self.busy = False; self.cond.notify_all()
                while (not self.q and not self.first or self.hold) and not self.stop: self.cond.wait(1)
                if self.stop: return
                chunk, n, self.first = [self.first], 0, b''
                while self.q and n < 1 << 16: f = self.q.popleft(); chunk.append(f); n += len(f)
                self.size -= n; p = self.proc; self.busy = True
            data = memoryview(b''.join(chunk))
            try:
                while data and p is self.proc: data = data[p.stdin.write(data):]
            except (OSError, ValueError, AttributeError, TypeError): time.sleep(.05)

    def handover(self):
        """让旧画面进程交出它记着的内容（只经过内存）。交不出来就算了，画面从头攒。"""
        p = self.proc; self.got.clear(); self.blob = None
        with self.cond:
            self.hold = True; end = time.monotonic() + 3
            while self.busy and time.monotonic() < end: self.cond.wait(.1)
        if not self.busy and quiet(p.stdin.write, T.FRAME.pack(0, T.HAND, 0)): self.got.wait(5)
        self.gone(p); return self.blob

    def gone(self, p):
        self.proc = None; quiet(p.kill); quiet(p.wait, 5)

    def watch(self):
        wait, blob, miss = .5, None, 0
        while not self.stop:
            root = self.want()
            if root != self.failed: self.failed = None
            elif self.good: root = self.good
            fresh = self.good and root != self.good; hung = moved = False; born = time.monotonic()       # fresh：新版画面，还没证明自己行
            try:
                self.spawn(root, blob, miss)
                while not self.stop and self.proc.poll() is None:
                    time.sleep(.2)
                    if self.up and time.monotonic() - born > 5: self.good, blob, miss = root, None, 0
                    if time.monotonic() - self.beat > (self.SILENT if self.up else 15): hung = True; break
                    if self.up and (self.again or self.want() not in (root, self.failed)): moved = True; break
                if self.stop: return
                if moved: self.again = False; self.note('换画面（不影响游戏连接）'); blob = self.handover(); miss = 0; self.starts -= 1; continue
                self.note('画面没有反应，重新启动它（不影响游戏连接）' if hung else '画面进程退出（代码 %s），稍后重启（不影响游戏连接）' % self.proc.returncode)
                wait = .5 if time.monotonic() - born > 60 else min(30, wait * 2); self.gone(self.proc)
            except Exception as e: self.note('画面起不来：%s' % type(e).__name__); wait = min(30, wait * 2)
            self.up = False; miss += 1
            if fresh:                                       # 新版起不来两次就用回旧的，记着的画面还给旧的
                wait = .5
                if miss >= 2: self.failed, miss = root, 0; self.note('新版画面起不来，先用回旧的')
            else: blob = None
            time.sleep(wait)

    def close(self):
        self.stop = True; p = self.proc
        if p: quiet(p.kill); quiet(p.wait, 3)


class Relay:
    def __init__(self, dir):
        sys.setswitchinterval(.0005)           # 旁路在忙时，转发线程最多等半毫秒就轮到
        self.dir, self.conns, self.n, self.last_error, self.started, self.done, self.dirty = dir, {}, 0, None, time.time(), threading.Event(), threading.Event()
        self.mine, self.loop, self.seen, self.alone, self.tries, self.child, self.lock = set(), False, {}, None, 0, None, threading.Lock()
        self.conf = disk.load(self.at('conf.json')); self.listen = [(bind('127.0.0.1', p), (h, g)) for p, h, g in self.conf['listen']]; self.web = None
        self.viewer = Viewer(dir, self.page_socket, self.note); self.tap = T.Tap(self.viewer.send); self.viewer.on_start = self.tap.replay; self.page_socket()

    def at(self, n): return os.path.join(self.dir, 'run', n)
    def note(self, text): disk.note(self.dir, text)
    def touch(self): self.dirty.set()

    def page_socket(self):
        """网页的监听口。设置里的地址变了就重开一个。"""
        want = ('0.0.0.0' if self.conf.get('share') == 'open' else '127.0.0.1', self.conf['web'])
        if not self.web or self.web.getsockname()[:2] != want:
            if self.web: self.web.close(); self.web = None
            self.web = bind(*want)
        return self.web

    def accept(self, listen, game):
        while not self.done.is_set():
            try: c, _ = listen.accept()
            except OSError:
                if self.done.is_set(): return
                time.sleep(.2); continue
            if len(self.conns) >= MAX_CONNS: quiet(c.close); continue
            try: threading.Thread(target=Conn(self, 0, c, game).run, name='down', daemon=True).start()
            except Exception: quiet(c.close)

    def state(self):
        l = [{'id': c.id, 'since': c.since, 'state': 'inside' if c.state == 'linked' and c.line and c.line.inside else c.state} for c in list(self.conns.values())]; v = self.viewer; base = lambda p: p and os.path.basename(p)
        return {'pid': os.getpid(), 'started': self.started, 'version': os.path.basename(os.path.dirname(HERE)), 'conns': l, 'viewer': v.up, 'web': base(v.root), 'bad_web': base(v.failed), 'host': v.host, 'restarts': max(0, v.starts - 1), 'error': self.last_error, 'loop': self.loop}

    def look(self):
        """看护改了设置或提示：地址变了就重开画面，别的原样转给画面。"""
        for n in ('conf.json', 'page.json'):
            t = quiet(lambda: os.stat(self.at(n)).st_mtime_ns)
            if t == self.seen.get(n): continue
            self.seen[n] = t
            if n == 'conf.json': self.conf = disk.load(self.at(n), self.conf); self.viewer.again = self.viewer.again or self.web is not None and self.web.getsockname()[0] != ('0.0.0.0' if self.conf.get('share') == 'open' else '127.0.0.1')
            else: self.viewer.show(json.dumps(disk.load(self.at(n), {})).encode())

    def mind(self):
        """看护没了五秒还没回来，就把它拉起来；拉三次都站不住、又正在换版本，就换回旧版。"""
        if self.child: self.child.poll()
        if os.path.exists(self.at('stopped')) or disk.held(self.at('guard.lock')): self.alone = None; return
        now = time.monotonic(); self.alone = self.alone or now
        if now - self.alone < 5: return
        self.alone = None; self.tries += 1
        if self.tries > 3 and disk.back(self.dir, '看护起不来'): self.tries = 0
        self.note('看护不在了，重新拉起它')
        self.child = subprocess.Popen([sys.executable, '-I', '-B', os.path.join(self.dir, 'now/app/guard.py'), self.dir], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, cwd='/')

    def serve(self):
        quiet(self.look); self.tap.start(); self.viewer.start(); last = None
        for l, g in self.listen: threading.Thread(target=self.accept, args=(l, g), name='accept', daemon=True).start()
        while not self.done.is_set():
            s = quiet(self.state)
            if s and s != last: quiet(disk.store, self.at('state.json'), s); last = s
            quiet(self.look); quiet(self.mind); self.dirty.wait(1); self.dirty.clear()
        for l, _ in self.listen: quiet(l.close)
        self.viewer.close()
        for c in list(self.conns.values()):
            for x in (c.client, c.up): x and quiet(x.shutdown, socket.SHUT_RDWR)
        disk.drop(self.at('state.json'))

    def close(self, *_): self.done.set(); self.dirty.set()


def bind(host, port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try: s.bind((host, port)); s.listen(64); return s
    except OSError: s.close(); raise


def main(dir):
    os.umask(0o077); held = None
    for _ in range(50):                          # 上一个可能正在收尾
        held = disk.lock(os.path.join(dir, 'run/relay.lock'))
        if held: break
        time.sleep(.1)
    if not held: sys.exit(4)
    try: import resource; n = resource.getrlimit(resource.RLIMIT_NOFILE); resource.setrlimit(resource.RLIMIT_NOFILE, (min(4096, n[1]) if n[1] > 0 else 4096, n[1]))
    except (ImportError, OSError, ValueError): pass
    disk.drop(os.path.join(dir, 'run/state.json'))
    try: r = Relay(dir)
    except OSError as e: disk.note(dir, '起不来：%s' % (e.strerror or type(e).__name__)); sys.exit(5)
    r.note('启动')
    for s in (signal.SIGTERM, signal.SIGINT): signal.signal(s, r.close)
    signal.signal(signal.SIGHUP, signal.SIG_IGN); r.serve(); r.note('停止')


if __name__ == '__main__': main(sys.argv[1])
