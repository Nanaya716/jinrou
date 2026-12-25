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

// 只把主题名提供给模型。没有图库的部署仍可正常回复文字。
export async function listTopics(base = root) {
  const dirs = await readdir(base, {withFileTypes: true}).catch(() => []);
  const topics = [];
  for (const entry of dirs) {
    if (!entry.isDirectory() || !validTopic.test(entry.name)) continue;
    const images = await files(join(base, entry.name)).catch(() => []);
    if (images.length) topics.push(entry.name);
  }
  return topics.sort().slice(0, 48);
}

// 发送前整条丢弃，不截取可能含有内部资料的前半段，也不附带表情包。
export function isInternal(answer) {
  const compact = answer.normalize('NFKC').replace(/[\s\p{Cf}*_~`]/gu, '');
  return /[a-f0-9]{16}|botaddress|styleExample|memberopenid|groupopenid|workingmemory|<\/?(?:observations?|system-reminder|current-task|suggested-response)/i.test(compact)
    || /聊天反馈|风格参考成员|指定的风格参考|成员代号|按成员记录|工作记忆|观察记录|群友画像|成员画像|内部摘要|用户画像/.test(compact)
    || /(?:^|\n)\s*[-*•]\s+.+\n\s*[-*•]\s+/.test(answer);
}

export function parseReply(answer, topics, mentioned = false) {
  const fallback = mentioned ? {reply: '在，怎么啦？'} : null;
  if (isInternal(answer)) return null;
  const match = answer.match(/^\s*\[\[sticker:([^\]\r\n]+)\]\]\s*$/im);
  const text = answer.replace(/\[\[sticker:[^\r\n]*?\]\]/gi, '').trim();
  if (/^pass[。.!！]?$/i.test(text)) return fallback;
  const sticker = match?.[1].trim();
  if (!text) return topics.includes(sticker) ? {reply: null, sticker} : fallback;
  const reply = text;
  return topics.includes(sticker) ? {reply, sticker} : {reply};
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
