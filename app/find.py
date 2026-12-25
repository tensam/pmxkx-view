"""找出客户端平时连哪个服务器，和脚本里写着这个地址的行。

改脚本的规矩：只改认得准、平时在用的那一份，只动地址那几个字；拿不准的一律不动，告诉用户。
改之前先记下要改什么、存好备份，再写一份新的整个换上：停在哪一步，原来的内容都在。
"""
import errno, hashlib, ipaddress, os, pwd, re, shutil, socket, stat, struct, subprocess, time

PORTS = (5678, 5000, 6000)
CLIENTS = {'tt++', 'tintin++', 'tintin', 'wintin++', 'telnet', 'mudlet', 'mudlet.bin', 'kbtin', 'tf', 'tf5', 'blightmud', 'mmc', 'gnome-mud', 'potato', 'axmud'}
# #session {名字} {地址} {端口}，花括号可有可无，也可以写在别名里面
LINE = re.compile(rb'#ses(?:s(?:i(?:o(?:n)?)?)?)?[ \t]+(?:\{[^{}\n]*\}|[^\s{}]+)[ \t]+\{?[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}?[ \t:]*\{?[ \t]*(\d{4})(?!\d)', re.I)
# addworld 名字 地址 端口
WORLD = re.compile(rb'\baddworld[ \t]+(?:\{[^{}\n]*\}|[^\s{}]+)[ \t]+\{?[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}?[ \t]+\{?[ \t]*(\d{4})(?!\d)', re.I)
# 存成数据的：{host}{地址} 和同一层括号里的 {port}{端口}，先后不限，可以隔行
HOST = re.compile(rb'\{(?:host|ip|addr|address|server)\}[ \t]*\{[ \t]*([A-Za-z0-9.\-]+)[ \t]*\}', re.I)
PORT = re.compile(rb'\{port\}[ \t]*\{[ \t]*(\d{4})[ \t]*\}', re.I)
READ = re.compile(rb'(?:^|[;{\n])[ \t]*#r(?:e(?:ad?)?)?[ \t]+(?:\{([^{}\n]+)\}|([^\s;{}]+))', re.I)
KINDS = {'', '.tin', '.tt', '.tintin', '.tt++', '.txt', '.cfg', '.conf', '.config', '.ini', '.mud', '.dat', '.set', '.world', '.map'}
# 看名字就像备份、编辑器历史的
OLD = re.compile(r'~|^#.*#$|^\.#|\.(bak|bk|old|orig|sav|save|swp|swo|tmp|temp|rej|dpkg-\w+|pmxkx-\w+)\b|(^|[^a-z])(bak|backups?|old|orig|copy|history|trash|archives?|recycle)([^a-z]|$)|备份|副本|拷贝|复件|复制|历史|旧|回收站|\(\d+\)(\.\w+)?$|20\d\d[-_.]?[01]\d[-_.]?[0-3]\d', re.I)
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


def plain(d):
    """GB 编码的汉字，后一半可能正好是花括号：换成一样长的 x 再找，位置不变。"""
    try: d.decode(); return d
    except UnicodeDecodeError: return re.sub(rb'[\x81-\xfe][\x40-\x7e\x80-\xfe]', b'xx', d)


def spots(d):
    """→ [(地址的起止, 端口的起止)]，按先后排。注释掉的、本机的不算。"""
    out = []; d = plain(d)
    def add(h, g):
        a = d[h[0]:h[1]]; line = d[d.rfind(b'\n', 0, h[0]) + 1:h[0]]
        if b'.' in a and not local(a.decode()) and int(d[g[0]:g[1]]) in PORTS and not re.match(rb'\s*#no(p|\b)', line, re.I): out.append((h, g))
    for r in (LINE, WORLD):
        for m in r.finditer(d): add(m.span(1), m.span(2))
    for m in HOST.finditer(d):
        a, z = block(d, m.start()); near = [x for x in PORT.finditer(d, a, z) if block(d, x.start()) == (a, z)]
        if near: add(m.span(1), near[0].span(1))
    return sorted(set(out))


def lines(p):
    """→ 这个文件里写着游戏地址的 [(文件, 行号, 地址, 端口)]"""
    try:
        st = os.stat(p)
        if not stat.S_ISREG(st.st_mode) or not 12 < st.st_size < 4 << 20: return []
        with open(p, 'rb') as h: d = h.read()
    except OSError: return []
    if b'\0' in d or not re.search(rb'#ses|addworld|\{port\}', d, re.I): return []
    return [(p, d.count(b'\n', 0, h[0]) + 1, d[h[0]:h[1]].decode(), int(d[g[0]:g[1]])) for h, g in spots(d)]


