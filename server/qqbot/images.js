// Only QQ-provided image attachments. Never fetch URLs from message text.
const hosts = new Set(['grouppro.grouppro.qq.com', 'gchat.qpic.cn',
  'c2cpicdw.qpic.cn', 'qg-files.qq.com']);
// Match the native QQ adapter's media hosts, with a DNS label boundary.
const domains = ['nt.qq.com', 'nt.qq.com.cn', 'ugcimg.cn'];
const limit = 5 * 1024 * 1024;
const downloadLimit = 16 * 1024 * 1024;

function skipped(reason) {
  console.warn('[QQBot] media skipped: ' + reason);
  return null;
}

const supported = /^(89504e470d0a1a0a|ffd8ff|47494638(37|39)61|52494646.{8}57454250)/;

async function image({url: raw, emoji}, request) {
  try {
    if (typeof raw !== 'string' || raw.length > 4096 || /[\x00-\x1f\x7f]/.test(raw)) return skipped('url');
    const url = new URL(raw.startsWith('//') ? 'https:' + raw : raw);
    const trusted = hosts.has(url.hostname) ||
      domains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain));
    if (!trusted || url.username || url.password || url.port ||
        !['https:', 'http:'].includes(url.protocol)) return skipped('origin');
    url.protocol = 'https:';
    const res = await request(url, {redirect: 'error', signal: AbortSignal.timeout(5000)});
    if (!res.ok || Number(res.headers.get('content-length')) > downloadLimit) {
      await res.body?.cancel();
      return skipped(res.ok ? 'size' : 'http-' + res.status);
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > downloadLimit) return skipped('size');
      chunks.push(chunk);
    }
    let buf = Buffer.concat(chunks);
    const sig = buf.subarray(0, 12).toString('hex');
    if (!supported.test(sig)) return skipped('format');
    if (buf.length > limit) {
      const sharp = require('sharp');
      buf = await sharp(buf, {limitInputPixels: 40000000, pages: 1})
        .rotate().resize(1600, 1600, {fit: 'inside', withoutEnlargement: true})
        .jpeg({quality: 86}).toBuffer();
      if (buf.length > limit) return skipped('compressed-size');
    }
    return {type: emoji ? 'emoji' : 'image', data: buf.toString('base64')};
  } catch (err) {
    return skipped(err.name === 'TimeoutError' ? 'timeout' : 'download-or-decode');
  }
}

exports.images = async (files, request = fetch) =>
  (await Promise.all(files.slice(0, 3).map(file => image(file, request)))).filter(Boolean);

// Native emoji and ordinary images have different output sizes. Decode the first frame
// and re-encode locally, without forwarding metadata, paths or remote URLs.
exports.fitEmoji = encoded => encodeMedia(encoded, false);
exports.fitPicture = encoded => encodeMedia(encoded, true);

async function encodeMedia(encoded, ordinary) {
  const inputLimit = ordinary ? downloadLimit : limit;
  if (typeof encoded !== 'string' || !encoded.length ||
      encoded.length > 4 * Math.ceil(inputLimit / 3) || /[^A-Za-z0-9+/=]/.test(encoded)) return null;
  const input = Buffer.from(encoded, 'base64');
  if (!input.length || input.length > inputLimit) return null;
  const sig = input.subarray(0, 12).toString('hex');
  if (!supported.test(sig)) return null;
  try {
    const sharp = require('sharp');
    const picture = sharp(input, {limitInputPixels: 40000000, pages: 1, failOn: 'error'}).rotate();
    if (ordinary) {
      const meta = await picture.metadata();
      if (input.length <= 5000000 && ['jpeg', 'png'].includes(meta.format)) {
        return {ext: meta.format === 'jpeg' ? 'jpg' : 'png', data: input, picture: true};
      }
      const data = await picture.resize(2400, 2400, {fit: 'inside', withoutEnlargement: true})
        .flatten({background: 'white'}).jpeg({quality: 90}).toBuffer();
      return data.length <= 5000000 ? {ext: 'jpg', data, picture: true} : null;
    }
    picture.resize(256, 256, {fit: 'inside', withoutEnlargement: true});
    const alpha = (await picture.metadata()).hasAlpha;
    const data = await (alpha ? picture.png() : picture.jpeg({quality: 86})).toBuffer();
    return data.length <= 300000 ? {ext: alpha ? 'png' : 'jpg', data} : null;
  } catch {
    return null;
  }
};
