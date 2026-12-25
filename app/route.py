"""接线（要 root）：在这台机器上加一条自己的规则，把发往游戏的连接先交给小程序。

规则自己会过期：看护每 5 秒续一次，15 秒没人续就失效，游戏连接照常直达。
小程序自己发出的连接带记号，规则放过它。只碰名叫 pmxkx_view 的这一份，别的规则一概不动。
"""
import os, re, shutil, subprocess, time

NAME, PORTS, MARK, ASK, LIFE = 'pmxkx_view', '5678,5000,6000', '0x706d', '192.0.2.1', 15
SEEN = '/proc/net/xt_recent/' + NAME
ENV = {'PATH': '/usr/sbin:/usr/bin:/sbin:/bin:/usr/local/sbin:/usr/local/bin', 'LC_ALL': 'C'}
tool = lambda n: shutil.which(n, path=ENV['PATH'])


def run(*a, **k):
    """→ (成没成, 输出)"""
    try: p = subprocess.run(a, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=ENV, timeout=15, input=(k.get('text') or '').encode()); return p.returncode == 0, p.stdout.decode('utf-8', 'replace')
    except (OSError, subprocess.SubprocessError) as e: return False, str(e)


class Nft:
    name = 'nft'

    def have(self): return bool(tool('nft'))

    def put(self, port, ips):
        """一次提交：要么整份换好，要么不动。"""
        l = ', '.join('%s timeout %ds' % (i, LIFE) for i in sorted(set(ips) | {ASK}))
        return run('nft', '-f', '/dev/stdin', text='''add table ip %(n)s
delete table ip %(n)s
table ip %(n)s {
  set game { type ipv4_addr; flags timeout; elements = { %(l)s } }
  chain out { type nat hook output priority -100; policy accept; ip daddr @game tcp dport { %(p)s } meta mark != %(m)s redirect to :%(to)d; }
}
''' % {'n': NAME, 'l': l, 'p': PORTS, 'm': MARK, 'to': port})

    def keep(self, ips):
        """续期：先删后加，同一次提交里完成，中间没有空档。"""
        l = sorted(set(ips) | {ASK}); e = ', '.join('%s timeout %ds' % (i, LIFE) for i in l); t = 'ip %s game' % NAME
        return run('nft', '-f', '/dev/stdin', text='add element %s { %s }\ndelete element %s { %s }\nadd element %s { %s }\n' % (t, e, t, ', '.join(l), t, e))[0]

    def drop(self):
        if self.have(): run('nft', 'delete', 'table', 'ip', NAME)

    def there(self): return self.have() and run('nft', 'list', 'table', 'ip', NAME)[0]


class Iptables:
    """老系统：靠 recent 模块记“最近续过期”，不续就不再匹配。没有这个模块就不用它。"""
    name = 'iptables'

    def have(self): return bool(tool('iptables'))

    def rule(self, port): return ['OUTPUT', '-p', 'tcp', '-m', 'multiport', '--dports', PORTS, '-m', 'mark', '!', '--mark', MARK, '-m', 'recent', '--name', NAME, '--rcheck', '--rdest', '--seconds', str(LIFE), '-m', 'comment', '--comment', NAME, '-j', 'REDIRECT', '--to-ports', str(port)]

    def put(self, port, ips):
        self.drop(); ok, out = run('iptables', '-w', '5', '-t', 'nat', '-I', *self.rule(port))
        if ok and not self.keep(ips): self.drop(); return False, '续不了期'
        return ok, out

    def keep(self, ips):
        try:
            for i in set(ips) | {ASK}:
                with open(SEEN, 'w') as f: f.write('+%s\n' % i)
            return True
        except OSError: return False

    def mine(self):
        """自己加的那几条，按系统列出来的原样。"""
        ok, out = run('iptables', '-w', '5', '-t', 'nat', '-S', 'OUTPUT') if self.have() else (False, '')
        return [l.split() for l in out.splitlines() if re.search(r'--comment "?%s"?(\s|$)' % NAME, l)]

    def drop(self):
        for l in self.mine():
            if run('iptables', '-w', '5', '-t', 'nat', '-D', *[x.strip('"') for x in l[1:]])[0]: continue
            n = self.at()                                            # 有的版本（1.8.11）按原文认不出带 recent 的规则，改按第几条删
            if n: run('iptables', '-w', '5', '-t', 'nat', '-D', 'OUTPUT', str(n))

    def at(self):
        """自己的规则现在排第几条；没有就是 0。"""
        l = [x.split() for x in run('iptables', '-w', '5', '-t', 'nat', '-S', 'OUTPUT')[1].splitlines() if x.startswith('-A OUTPUT ')]; m = self.mine()
        return next((i for i, x in enumerate(l, 1) if x in m), 0)

    def there(self): return bool(self.mine())


KINDS = (Nft(), Iptables())


def drop():
    """撤掉。看护刚停时，它的续期命令可能还没跑完，会撞上，所以没撤掉就多试几次。"""
    for _ in range(10):
        for k in KINDS: k.drop()
        if not there(): return
        time.sleep(.3)


def there(): return any(k.there() for k in KINDS)
def root(): return os.geteuid() == 0