CUT = []            # 上一次找，没看完就停在了哪儿


def scripts(tops, most=100000, secs=15, more=()):
    """→ [(文件, 行号, 地址, 端口)]，按文件排。more：不管在哪、叫什么名字都要看的，就是正在用的那几个。"""
    CUT.clear(); end, n, seen = time.monotonic() + secs, 0, set(more); out = [r for p in seen for r in lines(p)]
    for top in tops:
        for at, ds, fs in os.walk(top):
            ds[:] = [d for d in ds if not d.startswith('.') and d not in SKIP and at.count('/') - top.count('/') < 6]
            for f in fs:
                n += 1
                if n > most or time.monotonic() > end: CUT.append(at); return sorted(out)
                p = os.path.realpath(os.path.join(at, f))
                if p in seen or '.pmxkx-' in f or os.path.splitext(f)[1].lower() not in KINDS: continue
                seen.add(p); out += lines(p)
    return sorted(out)


def argv(pid):
    """→ (参数们, 当前文件夹, 把参数和 #read 里写的路径变成真路径)"""
    with open('/proc/%s/cmdline' % pid, 'rb') as f: a = [os.fsdecode(x) for x in f.read().split(b'\0')]
    at = os.path.realpath('/proc/%s/cwd' % pid); return a, at, lambda t, base: os.path.join(base, os.path.expanduser(t))


def open_now():
    """→ [argv 的结果]，每个正开着的客户端一份。"""
    out = []
    for pid in filter(str.isdigit, os.listdir('/proc')):
        try:
            with open('/proc/%s/comm' % pid) as f: name = f.read().strip().lower()
            if name in CLIENTS: out.append(argv(pid))
        except OSError: continue
    return out


def used():
    """正开着的客户端读进去的脚本：命令行里写着的，和它们用 #read 再读的。→ {真路径}"""
    out = set()
    for args, at, real in open_now():
        todo = [(x, at) for x in args[1:] if x and not x.startswith('-')]
        while todo and len(out) < 500:
            t, base = todo.pop(); p = os.path.realpath(real(t, base))
            try:
                if p in out or not os.path.isfile(p) or os.path.getsize(p) > 4 << 20: continue
                with open(p, 'rb') as f: d = f.read()
            except (OSError, ValueError): continue
            out.add(p)
            for m in READ.finditer(d):
                t = m.group(1) or m.group(2)
                for code in ('utf-8', 'gb18030'):
                    try: t = t.decode(code).strip(); break
                    except UnicodeDecodeError: continue
                if isinstance(t, str): todo += [(t, b) for b in dict.fromkeys((at, os.path.dirname(p)))]
    return out


def stuck(p):
    """这个文件为什么不能动；能动就是空的。"""
    st = os.stat(p)
    if not st.st_mode & 0o222: return '是只读的'
    if os.geteuid() not in (0, st.st_uid): return '是别的用户的'
    if st.st_nlink > 1: return '有别的文件和它连在一起'
    if not os.access(p, os.W_OK) or not os.access(os.path.dirname(p), os.W_OK): return '没有权限改'
    return ''


def like(d):
    """内容像不像脚本。带颜色码的是游戏记录；说明文字里顺带写着一行的也不算。"""
    if b'\x1b' in d: return False
    ls = [l.strip() for l in d.split(b'\n') if l.strip()]
    return 2 * sum(bool(re.match(rb'[#{}/*%$&.;]|addworld\b', l, re.I)) or l.endswith((b'}', b'{', b';')) for l in ls) >= len(ls)


