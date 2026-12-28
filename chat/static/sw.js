// Keep private conversations out of CacheStorage.
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Crisp Desk</title><p>暂时无法连接聊天服务，请检查网络后刷新。</p>',
    {headers:{'Content-Type':'text/html; charset=utf-8'}})))
})
