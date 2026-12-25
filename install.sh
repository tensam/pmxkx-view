#!/bin/sh
# 飘渺侠客行图形界面：安装。再运行一次就是升级到最新版。
#   curl -fsSL https://pmxkx.com/get/install.sh | sh
# 可以加的参数（写在 sh -s -- 后面）：
#   --server 地址  游戏服务器地址。平时会自己找到，找不到才问
#   --yes          不用再按 y
#   --file 文件    用已经下载好的包，不联网
# 这个脚本只负责下载、核对、解开，挑一个能用的 Python，其余在包里的 app/setup.py。任何 sh 都能跑，不要求有 bash 和 Python。
# 全部写在函数里，最后一行才执行：脚本只下载到一半时什么都不会做。

VERSION='202612252300-62bee9b3'
SHA256='967ad070afe58e71e4003025cc6fb73a2f6ea35eb389ff5497704e016fc5745b'

say() { printf '%s\n' "$*"; }
die() { printf '%s\n' "$*" >&2; exit 1; }

no_python() {  # no_python 原因
  case $1 in *画面程序*) die "没有安装：$1。什么都还没有改动，游戏不受影响。
这是这一版程序的毛病，不用装别的东西。过一阵再把同一行命令粘贴一次。" ;; esac
  how='用系统的软件管理工具安装 python3'
  if command -v apt-get >/dev/null 2>&1; then how='apt update && apt install -y python3'
  elif command -v dnf >/dev/null 2>&1; then how='dnf install -y python3'
  elif command -v yum >/dev/null 2>&1; then how='yum install -y python3'
  elif command -v pacman >/dev/null 2>&1; then how='pacman -S python'
  elif command -v zypper >/dev/null 2>&1; then how='zypper install python3'
  elif command -v apk >/dev/null 2>&1; then how='apk add python3'; fi
  [ "$(id -u)" = 0 ] || how="sudo sh -c '$how'"
  die "没有安装：$1。什么都还没有改动。
过几分钟再运行一次安装命令。还不行就先装系统的 Python 3，再运行一次：

  $how"
}

fetch() {      # fetch 网址 存到哪
  if command -v curl >/dev/null 2>&1; then
    case $1 in https://*) only='--proto =https' ;; *) only= ;; esac
    curl -fL --progress-bar --connect-timeout 8 --speed-limit 1000 --speed-time 20 $only -o "$2" "$1" </dev/null
  elif command -v wget >/dev/null 2>&1; then
    once=; wget --version >/dev/null 2>&1 && once='-t 1'      # 精简系统里的 wget 不认 -t
    wget -q -T 10 $once -O "$2" "$1" </dev/null
  else die '这台服务器暂时装不了：需要 curl 或 wget 才能下载。装上其中一个再试。'; fi
}

sum() {        # 文件的校验值
  if command -v sha256sum >/dev/null 2>&1; then sha256sum <"$1"
  elif command -v openssl >/dev/null 2>&1; then openssl dgst -sha256 -r <"$1"
  elif command -v python3 >/dev/null 2>&1; then python3 -I -c 'import hashlib,sys; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())' <"$1"
  else die '这台服务器暂时装不了：没有办法核对下载的文件，要有 sha256sum、openssl 或 python3 其中一个。'; fi
}
right() { got=$(sum "$1") || exit 1; [ "${got%% *}" = "$SHA256" ]; }