def sort_out(rows, now, dirs, tops=()):
    """哪几个文件能改。now 是 used()，dirs 是客户端的当前文件夹。→ (能改的行, [(文件, 为什么不动)])"""
    names, why, good = {}, {}, []
    near = lambda p: any(p.startswith(d.rstrip(os.sep) + os.sep) for d in dirs | {os.path.dirname(x) for x in now})
    files = list(dict.fromkeys(r[0] for r in rows)); data = {}
    for p in files:
        try:
            why[p] = stuck(p)
            with open(p, 'rb') as f: data[p] = f.read()
        except OSError: why[p] = '打不开'; continue
        if p in now: continue
        top = max((t for t in tops if p.startswith(t.rstrip(os.sep) + os.sep)), key=len, default='')
        if any(OLD.search(x) for x in p[len(top):].split(os.sep)): why[p] = '看名字像备份'
        elif os.path.splitext(p)[1].lower() not in KINDS or not like(data[p]): why[p] = '看着不像脚本'
        elif not why[p]: names.setdefault(os.path.basename(p).lower(), []).append(p); names.setdefault(digest(data[p]), []).append(p)
    for p in files:
        if why[p]: continue
        if p in now: good.append(p); continue
        twins = {x for n in (os.path.basename(p).lower(), digest(data[p])) for x in names[n]} - {p}; twin = any(os.path.basename(x).lower() == os.path.basename(p).lower() or data.get(x) == data[p] for x in now)
        if twin: why[p] = '正在用的是另外一份'
        elif (now or dirs) and not near(p): why[p] = '现在开着的 TinTin++ 没有用到它'
        elif CUT and not near(p): why[p] = '文件太多，没能全部看完，不敢说只有这一份'
        elif twins and not (near(p) and not any(map(near, twins))): why[p] = '有好几份差不多的，分不清平时用哪一份'
        else: good.append(p)
    return [r for r in rows if r[0] in good], [(p, why[p]) for p in files if why[p]]


def digest(d): return hashlib.sha256(d).hexdigest()


def slurp(p):
    with open(p, 'rb') as f: return f.read()


def twin(p, to):
    """照原样抄一份，权限、主人、时间都一样。"""
    shutil.copy2(p, to); st = os.stat(p)
    if os.geteuid() == 0: os.chown(to, st.st_uid, st.st_gid); os.chmod(to, stat.S_IMODE(st.st_mode))


def swap(p, was, now, like=None):
    """was 还是原样时，整个换成 now。先写在旁边、落了盘、读回来核对，再换名：中途停下，p 还是完整的原样。"""
    t = p + '.pmxkx-new'
    try:
        twin(p, t)
        with open(t, 'r+b') as f: f.write(now); f.truncate(); f.flush(); os.fsync(f.fileno())
        if like: shutil.copystat(like, t)
        if slurp(t) != now or slurp(p) != was: raise OSError('刚才又变了')
        os.replace(t, p); settle(os.path.dirname(p))
    finally:
        try: os.remove(t)
        except OSError: pass


def settle(d):
    """换名这件事也落盘。"""
    try:
        f = os.open(d, os.O_RDONLY)
        try: os.fsync(f)
        finally: os.close(f)
    except OSError: pass


def keep(p, was):
    """存一份备份，名字不和已有的撞。→ 备份的文件名"""
    for n in [''] + list(range(2, 100)):
        b = '%s%s%s' % (p, BAK, n)
        if os.path.exists(b):
            if slurp(b) == was: return b
            continue
        t = p + '.pmxkx-new'
        try:
            twin(p, t)
            with open(t, 'r+b') as f: os.fsync(f.fileno())
            if slurp(t) != was: raise OSError('刚才又变了')
            os.replace(t, b); settle(os.path.dirname(p)); return b
        finally:
            try: os.remove(t)
            except OSError: pass
    raise OSError('备份太多')


def row(d, a, b):
    """a 到 b 所在的那几行"""
    z = d.find(b'\n', b); return d[d.rfind(b'\n', 0, a) + 1:len(d) if z < 0 else z]


