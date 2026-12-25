"""安装的后半段：install.sh 下载、核对、解开以后交给这里。说一句要做什么，按 y 才动手。

再粘贴一次安装命令就是立刻升级：设置、网址都保留，不再问。
"""
import json, os, re, shutil, socket, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import cli, disk, find, own, ticket

say = lambda t='': print(t, flush=True)


def options(args):
    """--server 地址、--yes，其余是测试和特殊情况用的。"""
    o = {'server': None, 'yes': False, 'port': 0, 'web': 0, 'share': 'link', 'src': ROOT}; i = 0
    while i < len(args):
        a = args[i]; k, eq, v = a.partition('=')
        if a == '--yes': o['yes'] = True
        elif k in ('--server', '--port', '--web-port', '--share'):
            if not eq:
                i += 1; v = args[i] if i < len(args) else cli.die('%s 后面要写内容' % k)
            o[{'--web-port': 'web'}.get(k, k[2:])] = v
        else: cli.die('不认识这个参数：%s' % a)
        i += 1
    for k in ('port', 'web'):
        try: o[k] = int(o[k]); assert o[k] == 0 or 1024 <= o[k] <= 65535
        except (ValueError, AssertionError): cli.die('这个数字要在 1024 到 65535 之间')
    if o['share'] not in ('link', 'open', 'local'): cli.die('--share 只能是 link、open、local')
    if o['server'] is not None:
        t, why = find.address(o['server'])
        if why: cli.die(why + '\n没有安装，什么都没有改动。')
        o['server'] = t
    return o


def free(first, host, step, taken=()):
    """从 first 开始找一个没人用的。"""
    for p in [first + i * step for i in range(20)] + [0]:
        if p in taken: continue
        s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try: s.bind((host, p)); return s.getsockname()[1]
        except OSError: continue
        finally: s.close()
    cli.die('这台机器上找不到能用的位置，没有安装。')


def look(o):
    """看清楚情况，不动任何东西。→ (服务器地址们, 主要那个的 (地址, 端口), 脚本里能改的行, 用哪种办法)。拿不准、不动的文件放在 o['doubt']"""
    import route
    live, dirs = find.running(); homes = {os.path.expanduser('~')} | dirs
    if route.root(): homes |= {'/root'} | {os.path.join('/home', d) for d in (os.listdir('/home') if os.path.isdir('/home') else ())}
    homes = {h for h in map(os.path.realpath, homes) if h != '/' and os.path.isdir(h)}; tops = [h for h in homes if not any(h != x and h.startswith(x + '/') for x in homes)]
    now = find.used(); rows = find.scripts(sorted(tops), more=now); seen = list(dict.fromkeys(sorted(live) + [r[2:] for r in rows]))      # 正连着的最可信
    if o['server']: seen = [p for p in seen if p[0] == o['server']] + ([] if any(p[0] == o['server'] for p in seen) else [(o['server'], 5678)]) + [p for p in seen if p[0] != o['server']]
    rows, o['doubt'] = find.sort_out(rows, now, dirs, tops)
    names = list(dict.fromkeys(p[0] for p in seen))[:8]; main = seen[0] if seen else None
    how = 'route' if route.root() and any(k.have() for k in route.KINDS) else 'script' if rows else 'manual'
    return names, main, rows, how


WHAT = '装好以后，你的游戏会先经过这台服务器上的小程序，画面放到一个网址上，手机和电脑都能看。\n只看不操作，密码不会出现在画面里。以后有新版会自己换上，随时可以卸载恢复原样。\n'


def opened():
    """加入码：从环境里拿，拿到就抹掉，免得传给后面起的程序。→ 内容，没有给就是 None。"""
    t = os.environ.pop('PMXKX_PASS', None)
    if t == '-': t = sys.stdin.readline()                     # 转成管理员时从管道里来，不进命令行
    if not (t or '').strip(): return None, ''
    k = ticket.read(t)
    if not k: cli.die('那段加入码不完整或者抄错了，请把那一整行重新复制一次。什么都没有改动。')
    return k, t.strip()


