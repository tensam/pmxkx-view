"""读取旧地图文件，给出房间、出口、坐标和“这个房间该画成什么样”。

场景类型由房名、描述、出口和区域推断；推断不出时按区域给通用场景，并标 generic=True。
"""
import collections, functools, json, re
from mazes import LOOK, maze_of
FIELD = re.compile('\\{((?:[^{}]|\\{[^{}]*\\})*)\\}')
DIRS = {'n': (0, -1), 's': (0, 1), 'e': (1, 0), 'w': (-1, 0), 'ne': (1, -1), 'nw': (-1, -1), 'se': (1, 1), 'sw': (-1, 1), 'nu': (0, -1), 'nd': (0, -1), 'su': (0, 1), 'sd': (0, 1), 'eu': (1, 0), 'ed': (1, 0), 'wu': (-1, 0), 'wd': (-1, 0), 'u': (0.45, -0.55), 'd': (-0.45, 0.55), 'enter': (0.55, -0.45), 'out': (-0.55, 0.45)}
LONG = {'north': 'n', 'south': 's', 'east': 'e', 'west': 'w', 'northeast': 'ne', 'northwest': 'nw', 'southeast': 'se', 'southwest': 'sw', 'up': 'u', 'down': 'd', 'northup': 'nu', 'northdown': 'nd', 'southup': 'su', 'southdown': 'sd', 'eastup': 'eu', 'eastdown': 'ed', 'westup': 'wu', 'westdown': 'wd'}
DIR_CN = {'n': '北', 's': '南', 'e': '东', 'w': '西', 'ne': '东北', 'nw': '西北', 'se': '东南', 'sw': '西南', 'u': '上', 'd': '下', 'nu': '北上', 'nd': '北下', 'su': '南上', 'sd': '南下', 'eu': '东上', 'ed': '东下', 'wu': '西上', 'wd': '西下', 'enter': '进', 'out': '出'}
try:
    from atlas import AREAS
except ImportError:
    AREAS = {}
