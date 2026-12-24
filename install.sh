#!/usr/bin/env bash
# 飘渺侠客行图形界面：安装和升级。不用 root，只写自己的用户目录。
#   curl -fsSL https://raw.githubusercontent.com/tensam/pmxkx-view/main/install.sh | bash
# 可以加的参数（写在 bash -s -- 后面）：
#   --server 地址  你原来的服务器地址，主机名或 IP。第一次装要给，不给会问；以后会记住
#   --yes          有角色连着也直接升级（会断线）
#   --file 文件    用已经下载好的包，不联网
#   其余的参数交给 start，例如 --lan
# 全部写在函数里，最后一行才执行：脚本只下载到一半时什么都不会做。

VERSION='20261224-6c22ff20'
SHA256='404fa62bfe8feb5da6390e2dafda9f5ea3ad07c17981dbd42c79db0681758680'

say() { printf '%s\n' "$*"; }
die() { printf '%s\n' "$*" >&2; exit 1; }

find_python() {
  local p
  for p in "${PMXKX_PYTHON:-}" python3 /usr/bin/python3 python3.13 python3.12 python3.11 python3.10 python3.9 python3.8 python3.7 python3.6; do
    [ -n "$p" ] && command -v "$p" >/dev/null 2>&1 || continue
    "$p" -I -c 'import sys; sys.exit(sys.version_info < (3, 6))' 2>/dev/null && { PY=$p; return 0; }
  done
  return 1
}

no_python() {
  local how='用系统的软件管理工具安装 python3'
  if command -v apt-get >/dev/null 2>&1; then how='sudo apt update && sudo apt install -y python3'
  elif command -v dnf >/dev/null 2>&1; then how='sudo dnf install -y python3'
  elif command -v yum >/dev/null 2>&1; then how='sudo yum install -y python3'
  elif command -v pacman >/dev/null 2>&1; then how='sudo pacman -S python'
  elif command -v zypper >/dev/null 2>&1; then how='sudo zypper install python3'
  elif command -v apk >/dev/null 2>&1; then how='sudo apk add python3'; fi
  die "需要 Python 3.6 或更新的版本，这台机器上没有找到。先装上：

  $how

再运行一次安装命令。什么都还没有改动。"
}

fetch() {      # fetch 网址 存到哪
  if command -v curl >/dev/null 2>&1; then
    case $1 in https://*) set -- "$1" "$2" --proto '=https' ;; esac
    curl -fL --progress-bar --connect-timeout 10 --speed-limit 1000 --speed-time 20 "${@:3}" -o "$2" "$1" </dev/null
  elif command -v wget >/dev/null 2>&1; then wget -q -T 20 -t 2 -O "$2" "$1" </dev/null
  else die '需要 curl 或 wget 才能下载。装上其中一个再试。'; fi
}

right() { [ "$("$PY" -I -c 'import hashlib,sys; print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$1")" = "$SHA256" ]; }

download() {   # 逐个来源试，直到拿到校验值对得上的包
  local b h bad=
  for b in ${PMXKX_BASE:-https://raw.githubusercontent.com/tensam/pmxkx-view/main https://cdn.jsdelivr.net/gh/tensam/pmxkx-view@main}; do
    h=${b#*//}; h=${h%%/*}
    say "正在从 $h 下载 $VERSION（约 4 MB）……"
    if ! fetch "$b/dist/pmxkx-view-$VERSION.tar.gz" "$TMP/p.tar.gz"; then say "从 $h 下载没有成功。"; continue; fi
    right "$TMP/p.tar.gz" && return 0
    bad=1; say '下载到的文件和校验值对不上，已丢弃。'
  done
  [ -z "$bad" ] || die '没有安装：下载的内容不完整或被改过。过几分钟再试一次。原来的东西没有改动。'
  die '没有安装：下载不了。看看网络，或者照说明里的“下载不动怎么办”换个办法。原来的东西没有改动。'
}

ours() { [ -f "$1/VERSION" ] && [ -f "$1/app/cli.py" ] && [ ! -e "$1/.git" ]; }

ask() {        # 管道占着标准输入，要从终端读
  local a
  (: </dev/tty) 2>/dev/null || return 2
  printf '%s' "$1" >/dev/tty; read -r a </dev/tty || return 1
  case $a in y|Y|yes) return 0 ;; esac; return 1
}

# 下载之前先看地址写得对不对，规则和 app/cli.py 的 address 一样
address() {
  "$PY" -I - "$1" <<'PY' && return 0
import ipaddress, re, sys
t = sys.argv[1]
try: ip = ipaddress.ip_address(t)
except ValueError: ip = None
if t.lower() == 'localhost' or ip and (str(ip) in ('127.0.0.1', '::1') or ip.is_unspecified): sys.exit(3)
if ip or len(t) < 254 and re.match(r'(?:[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\Z', t): sys.exit(0)
sys.exit(4 if re.match(r'[^:\s]+[: ]\d+\Z', t) else 5)
PY
  case $? in
    3) die "$1 是这台电脑自己。要填的是客户端原来连的那个服务器地址。什么都没有改动。" ;;
    4) die '只写地址，不要带端口。要换端口用 --server-port，可以是 5678、5000、6000。什么都没有改动。' ;;
    *) die '服务器地址不对，要写主机名或 IP，和客户端里原来填的一样。什么都没有改动。' ;;
  esac
}

