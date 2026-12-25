"""pmxkx-view 这个命令：看网址和是否正常，还有停、开、换网址、升级、卸载。只用 Python 标准库（最低 3.6）。"""
import getpass, ipaddress, json, os, re, secrets, shutil, signal, subprocess, sys, time

HERE = os.path.dirname(os.path.realpath(__file__)); ROOT = os.path.dirname(HERE)
DIR = os.environ.get('PMXKX_DIR') or (os.path.dirname(os.path.dirname(ROOT)) if os.path.basename(os.path.dirname(ROOT)) == 'v' else ROOT)
sys.path.insert(0, HERE)
import disk, ticket
LETTERS, UNIT, MARK = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', '/etc/systemd/system/pmxkx-view.service', '# pmxkx-view'      # 去掉了 I L O 0 1
at = lambda *n: os.path.join(DIR, 'run', *n)
get = lambda n, other=None: disk.load(at(n + '.json'), other)
put = lambda n, d: disk.store(at(n + '.json'), d)
new_code = lambda: ''.join(secrets.choice(LETTERS) for _ in range(16))


def die(t, code=1): print(t, file=sys.stderr); sys.exit(code)


def quietly(*a, **k):
    try: return subprocess.run(a, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=60, **(k if 'input' in k else dict(k, stdin=subprocess.DEVNULL)))
    except (OSError, subprocess.SubprocessError): return None


def ask(t):
    """管道占着标准输入，要从终端读。→ True / False；没有终端返回 None。"""
    try:
        with open('/dev/tty', 'r+b', 0) as f: f.write(t.encode()); return f.readline().strip().lower() in (b'y', b'yes')
    except OSError: return None


def ssh():
    """这次是怎么登录上来的。服务器地址只有是公网地址时才算数：阿里云上看到的多半是内网地址。"""
    x = os.environ.get('SSH_CONNECTION', '').split(); out = {'user': os.environ.get('PMXKX_USER') or os.environ.get('SUDO_USER') or getpass.getuser(), 'ip': None, 'port': 22}
    if len(x) == 4:
        try: out['ip'] = x[2] if ipaddress.ip_address(x[2]).is_global else None; out['port'] = int(x[3])
        except ValueError: pass
        out['seen'] = True
    return out


def as_root(args):
    """root 装的那份要用 root 的身份看。"""
    if os.access(at(), os.R_OK | os.X_OK) or not os.path.isdir(DIR): return
    if not shutil.which('sudo'): die('这份是用管理员身份装的，请换到 root 再输入 pmxkx-view 。')
    keep = ['%s=%s' % (k, os.environ[k]) for k in ('SSH_CONNECTION', 'PMXKX_DIR') if k in os.environ] + ['PMXKX_USER=' + getpass.getuser()]
    os.execvp('sudo', ['sudo', 'env'] + keep + [sys.executable, '-I', '-B', os.path.abspath(__file__)] + args)


# ---- 开和停 ----
def guarding(): return disk.held(at('guard.lock'))
def systemd(): return os.path.exists(UNIT) and os.geteuid() == 0