RULES = [('boat', 0, '(渡船|大船|小船|船舱|海船|船上|甲板|战船|渔船|花船)$'), ('forest', 0, '榕树上|树上$|树顶'), ('dock', 0, '港|码头|渡口|船厂|船埠|埠'), ('prison', 1, '牢|监狱|地狱|水牢|囚'), ('tomb', 0, '墓$|坟|陵$|冢'), ('cave', 1, '井底|井中|洞(?!庭)|密道|暗道|地道|石室|密室|甬道|隧道|秘道|墓道|石穴|窟|地穴|石缝|山缝|坑$|树洞'), ('stable', 0, '马厩|车马行'), ('wutemple', 1, '^武庙'), ('bank', 1, '钱庄|银庄|票号|当铺|典当'), ('smith', 1, '打铁|铁匠|刀店|剑店|兵器铺|兵器店|兵器房|兵器室|武器|兵器库|铁铺|剑坊|铸剑'), ('pharmacy', 1, '药铺|药店|药房|药剂|药材|药王|平一指|医'), ('inn', 1, '客店|客栈|酒楼|酒馆|酒店|酒家|酒肆|茶馆|茶楼|茶室|茶房|茶坊|饭庄|饭店|饭馆|面馆|春在楼|回雁楼|英雄楼|烟雨楼|醉仙|雅座|二楼|三楼|怡红|觅香|乐坊|丽春|妓院|赌场|赌坊|戏院|戏园|膳厅|饭堂|食堂|斋堂|乐斋'), ('gate', 0, '牌坊$|升仙坊|金锁关|嘉峪关|^(?!.*(厢|房)).*关$'), ('shop', 1, '铺$|店$|杂货|布庄|绸|裁缝|坊$|商行|书店|书局|花店|邮局|驿站|交易所|黑市|当行|庄内|市场|集市|摊'), ('kitchen', 1, '厨房|灶|膳房|柴房'), ('library', 1, '书房|书院|学堂|私塾|藏经|经阁|书屋|书阁|塾|翰林|抄经|讲经'), ('gate', 0, '(东|南|西|北|城|水|山|宫|寺|寨|庄|府|大|正|朝天|天安|午|神武|鹤|关)门(外|口|内|前)?$|门楼|城楼|城墙|城头|牌楼|山海关|关口|雄关|大门|吊桥'), ('gate', 0, '(天|阳|安|定|直|华|胜|宣|武|德|成|侧|后|墓|石|营|庙|谷|堡|村|岛|帮|派|教|台|院|宅|园)门(外|口|内|前)?$'), ('pagoda', 0, '塔(?!沽)'), ('bridge', 0, '桥|栈道|铁索|索道|独木|天梯$'), ('bamboo', 0, '竹'), ('plum', 0, '桃花|梅林|梅园|杏子林|杏林|桃林|百花|花树|花丛|樱|枣林|橘|果园'), ('pavilion', 0, '亭$|亭台|水榭|榭$|凉亭|回廊'), ('training', 0, '练武|练功场|演武|校场|武场|较场|比武|擂台|练剑坪|练兵|靶场'), ('square', 0, '广场|城中心|十字街|中心$|集镇|街口|村口|村中心|镇口'), ('street', 0, '街|巷|胡同|御路|大门前|市口|坊口'), ('corridor', 1, '廊$|走廊|过道|通道|走道'), ('garden', 0, '花园|园$|花圃|苑$|后山小院|百木|假山|菜地|药圃'), ('courtyard', 0, '院$|院子|天井|庭$|大院|前庭|院落|营地|兵营|军营|寨$'), ('shrine', 1, '殿|宫$|寺$|庙$|观$|庵$|祠|神坛|佛堂|禅(?!台)|经堂|灵堂|祭坛|圣堂|大雄|罗汉堂|达摩|戒律|般若|真堂|物堂'), ('bedroom', 1, '卧|厢房|客房|休息室|睡房|寝|闺房|舍$|僧房|女厢|男厢|房间|居士|内室|静室|卧室'), ('hall', 1, '厅|堂|府$|轩$|馆$|阁$|楼$|斋$|居$|衙|花厅|内堂|宅$|楼上'), ('hut', 1, '屋|茅屋|草棚|木屋|竹屋|民宅|民居|棚$|农舍|小筑|农家'), ('room', 1, '房$|室$|库$|间$'), ('snowfield', 0, '雪|冰|寒潭'), ('desert', 0, '沙漠|大漠|戈壁|沙丘|荒漠|沙'), ('beach', 0, '海滩|沙滩|海边|海岸|长滩|海礁|礁|海上|大海|海$'), ('waterfall', 0, '瀑|龙湫|飞瀑'), ('village', 0, '^(宜兴|古浪|营盘水|塘沽口|塘沽|镇江|无锡|江阴)$'), ('road', 0, '官道|大道|石道|驿道|土路|马路|青石'), ('lake', 0, '湖|塘|池|潭|荷|洲|水$|泉|浪|岛$'), ('river', 0, '江|河|溪|涧|沟|堤|岸|滩|湾|水边|水畔'), ('steps', 0, '石阶|台阶|石级|梯$|石梯|盘$|山阶|级$'), ('cliff', 0, '崖|峰$|绝顶|山顶|顶$|壁$|巅|悬|天柱|云台|台$|岩'), ('forest', 0, '林|森|树丛|树$|丛'), ('field', 0, '田|草地|草原|草坪|平原|草甸|花海|牧场|原$|荒原|菜园|草场|空地|草丛|坪|甸'), ('mountain', 0, '山|岭|坡|谷|坳|峡|洼|石'), ('village', 0, '村|镇$|庄$|寨|堡|乡|部落|帐篷|毡帐|家门'), ('road', 0, '道|路|径|驿|途|阵|小路|东|西|南|北|郊')]
RULES = [(t, bool(i), re.compile(r)) for t, i, r in RULES]
DESC_HINT = [('cave', 1, '洞中|洞内|山洞里|密道|地道'), ('forest', 0, '树林|密林|松林|林中'), ('bamboo', 0, '竹林|翠竹'), ('river', 0, '江水|河水|溪水|小溪'), ('lake', 0, '湖面|湖水|湖边'), ('mountain', 0, '山路|山道|山间|山峰'), ('shrine', 1, '神像|佛像|香火|供奉'), ('room', 1, '屋里|房内|屋内|屋子|墙上|桌|床|室内'), ('street', 0, '街'), ('road', 0, '路|道')]
DESC_HINT = [(t, bool(i), re.compile(r)) for t, i, r in DESC_HINT]
AREA_FALLBACK = {'cave': ('cave', True), 'desert': ('desert', False), 'sea': ('beach', False), 'mountain': ('mountain', False), 'snow': ('snowfield', False), 'snowland': ('snowfield', False), 'jiangnan': ('street', False)}

