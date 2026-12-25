#!/usr/bin/env bash
# 飘渺侠客行图形界面：安装。再运行一次就是升级到最新版。
#   curl -fsSL https://pmxkx.com/get/install.sh | bash
# 可以加的参数（写在 bash -s -- 后面）：
#   --server 地址  游戏服务器地址。平时会自己找到，找不到才问
#   --yes          不用再按 y
#   --file 文件    用已经下载好的包，不联网
# 这个脚本只负责下载、核对、解开，其余在包里的 app/setup.py。
# 全部写在函数里，最后一行才执行：脚本只下载到一半时什么都不会做。

VERSION='202612251040-93a90c2a'
SHA256='e138f7bb9dd33893dc9fb34c15ae1acfe6ce99484983f01a9e0ee1cb2a4cbed5'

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
  die "这台服务器暂时装不了：需要 Python 3.6 或更新的版本，没有找到。先装上：

  $how

再运行一次安装命令。什么都还没有改动。"
}

fetch() {      # fetch 网址 存到哪
  if command -v curl >/dev/null 2>&1; then
    case $1 in https://*) set -- "$1" "$2" --proto '=https' ;; esac
    curl -fL --progress-bar --connect-timeout 8 --speed-limit 1000 --speed-time 20 "${@:3}" -o "$2" "$1" </dev/null
  elif command -v wget >/dev/null 2>&1; then wget -q -T 10 -t 1 -O "$2" "$1" </dev/null
  else die '这台服务器暂时装不了：需要 curl 或 wget 才能下载。装上其中一个再试。'; fi
}

right() { [ "$("$PY" -I -c 'import hashlib,sys; print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$1")" = "$SHA256" ]; }

download() {   # 逐个来源试，直到拿到校验值对得上的包
  local b h bad=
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

main() {
  local file= here x
  local -a args=()
  while [ $# -gt 0 ]; do
    case $1 in
      --file) [ $# -gt 1 ] || die '--file 后面要写文件名'; file=$2; shift ;;
      *) args+=("$1") ;;
    esac; shift
  done
  [ "$(uname -s)" = Linux ] || die '这个要装在 Linux 服务器上：先用 SSH 登录到你挂游戏的那台服务器，再粘贴这一行。'
  [ -n "${HOME:-}" ] && [ -d "$HOME" ] || die '找不到你的用户目录（HOME 没有设置）。'
  find_python || no_python
  TMP=$(mktemp -d) || die '磁盘写不进去，可能满了。'
  trap 'rm -rf "$TMP"' EXIT; trap 'exit 130' INT TERM HUP
  # 从下载好的整个文件夹里运行：旁边就有包，不用联网
  here=$(cd "$(dirname "${BASH_SOURCE[0]:-/-/}")" 2>/dev/null && pwd)
  [ -n "$file" ] || { [ -n "$here" ] && [ -f "${BASH_SOURCE[0]:-}" ] && [ -f "$here/dist/pmxkx-view-$VERSION.tar.gz" ] && file=$here/dist/pmxkx-view-$VERSION.tar.gz; }
  [ -n "$file" ] || { [ -n "$here" ] && [ -f "${BASH_SOURCE[0]:-}" ] && [ -f "$here/pmxkx-view-$VERSION.tar.gz" ] && file=$here/pmxkx-view-$VERSION.tar.gz; }
  if [ -n "$file" ]; then cp -- "$file" "$TMP/p.tar.gz" || die "读不了 $file"; right "$TMP/p.tar.gz" || die '没有安装：这个文件和校验值对不上，可能没下载完，或者版本不同。'
  else download; fi
  "$PY" -I -c 'import sys,tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2])' "$TMP/p.tar.gz" "$TMP" 2>/dev/null && [ -f "$TMP/pmxkx-view/app/setup.py" ] || die '没有安装：包解不开，可能磁盘满了。'
  chmod 755 "$TMP"
  "$PY" -I -B "$TMP/pmxkx-view/app/setup.py" ${args[@]+"${args[@]}"}
}

{ main "$@"; exit $?; }