def rows_text(rows):
    """一个文件一行；十几个角色存在一起的，只报几处。"""
    by = {}
    for r in rows: by.setdefault(r[0], []).append(r[1])
    return ''.join('  %s %s\n' % (p, '第 %s 行' % '、'.join(map(str, dict.fromkeys(n))) if len(n) < 6 else '一共 %d 处' % len(n)) for p, n in by.items())


def doubt_text(o, rows):
    """写着游戏地址、但拿不准的文件：说清楚不动它们，和怎么让它认出来。"""
    xs = o.get('doubt') or []
    if not xs: return ''
    t = '\n下面这些里面也写着游戏地址，拿不准是不是平时在用的，不会动它们：\n' + ''.join('  %s（%s）\n' % x for x in xs[:8]) + ('  另外还有 %d 个。\n' % (len(xs) - 8) if len(xs) > 8 else '')
    return t + ('有平时在用的，就像平时那样打开 TinTin++ 登录，再把安装那一行粘贴一次。\n' if rows else '要让它认出来：先不装，像平时那样打开 TinTin++ 登录，再把安装那一行粘贴一次。\n')


def edit(rows, to):
    """改脚本：先存记录再动文件。没改成的说清楚。→ 改了几个文件"""
    was = cli.get('scripts') or []; done, bad = find.change(rows, to, lambda log: cli.put('scripts', log + was))
    if bad: say('\n这几个脚本没有改成，原样没动：\n' + ''.join('  %s（%s）\n' % x for x in bad) + '把里面的游戏地址换成 127.0.0.1 ，后面的数字换成 %s 。' % '、'.join('%d（原来连 %s %d 的）' % (p, h, g) for (h, g), p in to.items()))
    return len(done)


def agree(o, names, rows, how):
    """→ 问来的服务器地址（没问就是 None）。不答应就退出。"""
    text = '\n' + WHAT + (cli.public_text(o['pass']) if o['pass'] else '') + ('\n要把脚本里的游戏地址改成先到小程序，一共这几行（只动地址那几个字，先备份，卸载时还原）：\n%s' % rows_text(rows) if how == 'script' else '') + (doubt_text(o, rows) if how != 'route' else '')
    if names:
        if o['yes']: say(text); return None
        x = cli.ask(text + '\n输入 y 回车就开始装： ')
        if x is None: cli.die(text + '\n没有装：要你点头才行。在安装那一行最后加上 --yes 再运行一次。')
        if not x: say('没有装，什么都没有改动。'); sys.exit(0)
        return None
    try:
        with open('/dev/tty', 'r+b', 0) as f:
            f.write((text + '\n没找到你平时连的是哪个游戏服务器。输入它的地址回车就开始装，直接回车是不装： ').encode()); t = f.readline().decode('utf-8', 'replace').strip()
    except OSError: cli.die('没找到你平时连的是哪个游戏服务器，没有装。在安装那一行最后加上 --server 你的游戏服务器地址 --yes 再运行一次。')
    if t.lower() in ('', 'n', 'no', 'q'): say('没有装，什么都没有改动。'); sys.exit(0)
    t, why = find.address(t) if '.' in t else (None, '“%s”不像服务器地址。' % t)
    if why: cli.die(why + '\n没有装，什么都没有改动。')
    return t


def put_in(src, DIR):
    """把这一版放到 v/<版本>。"""
    with open(os.path.join(src, 'VERSION')) as f: v = f.read().strip()
    if not re.match(r'[\w.\-]+\Z', v): cli.die('这个包不对，没有安装。')
    for d in ('', 'v', 'bin'): os.makedirs(os.path.join(DIR, d), exist_ok=True); os.chmod(os.path.join(DIR, d), 0o755)
    os.makedirs(os.path.join(DIR, 'run'), mode=0o700, exist_ok=True); to = os.path.join(DIR, 'v', v)
    if not os.path.isdir(to):
        tmp = os.path.join(DIR, 'v/.set'); shutil.rmtree(tmp, True); shutil.copytree(src, tmp)
        for at, _, fs in os.walk(tmp):
            os.chmod(at, 0o755)
            for f in fs: p = os.path.join(at, f); os.chmod(p, 0o755 if os.access(p, os.X_OK) else 0o644)
        os.replace(tmp, to); os.sync()
    return v


