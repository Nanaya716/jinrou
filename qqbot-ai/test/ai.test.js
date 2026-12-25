import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { LibSQLStore } from '@mastra/libsql';
import { isLearnedAddress } from '../addressing.js';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

test('all batch messages are available for learned addressing, including before an explicit mention', async t => {
  const calls = [];
  const brain = await createBrain({directory: null, apiKey: 'offline', transport: mockModel(calls)});
  t.after(() => brain.close());
  const receive = createInbox(brain.generate, {delay: 1000});
  await Promise.all([receive({...message, id: 'earlier', text: '妈妈', mentioned: false}), receive({...message, user: 'another-member', id: 'later', text: '另一个问题', mentioned: true})]);
  const request = calls.at(-1);
  const input = JSON.parse(request.messages.at(-1).content);
  assert.equal(input.length, 2);
  assert.equal(input[0].text, '妈妈');
  assert.equal(input[0].mentioned, false);
  assert.notEqual(input[0].member, input[1].member);
  assert.match(request.messages[0].content, /不要因最后一条 @ 而忽略较早的呼唤/);
  assert.match(request.messages[0].content, /长期观察记忆中该成员已确认的对你的称呼/);
});

test('deep memory addresses are member-scoped, live, persistent and use the same immediate path as @', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'jinrou-address-test-'));
  const store = new LibSQLStore({id:'address-test',url:pathToFileURL(join(directory,'memory.db')).href});
  const hash = (...ids) => createHash('sha256').update(JSON.stringify(ids)).digest('hex').slice(0,16);
  const thread = hash(message.group);
  const member = hash(message.group,message.user);
  const marker = 'BOT_ADDRESS ' + JSON.stringify({member,names:['队长']});
  await store.init();
  const memoryStore = await store.getStore('memory');
  const record = await memoryStore.initializeObservationalMemory({threadId:thread,resourceId:thread,scope:'thread',config:{}});
  const writeMemory = observations => memoryStore.updateActiveObservations({id:record.id,observations,tokenCount:40,lastObservedAt:new Date()});
  await writeMemory(marker);
  const options = {directory,apiKey:'offline',transport:mockModel([])};
  let brain = await createBrain(options);
  t.after(async()=>{await brain.close();await store.close();await rm(directory,{recursive:true,force:true,maxRetries:3})});
  const call = {...message,text:'队长',mentioned:false};
  assert.equal(await brain.isAddressed(call),true);
  assert.equal(await brain.isAddressed({...call,text:'队长，帮我看看'}),true);
  assert.equal(await brain.isAddressed({...call,text:'队长今天来了'}),false);
  assert.equal(await brain.isAddressed({...call,user:'different-member'}),false);
  assert.equal(await brain.isAddressed({...call,group:'other-group'}),false);
  assert.equal(await brain.isAddressed({...call,mentioned:true}),true);
  const batches = [];
  const receive = createInbox(async(_,items)=>{batches.push(items);return '已回应';},{delay:30000,isAddressed:brain.isAddressed});
  assert.deepEqual(await receive(call),{reply:'已回应'});
  assert.equal(batches[0][0].mentioned,true);
  assert.deepEqual(await receive({...call,text:'另一个问题',mentioned:true}),{reply:'已回应'});
  await brain.close();
  brain = await createBrain(options);
  assert.equal(await brain.isAddressed(call),true);
  const revoked = 'BOT_ADDRESS ' + JSON.stringify({member,names:[]});
  assert.equal(isLearnedAddress(marker+'\n'+revoked,member,'队长'),false);
  await writeMemory(marker+'\n'+revoked);
  assert.equal(await brain.isAddressed(call),false);
});

test('real QQ bridge, loopback authentication, batching, silence and cooldown', async t => {
  const token = 'local-test-only-123456';
  const batches = [];
  const receive = createInbox(async (group, items) => {
    batches.push(items);
    return items.at(-1).text;
  }, {delay: 15, cooldown: 25, now: () => 100, topics: ['开心']});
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
  assert.deepEqual(await send({text: 'PASS'}), {reply: '在，怎么啦？'});
  assert.deepEqual(await send({text: '点名'}), {reply: '点名'});
  assert.deepEqual(await send({text: '赢了！\n[[sticker:开心]]'}), {reply: '赢了！', sticker: '开心'});
  assert.deepEqual(await send({text: '[[sticker:开心]]'}), {reply: null, sticker: '开心'});
  assert.deepEqual(await send({text: '[[sticker:未知]]'}), {reply: '在，怎么啦？'});
});

test('a follow-up during cooldown is answered at 20s without another message', async t => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: 100});
  const receive = createInbox(async () => '接上了');
  await receive(message);
  const next = receive({...message, mentioned: false});
  t.mock.timers.tick(19999);
  assert.equal(await Promise.race([next, 'waiting']), 'waiting');
  t.mock.timers.tick(1);
  assert.deepEqual(await next, {reply: '接上了'});
});

test('only direct mentions get a fallback, without a second model call', async () => {
  let calls = 0;
  const receive = createInbox(async () => { calls++; return 'PASS'; }, {delay: 5});
  assert.equal(await receive({...message, mentioned: false}), null);
  assert.deepEqual(await receive(message), {reply: '在，怎么啦？'});
  assert.deepEqual(await receive(message), {reply: '在，怎么啦？'});
  assert.equal(calls, 3);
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
  const quota = join(directory, 'requests.json');
  await writeFile(quota, JSON.stringify(Array(200).fill(Date.now())));
  const options = {directory, dailyLimit: 0, apiKey: 'offline', modelName: 'gpt-6-luna', transport: mockModel(calls),
    messageTokens: 220, observationTokens: 50};
  let brain = await createBrain(options);
  t.after(async () => {
    await brain.close();
    await rm(directory, {recursive: true, force: true, maxRetries: 3});
  });
  const send = (group, text) => brain.generate(group, [{...message, text}]);
  await send(message.group, '机密话题 <@other-secret>');
  assert.equal(JSON.parse(await readFile(quota, 'utf8')).length, 201);
  assert.match(calls[0].messages[0].content, /主动跟着大家/);
  await brain.close();
  brain = await createBrain(options);
  await send('other', '新话题');
  assert.ok(!JSON.stringify(calls.at(-1)).includes('机密话题'));
  await send(message.group, '继续');
  assert.ok(JSON.stringify(calls.at(-1)).includes('机密话题'));
  for (let i = 0; i < 10; i++) await send(message.group, '喜欢短局' + '哈'.repeat(120));
  assert.ok(calls.some(c => c.messages[0].content.includes('memory observation reflections')));
  assert.ok(calls.some(c => c.messages[0].content.includes('按成员代号记录经明确确认或反复使用的对机器人称呼')));
  assert.ok(calls.some(c => c.messages[0].content.includes('压缩时保留已确认的成员代号与对机器人的专属称呼关系')));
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
