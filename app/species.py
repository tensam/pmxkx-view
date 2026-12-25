"""这个对象是不是人，不是人的话是哪一种：给画面选形象用。

species(名字, 英文id, 称号, 是不是NPC) → ''（人）、'unknown'（认不出，画占位）、或下面表里的种类。
判断顺序：有门派辈分的、查清过的人名 → 中文名整个就是“修饰 + 动物”，并且地图、英文 id 或逐个看过的名单能印证 → 像人的证据 → 英文 id 里的动物词 → 认不出。
只看名字里带没带动物字是不行的：彭连虎、赵狗儿、马夫、云中鹤都是人；拼音 id 只有一个姓（ma、xiong、yang、hou）也不能当动物。
种类对应的素材在 web/js/figures.js 的 SPECIES；加新种类时两边都要加，tests/test_species.py 会核对。
"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import re
PEOPLE = set('小虎 小鱼 小鱼儿 小白龙 螃蟹 笑天 一阵风 来福儿 进喜儿 红毛鬼 夜叉 秀逗 狗仆 马夫 马贼 牧羊人 牧羊女 养蚕女 不是张三 舞蛇人 龟公 狮吼子 屠鸭 天狼子 鸠摩智 南海鳄神 云中鹤 神雕侠侣传人 白龟寿 火舞 忽伦大虎 忽伦二虎 忽伦三虎 忽伦四虎 老鱼头 老肥肥 飞天蝙蝠 金毛狮王'.split())
THINGS = set('大树枝 小树枝 大树干 大石头 石块 香茶 柳条 树叶 旧竹片 钢刀 长剑 短剑 长鞭 铁棍 铁甲 竹棒 桃木剑 三叉戟 木鱼槌 补天石 布阵箱 蓝呢官轿 纺纱机 生了锈的铡刀 尸骨 一具骸骨 金属片 小蒲团 大酒坛 粗磁大碗 铁手掌 乌龟甲 鹅卵石 蛇肉 大熊掌 烤鸡腿 梅花糟鸭 烤鸭 素鸭 玉蜂浆 玉蜂蜜 翡翠鱼圆 红烧狗肉 鱼翅 龙井菜叶鸡 扬州炒饭 牛皮酒袋 清水葫芦 云南茶壶 鸟羽大氅 金蛇锥 云龙经 法华经 金光明经 洗髓经 易筋经文学篇 拳谱总诀 博集稀痘方 正气吟 百香花 断肠花 山茶花 青陀罗花 翡翠兰 芙蓉花菇 天山雪莲 大理雪梨 十香软筋散 荔枝 葡萄 桂圆 水蜜桃 菠菜粉条 珊瑚白菜 小笼包 米饭 豆腐 血竭 花籽 红绸 大珍珠 群星璀璨图'.split())
WORDS = dict(deer='deer', horse='horse', pony='horse', donkey='donkey', mule='donkey', camel='camel', ox='ox', cow='ox', buffalo='buffalo', yak='yak', sheep='sheep', goat='goat', pig='boar', boar='boar', tiger='tiger', leopard='leopard', panther='leopard', lion='lion', bear='bear', wolf='wolf', fox='fox', dog='dog', cat='cat', monkey='monkey', ape='monkey', rabbit='rabbit', squirrel='squirrel', snake='snake', python='python', eagle='eagle', hawk='eagle', glede='eagle', vulture='eagle', condor='condor', crane='crane', crow='crow', sparrow='sparrow', birdie='sparrow', bird='sparrow', dove='dove', pigeon='dove', duck='duck', goose='duck', chicken='chicken', hen='chicken', cock='chicken', fish='fish', shark='fish', crab='crab', toad='toad', frog='toad', bee='bee', wasp='bee', spider='spider', scorpion='scorpion', centipede='centipede', worm='sandworm', bat='bat', ghost='ghost', zombie='jiangshi', skeleton='skeleton', elf='elf')
ENDS = [('梅花雄鹿', 'deer', 'lu'), ('梅花雌鹿', 'doe', 'lu'), ('母鹿', 'doe', 'lu'), ('鹿', 'deer', 'lu'), ('骆驼', 'camel', 'tuo'), ('毛驴', 'donkey', 'lu'), ('驴', 'donkey', 'lu'), ('骡子', 'donkey', 'luo'), ('骡', 'donkey', 'luo'), ('黄骠马', 'horsegold', 'ma'), ('紫骝马', 'horsepurple', 'ma'), ('玉骢马', 'horsegrey', 'ma'), ('马', 'horse', 'ma'), ('水牛', 'buffalo', 'niu'), ('牦牛', 'yak', 'niu'), ('牛', 'ox', 'niu'), ('黄羊', 'gazelle', 'yang'), ('山羊', 'goat', 'yang'), ('羊', 'sheep', 'yang'), ('野猪', 'boar', 'zhu'), ('猪', 'boar', 'zhu'), ('虎', 'tiger', 'hu'), ('豹子', 'leopard', 'bao'), ('豹', 'leopard', 'bao'), ('狮子', 'lion', 'shi'), ('狮', 'lion', 'shi'), ('熊', 'bear', 'xiong'), ('狼狗', 'dogblack', 'gou'), ('哈巴狗', 'dogwhite', 'gou'), ('狗', 'dog', 'gou'), ('犬', 'dog', 'quan'), ('獒', 'dogblack', 'ao'), ('狼', 'wolf', 'lang'), ('狐狸', 'fox', 'li'), ('狐狸精', 'foxdemon', 'jing'), ('狐妖', 'foxdemon', 'yao'), ('狐', 'fox', 'hu'), ('貂', 'squirrel', 'diao'), ('猫', 'cat', 'mao'), ('猴子', 'monkey', 'zi'), ('猴', 'monkey', 'hou'), ('猿', 'monkey', 'yuan'), ('松鼠', 'squirrel', 'shu'), ('兔子', 'rabbit', 'zi'), ('兔', 'rabbit', 'tu'), ('巨蟒', 'python', 'mang'), ('蟒蛇', 'python', 'she'), ('蟒', 'python', 'mang'), ('蛇', 'snake', 'she'), ('竹叶青', 'snake', 'qing'), ('神雕', 'condor', 'diao'), ('金雕', 'condor', 'diao'), ('雕', 'eagle', 'diao'), ('鹰', 'eagle', 'ying'), ('鹫', 'eagle', 'jiu'), ('丹顶鹤', 'crane', 'he'), ('仙鹤', 'crane', 'he'), ('鹤', 'crane', 'he'), ('白鹭', 'egret', 'lu'), ('鹭', 'egret', 'lu'), ('乌鸦', 'crow', 'ya'), ('麻雀', 'sparrow', 'que'), ('燕子', 'sparrow', 'zi'), ('小鸟', 'sparrow', 'niao'), ('鸟', 'sparrow', 'niao'), ('斑鸠', 'dove', 'jiu'), ('鸽子', 'dove', 'zi'), ('鸽', 'dove', 'ge'), ('鸭子', 'duck', 'zi'), ('鸭', 'duck', 'ya'), ('大雁', 'duck', 'yan'), ('鹅', 'duck', 'e'), ('鸡', 'chicken', 'ji'), ('鱼', 'fish', 'yu'), ('鲨', 'fish', 'sha'), ('螃蟹', 'crab', 'xie'), ('蛤蟆', 'toad', 'ma'), ('蟾蜍', 'toad', 'chu'), ('青蛙', 'toad', 'wa'), ('杀人蜂', 'beered', 'feng'), ('玉蜂', 'beewhite', 'feng'), ('蜂', 'bee', 'feng'), ('蜘蛛', 'spider', 'zhu'), ('蝎子', 'scorpion', 'zi'), ('蝎', 'scorpion', 'xie'), ('蜈蚣', 'centipede', 'gong'), ('沙虫', 'sandworm', 'chong'), ('蝙蝠', 'bat', 'fu'), ('僵尸', 'jiangshi', 'shi'), ('骷髅', 'skeleton', 'lou'), ('骨兵', 'skeleton', 'bing'), ('白骨精', 'skeleton', 'jing'), ('水鬼', 'waterghost', 'gui'), ('女鬼', 'waterghost', 'gui'), ('厉鬼', 'waterghost', 'gui'), ('孤魂野鬼', 'ghost', 'gui'), ('小鬼', 'ghost', 'gui'), ('恶鬼', 'ghost', 'gui'), ('幽灵', 'ghost', 'ling'), ('鬼魂', 'ghost', 'hun'), ('亡魂', 'ghost', 'hun'), ('冤魂', 'ghost', 'hun'), ('游魂', 'ghost', 'hun'), ('幽魂', 'ghost', 'hun'), ('鬼火', 'foxfire', 'huo'), ('磷火', 'foxfire', 'huo'), ('石人武士', 'golem', 'shi'), ('石人', 'golem', 'ren'), ('石像', 'golem', 'xiang'), ('石怪', 'golem', 'guai'), ('石兽', 'golem', 'shou'), ('金刚兽', 'golem', 'shou'), ('铜人', 'bronze', 'ren'), ('机关人', 'bronze', 'ren'), ('木人', 'dummy', 'ren'), ('橡皮人', 'rubber', 'ren'), ('树妖', 'treant', 'yao'), ('树精', 'treant', 'jing'), ('树人', 'treant', 'ren'), ('木精灵', 'elf', 'elf'), ('纸人', 'paperdoll', 'ren'), ('花妖', 'peachspirit', 'yao'), ('花精', 'peachspirit', 'jing'), ('桃妖', 'peachspirit', 'yao'), ('剑灵', 'swordspirit', 'ling'), ('剑魂', 'swordspirit', 'hun'), ('剑魔幻影', 'swordspirit', 'ying')]
ADJ = '(?:[一两三四五六七八九十几]?[只条头匹群]|大|小|老|幼|公|母|雄|雌|野|家|白|黑|灰|黄|红|青|紫|金|银|花|斑|毒|猛|饿|恶|疯|狂|巨|雪|山|海|水|石|土|草|梅花|白额|吊睛|白颈|东北|华南|西域|黑冠|赤冠|紫斑|金环|银环|五步|菜花|竹叶青|腹|蝮|眼镜|响尾|引路|神|枣|枣红|赤兔|汗血|火|铁|玉|小红|小蜜|蜜|噬人|食人|吃人|杀人|秃|苍|猎|信|飞|千年|成精的?|受伤的?|巨大的?|凶猛的?|一只|一条|.禅|守墓|木桩|练功)'
TAIL = re.compile('(?:战士|守卫|精英|队长|王|头领)$')
PRE = re.compile('^' + ADJ + '{0,3}$')
KIND = {e[0]: e[1:] for e in ENDS}
ALL = _or(_or({e[1] for e in ENDS}, set(WORDS.values())), set('horsewhite horseblack bearblack bearwhite rabbitwhite foxwhite wolfwhite snakegold snakewhite snakedark snakeflower pythonred pythonblack pythonpurple unknown'.split()))
ENDS.sort(key=lambda e: -len(e[0]))
VETTED = set('梅花鹿 梅花雄鹿 梅花雌鹿 白马 黄骠马 紫骝马 枣红马 小红马 玉骢马 小毛驴 白骆驼 大黄牛 水牛 牦牛 山羊 野黄羊 野猪 白额猛虎 猛虎 老虎 东北虎 华南虎 雄狮 白熊 黑熊 白颈灰熊 狼 野狼 雪狼 狐狸 野狗 大狼狗 哈巴狗 猴子 小猴 松鼠 野兔 白兔 紫斑巨蟒 黑冠巨蟒 赤冠巨蟒 蟒蛇 毒蛇 竹叶青 竹叶青蛇 金环蛇 腹蛇 五步蛇 菜花蛇 引路神蛇 秃鹰 老鹰 神雕 金雕 丹顶鹤 白鹭 乌鸦 麻雀 小麻雀 大麻雀 斑鸠 野鸭 噬人鱼 蝙蝠 蜈蚣 蝎子 毒蜂 毒蜘蛛 玉蜂 小蜜蜂 蜜蜂 杀人蜂 沙虫 毒僵尸 孤魂野鬼 木人 橡皮人 机关人 石人武士 木精灵战士 木精灵守卫 木精灵精英 木精灵队长'.split())
THING = re.compile('头颅$|碎片$|碎布$|糕$|汤$|浆$|蜜$|豆浆$|草莓$|地图$|烟雾弹$|鹅卵石$|石子$|皮$|参$|鳞片$|葫芦$|胆$|胆干$|兵器架$|碗$|扁担$|折扇$|珠宝$|火折$|匕首$|刀$|剑$|针$|杂草$|火焰$|经$|死猪$|(?:桔梗|当归|枸杞|防风|天花粉|虎杖)$|(?:烤|素|糟|板)鸭$|鸡腿$|狗肉$|鱼圆$|鱼翅$|肉串$|大氅$|酒袋$|囊$|(?:尸体|残骸|骸骨|尸骨)$|的肉$')
STUDY = '文盲|童生|秀才|举人|会元|贡士|进士|探花|榜眼|状元|翰林|内阁|大学士|博士'
RANK = '[一二三四五六七八九]品|副将|参将|总兵|提督|都统|大将军|巡抚|尚书|护国|[公侯伯子男]爵|国公|[^\\s阴]侯(?=$|\\s|「)'
SECTED = re.compile('(?<!死)[派帮教]|第.{1,4}代|弟子|门徒|家臣|门人|帮主|掌门|长老|教主|宫主|庄主|岛主|中国人|' + RANK + '|' + STUDY)
SURNAME = '风赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴鬱胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公冼苟丛辜'
ROLE = re.compile('(人|徒|客|侠|僧|尼|道|道长|道士|真人|大师|禅师|师太|尊者|比丘|活佛|喇嘛|和尚|头陀|罗汉|法王|沙弥|兵|将|将军|士|卫|守卫|侍卫|校尉|都尉|捕快|捕头|衙役|狱卒|守军|哨兵|官|大人|员外|老爷|公子|少爷|哥|姐|妹|弟|姑|姑娘|娘|娘子|婆|婆婆|妈|妈妈|嫂|妇|妇女|女|女子|少女|女孩|男孩|小孩|孩子|孩儿|童|童子|儿|叟|翁|汉|大汉|老汉|头|头子|老头|老者|老人|公|伯|叔|爷|爷爷|奶奶|夫|夫人|丐|乞丐|匠|铁匠|师|师傅|师父|老师|掌柜|老板|小二|伙计|小贩|贩|商|商贩|货郎|镖头|镖师|趟子手|家丁|仆|仆人|仆役|丫鬟|丫环|婢|婢女|侍女|侍者|侍从|宫女|太监|公公|使者|使|弟子|门徒|帮众|会众|教众|教徒|盗|贼|匪|土匪|流氓|地痞|无赖|强盗|寇|喽罗|喽啰|小子|小姐|公主|郡主|王|王子|王爷|皇帝|太后|皇后|仙|仙子|老祖|祖师|道姑|姥姥|手|刀客|剑客|杀手|刺客|书生|秀才|先生|夫子|郎中|大夫|医生|神医|学者|农民|村民|渔民|牧民|猎户|船家|船老大|艄公|隐士|高手|武士|勇士|壮士|武师|教头|总管|管家|管事|主管|首领|头领|头目|长老|族长|土司|祭司|巫师|巫士|巫婆|观众|役|仙翁|老怪|魔|魔头|恶霸|泼皮|戏子|歌女|名妓|花魁|主|班主)$')
ROLE_ID = re.compile('\\b(killer|master|guard|soldier|man|woman|girl|boy|waiter|bing|jiang)\\b')
HANZI2 = re.compile('^[一-鿿]{2,4}$')

def _word(ident):
    """id 里的英文动物词。ma chaoxing 这类拼音不会撞上：表里没有和单个拼音同形的词"""
    for w in reversed(re.split("[ _'-]+", (ident or '').lower())):
        if w in WORDS:
            return WORDS[w]

def _shade(k, name):
    """同一种动物按名字里的颜色分"""
    if k == 'horse':
        return 'horsewhite' if '白' in name else 'horseblack' if re.search('黑|乌', name) else 'horsegold' if '黄' in name else k
    if k == 'bear':
        return 'bearblack' if '黑' in name else 'bearwhite' if re.search('^大?白熊|雪|北极', name) else k
    if k == 'rabbit':
        return 'rabbitwhite' if re.search('白|雪', name) else k
    if k == 'fox':
        return 'foxwhite' if re.search('白|雪', name) else k
    if k == 'wolf':
        return 'wolfwhite' if re.search('白|雪', name) else k
    if k == 'dog':
        return 'dogwhite' if re.search('白', name) else 'dogblack' if '黑' in name else k
    if k == 'sandworm':
        return k
    if k == 'snake':
        return 'snakegold' if '金' in name else 'snakewhite' if re.search('白|银', name) else 'snakedark' if re.search('黑|腹|毒|五步', name) else 'snakeflower' if re.search('花', name) else k
    if k == 'python':
        return 'pythonred' if '赤' in name else 'pythonblack' if '黑' in name else 'pythonpurple' if '紫' in name else k
    return k

def _named(name):
    """名字整个就是“修饰 + 动物” → (种类, 拼音)"""
    for t in (name, TAIL.sub('', name)):
        for e in ENDS:
            if t.endswith(e[0]) and PRE.match(t[:-len(e[0])]):
                return e[1:]

def species(name, ident='', title='', npc=True, known=False):
    """known：地图的人物表里有这个名字。返回种类；'' 是人，'unknown' 是认不出"""
    name, ident, title = (name or '', (ident or '').lower(), title or '')
    if name.startswith('兵马俑'):
        return ''
    if name in PEOPLE or re.search('[^\\u4e00-\\u9fff]', name):
        return ''
    if SECTED.search(re.sub('^\\S*[死伤杀]\\S*', '', title)):
        return ''
    vet, m, w = (known or name in VETTED, _named(name), _word(ident))
    if not npc and (not vet) and (not m):
        return ''
    if m:
        k, py = m
        end = re.sub("[ _'-]", '', ident)
        if vet or w or (end and py in end):
            return _shade(k, name)
        return '' if ident and _person(name) else 'unknown'
    if vet and (not w) or _person(name) or (not w and ROLE_ID.search(ident)):
        return ''
    if w:
        return _shade(w, name)
    return '' if re.sub('「.*?」', '', title).strip() and (not re.search('[妖怪兽精鬼魔]', title)) else 'unknown'

def is_player(title):
    """头衔开头是功名或“中国人”的是玩家。官职不算：游戏里的将军、提督也有"""
    return bool(re.match('(?:%s|中国人)' % STUDY, title or ''))

def is_thing(name, known=False):
    """是不是地上的东西。地图人物表里有的只认逐个看过的那几样：胡一刀、菊剑、本参都是人"""
    return name in THINGS or (known and bool(re.match('「.+」$|.+\\*\\*$', name))) or (not known and bool(THING.search(name)))

def _person(name):
    return bool(ROLE.search(name) or (HANZI2.match(name) and name[0] in SURNAME) or re.match('^(慕容|欧阳|令狐|上官|东方|公孙|司徒|司马|诸葛|西门|南宫|完颜|耶律|独孤|赫连|皇甫|尉迟|长孙|宇文|夏侯|拓跋|忽必)', name))
