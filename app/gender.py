"""每个人是男是女、多大年纪，给网页挑人物图用。只认游戏原文里写明的，认不出就不写，不猜。

依据从强到弱（都来自真实记录，见 docs/looks.md）：
  1. 老板在内网界面改过的
  2. 资料卡（score）的“性别”“年龄”；在线名单（who -l）里头衔的括号：【】是男，〖〗是女
  3. 句子里的代词：“某某一声惨嚎，她的……”。当场看见就记下
  4. 以前的记录里代词写明的人，收在 SHE
  5. 名字和称号里的称呼：师太、姑娘、婆婆、和尚、老汉……只用在游戏里的人物身上；别的玩家的名字是自己起的，不算
  6. 原著里有名有姓的人物，收在 STARS
要补人就加在 SHE、STARS 或 CALLED 里。"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import gzip, json, os, re
LOOK = {'gender': ('m', 'f'), 'age': ('teen', 'young', 'middle', 'old'), 'hair': ('topknot', 'crown', 'loose', 'ponytail', 'bun', 'twin-bun', 'long', 'bald', 'cap'), 'beard': ('none', 'short', 'long'), 'face': ('fair', 'tan', 'ruddy'), 'dye': ('white', 'grey', 'black', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown')}
SEX = {'男性': 'm', '女性': 'f'}
MOST = 5000
FOE = re.compile('^.{1,3}[婆爷]$')
SHE = set('夏听蝉 小菊 小道姑 摆夷女子 梅超风 白衣少女 竹剑 纺纱女 静心师太 高三娘子 欲死欲仙 林疏影 百里十婆'.split())
STARS = {'teen': '曲非烟 沐剑屏 双儿 小昭 钟灵 阿碧 李文秀 仪琳 丁当 郭襄', 'young': '小龙女 黄蓉 周芷若 赵敏 纪晓芙 丁敏君 贝锦仪 韩小莹 郭芙 程英 程瑶迦 岳灵珊 王语嫣 木婉清 阿朱 阿紫 任盈盈 苏荃 方怡 袁紫衣 朱九真 武青婴 詹春 崔莺莺 霍青桐 骆冰 李沅芷 周绮 郑萼 秦绢 刘菁 仪和 仪文 仪清 仪质 梅剑 兰剑 菊剑 阿拉木罕 陆无双 公孙绿萼 完颜萍 耶律燕 香香公主 温青青 蓝凤凰 穆念慈 李莫愁 班淑娴', 'middle': '殷素素 梅超风 叶二娘 李秋水 林朝英 甘宝宝 刀白凤 韦春芳 何红药 孙不二 阿庆嫂 桑三娘 秦红棉 阮星竹 王夫人 宁中则', 'old': '天山童姥 裘千尺 金花婆婆 灭绝'}
STAR = {n: a for a, l in STARS.items() for n in l.split()}
CALLED = [(re.compile(r), g, a) for r, g, a in (('道姑$', 'f', None), ('神尼|老尼', 'f', 'old'), ('小师太', 'f', 'young'), ('师太', 'f', 'middle'), ('尼姑|女尼', 'f', None), ('小姑娘|小丫头|小师妹|女童|女孩|小妹妹', 'f', 'teen'), ('婆$|婆婆|老太|老夫人|老大娘|奶奶|姥姥|童姥|老妇|老妪', 'f', 'old'), ('大娘|大妈|大婶|嫂|[妈娘]{2}$|.妈$|三娘|老板娘|夫人|寡妇|村妇|农妇|哑妇|仆妇|女管家', 'f', 'middle'), ('少妇|妇女|少女|姑娘|女子|女郎|女侠|女官|女弟子|仙子|仙女|圣女|小姐|公主|郡主|丫[环鬟头]|侍女|宫女|婢女|村姑|幽女|娘子|红娘|五姑$|(?<!子)女$', 'f', 'young'), ('老者|老人|老头|老汉|老丈|[^白]翁$|老伯|老僧', 'm', 'old'), ('道童|小沙弥|书童|男孩|小厮|小童', 'm', 'teen'), ('书生|公子|少爷|少年|小二|伙计|樵夫|青年', 'm', 'young'), ('.爷$|大汉|汉子|农夫|大叔|大伯|屠夫|马夫|车夫|船夫|挑夫|轿夫|渔夫|猎户|掌柜|员外|老爷|相公|管家|财主', 'm', 'middle'), ('和尚|僧|喇嘛|头陀|禅师|比丘|罗汉|方丈|道长|道士|官兵|宋兵|元兵|清兵|金兵|士兵|亲兵|武士|武将|将军|太监|衙役|捕快|侍卫|壮丁|家丁', 'm', None))]
NOT = re.compile('姑苏|女真|女儿红|婆罗门')
WHO = re.compile('([【〖])\\s*([^】〗]{1,30}?)\\s*[】〗]\\s*(\\S.{0,90}?)\\s*\\(([A-Z][A-Za-z]{1,19})\\)\\s*(?:==.*)?$')
CHAT = re.compile('闲聊|谣言|门派|帮会|队伍|系统|公告|交易|私聊|新手|江湖$')
SAID = [re.compile(r) for r in ('^(?:结果只听见)?([^，。\\s]{1,10}?)一声惨嚎，.*?([他她])的', '对([^，。\\s]{1,10}?)哼了一声，把头高高地扬了起来，不理([他她])', '刺进([^，。\\s]{1,10}?)的头部，使([他她])不由自主地退了几步')]
ANSI = re.compile('\\x1b\\[[\\d;]*[A-Za-z]')
WHOM = re.compile('[0-9a-f]{16}\\.[一-鿿·]{1,8}\\Z')
CJK = re.compile('[一-鿿·]{1,8}$')

def look(d):
    """老板改的内容，只留表里有的；什么都没有就是 None。"""
    return {k: d[k] for k in LOOK if d.get(k) in LOOK[k]} or None if isinstance(d, dict) else None

def called(name, title=''):
    """按称呼和有名人物认：(男女, 年龄段)，都可能是 None。称号里也算，“峨嵋派师太”“灵鹫宫婆婆”。"""
    if name in STAR:
        return ('f', STAR[name])
    n, t = (NOT.sub('', name), NOT.sub('', title.split('「')[0]))
    for s in (t, n) if FOE.match(name) else (n, t):
        for r, g, a in CALLED:
            if s and r.search(s):
                return (g, a)
    return ('f', None) if name in SHE else (None, None)

class Faces:
    """所有角色共用一份，存在 runtime/faces.json。里面有别的玩家的名字，不进仓库。"""

    def __init__(self, file=None):
        self.file, self.new, self.changed = (file, True, False)
        self.own, self.set, self.ids, self.names, self.friends = ({}, {}, {}, {}, {})
        if file:
            try:
                with open(file, encoding='utf-8') as f:
                    d = json.load(f)
                self.own, self.set, self.ids, self.names, self.new = (d['own'], {k: v for k, v in ((k, look(v)) for k, v in d['set'].items()) if v}, d['players'], d['names'], False)
            except (OSError, ValueError, KeyError, AttributeError, TypeError):
                pass

    def save(self):
        if not self.file or not self.changed:
            return
        self.changed = False
        d = dict(own=self.own, set=self.set, players=dict(self.ids), names=dict(self.names))
        f = os.open(self.file + '.new', _or(_or(os.O_WRONLY, os.O_CREAT), os.O_TRUNC), 384)
        with os.fdopen(f, 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False)
        os.replace(self.file + '.new', self.file)

    def keep(self, d, k, g):
        if d.get(k) == g:
            return False
        if len(d) >= MOST:
            del d[next(iter(d))]
        d[k] = g
        self.changed = True
        return True

    def read(self, t):
        """从一行字里认男女。学到新的就返回那个人的 (名字, 英文 id)。"""
        if '〗' in t or '】' in t:
            m = WHO.search(t)
            if m and (not CHAT.search(m[2])) and ('：' not in m[3]):
                return (None, m[4].lower()) if self.keep(self.ids, m[4].lower(), 'fm'[m[1] == '【']) else None
        if '他' in t or '她' in t:
            for r in SAID:
                m = r.search(t)
                if m and CJK.match(m[1]) and (m[1] != '你') and (not FOE.match(m[1])):
                    return (m[1], None) if self.keep(self.names, m[1], 'mf'[m[2] == '她']) else None
        return None

    def scan(self, file):
        """把一份存下的流水读一遍。文件可能很大，先按字节挑行。"""
        want = [w.encode() for w in ('惨嚎', '扬了起来', '不由自主', '〗', '】')]
        with (gzip.open if file.endswith('.gz') else open)(file, 'rb') as f:
            for l in f:
                if any((w in l for w in want)):
                    try:
                        d = json.loads(l)
                    except ValueError:
                        continue
                    if d.get('t') == 'line' and isinstance(d.get('s'), str):
                        self.read(ANSI.sub('', d['s']).strip())

    def mine(self, cid, name, sex, years):
        """自己的角色：资料卡读到的记住，重启后不用等。"""
        d = self.own.get(cid) or {}
        n = {**d, **({'name': name} if name else {}), **({'gender': SEX[sex]} if sex in SEX else {}), **({'years': years} if years else {})}
        if n != d:
            self.own[cid] = n
            self.changed = True
        return self.hero(cid)

    def hero(self, cid):
        d = {k: v for k, v in (self.own.get(cid) or {}).items() if k in ('gender', 'years')}
        d.update(self.set.get(cid) or {})
        return d or None

    def change(self, cid, d):
        d = look(d)
        if d:
            self.set[cid] = d
        else:
            self.set.pop(cid, None)
        self.changed = True
        return d

    def person(self, name, ident='', title='', npc=False):
        """同屏的一个人。返回只写知道的几项，什么都不知道是 None。"""
        ident = (ident or '').lower()
        for c, d in self.own.items():
            if ident == c or (not npc and name and (d.get('name') == name)):
                return self.hero(c)
        g, a = called(name, title or '') if npc or (not ident and FOE.match(name)) else (None, None)
        g2 = (self.ids.get(ident) if not npc else None) or self.names.get(name)
        if g2 and g2 != g:
            g, a = (g2, a if g is None else None)
        o = {k: v for k, v in (('gender', g), ('age', a)) if v}
        if not npc:
            o.update(self.friends.get(name) or {})
        return o or None
