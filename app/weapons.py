"""别人手里拿的是什么：只看游戏文字。

take(句子)   抽出、放下、脱手、夺走这类句子 → (谁, 兵器名)；兵器名是 None 表示手里空了
seen(句子)   出手的句子里写到自己手里的兵器 → 名字；没写返回 None
guess(类别, 句子)  文字没写兵器名时，按招式类别该拿哪一类 → 类别；拳脚、指爪、掌法、暗器和比喻不猜
kind_of(名字) 兵器名 → 类别
"""
import re
KINDS = [('whip', '拂尘|鞭|绫|软索'), ('wheel', '轮|钹'), ('music', '箫|笛|琴|琵琶'), ('bow', '弓'), ('sword', '剑'), ('blade', '刀|匕首'), ('staff', '杖|棍|棒'), ('hammer', '锤|杵'), ('spear', '枪|戟|矛'), ('axe', '斧'), ('hook', '钩'), ('dart', '镖|针|石子')]
KINDS = [(k, re.compile(r)) for k, r in KINDS]
NOT = re.compile('鞘|谱|经$|诀|战衣|护手|战靴|战帽|令$')
_W = '剑|刀|杖|棍|棒|鞭|锤|枪|戟|斧|琴|箫|笛|轮|钩|弓|针'
PLAIN = '鬼头刀|钢[剑刀杖斧鞭棍]|铁[剑棍杖锤枪]|长[剑鞭枪刀棍]|短[剑刀]|大[刀斧]|单刀|竹[剑棒杖]|木[剑棍杖]|弯刀|戒刀|匕首|拂尘|金轮|法轮|银针'
_NAME = '(?:%s|[\\u4e00-\\u9fff]{2}(?:%s)|[\\u4e00-\\u9fff]{1,2}[剑刀杖鞭])' % (PLAIN, _W)
_WHO = '^(?P<who>[^，。！\\s「」『』“”〖〗：:【】]{1,14}?)'
_IT = '(?P<it>[^，。！\\s「」『』“”的]{1,8}?)'
TAKE = [re.compile(_WHO + r) for r in ('「[^」]{1,4}」的?一声.{0,14}?(?:抽出|拔出|亮出)(?:一)?.?' + _IT + '(?:握|拿)在手中。?$', '(?:抽出|拔出|亮出|掏出|从.{1,6}?里?(?:掏出|抽出|拿出))一.' + _IT + '(?:握|拿)在手中。?$', '装备' + _IT + '作武器。?$', '纵身上前，将飞旋的' + _IT + '收回', '久战不下，?.{0,10}?左手拔出' + _IT + '助攻')]
DROP = [re.compile(_WHO + r) for r in ('(?:将|把)手中的?.{1,8}?(?:插回|收回|放回|收入)', '放下手中的?.{1,8}?。?$', '大喝一声将手中急转着的.{1,8}?脱手掷出', '手指一麻，.{1,8}?脱手')]
STOLEN = re.compile('(?:招[，, ]*)(?P<who>[^，。\\s]{1,14}?)顿时觉得眼前一花，手腕一麻，手中.{1,8}?脱手而出')
SELF = re.compile('^(?:你|只见你)')

def kind_of(name):
    if not name or NOT.search(name):
        return None
    return next((k for k, r in KINDS if r.search(name)), None)

def take(t):
    """拿起或放下兵器的句子 → (谁, 名字或 None)；不是这类句子返回 None。"""
    if SELF.match(t):
        return None
    for r in DROP:
        m = r.match(t)
        if m:
            return (m['who'], None)
    m = STOLEN.search(t)
    if m:
        return (m['who'], None) if m['who'] != '你' else None
    for r in TAKE:
        m = r.match(t)
        if m and kind_of(m['it']):
            return (m['who'], m['it'])
    return None
QUOTE = re.compile('「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"')
YOURS = re.compile('(?:你|向[^，。！]{1,14}?)(?:手中)?的?(?:%s)|你手中的?.{1,8}?(?=[，。！])' % _NAME)
HELD = re.compile('(?:手中的?|手执|手持|手握|手提|掌中的?|右手的?|左手的?|双手(?:握着?|舞动)|带动|挥舞着?|挥动|挥起|舞动|舞起|举起|抡起|提起|挺起|倒转|横过|一[摆抖振挺]手中)(?:一[把柄根条只支])?(?P<it>%s)' % _NAME)
MOVING = re.compile('(?:^|[，。！])(?P<it>[\\u4e00-\\u9fff]{2}(?:%s))(?=微微|轻轻|直指|直击|化[做作]|横扫|一[沉抖闪]|在半空|左右|陡然)' % _W)
BOW = re.compile('张弓搭箭|拉的弓|取箭上弦|羽箭(?:已到|飞一般)')
BARE = re.compile(PLAIN)
FALSE = re.compile('无形|掌|指|化作|化为|如|似|为剑|作剑|为刀|作刀|剑诀|一.?[剑刀]$|^[这那此其数几两三四五六七八九十]|连|出|的|将|向|[剑刀杖鞭]{2}|^[一把]')

def seen(t, who=''):
    """出手的句子里写到的、他自己手里的兵器。招名、对方的兵器、“无形刀”一类不算。"""
    s = QUOTE.sub('', t)
    if who:
        s = s.replace(who, '')
    s = YOURS.sub('', s)
    for m in HELD.finditer(s):
        if not FALSE.search(m['it']):
            return m['it']
    m = BARE.search(s)
    if m:
        return m[0]
    m = MOVING.search(s)
    if m and (not FALSE.search(m['it'])):
        return m['it']
    return '弓' if BOW.search(s) else None
CAN = {'sword', 'blade', 'staff', 'spear', 'whip', 'hammer', 'axe', 'wheel'}
LIKE = re.compile('[如似若][^，。！]{0,3}|戟指|重锤|锤去')
HANDS = re.compile('并指|[十五]指|并拢食指')

def guess(kind, text):
    """没写兵器名时该拿哪一类：句子去掉招名和比喻以后，还得真提到这类兵器。"""
    s = LIKE.sub('', QUOTE.sub('', text))
    return kind if kind in CAN and (not HANDS.search(s)) and kind_word(kind).search(s) else None

def kind_word(kind):
    return next((r for k, r in KINDS if k == kind))
