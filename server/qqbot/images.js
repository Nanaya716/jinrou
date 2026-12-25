// Only QQ-provided image attachments. Never fetch URLs from message text.
const hosts = new Set(['multimedia.nt.qq.com', 'gchat.qpic.cn',
  'c2cpicdw.qpic.cn', 'qg-files.qq.com']);
const limit = 5 * 1024 * 1024;

async function image(raw, request) {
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
    if (!/^(89504e470d0a1a0a|ffd8ff|47494638(37|39)61|52494646.{8}57454250)/.test(sig)) return null;
    return {type: 'image', data: buf.toString('base64')};
  } catch {
    return null;
  }
}

exports.images = async (urls, request = fetch) =>
  (await Promise.all(urls.slice(0, 3).map(url => image(url, request)))).filter(Boolean);
