# 素材来源和许可

| 内容 | 位置 | 来源 | 许可 | 要不要署名 |
|---|---|---|---|---|
| 人物、敌人、特效、部分物品图标 | `web/assets/hero/`、`web/assets/mob/`、`web/assets/` 里的特效和图标 | willYEE《Xianxia Pixel Pack》2.1（作者注明有 AI 辅助） | CC0 1.0，可以随意使用和分发 | 不要求，这里仍注明来源 |
| 音效 | `web/assets/sfx.mp3`、`web/assets/sfx.json` | OpenGameArt 上 artisticdude、Independent.nu、StarNinjas、rubberduck 的音效包，和 Wikimedia Commons 的一段太鼓；逐个网址见 `web/assets/licenses/sounds-cc0.txt` | CC0 1.0，可以随意使用和分发 | 不要求，已列出作者 |
| 像素字体（只留了常用字） | `web/assets/font/` | Fusion Pixel（缝合像素字体），含方舟像素、Cubic 11、Galmuri | SIL OFL 1.1，可以随软件分发，不能单独卖字体 | 必须附许可原文，已附 |
| 绝招的像素特效（引擎和其中十几招） | `web/js/vfx/`，原样拷贝，未改动 | [888wing/pixel-vfx-codex](https://github.com/888wing/pixel-vfx-codex)，版本 7636ee6；部分内容改编自 00GameDevs 和 Amir Mushich 的 pixel-plays | MIT，Copyright (c) 2026 Pixel VFX Codex contributors；第三方：Copyright (c) 2026 00GameDevs (@00vchannel)、Copyright (c) 2026 Amir Mushich | 分发时要保留版权声明和许可原文，见 `web/assets/licenses/pixel-vfx-codex-MIT.txt` |
| 场景、马匹、帽衣靴等图标、网页图标 | 由 `web/js/` 里的代码画出，或在 `web/assets/` | 本程序作者自绘 | 随本程序使用 | 不要求 |

许可原文都在 `web/assets/licenses/`。

除了上表的像素特效库，程序没有用别的第三方代码库；Python 部分只用自带的标准库。

系统的 Python 用不了时，会另外下载一份独立的 CPython 3.12.16，来自 python-build-standalone，删掉了用不到的部分。它不在这个库里，可以再分发。CPython 按 PSF 许可，里面还带着 OpenSSL、zlib、bzip2、libffi、liblzma、libuuid、mpdecimal、expat，各自的许可原文都在下载包的 `licenses/` 里。

Windows 版另有两样：安装时从 python.org 下载官方的 Python（3.12.10、3.8.10 或 3.7.9 的 embeddable 包），原样使用，许可在解开后的 `LICENSE.txt` 里；包里的 `ca.pem` 是 Mozilla 的根证书清单，由 curl 项目整理（https://curl.se/docs/caextract.html），按 MPL 2.0 许可，没有改动。

程序代码的许可：**待定**，由作者以后补上。