def again(o, DIR):
    """已经装过：换成这一版，别的都不动。"""
    import update
    own.settle(DIR); old, conf = disk.now(DIR), cli.get('conf')
    with open(os.path.join(o['src'], 'VERSION')) as f: v = f.read().strip()
    if update.when(v) > update.when(old) or not os.path.exists(os.path.join(DIR, 'now/app/guard.py')):
        put_in(o['src'], DIR)
        if cli.guarding(): cli.put('want', {'version': v}); cli.settle(v)
        else: disk.flip(DIR, v); say('已经换成 %s 。' % v)
    else: say('已经是最新版 %s 。' % old)
    if o['server'] and o['server'] not in conf['servers']: say('要换游戏服务器，请先 pmxkx-view uninstall 再装。')
    k = o['pass']; j = cli.joined()
    if k and not (j and (j['site'], j['code']) == (k['site'], k['code']) and (cli.get('guard') or {}).get('joined') == 'on'):
        same = j and j['site'] == k['site']                       # 已经答应过公开到这个网页的，换码、重试都不用再问
        x = True if o['yes'] or same else cli.ask(cli.public_text(k) + '\n输入 y 回车就加入： ')
        if x is None: cli.die(cli.public_text(k) + '\n没有加入：要你点头才行。把那一行最后的 sh 换成 sh -s -- --yes 再运行一次。')
        if x: cli.enter(k)
        else: say('没有加入，别的照旧。')
    cli.guarding() or cli.launch(); rise(DIR); finish(o, conf); say(); cli.start([])


def rise(DIR):
    """等画面起来。系统的 Python 起不来就换自带的，再试一次。"""
    if cli.ready(30): return True
    if own.mine(DIR): return False
    say('系统的 Python 打不开画面程序，换自带的再试一次……')
    if not own.pick(os.path.join(DIR, 'now'), DIR, 'own'): return False
    sys.executable = own.python(DIR); cli.halt(); cli.launch(); return bool(cli.ready(30))


def finish(o, conf):
    """脚本里还有直接连游戏的地方（上次没装完，或者旧版没认出来）：画面好了就补上，不然角色不经过小程序。"""
    if conf.get('how') == 'route' or not cli.ready(30): return
    to = {(h, g): p for p, h, g in conf['listen']}; rows = [r for r in look(o)[2] if r[2:] in to]
    if not rows: return
    if not o['yes'] and not cli.ask('\n脚本里还有直接连游戏的地方，角色不会出现在画面里。要改成先到小程序（先备份，卸载时还原）：\n%s\n输入 y 回车就改： ' % rows_text(rows)): return say('脚本没有改，角色暂时不会出现在画面里。要改就把那一行再粘贴一次。')
    if edit(rows, to): conf['how'] = 'script'; cli.put('conf', conf); say('脚本改好了。')


def leave_old(DIR, yes):
    """最早的那种装法：停掉，文件夹腾出来。"""
    run = lambda *a: subprocess.run([sys.executable, '-I', '-B', os.path.join(DIR, 'app/cli.py')] + list(a), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=dict(os.environ, PMXKX_RUN=os.path.join(DIR, 'run')))
    n = run('status', '--count').stdout.decode().strip()
    if n not in ('', '0') and not yes and not cli.ask('装过老版本，现在有 %s 个角色在线，换新版会让他们断线一次。\n确定吗？输入 y 回车： ' % n): cli.die('没有动。等他们下线再来，或者在安装那一行最后加上 --yes 。')
    if run('stop', '--yes').returncode: cli.die('老版本停不下来，没有动。')


