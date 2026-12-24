"""启动、停止、看状态。只用 Python 标准库（最低 3.6），不要 root，只在自己的文件夹里写东西。"""
import argparse, fcntl, ipaddress, json, os, re, secrets, signal, socket, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
RUN = os.environ.get('PMXKX_RUN') or os.path.join(ROOT, 'run')
sys.path.insert(0, HERE)
PORTS, LETTERS = (5678, 5000, 6000), 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'      # 去掉了 I L O 0 1
path = lambda n: os.path.join(RUN, n)
do = lambda what: '%s %s' % (os.environ['PMXKX_CMD'], what) if os.environ.get('PMXKX_CMD') else './' + what        # 提示里写哪种命令


def die(t): print(t, file=sys.stderr); sys.exit(1)


def lock():
    """拿到锁的文件；已经有一份在跑就返回 None。进程没了，锁自然就松开。"""
    os.makedirs(RUN, mode=0o700, exist_ok=True); f = open(path('lock'), 'a')
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); return f
    except OSError: f.close(); return None


def state():
    try:
        with open(path('state.json')) as f: return json.load(f)
    except (OSError, ValueError): return None


def access_code(new):
    p = path('access-code')
    if not new:
        try:
            with open(p) as f: c = f.read().strip()
            if len(c) == 10: return c
        except OSError: pass
    c = ''.join(secrets.choice(LETTERS) for _ in range(10))
    if os.path.exists(p): os.remove(p)
    with os.fdopen(os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f: f.write(c + '\n')
    return c


def address(t):
    """只收主机名或 IP；不对就说明原因退出。"""
    t = t.strip()
    try: ip = ipaddress.ip_address(t)
    except ValueError: ip = None
    if t.lower() == 'localhost' or ip and (str(ip) in ('127.0.0.1', '::1') or ip.is_unspecified): die('%s 是这台电脑自己。要填的是客户端原来连的那个服务器地址。' % t)
    if ip or len(t) < 254 and re.match(r'(?:[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\Z', t): return t
    if re.match(r'[^:\s]+[: ]\d+\Z', t): die('只写地址，不要带端口。要换端口用 --server-port，可以是 5678、5000、6000。')
    die('服务器地址不对，要写主机名或 IP，和客户端里原来填的一样。')


def server(given):
    """游戏服务器的地址：这次给的，或上次存的；都没有就问一次。"""
    if given is not None: return address(given)
    try:
        with open(path('server')) as f: return address(f.read())
    except OSError: pass
    if not sys.stdin.isatty(): die('还不知道要连哪个服务器。这样启动一次，以后会记住：\n\n  %s --server 你原来的服务器地址' % do('start'))
    return address(input('你原来的服务器地址（客户端里现在填的那个，不带端口）： '))


def save(n, t):
    with os.fdopen(os.open(path(n), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as f: f.write(t)


def lan_ip():
    """本机在局域网里的地址。UDP 的 connect 只查路由，不会真发东西出去。"""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try: s.connect(('192.0.2.1', 9)); return s.getsockname()[0]
    except OSError: return '这台机器的地址'
    finally: s.close()


def urls(s):
    out = ['http://127.0.0.1:%d/' % s['web']]
    if s.get('lan'): out.append('http://%s:%d/' % (lan_ip(), s['web']))
    return out


def show(s):
    print('客户端连这里： 127.0.0.1  端口 %d   （后面接的是 %s）' % (s['port'], s['server']))
    print('浏览器打开：   ' + '\n               '.join(urls(s)))
    if s.get('code'):
        try:
            with open(path('access-code')) as f: print('访问码：       %s   （第一次打开网页时输入，不要发给别人）' % f.read().strip())
        except OSError: pass


def take(host, port, flag):
    from relay import bind
    try: return bind(host, port)
    except OSError as e:
        die('端口 %d 用不了（%s）。换一个试试，例如： %s %s %d' % (port, '已经被别的程序占用' if e.errno == 98 else e.strerror, do('start'), flag, port + 1000))


def start(a):
    if a.server is not None: address(a.server)
    held = lock()
    if not held:
        print('已经在运行了。要换设置，先 %s 再 %s 。\n' % (do('stop'), do('start'))); s = state(); s and show(s); return
    host, port = server(a.server), a.server_port; save('server', host + '\n')
    if os.path.exists(path('state.json')): os.remove(path('state.json'))
    game, web = take('127.0.0.1', a.port, '--port'), take('0.0.0.0' if a.lan else '127.0.0.1', a.web_port, '--web-port')
    code = access_code(a.new_code) if a.lan or a.code or a.new_code else None
    extra = {'port': a.port, 'web': a.web_port, 'server': '%s:%d' % (host, port), 'lan': bool(a.lan), 'code': bool(code)}
    if a.foreground:
        show(extra); print('按 Ctrl+C 停止。', flush=True); return serve((host, port), game, web, code, extra)
    conf = json.dumps({'game': [host, port], 'fds': [game.fileno(), web.fileno()], 'code': code, 'extra': extra})
    p = subprocess.Popen([sys.executable, '-I', '-B', os.path.abspath(__file__), '_serve'], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         pass_fds=[game.fileno(), web.fileno(), held.fileno()], start_new_session=True, cwd='/', env=dict(os.environ, PMXKX_RUN=RUN))
    p.stdin.write(conf.encode()); p.stdin.close(); game.close(); web.close()       # 访问码走标准输入，不出现在进程列表里
    end = time.time() + 20
    while time.time() < end:
        s = state()
        if s and s.get('viewer') and reach(a.web_port): break
        if p.poll() is not None: die('没能启动，原因见 %s' % path('log.txt'))
        time.sleep(.1)
    else: print('转发已经启动，可以先玩；画面还没准备好，稍后用 %s 看看。\n' % do('status'))
    opts = ['--port', str(a.port), '--web-port', str(a.web_port), '--server-port', str(port)] + ['--lan'] * a.lan + ['--code'] * a.code
    save('args', '\n'.join(opts) + '\n')       # 升级后照原样启动；服务器地址单独存在 server 里
    print('启动好了。\n'); show(extra); print('\n看状态： %s\n停止：   %s' % (do('status'), do('stop')))


def reach(port):
    try: socket.create_connection(('127.0.0.1', port), 1).close(); return True
    except OSError: return False


def serve(game, listen, web, code, extra):
    from relay import Relay
    try: import resource; n = resource.getrlimit(resource.RLIMIT_NOFILE); resource.setrlimit(resource.RLIMIT_NOFILE, (min(4096, n[1]) if n[1] > 0 else 4096, n[1]))
    except (ImportError, OSError, ValueError): pass
    r = Relay(game, listen, web, {'code': code}, RUN); r.note('启动')
    for s in (signal.SIGTERM, signal.SIGINT): signal.signal(s, r.close)
    signal.signal(signal.SIGHUP, signal.SIG_IGN); r.serve(extra); r.note('停止')


def _serve(_):
    c = json.load(sys.stdin); game, web = (socket.socket(socket.AF_INET, socket.SOCK_STREAM, 0, fd) for fd in c['fds'])
    for s in (game, web): s.set_inheritable(False)       # 只让界面进程拿到网页那个，由转发那边点名传
    os.umask(0o077); serve(tuple(c['game']), game, web, c['code'], c['extra'])


def running():
    f = lock()
    if f: f.close(); return None
    for _ in range(20):
        s = state()
        if s: return s
        time.sleep(.1)
    die('正在启动或停止，过一会儿再试。')


def stop(a):
    s = running()
    if not s: print('没有在运行。'); return
    if s['conns'] and not a.yes:
        t = '现在有 %d 个角色正从这里连着游戏，停止会让他们断线。' % len(s['conns'])
        if not sys.stdin.isatty(): die(t + '确定要停就加 --yes')
        if input(t + '\n确定停止吗？输入 y 回车： ').strip().lower() != 'y': print('没有停止。'); return
    try: os.kill(s['pid'], signal.SIGTERM)
    except ProcessLookupError: pass
    for _ in range(100):
        f = lock()
        if f: f.close(); print('已停止。'); return
        time.sleep(.1)
    die('等了 10 秒还没停下来，可以用 kill -9 %d 强行结束。' % s['pid'])


def status(a):
    s = running()
    if a.count: sys.exit(3) if not s else print(len(s['conns'])); return
    if not s: print('没有在运行。启动用 %s' % do('start')); sys.exit(3)
    print('正在运行（%s 启动，进程号 %d）\n' % (time.strftime('%m-%d %H:%M', time.localtime(s['started'])), s['pid'])); show(s)
    print('\n画面：         ' + ('正常' if s['viewer'] else '还没起来，正在自动重试（不影响玩）') + ('，中途自动重启过 %d 次' % s['restarts'] if s['restarts'] else ''))
    print('连接：         ' + ('%d 个' % len(s['conns']) if s['conns'] else '还没有客户端连上来'))
    for c in s['conns']: print('   第 %d 个，%s，已连 %d 分钟' % (c['id'], {'inside': '已登录', 'linked': '还没登录', 'dialing': '正在连游戏'}.get(c['state'], c['state']), (time.time() - c['since']) / 60))
    if s.get('error'): print('最近的问题：   ' + s['error'])


def main():
    p = argparse.ArgumentParser(prog='start / stop / status', description='飘渺侠客行图形界面：转发游戏连接，并在浏览器里显示画面。', add_help=False)
    p.add_argument('-h', '--help', action='help', help='显示这段说明'); sub = p.add_subparsers(dest='do')
    q = sub.add_parser('start', prog=do('start'), add_help=False, allow_abbrev=False); f = q.add_argument
    f('-h', '--help', action='help', help='显示这段说明')
    f('--port', type=int, default=5678, metavar='端口', help='客户端连的本机端口，默认 5678')
    f('--web-port', type=int, default=8760, metavar='端口', help='画面网页的端口，默认 8760')
    f('--server', metavar='地址', help='你原来的服务器地址，主机名或 IP。给过一次就记住，要换再给一次')
    f('--server-port', type=int, default=5678, choices=PORTS, help='游戏服务器用哪个端口，默认 5678')
    f('--lan', action='store_true', help='让同一网络里的手机、平板也能打开画面（一定要访问码）')
    f('--code', action='store_true', help='只在本机打开画面，也要访问码')
    f('--new-code', action='store_true', help='换一个新的访问码')
    f('--foreground', action='store_true', help='不转到后台，按 Ctrl+C 停止')
    q = sub.add_parser('stop', prog=do('stop'), add_help=False); q.add_argument('-h', '--help', action='help', help='显示这段说明'); q.add_argument('--yes', action='store_true', help='有角色连着也直接停')
    q = sub.add_parser('status', prog=do('status'), add_help=False); q.add_argument('-h', '--help', action='help', help='显示这段说明'); q.add_argument('--count', action='store_true', help='只显示连着几个角色')
    if sys.argv[1:] == ['_serve']: return _serve(None)
    a = p.parse_args()
    if not a.do: p.print_help(); sys.exit(2)
    for n in ('port', 'web_port'):
        if a.do == 'start' and not 1024 <= getattr(a, n) <= 65535: die('端口要在 1024 到 65535 之间')
    if a.do == 'start' and a.port == a.web_port: die('两个端口不能一样')
    {'start': start, 'stop': stop, 'status': status}[a.do](a)


if __name__ == '__main__':
    for n in ('stdout', 'stderr'):        # 精简系统常常没设中文环境
        s = getattr(sys, n)
        if (s.encoding or '').lower().replace('-', '') != 'utf8': setattr(sys, n, open(s.fileno(), 'w', encoding='utf-8', errors='replace', buffering=1, closefd=False))
    try: main()
    except KeyboardInterrupt: sys.exit(130)
