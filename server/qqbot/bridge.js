const {createHmac} = require('node:crypto');
const {readFileSync} = require('node:fs');
const WebSocket = require('ws');
const {images, fitEmoji, fitPicture} = require('./images');

// Preserve the IDs used by the existing MaiBot contacts, memory and chat stream.
function alias(key, ...parts) {
  return createHmac('sha256', key).update(parts.join('\n')).digest('hex').slice(0, 16);
}

function outgoing(segment) {
  const parts = [], refs = [], pictures = [];
  let emoji;
  function visit({type, data}) {
    if (type === 'seglist') data.forEach(visit);
    else if (type === 'text' && typeof data === 'string') parts.push(data);
    else if (type === 'image' && typeof data === 'string') pictures.push(data);
    else if (type === 'emoji' && typeof data === 'string') emoji ||= data;
    else if (type === 'reply') refs.push(String(data));
    else if (type !== 'at') throw new Error('Unsupported segment');
  }
  visit(segment);
  let text = parts.join('\n').trim();
  const compact = text.normalize('NFKC').replace(/[\s*_~\x60\u200b-\u200f\ufeff]/g, '');
  if (refs.length > 1 || (refs.length && !refs[0]) ||
      /[a-f0-9]{16}|工作记忆|聊天反馈|成员代号|内部摘要|风格参考|用户画像|系统提示词|workingmemory|<\/?(observations?|think|system|suggested-response)|memberopenid|sk-[\w-]{16,}|(?:auth|api|access)token/i.test(compact) ||
      /^\s*[-*•] .+\n\s*[-*•] /m.test(text)) return;
  while (text.startsWith('【') && text.endsWith('】')) text = text.slice(1, -1).trim();
  if (/\[\[sticker/i.test(text) || /^PASS$/i.test(text) || (!text && !emoji && !pictures.length)) return;
  return {ref: refs[0], reply: text ? '【' + text + '】' : null, emoji, pictures};
}

// QQ passive replies use the original message ID for up to 60 minutes.
// The API enforces the sender-specific quota. Never reassign an expired reply.
const replyLifetime = 60 * 60 * 1000;

function create(cfg, key, loadImages = images, now = Date.now) {
  const pending = new Map(), seen = new Set();
  let socket, opening, latest;
  // One bridge instance serves one allowed group. Count distinct delivered
  // replies, not QQ packets. A caption and its emoji share one reply slot.
  let lastEmoji, otherReplies = 4;
  let delivery = Promise.resolve();

  async function sendPart(target, part, kind) {
    if (now() >= target.expires) {
      console.warn('[QQBot] passive reply expired');
      return false;
    }
    try {
      await target.send(part, ++target.seq);
      console.info('[QQBot] accepted ' + kind + ' seq=' + target.seq);
      return true;
    } catch (err) {
      const status = /HTTP \d+, code \d+/.exec(err.message || '')?.[0] || 'transport failure';
      console.error('[QQBot] ' + kind + ' rejected: ' + status);
      return false;
    }
  }

  async function deliver(target, {reply, emoji, pictures}) {
    if (reply && await sendPart(target, {reply}, 'text')) {
      if (!target.textSent && lastEmoji !== target.id) otherReplies++;
      target.textSent = true;
    }
    for (const encoded of pictures) {
      const image = await fitPicture(encoded);
      if (image) await sendPart(target, {image}, 'picture');
      else console.warn('[QQBot] invalid picture');
    }
    if (!emoji) return;
    const between = otherReplies - Number(Boolean(target.textSent));
    if (lastEmoji && (target.id === lastEmoji || between < 4)) {
      console.info('[QQBot] emoji spacing');
      return;
    }
    const image = await fitEmoji(emoji);
    if (!image) return console.warn('[QQBot] invalid emoji');
    if (await sendPart(target, {image}, 'emoji')) {
      lastEmoji = target.id;
      otherReplies = 0;
    }
  }

  function dispatch(raw) {
    const {message_info: info, message_segment: segment} = JSON.parse(raw);
    if (info.platform !== 'qq' || info.group_info?.group_id !== cfg.group ||
        !info.message_id || seen.has(info.message_id)) return;
    seen.add(info.message_id);
    if (seen.size > 512) seen.delete(seen.values().next().value);
    const result = outgoing(segment);
    if (!result) return;
    // The native supplementer may send two frames, in either order.
    const anchor = info.additional_config?.reply_anchor || result.ref;
    const target = anchor ? pending.get(anchor) : latest;
    if (!target || now() >= target.expires) return console.warn('[QQBot] no live reply target');
    if (!(Number(info.time) >= target.start - 1)) return console.warn('[QQBot] stale reply');
    if (result.ref && anchor !== result.ref) return console.warn('[QQBot] conflicting reply targets');
    delivery = delivery.then(() => deliver(target, result)).catch(() => {
      console.error('[QQBot] Could not deliver MaiBot reply.');
    });
  }

  function connect() {
    if (socket?.readyState === WebSocket.OPEN) return socket;
    if (opening) return opening;
    opening = new Promise(resolve => {
      const ws = new WebSocket('ws+unix://' + cfg.socket + ':/maim/' + cfg.bot + '/ws', {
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
        try { dispatch(raw); } catch { /* Ignore unsupported frames. */ }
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
      const [ws, parts] = await Promise.all([connect(), m.pictures ? loadImages(m.pictures) : []]);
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
