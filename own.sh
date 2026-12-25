#!/bin/sh
# 这台机器的 Python 用不了时，换用自带的一份：sh own.sh 放到哪个文件夹
# 从 pmxkx.com 下载，校验值写死在这里，对不上就不用。成功时最后一行是 python 在哪；不成功就用一句话说原因，退出码不是 0。
# 只放在给的文件夹里，不碰系统的 Python。
base=${PMXKX_BASE:-https://pmxkx.com/get}; base=${base%% *}; to=$1
no() { printf '%s\n' "$*" >&2; exit 1; }
[ -n "$to" ] || no '没有说放到哪里'

case $(uname -m) in x86_64 | amd64) cpu=x86_64 ;; aarch64 | arm64) cpu=aarch64 ;; *) no "没有适合这种处理器（$(uname -m)）的 Python" ;; esac
[ "$(getconf LONG_BIT 2>/dev/null || echo 64)" = 64 ] || no '系统是 32 位的，没有适合的 Python'
if ldd --version 2>&1 | grep -qi musl; then libc=musl; else libc=gnu; fi
case $cpu-$libc in
  x86_64-gnu) name=python-3.12.16-x86_64-gnu-b83b0db1.tar.gz sum=b83b0db190bf0207ece660e305d7d32aa9e8036705d13d667f9e214c806392ce ;;
  x86_64-musl) name=python-3.12.16-x86_64-musl-e5e096bf.tar.gz sum=e5e096bfc951c966ad441693bf8595eeb4bdee79a822d028d334cb427e8782b7 ;;
  aarch64-gnu) name=python-3.12.16-aarch64-gnu-405d5efb.tar.gz sum=405d5efb7e03abf1c8a83026854fb40bda952623f991be036dd6a6cf02d31ce5 ;;
  aarch64-musl) name=python-3.12.16-aarch64-musl-8f90ceae.tar.gz sum=8f90ceaeaf27d661118b420c900d9327ac1700564bf064ffe9ac96a6dc79e6b9 ;;
esac

at=$to/${name%.tar.gz}; py=$at/bin/python3.12
works() { "$py" -I -c 'import asyncio, ctypes, ssl, zlib' >/dev/null 2>&1; }
works && { printf '%s\n' "$py"; exit 0; }
umask 022; mkdir -p "$to" && tmp=$(mktemp -d "$to/.own.XXXXXX") || no '磁盘写不进去，可能满了'
trap 'rm -rf "$tmp"' EXIT; trap 'exit 130' INT TERM HUP

url=$base/python/$name
if command -v curl >/dev/null 2>&1; then
  case $url in https://*) only='--proto =https' ;; *) only= ;; esac
  curl -fsSL $only --connect-timeout 8 --speed-limit 1000 --speed-time 20 --retry 2 -o "$tmp/p" "$url" </dev/null 2>/dev/null
elif command -v wget >/dev/null 2>&1; then wget -q -T 20 -O "$tmp/p" "$url" </dev/null 2>/dev/null
else no '要有 curl 或 wget 才能下载 Python'; fi || no '自带的 Python 没有下载下来，过几分钟再试'

if command -v sha256sum >/dev/null 2>&1; then got=$(sha256sum <"$tmp/p"); elif command -v openssl >/dev/null 2>&1; then got=$(openssl dgst -sha256 -r <"$tmp/p"); else no '这台机器没有办法核对下载的文件'; fi
[ "${got%% *}" = "$sum" ] || no '下载的 Python 和校验值对不上，已丢弃，过几分钟再试'
gzip -dc "$tmp/p" 2>/dev/null | tar -xf - -C "$tmp" 2>/dev/null; rm -f "$tmp/p"
[ -x "$tmp/python/bin/python3.12" ] || no '自带的 Python 解不开，可能磁盘满了，或者没有 tar 和 gzip'
rm -rf "$at"; mv "$tmp/python" "$at" 2>/dev/null; chmod 755 "$at"; chown -R "$(id -u):$(id -g)" "$at" 2>/dev/null
works || no '自带的 Python 在这台机器上也运行不了'
printf '%s\n' "$py"
