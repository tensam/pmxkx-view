"""自动升级：看有没有新版（先问 pmxkx.com，那里的文件和公开库一样，后两个备用），核对签名和校验值，解到旁边，自检，等看护来换。

只认带签名的说明 latest.json：签名用的私钥只在作者电脑上，公钥（key.py）随第一次安装放进来。
库被人改掉也装不进来，最多是收不到新版。只收比现在新的版本，两次都站不住的版本不再装。
"""
import hashlib, io, json, os, re, shutil, subprocess, sys, tarfile

import disk, key
from tunnel import Bad, grab

SOURCES = ('https://pmxkx.com/get', 'https://raw.githubusercontent.com/tensam/pmxkx-view/main', 'https://cdn.jsdelivr.net/gh/tensam/pmxkx-view@main')
VERSION = re.compile(r'\d{12}-[0-9a-f]{8}\Z')
CORE = ('relay.py', 'tap.py', 'disk.py')         # 转发要用的；这几个没变就不用动游戏连接
when = lambda v: int(v[:12]) if VERSION.match(v or '') else 0


def signed(raw):
    """核对签名（RSA-3072，SHA-256，PKCS#1 v1.5）。自己把应有的整块拼出来比，不去解析对方给的。→ 说明的内容"""
    d = json.loads(raw.decode()); body = d['body'].encode(); n = key.N; size = (n.bit_length() + 7) // 8
    if not re.match('[0-9a-f]{%d}\\Z' % (size * 2), d['sig']): raise Bad('签名不对')
    tail = bytes.fromhex('3031300d060960864801650304020105000420') + hashlib.sha256(body).digest()
    if pow(int(d['sig'], 16), 65537, n) != int.from_bytes(b'\x00\x01' + b'\xff' * (size - len(tail) - 3) + b'\x00' + tail, 'big'): raise Bad('签名不对')
    b = json.loads(body.decode())
    if not VERSION.match(b['version']) or not re.match('[0-9a-f]{64}\\Z', b['sha256']) or not 0 < int(b['size']) < 40 << 20: raise Bad('说明写得不对')
    return b


def core(root):
    h = hashlib.sha256()
    for n in CORE:
        with open(os.path.join(root, 'app', n), 'rb') as f: h.update(f.read() + b'\0')
    return h.hexdigest()


def unpack(data, to):
    """只收普通文件和文件夹，名字不许跑出自己的文件夹。"""
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as t:
        total = 0
        for m in t:
            p = m.name.split('/'); total += m.size
            if m.isdir(): continue
            if not m.isfile() or p[0] != 'pmxkx-view' or len(p) < 2 or '..' in p or '' in p or total > 100 << 20: raise Bad('包里有不该有的东西')
            f = os.path.join(to, *p[1:]); os.makedirs(os.path.dirname(f), exist_ok=True)
            with open(f, 'wb') as o: o.write(t.extractfile(m).read())
            os.chmod(f, 0o755 if m.mode & 0o100 else 0o644)
    for at, _, _ in os.walk(to): os.chmod(at, 0o755)


def place(dir, src, ver):
    """把解好的一份放到 v/<版本>。"""
    to = os.path.join(dir, 'v', ver)
    if os.path.realpath(src) != to: shutil.rmtree(to, True); os.replace(src, to)
    os.sync(); return to


def selfcheck(root):
    """用新版自己的代码试装一遍每个模块。"""
    try: return subprocess.run([sys.executable, '-I', '-B', os.path.join(root, 'app/guard.py'), '--check'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60, cwd='/').returncode == 0
    except (OSError, subprocess.SubprocessError): return False


def look(dir, sources=None):
    """→ (结果, 版本)。结果：new 已经放好等着换；same 没有新的；bad 有，但不装；fail 没查成。"""
    now, why, urls = disk.now(dir), '连不上', sources or SOURCES; b = None
    for u in urls:
        try: b = signed(grab(u + '/latest.json', 20000, 60, 0)); break
        except Bad as e: why = str(e)
        except (OSError, ValueError, KeyError, TypeError): pass
    if not b: return 'fail', why
    v = b['version']; bad = disk.load(os.path.join(dir, 'run/bad.json'), {})
    if when(v) <= when(now): return 'same', now
    if bad.get(v, 0) >= 2: return 'bad', v
    tmp = os.path.join(dir, 'v/.new'); shutil.rmtree(tmp, True)
    if os.path.isdir(os.path.join(dir, 'v', v)) and selfcheck(os.path.join(dir, 'v', v)): return 'new', v       # 上次下好了还没换
    for x in [u] + [x for x in urls if x != u]:
        try: d = grab('%s/dist/pmxkx-view-%s.tar.gz' % (x, v), b['size'], 1800, 1000)
        except (OSError, ValueError, Bad): why = '没下载完'; continue
        if len(d) != b['size'] or hashlib.sha256(d).hexdigest() != b['sha256']: why = '内容和校验值对不上'; continue
        try:
            os.makedirs(tmp); unpack(d, tmp)
            with open(os.path.join(tmp, 'VERSION')) as f: ok = f.read().strip() == v
            if not ok or not selfcheck(tmp): raise Bad('自检没过')
            place(dir, tmp, v); return 'new', v
        except (OSError, ValueError, Bad, tarfile.TarError) as e:
            shutil.rmtree(tmp, True)
            if isinstance(e, OSError): return 'fail', '写不进磁盘'
            bad[v] = bad.get(v, 0) + 1; disk.store(os.path.join(dir, 'run/bad.json'), bad); return 'bad', v
    return 'fail', why


def tidy(dir, *keep):
    """旧版本留着正在用的和上一个，其余删掉。"""
    for v in os.listdir(os.path.join(dir, 'v')):
        if v not in keep: shutil.rmtree(os.path.join(dir, 'v', v), True)
