# 飘渺侠客行图形界面：装到 Windows。再运行一次就是升级到最新版。
# 只负责下载、核对、解开，其余在包里的 app/setup.py。PowerShell 2.0 起都能跑。全部写在函数里，最后一行才执行：只下载到一半时什么都不会做。
# 不能接住或者转走 Python 的输出：那样中文会乱，问的话也出不来。
function PmxkxInstall {
  $Version = '202612252300-62bee9b3'; $Sha = 'a080007c8d223eda11e77d5f0dd93d31283defe49a3db5a30f5610851c4c44cd'
  $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
  $base = @('https://pmxkx.com/get', 'https://raw.githubusercontent.com/tensam/pmxkx-view/main', 'https://cdn.jsdelivr.net/gh/tensam/pmxkx-view@main')
  if ($env:PMXKX_BASE) { $base = $env:PMXKX_BASE -split ' ' }
  $files = @{
    'python-3.12.10-embed-amd64.zip' = '4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3'
    'python-3.8.10-embed-amd64.zip' = 'abbe314e9b41603dde0a823b76f5bbbe17b3de3e5ac4ef06b759da5466711271'
    'python-3.8.10-embed-win32.zip' = '760dc79bcb434ee80b1001a30bb6f798287881851bac6d8137867894d40ef1fc'
    'python-3.7.9-embed-amd64.zip' = '18627a097adf47829a847053febac5532376075243e233bd9ec61d6ea09dee1f'
    'python-3.7.9-embed-win32.zip' = '010cef379e1096cebf667e8f2c92a72dc455c927c7f7b8ca8e029975d81946bf'
    'Windows6.1-KB2999226-x64.msu' = '43234d2986ca9b0de75d5183977964d161a8395c3396279ddfc9b20698e5bc34'
    'Windows6.1-KB2999226-x86.msu' = '909e76c81ef0eb176144b253ddffe7a8fdfacebfaa15e97def003d2262fbf084'
  }

  function Sum($p) {
    $h = New-Object Security.Cryptography.SHA256Managed; $f = [IO.File]::OpenRead($p)
    try { return ([BitConverter]::ToString($h.ComputeHash($f)) -replace '-', '').ToLower() } finally { $f.Close() }
  }
  # 逐个来源试，直到拿到校验值对得上的
  function Fetch($urls, $to, $sum, $what) {
    $bad = $false
    foreach ($u in $urls) {
      $h = ([Uri]$u).Host; Write-Host "正在从 $h 下载$what……"
      try {
        $r = [Net.WebRequest]::Create($u); $r.Timeout = 10000; $r.ReadWriteTimeout = 20000; $r.UserAgent = 'pmxkx-view'
        $a = $r.GetResponse(); $s = $a.GetResponseStream(); $f = [IO.File]::Create($to)
        try { $b = New-Object byte[] 65536; while (($n = $s.Read($b, 0, $b.Length)) -gt 0) { $f.Write($b, 0, $n) } } finally { $f.Close(); $a.Close() }
      } catch { Write-Host "从 $h 下载没有成功。"; continue }
      if ((Sum $to) -eq $sum) { return }
      $bad = $true; Write-Host '下载到的文件和校验值对不上，已丢弃。'
    }
    if ($bad) { throw 'pmxkx:没有安装：下载的内容不完整或被改过。过几分钟再试一次。原来的东西没有改动。' }
    throw 'pmxkx:没有安装：下载不了。看看网络，过几分钟再把同一行粘贴一次。原来的东西没有改动。'
  }
  function Unzip($zip, $to) {
    [void][IO.Directory]::CreateDirectory($to)
    try { Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($zip, $to); return } catch { }
    $sh = New-Object -ComObject Shell.Application; $sh.NameSpace($to).CopyHere($sh.NameSpace($zip).Items(), 1556)      # 老系统没有上面那个
    for ($i = 0; $i -lt 100 -and @(Get-ChildItem $to).Count -lt $sh.NameSpace($zip).Items().Count; $i++) { Start-Sleep -Milliseconds 200 }
  }

  # 老系统没打过更新时缺微软的“通用 C 运行库”，Python 打不开。从微软的更新包里取出那几个文件，只放在 Python 旁边，不装更新、不动系统
  function Crt($to) {
    $a = 'x86'; $n = '4/F/E/4FE73868-5EDD-4B47-8B33-CE1BB7B2B16A'; if ($py -like '*amd64') { $a = 'x64'; $n = '1/1/5/11565A9A-EA09-4F0A-A57E-520D5D138140' }
    $m = "Windows6.1-KB2999226-$a.msu"; $u = Join-Path $tmp 'u'; $k = Join-Path $tmp 'k.msu'; [void][IO.Directory]::CreateDirectory("$u\d")
    Fetch (@($base | Select-Object -First 1 | ForEach-Object { "$_/python/$m" }) + "https://download.microsoft.com/download/$n/$m") $k $files[$m] '微软的通用 C 运行库（约 1 MB）'
    $ex = "$env:SystemRoot\System32\expand.exe"
    & $ex $k "-F:Windows6.1-KB2999226-$a.cab" $u | Out-Null
    & $ex "$u\Windows6.1-KB2999226-$a.cab" '-F:*.dll' "$u\d" | Out-Null
    $w = 'x86_*'; if ($a -eq 'x64') { $w = 'amd64_*' }
    Get-ChildItem "$u\d" | Where-Object { $_.Name -like $w } | Sort-Object Name | ForEach-Object { Copy-Item (Join-Path $_.FullName '*.dll') $to -Force }
  }

  # TinTin++ 开在 Windows 里的 Linux（WSL）时，装 Linux 版，装在它里面。加入码走环境，不进命令行
  function InWsl($more, $got) {
    $w = @("$env:SystemRoot\Sysnative\wsl.exe", "$env:SystemRoot\System32\wsl.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    $names = @(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss\*' -ErrorAction SilentlyContinue | ForEach-Object { $_.DistributionName } | Where-Object { $_ -and $_ -notlike 'docker-desktop*' })
    if (-not $w -or -not $names.Count) { return }
    $sh = 'get() { if command -v curl >/dev/null 2>&1; then curl -fsSL --connect-timeout 8 -m 30 "$1/install.sh"; else wget -qO- -T 8 "$1/install.sh"; fi </dev/null; }
      s=; for u in $PMXKX_BASE; do s=$(get "$u") && break; done
      [ -n "$s" ] || { echo "安装程序下载不了，什么都没有改动。过几分钟再粘贴一次。"; exit 1; }
      printf "%s\n" "$s" | sh -s -- "$@"'
    $b = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($sh -replace "`r", ''))); $was = $env:WSLENV
    foreach ($n in $names) {
      & $w -d $n --exec sh -c "cat /proc/[0-9]*/comm 2>/dev/null | grep -qxiE 'tt[+][+]|tintin([+][+])?|wintintin'" | Out-Null
      if ($LASTEXITCODE -ne 0) { continue }
      Write-Host "你的 TinTin++ 开在 $n 里（Windows 里的 Linux），就装在它里面……"
      $env:PMXKX_PASS = $pass; $env:PMXKX_BASE = $base -join ' '; $env:WSLENV = 'PMXKX_PASS/u:PMXKX_BASE/u'
      try { & $w -d $n --exec sh -c "cd; f=`$(mktemp); echo $b | base64 -d >`$f; sh `$f $more; r=`$?; rm -f `$f; exit `$r"; $got.code = $LASTEXITCODE } finally { $env:WSLENV = $was; $env:PMXKX_PASS = $null }
    }
  }

  $pass = $env:PMXKX_PASS; $tmp = $null; $code = 1
  try {
    $v = [Environment]::OSVersion.Version; $wide = $env:PROCESSOR_ARCHITECTURE -eq 'AMD64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'AMD64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64' -or $env:PROCESSOR_ARCHITECTURE -eq 'ARM64'
    if ($v -lt [Version]'6.1') { throw 'pmxkx:这台电脑的 Windows 太旧，装不了。要 Windows 7 或 Windows Server 2008 R2 以后的。什么都没有改动。' }
    $got = @{}; InWsl ($args -join ' ') $got
    if ($got.Count -and -not @(& "$env:SystemRoot\System32\tasklist.exe" /nh /fo csv | Where-Object { $_ -match '^"(tt\+\+|tintin(\+\+)?|wintin\+\+)\.exe"' }).Count) {      # 第一代 WSL 里的也列在这里，名字没有 .exe
      $code = $got.code; return }
    if ($got.Count) { Write-Host "`nWindows 里也开着 TinTin++，接着装 Windows 版……" }
    $pv = '3.8.10'; if ($v.Major -ge 10 -and $wide) { $pv = '3.12.10' } elseif ($v -lt [Version]'6.2') { $pv = '3.7.9' }      # 3.8 在没打过更新的 Windows 7、2008 R2 上用不了加密连接
    $py = "python-$pv-embed-win32"; if ($wide) { $py = "python-$pv-embed-amd64" }
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('pmxkx-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)); [void][IO.Directory]::CreateDirectory($tmp)
    $dir = $env:PMXKX_DIR; if (-not $dir) { $dir = Join-Path $env:LOCALAPPDATA 'pmxkx-view' }
    if (-not $env:PMXKX_DIR -and (Test-Path $dir) -and @(Get-ChildItem $dir | Where-Object { 'py', 'bin' -notcontains $_.Name }).Count -eq 0) {      # 刚卸载，还没删完
      for ($i = 0; $i -lt 30 -and (Test-Path $dir); $i++) { Start-Sleep -Milliseconds 200 }
      if (Test-Path $dir) { try { [IO.Directory]::Delete($dir, $true) } catch { } }
    }
    $exe = Join-Path $dir "py\$py\python.exe"                       # 装过的直接用，不重新下载
    if (-not (Test-Path (Join-Path $dir "py\$py\ok"))) {
      $zip = Join-Path $tmp 'py.zip'; $from = @($base | Select-Object -First 1 | ForEach-Object { "$_/python/$py.zip" }) + "https://www.python.org/ftp/python/$pv/$py.zip" + "https://registry.npmmirror.com/-/binary/python/$pv/$py.zip"
      Fetch $from $zip $files["$py.zip"] ' Python（约 11 MB，只有这个程序自己用）'
      Unzip $zip (Join-Path $tmp $py); $exe = Join-Path $tmp "$py\python.exe"
      if ($v.Major -lt 10 -and -not (Test-Path "$env:SystemRoot\System32\ucrtbase.dll")) { Crt (Join-Path $tmp $py) }
    }
    $ok = $false; try { & $exe -I -c 'import ssl, ctypes, asyncio, socket'; $ok = $LASTEXITCODE -eq 0 } catch { }
    if (-not $ok) { throw 'pmxkx:没有安装：这台电脑的系统太久没更新，程序打不开。先在“Windows 更新”里把更新装完，重启后再把同一行粘贴一次。什么都没有改动。' }
    $tar = Join-Path $tmp 'p.tar.gz'
    Fetch ($base | ForEach-Object { "$_/dist/pmxkx-view-win-$Version.tar.gz" }) $tar $Sha " $Version（约 4 MB）"
    & $exe -W ignore -I -m tarfile -e $tar $tmp
    if (-not (Test-Path "$tmp\pmxkx-view\app\setup.py")) { throw 'pmxkx:没有安装：包解不开，可能磁盘满了。' }
    if ($pass) { $env:PMXKX_PASS = $pass }
    & $exe -I -B "$tmp\pmxkx-view\app\setup.py" @args
    $code = $LASTEXITCODE
  } catch {
    $m = "$($_.Exception.Message)"
    if ($m.StartsWith('pmxkx:')) { Write-Host $m.Substring(6) } else { Write-Host "没有安装：$m`n过几分钟再把同一行粘贴一次。" }
  } finally {
    $env:PMXKX_PASS = $null
    if ($tmp) { for ($i = 0; $i -lt 10 -and (Test-Path $tmp); $i++) { try { [IO.Directory]::Delete($tmp, $true) } catch { Start-Sleep -Milliseconds 300 } } }
  }
  $global:LASTEXITCODE = $code
}
PmxkxInstall @args
