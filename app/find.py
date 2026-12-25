"""找出客户端平时连哪个服务器，和脚本里写着这个地址的行。只读；改脚本要用户先答应，改前备份，能还原。"""
import hashlib, ipaddress, os, pwd, re, shutil, socket, stat, struct, subprocess, time

PORTS = (5678, 5000, 6000)
CLIENTS = {'tt++', 'tintin++', 'tintin', 'wintin++', 'telnet', 'mudlet', 'mudlet.bin', 'kbtin', 'tf', 'tf5', 'blightmud', 'mmc', 'gnome-mud', 'potato', 'axmud'}
# #session {名字} {地址} {端口}，花括号可有可无，也可以写在别名里面
LINE = re.compile(rb'#ses(?:s(?:i(?:o(?:n)?)?)?)?[ \t]+(?:\{[^{}\n]*\}|[^\s{}]+)[ \t]+\{?[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}?[ \t:]*\{?[ \t]*(\d{4})(?!\d)', re.I)
# addworld 名字 地址 端口
WORLD = re.compile(rb'\baddworld[ \t]+(?:\{[^{}\n]*\}|[^\s{}]+)[ \t]+\{?[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}?[ \t]+\{?[ \t]*(\d{4})(?!\d)', re.I)
# 存成数据的：{host}{地址} 和同一层括号里的 {port}{端口}，先后不限，可以隔行
HOST = re.compile(rb'\{(?:host|ip|addr|address|server)\}[ \t]*\{[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}', re.I)
PORT = re.compile(rb'\{port\}[ \t]*\{[ \t]*(\d{4})[ \t]*\}', re.I)
SKIP = {'node_modules', '__pycache__', 'proc', 'sys', 'site-packages', 'log', 'logs'}
BAK = '.pmxkx-bak'


def local(h):
    try: i = ipaddress.ip_address(h); return i.is_loopback or i.is_unspecified
    except ValueError: return h.lower() == 'localhost'


def address(t):
    """只收主机名或 IP。→ (地址, None) 或 (None, 原因)"""
    t = t.strip()
    try: ip = ipaddress.ip_address(t)
    except ValueError: ip = None
    if local(t): return None, '%s 是这台机器自己。要填的是你原来连的那个游戏服务器地址。' % t
    if ip or len(t) < 254 and re.match(r'(?:[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\Z', t): return t, None
    if re.match(r'[^:\s]+[: ]\d+\Z', t): return None, '只写地址，后面的数字不要写。'
    return None, '这个地址不对，要和客户端里原来填的一样。'


def running():
    """正开着的客户端：→ ({(IP, 端口)}, {它们的工作目录})"""
    socks, out, dirs = {}, set(), set()
    try:
        with open('/proc/net/tcp') as f:
            for l in list(f)[1:]:
                x = l.split(); ip, port = x[2].split(':')
                if x[3] == '01' and int(port, 16) in PORTS: socks[x[9]] = (socket.inet_ntoa(struct.pack('=I', int(ip, 16))), int(port, 16))
    except (OSError, ValueError): pass
    for pid in filter(str.isdigit, os.listdir('/proc')):
        try:
            with open('/proc/%s/comm' % pid) as f: name = f.read().strip().lower()
            if name not in CLIENTS: continue
            for fd in os.listdir('/proc/%s/fd' % pid):
                m = re.match(r'socket:\[(\d+)\]', os.readlink('/proc/%s/fd/%s' % (pid, fd))); to = m and socks.get(m.group(1))
                if to and not local(to[0]): out.add(to)
            dirs.add(os.path.realpath('/proc/%s/cwd' % pid))
        except OSError: continue
    return out, dirs - {'/'}


