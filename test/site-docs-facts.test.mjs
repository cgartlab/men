// 防漂移：网站数据（site/src/data/content.json）与 README/quickstart 中的关键事实
// 必须与仓库真实源码/文件一致。此前靠人工巡检发现「15 技能 / 3 命令 / 五项检查 /
// 错的 events 数组」，这组测试把常见漂移锁进 CI。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const content = () => JSON.parse(read('site/src/data/content.json'));

test('site facts: verify 检查项与 scripts/verify.mjs 的 id 集合一致（10 项）', () => {
  const src = read('scripts/verify.mjs');
  const ids = new Set([...src.matchAll(/id:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]));
  const checks = content().checks;
  assert.equal(checks.length, 10, 'content.json checks 应为 10 项');
  assert.deepEqual(new Set(checks.map((c) => c.name)), ids);
  for (const c of checks) {
    assert.ok(c.label && c.label.trim(), `${c.name} 应有中文 label`);
    assert.ok(c.desc && c.desc.trim(), `${c.name} 应有 desc`);
  }
});

test('site facts: 命令列表与 .opencode/command/ 下的文件一致（4 个）', () => {
  const files = fs.readdirSync(path.join(ROOT, '.opencode/command')).filter((f) => f.endsWith('.md'));
  const names = new Set(files.map((f) => '/' + f.replace(/\.md$/, '')));
  const commands = content().commands;
  assert.equal(files.length, 4, '.opencode/command 应为 4 个命令');
  assert.deepEqual(new Set(commands.map((c) => c.name)), names);
});

test('site facts: content.json 的 events 枚举与 scripts/event.mjs KINDS 一致（14 种）', () => {
  const src = read('scripts/event.mjs');
  const m = src.match(/const KINDS = \[([\s\S]*?)\];/);
  assert.ok(m, '应能在 event.mjs 中找到 KINDS 数组');
  const kinds = [...m[1].matchAll(/'([a-z.]+)'/g)].map((x) => x[1]);
  const events = content().events;
  assert.equal(kinds.length, 14, 'event.mjs KINDS 应为 14 种');
  assert.equal(events.length, kinds.length, 'content.json events 数量应与 KINDS 一致');
  assert.deepEqual(new Set(events.map((e) => e.kind)), new Set(kinds));
});

test('site facts: 技能包/脚本数量与 README、quickstart 的表述一致', () => {
  const skillDirs = fs.readdirSync(path.join(ROOT, '.opencode/skills'), { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => d.name);
  const scriptFiles = fs.readdirSync(path.join(ROOT, 'scripts'))
    .filter((f) => f.endsWith('.mjs') || f.endsWith('.ps1'));
  const readme = read('README.md');
  const quickstart = read('docs/guide/quickstart.md');

  assert.equal(skillDirs.length, 16, '.opencode/skills 应为 16 个技能包');
  assert.ok(readme.includes(`${skillDirs.length} 个技能包`), 'README 应写明技能包真实数量');
  assert.ok(quickstart.includes(`${skillDirs.length} 个技能包`), 'quickstart 应写明技能包真实数量');

  assert.equal(scriptFiles.length, 19, 'scripts/ 应为 19 个脚本文件');
  assert.ok(readme.includes(`共 ${scriptFiles.length} 个`), 'README 应写脚本真实数量');
  assert.ok(readme.includes('10 项机械检查'), 'README 应写 verify 10 项机械检查');
  assert.ok(readme.includes('四个核心命令'), 'README 应写四个核心命令');
});

test('site facts: content.json 不含已下线的 Docker / npm run deploy 错误信息', () => {
  const c = content();
  assert.ok(!c.install.platforms.some((p) => p.id === 'docker'), 'install.platforms 不应含 docker');
  assert.ok(!('docker' in (c.install.commands || {})), 'install.commands 不应含 docker');
  // 以 token 检查整个 install 段：Docker 预览镜像源、旧部署脚本命令都不应再出现
  const text = JSON.stringify(c.install).toLowerCase();
  for (const bad of ['docker', 'ghcr', 'npm run deploy']) {
    assert.ok(!text.includes(bad), `content.json install 不应再出现 ${bad}`);
  }
});
