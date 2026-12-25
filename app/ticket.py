"""开通码：一段字，里面是固定网址那条隧道自己的凭据。只在这台机器上用，不显示、不写日志、不进命令行。"""
import base64, hashlib, json, re

NAME = re.compile(r'(?=.{4,100}\Z)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\Z')
KEYS = ('host', 'site', 'account', 'tunnel', 'secret')      # 数据走哪个地址、给人看的网址、下面三样是隧道的


def tail(b): return hashlib.sha256(b'pmxkx-view' + b).digest()[:6]


def right(d):
    try: secret = base64.b64decode(d['secret'], validate=True)
    except (ValueError, KeyError, TypeError): return False
    return all(isinstance(d.get(k), str) for k in KEYS) and bool(NAME.match(d['host']) and NAME.match(d['site']) and re.match(r'[0-9a-f]{32}\Z', d['account']) and re.match(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\Z', d['tunnel'])) and 32 <= len(secret) <= 64


def make(d):
    if not right(d): raise ValueError('内容不对')
    b = json.dumps([1] + [d[k] for k in KEYS], separators=(',', ':')).encode(); return base64.urlsafe_b64encode(b + tail(b)).decode().rstrip('=')


def read(t):
    """→ 内容；抄漏了、抄错了、不认识，都是 None。"""
    t = (t or '').strip()
    if not re.match(r'[A-Za-z0-9_-]{100,600}\Z', t): return None
    try: b = base64.urlsafe_b64decode(t + '=' * (-len(t) % 4)); l = json.loads(b[:-6].decode()) if tail(b[:-6]) == b[-6:] else None
    except ValueError: return None
    if not isinstance(l, list) or len(l) != 6 or l[0] != 1: return None
    d = dict(zip(KEYS, l[1:])); return d if right(d) else None


def tag(d): return hashlib.sha256(json.dumps([d.get(k) for k in KEYS]).encode()).hexdigest()[:12]
def creds(d): return json.dumps({'AccountTag': d['account'], 'TunnelID': d['tunnel'], 'TunnelSecret': d['secret']})
def public(d, port): return {'port': port, 'site': d['site'], 'hosts': [d['host']], 'sites': ['https://' + d['site'], 'https://www.' + d['site']]}
