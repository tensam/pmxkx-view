"""看画面的网址：用 Cloudflare 的临时网址（不登录、不要账号），从这台机器往外连，家里、手机上都能打开。

它只通到只读的画面网页。程序从 Cloudflare 官方下载，版本和校验值写死在这里，对不上就不用。
用一份空设置启动，不读、不改机器上已有的 cloudflared 设置。独立进程：看护重启、升级都不影响它，网址不变。
"""
import hashlib, io, json, os, platform, pwd, re, signal, socket, subprocess, tarfile, time, urllib.error, urllib.request

import disk, ticket

VER = '2026.12.2'
SUMS = {'amd64': 'a260a36f2ca67f64f71c8cdfda0e1c7a5c8bc32c6da0bb186f4a3e4481a11ac9', 'arm64': '4965447dd47f3a30d3a98cc6b2f17e3bdacf2576d7a987a934b38986397caa33'}
FROM = ('https://pkg.cloudflare.com/cloudflared/pool/main/c/cloudflared/cloudflared_%s_%s.deb' % (VER, '%s'), 'https://github.com/cloudflare/cloudflared/releases/download/%s/cloudflared-linux-%s.deb' % (VER, '%s'))
ARCH = {'x86_64': 'amd64', 'amd64': 'amd64', 'aarch64': 'arm64', 'arm64': 'arm64'}
EMPTY = {'PATH': '/usr/bin:/bin', 'HOME': '/nonexistent', 'NO_AUTOUPDATE': 'true'}


class Bad(Exception): pass


def folder(dir): p = os.path.join(dir, 'bin'); os.makedirs(p, exist_ok=True); os.chmod(p, 0o755)
def arch(): return ARCH.get(platform.machine())
def program(dir): a = arch(); return a and os.path.join(dir, 'bin', 'cloudflared-' + SUMS[a][:8])


