// 打开页面时有文件没取到（手机正换网络、信号断了一下），整页会一直空着。这里等连得上了再重新打开。
// 不是模块，也不引用别的文件：别的都没取到时，它自己也要能跑。
(() => {
  let on = false;
  const wait = s => setTimeout(async () => {
    try { if ((await fetch(location.pathname, { cache: 'no-store' })).ok) return location.reload(); } catch { /* 还没连上 */ }
    wait(Math.min(s * 2, 30));
  }, s * 1000);
  addEventListener('error', e => {
    const n = e.target;
    if (on || !(n instanceof HTMLScriptElement || n instanceof HTMLLinkElement && n.rel === 'stylesheet')) return;
    on = true; wait(2);
    const say = () => { const p = document.querySelector('#net'); p.textContent = '页面没有加载完，正在重试'; p.hidden = false; };
    if (document.querySelector('#net')) say(); else addEventListener('DOMContentLoaded', say);
  }, true);
})();