def direct():
    """还直接连着游戏、没经过小程序的客户端：→ [(在哪个窗口, 几个角色)]。只看，不碰它们。
    经过小程序的连接，另一头就在这台机器上，地址表里能找到反过来的那一条。"""
    mine, far = {}, set()
    try:
        with open('/proc/net/tcp') as f:
            for l in list(f)[1:]:
                x = l.split(); ip, port = x[2].split(':')
                if x[3] != '01': continue
                far.add(x[2])
                if int(port, 16) in PORTS and not local(socket.inet_ntoa(struct.pack('=I', int(ip, 16)))): mine[x[9]] = x[1]
    except (OSError, ValueError): return []
    out = {}
    for pid in filter(str.isdigit, os.listdir('/proc')):
        try:
            with open('/proc/%s/comm' % pid) as f:
                if f.read().strip().lower() not in CLIENTS: continue
            n = 0
            for fd in os.listdir('/proc/%s/fd' % pid):
                m = re.match(r'socket:\[(\d+)\]', os.readlink('/proc/%s/fd/%s' % (pid, fd))); n += bool(m and mine.get(m.group(1), None) not in far | {None})
            if n: w = window(pid); out[w] = out.get(w, 0) + n
        except OSError: continue
    return sorted(out.items())


def window(pid):
    """这个客户端开在哪个窗口，写成朋友回得去的样子。"""
    with open('/proc/%s/environ' % pid, 'rb') as f: e = dict(x.split('=', 1) for x in f.read().decode('utf-8', 'replace').split('\0') if '=' in x)
    uid = os.stat('/proc/' + pid).st_uid
    try: who = '' if uid == os.geteuid() else '用户 %s 的 ' % pwd.getpwuid(uid).pw_name
    except KeyError: who = ''
    clean = lambda t: re.sub(r'[^\w.@ -]', '', t)[:40]
    if e.get('TMUX'):
        try: s = clean(subprocess.run(['tmux', '-S', e['TMUX'].split(',')[0], 'display-message', '-p', '-t', e.get('TMUX_PANE', ''), '#S'], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=5).stdout.decode('utf-8', 'replace').strip())
        except (OSError, subprocess.SubprocessError): s = ''
        return who + ('tmux 窗口 %s（tmux attach -t %s 进去）' % (s, s if re.match(r'[\w.-]+\Z', s) else "'%s'" % s) if s else 'tmux 窗口（tmux attach 进去）')
    if e.get('STY'): s = clean(e['STY']); return who + 'screen 窗口 %s（screen -r %s 进去）' % (s.partition('.')[2] or s, s)
    return who + '平时开着 TinTin++ 的那个窗口'


def block(d, at, most=4000):
    """at 所在的那一层括号：→ (起, 止)"""
    a, n = at, 0
    while a > max(0, at - most):
        a -= 1
        if d[a:a + 1] == b'}': n += 1
        elif d[a:a + 1] == b'{':
            if not n: break
            n -= 1
    z, n = at, 0
    while z < min(len(d), at + most):
        if d[z:z + 1] == b'{': n += 1
        elif d[z:z + 1] == b'}':
            if not n: break
            n -= 1
        z += 1
    return a, z


def spots(d):
    """→ [(地址的起止, 端口的起止)]，按先后排。注释掉的、本机的不算。"""
    out = []
    def add(h, g):
        a = d[h[0]:h[1]]; line = d[d.rfind(b'\n', 0, h[0]) + 1:h[0]]
        if b'.' in a and not local(a.decode()) and int(d[g[0]:g[1]]) in PORTS and not re.match(rb'\s*#no(p|\b)', line, re.I): out.append((h, g))
    for r in (LINE, WORLD):
        for m in r.finditer(d): add(m.span(1), m.span(2))
    for m in HOST.finditer(d):
        a, z = block(d, m.start()); near = [x for x in PORT.finditer(d, a, z) if block(d, x.start()) == (a, z)]
        if near: add(m.span(1), near[0].span(1))
    return sorted(set(out))