def launch(by_hand=True):
    """把看护叫起来；它再叫起别的。只有人叫的才去掉“停着”的标记。"""
    if by_hand: disk.drop(at('stopped'))
    if guarding(): return
    if systemd() and (quietly('systemctl', 'start', 'pmxkx-view') or subprocess.CompletedProcess([], 1)).returncode == 0: return
    subprocess.Popen([sys.executable, '-I', '-B', os.path.join(DIR, 'now/app/cli.py'), '_guard'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, cwd='/', env=dict(os.environ, PMXKX_DIR=DIR))


def keep():
    """定时表每分钟来一次：不在就叫起来，再守 45 秒，中途没了也马上叫。
    角色断开以后，有的客户端脚本 30 秒后只重连一次，空档要比这个短。起来就死的一趟最多试六次，新版站不住时能早点换回旧版。"""
    end, last, n, old = time.monotonic() + 45, None, 0, True
    while os.path.exists(at('conf.json')) and not os.path.exists(at('stopped')):      # 停了、卸载了就走
        now = time.monotonic()
        if now >= end or n == 6 and now >= last + 5: return
        if n < 6 and not guarding() and (last is None or now >= last + 5): launch(False); last, n = now, n + 1
        elif old and guarding(): old = False; systemd() or cron(table())      # 以前装的只有每分钟那一行，补上
        time.sleep(.5)


def trouble():
    """画面起不来时自己查一下为什么，写进运行记录。→ 给人看的一行，查不出就是空的。"""
    try: r = subprocess.run([sys.executable, '-I', '-B', os.path.join(DIR, 'now/app/viewer.py'), '--check'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=30, cwd='/')
    except (OSError, subprocess.SubprocessError) as e: t = type(e).__name__
    else: l = r.stderr.decode('utf-8', 'replace').splitlines(); t = r.returncode and ([x for x in l if re.match(r'[\w.]*(Error|Exception|Exit)\b', x)] or l or ['代码 %d' % r.returncode])[-1][:200]
    if not t: return ''
    t = 'Python %d.%d：%s' % (sys.version_info[0], sys.version_info[1], t); disk.note(DIR, '画面起不来的原因：' + t); return '原因：%s\n' % t


def ready(secs=20):
    """等画面和转发都起来。"""
    from tunnel import born
    end = time.monotonic() + secs
    while time.monotonic() < end:
        s = get('state')
        if s and born(s['pid']) and s['viewer'] and guarding() and disk.held(at('relay.lock')): return s
        time.sleep(.2)
    return None


def halt():
    with open(at('stopped'), 'w'): pass
    if systemd(): quietly('systemctl', 'stop', 'pmxkx-view')
    from tunnel import born
    g = get('guard') or {}; end = time.monotonic() + 40
    if guarding() and born(g.get('pid')):
        try: os.kill(g['pid'], signal.SIGTERM)
        except OSError: pass
    while guarding() and time.monotonic() < end: time.sleep(.1)
    import guard, route                                     # 看护不在：剩下的自己收
    if not guarding(): x = guard.Guard(DIR, 0); x.kill_relay(); x.stop_links()
    if route.root(): route.drop()
    while disk.held(at('relay.lock')) and time.monotonic() < end: time.sleep(.1)
    return not guarding() and not disk.held(at('relay.lock'))


def live(s): return [c for c in s['conns'] if c['state'] != 'closing']      # 游戏已经断开、客户端还没收尾的不算


def sure(yes, what):
    s = get('state'); n = len(live(s)) if s and disk.held(at('relay.lock')) else 0
    if not n or yes: return
    x = ask('现在有 %d 个角色在线，%s会让他们断线。\n确定吗？输入 y 回车： ' % (n, what))
    if x is None: die('现在有 %d 个角色在线，%s会让他们断线，所以没有动。\n等他们下线再来，或者在命令后面加上 --yes 。' % (n, what))
    if not x: print('没有动。'); sys.exit(0)


# ---- 给人看的 ----
def door(conf): return '''1. 用电脑打开阿里云网站，登录，进“控制台”，找到这台服务器。
2. 买的是“轻量应用服务器”：点进去，选“防火墙”，点“添加规则”。
   买的是“云服务器 ECS”：点进去，选“安全组”，点“管理规则”，在“入方向”点“增加规则”。
3. 协议选 TCP，端口填 %d，来源填 0.0.0.0/0，保存。''' % conf['web']


def place(conf): x = conf.get('ssh') or {}; return x.get('ip') or '你平时SSH用的那个地址'


def forward(conf):
    x = conf.get('ssh') or {}; p = x.get('port', 22)
    return 'ssh -L %d:127.0.0.1:%d %s%s@%s' % (conf['web'], conf['web'], '-p %d ' % p if p != 22 else '', x.get('user') or '用户名', place(conf))


def fill(conf): return '' if (conf.get('ssh') or {}).get('ip') else '（把“%s”这几个字换成真的地址，就是你登录这台服务器时填的那个。）\n' % place(conf)


OPEN = '这个网址谁都能打开看，这台服务器上的角色都在里面：角色名、画面和公开的游戏文字。\n密码、私聊、帮派和队伍频道、钱都不会出现，别人也不能操作你的角色。'


def joined(): j = get('join'); return j if ticket.valid(j) else None      # 加入了大家共用的网页没有


def site(conf, g):
    """大家共用的网页现在通着就给出来。"""
    return conf['share'] == 'link' and g and g.get('joined') == 'on' and (joined() or {}).get('site') or None


WHY = {'code': '加入码不对，或者已经换过了。打开大家共用的网页，点“接入我的角色”，把现在那一行再粘贴一次。', 'blocked': '这台服务器在大家共用的网页上被停掉了，画面不再往外送，游戏不受影响。', 'paused': '大家共用的网页本月的用量到了，下月会自动恢复。',
       'full': '大家共用的网页连着的服务器太多了，过一阵会自动再试。', 'cert': '连不上大家共用的网页：这台服务器的时间不对，或者系统太旧。先把系统时间调准。'}
def why(g): return WHY.get((g or {}).get('joined'), '大家共用的网页暂时连不上，正在自动重试。')


def up(conf, g): return bool(g and (site(conf, g) or g.get('host') and g.get('good')))


def address(conf, g):
    """→ (网址, 前面要先说的话)"""
    c = '/#' + conf['code']; s = site(conf, g)
    if s: return 'https://' + s, ''
    if conf['share'] == 'link': return ('https://%s%s' % (g['host'], c) if g and g.get('host') else None), ''
    if conf['share'] == 'open': return 'http://%s:%d%s' % (place(conf), conf['web'], c), fill(conf)
    return 'http://127.0.0.1:%d%s' % (conf['web'], c), '先在你自己的电脑上（不是服务器上）打开一个新的命令行窗口，运行这一行，窗口别关：\n\n  %s\n\n%s再用这台电脑的浏览器打开：\n' % (forward(conf), fill(conf))


def ago(t):
    if not t: return '还没查过'
    d = time.time() - t; return '刚刚' if d < 90 else '%d 分钟前' % (d // 60) if d < 5400 else '%d 小时前' % (d // 3600) if d < 172800 else '%d 天前' % (d // 86400)


# 还要朋友自己做的那一步。用管理员装的，重新登录就行，网页“接入我的角色”第二步写的也是这一句，要改一起改；改脚本的，客户端还记着原来的地址
LAST = {'route': '让角色退出游戏，再登录一次。', 'script': '让角色退出游戏，把 TinTin++ 也关掉，再像平时那样打开、登录。\n只重新登录不够，它还记着原来的地址。'}


def last(conf, l):
    """l 是还直接连着游戏的客户端，见 find.direct。"""
    t = LAST['route' if conf['how'] == 'route' else 'script']
    if not l: return '现在登录就行。' if conf['how'] == 'route' else '现在登录就行。TinTin++ 要是早就开着：' + t
    return t + '\n还没经过小程序的角色：\n' + '\n'.join('  · %s，%d 个角色' % x for x in l) + '\n什么时候做都行，程序不会替你断线。'


def none(conf):
    """一个角色都没有时怎么说。"""
    import find
    return '小程序正常，但还没有角色经过它，所以没有画面。\n' + last(conf, find.direct())


def show(_=None):
    import find
    conf = get('conf')
    if not conf: die('还没有装好，请把安装那一行再粘贴一次。')
    if ssh().get('seen') and ssh() != conf.get('ssh'): conf['ssh'] = ssh(); put('conf', conf)
    if os.path.exists(at('stopped')): print('现在是停着的。要打开就输入：\n\n  pmxkx-view start'); sys.exit(3)
    if not guarding() or not disk.held(at('relay.lock')): launch(); ready()
    s = ready(15); g, u = get('guard') or {}, get('update') or {}; url, first = address(conf, g)
    if not s: die('没能正常打开，正在自动重试。过一分钟再输入一次 pmxkx-view 。\n' + trouble() + '还不行就把安装那一行再粘贴一次。运行记录在 %s' % at('log.txt'))
    if url and conf['share'] == 'local': print(first + '\n  ' + url + '\n')
    elif url: print('看画面的网址：\n\n  ' + url + '\n' + first)
    else: print('网址还在准备，过一分钟再输入一次 pmxkx-view 。\n一直没有的话，输入 pmxkx-view open ，按提示换个办法。\n')
    inside = sum(c['state'] == 'inside' for c in s['conns'])
    ok = not url or conf['share'] != 'link' or up(conf, g)
    if conf['how'] == 'route' and not g.get('on') and not live(s): print('还没接上你的游戏，正在自动重试。这期间游戏照常能玩。')
    elif s.get('error') and not live(s): print(s['error'] + '。先看看游戏服务器是不是在维护。')
    else: print(('正常，%d 个角色在线。' % inside if inside else '正常，有角色正在登录。' if live(s) else none(conf)) if ok else '网址暂时不通，正在自动恢复。游戏不受影响。')
    rest = find.direct() if live(s) else []
    if rest: print('还有角色没经过小程序，看不到。' + last(conf, rest))
    if site(conf, g): print(OPEN + '\n不想公开了：pmxkx-view leave')
    else:
        if conf['share'] == 'link' and joined(): print(why(g) + ('这期间先用上面这个网址。' if url else ''))
        print('谁拿到这个网址都能看。想换掉它：pmxkx-view new')
        if conf['share'] != 'link' and joined(): print('大家共用的网页 https://%s 上照样有，不想公开了：pmxkx-view leave' % joined()['site'])
    if g.get('waiting'): print('有新版本，等角色都下线后会自动换上。')
    print('版本 %s，%s' % (disk.now(DIR), '自动升级已关闭' if not conf.get('auto', True) else '上次检查新版：' + ago(u.get('checked'))))


def new(_):
    """换网址：旧的马上作废，游戏不受影响。"""
    conf = get('conf'); g = get('guard') or {}; was = g.get('host')
    if site(conf, g) and not was: print('现在用的是大家共用的网页，不用换。不想公开了就输入 pmxkx-view leave 。\n'); return show()
    conf['code'] = new_code(); put('conf', conf)
    if conf['share'] == 'link' and guarding():
        with open(at('renew'), 'w'): pass
        print('正在换，大约一分钟……')
        for _ in range(260):
            g = get('guard') or {}
            if g.get('host') and g['host'] != was and g.get('good'): break
            time.sleep(.5)
    else: time.sleep(2.5)
    print('换好了，旧网址已经打不开。\n'); show()


def leave(_):
    """退出大家共用的网页：别人马上看不到了，换回只有拿到网址的人才能看的办法。身份和加入码留着，想回来时不用再要。"""
    conf, j = get('conf'), joined()
    if not j: print('本来就没有公开。\n'); return show()
    put('join', dict(j, on=False)); on = guarding(); on and time.sleep(2.5)
    print('画面已经不公开了。\n')
    if on and conf['share'] == 'link': print('正在换成只有拿到网址的人才能看的办法，要一两分钟……'); waiting(conf)
    show()


def public_text(k): return '\n会把这台服务器上的角色都放到大家共用的网页 https://%s 上，不用访问码，谁都能打开看：角色名、画面和公开的游戏文字。\n密码、私聊、帮派和队伍频道、钱都不会出现，别人也不能操作。随时可以输入 pmxkx-view leave 退出。\n' % k['site']


def enter(k):
    """加入：游戏不断线，也不用重启。→ 通了没有。"""
    conf = get('conf')
    if conf['share'] != 'link': conf['share'] = 'link'; put('conf', conf)
    put('join', ticket.enter(k, get('join'))); print('正在加入，游戏不会断线……', flush=True); launch(); return entered()


def entered(secs=60):
    """等共用的网页通。那边说了不行就不等了。"""
    end = time.monotonic() + secs
    while time.monotonic() < end:
        g = get('guard') or {}
        if g.get('at') == (get('join') or {}).get('at') and (g.get('joined') == 'on' or g.get('joined') in WHY): return g['joined'] == 'on'
        time.sleep(.5)
    return False


def join(a):
    """加入大家共用的网页。退出过的直接回来；没有加入过的，把那段码贴进来。"""
    k = get('join')
    if joined() and (get('guard') or {}).get('joined') == 'on': print('已经加入了。\n'); return show()
    if not ticket.right(k) or (get('guard') or {}).get('joined') == 'code':
        try: k = ticket.read(re.sub(r'.*PMXKX_PASS=(\S+).*', r'\1', getpass.getpass('把别人发给你的那一整行粘贴到这里，回车（不会显示出来）： ')))
        except (EOFError, OSError): k = None
        if not k: die('不完整或者抄错了，什么都没有改动。发给你的是 curl 开头的短短一行，就不用在这里贴，直接在命令行里粘贴运行。')
    x = True if '--yes' in a else ask(public_text(k) + '\n输入 y 回车就加入： ')
    if x is None: die(public_text(k) + '\n没有加入：要你点头才行。在命令后面加上 --yes 再运行一次。')
    if not x: return print('没有加入，别的照旧。')
    enter(k); print(); show()


def waiting(conf, secs=130):
    """等网址通。"""
    end = time.monotonic() + secs
    if conf['share'] != 'link': time.sleep(2.5)
    while conf['share'] == 'link' and time.monotonic() < end:
        if up(conf, get('guard')): return True
        time.sleep(.5)
    return False


def share(how, file=None):
    conf = get('conf'); was = conf['share']; conf['share'] = how
    if how == 'link':
        import tunnel
        if file:
            why = tunnel.load(DIR, file)
            if why: die('没成：%s。还是用原来的办法看。' % why)
        if not os.path.exists(tunnel.program(DIR) or '/-') and not site(dict(conf), get('guard')):
            print('正在准备……'); why = tunnel.fetch(DIR, conf.get('cf'))
            if why: die('没成：%s。还是用原来的办法看。\n%s' % (why, tunnel.by_hand()))
    put('conf', conf)
    if how == 'link' and guarding(): waiting(conf)
    elif was != how: time.sleep(2.5)
    if how == 'open': print('还要在阿里云放行一次，只做一次：\n\n%s\n\n这种办法没有加密：同一条网络上的人有可能看到画面内容。画面里没有密码，也不能操作。\n' % door(conf))
    show()


def auto(a):
    conf = get('conf')
    if a not in (['on'], ['off']): print('自动升级现在是%s的。\n  pmxkx-view auto on    打开\n  pmxkx-view auto off   关掉' % ('打开' if conf.get('auto', True) else '关掉')); return
    conf['auto'] = a == ['on']; put('conf', conf); print('自动升级%s了。' % ('打开' if conf['auto'] else '关掉，想升级时输入 pmxkx-view upgrade '))


def upgrade(_):
    if not guarding(): die('现在是停着的，先输入 pmxkx-view start 。')
    t = time.time(); print('正在查有没有新版……')
    with open(at('check'), 'w'): pass
    while time.time() - t < 1200:
        u = get('update') or {}
        if u.get('checked', 0) >= t: break
        time.sleep(.5)
    else: die('没查成，下次会自动再查。现在这份照常用。')
    if u['result'] == 'same': return print('已经是最新版 %s 。' % disk.now(DIR))
    if u['result'] == 'fail': die('没查成（%s），下次会自动再查。现在这份照常用。' % u['version'])
    if u['result'] == 'bad': die('有新版 %s ，但它在这台机器上不行，继续用现在这份。' % u['version'])
    settle(u['version'])


def settle(v):
    """等看护把新版换上，把结果告诉人。"""
    end = time.monotonic() + 100
    while time.monotonic() < end:
        if (get('guard') or {}).get('waiting'): return print('新版 %s 已经下载好。现在有角色在线，等他们都下线后会自动换上，不会断线。' % v)
        if disk.now(DIR) == v and not os.path.exists(at('trying.json')) and ready(5): return print('已经换成 %s 。' % v)
        if (get('bad') or {}).get(v) and disk.now(DIR) != v and not os.path.exists(at('trying.json')): ready(30); die('新版 %s 没能正常运行，已经换回 %s 。' % (v, disk.now(DIR)))
        time.sleep(.3)
    die('还没换好，过一会儿输入 pmxkx-view 看看。')


def start(_):
    if not get('conf'): die('还没有装好，请把安装那一行再粘贴一次。')
    launch(); ready(); show()


def stop(a):
    stuck = get('conf', {}).get('how') != 'route'          # 客户端的地址指着这里，停了就没人接
    sure('--yes' in a, '停止')
    if not halt(): die('没能完全停下来，过一会儿再试一次。')
    if stuck: print('已停止。\n注意：停着的时候游戏登录不上，因为客户端里的地址指着这个小程序。\n要接着玩就输入 pmxkx-view start ；以后都不用它了就输入 pmxkx-view uninstall ，会恢复原样。')
    else: print('已停止。游戏还照原来那样玩，重新登录就行；要再打开就输入 pmxkx-view start 。')


# ---- 开机自己起来 ----
def cron(line=None):
    """在自己的定时表里加一行或去掉那一行，别的行原样留着。"""
    if not shutil.which('crontab'): return False
    p = quietly('crontab', '-l'); old = p.stdout.decode('utf-8', 'surrogateescape') if p and p.returncode == 0 else ''
    keep = [l for l in old.splitlines() if not l.endswith(MARK)]; now = '\n'.join(keep + ([line] if line else []))
    if now.strip() == old.strip(): return True
    p = quietly('crontab', '-', input=(now + '\n').encode('utf-8', 'surrogateescape')) if now.strip() else quietly('crontab', '-r'); return bool(p and p.returncode == 0)


def boot():
    """→ 能不能在电脑重启后自己起来。"""
    me = os.path.join(DIR, 'now/pmxkx-view')
    if os.geteuid() == 0 and os.path.isdir('/run/systemd/system') and ' ' not in me:
        with open(UNIT, 'w') as f: f.write('[Unit]\nDescription=pmxkx-view\nAfter=network-online.target nftables.service firewalld.service\nWants=network-online.target\n\n[Service]\nExecStart=/bin/sh %s _guard\nRestart=on-failure\nRestartSec=5\nKillMode=process\nOOMPolicy=continue\n\n[Install]\nWantedBy=multi-user.target\n' % me)
        os.chmod(UNIT, 0o644); quietly('systemctl', 'daemon-reload'); p = quietly('systemctl', 'enable', 'pmxkx-view')
        if p and p.returncode == 0: return True
        disk.drop(UNIT)
    alive = any(n in ('cron', 'crond', 'busybox') for n in map(comm, filter(str.isdigit, os.listdir('/proc'))))
    if "'" in me or '%' in me: return False
    return alive and cron(table()) or 'microsoft' in os.uname().release.lower() and hook(True)


def hook(on):
    """Windows 里的 Linux（WSL）多半没有定时表：在登录时读的那个文件末尾加一行，一打开窗口就叫起来。on 是假的：去掉那一行，别的原样留着。"""
    names = [os.path.expanduser('~/' + n) for n in ('.bash_profile', '.bash_login', '.profile', '.zprofile')]; me = os.path.join(DIR, 'now/pmxkx-view')
    try:
        if on: import pwd
        if on and pwd.getpwuid(os.getuid()).pw_shell.endswith('/zsh'): names = names[3:]
        elif on: names = [n for n in names[:3] if os.path.exists(n)][:1] or names[2:3]
        for p in names:
            old = open(p, 'rb').read() if os.path.exists(p) else b''; keep = [l for l in old.splitlines(True) if not l.rstrip().endswith(MARK.encode())]
            if on: keep += [b'' if not keep or keep[-1].endswith(b'\n') else b'\n', ("[ ! -f '%s' ] || (/bin/sh '%s' _keep >/dev/null 2>&1 &) %s\n" % (me, me, MARK)).encode('utf-8', 'surrogateescape')]
            now = b''.join(keep)
            if now == old: continue
            if not now: disk.drop(p); continue
            with open(p, 'r+b' if old else 'wb') as f: f.write(now); f.truncate()
        return True
    except (OSError, KeyError): return False


def table():
    """每分钟一次；开机时马上来一次，不用等满一分钟。"""
    return '\n'.join("%s /bin/sh '%s' _keep >/dev/null 2>&1 %s" % (t, os.path.join(DIR, 'now/pmxkx-view'), MARK) for t in ('* * * * *', '@reboot'))


def comm(pid):
    try:
        with open('/proc/%s/comm' % pid) as f: return f.read().strip()
    except OSError: return ''


def uninstall(a):
    if not os.path.isdir(os.path.join(DIR, 'v')): die('%s 不是安装程序装的，请自己删掉这个文件夹。' % DIR)
    sure('--yes' in a, '卸载'); conf = get('conf') or {}
    if not halt(): die('没能停下来，所以没有卸载，过一会儿再试一次。')
    import find, route
    was = get('scripts') or []; left = find.restore(was)
    if os.path.exists(UNIT) and os.geteuid() == 0: quietly('systemctl', 'disable', 'pmxkx-view'); disk.drop(UNIT); quietly('systemctl', 'daemon-reload'); quietly('systemctl', 'reset-failed', 'pmxkx-view')
    cron(); hook(False)
    if route.root() and route.there(): die('接线没有撤干净，先没有删，重启一次服务器再卸载。')
    link = conf.get('link')
    if link and os.path.islink(link) and os.readlink(link).startswith(DIR + '/'): disk.drop(link)
    os.chdir('/'); shutil.rmtree(DIR); print('已卸载，什么都没留下。在游戏里重新登录一次，就和原来一样了。')
    for p, r in left:
        b = next((x.get('bak') for x in was if x['file'] == p), None) or p + '.pmxkx-bak'
        if r != 'ok': print({'part': '这个脚本你后来改过，拿不准的地方没有动，请自己看一下，里面写着 127.0.0.1 的要换回原来的游戏地址：', 'stuck': '这个脚本现在写不进去，没有还原，请自己把里面的 127.0.0.1 换回原来的游戏地址：', 'gone': '这个脚本已经不在原来的地方了。挪到了别处的话，请自己把里面的 127.0.0.1 换回原来的游戏地址：'}[r] + p + ('\n（原来的那份在 %s ）' % b if os.path.exists(b) else ''))
    if conf.get('how') == 'manual': print('记得把客户端里的游戏地址改回 %s 。' % '、'.join(conf.get('servers') or ['原来的']))


HELP = '''pmxkx-view             看网址、是不是正常、版本
pmxkx-view new         换一个网址，旧的作废
pmxkx-view upgrade     现在就升级（平时会自动升级）
pmxkx-view auto off    关掉自动升级（auto on 打开）
pmxkx-view stop        停止       pmxkx-view start  再打开
pmxkx-view uninstall   卸载，恢复原样
pmxkx-view join        加入大家共用的网页       pmxkx-view leave  退出

网址打不开时换个办法看：
pmxkx-view open        在阿里云放行以后直接看
pmxkx-view local       用自己电脑上的命令行看
pmxkx-view link        换回自动网址'''


def main(args):
    do, rest = (args or [''])[0], args[1:]
    if do in ('help', '-h', '--help'): return print(HELP)
    if do == '_guard':                               # 先拿到锁再数次数：同时叫起来几个也只算一次
        f = disk.lock(at('guard.lock'), True); os.set_inheritable(f.fileno(), True)
        if os.path.exists(at('stopped')): return
        disk.recover(DIR); os.execv(sys.executable, [sys.executable, '-I', '-B', os.path.join(DIR, 'now/app/guard.py'), DIR, str(f.fileno())])
    if do == '_keep': return keep()
    table = {'': show, 'status': show, 'new': new, 'auto': auto, 'upgrade': upgrade, 'start': start, 'stop': stop, 'join': join, 'leave': leave, 'uninstall': uninstall, 'open': lambda a: share('open'), 'local': lambda a: share('local'), 'link': lambda a: share('link', a[0] if a else None)}
    if do not in table: print('没有“%s”这个用法。\n\n%s' % (do, HELP), file=sys.stderr); sys.exit(2)
    as_root(args)
    if not get('conf') and do != 'uninstall': die('还没有装好，请把安装那一行再粘贴一次。')
    table[do](rest)


def speak():
    for n in ('stdout', 'stderr'):        # 精简系统常常没设中文环境
        s = getattr(sys, n)
        if (s.encoding or '').lower().replace('-', '') != 'utf8': setattr(sys, n, open(s.fileno(), 'w', encoding='utf-8', errors='replace', buffering=1, closefd=False))


if __name__ == '__main__':
    speak(); os.umask(0o077)
    try: main(sys.argv[1:])
    except KeyboardInterrupt: sys.exit(130)
