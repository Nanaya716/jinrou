const test = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {createHmac} = require('node:crypto');
const {mkdtempSync, rmSync} = require('node:fs');
const http = require('node:http');
const WebSocket = require('ws');
const {create} = require('../server/qqbot/bridge');
const sharp = require('sharp');
const {images, fitEmoji} = require('../server/qqbot/images');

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
  assert.deepEqual(await images([{url}, {url: url + 'x'}, {url: 'https://gchat.qpic.cn.example.org/sample'}], request),
    [{type: 'image', data: png.toString('base64')}]);
  assert.equal(calls, 2);
  for (const host of ['grouppro.grouppro.qq.com', 'multimedia.nt.qq.com.cn', 'a.ugcimg.cn', 'multimedia.nt.qq.com']) {
    assert.equal((await images([{url: 'https://' + host + '/sample'}], request))[0].type, 'image');
  }
  for (const host of ['notugcimg.cn', 'a.ugcimg.cn.bad.test', 'a.ugcimg.cn@localhost', 'a.ugcimg.cn:8080']) {
    assert.deepEqual(await images([{url: 'https://' + host + '/sample'}], request), []);
  }
  assert.equal(calls, 6);
  assert.equal((await images([{url, emoji: true}], request))[0].type, 'emoji');
  assert.deepEqual(await images([{url}], async () => new Response(png, {headers: {'content-length': '18000000'}})), []);
});

