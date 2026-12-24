"""招式识别表：哪句文字是哪一招、算不算绝招、属于哪类动效。新招在这里加一行。

ARTS 每行：编号、招名、动效类别、是否绝招、起手文字（正则，取自实录和脚本）。可选：
  multi  一次施展带出一串攻击，until 是收招文字
  follow 接着上一招的后续动作，不单独报招名
动效长什么样不在这里，见 web/js/effects.js。
"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import re

def _a(id, name, style, ult, start, kind=None, **k):
    return _or({'id': id, 'name': name, 'style': style, 'ult': ult, 're': re.compile(start), 'kind': kind}, k)
ARTS = [_a('qiankun', '一指乾坤', 'lockfinger', True, '绝技「一指乾坤」', 'finger'), _a('jianqi', '剑气纵横', 'swordqi', True, '依次施展数路指法，道道剑气', 'finger', multi=True, until='剑气也随之消失'), _a('fugu', '附骨缠身', 'grapple', True, '缠身而上左手一探', 'claw'), _a('hubo', '双手互博', 'dual', True, '使出「双手互[博搏]之术」，双手同时出招', 'inner'), _a('liumai', '六脉神剑', 'swordqi', False, '剑谱中的六路剑法一一涌向|「六脉神剑」使得奥妙无方', 'finger'), _a('xiuluo', '修罗焰', 'firepalm', True, '狂催真气注入掌中', 'palm'), _a('fofa', '佛法无边', 'palm', True, '「佛法无边」，幻出无数掌影', 'palm'), _a('fen', '焚心以火', 'firepalm', True, '使出一招「焚心以火」', 'palm'), _a('honglian', '红莲火', 'lotus', True, '「红莲火」绝技', 'inner'), _a('kuangdao', '血祭狂刀', 'bloodblade', True, '手中的刀，血光一闪', 'blade', multi=True), _a('xueqi', '血气熏人', 'bloodmist', False, '运功逼出.{1,10}上的血气熏得', 'blade'), _a('fanchang', '梵唱', 'music', True, '歌声如梵唱般', 'music'), _a('tianma', '天马行空', 'dash', True, '如天马跃空而行', 'leg'), _a('feizhang', '飞杖降魔', 'flystaff', True, '急转着的.{1,8}脱手掷出', 'staff'), _a('feizhang_push', '飞杖续推', 'flystaff', False, '飘身赶上.{1,8}伸掌在杖尾一推', 'staff', follow=True), _a('feizhang_fly', '飞杖', 'flystaff', False, '^突然间.{1,8}?自行向.{1,14}?的.{1,4}?猛然飞撞', 'staff', follow=True)]
ULT = re.compile('绝技「([^」]{1,8})」|「([^」]{1,8})」绝技')
NAMED = {n: ('finger', 'swordqi') for n in ('少商剑', '商阳剑', '中冲剑', '关冲剑', '少冲剑', '少泽剑')}
NAMED = _or(NAMED, {n: ('palm', 'firepalm') for n in ('火焰刀', '白佛光度', '火内莲花', '双龙吐焰', '刀山火海', '六道轮回', '风火无边')})
INNER = [('up', re.compile('^(.{1,14}?)双手平举过顶，运起(.{1,8}?)，全身笼罩')), ('up', re.compile('^(.{1,14}?)徒然凌空跃起.*念起「(降妖伏魔咒)」')), ('shield', re.compile('^(.{1,14}?)双掌一拜下，身上衣服便即微微鼓起，(真气流转)，护住了全身')), ('end', re.compile('^(你)的「?(.{1,8}?)」?(?:运行完毕|运功完毕)')), ('breath', re.compile('^(.{1,14}?)(?:深深吸了几口气，(?:脸色|精神)看起来好多了|长长地舒了一口气)()'))]
SOUND = re.compile('「[^」]{1,4}」[地的]?(?:一(?:声|响)|作响)')
TALK = re.compile('不能使用|无法施展|才能用|只能在|正在使用|又能施展|尚未|还没有|没有学')
CHAIN = re.compile('得势不饶人，对.{1,14}展开连续攻击')
FOOTWORK = re.compile('使出一招「((?:心|佛|莲|金刚|大安|誓言)空)」')

def find(text):
    """这句话是哪一招的起手；认不出返回 None。"""
    for a in ARTS:
        if a['re'].search(text):
            return a
    m = ULT.search(text)
    if m and (not TALK.search(text)):
        n = m[1] or m[2]
        return {'id': None, 'name': n, 'style': None, 'ult': True, 'kind': None}
    return None
