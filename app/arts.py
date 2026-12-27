"""招式识别表：哪句文字是哪一招、算不算绝招、属于哪类动效。新招在这里加一行。

ARTS 每行：编号、招名、动效类别、是否绝招、起手文字（正则，取自实录和脚本）。可选：
  multi  一次施展带出一串攻击，until 是收招文字
  follow 接着上一招的后续动作，不单独报招名
  after  文字里不写是谁使的，算在刚才出绝招的人头上
  auto   没有下命令、出招时自己触发的。True 是这句话在实录里从来没有对应的命令；
         写成正则的，是既能自己下命令又会自己触发，正则就是那条命令，近几秒没发过才算自动（只对自己有效，别人的分不清）
  guess  名字是暂定的，写着为什么这样猜。画面照样写字，同时列进待认清单（tools/arts_report.py），老板认了再去掉
每个绝招都要有名字（老板 2026-12-25 定的：都要标上名字，写出字来）。查不到出处的，从原文里取最像的叫法，写上 guess。
普通招没名字的可以写 None。
正则里可以带两个名字：(?P<name>…) 招名从原文里取，(?P<who>…) 出招的人从原文里取，(?P<on>…) 只写了挨招的人，出招的就是另一个。
动效长什么样不在这里，见 web/js/effects.js。
"""

def _or(a, b):
    """旧版 Python 的字典没有 |。"""
    if isinstance(a, dict):
        c = dict(a)
        c.update(b)
        return c
    return a | b
import difflib
import json
import os
import re

def _a(id, name, style, ult, start, kind=None, **k):
    return _or({'id': id, 'name': name, 'style': style, 'ult': ult, 're': re.compile(start), 'kind': kind}, k)
