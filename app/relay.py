"""转发器：客户端 ⇄ 本机端口 ⇄ 游戏服务器，原样双向搬字节，一个都不改、不加、不少。

这是主进程。每个连接两个线程，各管一个方向，收到就发。发给客户端之后才抄一份给旁路。
界面在另一个进程里（viewer.py），卡死、崩溃、被杀都只影响画面，由 Viewer 负责重新拉起。
"""
import collections, json, os, signal, socket, subprocess, sys, threading, time

import tap as T

HERE = os.path.dirname(os.path.abspath(__file__))
BUF, MAX_CONNS = 65536, 64


def quiet(f, *a):
    try: return f(*a)
    except Exception: return None


def tune(s):
    s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    quiet(s.setsockopt, socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
    quiet(s.setsockopt, socket.SOL_SOCKET, socket.SO_OOBINLINE, 1)
    for k, v in (('TCP_KEEPIDLE', 60), ('TCP_KEEPINTVL', 20), ('TCP_KEEPCNT', 6)):
        if hasattr(socket, k): quiet(s.setsockopt, socket.IPPROTO_TCP, getattr(socket, k), v)


class Conn:
    def __init__(self, relay, sid, client):
        self.relay, self.id, self.client, self.up, self.since, self.state, self.line = relay, sid, client, None, time.time(), 'dialing', None

    def run(self):
        r, why = self.relay, '客户端或游戏断开'
        try:
            tune(self.client)
            try: self.up = socket.create_connection(r.game, 10)
            except OSError as e: r.note('连不上游戏服务器（%s），已让客户端断开' % (e.strerror or type(e).__name__)); r.last_error = '连不上游戏服务器：%s' % (e.strerror or '超时'); return
            self.up.settimeout(None); tune(self.up); r.last_error = None; self.state = 'linked'; r.touch()
            self.line = quiet(r.tap.open, self.id); r.note('第 %d 个连接接通' % self.id)
            t = threading.Thread(target=self.pump, args=(self.client, self.up, True), name='up%d' % self.id, daemon=True); t.start()
            self.pump(self.up, self.client, False)
            if self.line: quiet(r.tap.close, self.line)              # 界面上马上显示离线
            t.join(60)                                               # 再给客户端一分钟自己收尾
        except Exception as e: r.note('第 %d 个连接出错：%s' % (self.id, type(e).__name__))
        finally:
            for s in (self.client, self.up): s and quiet(s.close)
            if self.line and not self.line.closed: quiet(r.tap.close, self.line)
            if self.state == 'linked': r.note('第 %d 个连接结束' % self.id)
            r.conns.pop(self.id, None); r.touch()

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
    """界面进程的看护：有界队列写给它，太慢就丢；没心跳就杀掉重来。"""
    LIMIT, SILENT = 1 << 20, 30      # 1MB 约三万行；再多界面也追不上，不如跳过去看最新的

    def __init__(self, web, conf, note):
        self.web, self.conf, self.note, self.q, self.size, self.cond = web, conf, note, collections.deque(), 0, threading.Condition()
        self.proc, self.beat, self.starts, self.up, self.stop, self.on_start, self.silent = None, 0, 0, False, False, None, conf.get('silent') or self.SILENT

    def start(self):
        for f in (self.watch, self.write): threading.Thread(target=f, name='viewer-' + f.__name__, daemon=True).start()

    def send(self, frame, droppable):
        """旁路线程调用。不等人。"""
        with self.cond:
            if not self.proc or self.size > self.LIMIT * 2: return False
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

    def spawn(self):
        with self.cond: self.q.clear(); self.size = 0
        env = {k: v for k, v in os.environ.items() if k in ('PATH', 'HOME', 'LANG', 'LC_ALL', 'TZ', 'LD_LIBRARY_PATH')}
        fd = self.web.fileno()
        p = subprocess.Popen([sys.executable, '-I', '-B', os.path.join(HERE, 'viewer.py')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, pass_fds=[fd], env=env, bufsize=0)
        p.stdin.write((json.dumps(dict(self.conf, fd=fd)) + '\n').encode())
        self.beat = time.monotonic(); self.starts += 1
        threading.Thread(target=self.listen, args=(p,), daemon=True).start()
        self.proc = p; self.on_start and self.on_start()

    def listen(self, p):
        while True:
            b = quiet(p.stdout.read, 64)
            if not b: return
            if p is self.proc: self.beat = time.monotonic(); self.up = True

    def write(self):
        while not self.stop:
            with self.cond:
                while not self.q and not self.stop: self.cond.wait(1)
                if self.stop: return
                chunk = []; n = 0
                while self.q and n < 1 << 16: f = self.q.popleft(); chunk.append(f); n += len(f)
                self.size -= n; p = self.proc
            data = memoryview(b''.join(chunk))
            try:
                while data and p is self.proc: data = data[p.stdin.write(data):]
            except (OSError, ValueError, AttributeError, TypeError): time.sleep(.05)

    def watch(self):
        wait = .5
        while not self.stop:
            try:
                born = time.monotonic(); self.spawn()
                while not self.stop and self.proc.poll() is None:
                    time.sleep(.25)
                    if time.monotonic() - self.beat > self.silent: self.note('界面没有反应，重新启动它（不影响游戏连接）'); self.proc.kill(); self.proc.wait(5)
                if self.stop: return
                self.note('界面进程退出（代码 %s），稍后重启（不影响游戏连接）' % self.proc.returncode)
                p, self.up = self.proc, False
                with self.cond: self.proc = None
                quiet(p.stdin.close); quiet(p.stdout.close)
                wait = .5 if time.monotonic() - born > 60 else min(30, wait * 2)
            except Exception as e:
                self.up = False; self.note('界面起不来：%s' % type(e).__name__); wait = min(30, wait * 2)
            time.sleep(wait)

    def close(self):
        self.stop = True; p = self.proc
        if p: quiet(p.kill); quiet(p.wait, 3)


class Relay:
    def __init__(self, game, listen, web, conf, run=None):
        sys.setswitchinterval(.0005)           # 旁路在忙时，转发线程最多等半毫秒就轮到
        self.game, self.listen, self.run_dir, self.conns, self.n, self.last_error, self.started, self.done = game, listen, run, {}, 0, None, time.time(), threading.Event()
        self.dirty = threading.Event(); self.viewer = Viewer(web, conf, self.note); self.tap = T.Tap(self.viewer.send); self.viewer.on_start = self.tap.replay

    def note(self, text):
        """运行记录：只有时间和发生了什么，没有游戏内容，没有输入。超过 200KB 就从头来。"""
        if not self.run_dir: return
        try:
            p = os.path.join(self.run_dir, 'log.txt'); big = os.path.exists(p) and os.path.getsize(p) > 200000
            with open(p, 'wb' if big else 'ab') as f: f.write((time.strftime('%m-%d %H:%M:%S ') + text + '\n').encode('utf-8'))
        except Exception: pass

    def touch(self): self.dirty.set()

    def accept(self):
        while not self.done.is_set():
            try: c, _ = self.listen.accept()
            except OSError:
                if self.done.is_set(): return
                time.sleep(.2); continue
            if len(self.conns) >= MAX_CONNS: quiet(c.close); continue
            self.n += 1; k = self.conns[self.n] = Conn(self, self.n, c)
            try: threading.Thread(target=k.run, name='down%d' % self.n, daemon=True).start()
            except Exception: self.conns.pop(self.n, None); quiet(c.close)

    def state(self, extra):
        l = [{'id': c.id, 'since': c.since, 'state': 'inside' if c.line and c.line.inside else c.state} for c in list(self.conns.values())]
        return dict(extra, pid=os.getpid(), started=self.started, conns=l, viewer=self.viewer.up, restarts=max(0, self.viewer.starts - 1), error=self.last_error)

    def serve(self, extra=None):
        self.tap.start(); self.viewer.start(); threading.Thread(target=self.accept, name='accept', daemon=True).start()
        last = None
        while not self.done.is_set():
            s = quiet(self.state, extra or {})
            if s and s != last and self.run_dir:
                p = os.path.join(self.run_dir, 'state.json')
                def save():
                    with open(p + '.new', 'w') as f: json.dump(s, f)
                    os.replace(p + '.new', p)
                quiet(save); last = s
            self.dirty.wait(1); self.dirty.clear()
        quiet(self.listen.close); self.viewer.close()
        for c in list(self.conns.values()):
            for x in (c.client, c.up): x and quiet(x.shutdown, socket.SHUT_RDWR)
        if self.run_dir: quiet(os.remove, os.path.join(self.run_dir, 'state.json'))

    def close(self, *_): self.done.set(); self.dirty.set()


def bind(host, port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind((host, port)); s.listen(64); return s
