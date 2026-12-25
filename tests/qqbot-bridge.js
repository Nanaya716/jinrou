const test = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {createHmac} = require('node:crypto');
const {mkdtempSync, rmSync} = require('node:fs');
const http = require('node:http');
const WebSocket = require('ws');
const {create} = require('../server/qqbot/bridge');
const {images} = require('../server/qqbot/images');

test('QQ attachments use bounded HTTPS downloads from trusted hosts only', async () => {
  let calls = 0;
  const url = 'https://gchat.qpic.cn/sample';
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const request = async (u, opts) => {
    calls++;
    assert.equal(opts.redirect, 'error');
    assert.equal(u.protocol, 'https:');
    return new Response(u.pathname === '/sample' ? png : Buffer.from('not an image'));
  };
  assert.deepEqual(await images([url, url + 'x', 'https://gchat.qpic.cn.example.org/sample'], request),
    [{type: 'image', data: png.toString('base64')}]);
  assert.equal(calls, 2);
  assert.deepEqual(await images([url], async () => new Response(png, {headers: {'content-length': '9000000'}})), []);
});

test('direct MaiBot delivery, memory IDs, stale replies, privacy, rapid replies, disconnect', {timeout: 6000}, async t => {
  const dir = mkdtempSync('/tmp/mai-');
  const alias = s => createHmac('sha256', 'key').update(s).digest('hex').slice(0, 16);
  const cfg = {socket: dir + '/test.sock', bot: '0'.repeat(32), ws: 'fixture',
    group: alias('room'), account: 'fixture'};
  const server = http.createServer();
  const gateway = new WebSocket.Server({server});
  t.after(() => {
    for (const ws of gateway.clients) ws.terminate();
    gateway.close();
    server.close();
    rmSync(dir, {recursive: true, force: true});
  });
  server.listen(cfg.socket);
  await once(server, 'listening');
  const ask = create(cfg, 'key', async () => [{type: 'image', data: 'AQID'}]);
  const m = {group: 'room', user: 'member', name: 'other', id: 'first', text: 'hello', mentioned: false};
  assert.equal(await ask({...m, group: 'other'}), null);
  const connected = once(gateway, 'connection');
  const answer = ask(m);
  const [ws, req] = await connected;
  assert.equal(req.url, '/maim/' + cfg.bot + '/ws');
  assert.equal(req.headers.authorization, cfg.ws);
  assert.equal(req.headers.platform, 'qq');
  const first = JSON.parse((await once(ws, 'message'))[0]);
  assert.equal(first.message_info.user_info.user_id, alias('room\nmember'));
  assert.equal(first.message_info.user_info.user_nickname, m.name);
  let i = 0;
  function send(text, ref, time = Date.now() / 1000, group = cfg.group) {
    const data = [{type: 'text', data: text}];
    if (ref) data.unshift({type: 'reply', data: ref});
    ws.send(JSON.stringify({message_info: {message_id: String(++i), time, platform: 'qq',
      group_info: {group_id: group}}, message_segment: {type: 'seglist', data}}));
  }
  send('filtered', null, 1);
  send('filtered', 'missing');
  send('filtered', null, Date.now() / 1000, 'another');
  send('聊天反馈：内部摘要');
  send('【【收到】】\n[[sticker:疑惑]]', first.message_info.message_id);
  assert.deepEqual(await answer, {reply: '【收到】', sticker: '疑惑'});
  const second = ask({...m, id: 'second', pictures: ['test'], text: '', user: 'other'});
  const packet = JSON.parse((await once(ws, 'message'))[0]);
  assert.equal(packet.message_info.user_info.user_nickname, m.name);
  assert.notEqual(packet.message_info.user_info.user_id, first.message_info.user_info.user_id);
  assert.equal(packet.message_segment.data[0].type, 'image');
  send('好');
  assert.equal((await second).reply, '【好】');
  const third = ask({...m, id: 'third', mentioned: true, name: 'renamed'});
  const renamed = JSON.parse((await once(ws, 'message'))[0]);
  assert.equal(renamed.message_segment.data[0].type, 'at');
  assert.equal(renamed.message_info.user_info.user_id, first.message_info.user_info.user_id);
  assert.equal(renamed.message_info.user_info.user_cardname, 'renamed');
  ws.close();
  assert.equal(await third, null);
  server.close();
  assert.equal(await ask(m), null);
});