# 换文件夹的半中间被打断，把旧的放回去
cleanup() { [ ! -e "$DIR" ] && [ -d "$TMP/old" ] && mv "$TMP/old" "$DIR"; rm -rf "$TMP"; }

launch() { "$DIR/pmxkx-view" start "$@" </dev/null; }

main() {
  local yes= file= n= was= old= x server= given=
  local -a args=()
  while [ $# -gt 0 ]; do
    case $1 in
      --yes) yes=1 ;;
      --file) [ $# -gt 1 ] || die '--file 后面要写文件名'; file=$2; shift ;;
      --server) [ $# -gt 1 ] || die '--server 后面要写你原来的服务器地址'; server=$2; given=1; shift ;;
      --server=*) server=${1#*=}; given=1 ;;
      *) args+=("$1") ;;
    esac; shift
  done
  [ "$(uname -s)" = Linux ] || die '目前只支持 Linux（Windows 可以在 WSL 里装）。'
  [ -n "${HOME:-}" ] && [ -d "$HOME" ] || die '找不到你的用户目录（HOME 没有设置）。'
  find_python || no_python
  DIR=${PMXKX_DIR:-$HOME/.local/share/pmxkx-view}; LINK=$HOME/.local/bin/pmxkx-view
  if [ -e "$DIR" ] && ! ours "$DIR"; then die "$DIR 已经存在，但不是这个程序装的，没有动它。先把它移走再装。"; fi
  if [ -z "$given" ] && [ ! -s "$DIR/run/server" ]; then
    (: </dev/tty) 2>/dev/null || die '还不知道要连哪个服务器，没有安装。在安装命令后面加上你原来的服务器地址，再运行一次：

  curl -fsSL https://raw.githubusercontent.com/tensam/pmxkx-view/main/install.sh | bash -s -- --server 你原来的服务器地址'
    printf '你原来的服务器地址（客户端里现在填的那个，不带端口）： ' >/dev/tty; read -r server </dev/tty || die '没有安装。'
    given=1
  fi
  [ -z "$given" ] || address "$server"
  mkdir -p "$(dirname "$DIR")" "$HOME/.local/bin" || die '用户目录写不进去。'
  TMP=$(mktemp -d "$DIR.new-XXXXXX") || die '用户目录写不进去。'
  trap cleanup EXIT; trap 'exit 130' INT TERM HUP

  [ -d "$DIR" ] && old=$(cat "$DIR/VERSION")
  if [ "$old" = "$VERSION" ]; then
    say "已经是最新版 $VERSION 。"
  else
    if [ -n "$file" ]; then cp -- "$file" "$TMP/p.tar.gz" || die "读不了 $file"; right "$TMP/p.tar.gz" || die '没有安装：这个文件和校验值对不上，可能没下载完，或者版本不同。'
    else download; fi
    "$PY" -I -c 'import sys,tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2])' "$TMP/p.tar.gz" "$TMP" 2>/dev/null && ours "$TMP/pmxkx-view" || die '没有安装：包解不开，可能磁盘满了。'
    if [ -n "$old" ]; then
      if n=$("$DIR/status" --count 2>/dev/null); then
        was=1
        if [ "$n" != 0 ] && [ -z "$yes" ]; then
          x=0; ask "现在有 $n 个角色正从这里连着游戏，升级会让他们断线。
确定升级吗？输入 y 回车： " || x=$?
          [ $x != 2 ] || die "现在有 $n 个角色正从这里连着游戏，升级会让他们断线，所以没有升级。
等他们下线再来；或者确定要断，就在安装命令的 bash 后面加上： -s -- --yes"
          [ $x = 0 ] || { say "没有升级，$old 继续运行。"; exit 0; }
        fi
        "$DIR/stop" --yes </dev/null || die '旧版停不下来，没有升级。'
      fi
      # 访问码、上次的启动参数都在 run 里，带到新版
      [ -d "$DIR/run" ] && cp -Rp "$DIR/run" "$TMP/pmxkx-view/run"
      mv "$DIR" "$TMP/old" || die '换不了旧文件夹，没有升级。'
    fi
    mv "$TMP/pmxkx-view" "$DIR" || { [ -d "$TMP/old" ] && mv "$TMP/old" "$DIR"; die '装不进去，已恢复原样。'; }
  fi

  if [ -L "$LINK" ] || [ ! -e "$LINK" ]; then ln -sfn "$DIR/pmxkx-view" "$LINK"; else say "$LINK 已经是别的文件，没有动它。"; fi
  if [ ${#args[@]} = 0 ] && [ -f "$DIR/run/args" ]; then while IFS= read -r x; do args+=("$x"); done <"$DIR/run/args"; fi
  [ -z "$given" ] || args+=(--server "$server")
  [ "$old" = "$VERSION" ] || say "装好了，版本 $VERSION${old:+（原来是 $old）}，位置 $DIR"
  say ''
  if ! launch ${args[@]+"${args[@]}"}; then
    if [ -n "$was" ] && [ -d "$TMP/old" ]; then
      mv "$DIR" "$TMP/failed" && mv "$TMP/old" "$DIR" && launch ${args[@]+"${args[@]}"} >/dev/null && die "新版启动不了，已经换回 $old 并重新启动。"
      die '新版启动不了，换回旧版后也没能启动。'
    fi
    die '
程序已经装好，但没有启动起来，原因见上面。'
  fi
  say ''
  say '下一步：把客户端的服务器地址改成 127.0.0.1，端口用上面写的，再用浏览器打开上面的网址。'
}

{ main "$@"; exit $?; }
