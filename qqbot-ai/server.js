import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

function valid(m) {
  return m && ['id', 'user', 'group'].every(k => typeof m[k] === 'string' &&
    m[k].trim() && m[k].length <= 256) &&
    typeof m.mentioned === 'boolean' && typeof m.name === 'string' &&
    [...m.name].length <= 64 && typeof m.text === 'string' &&
    m.text.trim() && [...m.text].length <= 1000;
}

export function createService(token, receive) {
  if (!token || token.trim().length < 16) throw new Error('QQBOT_AI_TOKEN 至少需要 16 个字符');
  const expected = Buffer.from('Bearer ' + token);
  return createServer({requestTimeout: 10000}, async (req, res) => {
    const end = (status, result = null) => {
      res.writeHead(status, {'Content-Type': 'application/json'});
      res.end(JSON.stringify(result ?? {reply: null}));
    };
    if (req.url !== '/message' || req.method !== 'POST') return end(404);
    const actual = Buffer.from(req.headers.authorization || '');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return end(401);
    let message;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16384) return end(413);
        chunks.push(chunk);
      }
      message = JSON.parse(Buffer.concat(chunks).toString());
      if (!valid(message)) return end(400);
    } catch { return end(400); }
    try {
      end(200, await receive(message));
    } catch {
      console.error('[AI] 本次处理失败，未发送回复');
      end(503);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {createBrain} = await import('./brain.js');
  const {createInbox} = await import('./inbox.js');
  const port = Number(process.env.QQBOT_AI_PORT || 8791);
  const brain = await createBrain();
  const service = createService(process.env.QQBOT_AI_TOKEN, createInbox(brain.generate, {topics: brain.topics, isAddressed: brain.isAddressed}));
  service.listen(port, '127.0.0.1', () => {
    console.log('[AI] 监听 127.0.0.1:' + port);
  });
  // 关闭监听后等待本批回复完成。由 systemd 重启，游戏进程不受影响。
  if (process.env.QQBOT_AI_RECYCLE_MIB) {
    const limit = Number(process.env.QQBOT_AI_RECYCLE_MIB) * 1024 * 1024;
    if (!Number.isFinite(limit) || limit <= 0) throw new Error('无效的内存回收阈值');
    const monitor = setInterval(() => {
      if (process.memoryUsage.rss() < limit) return;
      clearInterval(monitor);
      console.log('[AI] 达到内存回收阈值，等待当前请求结束');
      service.close(async () => {
        await brain.close();
        process.exit(75);
      });
    }, 10000);
    monitor.unref();
  }
}
