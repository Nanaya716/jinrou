import { createInterface } from 'node:readline/promises';
import { createBrain } from './brain.js';
import { mockModel } from './mock.js';
import { parseReply } from './stickers.js';

const live = process.argv.includes('--live');
const directory = null;
const brain = await createBrain(live ? {directory} : {
  directory, apiKey: 'offline', transport: mockModel([]),
});
async function say(line) {
  const [name, ...parts] = line.split('：');
  const text = parts.length ? parts.join('：') : line;
  const user = parts.length ? name : '群友';
  const mentioned = text.startsWith('@');
  const answer = await brain.generate('preview', [{user, name: user, text, mentioned}]);
  const result = parseReply(answer, brain.topics, mentioned);
  if (!result) return console.log('（保持沉默）');
  if (result.reply) console.log(brain.name + '：' + result.reply);
  if (result?.sticker) console.log('（表情包：' + result.sticker + '）');
}
try {
  if (live) {
    console.log('真实模型调试，会产生 API 费用。输入「昵称：发言」，发言以 @ 开头表示点名。输入 /exit 退出。');
    const rl = createInterface({input: process.stdin, output: process.stdout});
    try {
      for await (const line of rl) {
        if (line === '/exit') break;
        if (line.trim()) await say(line.trim());
      }
    } finally { rl.close(); }
  } else {
    console.log('离线演示 · 模拟模型回复，真实 Mastra + 临时 SQLite');
    for (const line of ['阿晴：我喜欢短局', '小林：今晚谁来？', `阿晴：@${brain.name} 来吗？`]) {
      console.log(line);
      await say(line);
    }
  }
  console.log('进程峰值 RSS ' + Math.round(process.resourceUsage().maxRSS / 1024) + ' MiB');
} finally { await brain.close(); }