def classify(name, desc='', area=''):
    """→ (类型, 室内?, 是否只是通用猜测)"""
    n = re.sub('[（(].*?[)）]', '', name).strip()
    for t, ind, rx in RULES:
        if rx.search(n):
            if t == 'road' and re.search('竹林', desc):
                return ('bamboo', False, False)
            if t == 'road' and re.search('树林|林中|林间|密林', desc):
                return ('forest', False, False)
            if t in ('road', 'mountain') and AREAS.get(area, ('', ''))[1] == 'desert':
                return ('desert', False, False)
            return (t, ind, False)
    for t, ind, rx in DESC_HINT:
        if rx.search(desc):
            return (t, ind, True)
    t, ind = AREA_FALLBACK.get(AREAS.get(area, ('', ''))[1], ('road', False))
    return (t, ind, True)

def norm_dir(d):
    return LONG.get(d.strip().lower(), d.strip().lower())
STYLE_HINT = [('snow', '雪|冰(?!糖)'), ('desert', '沙漠|大漠|戈壁|沙丘|黄沙'), ('imperial', '皇宫|紫禁|午门|天安门|金銮|御花园'), ('sea', '大海|海滩|海边|海岸|海浪|岛上'), ('temple', '寺|禅|道观|佛|菩萨'), ('mountain', '山|峰|崖|岭')]
STYLE_HINT = [(k, re.compile(r)) for k, r in STYLE_HINT]