test('large incoming photo is reduced proportionally before transmission', async () => {
  const raw = await sharp({create:{width:2000, height:1000, channels:3, background:'green'}})
    .png({compressionLevel:0}).toBuffer();
  assert.ok(raw.length > 5 * 1024 * 1024);
  const [part] = await images([{url:'https://img.ugcimg.cn/image'}], async () => new Response(raw));
  const buf = Buffer.from(part.data, 'base64');
  const {width, height} = await sharp(buf).metadata();
  assert.deepEqual([width, height], [1600, 800]);
  assert.ok(buf.length <= 5 * 1024 * 1024);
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
  let now = Date.now();
  const ask = create(cfg, 'key', async () => [{type: 'image', data: 'AQID'}], () => now);
  const m = {group: 'room', user: 'member', name: 'other', id: 'first', text: 'hello', mentioned: false};
  assert.equal(await ask({...m, group: 'other'}), null);
  const connected = once(gateway, 'connection');
  const received = [];
  const record = (part, seq) => received.push({...part, seq});
  const emoji = (await sharp({create: {width: 600, height: 300, channels: 3, background: 'blue'}})
    .jpeg().toBuffer()).toString('base64');
  await ask(m, record);
  const [ws, req] = await connected;
  assert.equal(req.url, '/maim/' + cfg.bot + '/ws');
  assert.equal(req.headers.authorization, cfg.ws);
  assert.equal(req.headers.platform, 'qq');
  const first = JSON.parse((await once(ws, 'message'))[0]);
  assert.equal(first.message_info.user_info.user_id, alias('room\nmember'));
  assert.equal(first.message_info.user_info.user_nickname, m.name);
  let i = 0;
  function send(text, ref, time = Date.now() / 1000, group = cfg.group) {
    const data = typeof text === 'string' ? [{type: 'text', data: text}] : text;
    if (ref) data.unshift({type: 'reply', data: ref});
    ws.send(JSON.stringify({message_info: {message_id: String(++i), time, platform: 'qq',
      group_info: {group_id: group}}, message_segment: {type: 'seglist', data}}));
  }
  send('filtered', null, 1);
  send('filtered', 'missing');
  send('filtered', null, Date.now() / 1000, 'another');
  send('聊天反馈：内部摘要');
  const pic = {type: 'emoji', data: emoji};
  send('【【收到】】', first.message_info.message_id);
  send([pic, pic], first.message_info.message_id);
  const packets = [];
  for (let j = 0; j < 5; j++) {
    await ask({...m, id: 'another-' + j, pictures: ['test'], text: '', user: j ? m.user : 'other',
      mentioned: !!j, name: j ? 'renamed' : m.name}, record);
    const packet = JSON.parse((await once(ws, 'message'))[0]);
    packets.push(packet);
    const ref = packet.message_info.message_id;
    send([pic], ref);
    send('正文' + j, ref);
    send([pic], ref);
  }
  assert.equal(packets[0].message_info.user_info.user_nickname, m.name);
  assert.notEqual(packets[0].message_info.user_info.user_id, first.message_info.user_info.user_id);
  assert.equal(packets[0].message_segment.data[0].type, 'image');
  assert.equal(packets[1].message_segment.data[0].type, 'at');
  assert.equal(packets[1].message_info.user_info.user_id, first.message_info.user_info.user_id);
  assert.equal(packets[1].message_info.user_info.user_cardname, 'renamed');
  // All valid emoji frames pass, including two in one frame and consecutive turns.
  for (let i = 0; i < 200 && received.length < 18; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(received.map(r => r.reply || 'emoji'),
    ['【收到】', 'emoji', 'emoji', ...packets.flatMap((_, j) => ['emoji', '【正文' + j + '】', 'emoji'])]);
  assert.deepEqual(received.map(r => r.seq), Array.from({length: 6}, () => [1, 2, 3]).flat());
  const offset = received.length;
  const extra = [];
  for (const id of ['older','newer']) {
    await ask({...m, id}, (part, seq) => extra.push([id, part.reply, seq]));
    await once(ws, 'message');
  }
  ws.send(JSON.stringify({message_info: {message_id: 'anchor', platform: 'qq', time: Date.now()/1000,
    group_info: {group_id: cfg.group}, additional_config: {reply_anchor: alias('room\nolder')}},
    message_segment: {type: 'text', data: 'A'}}));
  send('B');
  for (let i = 0; i < 100 && extra.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(extra, [['older','【A】',1], ['newer','【B】',1]]);
  // Keep the same anchor after a reply, a newer message and the former 37s timeout.
  now += 38000;
  const old = first.message_info.message_id;
  send('第二条文字', old, now / 1000);
  send([{type:'image', data:emoji}], old, now / 1000);
  send('后续说明', old, now / 1000);
  for (let i = 0; i < 100 && received.length < offset + 3; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(received[offset].reply, '【第二条文字】');
  assert.equal(received[offset + 1].image.picture, true);
  assert.equal(received[offset + 1].image.data.toString('base64'), emoji);
  assert.equal(received[offset + 2].reply, '【后续说明】');
  assert.deepEqual(received.slice(offset).map(r => r.seq), [4,5,6]);
  for (let j = 0; j < 130; j++) {
    const packetReady = once(ws, 'message');
    await ask({...m, id: 'busy-' + j}, record);
    await packetReady;
  }
  now += 60 * 60 * 1000 - 38000;
  send('expired', old, now / 1000);
  send('ok', alias('room\nbusy-129'), now / 1000);
  for (let i = 0; i < 100 && received.length < offset + 4; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(received.slice(offset + 3), [{reply:'【ok】', seq:1}]);
  ws.close();
  await once(ws, 'close');
  server.close();
  assert.equal(await ask(m), null);
});

test('emoji size, aspect ratio, alpha, no enlargement and invalid input', async () => {
  for (const [w, h, outW, outH] of [[1160,1280,232,256], [1280,1126,256,225], [90,61,90,61]]) {
    const input = await sharp({create: {width:w, height:h, channels:4, background:'#edc5'}}).png().toBuffer();
    const result = await fitEmoji(input.toString('base64'));
    assert.ok(result.data.length <= 300000);
    const meta = await sharp(result.data).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [outW, outH, true]);
  }
  assert.equal(await fitEmoji('not an image'), null);
  assert.equal(await fitEmoji(Buffer.from('not an image').toString('base64')), null);
});