ARTS = [_a('qiankun', '一指乾坤', 'lockfinger', True, '绝技「一指乾坤」', 'finger'), _a('jianqi', '剑气纵横', 'swordqi', True, '依次施展数路指法，道道剑气', 'finger', multi=True, until='剑气也随之消失'), _a('fugu', '附骨缠身', 'grapple', True, '缠身而上左手一探', 'claw'), _a('hubo', '双手互博', 'dual', True, '使出「双手互[博搏]之术」，双手同时出招', 'inner'), _a('liumai', '六脉神剑', 'swordqi', False, '剑谱中的六路剑法一一涌向|「六脉神剑」使得奥妙无方', 'finger', auto=True), _a('xiuluo', '修罗焰', 'firepalm', True, '狂催真气注入掌中', 'palm', auto=re.compile('^(?:perform|yun|exert) .*\\bxiuluo\\b')), _a('fofa', '佛法无边', 'palm', True, '「佛法无边」，幻出无数掌影', 'palm'), _a('fen', '焚心以火', 'firepalm', True, '使出一招「焚心以火」', 'palm'), _a('honglian', '红莲火', 'lotus', True, '「红莲火」绝技', 'inner'), _a('kuangdao', '血祭狂刀', 'bloodblade', True, '手中的刀，血光一闪', 'blade', multi=True), _a('xueqi', '血气熏人', 'bloodmist', False, '运功逼出.{1,10}上的血气熏得', 'blade', auto=True), _a('fanchang', '梵唱', 'music', True, '歌声如梵唱般', 'music'), _a('tianma', '天马行空', 'dash', True, '如天马跃空而行', 'leg'), _a('feizhang', '飞杖降魔', 'flystaff', True, '急转着的.{1,8}脱手掷出', 'staff'), _a('feizhang_push', '飞杖续推', 'flystaff', False, '飘身赶上.{1,8}伸掌在杖尾一推', 'staff', follow=True), _a('feizhang_fly', '飞杖', 'flystaff', False, '^突然间.{1,8}?自行向.{1,14}?的.{1,4}?猛然飞撞', 'staff', follow=True), _a('sandie', '阳关三叠', 'threefinger', True, '凝气于指，一式「阳关三叠」点出', 'finger'), _a('sandie_next', '阳关三叠', 'threefinger', True, '踏前一步，出第二指隔空点向|一阳指第三次点出', 'finger', follow=True), _a('yinyang', '阴阳双掌', 'yinyang', True, '左掌阳，右掌阴，目光凝视', 'palm', guess='名字取自原文“左掌阳，右掌阴”。使太极拳的人用，常在连击和趁机反击时冒出来，像是自动触发的；不是「震」字诀，那招另有原文'), _a('gugu', '蛤蟆功', 'frog', True, '蹲低身子，两眼微闭，口中咕咕咕', 'palm'), _a('dodao', '无形刀气', 'firepalm', False, '这掌劈出，.{0,20}『无形刀气』', 'palm', follow=True, auto=True), _a('zhua', '亡魂一击', 'clawstorm', True, '施展出「亡魂一击」', 'claw'), _a('fuxue', '兰花拂穴', 'breeze', True, '出手若春兰葳蕤，晓风过林', 'finger'), _a('fenshen', '分身无影', 'shadow', True, '身行突变，瞬间犹如分出无数身影', 'fist'), _a('douzhuan', '斗转星移', 'reflect', True, '星移斗转之间反用.{1,14}?的招数', 'inner'), _a('zuobi', '斗转星移', 'reflect', False, '作壁上观，双手与对方相交数掌', 'inner', parry=True), _a('shihou', '狮子吼', 'roar', True, '运起佛门狮子吼', 'inner'), _a('changxiao', '狮子吼', 'roar', True, '真力迸发，发出一声惊天动地的长啸', 'inner'), _a('meiren', '美人三招', 'shadow', True, '微微一笑「美人三招」', 'leg'), _a('yingxiong', '英雄三式', 'shadow', True, '招式一变，使出「英雄三式」', 'leg'), _a('sanzhao', None, 'shadow', True, '^-{3,}(?P<name>[^\\W\\d_a-zA-Z]{2,6})！', 'leg', follow=True, after=True), _a('xunlei', '迅雷', 'thunder', True, '缓缓向.{1,14}?一压，忽然剑光一闪', 'sword'), _a('jiushi', '九式合一', 'swordstorm', True, '终极绝技「九式合一」', 'sword'), _a('jiushi_na', None, 'swordqi', True, '^「(?P<name>浪剑式)」.*置身于(?P<who>.{1,14}?)的剑招', 'sword', follow=True, after=True), _a('jiushi_cuo', None, 'swordqi', True, '^「(?P<name>挫剑式)」.*只见(?P<who>.{1,14}?)将长剑', 'sword', follow=True, after=True), _a('jiushi_next', None, 'swordqi', True, '^「(?P<name>[倒逆落摇荡离]剑式)」', 'sword', follow=True, after=True), _a('jiushi_end', '剑气式', 'swordstorm', True, '「剑气式」应手而出', 'sword', follow=True), _a('dangjian', '荡剑式', 'swordstorm', True, '不传之秘「荡剑式」', 'sword'), _a('yujian', '御剑术', 'swordstorm', True, '不传之秘「御剑术」', 'sword'), _a('longjuan', '龙卷暴伸', 'thunder', True, '一招“龙卷暴伸”', 'sword'), _a('xiangsi', '长相思', 'sorrow', True, '绝舞『长相思』', 'sword'), _a('baihong', '白虹贯日', 'swordstorm', True, '一招“白虹贯日”，跟着变', 'sword'), _a('guangquan', '三个光圈', 'rings', True, '已在身前连划三个圆圈', 'sword', guess='拿琴当剑使的人用，帮助里没有这一招，先照原文“幻作三个光圈”叫'), _a('guangquan_next', '三个光圈', 'rings', True, '数十个大大小小的光圈齐向', 'sword', follow=True), _a('qinjian', '琴剑合一', 'swordstorm', True, '心无外物，琴剑合一', 'sword', guess='名字取自原文。拿琴当剑使的人用'), _a('sanhua', '天女散花', 'swordstorm', True, '使出「天女散花」，点点剑光', 'sword'), _a('yujianshi', '御剑式', 'swordqi', False, '左手捏成剑诀.*“御剑式”', 'sword', auto=True), _a('xuantie', '玄铁剑法', 'sword', False, '当胸平平刺出一剑|仰首长啸，令风云变幻|凌空跃起，身随剑起|连出十余剑，一时迅疾如流星|迅疾挑出一剑，但见剑势如虹|随手横劈一剑', 'sword'), _a('xinshou', None, 'sword', False, '信手一剑，极尽潇洒脱逸', 'sword'), _a('kuaidao', '二十一刀', 'bladestorm', True, '淡然一笑，本就快捷绝伦的刀法骤然变得更加凌厉', 'blade', guess='田伯光的快刀，收尾写“已劈出二十一刀”，招名没写'), _a('kuaidao_end', '二十一刀', 'bladestorm', True, '已劈出二十一刀！', 'blade', follow=True), _a('huanying', '无形幻影', 'shadow', True, '前后游走，身形闪动，手中钢刀越使越快', 'blade'), _a('ruyi', '如意八刀', 'bladestorm', True, '刀随心意，神在刀先，绵绵不绝', 'blade'), _a('luanhuan', '乱环', 'rings', True, '以太极之意驱动手中.{1,8}画出无数个圆圈', 'blade'), _a('yiyudao', None, 'blade', False, '以意驭刀，刀路中尽显', 'blade'), _a('liuxing', '反转流星', 'hammer', True, '使出铁雪锤法中的「反转流星」', 'hammer'), _a('liuxing_next', '反转流星', 'hammer', True, '紧跟一招，另一锤反身|竟然还不回头，两臂一振', 'hammer', follow=True), _a('bianwu', '殷红如血', 'rings', True, '脸上殷红如血，僧袍都鼓了起来', 'whip', guess='使鞭的僧人运功，招名没写，先取原文四个字'), _a('jianlian', '七箭连珠', 'arrows', True, '凝神静气，张弓搭箭，七支羽箭形成一条箭链', 'dart', guess='原文写“七支羽箭形成一条箭链”，招名没写'), _a('jian', None, 'arrow', False, '横跃于空，取箭上弦|马步站稳，劲力透背，拉的弓如满月', 'dart'), _a('qijian', '七剑连环指', 'swordstorm', True, '慕容剑法之精髓「七剑连环指」', 'sword'), _a('kuaijian', '快剑', 'swordstorm', True, '慕容剑法中的绝招［快剑］', 'sword'), _a('miejian', '灭剑', 'swordstorm', True, '剑芒跃动，剑光暴长，幻出死亡的色彩', 'sword'), _a('tianwai', '天外清音', 'music', True, '剑发琴音，.{0,20}一式「天外清音」', 'sword'), _a('raozhi', '绕指柔剑', 'swordstorm', True, '武当派绝技「绕指柔剑」', 'sword'), _a('kuangfeng', '狂风绝技', 'dash', True, '桃花岛绝技「狂风绝技」', 'leg'), _a('wuse', '无色无相', 'shadow', True, '小无相绝技「无色无相」', 'inner'), _a('yueying', '天山月影', 'shadow', True, '月影舞步的绝技「天山月影」', 'leg'), _a('yangsheng', '阳盛阴衰', 'yinyang', False, '天山六阳掌第三掌「阳盛阴衰」', 'palm'), _a('qishang', None, 'firepalm', True, '使出七伤拳总诀中的「(?P<name>损心诀|伤肺诀|摧肝肠诀|藏离诀|精失诀|意恍惚诀|三焦齐逆诀|七拳七伤)」', 'fist'), _a('lingkong', '凌空指穴', 'lockfinger', True, '天罡指穴法绝技「凌空指穴」', 'finger'), _a('leiting', '雷霆一击', 'dash', True, '默运混天气功，施展出「雷霆一击」', 'fist'), _a('taohai', '桃海茫茫', 'lotus', True, '踩着九宫八卦方位，四周顿起一阵桃花似海', 'leg'), _a('fuxuelan', '兰花拂穴', 'breeze', True, '三个指头婉转如一朵盛开的兰花', 'finger'), _a('jinglei', '弹指惊雷', 'lockfinger', True, '使出弹指神通之「弹指惊雷」', 'finger'), _a('jinfeng', '灵犀一指', 'threefinger', True, '中指突地一弹，两道劲风汇成一股', 'finger'), _a('qifeng', '天山奇峰', 'flystaff', True, '天山派绝技「天山奇峰」', 'staff'), _a('huagong', '化功大法', 'clawstorm', True, '暗运化功大法，掌心凹陷', 'palm'), _a('huagong_next', '化功大法', 'palm', True, '聚起全身功力，掌心凸出向', 'palm', follow=True), _a('danzhong', '化功大法', 'palm', True, '脸突然变得惨白，右掌直出，猛地对准.{1,14}?膻中大穴按了上去', 'palm'), _a('huoqiang', '火墙', 'firepalm', True, '一口鲜血向火焰中喷去', 'palm'), _a('huoqiu', '火球', 'firepalm', True, '绿火突然化作一个斗大的火球', 'palm'), _a('huoxian', '抽髓掌', 'firepalm', False, '一股劲气直射入火焰之中，火焰中又分出一道', 'palm', auto=True), _a('tianyusan', '天女散花', 'swordstorm', True, '挽出千万个剑花，铺天盖地飞向', 'sword'), _a('tianyusan_next', '天女散花', 'swordqi', True, '剑花聚为一线，穿向', 'sword', follow=True), _a('wandao', '金蛇万道', 'swordstorm', True, '使出一招“金蛇万道”', 'sword'), _a('qimen', None, 'swordstorm', False, '施展开奇门剑路，剑剑不依照常规', 'sword', auto=True), _a('mantian', None, 'shadow', False, '身如飘风，恰似漫天星移', 'palm'), _a('zhanzi', '粘字诀', 'rings', True, '「粘」在.{1,14}?身上，一个圆圈跟着一个圆圈', 'palm'), _a('wuse_next', None, 'shadow', True, '招式转换自如，紧跟着又是一招「(?P<name>[\\u4e00-\\u9fff]{2,8})」', 'palm', follow=True), _a('canghai', '沧海一笑', 'dash', True, '强提真气.{0,30}吸取沧海之灵气', 'leg'), _a('lingshe', '灵蛇缠身', 'grapple', True, '双手诡异地点向.{1,14}?胁下要穴', 'claw'), _a('shexing', '刁手蛇形', 'shadow', True, '向.{1,14}?[左右上下前后]边打来，但突然打向', 'claw'), _a('shexing_up', '刁手蛇形', 'shadow', True, '^[^「『]*拳招若隐若现，若有若无[^「『]*打向', 'claw'), _a('tuxin', '灵蛇吐信', 'firepalm', True, '前头的小蛇猛地扬头', 'staff'), _a('saoluo', '狂风扫落叶', 'flystaff', True, '跳出数丈外，突然一声暴喝', 'staff'), _a('saoluo_next', '狂风扫落叶', 'flystaff', True, '卷起千层大浪|化虚为掌，化实为杖|见有机可乘，一杖接着一杖|居高临下.{0,12}杖|持杖乱舞|所到之处，狂风四起|从狂风中闪出|御杖回身，立于', 'staff', follow=True), _a('hebi', '双剑合璧', 'swordstorm', True, '左手以全真剑法剑意，右手化玉女剑法剑招', 'sword'), _a('foguang', '佛光普照', 'palm', True, '全身骨骼中发出劈劈拍拍', 'palm'), _a('foguang_next', '佛光普照', 'palm', True, '^这一掌是峨嵋派的绝学，叫做“佛光普照”', 'palm', follow=True, after=True), _a('lashou', '辣手化骨', 'palm', True, '掌出如风轻轻落在.{1,14}?肩头上', 'palm'), _a('wanshe', '万蛇诀', 'bloodmist', True, '口中念念有词.{0,40}巨毒的蛇血', 'inner'), _a('changxian', '唱仙法', 'roar', True, '不死神龙，唯我不败', 'inner'), _a('fenglei', '风雷剑诀', 'thunder', True, '一剑之出，竟隐隐有风雷之声', 'sword'), _a('fenglei_go', None, 'thunder', True, '^(?:> *)?[^，。“]{1,14}大喝一声：“(?P<name>[\\u4e00-\\u9fff]{2,5}剑法?)”', 'sword', follow=True), _a('fenglei_ghost', '衡山剑法', 'thunder', True, '剑剑招变幻，犹如鬼魅，五花八门|连连挥舞，声东击西，虚虚实实，幻人耳目', 'sword', follow=True), _a('fenglei_blood', '衡山剑法', 'thunder', True, '始终脱不出(?P<who>.{1,14}?)的剑光笼罩，鲜血渐渐', 'sword', follow=True), _a('fenglei_rain', '衡山剑法', 'thunder', True, '大骇之下，急[向後后退]+，(?P<who>.{1,14}?)手中.{1,8}?已如狂风骤雨般连攻', 'sword', follow=True), _a('sanlian', '三连刺', 'dash', True, '嫣然一笑，诡异之极', 'sword'), _a('xiaohun', '黯然消魂', 'sorrow', True, '黯然销魂掌威力顿增', 'palm'), _a('diezhang', '昆山叠掌', 'palm', True, '连续击出八掌，后招推着前招', 'palm'), _a('qinjue', '琴剑双绝', 'music', True, '大喝一声“琴 ?剑 ?双 ?绝”', 'sword'), _a('quantui', '拳腿双绝', 'dash', True, '一招“拳腿双绝”', 'leg'), _a('juding', '三花聚顶', 'lotus', True, '竟然呈现三朵莲花', 'palm'), _a('tiandi', '天地同仁', 'swordstorm', True, '剑尖颤动似乎分左右', 'sword'), _a('daodao', '刀刀相连', 'bladestorm', True, '［胡家刀法］中的刀刀相连', 'blade'), _a('daodao_next', '刀刀相连', 'bladestorm', True, '^在一片刀光中，一刀劈了过来|咬紧牙关，一刀又劈了过来', 'blade', follow=True, after=True), _a('kuangdao_next', '血祭狂刀', 'bloodblade', True, '^[<＜]+[>＞]+(?:血光一现|刀山血海|血海深仇|血流成河)', 'blade', follow=True, after=True), _a('xiangsi_next', '长相思', 'sorrow', True, '凌波飞渡似的舞步|一边舞剑一边长吟：长相思|络纬秋啼金井阑|孤灯不明思欲绝|美人如花隔云端|天长地远魂飞苦', 'sword', follow=True), _a('jingshi', '精失诀', 'firepalm', True, '的拳只是轻轻的?碰到了', 'fist', follow=True), _a('liuyang', '白虹掌力', 'palm', True, '左掌拍出，右掌一带，掌力曲直如意', 'palm'), _a('shengsi', '生死符', 'breeze', True, '化水为冰，凝于掌中', 'palm'), _a('huifeng', '回风拂柳', 'swordstorm', True, '凌空一劈，.{1,8}?削向.{1,14}?的右肩|长啸一声，聚功力于左手，全力朝|右手一抖，.{1,8}?划向.{1,14}?的左肩', 'sword', follow=True), _a('dangjian_next', '荡剑式', 'swordstorm', True, '抱缺守宫身形不动|一声长啸，持剑冲天而起|闪电般攻出了五招', 'sword', follow=True), _a('jiuyin', None, 'dual', True, '逆转运使(?P<name>九阴真经)', 'inner'), _a('qiankun_up', None, 'dual', True, '默运(?P<name>乾坤大挪移)大法', 'inner'), _a('yunqi', None, 'dual', True, '(?:微一凝神|微微一笑)，运起(?P<name>[\\u4e00-\\u9fff]{2,6}?)，', 'inner'), _a('jianjue', None, 'dual', True, '运转铁剑门独门心法『(?P<name>剑诀)』', 'inner'), _a('dingyangzhen', '定阳针', 'swordstorm', True, '一式「定阳针」斜斜刺出', 'sword'), _a('jianyi', '剑意连环', 'swordstorm', True, '使出全真剑法中的剑意连环', 'sword'), _a('qixing', '璀璨七星', 'dash', True, '神功－－「璀璨七星」', 'sword'), _a('luandan', '痛打落水狗', 'flystaff', True, '一招「痛打落水狗」', 'staff'), _a('zuijian', '醉剑', 'shadow', True, '醉眼迷离，步伐凌乱', 'sword'), _a('wugu', '五谷月华', 'dash', True, '放开身形，脚踏五谷', 'leg'), _a('shenghuo', '熊熊圣火', 'firepalm', True, '作火焰飞腾之状，大声诵起明教的经文', 'sword'), _a('sanfu', '秋风三赋', 'shadow', True, '使出秋风尘法中的「秋风三赋」', 'whip'), _a('wulun', '五轮大法', 'hammer', True, '五只轮子从五个不同方位飞袭出来', 'hammer'), _a('wulun_next', None, 'hammer', True, '^(?P<name>[金银铜铁铅]轮大法)！', 'hammer', follow=True, after=True), _a('zhugong', '拂尘助攻', 'swordqi', True, '左手拔出拂尘助攻', 'sword'), _a('sanhui', '亢龙三悔', 'palm', True, '天下最霸道的掌法', 'palm'), _a('sanhui_next', '亢龙有悔', 'palm', True, '又是一招「亢龙有悔」', 'palm', follow=True), _a('hama', '蛤蟆功', 'frog', True, '生平最得意的「蛤蟆功」绝招', 'palm'), _a('hama_next', '蛤蟆功', 'frog', True, '功力相叠，「蛤蟆功」掌风|全在「蛤蟆功」劲力', 'palm', follow=True), _a('zhenzi', '震字诀', 'rings', True, '太极拳的「震」字诀随即使出', 'palm'), _a('zhenzi_next', '震字诀', 'rings', True, '「震」字诀使出时连绵不断', 'palm', follow=True), _a('liuyang_all', '六阳融雪', 'yinyang', True, '天山六阳掌之绝技『六阳融雪』', 'palm'), _a('bamen', '八门金锁阵', 'rings', True, '布下八门金锁阵', 'inner'), _a('mohun', None, 'bloodmist', True, '第[一二三四五六七八九十]招 *『(?P<name>[\\u4e00-\\u9fff]{2,6})』', 'palm', follow=True, after=True), _a('fanyong_next', '斗转星移', 'reflect', True, '忽然天昏地暗，(?P<who>.{1,14}?)竟然使出.{1,14}?的绝招，袍袖中', 'inner', guess='慕容家的人用，拿对方的武功打对方'), _a('xingyi', '斗转星移', 'reflect', False, '星移斗转，.{1,14}?这招莫名其妙的在中途转了方向', 'inner', parry=True), _a('yueguang', '月光如影', 'shadow', True, '照着月光的映射，脚踩月影步', 'leg', guess='月影舞步有一招命令叫 yueguangruying，读音像“月光如影”，帮助里没写汉字'), _a('yihun', '移魂大法', 'dual', True, '脸上突然开始做出各样奇怪的表情', 'inner', guess='对方跟着学样、动弹不得，像《射雕》里的「移魂大法」，帮助里没有这一招'), _a('chaye', '茶叶暗器', 'arrows', True, '抓出十一片新鲜茶叶', 'dart', guess='撒十一片茶叶当暗器，招名没写'), _a('kuaiqiang', '快剑抢攻', 'swordstorm', True, '第一招便即抢攻，竟不挡格', 'sword', guess='连刺好几剑，招名没写'), _a('juhou', '雷霆万钧', 'thunder', True, '发出一声惊天撼地的巨吼，手中长剑剑芒跃动', 'sword', guess='只见任我行用，名字取自原文“以雷霆万钧之势”。打中时写“万道金光闪动”'), _a('huajie', '斗转星移', 'reflect', False, '使出的招数好似.{1,14}?的成名绝技，把.{1,14}?的招数化于无行', 'inner', parry=True, guess='慕容家的人用，每次都紧跟在对方出手之后，按招架算'), _a('huaqu', '斗转星移', 'reflect', False, '左臂搭上.{1,14}?右臂，右臂使出.{1,14}?的招数', 'inner', parry=True, guess='慕容家的人用，每次都紧跟在对方出手之后，按招架算'), _a('fanyong', '斗转星移', 'reflect', True, '突然使出一招「?[\\u4e00-\\u9fff]{2,8}」?，正是.{1,14}?的拿手绝技', 'inner', guess='慕容家的人用，拿对方的武功打对方'), _a('longyin', '剑声龙吟', 'music', True, '剑声嗡嗡，有若龙吟', 'sword', guess='名字取自原文“剑声嗡嗡，有若龙吟”，昆仑派的人拿琴用'), _a('peijiangjun', '裴将军诗', 'swordstorm', True, '按着《裴将军诗》的路数', 'sword', guess='名字取自原文，拿琴用'), _a('dagou', '天下无狗', 'flystaff', True, '没头没脑的向前面打了出去，却正是打狗棒法的精要', 'staff', guess='打狗棒法一整套的起手，后面接着七个字诀。也可能是「乱棒打狗」'), _a('dagou_next', '天下无狗', 'flystaff', True, '借势跃起，人未至，棒先到，凌虚下击', 'staff', follow=True), _a('dagou_zi', None, 'flystaff', True, '(?:使出了?|使起|使个|以)[“「](?P<name>[缠转绊挑戳劈封引])[”」]字诀', 'staff', follow=True, knack=True), _a('guiying', '召唤鬼影', 'shadow', True, '高声叫唤天地鬼神', 'inner', guess='只见任我行用，紧接着就是「五遁绝杀」，也可能是它的起手'), _a('bailong', '血白龙', 'swordstorm', True, '剑招突变，.{1,8}?逼出雪亮光芒，一剑化为四、五剑', 'sword', guess='后面三剑原文叫“赤血白龙”“化血白龙”“怒血白龙”，整招的名字没写'), _a('bailong_next', None, 'swordqi', True, '^(?P<name>[赤化怒]血白龙)！', 'sword', follow=True, after=True), _a('diexue', '喋血疯魔', 'flystaff', True, '将内力注入手中.{1,8}?不顾一切地向', 'staff', guess='使杖的人用，伤对方也伤自己，像疯魔杖法的「喋血疯魔」'), _a('bianzhi', '鞭似杆棒', 'swordqi', True, '为内劲所激，笔直戳至', 'whip', guess='名字取自原文“笔直戳至，犹似杆棒”，使鞭的人用'), _a('tiaojian', '半空挑剑', 'swordstorm', True, '飘身而上，半空中举剑上挑', 'sword', guess='名字取自原文，后面还连刺三剑'), _a('xudian', '凌空虚点', 'lockfinger', True, '伸出食指，凌虚点了三下', 'finger'), _a('cizi', '刺字诀', 'swordqi', True, '一掌拍在自己的丹田上激荡全身的内力形成一股', 'finger', guess='慕容家的人用，打中肩关节后双臂动弹不得。参合指还没对上的只剩 ci，帮助写的是 busy 对方'), _a('lingxu', '无形剑气', 'lockfinger', True, '指风犀利，似一道无形剑气', 'finger', guess='名字取自原文，论剑台上只见慕容博用，打中后真气外泄，像参合指自己触发的'), _a('shenyuan', '神元指风', 'lockfinger', True, '默运神元神功，指风轻飘飘地点向', 'finger', guess='名字取自原文，论剑台上只见慕容博用，点中穴道后全身一麻，像参合指自己触发的'), _a('kuangjian', '狂风快剑', 'swordstorm', True, '接连变换九门上乘剑法', 'sword', guess='只见任我行用。后面写“呼喝越急，出剑也是越快”“石破天惊般一声狂啸”，和《笑傲江湖》里封不平的狂风快剑一样，华山派也有这一招'), _a('kuangjian_next', '狂风快剑', 'swordstorm', True, '连连呼喝，竟似发了疯一般|石破天惊般一声狂啸', 'sword', follow=True), _a('liuding', '六丁开山', 'music', True, '琴音连响五下，(?P<on>.{1,14}?)不由自主的退了五步。这“六丁开山”', 'music', auto=True), _a('qinjiandao', '琴剑齐到', 'music', True, '琴声、剑光几乎同时到达(?P<on>.{1,14}?)的身边', 'music', auto=True), _a('zhemei', '天山折梅手', 'grapple', True, '天山六阳掌之变招‘天山折梅手’', 'palm', auto=True), _a('cimu', '直刺双目', 'swordqi', True, '长剑一振，剑尖一点暴长，分刺', 'sword', guess='名字取自原文“分刺左右双目”，都是刚拿起针的人用，像葵花或辟邪一路'), _a('bashi_next', '八式合一', 'palm', True, '便像一尾滑溜无比，迅捷无伦的小鱼', 'palm', follow=True), _a('sanlian_next', '三连刺', 'dash', True, '^(?:先刺双目|后刺双足|最后刺心)！', 'sword', follow=True, after=True), _a('wuyue_next', None, 'swordstorm', True, '^(?P<name>衡山五神剑|(?:恒山|嵩山|华山|泰山|衡山)剑法)！', 'sword', follow=True, after=True), _a('yunwu', '云雾十三式', 'shadow', True, '一套「百变千幻衡山云雾十三式」', 'sword', follow=True), _a('hubo_next', '双手互博', 'dual', True, '双手分使，灵活异常，好象变成了两个人', 'inner', follow=True), _a('shenghuo_next', '熊熊圣火', 'firepalm', True, '^“?(?:焚我残躯，熊熊圣火|为善除恶，惟光明故|怜我世人，忧患实多)', 'sword', follow=True, after=True), _a('huoqiang_up', '火墙', 'firepalm', True, '用全身的内力注入地上！对着地上一指', 'palm', follow=True), _a('xiaosheng', '箫声', 'music', True, '内力传至.{1,8}?中，柔媚宛转之音幽然响起', 'music', guess='吹箫伤人，像碧海潮生曲，但用的人不是桃花岛的'), _a('yinhuo', '银火', 'firepalm', True, '火焰堆中嗤嗤两声轻响，爆出几朵火花', 'palm', guess='星宿派抽髓掌的火系绝招还剩「银火」「碧焰」没对上，这句像其中一个'), _a('feijian', '飞剑长虹', 'swordqi', True, '脱手而出，化做一道长虹', 'sword', guess='名字取自原文，只见定闲师太用'), _a('jianmang', '满天剑芒', 'swordstorm', True, '急颤，幻出满天剑芒', 'sword', guess='名字取自原文，只见定闲师太用'), _a('zixue', '喷血催力', 'bloodmist', True, '舌尖一咬，喷出一口紫血', 'inner', guess='只见过一次，运功加臂力，招名没写'), _a('lingbo', '洛神凌波', 'dash', True, '提起真气，依照先天伏羲六十四卦', 'leg'), _a('zhuang', None, 'dash', False, '身体涨成球状，猛然流星赶月般直撞', 'melee'), _a('mengyu', '梦遇凌波', 'step', True, '神色清闲，.{0,20}依照先天伏羲六十四卦', 'leg')]
ASKED = [a for a in ARTS if a.get('auto') not in (None, True)]
ULT = re.compile('(?:绝技|不传之秘)「([^」]{1,8})」|「([^」]{1,8})」绝技')
KNACK = re.compile('使出.{2,8}?「(.)」字诀')
NAMED = {n: ('finger', 'swordqi') for n in ('少商剑', '商阳剑', '中冲剑', '关冲剑', '少冲剑', '少泽剑')}
NAMED = _or(NAMED, {n: ('palm', 'firepalm') for n in ('火焰刀', '白佛光度', '火内莲花', '双龙吐焰', '刀山火海', '六道轮回', '风火无边')})
NAMED = _or(NAMED, {n: ('dart', 'arrow') for n in ('后翌落日', '百步穿杨')})
INNER = [('up', re.compile('^(.{1,14}?)双手平举过顶，运起(.{1,8}?)，全身笼罩')), ('up', re.compile('^(.{1,14}?)徒然凌空跃起.*念起「(降妖伏魔咒)」')), ('shield', re.compile('^(.{1,14}?)双掌一拜下，身上衣服便即微微鼓起，(真气流转)，护住了全身')), ('end', re.compile('^(你)的「?(.{1,8}?)」?(?:运行完毕|运功完毕)')), ('breath', re.compile('^(.{1,14}?)(?:深深吸了几口气，(?:脸色|精神)看起来好多了|长长地舒了一口气)()'))]
_X = {'会心一击': ('crit', '会心'), '冰冻攻击': ('freeze', '冰冻'), '眩晕攻击': ('stun', '眩晕'), '内伤攻击': ('wound', '内伤'), '燃烧攻击': ('burn', '燃烧')}
_W = '(?P<who>[^，。！、\\s【〖(]{1,14}?)'
EFFECTS = [(i, n, 2.5, re.compile('^(?:结果)?对' + _W + '造成' + k)) for k, (i, n) in _X.items()] + [('chain', '连击', 1.6, re.compile('^' + _W + '得势不饶人，对.{1,14}?展开连续攻击')), ('counter', '趁机反击', 1.6, re.compile('^' + _W + '一见.{1,14}?攻击失误，趁机发动攻击')), ('recoil', '反震', 2, re.compile('^' + _W + '(?:被.{1,14}?以内力一震，|被.{1,14}?的内力一震，|被.{1,14}?以内力反震，|受到.{1,14}?的内力反震，)')), ('seal', '气脉受阻', 6, re.compile('^结果一指点中，' + _W + '只觉得全身气脉通道阻塞')), ('seal', '气脉受阻', 6, re.compile('^' + _W + '只觉体内奇经八脉中内息为之一怠')), ('mute', '封外功', 2.5, re.compile('^\\( (?P<who>你)气息不匀，暂时不能施用外功')), ('mute', '封内功', 2.5, re.compile('^\\( (?P<who>你)气息不匀，暂时不能施用内功')), ('stuck', '动弹不得', 3, re.compile('^(?P<who>你)现在动弹不得')), ('stuck', '动弹不得', 3, re.compile('^结果' + _W + '被.{1,14}?点个正着，顿时手足无措，呆立当地')), ('stuck', '动弹不得', 3, re.compile('^' + _W + '只觉得.{1,14}?这一拳之中共有七股不同劲力')), ('slow', '行动迟缓', 3, re.compile('^' + _W + '微一疏神，被拂个正着')), ('lost', '迷路', 3, re.compile('^结果' + _W + '心中一迷，只觉腾云一般')), ('drain', '真气外泄', 3, re.compile('^' + _W + '只觉得眼前一花，气海穴上微微一痛，全身真气狂泄而出')), ('drain', '内力外泄', 3, re.compile('^' + _W + '感到[次此]招用意不在伤人，忙凝聚全身功力，却阻挡不住内力飞泄而出')), ('dizzy', '耳鸣眼花', 2.5, re.compile('^' + _W + '顿时觉得眼前金光乱闪动，双耳嗡嗡内鸣')), ('stuck', '动弹不得', 3, re.compile('^' + _W + '的.{1,4}?关节一酸，双臂立时失去知觉，动弹不得')), ('held', '无法还手', 3, re.compile('^结果' + _W + '被.{1,14}?的左手所制，在「附骨缠身」下，竟然无法还手')), ('daze', '忙乱', 2.5, re.compile('^(?:结果|.*。)?' + _W + '(?:眼花缭乱，)?被.{0,14}?攻了个措手不及')), ('dizzy', '头晕', 2.5, re.compile('^结果' + _W + '被.{1,14}?(?:围着转得头晕眼花|绕得不知所措)')), ('charm', '迷惑', 2.5, re.compile('^.{1,14}?看到' + _W + '随着.{1,14}?的歌声手舞足蹈')), ('blind', '眼花', 2.5, re.compile('^' + _W + '只闻到.{1,8}?上散发出来的一阵甜香，眼前就模糊起来|^(?P<who2>[^，。！、\\s【〖(]{1,14}?)只看到寒尖一点，双目一阵剧痛')), ('disarm', '兵器脱手', 2.5, re.compile('^' + _W + '(?:只|顿时)?觉得.{2,40}?手中.{1,8}?(?:坠地而出|脱手而出)')), ('immune', '物理免疫', 2, re.compile('^' + _W + '触发了物理免疫效果')), ('immune', '五行免疫', 2, re.compile('^' + _W + '触发了五行免疫效果')), ('drain', '化功大法', 6, re.compile('^(?P<who>你)觉得手脚瘫软，浑身乏力，原来是化功大法发作了')), ('poison', '中毒', 3, re.compile('^而此时' + _W + '嘴唇青黑，身中剧毒'))]
EFFECT_IDS = {e[0] for e in EFFECTS}
EFFECT_NAMES = {e[1] for e in EFFECTS}
POISON_ON = re.compile('^(?:忽然.{4,40}?)?(?:原来)?你中的([\\u4e00-\\u9fa5]{2,8}?)发作了')
POISON_HOT = re.compile('^你只觉浑身燥热难耐，似乎被放在火炉中一样')
POISON_OFF = re.compile('^你身上的([\\u4e00-\\u9fa5]{2,8}?)毒性消褪了')
POISON_NONE = re.compile('^你并未中毒')
POISON_LAST = 40
POISONS = {'热毒', '蛇毒', '西域蛇毒', '星宿摧心毒', '寒冰绵掌', '九阴蚀骨毒', '凝血神爪', '生死符'}

