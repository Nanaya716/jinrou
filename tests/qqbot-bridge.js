// Run with node --test tests/qqbot-bridge.js. Only a local test server is used.
const assert = require('node:assert/strict');
const http = require('node:http');
const {once} = require('node:events');
const test = require('node:test');
const {ask} = require('../server/qqbot/bridge');

test('QQ bridge sends authenticated local requests and drops failed or excess replies', async t => {
  const original = process.env.QQBOT_AI_TOKEN;
  const pending = [];
  let requests = 0;
  const server = http.createServer(async (req, res) => {
    requests++;
    assert.equal(req.url, '/message');
    assert.equal(req.method, 'POST');
    assert.equal(req.headers.authorization, 'Bearer local-test');
    let data = '';
    for await (const chunk of req) data += chunk;
    const {text} = JSON.parse(data);
    if (text === 'busy') {
      pending.push(res);
      if (pending.length === 16) pending.forEach(r => r.end('{"reply":null}'));
      return;
    }
    if (text === 'invalid') return res.end('{');
    if (text === 'sticker') return res.end('{"reply":null,"sticker":"开心"}');
    if (text === 'redirect') res.writeHead(307, {Location: '/other'});
    if (text === 'oversize') return res.end('x'.repeat(9000));
    res.end(JSON.stringify({reply: text}));
  });
  t.after(() => {
    if (original === undefined) delete process.env.QQBOT_AI_TOKEN;
    else process.env.QQBOT_AI_TOKEN = original;
    server.close();
    server.closeAllConnections();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const {port} = server.address();
  const send = text => ask({text}, port);
  delete process.env.QQBOT_AI_TOKEN;
  assert.equal(await send('no token'), null);
  process.env.QQBOT_AI_TOKEN = 'local-test';
  assert.deepEqual(await send('  你好！ '), {reply: '你好！'});
  assert.equal(requests, 1);
  for (const text of ['redirect', 'invalid', 'oversize', '', null]) {
    assert.equal(await send(text), null);
  }
  const busy = Array.from({length: 16}, () => send('busy'));
  assert.equal(await send('excess'), null);
  await Promise.all(busy);
  assert.equal(requests, 22);
  assert.deepEqual(await send('sticker'), {reply: null, sticker: '开心'});
  assert.deepEqual(await send('done'), {reply: 'done'});
  const timeout = t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort());
  assert.equal(await send('timeout'), null);
  timeout.mock.restore();
  server.close();
  await once(server, 'close');
  assert.equal(await send('offline'), null);
});
