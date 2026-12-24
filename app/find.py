"""找出客户端平时连哪个服务器，和脚本里写着这个地址的行。只读；改脚本要用户先答应，改前备份，能还原。"""
import hashlib, ipaddress, os, re, shutil, socket, stat, struct, time

PORTS = (5678, 5000, 6000)
CLIENTS = {'tt++', 'tintin++', 'tintin', 'wintin++', 'telnet', 'mudlet', 'mudlet.bin', 'kbtin', 'tf', 'tf5', 'blightmud', 'mmc', 'gnome-mud', 'potato', 'axmud'}
# #session {名字} {地址} {端口}，花括号可有可无，也可以写在别名里面
LINE = re.compile(rb'#ses(?:s(?:i(?:o(?:n)?)?)?)?[ \t]+(?:\{[^{}\n]*\}|[^\s{}]+)[ \t]+\{?[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}?[ \t:]*\{?[ \t]*(\d{4})(?!\d)', re.I)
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
                if b'#ses' not in d.lower() or b'\0' in d: continue
                for i, l in enumerate(d.split(b'\n'), 1):
                    if re.match(rb'\s*#no(p|\b)', l, re.I): continue
                    for m in LINE.finditer(l):
                        if int(m.group(2)) in PORTS and not local(m.group(1).decode()) and b'.' in m.group(1): out.append((p, i, m.group(1).decode(), int(m.group(2))))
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
    """把脚本里的游戏地址换成本机。ports：(地址, 端口) → 本机端口。→ 记录，还原要用。"""
    out = []
    for p in sorted({x[0] for x in found}):
        with open(p, 'rb') as f: was = f.read()
        lines, log = was.split(b'\n'), []
        for i in sorted({x[1] for x in found if x[0] == p}):
            old = lines[i - 1]
            def new(m):
                to = ports.get((m.group(1).decode(), int(m.group(2))))
                if not to: return m.group(0)
                a, b, c, d, z = m.start(1) - m.start(), m.end(1) - m.start(), m.start(2) - m.start(), m.end(2) - m.start(), m.group(0)
                return z[:a] + b'127.0.0.1' + z[b:c] + str(to).encode() + z[d:]
            lines[i - 1] = LINE.sub(new, old)
            if lines[i - 1] != old: log.append([old.hex(), lines[i - 1].hex()])
        if not log: continue
        bak = p + BAK
        if not os.path.exists(bak): shutil.copy2(p, bak)
        now = b'\n'.join(lines); write(p, now, bak); out.append({'file': p, 'after': digest(now), 'before': digest(was), 'lines': log})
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
            lines, miss = now.split(b'\n'), 0
            for old, new in x['lines']:
                old, new = bytes.fromhex(old), bytes.fromhex(new)
                if new in lines: lines[lines.index(new)] = old
                elif old not in lines: miss += 1
            write(p, b'\n'.join(lines), p)
            if not miss and os.path.exists(bak): os.remove(bak)
            out.append((p, 'ok' if not miss else 'part'))
        except OSError: out.append((p, 'gone'))
    return out
