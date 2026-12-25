// Only QQ-provided image attachments. Never fetch URLs from message text.
const hosts = new Set(['multimedia.nt.qq.com', 'gchat.qpic.cn',
  'c2cpicdw.qpic.cn', 'qg-files.qq.com']);
const limit = 5 * 1024 * 1024;

const supported = /^(89504e470d0a1a0a|ffd8ff|47494638(37|39)61|52494646.{8}57454250)/;

async function image({url: raw, emoji}, request) {
  try {
    const url = new URL(raw.startsWith('//') ? 'https:' + raw : raw);
    if (!hosts.has(url.hostname) || url.username || url.password || url.port ||
        !['https:', 'http:'].includes(url.protocol)) return null;
    url.protocol = 'https:';
    const res = await request(url, {redirect: 'error', signal: AbortSignal.timeout(5000)});
    if (!res.ok || Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel();
      return null;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > limit) return null;
      chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);
    const sig = buf.subarray(0, 12).toString('hex');
    if (!supported.test(sig)) return null;
    return {type: emoji ? 'emoji' : 'image', data: buf.toString('base64')};
  } catch {
    return null;
  }
}

exports.images = async (files, request = fetch) =>
  (await Promise.all(files.slice(0, 3).map(file => image(file, request)))).filter(Boolean);

// Only native MaiBot emoji segments can become QQ media. Decode the first frame
// and re-encode locally, without forwarding metadata, paths or remote URLs.
exports.fitEmoji = async encoded => {
  if (typeof encoded !== 'string' || !encoded.length ||
      encoded.length > 4 * Math.ceil(limit / 3) || /[^A-Za-z0-9+/=]/.test(encoded)) return null;
  const input = Buffer.from(encoded, 'base64');
  if (!input.length || input.length > limit) return null;
  const sig = input.subarray(0, 12).toString('hex');
  if (!supported.test(sig)) return null;
  try {
    const sharp = require('sharp');
    const picture = sharp(input, {limitInputPixels: 20000000, pages: 1, failOn: 'error'})
      .rotate().resize(256, 256, {fit: 'inside', withoutEnlargement: true});
    const alpha = (await picture.metadata()).hasAlpha;
    const data = await (alpha ? picture.png() : picture.jpeg({quality: 86})).toBuffer();
    return data.length <= 300000 ? {ext: alpha ? 'png' : 'jpg', data} : null;
  } catch {
    return null;
  }
};
