"""安装目录里的几样小东西：读写小文件、换版本、换坏了退回来。转发程序也用它，所以尽量短、少改。

目录：v/<版本>/ 各版本的程序；now 指向正在用的那个；run/ 设置和状态。
"""
import fcntl, json, os, time


def load(p, other=None):
    try:
        with open(p, encoding='utf-8') as f: return json.load(f)
    except (OSError, ValueError): return other


def store(p, d):
    """先写旁边再换名，断电也不会留下半个文件。"""
    fd = os.open(p + '.new', os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f: json.dump(d, f, ensure_ascii=False); f.flush(); os.fsync(f.fileno())
    os.replace(p + '.new', p)


def drop(p):
    try: os.remove(p)
    except OSError: pass


def lock(p, wait=False):
    """拿到就返回打开的文件，别人占着返回 None。进程没了，锁自然就松开。"""
    f = open(p, 'a')
    try: fcntl.flock(f, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB)); return f
    except OSError: f.close(); return None


def held(p):
    f = lock(p)
    if f: f.close()
    return not f


def note(dir, text):
    """运行记录：只有时间和发生了什么，没有游戏内容，没有输入。超过 200KB 就从头来。"""
    try:
        p = os.path.join(dir, 'run/log.txt'); big = os.path.exists(p) and os.path.getsize(p) > 200000
        with os.fdopen(os.open(p, os.O_WRONLY | os.O_CREAT | (os.O_TRUNC if big else os.O_APPEND), 0o600), 'ab') as f: f.write((time.strftime('%m-%d %H:%M:%S ') + text + '\n').encode('utf-8'))
    except OSError: pass


def now(dir): return os.path.basename(os.path.realpath(os.path.join(dir, 'now')))


def flip(dir, ver):
    """换到另一个版本：一步换名，要么是旧的要么是新的。"""
    p = os.path.join(dir, 'now'); drop(p + '.new'); os.symlink('v/' + ver, p + '.new'); os.replace(p + '.new', p); os.sync()


def back(dir, why):
    """新版不行：换回原来的，并记住这个版本不行。返回退回到哪个版本。"""
    p = os.path.join(dir, 'run/trying.json'); t = load(p)
    if not t: return None
    if os.path.isdir(os.path.join(dir, 'v', t['from'])):
        bad = load(os.path.join(dir, 'run/bad.json'), {}); bad[t['to']] = bad.get(t['to'], 0) + 1; store(os.path.join(dir, 'run/bad.json'), bad)
        flip(dir, t['from']); note(dir, '新版 %s 不行（%s），已换回 %s' % (t['to'], why, t['from']))
    drop(p); return now(dir)


def recover(dir):
    """看护程序每次起来先走这里：换版本换到一半、而且新版已经起不来两次的，退回去。退回了返回 True。"""
    p = os.path.join(dir, 'run/trying.json'); t = load(p)
    if not t: return False
    if now(dir) != t['to']: drop(p); return False           # 还没来得及换
    t['tries'] = t.get('tries', 0) + 1
    if t['tries'] > 3: back(dir, '起来几次都没成'); return True
    store(p, t); return False
