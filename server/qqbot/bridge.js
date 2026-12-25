const {createHmac} = require('node:crypto');
const {readFileSync} = require('node:fs');
const WebSocket = require('ws');
const {images} = require('./images');

exports.pickSticker = async topic => {
  const {pickSticker} = await import('../../qqbot-ai/stickers.js');
  return pickSticker(topic);
};

// Preserve the IDs used by the existing MaiBot contacts, memory and chat stream.
function alias(key, ...parts) {
  return createHmac('sha256', key).update(parts.join('\n')).digest('hex').slice(0, 16);
}

function outgoing(segment) {
  const parts = [], refs = [];
  function visit({type, data}) {
    if (type === 'seglist') data.forEach(visit);
    else if (type === 'text' && typeof data === 'string') parts.push(data);
    else if (type === 'reply') refs.push(String(data));
    else if (type !== 'at') throw new Error('Unsupported segment');
  }
  visit(segment);
  let text = parts.join('\n').trim();
  const compact = text.normalize('NFKC').replace(/[\s*_~\x60\u200b-\u200f\ufeff]/g, '');
  if (refs.length > 1 || (refs.length && !refs[0]) ||
      /[a-f0-9]{16}|工作记忆|聊天反馈|成员代号|内部摘要|风格参考|用户画像|系统提示词|workingmemory|<\/?(observations?|think|system|suggested-response)|memberopenid|sk-[\w-]{16,}|(?:auth|api|access)token/i.test(compact) ||
      /^\s*[-*•] .+\n\s*[-*•] /m.test(text)) return;
  const tag = text.match(/(?:^|\n)\[\[sticker:([\p{L}\p{N}_-]{1,24})\]\]$/u);
  if (tag) text = text.slice(0, tag.index).trim();
  while (text.startsWith('【') && text.endsWith('】')) text = text.slice(1, -1).trim();
  if (/\[\[sticker/i.test(text) || /^PASS$/i.test(text) || (!text && !tag)) return;
  return {ref: refs[0], reply: text ? '【' + Array.from(text).slice(0, 798).join('') + '】' : null, sticker: tag?.[1]};
}

function create(cfg, key, loadImages = images) {
  const pending = new Map(), seen = new Set();
  let socket, opening, active = 0;
  function dispatch(raw) {
    const {message_info: info, message_segment: segment} = JSON.parse(raw);
    if (info.platform !== 'qq' || info.group_info?.group_id !== cfg.group ||
        !info.message_id || seen.has(info.message_id)) return;
    seen.add(info.message_id);
    if (seen.size > 512) seen.delete(seen.values().next().value);
    const result = outgoing(segment);
    if (!result) return;
    const target = pending.get(result.ref ?? Array.from(pending.keys()).at(-1));
    if (!target || !(Number(info.time) >= target.start - 1)) return;
    target.finish({reply: result.reply, sticker: result.sticker});
  }

  function connect() {
    if (socket?.readyState === WebSocket.OPEN) return socket;
    if (opening) return opening;
    opening = new Promise(resolve => {
      const ws = new WebSocket('ws+unix://' + cfg.socket + ':/maim/' + cfg.bot + '/ws', {
        headers: {platform: 'qq', authorization: cfg.ws}, handshakeTimeout: 5000,
        maxPayload: 512000, perMessageDeflate: false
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
        for (const item of pending.values()) item.finish(null);
      });
    });
    return opening;
  }

  return async function ask(m) {
    if (active >= 14 || alias(key, m.group) !== cfg.group) return null;
    active++;
    try {
      const [ws, parts] = await Promise.all([connect(), m.pictures ? loadImages(m.pictures) : []]);
      if (!ws || ws.readyState !== WebSocket.OPEN || (!m.text && !parts.length)) return null;
      const id = alias(key, m.group, m.id);
      if (pending.has(id)) return null;
      const member = alias(key, m.group, m.user);
      // Reserve the verified nickname against same-name impersonation.
      const name = cfg.reference && member === cfg.reference ? cfg.reservedName :
        (cfg.reservedName && m.name === cfg.reservedName ? '同名群友' : m.name);
      if (m.mentioned) parts.unshift({type: 'at', data: cfg.account});
      if (m.text) parts.push({type: 'text', data: m.text.replace(/<@([^<>\s]+)>/g,
        (_, who) => who === 'all' ? '@全体' : '@群友')});
      const start = Date.now() / 1000;
      const packet = JSON.stringify({
        message_info: {
          platform: 'qq', message_id: id, time: start,
          group_info: {platform: 'qq', group_id: cfg.group, group_name: cfg.groupName},
          user_info: {platform: 'qq', user_id: member, user_nickname: name, user_cardname: name},
          additional_config: {platform_io_account_id: cfg.account, is_at: m.mentioned}
        },
        message_segment: {type: 'seglist', data: parts}
      });
      return await new Promise(resolve => {
        function finish(result) {
          clearTimeout(timer);
          pending.delete(id);
          resolve(result);
        }
        const timer = setTimeout(() => finish(null), 37000);
        pending.set(id, {start, finish});
        ws.send(packet, err => { if (err && pending.has(id)) finish(null); });
      });
    } catch {
      return null;
    } finally {
      active--;
    }
  };
}

let ask;
exports.create = create;
exports.ask = async message => {
  const key = process.env.QQBOT_AI_TOKEN;
  if (!key) return null;
  if (!ask) {
    const path = process.env.MAIBOT_CONFIG || '/srv/jinrou/shared/maim/config.json';
    const cfg = JSON.parse(readFileSync(path, 'utf8'));
    if (!cfg.ws || !cfg.socket || !/^[a-f0-9]{32}$/.test(cfg.bot)) return null;
    ask = create(cfg, key);
  }
  return ask(message);
};
