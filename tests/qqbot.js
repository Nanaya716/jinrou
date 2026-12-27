// Run with: node tests/qqbot.js (all gateway and HTTPS traffic is simulated)
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const EventEmitter = require('events');
const coffee = require('coffee-script');
const requests = [];
const sockets = [];
const scheduled = [];
const generated = [];
const conversations = [];
let roomQueries = 0;
let failGeneration = false;
const config = {enable: true, appID: 'test', appSecret: 'test', groupOpenIDs: [' target-a ', 'target-b']};
class Socket extends EventEmitter {
  constructor(url) {super(); this.url = url; this.readyState = 1; sockets.push(this);}
  send() {}
}
Socket.OPEN = 1;
const https = {
  request(options, callback) {
    const req = new EventEmitter();
    let data = '';
    req.write = chunk => {data += chunk;};
    req.end = () => {
      const body = data ? JSON.parse(data) : undefined;
      requests.push({options, body});
      const response = options.path === '/app/getAppAccessToken'
        ? {access_token: 'test-token', expires_in: 7200}
        : options.path === '/gateway' ? {url: 'wss://test.invalid'}
        : options.path.endsWith('/files') ? {file_info: 'image-info'} : {id: 'sent'};
      setImmediate(() => {
        const res = new EventEmitter();
        res.statusCode = 200;
        callback(res);
        res.emit('data', Buffer.from(JSON.stringify(response)));
        res.emit('end');
      });
    };
    return req;
  },
};
function loadBotModule(file) {
  const exports = {};
  vm.runInNewContext(coffee.compile(fs.readFileSync(file, 'utf8'), {bare: true}),
    {...context, exports}, {filename: file});
  return exports;
}
const context = {
  require(name) {
    if (name === './qqbot/bridge.js') return {ask: async (message, send) => {
      conversations.push({...message});
      const image = {ext: 'png', data: Buffer.from('png')};
      if (message.text === '好耶') {
        await send({reply: '好耶！'}, 1);
        return send({image}, 2);
      }
      if (message.text === '发图') return send({image}, 1);
      if (message.mentioned) return send({reply: '我在！'}, 1);
    }};
    if (name === './qqbot/client.coffee' || name === './qqbot/listeners.coffee') {
      return loadBotModule('server/' + name.slice(2));
    }
    if (name === 'https') return https;
    if (name === 'ws') return Socket;
    if (name === './libs/qqbot-daily-casting.coffee') return {start: (...args) => scheduled.push(args)};
    if (name === './libs/random-casting.coffee') return {minPlayers: 6, maxPlayers: 40, buildMessage: number => {
      if (failGeneration) throw new Error('Generation failed');
      generated.push(number);
      return `配役 ${number === undefined ? '随机12–30' : number}`;
    }};
    throw new Error(`Unexpected dependency: ${name}`);
  },
  Config: {qqbot: config, rooms: {fresh: 72}},
  M: {rooms: {find: () => {
    roomQueries++;
    return {sort: () => ({limit: () => ({toArray: callback => callback(null, [])})})};
  }}},
  console: {log() {}, info() {}, error() {}}, process: {platform: process.platform},
  Buffer, Promise, Map, Date, AbortSignal, setTimeout, clearTimeout, setInterval, clearInterval,
};
const bot = loadBotModule('server/qqbot.coffee');
const flush = async () => {for (let i = 0; i < 10; i++) await new Promise(setImmediate);};
const messages = () => requests.filter(r => r.options.path.includes('/messages'));
const receive = (content, id, group = 'source') => sockets[0].emit('message', JSON.stringify({
  op: 0, t: 'GROUP_AT_MESSAGE_CREATE', d: {group_openid: group, id, content},
}));
(async () => {
  bot.start();
  await flush();
  assert.strictEqual(sockets.length, 1);
  assert.strictEqual(scheduled.length, 1);
  assert.deepStrictEqual(Array.from(scheduled[0][1]()), ['target-a', 'target-b']);
  sockets[0].emit('message', JSON.stringify({
    op: 0, t: 'GROUP_MESSAGE_CREATE', d: {group_openid: 'source', id: 'plain', content: '/使绊子'},
  }));
  await flush();
  assert.strictEqual(messages().length, 0);
  receive(' /使绊子 ', 'random');
  await flush();
  assert.strictEqual(generated.length, 1);
  assert.strictEqual(generated[0], undefined);
  let message = messages().at(-1);
  assert.strictEqual(message.options.path, '/v2/groups/source/messages');
  assert.strictEqual(message.body.msg_type, 0);
  assert.strictEqual(message.body.msg_id, 'random');
  assert.strictEqual(message.body.msg_seq, 1);
  assert(!message.body.markdown && !message.body.keyboard);
  receive('/使绊子', 'random');
  await flush();
  assert.strictEqual(messages().length, 1);
  receive('/使绊子 18', 'specified');
  receive('/使绊子 9', 'specified-small');
  receive('/使绊子 40', 'specified-large');
  receive('使绊子 12', 'bare');
  receive('／使绊子 30', 'fullwidth');
  await flush();
  assert.deepStrictEqual(generated, [undefined, 18, 9, 40, 12, 30]);
  for (const text of ['/使绊子 5', '/使绊子 41', '/使绊子 9.5', '/使绊子 abc', '/使绊子 18 extra']) {
    receive(text, `invalid-${text}`);
  }
  await flush();
  assert.strictEqual(generated.length, 6);
  assert(messages().slice(-5).every(r => r.body.content.startsWith('用法：')));
  failGeneration = true;
  receive('/使绊子', 'failure');
  await flush();
  assert.strictEqual(messages().at(-1).body.content, '生成名单失败，请稍后再试。');
  failGeneration = false;
  // The replaced command no longer triggers random casting.
  receive('/出名单', 'old-command');
  receive('房间列表', 'rooms');
  await flush();
  assert.strictEqual(roomQueries, 2);
  message = messages().at(-1);
  assert.strictEqual(message.body.msg_type, 2);
  assert(message.body.markdown.content.includes('暂无募集'));
  assert(!('content' in message.body));
  assert.strictEqual(message.body.keyboard.content.rows[0].buttons[0].action.data, 'https://www.jinrou.icu/rooms');
  assert.strictEqual(message.body.msg_id, 'rooms');
  // The scheduled send is proactive text, independent of the command's source group.
  await scheduled[0][2]('target-a', '每日名单');
  message = messages().at(-1);
  assert.strictEqual(message.options.path, '/v2/groups/target-a/messages');
  assert.strictEqual(message.body.content, '每日名单');
  assert.strictEqual(message.body.msg_type, 0);
  assert(!message.body.msg_id);
  // Existing game-start broadcast still sends Markdown and the supplied keyboard.
  const keyboard = bot.gameRoomKeyboard(123);
  assert.strictEqual(keyboard.content.rows[0].buttons[0].action.data, 'https://www.jinrou.icu/room/123');
  await bot.sendGroupMessage('游戏开始', keyboard);
  assert.deepStrictEqual(messages().slice(-2).map(r => r.options.path), [
    '/v2/groups/target-a/messages', '/v2/groups/target-b/messages',
  ]);
  assert(messages().slice(-2).every(r => r.body.msg_type === 2 && JSON.stringify(r.body.keyboard) === JSON.stringify(keyboard)));
  assert.strictEqual(requests.filter(r => r.options.path === '/app/getAppAccessToken').length, 1);
  // Legacy single-group configuration remains supported.
  config.groupOpenIDs = [];
  config.groupOpenID = 'legacy';
  assert.deepStrictEqual(Array.from(scheduled[0][1]()), ['legacy']);
  config.listenGroups = ['source'];
  const plain = (content, id, group = 'source') => sockets[0].emit('message', JSON.stringify({
    op: 0, t: 'GROUP_MESSAGE_CREATE', d: {group_openid: group, id, content},
  }));
  const before = messages().length;
  for (let i = 0; i < 1000; i++) plain('普通聊天', String(i));
  plain('/使绊子', 'ignored', 'other');
  plain('/房间列表', 'both');
  receive('/房间列表', 'both');
  await flush();
  assert.strictEqual(messages().length, before + 1);
  assert.strictEqual(messages().at(-1).body.msg_id, 'both');
  assert.strictEqual(conversations.length, 0);

  const chat = (content, id, overrides = {}, t = 'GROUP_MESSAGE_CREATE') => {
    sockets[0].emit('message', JSON.stringify({op: 0, t, d: {
      group_openid: 'chat', id, content, message_scene: {ext: ['private']},
      author: {member_openid: 'alice', member_nickname: '小明'}, ...overrides,
    }}));
  };
  config.ai = {enable: false, groups: ['chat']};
  chat('尚未启用', 'disabled');
  await flush();
  config.ai.enable = true;
  chat('不在白名单', 'other', {group_openid: 'source'});
  chat('机器人', 'bot', {author: {member_openid: 'bot', bot: true}});
  chat('缺少身份', 'missing', {author: {}});
  chat('/使绊子', 'unauthorized');
  chat('/房间列表', 'unauthorized-rooms');
  chat('今晚玩吗', 'quiet');
  chat('<@self> 在吗', 'mention', {mentions: [{member_openid: 'self', is_you: true}]});
  chat('在吗', 'mention', {}, 'GROUP_AT_MESSAGE_CREATE');
  await flush();
  assert.strictEqual(conversations.length, 2);
  assert.deepStrictEqual(conversations[0], {
    group: 'chat', id: 'quiet', user: 'alice', name: '小明', text: '今晚玩吗', mentioned: false,
  });
  assert.strictEqual(conversations[1].text, '在吗');
  assert.strictEqual(messages().length, before + 2);
  assert.strictEqual(messages().at(-1).options.path, '/v2/groups/chat/messages');
  assert.deepStrictEqual(messages().at(-1).body, {msg_type: 0, content: '我在！', msg_id: 'mention', msg_seq: 1});
  chat('你好', 'direct', {author: {member_openid: 'bob'}}, 'GROUP_AT_MESSAGE_CREATE');
  chat('/使绊子 12', 'command', {}, 'GROUP_AT_MESSAGE_CREATE');
  chat('', 'empty-at', {}, 'GROUP_AT_MESSAGE_CREATE');
  await flush();
  assert.strictEqual(conversations.length, 3);
  assert.strictEqual(conversations[2].name, '群友');
  assert(messages().some(({body}) => body.msg_id === 'command' && body.content === '配役 12'));
  assert(messages().some(({body}) => body.msg_id === 'empty-at' && body.markdown));
  chat('好耶', 'funny');
  await flush();
  assert.deepStrictEqual(requests.slice(-3).map(r => r.options.path), [
    '/v2/groups/chat/messages', '/v2/groups/chat/files', '/v2/groups/chat/messages',
  ]);
  assert.deepStrictEqual(messages().slice(-2).map(r => r.body), [
    {msg_type: 0, content: '好耶！', msg_id: 'funny', msg_seq: 1},
    {msg_type: 7, media: {file_info: 'image-info'}, msg_id: 'funny', msg_seq: 2},
  ]);
  const beforeSticker = requests.length;
  chat('发图', 'solo');
  chat('没有图', 'missing-sticker');
  await flush();
  assert.deepStrictEqual(requests.slice(beforeSticker).map(r => r.options.path), [
    '/v2/groups/chat/files', '/v2/groups/chat/messages',
  ]);
  assert.deepStrictEqual(messages().at(-1).body, {
    msg_type: 7, media: {file_info: 'image-info'}, msg_id: 'solo', msg_seq: 1,
  });
  const picture = {attachments: [{content_type: 'image/png', url: 'https://gchat.qpic.cn/test'}]};
  chat('', 'photo', picture, 'GROUP_AT_MESSAGE_CREATE');
  chat('说明一下', 'caption', picture);
  chat('', 'photo-only', picture);
  chat('/房间列表', 'fixed', picture, 'GROUP_AT_MESSAGE_CREATE');
  await flush();
  assert.strictEqual(conversations.at(-3).id, 'photo');
  assert.strictEqual(conversations.at(-2).text, '说明一下');
  assert.strictEqual(conversations.at(-1).pictures[0].url, picture.attachments[0].url);
  assert(messages().some(({body}) => body.msg_id === 'fixed' && body.markdown));
  assert.strictEqual(conversations.at(-1).pictures[0].emoji, false);
  chat('[表情]', 'emoji', {attachments: [{type: 'sticker', url: 'https://gchat.qpic.cn/test'}]});
  await flush();
  assert.strictEqual(conversations.at(-1).pictures[0].emoji, true);
  chat('<faceType=1,faceId=123,ext=abc>', 'face', {attachments: [{type: 'image/png', url: 'https://a.ugcimg.cn/a'}]});
  chat('<attachmentType=1>', 'plain', {attachments: [{url: 'https://multimedia.nt.qq.com.cn/b'}]});
  chat('<faceType=1,faceId=123,ext=abc>', 'no-file');
  await flush();
  assert.strictEqual(conversations.at(-3).pictures[0].emoji, true);
  assert.strictEqual(conversations.at(-3).text, '');
  assert.strictEqual(conversations.at(-2).pictures[0].emoji, false);
  assert.strictEqual(conversations.at(-1).text, '[QQ表情，未附图片]');
  chat('字'.repeat(1001), 'large');
  await flush();
  assert.equal(conversations.at(-1).text.length, 1001);
  console.log('QQ bot passed: command routing, replies, duplicate events, daily send and existing broadcasts.');
})().catch(error => {console.error(error); process.exitCode = 1;});
