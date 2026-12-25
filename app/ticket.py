"""加入码：一段字，里面是大家共用的那个网页的地址和进门的码，所有朋友拿到的都一样。只在这台机器上用，不显示、不写日志、不进命令行。"""
import base64, hashlib, json, re, secrets, time

NAME = re.compile(r'(?=.{4,100}\Z)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\Z')
CODE = re.compile(r'[A-Za-z0-9_-]{24,64}\Z')


def tail(b): return hashlib.sha256(b'pmxkx-view' + b).digest()[:6]
def right(d): return isinstance(d, dict) and all(isinstance(d.get(k), str) and bool(r.match(d[k])) for k, r in (('site', NAME), ('code', CODE)))
def fresh(): return secrets.token_urlsafe(24)                     # 这台服务器自己的身份、进门的码，都是这样来的


def make(d):
    if not right(d): raise ValueError('内容不对')
    b = json.dumps([2, d['site'], d['code']], separators=(',', ':')).encode(); return base64.urlsafe_b64encode(b + tail(b)).decode().rstrip('=')


def read(t):
    """→ {site, code}；抄漏了、抄错了、不认识，都是 None。"""
    t = (t or '').strip()
    if not re.match(r'[A-Za-z0-9_-]{50,400}\Z', t): return None
    try: b = base64.urlsafe_b64decode(t + '=' * (-len(t) % 4)); l = json.loads(b[:-6].decode()) if tail(b[:-6]) == b[-6:] else None
    except ValueError: return None
    if not isinstance(l, list) or len(l) != 3 or l[0] != 2: return None
    d = {'site': l[1], 'code': l[2]}; return d if right(d) else None


def enter(k, was):
    """要存下来的那一份。身份头一次加入时自己生成，以后一直是它；at 变了就马上重连一次。"""
    own = (was or {}).get('own'); return {'site': k['site'], 'code': k['code'], 'own': own if isinstance(own, str) and CODE.match(own) else fresh(), 'on': True, 'at': int(time.time() * 1000)}


def valid(d): return right(d) and d.get('on') is True and isinstance(d.get('own'), str) and bool(CODE.match(d['own']))
