import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listTopics, parseReply, pickSticker } from '../stickers.js';

test('never forward internal summaries, identifiers, or attached stickers even when mentioned', () => {
  for (const answer of [
    '聊天反馈：\n- 甲喜欢玩梗\n- 乙喜欢配图',
    '甲（0123456789abcdef）喜欢短句',
    '内 部 摘 要\n[[sticker:开心]]',
    '<working_memory_data>不应发出</working_memory_data>',
    '正常内容'.repeat(100) + '内部摘要',
    'BOT_ADDRESS',
  ]) {
    assert.equal(parseReply(answer, ['开心'], true), null);
    assert.equal(parseReply(answer, ['开心'], false), null);
  }
});

test('normal long answers are not silently dropped', () => {
  const answer = '日式人狼术语解释。'.repeat(42);
  assert.ok([...answer].length > 150);
  assert.deepEqual(parseReply(answer, ['开心'], true), {reply: answer});
  assert.deepEqual(parseReply(answer, ['开心'], false), {reply: answer});
});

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