def grab(url, most, total, slow=40000, tick=None):
    """下载到内存。有总时限，太慢也算失败，不会一直挂着。"""
    if not re.match(r'https://|http://127\.0\.0\.1[:/]', url): raise Bad('网址不对')
    out, t = bytearray(), time.monotonic()
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'pmxkx-view'}), timeout=15) as r:
        full = int(r.headers.get('Content-Length') or 0)
        while True:
            d = r.read(65536)
            if not d: break
            out += d; past = time.monotonic() - t
            if len(out) > most: raise Bad('太大')
            if past > total or past > 30 and len(out) / past < slow: raise Bad('太慢')
            if tick and full: tick(len(out) * 100 // full)
    if full and len(out) != full: raise Bad('没下完')
    return bytes(out)


def unpack(deb):
    """deb 就是个 ar 包，里面 data.tar.gz 里有程序。"""
    if deb[:8] != b'!<arch>\n': raise Bad('不是安装包')
    i = 8
    while i + 60 <= len(deb):
        name, n = deb[i:i + 16].decode('ascii', 'replace').strip().rstrip('/'), int(deb[i + 48:i + 58]); i += 60
        if name == 'data.tar.gz':
            with tarfile.open(fileobj=io.BytesIO(deb[i:i + n])) as t:
                for m in t:
                    if m.isfile() and m.name.lstrip('./') == 'usr/bin/cloudflared': return t.extractfile(m).read()
        i += n + n % 2
    raise Bad('包里没有程序')


def by_hand():
    """下载不了时自己放进来的办法。"""
    return '也可以自己放进来：在别的电脑上打开下面这个官方地址，把下载到的文件传到这台服务器，再输入 pmxkx-view link 文件名 。\n\n  %s' % (FROM[0] % arch()) if arch() else ''


def keep(dir, d):
    """核对官方校验值，对得上才放好。→ None 好了；否则是原因。"""
    if hashlib.sha256(d).hexdigest() != SUMS[arch()]: return '内容和官方校验值对不上，没有用它'
    p = program(dir); b = unpack(d); folder(dir)
    with open(p + '.new', 'wb') as f: f.write(b); f.flush(); os.fsync(f.fileno())
    os.chmod(p + '.new', 0o755); os.replace(p + '.new', p)


def load(dir, path):
    """用一个已经下载好的文件。"""
    if not arch(): return '这种机器没有现成的程序'
    try:
        with open(path, 'rb') as f: return keep(dir, f.read(60 << 20))
    except (OSError, ValueError, Bad, tarfile.TarError): return '这个文件读不了'


def fetch(dir, sources=None, tick=None):
    """没有就下载。→ None 好了；否则是原因。"""
    a = arch(); p = program(dir)
    if not a: return '这种机器没有现成的程序'
    if os.path.exists(p): return None
    why = '下载不了'
    for u in sources or FROM:
        try:
            bad = keep(dir, grab(u.replace('%s', a), 60 << 20, 420, tick=tick))
            if not bad: return None
            why = '下载到的' + bad
        except (OSError, ValueError, Bad, tarfile.TarError) as e: why = '下载不了（%s）' % (str(e) if isinstance(e, Bad) else type(e).__name__)
    return why


def named(host):
    """新网址的名字要几十秒才生效，太早去查，沿路都会记住“没有这个名字”，之后一分钟都打不开。
    所以不走平常的查法，直接问管这个域名的服务器。→ True 有了；False 还没有；None 问不到。"""
    q = os.urandom(2) + b'\0\0\0\1\0\0\0\0\0\0' + b''.join(bytes([len(x)]) + x.encode() for x in host.split('.')) + b'\0\0\1\0\1'
    for n in ('kevin.ns.cloudflare.com', 'marjory.ns.cloudflare.com'):
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.settimeout(3); s.connect((n, 53)); s.send(q); d = s.recv(2000)
            if d[:2] == q[:2] and len(d) > 12 and d[2] & 4 and d[3] & 15 in (0, 3): return d[3] & 15 == 0 and d[6:8] != b'\0\0'
        except OSError: pass
        finally: s.close()
    return None


def born(pid):
    """进程的启动时刻；没有这个进程、或已经死了，返回 None。号码会被别的程序重用，所以要两样都对。"""
    try:
        with open('/proc/%d/stat' % pid) as f: x = f.read().rsplit(')', 1)[1].split()
        return None if x[0] in 'ZX' else x[19]
    except (OSError, IndexError, TypeError): return None


def reap(pid):
    """自己起的进程死了要收一下，不然一直占着号。"""
    try: os.waitpid(pid, os.WNOHANG)
    except (OSError, TypeError): pass


def as_nobody():
    if os.geteuid(): return
    try: u = pwd.getpwnam('nobody'); u, g = u.pw_uid, u.pw_gid
    except KeyError: u = g = 65534
    os.setgroups([]); os.setgid(g); os.setuid(u)


class Tunnel:
    """看护每隔几秒调一次 step()。host 是现在的网址，good 是通不通。"""

    NAME = 'tunnel'

    def __init__(self, dir, note, clock=time.monotonic):
        self.dir, self.note, self.clock, self.at = dir, note, clock, os.path.join(dir, 'run/%s.json' % self.NAME)
        self.d = disk.load(self.at, {}); self.host = self.d.get('host') if self.alive() else None
        self.out = os.path.join(dir, 'run/%s.out' % self.NAME)
        self.good, self.next, self.wait, self.sick, self.started, self.tested = bool(self.host), 0, 30, None, clock(), 0

    def why(self):
        """它自己说的最后一条错误，记进日志好查。里面的网址去掉。"""
        try:
            with open(self.out, 'rb') as f: f.seek(max(0, os.path.getsize(self.out) - 20000)); t = f.read().decode('utf-8', 'replace')
        except OSError: return ''
        t = [x for x in t.splitlines() if re.search(r' (ERR|FTL) |failed|error', x) and 'was empty' not in x]
        return '：' + re.sub(r'^\S+Z ', '', re.sub(r'[a-z0-9-]+\.trycloudflare\.com', '（网址）', t[-1]))[:200] if t else ''

    def alive(self): reap(self.d.get('pid')); return bool(self.d.get('pid')) and born(self.d['pid']) == self.d.get('born')

    def ask(self, path):
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:%d%s' % (self.d['metrics'], path), timeout=3) as r: return json.loads(r.read(4096).decode())

    def args(self, port): return ['--url', 'http://127.0.0.1:%d' % port], {}

    def open(self, port, program=None):
        """起一个新的。等它给出网址是后面 step 的事。"""
        self.close(); s = socket.socket(); s.bind(('127.0.0.1', 0)); m = s.getsockname()[1]; s.close(); none = os.path.join(self.dir, 'bin/none.yml')
        folder(self.dir); open(none, 'w').close(); os.chmod(none, 0o644); more, env = self.args(port)
        try: out = os.open(self.out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_APPEND, 0o600)
        except OSError: out = subprocess.DEVNULL
        try: p = subprocess.Popen([program or globals()['program'](self.dir), 'tunnel', '--config', none, '--no-autoupdate', '--metrics', '127.0.0.1:%d' % m] + more, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=out, env=dict(EMPTY, **env), cwd='/', start_new_session=True, preexec_fn=as_nobody)
        except (OSError, subprocess.SubprocessError, TypeError) as e: self.note('网址程序起不来：%s' % type(e).__name__); return False
        finally: out >= 0 and os.close(out)
        self.d = {'pid': p.pid, 'born': born(p.pid), 'metrics': m, 'port': port}; disk.store(self.at, self.d); self.host, self.good, self.sick, self.started = None, False, None, self.clock(); return True

    def close(self):
        if self.alive():
            for sig in (signal.SIGTERM, signal.SIGKILL):
                try: os.kill(self.d['pid'], sig)
                except OSError: break
                for _ in range(30):
                    if not self.alive(): break
                    time.sleep(.1)
                if not self.alive(): break
        self.d, self.host, self.good = {}, None, False; disk.drop(self.at)

    def step(self, port):
        """返回 True 表示网址变了。断了自动重开，越试越慢，免得被对方当成捣乱。"""
        now, was = self.clock(), self.host
        if not self.alive() or self.d.get('port') != port:
            if self.d.get('pid'): self.note('网址断了，重新开一个' + self.why()); self.close()
            if now >= self.next: self.next = now + self.wait; self.wait = min(600, self.wait * 2); self.open(port)
            return self.host != was
        try: os.path.getsize(self.out) > 1 << 20 and os.truncate(self.out, 0)
        except OSError: pass
        try: ready = self.ask('/ready').get('readyConnections', 0) > 0
        except (OSError, ValueError): ready = False
        if not self.host and now - self.started < 200:
            try: h = self.ask('/quicktunnel').get('hostname') or ''
            except (OSError, ValueError): h = ''
            if ready and re.match(r'[a-z0-9-]+\.trycloudflare\.com\Z', h):
                known = named(h)
                if known or known is None and now - self.started > 75: self.host = self.d['host'] = h; disk.store(self.at, self.d); self.tested = now + 5
        if ready and self.host:
            if now > self.tested: self.tested = now + 300; ready = self.outside() is not False
        if ready and self.host:
            self.good, self.sick = True, None
            if now - self.started > 600: self.wait = 30; self.next = 0
        else:
            self.sick = self.sick or now; self.good = self.good and now - self.sick < 15
            if now - self.sick > (200 if not self.host else 180) and now >= self.next: self.note('网址一直不通，换一个' + self.why()); self.next = now + self.wait; self.wait = min(600, self.wait * 2); self.open(port)
        return self.host != was

    def outside(self):
        """从外面绕一圈打开自己的网址。False：确定不通；None：说不准（多半是本机查不到名字）。"""
        try:
            with urllib.request.urlopen(urllib.request.Request('https://%s/login' % self.host, headers={'User-Agent': 'pmxkx-view'}), timeout=15) as r: return r.status == 200
        except urllib.error.HTTPError as e: return False if e.code in (502, 530, 404) else None
        except (OSError, ValueError): return None


class Fixed(Tunnel):
    """固定网址：开通码里那条隧道，网址不变，只通到过滤后的那个口。断了一直重试；坏久了由看护先开临时网址顶着。"""
    NAME = 'fixed'

    def __init__(self, dir, note, clock=time.monotonic): Tunnel.__init__(self, dir, note, clock); self.key, self.good, self.since = None, False, None

    def args(self, port): return ['run', '--url', 'http://127.0.0.1:%d' % port, self.key['tunnel']], {'TUNNEL_CRED_CONTENTS': ticket.creds(self.key)}      # 凭据不进命令行，别的用户用 ps 看不到

    def start(self, port):
        self.next = self.clock() + self.wait; self.wait = min(3600, self.wait * 2); was = self.sick, self.d.get('proven')
        if self.open(port): self.d.update(tag=ticket.tag(self.key), proven=was[1]); disk.store(self.at, self.d); self.tested = 0
        self.sick = was[0]                                         # 重开不算好了，坏了多久接着数

    def step(self, port, key):
        """返回 True 表示通不通变了。"""
        now, was = self.clock(), self.good
        if self.key != key: self.key, self.next, self.wait = key, 0, 30
        self.host = key['host']; self.sick = self.sick if self.good else self.sick or now
        if not self.alive() or self.d.get('port') != port or self.d.get('tag') != ticket.tag(key):
            self.good, self.sick, self.since = False, self.sick or now, None
            if self.d.get('pid'): self.note('固定网址断了，重新连' + self.why()); proven = self.d.get('proven') and self.d.get('tag') == ticket.tag(key); self.close(); self.d = {'proven': proven}
            if now >= self.next: self.start(port)
            self.host = key['host']; return self.good != was
        try: os.path.getsize(self.out) > 1 << 20 and os.truncate(self.out, 0)
        except OSError: pass
        try: ready = self.ask('/ready').get('readyConnections', 0) > 0
        except (OSError, ValueError): ready = False
        if ready and now > self.tested: self.seen = self.outside(); self.tested = now + (300 if self.seen is not False else 15)
        if ready and self.tested and self.seen is not False:
            self.good, self.sick, self.since = True, None, self.since or now
            if not self.d.get('proven'): self.d['proven'] = True; disk.store(self.at, self.d)
            if now - self.since > 600: self.wait, self.next = 30, 0
        else:
            self.sick = self.sick or now; self.good = self.good and now - self.sick < 15; self.since = self.since if self.good else None
            if not self.good: self.tested = min(self.tested, now + 15)
            if now - self.sick > 180 and now - self.started > 180 and now >= self.next: self.note('固定网址一直不通，重新连' + self.why()); self.start(port)
        return self.good != was

    def lost(self): return not self.good and bool(self.sick) and self.clock() - self.sick > (180 if self.d.get('proven') else 90)
    def steady(self): return self.good and bool(self.since) and self.clock() - self.since > 60

    def outside(self):
        """从外面看一眼自己的角色名单。False：确定不通；None：说不准。"""
        try:
            with urllib.request.urlopen(urllib.request.Request('https://%s/roles' % self.host, headers={'User-Agent': 'pmxkx-view'}), timeout=15) as r: return isinstance(json.loads(r.read(65536).decode()).get('roles'), list)
        except urllib.error.HTTPError as e: return False if e.code in (502, 530, 404, 421) else None
        except (OSError, ValueError, AttributeError): return None
