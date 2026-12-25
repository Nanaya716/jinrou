import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrain } from '../brain.js';
import { mockModel } from '../mock.js';
import { createInbox } from '../inbox.js';
import { createService } from '../server.js';
import bridge from '../../server/qqbot/bridge.js';

const message = {id: '1', group: 'group-secret', user: 'user-secret',
  name: '测试', text: '今晚谁来', mentioned: true};

test('only the selected member in the bound group supplies style examples', async t => {
  const calls = [];
  const brain = await createBrain({
    directory: null, apiKey: 'offline', transport: mockModel(calls),
    styleReference: {group_openid: message.group, member_openid: message.user},
  });
  t.after(() => brain.close());
  await brain.generate(message.group, [message, {...message, user: 'other'}]);
  const messages = calls.at(-1).messages;
  const [target, sameName] = JSON.parse(messages.at(-1).content);
  assert.equal(target.styleExample, true);
  assert.equal(sameName.styleExample, undefined);
  assert.ok(messages[0].content.includes(target.member));
  await brain.generate('different-group', [message]);
  assert.doesNotMatch(JSON.stringify(calls.at(-1)), /styleExample|本群风格参考成员代号/);
  assert.doesNotMatch(JSON.stringify(calls), /user-secret|group-secret/);
});

test('real QQ bridge, loopback authentication, batching, silence and cooldown', async t => {
  const token = 'local-test-only-123456';
  const batches = [];
  const receive = createInbox(async (group, items) => {
    batches.push(items);
    return items.at(-1).text;
  }, {delay: 15, topics: ['开心']});
  const server = createService(token, receive);
  const original = process.env.QQBOT_AI_TOKEN;
  t.after(() => {
    server.close();
    server.closeAllConnections();
    if (original === undefined) delete process.env.QQBOT_AI_TOKEN;
    else process.env.QQBOT_AI_TOKEN = original;
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const send = fields => bridge.ask({...message, ...fields}, server.address().port);
  process.env.QQBOT_AI_TOKEN = 'invalid';
  assert.equal(await send({}), null);
  process.env.QQBOT_AI_TOKEN = token;
  assert.equal(await send({user: ''}), null);
  assert.equal(await send({text: 'a'.repeat(1001)}), null);
  assert.equal(batches.length, 0);
  assert.deepEqual(await Promise.all([send({mentioned: false}), send({id: '2'})]), [null, {reply: message.text}]);
  assert.equal(batches[0].length, 2);
  assert.equal(await send({mentioned: false}), null);
  assert.equal(batches.length, 1);
  assert.equal(await send({text: 'PASS'}), null);
  assert.deepEqual(await send({text: '点名'}), {reply: '点名'});
  assert.deepEqual(await send({text: '赢了！\n[[sticker:开心]]'}), {reply: '赢了！', sticker: '开心'});
  assert.deepEqual(await send({text: '[[sticker:开心]]'}), {reply: null, sticker: '开心'});
  assert.equal(await send({text: '[[sticker:未知]]'}), null);
});

test('a 10000-message burst keeps recent context and issues one decision', async () => {
  const batches = [];
  const receive = createInbox(async (_, items) => {
    batches.push(items);
    return 'PASS';
  }, {delay: 10});
  const burst = Array.from({length: 10000}, (_, i) =>
    receive({...message, mentioned: false, id: String(i), text: '哈'.repeat(250)}));
  await Promise.all(burst);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 16);
  assert.equal(batches[0][0].id, '9984');
  assert.equal(batches[0].at(-1).id, '9999');
});

test('busy burst and rate limit bound the number of generations', async () => {
  let calls = 0;
  const receive = createInbox(async () => { calls++; return 'PASS'; });
  await Promise.all(Array.from({length: 1000}, () => receive(message)));
  assert.equal(calls, 1);
  for (let i = 0; i < 15; i++) await receive(message);
  assert.equal(calls, 8);
});

test('SQLite survives reopen, isolates groups, uses pseudonyms and triggers both compression stages', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'jinrou-test-'));
  const calls = [];
  const options = {directory, apiKey: 'offline', modelName: 'gpt-6-luna', transport: mockModel(calls),
    messageTokens: 220, observationTokens: 50};
  let brain = await createBrain(options);
  t.after(async () => {
    await brain.close();
    await rm(directory, {recursive: true, force: true, maxRetries: 3});
  });
  const send = (group, text) => brain.generate(group, [{...message, text}]);
  await send(message.group, '机密话题 <@other-secret>');
  await brain.close();
  brain = await createBrain(options);
  await send('other', '新话题');
  assert.ok(!JSON.stringify(calls.at(-1)).includes('机密话题'));
  await send(message.group, '继续');
  assert.ok(JSON.stringify(calls.at(-1)).includes('机密话题'));
  for (let i = 0; i < 10; i++) await send(message.group, '喜欢短局' + '哈'.repeat(120));
  assert.ok(calls.some(c => c.messages[0].content.includes('memory observation reflections')));
  for (const request of calls) {
    assert.equal(request.model, 'gpt-6-luna');
    assert.equal(request.reasoning_effort, 'none', request.messages[0].content.slice(0, 80));
  }
  assert.ok(JSON.stringify(calls.at(-1)).includes('用户喜欢短局'));
  assert.ok(!JSON.stringify(calls.at(-1)).includes('机密话题'));
  assert.doesNotMatch(JSON.stringify(calls), /user-secret|group-secret|other-secret/);
  console.log('Peak RSS (MiB)', Math.round(process.resourceUsage().maxRSS / 1024));
});

test('only the model uses the loopback HTTP proxy, and a failure never retries directly', async t => {
  t.mock.method(console, 'error', () => {});
  const {createServer} = await import('node:http');
  const proxy = createServer();
  const targets = [];
  proxy.on('connect', (req, socket) => {
    targets.push(req.url);
    socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  t.after(() => proxy.close());
  const brain = await createBrain({
    apiKey: 'offline', directory: null, dailyLimit: 1,
    proxy: 'http://127.0.0.1:' + proxy.address().port,
  });
  t.after(() => brain.close());
  await assert.rejects(brain.generate(message.group, [message]));
  assert.deepEqual(targets, ['api.openai.com:443']);
  await assert.rejects(brain.generate(message.group, [message]));
  assert.equal(targets.length, 1);
});

test('upstream errors neither retry nor echo user text', async t => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args));
  let attempts = 0;
  const brain = await createBrain({apiKey: 'offline', directory: null, transport: async () => {
    attempts++;
    return Response.json({error: {message: 'private-echo'}}, {status: 429});
  }});
  t.after(() => brain.close());
  await assert.rejects(brain.generate(message.group, [message]));
  assert.equal(attempts, 1);
  assert.doesNotMatch(JSON.stringify(logs), /private-echo/);
});
