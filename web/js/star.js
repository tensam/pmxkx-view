// 老板的收藏：记在服务器上，收藏的不会被自动清掉。只有内网有，观战版不带这个文件。
export async function star(id, on) {
  const r = await fetch('/api/v1/duels/star', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, on }) });
  if (!r.ok) throw new Error(String(r.status));
}
