import { lstat, readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./stickers/', import.meta.url));
const validTopic = /^[\p{L}\p{N}_-]{1,24}$/u;
const maxSize = 5_000_000;
const png = Buffer.from('89504e470d0a1a0a', 'hex');

async function files(dir) {
  return (await readdir(dir, {withFileTypes: true})).filter(entry =>
    entry.isFile() && !entry.name.startsWith('.') && /\.(jpe?g|png)$/i.test(entry.name));
}

// QQ 进程只接受主题，绝不将模型返回值作为文件名或 URL 读取。
export async function pickSticker(topic, base = root) {
  if (typeof topic !== 'string' || !validTopic.test(topic)) return null;
  const dir = join(base, topic);
  if (!(await lstat(dir)).isDirectory()) return null;
  const candidates = await files(dir);
  while (candidates.length) {
    const [entry] = candidates.splice(Math.floor(Math.random() * candidates.length), 1);
    const path = join(dir, entry.name);
    const stat = await lstat(path);
    if (!stat.isFile() || stat.size > maxSize) continue;
    const data = await readFile(path);
    const ext = extname(path).toLowerCase() === '.png' ? 'png' : 'jpg';
    const signature = ext === 'png' ? png : Buffer.from([0xff, 0xd8, 0xff]);
    if (data.length <= maxSize && data.subarray(0, signature.length).equals(signature)) {
      return {data, ext};
    }
  }
  return null;
}
