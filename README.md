# 飘渺侠客行图形界面

给你现在用的客户端配一个画面：人物、场景、战斗、气血内力、包裹装备，都在浏览器里看。

**第一步，装。** 在跑客户端的那台 Linux 上粘贴这一行，它会问一次你原来的服务器地址（客户端里现在填的那个，不带端口），装完自动启动：

```
curl -fsSL https://raw.githubusercontent.com/tensam/pmxkx-view/main/install.sh | bash
```

也可以直接把地址写在后面，就不问了：

```
curl -fsSL https://raw.githubusercontent.com/tensam/pmxkx-view/main/install.sh | bash -s -- --server 你原来的服务器地址
```

**第二步，改地址。** 把客户端里的服务器地址改成下面这个，其他都不用动，然后照常登录：

> 地址 `127.0.0.1`，端口 `5678`

**第三步，看画面。** 浏览器打开 <http://127.0.0.1:8760/>。

没有 curl 就用 wget：`wget -qO- https://raw.githubusercontent.com/tensam/pmxkx-view/main/install.sh | bash`。下载不动见[下面](#下载不动怎么办)。

它是一个跑在你自己电脑上的小程序。你的客户端连它，它再连游戏，两边的数据原样转过去，一个字都不改。画面只看不操作，也不会替你往游戏里发任何指令。画面出错或没开浏览器，都不影响你玩。

## 日常用的命令

| 命令 | 作用 |
|---|---|
| `pmxkx-view start` | 启动，转到后台运行。电脑重启后要自己再运行一次 |
| `pmxkx-view status` | 看有没有在跑、连了几个角色、网址是什么 |
| `pmxkx-view stop` | 停止 |
| `pmxkx-view upgrade` | 升级，和再粘贴一遍安装命令一样 |
| `pmxkx-view uninstall` | 停止并删干净 |

停止、升级、卸载时如果有角色连着，都会先问你，因为会断线。

提示找不到 `pmxkx-view` 的话，重新打开一次终端，或者写全路径 `~/.local/bin/pmxkx-view`。

## 它装了什么

- 需要 Linux（Windows 的 WSL 也行）和 Python 3.6 以上，大多数发行版自带。不用 root，不装别的软件。
- 程序在 `~/.local/share/pmxkx-view`，命令是 `~/.local/bin/pmxkx-view`，别处不写东西。升级会整个换掉这个文件夹，别把自己的文件放进去。
- 安装脚本会核对下载内容的校验值，对不上就不装；没下载完整也不会执行。升级会沿用服务器地址、上次的启动参数和访问码。
- 服务器地址只存在你自己电脑的 `run/server` 里。

## 改客户端地址的细节

**TinTin++**：找到你脚本里的 `#session` 那行，把地址换掉。

```
原来：#session {xkx} {你原来的服务器地址} {5678}
改成：#session {xkx} {127.0.0.1} {5678}
```

如果之前没设过编码、中文是乱码：较新的版本（2.02 起）在连接前加一行 `#config {CHARSET} {GBK1TOUTF8}`。

**其他客户端**：在新建或编辑连接的地方，把服务器地址（Host、Server）改成 `127.0.0.1`，端口改成 `5678`。用 `telnet` 的话就是 `telnet 127.0.0.1 5678`。脚本里写了断线自动重连的，那里的地址也要一起改。

游戏的 5678、5000、6000 三个端口都能用。想走 5000，就用 `pmxkx-view start --server-port 5000` 启动，客户端这边不用变。

**换服务器地址**：先 `pmxkx-view stop`，再 `pmxkx-view start --server 新地址`，之后会记住。

## 看画面的细节

- 刚登录时有些地方是空的，会写着“输入某某指令后会显示”。照着在客户端里敲一次就有了，比如 `score`、`i`、`skills`。
- 多开角色：几个客户端都连 `127.0.0.1` 端口 `5678` 就行，在画面里切换看哪个。
- 断线重连后，画面会接着原来的角色显示。

### 机器没有桌面，或想在别的设备上看

**办法一：SSH 转发（推荐）。** 在你手边的电脑上运行下面这行，保持窗口开着，再在这台电脑上打开 <http://127.0.0.1:8760/>。

```
ssh -L 8760:127.0.0.1:8760 用户名@那台机器
```

**办法二：开放给同一网络。** 用手机、平板看时用这个。

```
pmxkx-view stop
pmxkx-view start --lan
```

它会显示网址和一个随机访问码，第一次打开网页时输入。想换访问码用 `pmxkx-view start --new-code --lan`。这种方式没有加密，只适合家里这类信得过的网络；机器有公网地址的话请用办法一。给客户端连的游戏端口始终只有本机能用。

## 密码安全吗

密码只从你的客户端转到游戏，小程序不存、不写日志，也不送到画面。登录完成之前的内容整段都不会给画面。运行时它只连游戏服务器；只有安装和升级时才会去 GitHub 下载。

聊天、房间这些游戏内容只放在内存里，停止后就没了。

## 下载不动怎么办

`raw.githubusercontent.com` 在国内有时很慢或打不开。按顺序试：

1. 从 jsDelivr 下载。它是公开的开源文件分发服务，内容取自同一个库：

   ```
   curl -fsSL https://cdn.jsdelivr.net/gh/tensam/pmxkx-view@main/install.sh | bash
   ```

   它可能比 GitHub 晚几个小时更新。
2. 用 git 下载整个库，不经过安装脚本：

   ```
   git clone --depth 1 https://github.com/tensam/pmxkx-view.git
   cd pmxkx-view && ./start --server 你原来的服务器地址
   ```

   这种装法没有 `pmxkx-view` 命令：在文件夹里用 `./start`、`./status`、`./stop`，升级是先 `./stop` 再 `git pull`，卸载是停止后删掉文件夹。
3. 在能打开 GitHub 的电脑上下载 `install.sh` 和 `dist/` 里最新的包，拷过来放在同一个文件夹，运行 `bash install.sh --file 包的文件名`，它也会问服务器地址。

**没有验证的：** 我们没有在国内的网络里试过上面任何一种，不保证哪种一定通。不建议用来路不明的加速网址，它可以改掉你要执行的脚本。

## 常见问题

**提示端口被占用。** 换一个：`pmxkx-view start --port 6678`（客户端跟着改），或 `pmxkx-view start --web-port 9760`（网址跟着改）。

**卸载以后。** 把客户端的地址改回你原来的服务器地址，卸载完会显示是哪个。

**客户端连上就断。** 多半是游戏服务器连不上。用 `pmxkx-view status` 看“最近的问题”，再试试直接连游戏通不通。

**画面一直说没有角色。** 用 `pmxkx-view status` 看有没有连接。没有的话，客户端还连着原来的地址；显示“还没登录”的话，登录完就会出来。

**先进了游戏，后来才启动小程序。** 要退出重连一次，画面只能看到经过它的内容。

**提示找不到 Python。** 装了但不在常规位置的话：`PMXKX_PYTHON=/路径/python3 pmxkx-view start`。

**还是不行。** 看 `~/.local/share/pmxkx-view/run/log.txt`，里面只有启动、停止和报错，没有游戏内容。

## 许可

素材来源和许可见 `LICENSES.md`。程序代码的许可还没有定，由作者以后补上。
