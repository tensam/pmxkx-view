#!/bin/sh
# 挑一个能用的 Python：sh pick.sh 程序在哪 装在哪个文件夹 [怎么挑]。成功就打印它的位置，不成功用一句话说原因，退出码不是 0。
# 先用系统里有的，每个都真的把程序试开一遍才算；都不行就换自带的（own.sh）。安装、开机、升级都走这里。
# 怎么挑：不写就是上面那样；own 直接用自带的；auto 是没人看着的时候：自带的刚才没下载成，一小时内不再下载。
root=$1 dir=$2 how=${3:-}; seen=:
limit=; command -v timeout >/dev/null 2>&1 && timeout 5 true 2>/dev/null && limit='timeout 60'
fit() { $limit "$1" -I -B "$root/app/guard.py" --check </dev/null >/dev/null 2>&1; }
which_one() { "$1" -I -c 'import sys; sys.version_info < (3, 6) and sys.exit(1); print(sys.executable); print(sys.version.split()[0])' </dev/null 2>/dev/null; }

use() {       # 记下来：开机时版本都没变就不用再试
  at=$(printf '%s\n' "$got" | sed -n 1p); [ -x "$at" ] || return 1
  if [ -d "$dir" ] && [ -w "$dir" ]; then
    (umask 022; printf '%s\n' "$at" >"$dir/.python.$$" && mv -f "$dir/.python.$$" "$dir/python"
     printf '%s\n' "$at $(printf '%s\n' "$got" | sed -n 2p) $(cat "$root/VERSION" 2>/dev/null)" >"$dir/.python.$$" && mv -f "$dir/.python.$$" "$dir/python.ok") 2>/dev/null
  fi
  printf '%s\n' "$at"; exit 0
}

if [ "$how" != own ]; then
  for p in "${PMXKX_PYTHON:-}" "$(cat "$dir/python" 2>/dev/null)" python3 /usr/bin/python3 /usr/local/bin/python3 python3.15 python3.14 python3.13 python3.12 python3.11 python3.10 python3.9 python3.8 python3.7 python3.6 /usr/libexec/platform-python; do
    [ -n "$p" ] && command -v "$p" >/dev/null 2>&1 && got=$(which_one "$p") || continue
    case $seen in *":$got:"*) continue ;; esac
    seen=$seen$got:; fit "$p" && use
  done
fi
[ -n "$dir" ] && [ -d "$dir" ] || { echo '没有找到能用的 Python 3' >&2; exit 1; }
[ "$how" != auto ] || [ -z "$(find "$dir/py/failed" -mmin -60 2>/dev/null)" ] || { cat "$dir/py/failed" >&2; exit 1; }
if p=$(sh "$root/own.sh" "$dir/py" 2>&1); then
  p=$(printf '%s\n' "$p" | tail -n 1); at=$p; got=$(which_one "$p") && fit "$p" && { rm -f "$dir/py/failed"; use; }
  why=$([ -n "$got" ] && $limit "$at" -I -B "$root/app/guard.py" --check </dev/null 2>&1 | grep -E '^[A-Za-z_.]*(Error|Exception)' | tail -n 1 | cut -c1-200)      # 已经在本机了，下次不用再下载
  p="换了自带的 Python，画面程序还是打不开${why:+（$why）}"
else { mkdir -p "$dir/py" && printf '%s\n' "$p" >"$dir/py/failed"; } 2>/dev/null
fi
printf '%s\n' "$p" >&2; exit 1
