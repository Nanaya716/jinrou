const http = require('node:http');

// 只在收到表情主题时加载本机图库，不依赖 Mastra 或模型密钥。
exports.pickSticker = async topic => {
  const {pickSticker} = await import('../../qqbot-ai/stickers.js');
  return pickSticker(topic);
};

// AI 进程繁忙或离线时丢弃闲聊，不在游戏进程里排队或重试。
let active = 0;
exports.ask = async function ask(message, port = 8791) {
  const token = process.env.QQBOT_AI_TOKEN;
  if (!token || !Number.isInteger(port) || port < 1 || port > 65535 || active >= 16) return null;
  active++;
  try {
    return await new Promise((resolve, reject) => {
      // 固定回环地址，不跟随重定向，不经全局代理发送群聊正文。
      const req = http.request({
        hostname: '127.0.0.1', port, path: '/message', method: 'POST',
        agent: false, signal: AbortSignal.timeout(45000),
        headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      }, res => {
        let body = '';
        res.setEncoding('utf8');
        res.on('error', reject);
        res.on('data', chunk => {
          body += chunk;
          if (body.length > 8192) res.destroy(new Error('AI response too large'));
        });
        res.on('end', () => {
          if (res.statusCode !== 200) return resolve(null);
          try {
            const {reply, sticker} = JSON.parse(body);
            if (reply != null && typeof reply !== 'string') return resolve(null);
            const text = Array.from(reply?.trim() || '').slice(0, 800).join('');
            if (typeof sticker === 'string' && sticker.trim()) {
              return resolve({reply: text || null, sticker: sticker.trim()});
            }
            resolve(text ? {reply: text} : null);
          } catch {
            resolve(null);
          }
        });
      });
      req.on('error', reject);
      req.end(JSON.stringify(message));
    });
  } catch {
    return null;
  } finally {
    active--;
  }
};
