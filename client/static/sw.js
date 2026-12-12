// Only handle failed page loads. Sessions, live games and RPC responses stay on the network.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/app/')) return;
  event.respondWith(
    fetch(request).catch(
      () => new Response(
        `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="theme-color" content="#191b24">
        <title>月下人狼</title>
        <style>
          html, body { overscroll-behavior: none; }
          body { margin: 0; font: 16px system-ui; text-align: center; color: #191b24; }
          header { padding: 14px; background: #191b24; color: white; font: bold 21px serif; }
          h1 { margin: 20vh 0 0; font-size: 22px; }
          p { color: #626775; margin: 10px 16px 22px; }
          button { font: inherit; padding: 12px 32px; background: #111d8a; color: white; border: 0; border-radius: 9px; }
        </style>
        <header>月下人狼</header>
        <h1>暂时无法连接服务器</h1><p>请检查网络，连接恢复后再试。</p>
        <button type="button" onclick="location.reload()">重新连接</button>
        </html>`,
        {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        },
      ),
    ),
  );
});