def scripts(tops, most=30000, secs=6):
    """→ [(文件, 行号, 地址, 端口)]，按文件排。"""
    end, n, out, seen = time.monotonic() + secs, 0, [], set()
    for top in tops:
        for at, ds, fs in os.walk(top):
            ds[:] = [d for d in ds if not d.startswith('.') and d not in SKIP and at.count('/') - top.count('/') < 6]
            for f in fs:
                p = os.path.realpath(os.path.join(at, f)); n += 1
                if n > most or time.monotonic() > end: return sorted(out)
                if p in seen or f.endswith(BAK): continue
                seen.add(p)
                try:
                    st = os.stat(p)
                    if not stat.S_ISREG(st.st_mode) or not 12 < st.st_size < 4 << 20: continue
                    with open(p, 'rb') as h: d = h.read()
                except OSError: continue
                if b'\0' in d or not re.search(rb'#ses|addworld|\{port\}', d, re.I): continue
                for h, g in spots(d): out.append((p, d.count(b'\n', 0, h[0]) + 1, d[h[0]:h[1]].decode(), int(d[g[0]:g[1]])))
    return sorted(out)


def digest(d): return hashlib.sha256(d).hexdigest()


def write(p, d, like):
    """写在旁边再换名，权限和主人照旧。"""
    t = p + '.pmxkx-new'
    with open(t, 'wb') as f: f.write(d); f.flush(); os.fsync(f.fileno())
    shutil.copystat(like, t); st = os.stat(like)
    if os.geteuid() == 0: os.chown(t, st.st_uid, st.st_gid)
    os.replace(t, p)


def change(found, ports):
    """把脚本里的游戏地址换成本机。ports：(地址, 端口) → 本机端口。→ 记录，还原要用；只记地址那一小段，同一行里的密码不记。"""
    out = []
    for p in sorted({x[0] for x in found}):
        with open(p, 'rb') as f: was = f.read()
        now, log = was, []
        for h, g in reversed(spots(was)):
            to = ports.get((was[h[0]:h[1]].decode(), int(was[g[0]:g[1]])))
            if not to: continue
            to = str(to).encode()
            if 0 <= g[0] - h[1] < 40 and b'\n' not in was[h[1]:g[0]]: cuts = [(h[0], g[1], b'127.0.0.1' + was[h[1]:g[0]] + to)]
            else: cuts = [(h[0], h[1], b'127.0.0.1'), (g[0], g[1], to)]
            for a, b, new in sorted(cuts, reverse=True):
                l = was.rfind(b'{', 0, was.rfind(b'{', 0, a)) if len(cuts) > 1 else a      # 分开写的连同前面的 {host}{ 一起记，还原时认得出
                now = now[:a] + new + now[b:]
                if was[a:b] != new: log.append([was[l:b].hex(), (was[l:a] + new).hex()])
        if now == was: continue
        bak = p + BAK
        if not os.path.exists(bak): shutil.copy2(p, bak)
        write(p, now, bak); out.append({'file': p, 'after': digest(now), 'before': digest(was), 'bits': log})
    return out


def restore(log):
    """→ [(文件, 结果)]。没再动过就整份还原；动过就只把那几行改回来；对不上的不硬改，留着备份。"""
    out = []
    for x in log:
        p, bak = x['file'], x['file'] + BAK
        try:
            with open(p, 'rb') as f: now = f.read()
            if digest(now) == x['after'] and os.path.exists(bak):
                with open(bak, 'rb') as f: was = f.read()
                if digest(was) == x['before']: write(p, was, p); shutil.copystat(bak, p); os.remove(bak); out.append((p, 'ok')); continue
            miss = 0
            for old, new in reversed(x.get('bits') or []):         # 记的时候从后往前，还原从前往后
                old, new = bytes.fromhex(old), bytes.fromhex(new)
                if new in now: now = now.replace(new, old, 1)
                elif old not in now: miss += 1
            lines = now.split(b'\n')
            for old, new in x.get('lines') or []:                  # 202612250600 及以前装的，记的是整行
                old, new = bytes.fromhex(old), bytes.fromhex(new)
                if new in lines: lines[lines.index(new)] = old
                elif old not in lines: miss += 1
            write(p, b'\n'.join(lines), p)
            if not miss and os.path.exists(bak): os.remove(bak)
            out.append((p, 'ok' if not miss else 'part'))
        except OSError: out.append((p, 'gone'))
    return out
