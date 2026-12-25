// Run with node --test tests/qqbot-media.js. No network connections.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const fs = require('node:fs');
const vm = require('node:vm');
const coffee = require('coffee-script');

const config = {appID: 'id', appSecret: 'secret', sandbox: true};
const image = {ext: 'png', data: Buffer.from([0x89, 0x50, 0x4e, 0x47])};
const code = coffee.compile(fs.readFileSync('server/qqbot/client.coffee', 'utf8'), {bare: true});

function mockClient(upload, status = 200) {
  const client = {};
  const requests = [];
  const https = {
    request(options, callback) {
      const req = new EventEmitter();
      req.write = data => {requests.push({options, body: JSON.parse(data)});};
      req.end = () => {
        const res = new EventEmitter();
        const files = options.path.endsWith('/files');
        const result = options.path === '/app/getAppAccessToken'
          ? {access_token: 'token'} : files ? upload : {id: 'sent'};
        res.statusCode = files ? status : 200;
        callback(res);
        res.emit('data', Buffer.from(JSON.stringify(result)));
        res.emit('end');
      };
      return req;
    },
  };
  vm.runInNewContext(code, {
    exports: client, Buffer, AbortSignal, require(name) {
      if (name === 'https') return https;
      assert.equal(name, 'ws');
      return class {};
    },
  });
  return {client, requests};
}

test('upload is private until sent as the second passive reply to the original group', async () => {
  const {client, requests} = mockClient({file_info: 'opaque', ttl: 300});
  await client.sendSticker(config, 'a/b', 'source', image);
  assert.equal(requests.length, 3);
  const [, upload, send] = requests;
  for (const {options} of [upload, send]) {
    assert.equal(options.hostname, 'sandbox.api.sgroup.qq.com');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'QQBot token');
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.equal(upload.options.signal, send.options.signal);
  assert.equal(upload.options.path, '/v2/groups/a%2Fb/files');
  assert.deepEqual(upload.body, {
    file_type: 1, file_name: 'sticker.png', file_data: image.data.toString('base64'), srv_send_msg: false,
  });
  assert.equal(send.options.path, '/v2/groups/a%2Fb/messages');
  assert.deepEqual(send.body, {msg_type: 7, msg_id: 'source', msg_seq: 2, media: {file_info: 'opaque'}});
});

test('ordinary pictures accept later sequence numbers and preserve full size', async () => {
  const {client, requests} = mockClient({file_info: 'opaque'});
  await client.sendSticker(config, 'group', 'original', {...image, picture: true, data: Buffer.alloc(310000)}, 4);
  assert.equal(requests.at(-1).body.msg_seq, 4);
  assert.equal(requests.at(-1).body.msg_id, 'original');
  assert.equal(Buffer.from(requests.at(-2).body.file_data, 'base64').length, 310000);
});

test('invalid media and missing message IDs never trigger a request', async () => {
  const {client, requests} = mockClient({});
  await assert.rejects(client.sendSticker(config, 'g', 'source', image, 0), /Invalid/);
  await assert.rejects(client.sendSticker(config, 'g', '', image), /Invalid/);
  for (const invalid of [null, {...image, ext: 'exe'}, {...image, data: Buffer.alloc(300001)}]) {
    await assert.rejects(client.sendSticker(config, 'g', 'source', invalid), /Invalid/);
  }
  assert.equal(requests.length, 0);
});

test('failed uploads do not send or retry and never echo the response body', async () => {
  for (const status of [200, 403]) {
    const {client, requests} = mockClient({code: 999, message: 'private content'}, status);
    await assert.rejects(client.sendSticker(config, 'g', 'source', image), err => {
      assert.doesNotMatch(err.message, /private content/);
      assert.match(err.message, status === 200 ? /file_info/ : /HTTP 403, code 999/);
      return true;
    });
    assert.equal(requests.length, 2);
  }
});
