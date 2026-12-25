import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pickSticker } from '../stickers.js';

test('local themes only, without symlinks, traversal or non-image files', async t => {
  const base = await mkdtemp(join(tmpdir(), 'sticker-test-'));
  t.after(() => rm(base, {recursive: true, force: true}));
  const topic = join(base, '开心');
  await mkdir(topic);
  await writeFile(join(topic, 'notes.txt'), 'ignored');
  assert.equal(await pickSticker('开心', base), null);
  await writeFile(join(topic, 'bad.png'), 'not an image');
  assert.equal(await pickSticker('开心', base), null);
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  await writeFile(join(topic, 'test.PNG'), png);
  assert.deepEqual(await pickSticker('开心', base), {data: png, ext: 'png'});
  assert.equal(await pickSticker('../开心', base), null);
  assert.equal(await pickSticker('..', base), null);
});
