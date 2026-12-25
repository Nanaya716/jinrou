import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

// 只从仓库的静态手册提取文字，不执行 Jade，也不用群消息拼接文件路径。
function jobText(job) {
  let text = read('../manual/ja/jobs/' + job + '.jade')
    .replace(/^[ \t]*(?:p|ul|li|\||h[23]|a\([^)]*\))(?:[ \t]+|$)/gm, '')
    .replace(/^[ \t]*\/\/-.*$/gm, '')
    .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  // 部分手册省略了无替身且允许首夜袭击的分支。以各自 sunset 判定为准。
  if (['Guard', 'OldGuard', 'SuperGuard', 'Cosplayer', 'Paladin'].includes(job)) {
    text = text.replace('但是第一天夜里不能守护。', '首夜仅在无替身且玩家会被杀的设置下可以护卫。');
  }
  return text;
}

const aliases = {
  Diviner: ['占い師', '真占', '占师', '占卜'], Psychic: ['霊能者', '灵媒', '真灵', '灵能'],
  Guard: ['狩人'], Hunter: ['开枪'],
  Fox: ['狐狸', '狐胜'], Couple: ['共有人'], Madman: ['狂人侧'],
  HearMadman: ['听狂'], MumouDiviner: ['无谋占卜师'],
};

function buildIndex() {
  const index = new Map();
  function add(title, body, keys, kind) {
    if (!title || !body) throw new Error('本站知识缺少标题或正文：' + title);
    const card = {title, body, kind};
    for (const key of [title, ...keys].map(normalize)) {
      if (!key) continue;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(card);
    }
  }

  const roles = parse(read('../language/ja/roles.yaml'));
  for (const file of readdirSync(new URL('../manual/ja/jobs/', import.meta.url)).sort()) {
    if (!file.endsWith('.jade')) continue;
    const id = file.slice(0, -5);
    const title = roles.jobname[id] ?? roles[id]?.name ?? (id === 'Mary' ? roles.BloodyMary.mary : id);
    const kind = id.startsWith('Majoanti') ? '魔女反逆者魔法' : '职业手册';
    add(title, jobText(id), aliases[id] ?? [], kind);
  }

  const rules = parse(read('../language/ja/rules.yaml')).rule;
  for (const rule of Object.values(rules)) {
    const options = Object.entries(rule.labels ?? {}).map(([id, name]) =>
      [name, rule.descriptions?.[id]].filter(Boolean).join('：'));
    const label = rule.name === '等待直到夜晚结束' ? '开启时即使全员已行动也会等夜间倒计时结束。' : rule.label;
    add(rule.name, [label, ...options].filter(Boolean).join(' ') || '可由房主设置。', [], '房间选项');
  }

  for (const file of ['play', 'rooms', 'modes', 'site']) {
    for (const section of read('./knowledge/' + file + '.md').split(/^## /m).slice(1)) {
      const [heading, ...lines] = section.split('\n');
      const [title, ...keys] = heading.trim().split('|');
      add(title, lines.join(' ').trim(), keys, '本站指南');
    }
  }
  return index;
}

export const basics = read('./knowledge/base.md');
const index = buildIndex();
// 名称从长到短匹配，既能区分 SP猎人和猎人，也能处理同一句里的对比。
const terms = [...index.keys()].sort((a, b) => b.length - a.length).map(key => {
  if (/^[a-z]+$/.test(key)) return '(?<![a-z])' + key + '(?![a-z])';
  return key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
});
const matcher = new RegExp(terms.join('|'), 'gu');

export function lookup(messages) {
  const selected = new Set();
  for (let i = messages.length - 1; i >= 0 && selected.size < 4; i--) {
    const text = normalize(messages[i].text);
    const hits = [...text.matchAll(matcher)].map(m => m[0]);
    for (const key of hits.sort((a, b) => b.length - a.length)) {
      // 单字职业如“觉”“鬼”很容易在闲聊中误触发。
      if (key.length === 1 && text !== key && !/职业|技能|能力|身份|阵营|角色|怎么玩|做什么/.test(text)) continue;
      for (const card of index.get(key)) {
        selected.add(card);
        if (selected.size === 4) break;
      }
      if (selected.size === 4) break;
    }
  }
  let context = '';
  for (const {kind, title, body} of selected) {
    const line = '\n【' + kind + '·' + title + '】' + body;
    if (context.length + line.length <= 1400) context += line;
  }
  return context;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = process.argv.slice(2).join(' ');
  console.log(text ? lookup([{text}]) || '没有命中专题，仅参考基础知识。' : basics);
}
