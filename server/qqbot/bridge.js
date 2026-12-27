const {createHmac} = require('node:crypto');
const {readFileSync} = require('node:fs');
const WebSocket = require('ws');
const {images, fitEmoji, fitPicture} = require('./images');

// Preserve the IDs used by the existing MaiBot contacts, memory and chat stream.
function alias(key, ...parts) {
  return createHmac('sha256', key).update(parts.join('\n')).digest('hex').slice(0, 16);
}

function outgoing(segment) {
  const parts = [];
  let ref;
  function visit({type, data}) {
    if (type === 'seglist') return data.forEach(visit);
    if (type === 'at') return;
    if (type === 'reply' && !ref && data) { ref = String(data); return; }
    if (!['text', 'emoji', 'image'].includes(type) || typeof data !== 'string')
      throw new Error('unsupported');
    if (data.trim()) parts.push({type, data});
  }
  visit(segment);
  const text = parts.filter(p => p.type === 'text').map(p => p.data).join('');
  const compact = text.normalize('NFKC').replace(/[\s*_~\x60\u200b-\u200f\ufeff]/g, '');
  if (!parts.length || /^(?:【)?PASS(?:】)?$/i.test(compact) ||
      /[a-f0-9]{16}|(?:工作记忆|聊天反馈|成员代号|内部摘要|风格参考|用户画像|系统提示词)[:：]|workingmemory|<\/?(observations?|think|system|suggested-response)|memberopenid|groupopenid|sk-[\w-]{16,}|(?:auth|api|access)token|\[\[sticker:/i.test(compact))
    throw new Error('filtered');
  return {ref, parts};
}

// QQ passive replies use the original message ID for up to 60 minutes.
// The API enforces the sender-specific quota. Never reassign an expired reply.
const replyLifetime = 60 * 60 * 1000;

function create(cfg, key, loadImages = images, now = Date.now) {
  const pending = new Map(), seen = new Set();
  let socket, opening, latest;
  let delivery = Promise.resolve();

  async function deliver({message_info: info, message_segment: segment}) {
    if (info?.platform !== 'qq' || info.group_info?.group_id !== cfg.group || !info.message_id)
      throw new Error('route');
    if (seen.has(info.message_id)) throw new Error('duplicate');
    seen.add(info.message_id);
    if (seen.size > 512) seen.delete(seen.values().next().value);
    const {ref, parts} = outgoing(segment);
    const anchor = info.additional_config?.reply_anchor || ref;
    const target = anchor ? pending.get(anchor) : latest;
    if (!target || (ref && ref !== anchor) || !(Number(info.time) >= target.start - 1))
      throw new Error('unmatched');
    for (const {type, data} of parts) {
      let part = {reply: data};
      if (type !== 'text') {
        const image = type === 'emoji' ? await fitEmoji(data, cfg.media) : await fitPicture(data);
        if (!image) throw new Error('invalid-media');
        part = {image};
      }
      if (now() >= target.expires) throw new Error('expired');
      await target.send(part, ++target.seq);
      console.info('[QQBot] accepted ' + type + ' seq=' + target.seq);
    }
  }

  function dispatch(ws, raw) {
    const packet = JSON.parse(raw);
    const id = packet.receipt_id;
    const report = ok => {
      if (id && ws.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({receipt_id: id, accepted: ok}));
    };
    delivery = delivery.then(() => deliver(packet)).then(() => report(true), err => {
      const reason = /^(route|duplicate|filtered|unsupported|unmatched|expired|invalid-media)$|HTTP \d+, code \d+/.exec(err.message)?.[0];
      console.warn('[QQBot] delivery failed: ' + (reason || 'transport'));
      report(false);
    });
  }

  function connect() {
    if (socket?.readyState === WebSocket.OPEN) return socket;
    if (opening) return opening;
    opening = new Promise(resolve => {
      const ws = new WebSocket('ws+unix://' + cfg.socket + ':/maim/' + cfg.bot + '/ws?receipts=1', {
        headers: {platform: 'qq', authorization: cfg.ws}, handshakeTimeout: 5000,
        maxPayload: 100 * 1024 * 1024, perMessageDeflate: false
      });
      socket = ws;
      let alive = true;
      const heartbeat = setInterval(() => {
        if (!alive) return ws.terminate();
        alive = false;
        if (ws.readyState === WebSocket.OPEN) ws.ping();
      }, 25000);
      ws.on('pong', () => { alive = true; });
      ws.on('open', () => { opening = null; resolve(ws); });
      ws.on('message', raw => {
        if (socket !== ws) return;
        try { dispatch(ws, raw); } catch { /* Ignore unsupported frames. */ }
      });
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        clearInterval(heartbeat);
        resolve(null);
        if (socket !== ws) return;
        socket = opening = null;
        // A transient MaiBot reconnect does not invalidate QQ message IDs.
      });
    });
    return opening;
  }

  return async function ask(m, send) {
    if (alias(key, m.group) !== cfg.group) return null;
    const received = now();
    try {
      const [ws, parts] = await Promise.all([connect(), m.pictures ? loadImages(m.pictures, fetch, cfg.media?.downloadTimeoutMs) : []]);
      if (m.pictures) {
        console.info('[QQBot] media decoded=' + parts.length + '/' + m.pictures.length);
        if (!parts.length && m.text) parts.push({type: 'text', data: '[图片未能下载，无法读取内容]'});
      }
      if (!ws || ws.readyState !== WebSocket.OPEN || (!m.text && !parts.length)) return null;
      const id = alias(key, m.group, m.id);
      if (pending.has(id)) return null;
      const member = alias(key, m.group, m.user);
      if (m.mentioned) parts.unshift({type: 'at', data: cfg.account});
      if (m.text) parts.push({type: 'text', data: m.text.replace(/<@([^<>\s]+)>/g,
        (_, who) => who === 'all' ? '@全体' : '@群友')});
      const start = received / 1000;
      const packet = JSON.stringify({
        message_info: {
          platform: 'qq', message_id: id, time: start,
          group_info: {platform: 'qq', group_id: cfg.group, group_name: cfg.groupName},
          user_info: {platform: 'qq', user_id: member, user_nickname: m.name, user_cardname: m.name},
          additional_config: {platform_io_account_id: cfg.account, is_at: m.mentioned}
        },
        message_segment: {type: 'seglist', data: parts}
      });
      const target = {id, start, send, seq: 0, expires: received + replyLifetime};
      pending.set(id, target);
      if (!latest || target.start >= latest.start) latest = target;
      function forget() {
        if (pending.get(id) === target) pending.delete(id);
        if (latest === target) latest = null;
      }
      const timer = setTimeout(forget, Math.max(0, target.expires - now()));
      timer.unref();
      ws.send(packet, err => {
        if (!err) return;
        clearTimeout(timer);
        forget();
        console.warn('[QQBot] MaiBot socket send failed');
      });
    } catch {
      console.warn('[QQBot] MaiBot request failed');
      return null;
    }
  };
}

let ask;
exports.create = create;
exports.ask = async (message, send) => {
  const key = process.env.QQBOT_AI_TOKEN;
  if (!key) return null;
  if (!ask) {
    const path = process.env.MAIBOT_CONFIG || '/srv/jinrou/shared/maim/config.json';
    const cfg = JSON.parse(readFileSync(path, 'utf8'));
    if (!cfg.ws || !cfg.socket || !/^[a-f0-9]{32}$/.test(cfg.bot)) return null;
    ask = create(cfg, key);
  }
  return ask(message, send);
};
