// 打开页面时有文件没取到（手机正换网络、信号断了一下），整页会一直空着。这里等连得上了再重新打开，连着几次还不行就停。
// 不是模块，也不引用别的文件：别的都没取到时，它自己也要能跑。内网、朋友端、观战站共用。
(() => {
  const MOST = 4, KEY = 'again'; let on = false, n = MOST;
  try { const [k, at] = JSON.parse(sessionStorage.getItem(KEY)) || [0, 0]; n = Date.now() - at < 120000 ? k : 0; } catch { /* 记不了次数，就不自动刷 */ }
  const note = v => { try { v ? sessionStorage.setItem(KEY, JSON.stringify([v, Date.now()])) : sessionStorage.removeItem(KEY); } catch { /* 同上 */ } };
  const say = t => {
    const put = () => { const p = document.querySelector('#net'); p.textContent = t; p.hidden = false; };
    if (document.querySelector('#net')) put(); else addEventListener('DOMContentLoaded', put);
  };
  const wait = s => setTimeout(async () => {
    let ok = false; try { ok = (await fetch(location.pathname, { cache: 'no-store' })).ok; } catch { /* 还没连上，不算次数 */ }
    if (!ok) return wait(Math.min(s * 2, 30));
    note(n + 1); location.reload();
  }, s * 1000);
  const lost = () => {
    if (on) return; on = true;
    if (n >= MOST) { note(0); return say('页面一直没有加载完，请看看网络，再手动刷新'); }      // 人刷新以后重新算
    say('页面没有加载完，正在重试'); wait(2 ** (n + 1));
  };
  addEventListener('lost', lost);
  addEventListener('error', e => { const t = e.target; if (t instanceof HTMLScriptElement || t instanceof HTMLLinkElement && t.rel === 'stylesheet') lost(); }, true);
})();
