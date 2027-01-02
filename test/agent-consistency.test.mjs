/*
 * agent-consistency.test.mjs — 跨 Agent 契约一致性（结构级断言，issue #120）
 *
 * 约束：
 *   - 只 import node:*（零第三方依赖）
 *   - 轻量 markdown 解析：提取 fenced code block、提取 event.mjs append 示例 JSON
 *   - 验证"结构存在 + 关键字段完整"，不只覆盖短语
 *   - 不 spawn 任何脚本，纯静态断言
 */
import { test } from 'node:test';
import assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(fileURLToPath(import.meta.url), '../..');
const AGENT_DIR = path.join(REPO, '.opencode', 'agent');
const CMD_DIR = path.join(REPO, '.opencode', 'command');

const AGENTS = ['men', 'si', 'ji', 'chi', 'yi', 'xun'];
const read = (p) => fs.readFileSync(p, 'utf-8');

// ── 轻量 markdown 解析辅助 ─────────────────────────────

// 提取所有 fenced code block：返回 [{lang, body}]
// 注意 `\r?\n`：core.autocrlf=true 的 Windows 检出为 CRLF，
// 只写 `\n` 会导致本文件在 Windows 本地 0 匹配（CI 为 LF 检出，故只在本地暴露）。
function codeBlocks(text) {
  const out = [];
  const re = /```([a-zA-Z]*)\r?\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push({ lang: m[1], body: m[2] });
  }
  return out;
}

// 提取所有 event.mjs append 示例中的 --detail / --payload JSON 参数（单/双引号均捕获）
// 兼容多行续行（取命中点后 500 字符窗口）
function eventAppendJsonArgs(text) {
  const args = [];
  const re = /event\.mjs\s+append/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const slice = text.slice(m.index, m.index + 500);
    for (const flag of ['--detail', '--payload']) {
      for (const q of ["'", '"']) {
        const fr = new RegExp(flag + '\\s+' + q + '([^' + q + ']+)' + q);
        const fm = fr.exec(slice);
        if (fm) {
          try {
            const o = JSON.parse(fm[1]);
            if (o && typeof o === 'object') args.push(o);
          } catch {
            /* 非 JSON（纯字符串 detail），跳过 */
          }
        }
      }
    }
  }
  return args;
}

// 提取从某个 H2 标题到下一个 H2 标题之间的文本（结构级切片）
function section(text, heading) {
  const re = new RegExp('^##\\s+' + heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'm');
  const m = re.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(/^##\s+/m);
  return next === -1 ? rest : rest.slice(0, next);
}

// ── 断言所用的规范字段集 ─────────────────────────────

// A. 子任务 Prompt 契约字段（men.md 与 ultrawork.md 必须全部出现）
const PROMPT_CONTRACT_FIELDS = [
  'task_id', 'sid', 'intent', 'category', 'upstream_artifacts',
  'skills', 'read_only_sources', 'allowed_write_scope',
  'output_paths', 'success_criteria', 'return_format',
];

// B. 临时产物协议路径
const SESSION_PROTOCOL_TOKENS = [
  '.agents/state/sessions/<sid>/', 'inputs/', 'outputs/', 'judge/', 'events.jsonl',
];

// C. 回传契约四项
const RETURN_CONTRACT_FIELDS = ['产物路径', '摘要', '证据', '持久化建议'];

// D. si plan 验收标准可消费字段
const SI_ACCEPTANCE_COLUMNS = ['id', 'scope', 'artifact', 'verification', 'pass_condition', 'evidence', 'owner', 'judge'];

// E. 事件字段契约（最小字段）
const EVENT_SCHEMA_KEYS = ['type', 'subject', 'sid', 'actor', 'attempt', 'outcome', 'reason', 'artifacts', 'criteria_ids', 'wave'];

// F. BLOCKED 归属 block_key 组成
const BLOCK_KEY_PARTS = ['sid', 'wave', 'task_id', 'criteria_id'];

// ── 测试 ─────────────────────────────────────────────

test('A. men.md 包含完整 subagent prompt contract 字段', () => {
  const men = read(path.join(AGENT_DIR, 'men.md'));
  for (const f of PROMPT_CONTRACT_FIELDS) {
    assert.ok(men.includes(f), `men.md 缺少 prompt contract 字段: ${f}`);
  }
});

test('A. ultrawork.md DISPATCH 复用同一 prompt contract（11 字段齐全）', () => {
  const uw = read(path.join(CMD_DIR, 'ultrawork.md'));
  for (const f of PROMPT_CONTRACT_FIELDS) {
    assert.ok(uw.includes(f), `ultrawork.md 缺少 prompt contract 字段: ${f}`);
  }
});

test('B. men.md 定义临时产物协议（sessionDir / inputs / outputs / judge / events.jsonl）', () => {
  const men = read(path.join(AGENT_DIR, 'men.md'));
  for (const t of SESSION_PROTOCOL_TOKENS) {
    assert.ok(men.includes(t), `men.md 缺少临时产物协议标记: ${t}`);
  }
});

test('B. xun/si/yi/ji/chi 回传均要求包含四项（产物路径/摘要/证据/持久化建议）', () => {
  for (const a of ['xun', 'si', 'yi', 'ji', 'chi']) {
    const t = read(path.join(AGENT_DIR, a + '.md'));
    for (const f of RETURN_CONTRACT_FIELDS) {
      assert.ok(t.includes(f), `${a}.md 回传契约缺少: ${f}`);
    }
  }
});

test('C. si.md plan 验收标准表具备可消费字段 + 禁止主观 PASS 条件', () => {
  const si = read(path.join(AGENT_DIR, 'si.md'));
  for (const c of SI_ACCEPTANCE_COLUMNS) {
    assert.ok(si.includes(c), `si.md 验收标准表缺少列: ${c}`);
  }
  assert.ok(si.includes('主观'), 'si.md 缺少"主观"禁止说明');
  assert.ok(si.includes('禁止'), 'si.md 缺少"禁止"说明');
});

test('D. chi.md 语义复核被限定为一致性检查（设计/内容检查 + 不替他者决策）', () => {
  const chi = read(path.join(AGENT_DIR, 'chi.md'));
  const required = ['一致性检查', 'dark mode', 'WCAG', '设计说明', '来源链接', '事实标注', '替 yi', '不替 ji/si'];
  for (const p of required) {
    assert.ok(chi.includes(p), `chi.md 语义复核边界缺少: ${p}`);
  }
});

test('E. men.md 事件字段契约为可解析 JSON 且含最小字段', () => {
  const men = read(path.join(AGENT_DIR, 'men.md'));
  const blocks = codeBlocks(men);
  const schema = blocks.find(
    (b) => b.lang === 'json' && /"actor"/.test(b.body) && /"outcome"/.test(b.body)
  );
  assert.ok(schema, 'men.md 未找到事件字段契约 JSON 块');
  let parsed;
  assert.doesNotThrow(() => { parsed = JSON.parse(schema.body); }, '事件字段契约 JSON 解析失败');
  for (const k of EVENT_SCHEMA_KEYS) {
    assert.ok(k in parsed, `事件字段契约缺少 key: ${k}`);
  }
});

test('E. 所有 event.mjs append 示例统一字段（禁用 status / agent 作为角色键）', () => {
  const files = [
    ...AGENTS.map((a) => path.join(AGENT_DIR, a + '.md')),
    ...['ultrawork', 'verify', 'hyperplan', 'gh-issue'].map((c) => path.join(CMD_DIR, c + '.md')),
  ];
  for (const f of files) {
    const text = read(f);
    const args = eventAppendJsonArgs(text);
    for (const o of args) {
      assert.ok(!('status' in o), `${path.basename(f)} 事件示例使用了禁用字段 status（应使用 outcome）`);
      assert.ok(!('agent' in o), `${path.basename(f)} 事件示例使用了禁用字段 agent（应使用 actor）`);
    }
  }
});

test('F. men.md 定义 BLOCKED/重试归属 block_key', () => {
  const men = read(path.join(AGENT_DIR, 'men.md'));
  assert.ok(men.includes('block_key'), 'men.md 缺少 block_key 定义');
  for (const p of BLOCK_KEY_PARTS) {
    assert.ok(men.includes(p), `men.md block_key 组成缺少: ${p}`);
  }
});

test('G. 结构级：6 个 agent 定义均保留 CHARTER_CHECK 与全员红线段落', () => {
  for (const a of AGENTS) {
    const t = read(path.join(AGENT_DIR, a + '.md'));
    assert.ok(section(t, 'CHARTER_CHECK') !== null, `${a}.md 缺少 CHARTER_CHECK 章节`);
    assert.ok(/Success criteria/.test(section(t, 'CHARTER_CHECK') || ''), `${a}.md CHARTER_CHECK 缺少 Success criteria`);
    assert.ok(t.includes('全员红线'), `${a}.md 缺少全员红线段落`);
  }
});

test('H. 结构级：si.md 的 <plan> 代码块含验收标准表（结构存在）', () => {
  const si = read(path.join(AGENT_DIR, 'si.md'));
  const blocks = codeBlocks(si);
  const plan = blocks.find((b) => b.body.includes('<plan>') && b.body.includes('验收标准'));
  assert.ok(plan, 'si.md 未找到含验收标准的 <plan> 代码块');
  for (const c of ['id', 'scope', 'artifact', 'verification', 'pass_condition', 'evidence', 'owner', 'judge']) {
    assert.ok(plan.body.includes(c), `<plan> 验收标准表缺少列: ${c}`);
  }
});

test('H. 结构级：men.md 的 subagent prompt contract 为表格结构（字段齐全）', () => {
  const men = read(path.join(AGENT_DIR, 'men.md'));
  const sec = section(men, '子任务 Prompt 契约（Subagent Prompt Contract）');
  assert.ok(sec !== null, 'men.md 缺少 subagent prompt contract 章节');
  for (const f of PROMPT_CONTRACT_FIELDS) {
    assert.ok(sec.includes(f), `prompt contract 章节缺少字段: ${f}`);
  }
});

// ── 自洽性检查（合并自 main）─────────────────────────

const FOOTER = '> 见 AGENTS.md「全员红线」段落（7 条），所有 agent 逐字遵守。';
const readRel = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('全部 agent 定义包含逐字一致的全员红线引用', () => {
  for (const name of AGENTS) {
    const text = readRel(`.opencode/agent/${name}.md`);
    assert.ok(text.includes('## 全员红线'), `${name}.md 缺少全员红线段落`);
    assert.ok(text.includes(FOOTER), `${name}.md 缺少统一红线引用`);
  }
});

test('AGENTS.md 提供全员红线最小锚点', () => {
  const text = readRel('AGENTS.md');
  assert.ok(text.includes('## 全员红线'));
  assert.ok(text.includes('docs/guide/quickstart.md'));
});

test('agent frontmatter model 与 opencode.json 一致', () => {
  const config = JSON.parse(readRel('opencode.json'));
  for (const name of AGENTS) {
    const text = readRel(`.opencode/agent/${name}.md`);
    const m = text.match(/^model:\s*(.+)$/m);
    assert.ok(m, `${name}.md 缺少 model`);
    assert.strictEqual(m[1].trim(), config.agent[name].model, `${name}.md model 与 opencode.json 不一致`);
  }
});

test('yi 协作边界：chi 不作为视觉意图来源', () => {
  const text = readRel('.opencode/agent/yi.md');
  assert.ok(!text.includes('chi（研究/分析需求）'));
  assert.ok(text.includes('chi（评审判断）'));
  assert.ok(text.includes('chi 不作为视觉意图来源'));
});

test('xun 只读边界与临时落盘自洽', () => {
  const text = readRel('.opencode/agent/xun.md');
  assert.ok(text.includes('临时产物落盘'));
  assert.ok(text.includes('会话临时目录'));
  assert.ok(text.includes('回传'));
  assert.ok(!text.includes('结果落盘为 .md 文件'));
});

test('si 落盘标准允许临时目录或保存建议', () => {
  const text = readRel('.opencode/agent/si.md');
  assert.ok(text.includes('临时目录'));
  assert.ok(text.includes('保存建议'));
  assert.ok(!text.includes('写作产物落盘为 `.md` 文件'));
});

test('chi 每轮复验所有标准', () => {
  const text = readRel('.opencode/agent/chi.md');
  assert.ok(text.includes('每轮复验所有标准'));
});

test('ultrawork 意图门先行且复验所有标准', () => {
  const text = readRel('.opencode/command/ultrawork.md');
  assert.ok(text.includes('意图门永远先行'));
  assert.ok(text.includes('每轮复验所有标准'));
  assert.ok(!text.includes('只需重新验证失败项'));
});

test('men 定义含技能表与意图门先行', () => {
  const text = readRel('.opencode/agent/men.md');
  assert.ok(text.includes('`men-status`'));
  assert.ok(text.includes('`men-update`'));
  assert.ok(text.includes('意图门永远先行'));
});

test('chi-judge 技能不把语义/视觉评审推给其他角色', () => {
  const text = readRel('.opencode/skills/chi-judge/SKILL.md');
  assert.ok(!text.includes('内容风格评审（由 si 负责）'));
  assert.ok(!text.includes('视觉设计评审（由 yi 负责）'));
});

test('yi-design 技能将内容写作转交 ji', () => {
  const text = readRel('.opencode/skills/yi-design/SKILL.md');
  assert.ok(text.includes('内容写作（由 ji 负责）'));
  assert.ok(!text.includes('内容写作（由 si 负责）'));
});

test('si-plan-compose 示例不使用框架文件', () => {
  const text = readRel('.opencode/skills/si-plan-compose/SKILL.md');
  assert.ok(!text.includes('.tsx'));
  assert.ok(text.includes('index.html 文件非空'));
});

test('men-update 技能不再强制清理 npm 缓存', () => {
  const text = readRel('.opencode/skills/men-update/SKILL.md');
  assert.ok(text.includes('无需删除缓存'));
  assert.ok(!text.includes('更新后必须删除该缓存'));
});

test('xun 相关文件对 Exa MCP 的描述与 CC Switch 一致', () => {
  for (const rel of ['.opencode/agent/xun.md', '.opencode/skills/xun-search/SKILL.md']) {
    const text = readRel(rel);
    assert.ok(text.includes('CC Switch'), `${rel} 未提及 CC Switch`);
    assert.ok(!text.includes('已由 opencode.json 原生接入'), `${rel} 仍声称 opencode.json 原生接入`);
  }
});

test('release.md 不再要求 opencode.json 声明 MCP', () => {
  const text = readRel('docs/guide/release.md');
  assert.ok(text.includes('CC Switch 统一管理'));
  assert.ok(!text.includes('MCP 服务器一律在 `opencode.json` 中声明'));
});

// ── hermes-bot-mode skill（Hermes Bot Mode 自动识别 + 群组有序执行） ──

test('hermes-bot-mode skill frontmatter 合法且描述含触发词', () => {
  const text = readRel('.opencode/skills/hermes-bot-mode/SKILL.md');
  assert.ok(text.startsWith('---'), '缺少开头 ---');
  assert.ok(text.indexOf('\n---', 3) !== -1, 'frontmatter 未闭合');
  assert.ok(text.includes('name: hermes-bot-mode'));
  assert.ok(text.includes('触发关键词'));
  assert.ok(text.includes('群组'));
});

test('hermes-bot-mode 三层识别信号齐全（prompt/tool/probe）', () => {
  const text = readRel('.opencode/skills/hermes-bot-mode/SKILL.md');
  // L1 prompt 层：两种群组轮次前缀 + Bot Chat 协议段
  assert.ok(text.includes('[Group chat:'), '缺 Group chat 前缀信号');
  assert.ok(text.includes('[Discussion:'), '缺 Discussion 前缀信号');
  assert.ok(text.includes('## Messaging other agents'), '缺 Bot Chat 协议段信号');
  // L2 工具层
  assert.ok(text.includes('message_agent'));
  // L3 机械层：探针脚本与三种断言
  assert.ok(text.includes('runtime-probe.mjs'), '缺机械探针');
  assert.ok(text.includes('--expect hermes'));
  assert.ok(text.includes('--expect bot-mode'));
});

test('hermes-bot-mode 群组机制事实与 Hermes 源码一致', () => {
  const text = readRel('.opencode/skills/hermes-bot-mode/SKILL.md');
  // Round 0 无 @ = 全员轮到（七嘴八舌根源）
  assert.ok(text.includes('所有成员轮流'), '未说明 Round 0 全员机制');
  // Round 1+ opt-in via @cite
  assert.ok(text.includes('@cite'), '未说明后续轮 @cite 机制');
  // 上限 3 轮 / 10 消息 / 6 成员
  assert.ok(text.includes('3 轮'), '缺轮次上限');
  assert.ok(text.includes('10 条消息'), '缺消息上限');
  assert.ok(text.includes('6 成员'), '缺成员上限');
  // (pass) 静默语义——锁定 Hermes 源码 is_pass_text 的实际正则，
  // 而不是只查 '(pass)' 出现：旧断言对任何含该子串的文本恒真。
  assert.ok(
    text.includes('pass.'), // 'pass.' 仅出现在正则说明里，避免反斜杠转义脆弱
    '未写明 pass 静默的整串正则（源码 is_pass_text）'
  );
  // Hermes 没有"被点名却 pass 就 nudge 你"的机制——静默就是静默。
  // 断言正向表述（旧断言查 'nudge' || '强制'，会被"无强制应答"反向满足，等于恒真）。
  assert.ok(
    text.includes('无强制应答'),
    '未声明 Hermes 无点名强制机制（静默即静默）'
  );
});

test('hermes-bot-mode 有序执行纪律：men 默认接单 + 非对口角色 pass', () => {
  const text = readRel('.opencode/skills/hermes-bot-mode/SKILL.md');
  assert.ok(text.includes('men 是默认接单者'), '缺 men 默认接单纪律');
  assert.ok(text.includes('其余 5 个角色首轮一律'), '缺非对口角色 pass 纪律');
  assert.ok(text.includes('一次只有一个主发言人'), '缺单发言人纪律');
  assert.ok(text.includes('pass 要干净'), '缺 pass 纯净度纪律');
  assert.ok(text.includes('绝不重复'), '缺防重复纪律');
  assert.ok(text.includes('不泄露私聊'), '缺私聊隔离纪律');
});

test('hermes-bot-mode 与 men 编排协议的关系明确（ultrawork 不变、路由表复用）', () => {
  const text = readRel('.opencode/skills/hermes-bot-mode/SKILL.md');
  assert.ok(text.includes('/ultrawork'), '未关联 ultrawork 协议');
  assert.ok(text.includes('意图门'), '未说明意图门复用');
  assert.ok(text.includes('路由判定表'), '未说明路由判定表复用');
  assert.ok(text.includes('verify.mjs'), '未说明验证链路');
});

test('hermes-bot-mode 通道选择表覆盖 message_agent 与 delegate_task', () => {
  const text = readRel('.opencode/skills/hermes-bot-mode/SKILL.md');
  assert.ok(text.includes('delegate_task'), '缺 delegate_task 分工');
  assert.ok(text.includes('message_agent'), '缺 message_agent 分工');
  // 群组 / DM / 单内并行三通道都要出现
  assert.ok(text.includes('群组内回复'));
});

test('D19 R1: men.md 在低置信路由前预检 route-hint patterns', () => {
  const men = read(path.join(AGENT_DIR, 'men.md'));
  assert.ok(men.includes('route-hint.mjs'), 'men.md 未接入 route-hint.mjs');
  assert.ok(men.includes('knowledge/patterns/'), 'men.md 未说明 patterns 来源');
  assert.ok(men.includes('路由前预检'), 'men.md 缺路由前预检步骤');
});

test('D19 R5: si-knowledge 在规划/归档前引用 patterns 索引', () => {
  const text = readRel('.opencode/skills/si-knowledge/SKILL.md');
  assert.ok(text.includes('knowledge/patterns/index.md'), 'si-knowledge 未引用 patterns 索引');
  assert.ok(text.includes('route-hint.mjs'), 'si-knowledge 未关联 route-hint.mjs');
});