class World:
    """path=None 是没有地图的用法：房间都不认识编号，只按游戏给的房名、描述、出口画。"""

    def __init__(self, path):
        self.rooms, cur, self.blank = ({}, None, not path)
        for l in open(path, encoding='utf8') if path else ():
            if l.startswith('R '):
                f = FIELD.findall(l)
                cur = {'id': int(f[0]), 'name': re.sub('<[0-9a-fA-F]{3}>', '', f[3]).strip(), 'desc': f[5].strip(), 'area': f[6].strip(), 'exits': []}
                t, ind, g = classify(cur['name'], cur['desc'], cur['area'])
                cur.update(type=t, indoor=ind, generic=g, npcs=re.findall('<([^<>]+)>', f[7]))
                self.rooms[cur['id']] = cur
            elif l.startswith('E ') and cur is not None:
                f = FIELD.findall(l)
                cur['exits'].append((int(f[0]), norm_dir(f[1]), f[2]))
        self.by_name = collections.defaultdict(list)
        for r in self.rooms.values():
            self.by_name[r['name']].append(r['id'])
        self.layout()

    def step(self, rid, move):
        """从 rid 走 move（方向或命令）到哪个房间。"""
        r = self.rooms.get(rid)
        if not r:
            return None
        m = norm_dir(move)
        for to, d, cmd in r['exits']:
            if d == m or norm_dir(cmd) == m or cmd.split(';')[-1].strip() == move:
                return to if to in self.rooms else None
        return None

    def layout(self):
        """每个区域内按方向推算坐标；冲突时顺着方向再走一格。"""
        self.pos = {}
        for area in {r['area'] for r in self.rooms.values()}:
            todo = sorted((i for i, r in self.rooms.items() if r['area'] == area))
            used, base = (set(), 0)
            seen = set()
            comps = []
            for start in todo:
                if start in seen:
                    continue
                q, comp = (collections.deque([start]), {start: (0.0, 0.0)})
                seen.add(start)
                occ = {(0, 0)}
                while q:
                    i = q.popleft()
                    x, y = comp[i]
                    for to, d, _ in self.rooms[i]['exits']:
                        if to in seen or to not in self.rooms or self.rooms[to]['area'] != area:
                            continue
                        dx, dy = DIRS.get(d, (0.5, 0.5))
                        k = 1
                        while (round((x + dx * k) * 4), round((y + dy * k) * 4)) in occ and k < 12:
                            k += 1 if abs(dx) + abs(dy) >= 1 else 0.5
                        nx, ny = (x + dx * k, y + dy * k)
                        occ.add((round(nx * 4), round(ny * 4)))
                        comp[to] = (nx, ny)
                        seen.add(to)
                        q.append(to)
                comps.append(comp)
            comps.sort(key=len, reverse=True)
            for comp in comps:
                x0 = min((p[0] for p in comp.values()))
                y0 = min((p[1] for p in comp.values()))
                for i, (x, y) in comp.items():
                    self.pos[i] = (round(x - x0 + base, 2), round(y - y0, 2))
                base += max((p[0] for p in comp.values())) - x0 + 3

    def exits(self, rid):
        out = []
        for to, d, _ in self.rooms[rid]['exits']:
            t = self.rooms.get(to)
            if t:
                out.append({'dir': d, 'dirName': DIR_CN.get(d, d), 'to': to, 'name': t['name'], 'type': t['type'], 'indoor': t['indoor'], 'area': t['area']})
        return out

    def view(self, rid):
        r = self.rooms[rid]
        a = AREAS.get(r['area'], (r['area'], 'north', 50, 50))
        return {'id': rid, 'name': r['name'], 'desc': r['desc'], 'area': r['area'], 'areaName': a[0], 'style': a[1], 'type': r['type'], 'indoor': r['indoor'], 'generic': r['generic'], 'exits': self.exits(rid)}

    def unknown(self, name, exits, area='', desc=''):
        m = maze_of(name)
        t, ind = LOOK[m] if m else classify(name, desc, area)[:2]
        if self.blank:
            self.by_name[name]
            a = ('', next((k for x in (name, desc) for k, r in STYLE_HINT if r.search(x) and (x is name or k != 'mountain')), 'jiangnan'))
        else:
            a = AREAS.get(area, ('', 'north', 50, 50))
        home = {self.rooms[i]['area'] for i in self.by_name.get(name, ())}
        if not area and len(home) == 1:
            a = AREAS.get(*home, a)
        return {'id': None, 'name': name, 'desc': desc, 'maze': m, 'area': area, 'areaName': a[0], 'style': a[1], 'type': t, 'indoor': ind, 'generic': True, 'exits': [{'dir': d, 'dirName': DIR_CN.get(d, d), 'to': None, 'name': '', 'type': 'road', 'indoor': False, 'area': area} for d in exits]}

    def locate(self, name, exits=(), hint=None, area=None):
        """按房名和出口找房间编号；有 hint（推算位置）且名字对得上就用它。认不准返回 None。"""
        if hint in self.rooms and self.rooms[hint]['name'] == name:
            return hint
        ex = {norm_dir(e) for e in exits}
        c = self.by_name.get(name, [])
        if ex:
            m = [i for i in c if {d for _, d, _ in self.rooms[i]['exits']} >= ex]
            c = [i for i in m if {d for _, d, _ in self.rooms[i]['exits']} == ex] or m or c
        if area and len(c) > 1:
            s = [i for i in c if self.rooms[i]['area'] == area]
            c = s or c
        return c[0] if len(c) == 1 else None

    @functools.lru_cache(1)
    def map_json(self):
        """界面用的紧凑地图：r=[编号,房名,区域下标,x,y,类型]；e=[a,b]。"""
        areas = sorted({r['area'] for r in self.rooms.values()})
        ai = {a: i for i, a in enumerate(areas)}
        types = sorted({r['type'] for r in self.rooms.values()})
        rs = [[i, r['name'], ai[r['area']], *self.pos[i], types.index(r['type'])] for i, r in self.rooms.items()]
        es, links = (set(), collections.Counter())
        for i, r in self.rooms.items():
            for to, _, _ in r['exits']:
                if to not in self.rooms:
                    continue
                es.add((min(i, to), max(i, to)))
                a, b = (ai[r['area']], ai[self.rooms[to]['area']])
                if a != b:
                    links[min(a, b), max(a, b)] += 1
        info = [AREAS.get(a, (a, 'north', 50, 50)) for a in areas]
        return json.dumps({'areas': [{'id': a, 'name': i[0], 'style': i[1], 'x': i[2], 'y': i[3]} for a, i in zip(areas, info)], 'types': types, 'rooms': rs, 'edges': sorted(es), 'links': [list(k) for k in links]}, ensure_ascii=False, separators=(',', ':'))

def load_airport(path):
    t = open(path, encoding='utf8').read()
    m = re.search('#variable \\{airport\\} \\{(.*?)\\n\\}', t, re.S)
    return {k: int(v) for k, v in re.findall('\\{(\\w+)\\}\\{(\\d+)\\}', m[1])} if m else {}
