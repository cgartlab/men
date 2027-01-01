/*
 * route-hint-migrate.test.mjs — route-hint.mjs 与 migrate-events.mjs 最小回归测试
 *
 * 背景：两脚本在 test/ 中零覆盖（repo-audit P2）。route-hint 的标题解析曾取
 * 第一个 ## 小节名（「模式」「问题」），导致所有路由提示都是无用文本；
 * migrate-events 的 processSession 是 F22 原子重写入口，改坏会误改会话日志。
 *
 * 约束：只 import node:*（零第三方依赖）；route-hint 用临时目录 + chdir 隔离；
 * migrate-events 直接调用导出的 processSession，不写仓库真实会话目录。
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIG_CWD = process.cwd();
let tmpDir;
let routeMod;
let migrateMod;

const PATTERN = (title, type) => [
  '---',
  `id: ${title}`,
  `type: ${type}`,
  'created: 2026-09-01',
  'status: active',
  '---',
  '',
  `# 模式：${title}`,
  '',
  '## 模式',
  '',
  '正文',
  '',
].join('\n');

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'route-hint-test-'));
  fs.mkdirSync(path.join(tmpDir, 'knowledge', 'patterns'), { recursive: true });
  process.chdir(tmpDir);
  routeMod = await import('../scripts/route-hint.mjs');
  migrateMod = await import('../scripts/migrate-events.mjs');
});

after(() => {
  process.chdir(ORIG_CWD);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('route-hint: 标题取 h1 并剥掉「模式：」前缀，不是 ## 小节名', () => {
  fs.writeFileSync(
    path.join(tmpDir, 'knowledge', 'patterns', 'pattern-anti-demo.md'),
    PATTERN('事件类型命名不一致', 'anti-pattern'),
  );
  const out = JSON.parse(routeMod.main(['--json']));
  const hint = out.hints.find((h) => h.patternId === '事件类型命名不一致');
  assert.ok(hint, '应有该 pattern 的提示');
  assert.equal(hint.title, '事件类型命名不一致');
  assert.equal(hint.action, 'avoid');
  assert.ok(hint.note.includes('事件类型命名不一致'), 'note 应带真实标题');
});

test('route-hint: 无 h1 时退回第一个 ## 小节名', () => {
  fs.writeFileSync(
    path.join(tmpDir, 'knowledge', 'patterns', 'pattern-no-h1.md'),
    '---\nid: pattern-no-h1\ntype: pattern\ncreated: 2026-09-02\nstatus: active\n---\n\n## 问题\n\n正文\n',
  );
  const out = JSON.parse(routeMod.main(['--json']));
  const hint = out.hints.find((h) => h.patternId === 'pattern-no-h1');
  assert.ok(hint, '应有该 pattern 的提示');
  assert.equal(hint.title, '问题');
  assert.equal(hint.action, 'consider');
});

test('route-hint: 统计 patternCount/activeCount 与 --verbose 输出', () => {
  const out = JSON.parse(routeMod.main(['--json', '--verbose']));
  assert.ok(out.patternCount >= 2);
  assert.ok(out.activeCount >= 2);
  assert.ok(Array.isArray(out.patterns));
});

test('migrate-events: processSession 只替换精确的 "type":"decision"', () => {
  const file = path.join(tmpDir, 'events.jsonl');
  const raw = [
    '{"type":"decision","subject":"a"}',
    '{"type":"decision.made","subject":"b"}',
    '{"type":"decision.missing","subject":"c"}',
  ].join('\n');
  fs.writeFileSync(file, raw, 'utf8');

  const hits = migrateMod.processSession(file, true); // dry-run 不改写
  assert.equal(hits, 1, '只应命中 1 行');
  assert.equal(fs.readFileSync(file, 'utf8'), raw, 'dry-run 不应改写文件');

  const fixed = migrateMod.processSession(file, false);
  assert.equal(fixed, 1);
  const after = fs.readFileSync(file, 'utf8');
  assert.ok(after.includes('"type":"decision.made","subject":"a"'), '应改为 decision.made');
  assert.ok(after.includes('"type":"decision.missing","subject":"c"'), 'decision.missing 不应被改');
  assert.ok(!after.includes('"type":"decision",'), '不应再有裸 decision');
});

test('migrate-events: 保留行尾与末尾换行，不产生 .migrate.tmp 残留', () => {
  const file = path.join(tmpDir, 'events-crlf.jsonl');
  const raw = '{"type":"decision","subject":"a"}\r\n{"type":"decision.made","subject":"b"}\r\n';
  fs.writeFileSync(file, raw, 'utf8');

  migrateMod.processSession(file, false);
  const after = fs.readFileSync(file, 'utf8');
  assert.ok(after.endsWith('\r\n'), '末尾换行应保留');
  assert.ok(!fs.existsSync(file + '.migrate.tmp'), '不应残留 tmp 文件');
  assert.ok(after.includes('"type":"decision.made","subject":"a"'));
});