def poison(name):
    """发作时叫“寒冰绵掌”，消褪时叫“寒冰绵掌毒”，统一成一个名字。"""
    return name[:-1] if name.endswith('毒') and name[:-1] in POISONS else name

def effect(text):
    """这句话说的是哪种特殊效果，落在谁身上：(编号, 名字, 秒数, 谁)；不是返回 None。"""
    for i, n, secs, r in EFFECTS:
        m = r.search(text)
        if m:
            return (i, n, secs, next((x for x in m.groups() if x)))
    return None
SOUND = re.compile('「[^」]{1,4}」[地的]?(?:一(?:声|响)|作响)')
TALK = re.compile('不能使用|无法施展|才能用|只能在|正在使用|又能施展|尚未|还没有|没有学|只能对|使完一遍|顺势应了')
PARTS = _or(_or({c + '剑式' for c in '倒逆落摇荡离浪挫'}, {'贵妃回眸', '小怜横陈', '飞燕回翔', '子胥举鼎', '鲁达拔柳', '狄青降龙', '损心诀', '伤肺诀', '摧肝肠诀', '藏离诀', '精失诀', '意恍惚诀', '三焦齐逆诀', '七拳七伤', '九阴真经', '乾坤大挪移', '太极神功', '混天气功', '御剑心法', '易筋经神功', '紫霞神功', '九阳神功', '剑诀', '赤血白龙', '化血白龙', '怒血白龙', '金轮大法', '银轮大法', '铜轮大法', '铁轮大法', '铅轮大法', '魔气无常', '火魔煞神', '商魂魔身', '剑魔灭世', '狂魔破空', '群魔乱舞', '天极魔杀', '斗魔无生魂', '风魔狂转业', '天山六阳掌', '天山折梅手', '蛇形刁手', '弹指神通', '兰花拂穴手', '蛤蟆功', '达摩剑', '回风拂柳剑'}), {x + '剑法' for x in ('恒山', '衡山', '华山', '泰山', '嵩山', '金蛇', '烈火')})
PLACE = re.compile('[◎☆★]|的目标$')
SPEECH = re.compile('(?:[：:]|[说喊叫喝笑骂]道?[，,]?)$')
LEAD = re.compile('^(?:>\\s*|猛地里|突然间?，?|忽然间?，?|只见|但见|却见|可是|紧跟着|跟着|接着|「.剑式」)+')
CHAIN = re.compile('得势不饶人，对.{1,14}展开连续攻击')
FOOTWORK = re.compile('使出一招「((?:心|佛|莲|金刚|大安|誓言)空)」')
MOVE = re.compile('「([^」]{1,12})」')

