// 每群只保留最近 24 条、合计不超过 4000 个 UTF-16 单元。只有最新请求等待回复。
import { parseReply } from './stickers.js';

export function createInbox(generate, {delay = 8000, cooldown = 45000, now = Date.now, topics = []} = {}) {
  const groups = new Map();
  const calls = [];
  let busy = false;

  async function flush(group, batch) {
    clearTimeout(batch.timer);
    batch.timer = null;
    const {resolve, reject} = batch;
    batch.resolve = batch.reject = null;
    const time = now();
    while (calls.length && time - calls[0] >= 60000) calls.shift();
    const direct = batch.items.at(-1).mentioned;
    // 无需积压请求。暂时不能回复时，只留下近期上下文，等下一条新消息。
    if (busy || calls.length >= 8 || (!direct && time < batch.nextReply)) return resolve(null);
    const items = batch.items;
    batch.items = [];
    batch.size = 0;
    busy = true;
    calls.push(time);
    try {
      const answer = parseReply(await generate(group, items), topics);
      if (!answer) return resolve(null);
      batch.nextReply = now() + cooldown;
      resolve(answer);
    } catch (err) {
      reject(err);
    } finally {
      busy = false;
    }
  }

  return message => new Promise((resolve, reject) => {
    const group = message.group;
    let batch = groups.get(group);
    if (!batch) {
      if (groups.size >= 16) return resolve(null);
      batch = {items: [], size: 0, nextReply: 0};
      groups.set(group, batch);
    }
    batch.resolve?.(null);
    clearTimeout(batch.expiry);
    batch.expiry = setTimeout(() => groups.delete(group), 120000);
    batch.expiry.unref();
    batch.resolve = resolve;
    batch.reject = reject;
    batch.items.push(message);
    batch.size += message.text.length;
    while (batch.items.length > 24 || batch.size > 4000) batch.size -= batch.items.shift().text.length;
    if (message.mentioned) void flush(group, batch);
    else batch.timer ??= setTimeout(() => flush(group, batch), delay);
  });
}
