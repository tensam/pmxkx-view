"""用哪个 Python，和去哪找证书。挑 Python 的办法只有一份，在 pick.sh；自带的放在 py/，不碰系统的。"""
import os, shutil, ssl, subprocess, sys

HERE = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
CERTS = ('/etc/ssl/certs/ca-certificates.crt', '/etc/pki/tls/certs/ca-bundle.crt', '/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem', '/etc/ssl/ca-bundle.pem', '/etc/ssl/cert.pem')


def tls():
    """自带的 Python 不知道这个系统把证书放在哪，自己找；照样要核对对方的证书。"""
    c = ssl.create_default_context()
    if not c.cert_store_stats()['x509_ca'] and not (os.environ.get('SSL_CERT_FILE') or os.environ.get('SSL_CERT_DIR')):
        for p in CERTS:
            try: c.load_verify_locations(p)
            except (OSError, ssl.SSLError): continue
            if c.cert_store_stats()['x509_ca']: break
    return c


def python(dir):
    """看护、画面用哪个。"""
    try:
        with open(os.path.join(dir, 'python')) as f: p = f.read().strip()
    except OSError: p = ''
    return p if p and os.access(p, os.X_OK) else sys.executable


def mine(dir): return python(dir).startswith(os.path.join(dir, 'py') + '/')


def pick(root, dir, how='', base=None):
    """给 root 里的那一版挑一个，记在 dir 里。→ 位置；没有能用的是 None。"""
    env = dict(os.environ, **({'PMXKX_BASE': base} if base else {})); env.pop('PMXKX_PYTHON', None)
    try: r = subprocess.run(['sh', os.path.join(root, 'pick.sh'), root, dir, how], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=1800, cwd='/', env=env)
    except (OSError, subprocess.SubprocessError): return None
    return r.stdout.decode().strip() or None if r.returncode == 0 else None


def settle(dir):
    """安装时挑好的那个记下来；是刚下载到临时文件夹里的，就搬进来。"""
    p = sys.executable; at = os.path.join(os.path.dirname(HERE), 'set/py') + '/'; p = os.path.realpath(p) if os.path.realpath(p).startswith(at) else p
    if p.startswith(at):
        name, rest = p[len(at):].split('/', 1); to = os.path.join(dir, 'py', name); p = os.path.join(to, rest)
        if not os.path.exists(p):
            tmp = os.path.join(dir, 'py/.set'); shutil.rmtree(tmp, True); shutil.copytree(at + name, tmp, symlinks=True)
            for d, _, fs in os.walk(tmp):
                os.chmod(d, 0o755)
                for f in fs: f = os.path.join(d, f); os.path.islink(f) or os.chmod(f, 0o755 if os.access(f, os.X_OK) else 0o644)
            os.chmod(os.path.dirname(tmp), 0o755); shutil.rmtree(to, True); os.replace(tmp, to)
        sys.executable = p                                     # 后面起的程序都用搬进来的
    with open(os.path.join(HERE, 'VERSION')) as f: v = f.read().strip()
    for n, t in (('python', p), ('python.ok', '%s %s %s' % (p, sys.version.split()[0], v))):
        with open(os.path.join(dir, n), 'w') as f: f.write(t + '\n')
        os.chmod(os.path.join(dir, n), 0o644)


def tidy(dir):
    """换下来的自带 Python 删掉；还有程序在用的先留着。"""
    at = os.path.join(dir, 'py'); used = {python(dir)}
    for n in filter(str.isdigit, os.listdir('/proc')):
        try: used.add(os.readlink('/proc/%s/exe' % n))
        except OSError: pass
    for n in os.listdir(at) if os.path.isdir(at) else ():
        if n.startswith('python-') and not any(u.startswith(os.path.join(at, n) + '/') for u in used): shutil.rmtree(os.path.join(at, n), True)