def find(text):
    """这句话是哪一招的起手；认不出返回 None。"""
    for a in ARTS:
        m = a['re'].search(text)
        if m:
            if a['id'] in LEARNED['plain']:
                return tame(a['name'], a['kind'])
            g = m.groupdict()
            if g.get('name'):
                return _or(a, {'name': g['name'] + '字诀' * bool(a.get('knack')), 'who': g.get('who')})
            own = LEARNED['id'].get(a['id']) or learned(text) if a.get('guess') or not a['name'] else None
            if g:
                a = _or(a, {k: g[k] for k in ('who', 'on') if g.get(k)})
            return _or(a, {'name': own, 'guess': None}) if own else a
    m = ULT.search(text) or KNACK.search(text)
    if m and (not TALK.search(text)):
        n = m[1] + '字诀' if m.re is KNACK else m[1] or m[2]
        if PLACE.search(n):
            return None
        if ordinary(text):
            return tame(n)
        return {'id': None, 'name': n, 'style': None, 'ult': True, 'kind': None}
    return None
_AIM = '[向朝往罩逼](?:住|了|着)?(?:你|对方|对手|@)|(?:向着|对准|将)(?:你|@)|攻出.{0,3}招|猛攻|缠住|闪电般|再来一'
_FORCE = '剑气|剑芒|剑影|剑花|剑光|剑招|寒光|光圈|弯月|刀光|刀法|刀势|刀路|血光|掌影|掌力|掌风|指风|内力|内劲|真气|真力|内功|气功|心法|功力|身法|运气|绝技|绝招|变得|施展|仰天|长啸|击剑|舞剑|杖影|鞭影|贯注|箭链|下杀手|迸发|字诀|劲力|(?:一剑|一刀|一掌|一拳|一指|一锤|一鞭|一杖)(?:砍|劈|刺|击|抖|挥|扫)|急速转动|掌出如风|相交数掌|猛冲猛打'
STRIKE = re.compile(_AIM + '|' + _FORCE)
SUFFER = re.compile('被|[只不突微]觉|觉得|看得|看破|看到|看出|触发|避过|躲|闪开|挡在了|逃|昏|不为|不能|疏神|架住|惨叫|叹了口气|奋力一架|手臂急|制住')
NEVER = re.compile('丝毫不为所动|打回了.{0,8}自身|阻挡不住内力|^结果|血箭|力道飞来|险险从|攻了个措手不及|焦味|残破|技能|任务|境界|工作|奖励|说道|骂道|免疫|散去|溜滑|运功完毕|运功调息|收回|装备|放下手中|插回|石壁|水摊|死了|苍蝇|绿光围绕|收住身形|运起龙象|连续攻击|造成\\d+点|已经破式而入|斜飞势|全数反击回去|空空荡荡|真气聚于胸口|顿时蛇毒反向|真气流转|双重降龙掌力|只得张口喷出')
PROUD = re.compile('绝技|绝招|绝学|绝舞|不传之秘|施展出「|默运|深深?地?吸(?:了|一)|使出(?!一[招式记])[^「，。]{0,10}「|正是.{2,8}中的「|跟着又是一招「')