def main(args):
    k, raw = opened(); o = options(args); o['pass'] = k; up = os.path.expanduser('~/.local/share/pmxkx-view'); root = os.geteuid() == 0; asked = os.environ.get('PMXKX_DIR')
    mine = asked or ('/opt/pmxkx-view' if root else up)
    if not root and not asked and not os.path.exists(os.path.join(up, 'now')) and not os.environ.get('PMXKX_NOROOT') and shutil.which('sudo') and (cli.quietly('sudo', '-n', 'true') or subprocess.CompletedProcess([], 1)).returncode == 0:
        keep = ['%s=%s' % (k, os.environ[k]) for k in ('SSH_CONNECTION',) if k in os.environ] + ['PMXKX_USER=' + cli.ssh()['user'], 'HOME=' + os.path.expanduser('~')]
        sys.stdout.flush(); sys.exit(subprocess.run(['sudo', '-n', 'env'] + keep + (['PMXKX_PASS=-'] if k else []) + [sys.executable, '-I', '-B', os.path.abspath(__file__)] + args, **({'input': raw.encode() + b'\n'} if k else {})).returncode)
    if not root and os.path.isdir('/opt/pmxkx-view/v') and not asked and not os.path.exists(os.path.join(up, 'now')): cli.die('这台服务器上已经用管理员身份装过了，你的角色也算在里面，不用再装。\n还没有看到你的角色，就让 TA 退出游戏，再登录一次。')
    DIR = cli.DIR = mine; os.environ['PMXKX_DIR'] = DIR; flat = next((d for d in (DIR,) + (() if asked else (up,)) if os.path.exists(os.path.join(d, 'app/cli.py'))), None)
    if os.path.exists(os.path.join(DIR, 'now')) and cli.get('conf'): return again(o, DIR)
    if os.path.isdir(DIR) and os.listdir(DIR) and flat != DIR and not os.path.isdir(os.path.join(DIR, 'v')): cli.die('%s 已经存在，但不是这个程序装的，没有动它。先把它移走再装。' % DIR)

    if flat and not o['server']:
        try:
            with open(os.path.join(flat, 'run/server')) as f: o['server'] = find.address(f.read().strip())[0]
        except OSError: pass
    names, main, rows, how = look(o); t = agree(o, names, rows, how)
    if t: names, main = [t], (t, 5678)
    if flat:
        leave_old(flat, o['yes']); shutil.rmtree(flat); old = os.path.expanduser('~/.local/bin/pmxkx-view')
        if os.path.islink(old) and not os.path.exists(old): disk.drop(old)
    say('\n正在装，要一两分钟……')
    v = put_in(o['src'], DIR); disk.flip(DIR, v)
    own.settle(DIR)
    port = o['port'] or free(5678, '127.0.0.1', 10000 // 4); listen = [[port, main[0], main[1]]]; web = o['web'] or free(8760, '0.0.0.0', 1, (port,))
    if how == 'script':
        for a in dict.fromkeys(r[2:] for r in rows):
            if a != tuple(main): listen.append([free(5679, '127.0.0.1', 1, [x[0] for x in listen] + [web]), a[0], a[1]])
        listen = listen[:20]
    link = '/usr/local/bin/pmxkx-view' if root and not asked else os.path.expanduser('~/.local/bin/pmxkx-view')
    conf = {'listen': listen, 'web': web, 'share': o['share'], 'how': how, 'auto': True, 'servers': names, 'code': cli.new_code(), 'ssh': cli.ssh(), 'link': link}
    more = disk.load(os.environ.get('PMXKX_CONF') or '/-') or {}; conf.update(more); k and cli.put('join', ticket.enter(k, None)); cli.put('conf', conf)      # PMXKX_CONF 只在测试时用
    os.makedirs(os.path.dirname(link), exist_ok=True)
    if os.path.islink(link) or not os.path.exists(link): disk.drop(link); os.symlink(DIR + '/now/pmxkx-view', link)
    else: say('%s 已经是别的文件，没有动它。' % link)
    missed = None
    if conf['share'] == 'link' and not k:
        import tunnel
        missed = why = tunnel.fetch(DIR, conf.get('cf'))
        if why: conf['share'] = 'open'; cli.put('conf', conf); disk.note(DIR, '看画面的网址：' + why)
    boots = cli.boot(); cli.launch()
    if not rise(DIR): cli.die('这台服务器暂时装不了：画面程序打不开。游戏不受影响，照常玩。\n' + cli.trouble() + '修好的新版出来以后会自己换上，不用卸载。换好后把安装那一行再粘贴一次。\n运行记录在 %s' % cli.at('log.txt'))
    if how == 'route':                                        # 规则加不上，退到改脚本
        for _ in range(60):
            if (cli.get('guard') or {}).get('on'): break
            time.sleep(.3)
        else:
            how = conf['how'] = 'script' if rows else 'manual'; cli.put('conf', conf)
            if rows and not o['yes'] and not cli.ask('\n这台服务器不让小程序直接接上游戏，要改一下脚本里的游戏地址（先备份，卸载时还原）：\n%s\n输入 y 回车就改： ' % rows_text(rows)): how = conf['how'] = 'manual'; cli.put('conf', conf)
    if how == 'script':
        if not edit(rows, {(h, g): p for p, h, g in listen}): how = conf['how'] = 'manual'; cli.put('conf', conf)
    url = None
    if conf['share'] == 'link' and not (k and cli.entered()):
        if k:
            import tunnel
            say(cli.why(cli.get('guard')) + '\n先给你开一个自己的网址，要一两分钟……'); missed = tunnel.fetch(DIR, conf.get('cf'))
        if not (not missed and cli.waiting(conf) or k): conf['share'] = 'open'; cli.put('conf', conf); time.sleep(2.5)
    url, first = cli.address(conf, cli.get('guard') or {})
    if conf['share'] == 'open': say('\n自动网址在这台服务器上用不了，要自己放行一次（只做一次）：\n\n%s\n\n做完用手机或电脑打开这个网址：\n\n  %s\n%s\n这种办法没有加密。\n不想放行的话，过一小时输入 pmxkx-view link ，再试一次自动网址，有时只是对方一时忙。\n两样都不行就输入 pmxkx-view local ，用自己电脑上的命令行看。' % (cli.door(conf), url, first))
    elif conf['share'] == 'local': say('\n' + first + '\n  ' + url)
    elif url: say('\n装好了。做完最后一步，用手机或电脑打开这个网址：\n\n  ' + url + ('\n\n点角色名字旁边的“换人”，在“朋友的”下面找你的角色。' if cli.site(conf, cli.get('guard')) else ''))
    else: say('\n程序装上了，但还没有连通，看不到画面，会一直自动重试。过几分钟输入 pmxkx-view 看。')
    if missed: import tunnel; say('\n自动网址要用的程序%s，每小时会自动再试。\n' % missed + tunnel.by_hand())
    if how == 'manual': say('\n还差一步，在这台服务器上做：把客户端脚本里 #session 那一行的地址 %s 换成 127.0.0.1 ，后面的数字写 %d 。' % (main[0], port))
    say((cli.OPEN if cli.site(conf, cli.get('guard')) else '谁拿到这个网址都能看，别发到群里。') + '以后想再看网址，输入 %s' % ('pmxkx-view' if any(os.path.realpath(os.path.join(p, 'pmxkx-view')) == os.path.realpath(link) for p in os.environ.get('PATH', '').split(':')) else link))
    if not boots: say('这台服务器重启以后，要输入一次 pmxkx-view 才会再打开。')
    say('\n最后一步，必须做，不做就看不到画面：\n' + cli.last(conf, find.direct()))


if __name__ == '__main__':
    cli.speak(); os.umask(0o077)
    try: main(sys.argv[1:])
    except KeyboardInterrupt: sys.exit(130)
