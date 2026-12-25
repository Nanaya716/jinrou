import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listTopics, parseReply, pickSticker } from '../stickers.js';

test('text, text with a sticker, a single sticker, or silence', () => {
  assert.deepEqual(parseReply('好耶', ['开心']), {reply: '好耶'});
  assert.deepEqual(parseReply('好耶\n[[sticker:开心]]', ['开心']), {reply: '好耶', sticker: '开心'});
  assert.deepEqual(parseReply('好耶\n[[sticker:开心]]', []), {reply: '好耶'});
  assert.equal(parseReply('PASS\n[[sticker:开心]]', ['开心']), null);
  assert.deepEqual(parseReply('[[sticker:开心]]', ['开心']), {reply: null, sticker: '开心'});
  assert.equal(parseReply('[[sticker:不存在]]', ['开心']), null);
  assert.equal(parseReply('[[sticker:开心]]', []), null);
});

test('local themes only, without symlinks, traversal or non-image files', async t => {
  const base = await mkdtemp(join(tmpdir(), 'sticker-test-'));
  t.after(() => rm(base, {recursive: true, force: true}));
  const topic = join(base, '开心');
  await mkdir(topic);
  await mkdir(join(base, '空'));
  await writeFile(join(topic, 'notes.txt'), 'ignored');
  assert.deepEqual(await listTopics(base), []);
  await writeFile(join(topic, 'bad.png'), 'not an image');
  assert.equal(await pickSticker('开心', base), null);
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  await writeFile(join(topic, 'test.PNG'), png);
  assert.deepEqual(await listTopics(base), ['开心']);
  assert.deepEqual(await pickSticker('开心', base), {data: png, ext: 'png'});
  assert.equal(await pickSticker('../开心', base), null);
  assert.equal(await pickSticker('..', base), null);
});
