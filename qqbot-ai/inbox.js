// 每群只保留最近 24 条、合计不超过 4000 个 UTF-16 单元。只有最新请求等待回复。
import { parseReply } from './stickers.js';

export function createInbox(generate, {delay = 8000, cooldown = 20000, now = Date.now, topics = [], isAddressed} = {}) {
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
    const direct = batch.items.some(message => message.mentioned);
    // 无需积压请求。暂时不能回复时，只留下近期上下文，等下一条新消息。
    if (busy || calls.length >= 8 || (!direct && time < batch.nextReply)) return resolve(null);
    const items = batch.items;
    batch.items = [];
    batch.size = 0;
    busy = true;
    calls.push(time);
    try {
      const answer = parseReply(await generate(group, items), topics, direct);
      if (!answer) return resolve(null);
      batch.nextReply = now() + cooldown;
      resolve(answer);
    } catch (err) {
      reject(err);
    } finally {
      busy = false;
    }
  }

  const enqueue = message => new Promise((resolve, reject) => {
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
    // 刚接上机器人话题的消息等冷却结束再处理，不必再等群友发下一条。
    else batch.timer ??= setTimeout(() => flush(group, batch), Math.max(delay, batch.nextReply - now()));
  });
  if (!isAddressed) return enqueue;
  // 只顺序等待本地记忆查询，不等待聊天模型回复，避免后到 @ 抢在前一条召唤入队之前。
  let classification = Promise.resolve();
  return message => new Promise((resolve, reject) => {
    classification = classification.then(async () => {
      let direct = message.mentioned;
      try { if (!direct) direct = await isAddressed(message); } catch { /* 记忆读取失败按普通消息处理 */ }
      enqueue(direct && !message.mentioned ? {...message, mentioned: true} : message).then(resolve, reject);
    }).catch(reject);
  });
}
