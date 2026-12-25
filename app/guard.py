"""看护：转发和画面以外的事都归它，自己死了也不影响正在玩的连接。

- 转发程序没了就马上撤掉接线规则（游戏恢复直连），再把它拉起来；
- 每 5 秒给规则续一次期，续之前先确认转发程序真的能应答；
- 看着画面的网址，断了重开；
- 查新版、换新版，不行就换回来。
"""
import os, sys
HERE = os.path.dirname(os.path.realpath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import disk
import hashlib, hmac, json, random, signal, socket, subprocess, threading, time, urllib.request

TICK, BEAT, TRIAL, STEADY = .5, 5, 60, 12          # 秒：看一轮、续一次、新版最多试多久、连续正常多久算站稳


def check():
    """新版的自检：每个模块都装得上，画面开得起来。"""
    import viewer, cli, find, key, own, push, relay, route, setup, tap, ticket, tunnel, update      # viewer 打头：它把 parser 装好，过滤那几个模块才装得上
    assert key.N.bit_length() == 3072 and viewer.LOGIN % '' and disk; viewer.run(viewer.check()); return 0


class Guard:
    def __init__(self, dir, fd):
        import route, tunnel, update
        self.route, self.up, self.born = route, update, tunnel.born; self.reap = tunnel.reap
        self.dir, self.fd, self.done, self.conf = dir, fd, False, {}; self.stat = 0
        self.bad, self.hooked = 0, route.root()                # 上一个看护可能留着规则，头一次照撤
        self.kind, self.on, self.miss, self.again, self.ips, self.falls, self.relay, self.empty = None, False, 0, 0, set(), [], 0, None
        self.busy, self.say, self.told, self.want, self.mode = threading.Lock(), None, {}, None, None
        self.trial = disk.load(self.at('trying.json')); self.since, self.fine = time.monotonic(), None
        self.read(); self.tunnel = tunnel.Tunnel(dir, self.note); self.push, self.pushed, self.sick, self.well, self.renamed = 'off', None, None, None, 0

    def at(self, n): return os.path.join(self.dir, 'run', n)
    def note(self, t): disk.note(self.dir, t)

    def read(self):
        try: t = os.stat(self.at('conf.json')).st_mtime_ns
        except OSError: return
        if t != self.stat: self.stat, self.conf = t, disk.load(self.at('conf.json'), self.conf)

    # ---- 转发程序 ----
    def state(self):
        s = disk.load(self.at('state.json')); return s if s and self.born(s.get('pid')) and disk.held(self.at('relay.lock')) else None      # 重启电脑后留下的旧状态不算

    def alive(self):
        self.reap(self.relay); s = self.state()
        if s: self.relay = s['pid']; return True
        return bool(self.relay and self.born(self.relay)) or disk.held(self.at('relay.lock'))

    def raise_relay(self):
        now = time.monotonic(); self.unhook('转发程序不在了，先撤掉接线'); self.falls = [t for t in self.falls if now - t < 600]
        if len(self.falls) >= 5 and now - self.falls[-1] < 120: return           # 反复起不来：两分钟试一次，这期间游戏是直连的
        self.falls.append(now); p = os.path.join(self.dir, 'now/app/relay.py')
        self.relay = subprocess.Popen([sys.executable, '-I', '-B', os.path.realpath(p), self.dir], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, cwd='/').pid

    def kill_relay(self):
        s = self.state(); pid = s['pid'] if s else self.relay
        for sig in (signal.SIGTERM, signal.SIGKILL):
            if not pid or not self.born(pid): break
            try: os.kill(pid, sig)
            except OSError: break
            for _ in range(50):
                self.reap(pid)
                if not self.born(pid): break
                time.sleep(.1)

    # ---- 接线 ----
    def hello(self, to, me=None):
        """转发程序还应答吗。"""
        s = socket.socket()
        try:
            s.settimeout(2)
            if me: s.bind((me, 0))
            s.connect(to); return s.recv(64).startswith(b'pmxkx-view ok')
        except OSError: return False
        finally: s.close()

    def unhook(self, why=None):
        if self.hooked: self.route.drop(); self.hooked = False
        if self.on and why: self.note(why)
        self.on, self.kind = False, None

    def beat(self):
        port = self.conf['listen'][0][0]; s = self.state() or {}
        if not self.hello(('127.0.0.1', port), '127.0.0.9'):
            self.miss += 1
            if self.miss >= 2: self.unhook('转发程序没有应答，先撤掉接线')
            return
        self.miss = 0
        if self.conf.get('how') != 'route': return self.unhook()
        if s.get('loop'): return self.unhook('连接绕圈了，不再接线')
        if not self.ips or not self.route.root(): return
        if self.on:
            if self.kind.keep(self.ips) and self.hello((self.route.ASK, 5678)): self.bad = 0; return
            self.bad += 1
            if self.bad < 2: return
            self.unhook('接线不起作用了，先撤掉，一会儿再试'); self.again = time.monotonic() + 60; return
        if time.monotonic() < self.again: return
        for k in self.route.KINDS:
            if not k.have(): continue
            self.hooked = True; ok, out = k.put(port, self.ips); self.kind = k
            if ok and self.hello((self.route.ASK, 5678)): self.on, self.bad = True, 0; self.note('接线好了（%s）' % k.name); return
            k.drop(); self.kind = None; self.note('用 %s 接线没成' % k.name)
        self.again = time.monotonic() + 60

    def names(self):
        """服务器地址可能是名字，隔一阵重新查一次；旧的地址也留着。"""
        for n in self.conf.get('servers', ()):
            try: got = {x[4][0] for x in socket.getaddrinfo(n, None, socket.AF_INET, socket.SOCK_STREAM)}
            except OSError: continue
            if len(self.ips | got) > 32: self.ips = set()
            self.ips = self.ips | {i for i in got if not i.startswith(('127.', '0.'))}

    # ---- 网址 ----
    def joined(self):
        """加入了大家共用的网页就给出那几样；没有就是 None。"""
        import ticket
        d = disk.load(self.at('join.json')); return d if ticket.valid(d) else None

    def pushing(self, at):
        """问画面程序：送出去了没有。→ on 通了；code、blocked、paused、full 是那边说不行；其余是暂时没通。"""
        code = str(self.conf.get('code')); key = hmac.new(code.encode(), b'pmxkx-view', hashlib.sha256).hexdigest()
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request('http://127.0.0.1:%d/api/v1/push' % self.conf['web'], headers={'Cookie': 'view_key=' + key}), timeout=3) as r: d = json.loads(r.read(4096).decode()); x = d.get('state') if d.get('at') == at else 'wait'      # 刚改过、它还没收到
        except (OSError, ValueError, AttributeError): return 'net'
        return x if x in ('on', 'wait', 'net', 'cert', 'same', 'code', 'blocked', 'paused', 'full') else 'net'

    def stop_links(self): self.tunnel.d.get('pid') and self.tunnel.close()

    def look(self, j, now):
        """共用网页通不通。→ 要不要先开自己的网址顶着：一直没通、或者那边说了不行才开；通了一分钟再关。"""
        import ticket
        was, self.push = self.push, self.pushing(j.get('at')) if j else 'off'; self.pushed = j and j.get('at')
        if j is None: self.sick = self.well = None; return True
        if self.push != was: self.note({'on': '大家共用的网页通了', 'code': '加入码不对或者换过了', 'blocked': '共用网页那边把这台停掉了', 'paused': '共用网页本月用量到了，下月恢复', 'full': '共用网页的台数满了', 'cert': '连共用网页时证书不对', 'same': '有另一台服务器用了同一个身份，换一个'}.get(self.push, '共用网页暂时不通'))
        if self.push == 'same' and now > self.renamed: self.renamed = now + 60; disk.store(self.at('join.json'), dict(j, own=ticket.fresh()))      # 多半是整台服务器复制出来的
        if self.push == 'on': self.sick, self.well = None, self.well or now; return bool(self.tunnel.d.get('pid')) and now - self.well < 60
        self.well, self.sick = None, self.sick or now; return self.push in ('code', 'blocked', 'paused', 'full') or bool(self.tunnel.d.get('pid')) or now - self.sick > 90

    def links(self, need):
        x = self.tunnel
        if os.path.exists(self.at('renew')): disk.drop(self.at('renew')); x.close(); x.next = 0
        if not need: self.stop_links()
        elif x.step(self.conf['web']) and x.host: self.note('有新的网址了')

    def side(self):
        """单独一条线：查名字、看网址，都可能等很久，不能耽误续期。"""
        import tunnel
        last, retry = -1e9, 0
        while not self.done:
            now = time.monotonic()
            if now - last > (600 if self.ips else 15): last = now; self.names()
            need = self.look(self.joined(), now) and self.conf.get('share') == 'link'
            if need and not os.path.exists(tunnel.program(self.dir) or '/-'):
                if now > retry: retry = now + 3600; why = tunnel.fetch(self.dir, self.conf.get('cf')); why and self.note('看画面的网址：' + why)
            else:
                with self.busy: self.links(need)
            time.sleep(2)

    # ---- 升级 ----
    def news(self):
        """单独一条线：隔几小时看一次有没有新版，时间错开。"""
        lo, hi = self.conf.get('every') or (4 * 3600, 8 * 3600); old = disk.load(self.at('update.json'), {}); wait = random.uniform(300, 1800) if not self.conf.get('every') else random.uniform(lo, hi); due = time.time() + wait
        while not self.done:
            time.sleep(.5); ask = os.path.exists(self.at('check'))
            if not ask and (not self.conf.get('auto', True) or time.time() < due) or self.trial or self.want: continue
            disk.drop(self.at('check')); due = time.time() + random.uniform(lo, hi)
            try: r, v = self.up.look(self.dir, self.conf.get('sources'))
            except Exception as e: r, v = 'fail', type(e).__name__
            if r != old.get('result') or r == 'new': self.note({'new': '有新版 %s，已下载好', 'same': '已经是最新版 %s', 'bad': '新版 %s 在这台机器上不行，不装', 'fail': '查新版没成（%s），下次再说'}[r] % v)
            old = {'checked': time.time(), 'result': r, 'version': v}; disk.store(self.at('update.json'), old)
            if r == 'new': self.want = v

    def exec_now(self):
        """换成 now 指着的那版看护：进程号和锁都不变。"""
        import own
        p = own.python(self.dir); os.set_inheritable(self.fd, True); os.execv(p, [p, '-I', '-B', os.path.join(self.dir, 'now/app/guard.py'), self.dir, str(self.fd)])

    def switch(self):
        """新版已经放好：转发没变就直接换（连接不断）；变了就等到没有人在线。"""
        x = disk.load(self.at('want.json'))
        if x: disk.drop(self.at('want.json')); self.want = x.get('version')
        v = self.want; s = self.state()
        if not v or not s or self.trial: return
        now = disk.now(self.dir); new = os.path.join(self.dir, 'v', v)
        if v == now or not os.path.isdir(new): self.want = self.say = None; return
        swap = self.up.core(new) != self.up.core(os.path.join(self.dir, 'v', s['version']))
        if swap and s['conns']: self.say, self.empty = '有新版本，等角色都下线后会自动换上', None; return
        self.empty = self.empty or time.monotonic()
        if swap and time.monotonic() - self.empty < 5: return
        if not self.busy.acquire(False): return
        if swap:
            self.unhook('换新版，先撤掉接线'); time.sleep(.3); s = self.state()
            if s and s['conns']: self.busy.release(); self.empty = None; return
        self.note('换到新版 %s' % v); disk.store(self.at('trying.json'), {'from': now, 'to': v, 'tries': 0}); os.sync(); disk.flip(self.dir, v)
        if swap: self.kill_relay()
        self.exec_now()

    def verdict(self):
        """新版换上以后看它站不站得住。"""
        t, s, now = self.trial, self.state(), time.monotonic(); v = t['to']; rolled = s and s.get('bad_web') == v or len(self.falls) >= 4 and now - self.since > 6      # 起来就死好几回，不用等满
        if s and s['web'] == v and s['viewer'] and self.page_ok():
            self.fine = self.fine or now
            if now - self.fine > STEADY: self.note('新版 %s 正常' % v); disk.drop(self.at('trying.json')); self.trial = None; self.up.tidy(self.dir, v, t['from'], s['version'])
            return
        self.fine = None
        if not rolled and now - self.since < TRIAL or not self.busy.acquire(False): return
        old = s and s['version'] == v and self.up.core(os.path.join(self.dir, 'v', v)) != self.up.core(os.path.join(self.dir, 'v', t['from'])) or not s
        disk.back(self.dir, '起不来' if rolled else '没有正常运行')
        if old and not (s and s['conns']): self.unhook(); self.kill_relay()
        self.exec_now()

    def page_ok(self):
        try:
            with socket.create_connection(('127.0.0.1', self.conf['web']), 3) as s: s.sendall(b'GET /login HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n'); return s.recv(64).startswith(b'HTTP/1.1 200')
        except OSError: return False

    # ---- 主循环 ----
    def tell(self):
        j = self.joined(); to = self.conf.get('to')                 # to 只在测试时用
        page = {'code': self.conf.get('code'), 'version': disk.now(self.dir), 'say': self.say or '', 'join': j and dict({k: j[k] for k in ('site', 'code', 'own')}, at=j.get('at'), **({'to': to} if to else {}))}
        mine = {'pid': os.getpid(), 'on': self.on, 'host': self.tunnel.host, 'good': self.tunnel.good, 'joined': self.push, 'at': self.pushed, 'waiting': bool(self.say)}
        for n, d in (('page.json', page), ('guard.json', mine)):
            if self.told.get(n) != d: disk.store(self.at(n), d); self.told[n] = d

    def loop(self):
        self.tell(); threading.Thread(target=self.side, daemon=True).start(); threading.Thread(target=self.news, daemon=True).start(); beat = 0
        while not self.done:
            try:
                self.read()
                if not self.alive():
                    if self.trial: self.verdict()                     # 新版的转发一直起不来，也要走到退回这一步
                    self.raise_relay(); beat = 0; time.sleep(TICK); continue
                if time.monotonic() - beat > (BEAT if self.on or self.conf.get('how') != 'route' else 1): beat = time.monotonic(); self.beat()
                if self.trial: self.verdict()
                else: self.switch()
                self.tell()
            except Exception as e: self.note('看护出错：%s %s' % (type(e).__name__, e if isinstance(e, OSError) else ''))
            time.sleep(TICK)
        self.unhook()
        if os.path.exists(self.at('stopped')):
            with self.busy: self.stop_links()
            self.kill_relay(); disk.drop(self.at('guard.json')); self.note('已停止')


def main(dir, fd=None):
    os.umask(0o077); held = os.fdopen(int(fd), 'a') if fd else disk.lock(os.path.join(dir, 'run/guard.lock'), True); os.set_inheritable(held.fileno(), False)
    if not fd and os.path.exists(os.path.join(dir, 'run/stopped')): return
    if not fd: disk.recover(dir)                                       # 带着锁进来的，数过了
    if os.path.realpath(os.path.join(dir, 'now')) != ROOT:             # 等锁的时候版本换过了
        os.set_inheritable(held.fileno(), True); os.execv(sys.executable, [sys.executable, '-I', '-B', os.path.join(dir, 'now/app/guard.py'), dir, str(held.fileno())])
    g = Guard(dir, held.fileno())
    def end(*_): g.done = True
    for s in (signal.SIGTERM, signal.SIGINT): signal.signal(s, end)
    signal.signal(signal.SIGHUP, signal.SIG_IGN); g.loop()


if __name__ == '__main__': sys.exit(check() if sys.argv[1:] == ['--check'] else main(*sys.argv[1:3]))