download() {   # 逐个来源试，直到拿到校验值对得上的包
  bad=
  for b in ${PMXKX_BASE:-https://pmxkx.com/get https://raw.githubusercontent.com/tensam/pmxkx-view/main https://cdn.jsdelivr.net/gh/tensam/pmxkx-view@main}; do
    h=${b#*//}; h=${h%%/*}
    say "正在从 $h 下载 $VERSION（约 4 MB）……"
    if ! fetch "$b/dist/pmxkx-view-$VERSION.tar.gz" "$TMP/p.tar.gz"; then say "从 $h 下载没有成功。"; continue; fi
    right "$TMP/p.tar.gz" && return 0
    bad=1; say '下载到的文件和校验值对不上，已丢弃。'
  done
  [ -z "$bad" ] || die '没有安装：下载的内容不完整或被改过。过几分钟再试一次。原来的东西没有改动。'
  die '没有安装：下载不了。看看网络，或者照说明里的“下载不动怎么办”换个办法。原来的东西没有改动。'
}

unpack() {
  if command -v tar >/dev/null 2>&1 && command -v gzip >/dev/null 2>&1; then gzip -dc "$TMP/p.tar.gz" 2>/dev/null | (cd "$TMP" && tar -xf -) 2>/dev/null; return; fi
  for p in python3 /usr/libexec/platform-python; do
    command -v "$p" >/dev/null 2>&1 && { "$p" -I -c 'import sys,tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2])' "$TMP/p.tar.gz" "$TMP" 2>/dev/null; return; }
  done
  die '这台服务器暂时装不了：没有 tar 和 gzip，解不开下载的包。先用系统的软件管理工具装上 tar 和 gzip，再运行一次。'
}

room() {       # 临时文件夹。有的服务器不许运行 /tmp 里的程序，那就放到自己的用户目录
  TMP=$(mktemp -d) || die '磁盘写不进去，可能满了。'
  printf '#!/bin/sh\nexit 0\n' >"$TMP/x" && chmod 700 "$TMP/x" || die '磁盘写不进去，可能满了。'
  "$TMP/x" 2>/dev/null && return
  rm -rf "$TMP"; TMP=$(mktemp -d "$HOME/.pmxkx.XXXXXX") || die '磁盘写不进去，可能满了。'
}

main() {
  file= here= n=$#
  while [ "$n" -gt 0 ]; do      # 把 --file 挑出来，其余原样留着
    a=$1; shift; n=$((n - 1))
    if [ "$a" = --file ]; then [ "$n" -gt 0 ] || die '--file 后面要写文件名'; file=$1; shift; n=$((n - 1)); else set -- "$@" "$a"; fi
  done
  [ "$(uname -s)" = Linux ] || die '这个要装在 Linux 服务器上：先用 SSH 登录到你挂游戏的那台服务器，再粘贴这一行。'
  [ -n "${HOME:-}" ] && [ -d "$HOME" ] || die '找不到你的用户目录（HOME 没有设置）。'
  TMP=; trap '[ -z "$TMP" ] || rm -rf "$TMP"' EXIT; trap 'exit 130' INT TERM HUP; room
  # 从下载好的整个文件夹里运行：旁边就有包，不用联网。从管道进来的 $0 是 sh、bash 这样的名字
  case $0 in *install*.sh) [ ! -f "$0" ] || here=$(cd "$(dirname "$0")" 2>/dev/null && pwd) ;; esac
  for x in ${here:+"$here/dist/pmxkx-view-$VERSION.tar.gz" "$here/pmxkx-view-$VERSION.tar.gz"}; do [ -n "$file" ] || [ ! -f "$x" ] || file=$x; done
  if [ -n "$file" ]; then cp -- "$file" "$TMP/p.tar.gz" || die "读不了 $file"; right "$TMP/p.tar.gz" || die '没有安装：这个文件和校验值对不上，可能没下载完，或者版本不同。'
  else download; fi
  unpack; [ -f "$TMP/pmxkx-view/app/setup.py" ] || die '没有安装：包解不开，可能磁盘满了。'
  chmod 755 "$TMP"; mkdir "$TMP/set"; chmod 755 "$TMP/set"; old=
  for x in "${PMXKX_DIR:-/opt/pmxkx-view}" "$HOME/.local/share/pmxkx-view"; do [ -n "$old" ] || [ ! -f "$x/python" ] || old=$(cat "$x/python" 2>/dev/null); done
  [ -z "$old" ] || printf '%s\n' "$old" >"$TMP/set/python"      # 装过的先试原来那个
  PY=$(PMXKX_BASE="${PMXKX_BASE:-https://pmxkx.com/get}" sh "$TMP/pmxkx-view/pick.sh" "$TMP/pmxkx-view" "$TMP/set" 2>"$TMP/why") || no_python "$(tail -n 1 "$TMP/why")"
  "$PY" -I -B "$TMP/pmxkx-view/app/setup.py" "$@"
}

{ main "$@"; exit $?; }
