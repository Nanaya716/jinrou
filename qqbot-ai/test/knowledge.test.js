import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';
import { basics, lookup } from '../knowledge.js';
import { createBrain } from '../brain.js';
import { mockModel } from '../mock.js';

const find = text => lookup([{text}]);
const yaml = name => parse(readFileSync(new URL('../../language/ja/' + name + '.yaml', import.meta.url), 'utf8'));

test('every manual page and rule has a usable Chinese lookup', () => {
  const roles = yaml('roles');
  const jobs = readdirSync(new URL('../../manual/ja/jobs/', import.meta.url)).filter(f => f.endsWith('.jade'));
  const rules = Object.values(yaml('rules').rule);
  for (const file of jobs) {
    const id = file.slice(0, -5);
    const name = roles.jobname[id] ?? roles[id]?.name ?? (id === 'Mary' && roles.BloodyMary.mary);
    assert.ok(name, file);
    const info = find(name);
    assert.ok(info.includes('·' + name + '】'), name);
    assert.doesNotMatch(info, /href=|<strong>|\/\/-|<\/?b>/);
  }
  for (const rule of rules) assert.ok(find(rule.name).includes('【房间选项·' + rule.name + '】'), rule.name);
  console.log('Manual entries:', jobs.length, 'room settings:', rules.length);
});

test('local roles, conflicting terminology, rule variants and strategy', () => {
  assert.match(basics, /死亡时指定一人开枪的是狩猎者/);
  assert.match(find('猎人首夜能守吗'), /无替身且玩家会被杀/);
  assert.match(find('游荡猎人'), /第一天夜里不能守护/);
  assert.match(find('狩猎者'), /指定场上一名生存者/);
  assert.match(find('灵能者'), /处刑/);
  assert.match(find('预言者'), /神谕/);
  assert.match(find('占卜师查到妖狐'), /咒杀/);
  assert.match(find('大狼'), /灵能者则将其判断为「大狼」/);
  assert.match(find('SP 猎人和猎人'), /SP猎人】.*\n【职业手册·猎人】/);
  assert.doesNotMatch(find('SP 猎人'), /【职业手册·猎人】/);
  assert.match(find('2-1必有真灵吗'), /替身/);
  assert.match(find('10人有几吊'), /4 吊/);
});

test('room, modes, site and bot knowledge with bounded, literal matching', () => {
  assert.match(find('怎么开房'), /新建房间/);
  assert.match(find('怎么查战绩'), /\/my\/log/);
  assert.match(find('量子狐'), /世界线/);
  assert.match(find('9D怎么玩'), /背德者2/);
  assert.match(find('使绊子'), /不会建房/);
  assert.match(find('终盘能村骗吗'), /原则上废村/);
  assert.match(find('新人CO'), /白天禁止/);
  assert.match(find('如何取消筛选'), /双击页面/);
  assert.equal(find('你觉得今晚吃什么？happy！'), '');
  const many = lookup([{text: '占卜师 灵能者 猎人 狩猎者 狂人 火锅 量子狐 9D 平票 战绩'},
    {text: '英雄怎么觉醒'}]);
  assert.match(many, /英雄】/);
  assert.ok(many.length <= 1400);
  assert.ok(many.trim().split('\n').length <= 4);
});

test('Mastra receives matched material as temporary system context, not durable conversation', async t => {
  const calls = [];
  const brain = await createBrain({directory: null, apiKey: 'offline', transport: mockModel(calls)});
  t.after(() => brain.close());
  const send = text => brain.generate('manual-test', [{user: '1', name: '测试', text, mentioned: true}]);
  await send('小狐会被占卜师咒杀吗');
  const prompt = calls.at(-1).messages.filter(m => ['system', 'developer'].includes(m.role)).map(m => m.content).join('');
  assert.ok(prompt.includes(basics));
  assert.match(prompt, /发言不用单个句号/);
  assert.match(prompt, /先把前后几条发言连起来看/);
  assert.match(prompt, /被占卜师占卜不会被咒杀/);
  assert.equal(brain.name, '05qbot');
  assert.match(prompt, /你的名字是05qbot/);
  await send('晚上好');
  assert.doesNotMatch(JSON.stringify(calls.at(-1).messages), /【职业手册·小狐】/);
});