def flash(text, names=()):
    """整句带色的话是不是绝招。names 是双方的名字。是就返回一条没有编号的绝招，招名取原文引号里的；没写就给一个暂定的，带 guess。"""
    s = text
    for n in sorted(names, key=len, reverse=True):
        s = s.replace(n, '@')
    hit, no = (STRIKE.search(s) or PROUD.search(s), SUFFER.search(s))
    if not hit or NEVER.search(s) or (no and no.start() < hit.start()):
        return None
    m = said(text)
    if m and (m[1] in NAMED or not PROUD.search(s)):
        return None
    if ordinary(s):
        return tame(m and m[1])
    own = m[1] if m else learned(s)
    return _or({'id': None, 'name': own or guess(s), 'style': None, 'ult': True, 'kind': None}, {} if own else {'guess': '表里没有这一句，名字是从原文里取的'})
_OWN = re.compile('(?<![：:道])[“『［【]([\\u4e00-\\u9fff]{2,6})[”』］】]|运起([\\u4e00-\\u9fff]{2,6}?)[，。！]|一[招式]([\\u4e00-\\u9fff]{3,5})[，。！]')
_ARMS = [('剑', '剑'), ('刀', '刀'), ('[杖棒棍]', '杖'), ('鞭', '鞭'), ('锤', '锤'), ('[琴箫]', '琴'), ('指', '指'), ('爪', '爪'), ('[腿脚]', '腿'), ('拳', '拳'), ('掌', '掌')]
NONAME = _or({'无名' + b + '招' for _, b in _ARMS}, {'无名绝招'})
BLANK = {'sword': '无名剑招', 'blade': '无名刀招', 'staff': '无名杖招', 'whip': '无名鞭招', 'hammer': '无名锤招', 'music': '无名琴招', 'finger': '无名指招', 'claw': '无名爪招', 'leg': '无名腿招', 'fist': '无名拳招', 'palm': '无名掌招'}
_WORD = re.compile('[剑刀杖棒鞭锤琴箫指爪腿拳掌气力影光火毒血风]')