def change(found, ports, save=lambda log: None):
    """把脚本里的游戏地址换成本机，只换 found 里列着的那几处。ports：(地址, 端口) → 本机端口。
    save：动每个文件之前先把记录存好。→ (记录, [(没改成的文件, 为什么)])。记录只记地址那一小段，同一行里的密码不记。"""
    out, bad = [], []
    for p in sorted({x[0] for x in found}):
        try:
            why = stuck(p)
            if why: bad.append((p, why)); continue
            was = slurp(p); now, log, todo = was, [], {tuple(x[1:]) for x in found if x[0] == p}
            for h, g in reversed(spots(was)):
                a = (was[h[0]:h[1]].decode(), int(was[g[0]:g[1]])); to = ports.get(a)
                if not to or (was.count(b'\n', 0, h[0]) + 1,) + a not in todo: continue
                to = str(to).encode()
                if 0 <= g[0] - h[1] < 40 and b'\n' not in was[h[1]:g[0]]: cuts = [(h[0], g[1], b'127.0.0.1' + was[h[1]:g[0]] + to)]
                else: cuts = [(h[0], h[1], b'127.0.0.1'), (g[0], g[1], to)]
                for a, b, new in sorted(cuts, reverse=True):
                    l = was.rfind(b'{', 0, was.rfind(b'{', 0, a)) if len(cuts) > 1 else a      # 分开写的连同前面的 {host}{ 一起记，还原时认得出
                    now = now[:a] + new + now[b:]
                    if was[a:b] != new: log.append([was[l:b].hex(), (was[l:a] + new).hex(), l])
            if now == was: continue
            more = [sum((len(y[1]) - len(y[0])) // 2 for y in log if y[2] < x[2]) for x in log]
            for x in log: x.append(len(re.findall(re.escape(bytes.fromhex(x[1])) + rb'(?!\d)', was)))      # 本来就写着本机的有几处
            for x, m in zip(log, more): x[2] = digest(row(now, x[2] + m, x[2] + m + len(x[1]) // 2))      # 改完以后那一行的校验值：还原时先认行
            bak = keep(p, was); out.append({'file': p, 'after': digest(now), 'before': digest(was), 'bak': bak, 'bits': log}); save(out)
            try: swap(p, was, now)
            except OSError:
                if slurp(p) == was: out.pop(); os.remove(bak); save(out)
                raise
        except OSError as e: bad.append((p, '磁盘满了' if e.errno == errno.ENOSPC else '写不进去'))
    return out, bad


def undo(now, bits):
    """只把改过的那几处换回来。→ (内容, 有几处没换成)。认不准是哪一处的不换。"""
    miss, left, cuts, used = 0, [], [], set()
    where = lambda new: [m.start() for m in re.finditer(re.escape(new) + rb'(?!\d)', now)]
    for x in bits:
        old, new = bytes.fromhex(x[0]), bytes.fromhex(x[1])
        same = [i for i in where(new) if i not in used and len(x) > 2 and digest(row(now, i, i + len(new))) == x[2]]
        if same: used.add(same[-1]); cuts.append((same[-1], old, new))      # 记的时候是从后往前的
        else: left.append((old, new))
    for new, own in {bytes.fromhex(x[1]): (x[3:] or [0])[0] for x in bits}.items():      # 那一行后来改过：剩下的处数正好对得上才换
        olds = [o for o, n in left if n == new]; at = [i for i in reversed(where(new)) if i not in used]
        if len(at) == len(olds) and not own: cuts += [(i, o, new) for i, o in zip(at, olds)]
        elif olds and (at or any(o not in now for o in olds)) or len(at) > own: miss += max(len(at) - own, len(olds))      # 用户自己又加了几处，也要说一声
    for i, old, new in sorted(cuts, reverse=True): now = now[:i] + old + now[i + len(new):]
    return now, miss


def restore(log):
    """→ [(文件, 结果)]。没再动过就整份还原；动过就只把那几处改回来；对不上的不硬改，留着备份。"""
    out = []
    for x in log:
        p, bak = x['file'], x.get('bak') or x['file'] + BAK
        try:
            now, old = slurp(p), os.path.exists(bak) and slurp(bak); whole = old is not False and digest(old) == x['before']
            if digest(now) == x['before']: miss = 0
            elif digest(now) == x['after'] and whole: swap(p, now, old, bak); miss = 0
            else:
                new, miss = undo(now, x.get('bits') or []); lines = new.split(b'\n')
                for a, b in x.get('lines') or []:                  # 202612250600 及以前装的，记的是整行
                    a, b = bytes.fromhex(a), bytes.fromhex(b)
                    if lines.count(b) == 1 or b in lines and a not in lines: lines[lines.index(b)] = a
                    elif a not in lines: miss += 1
                new = b'\n'.join(lines)
                if new != now: swap(p, now, new)
            if not miss and whole: os.remove(bak)
            if os.path.exists(p + '.pmxkx-new'): os.remove(p + '.pmxkx-new')      # 换到一半断过电，留下的半成品
            out.append((p, 'part' if miss else 'ok'))
        except OSError: out.append((p, 'stuck' if os.path.exists(p) else 'gone'))
    return out