def shown(a):
    """画面上写什么。接着上一招的后半句取不出像样的名字就不写，免得刚写完招名又跳出一个“无名掌招”。"""
    return None if a.get('follow') and a.get('name') in NONAME else a.get('name')

def guess(s):
    """给叫不出名字的绝招一个暂定的名字。s 里双方的名字已经换成 @。一定有结果。"""
    m = _OWN.search(s)
    if m:
        return next((x for x in m.groups() if x))
    for x in re.split('[^\\u4e00-\\u9fff@]+', s):
        if len(x) == 4 and '@' not in x and _WORD.search(x) and (not re.match('[向朝往但而却只在将把]', x)):
            return x
    return next(('无名' + b + '招' for a, b in _ARMS if re.search(a, s)), '无名绝招')

def said(text):
    """普通招名：引号里去掉声响、地名和说的话，剩下的第一个；没有返回 None。"""
    for m in MOVE.finditer(text):
        if SOUND.match(text, m.start()) or PLACE.search(m[1]) or SPEECH.search(text[:m.start()]) or re.match('地|进步了', text[m.end():]):
            continue
        return m
LEARNED = {'id': {}, 'text': [], 'names': frozenset(), 'plain': frozenset(), 'plain_text': []}
SAME = 0.72
ARM = re.compile('[\\u4e00-\\u9fff]{0,3}(?=[剑刀杖琴棒斧鞭枪锤笔箫](?:[，已舞化闪划削卷一如幻不]|逼))')

def core(t):
    """比两句话是不是同一招时只看这些字：去掉人名的位置、兵器名和标点。"""
    return re.sub('[^\\u4e00-\\u9fff]', '', ARM.sub('', re.sub('[某你@]|对方|对手', '', LEAD.sub('', re.sub('^(?:> *)?〖[^〗]*〗', '', t)))))

def alike(a, b):
    """两句（core 过的）有多像，不够像就是 0。"""
    if not a or not b:
        return 0
    m = difflib.SequenceMatcher(None, a, b, False)
    return m.ratio() if m.real_quick_ratio() >= SAME and m.quick_ratio() >= SAME and (m.ratio() >= SAME) else 0

def learned(text):
    """采用过的绝招里有没有这一句，有就给招名。"""
    if not LEARNED['text']:
        return None
    c = core(text)
    like, name = max(((alike(c, k), n) for k, n in LEARNED['text']), key=lambda x: x[0])
    return name if like else None

def ordinary(text):
    """审核定了不是绝招的里面有没有这一句。"""
    c = LEARNED['plain_text'] and core(text)
    return any((alike(c, k) for k in LEARNED['plain_text']))

def tame(name, kind=None):
    """按普通招处理：不报大字，不放特效，动作照兵器来。"""
    return {'id': None, 'name': name, 'style': None, 'ult': False, 'kind': kind}

def learn(rows, plain=()):
    """rows 是 [(编号或空, 原文, 招名)]，plain 是不算绝招的 [(编号或空, 原文)]；整份换掉，撤回的也就没了。"""
    LEARNED.update(id={i: n for i, _, n in rows if i}, text=[(core(t), n) for i, t, n in rows if not i], names=frozenset((n for *_, n in rows)), plain=frozenset((i for i, _ in plain if i)), plain_text=[core(t) for i, t in plain if not i])
try:
    KINDS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pfm.json'), encoding='utf8'))['arts']
except (OSError, ValueError, KeyError):
    KINDS = {}

def kinds(id):
    """这个编号的绝招属于哪几类；没查到是空的，别猜。"""
    return KINDS.get(id, [])
