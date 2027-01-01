/*
 * learn.mjs — 学习循环主入口（L0 机械聚合 + L1 规则分类）
 *
 * 从 events.jsonl 中提取经验，通过 learn-rules 分类，
 * 将结果写入 errors/、knowledge/patterns/ 或标记 human-gate。
 *
 * 触发条件：chi judge 完成（PASS/FAIL）后由 men 调用。
 * 所有学习操作 best-effort，不阻塞主流程。
 *
 * CLI:
 *   learn [--sid <session-id>] [--dry-run] [--json]
 */

import * as fs from 'node:fs';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classify } from './learn-rules.mjs';
import { main as budgetMain } from './learn-budget.mjs';

// 运行时状态按**脚本所在项目**解析（与 event.mjs / verify.mjs 一致）：
// 此前相对 cwd 解析，导致同一 sid 在不同目录下读到的日志不同，学习结论随
// 工作目录而变（一个目录判 skip、另一个判 B）。
// 知识内容目录（errors / knowledge/patterns）则保持相对 cwd —— 它们是用户可见
// 的产物，用户的工作目录即其项目根；test/learn.test.mjs 也正是依赖 chdir 到
// 临时目录来隔离，避免测试写进仓库真实的 knowledge/patterns/index.md。
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVENTS_DIR = path.join(PROJECT_ROOT, '.agents', 'state', 'sessions');
const ERRORS_DIR = 'errors';
const PATTERNS_DIR = 'knowledge/patterns';
const QUEUE_FILE = path.join(PROJECT_ROOT, '.agents', 'state', 'learn', 'queue.json');
// queueGate() 的 ensureDir 必须与 QUEUE_FILE 同基准：此前写的是相对路径
// （按 cwd 解析），而文件本身在项目内，cwd ≠ 项目根时会在用户目录里凭空
// 建出一个空的 .agents/state/learn。
const LEARN_STATE_DIR = path.join(PROJECT_ROOT, '.agents', 'state', 'learn');

function ensureDir(d) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

/** 从 markdown 文件头部解析 YAML frontmatter（--- 包裹） */
function parseFrontmatter(content) {
  // 兼容 CRLF：仓库文件在 Windows 检出为 CRLF，只用 \n 会导致 created/id 解析为空
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    const v = line.slice(i + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

/** 读取会话的 events.jsonl */
function readEvents(sid) {
  const file = `${EVENTS_DIR}/${sid}/events.jsonl`;
  if (!fs.existsSync(file)) return [];
  // F10：剥离 UTF-8 BOM（PowerShell 重存会加 BOM，首行 JSON.parse 必炸被静默丢弃）
  const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split('\n').filter(l => l.trim());
  const events = [];
  for (const line of lines) {
    try { events.push(JSON.parse(line)); } catch { /* skip malformed */ }
  }
  return events;
}

/** 写事件到 events.jsonl（best-effort，event.mjs 标准格式） */
function appendEvent(sid, event) {
  const file = `${EVENTS_DIR}/${sid}/events.jsonl`;
  ensureDir(`${EVENTS_DIR}/${sid}`);
  try {
    const fullEvent = {
      eventId: crypto.randomUUID(),
      ts: new Date().toISOString(),
      sid,
      type: event.type || event.kind || 'decision.made', // 回退值须属于 event.mjs KINDS 枚举
      subject: event.subject || '',
      detail: event.detail || '',
      payload: event.payload || {},
    };
    fs.appendFileSync(file, JSON.stringify(fullEvent) + '\n');
  } catch { /* best-effort, silent */ }
}

/** 写入 errors/ lesson（type-B） */
function writeError(action, sid) {
  ensureDir(ERRORS_DIR);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const id = `error-${ts}`;
  const content = `---\nid: ${id}\nagent: ${action.agent || 'unknown'}\ncreated: ${new Date().toISOString().slice(0, 10)}\n---\n\n## 错误\n\n${action.lesson || 'runtime-error'}\n\n## 详情\n\n${String(action.detail || '')}\n\n## 来源\n\nsid: ${sid}\n`;
  const file = `${ERRORS_DIR}/${id}.md`;
  fs.writeFileSync(file, content, 'utf8');
  rebuildIndex();
  return { ok: true, file, id };
}

/** 写入 knowledge/patterns/ 模式（type-C 非 gate） */
function writePattern(action, sid) {
  ensureDir(PATTERNS_DIR);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const id = `pattern-${ts}`;
  const content = `---\nid: ${id}\ntype: ${action.pattern || 'anti-pattern'}\ncreated: ${new Date().toISOString().slice(0, 10)}\nstatus: active\n---\n\n## 模式\n\n${String(action.detail || '')}\n\n## 来源\n\nsid: ${sid}\n`;
  const file = `${PATTERNS_DIR}/${id}.md`;
  fs.writeFileSync(file, content, 'utf8');
  rebuildIndex();
  return { ok: true, file, id };
}

/** 重建 knowledge/patterns/index.md（重扫目录 + 按 frontmatter 生成索引表） */
export function rebuildIndex() {
  if (!fs.existsSync(PATTERNS_DIR)) return;
  const files = fs.readdirSync(PATTERNS_DIR).filter(f => f.endsWith('.md') && f !== 'index.md');
  const patterns = [];
  for (const file of files) {
    const content = fs.readFileSync(`${PATTERNS_DIR}/${file}`, 'utf8');
    const fm = parseFrontmatter(content);
    patterns.push({ file, ...fm });
  }
  patterns.sort((a, b) => (b.created || '').localeCompare(a.created || ''));

  let errorCount = 0;
  if (fs.existsSync(ERRORS_DIR)) {
    errorCount = fs.readdirSync(ERRORS_DIR).filter(f => f.endsWith('.md')).length;
  }

  const lines = [
    '# Knowledge Patterns Index',
    '',
    `> 自动维护，勿手动编辑。由 learn.mjs 生成，route-hint.mjs 消费。`,
    `> 最后更新：${new Date().toISOString().slice(0, 10)}`,
    '',
    '## 模式',
    '',
    '| ID | 描述 | 创建日期 | 状态 | 文件 |',
    '|----|------|----------|------|------|',
  ];
  for (const p of patterns) {
    const title = (p.id || p.file.replace(/\.md$/, '').replace(/^pattern-/, '')).replace(/^pattern-/, '');
    const status = p.status || 'active';
    lines.push(`| ${p.id || p.file} | ${title} | ${p.created || ''} | ${status} | [link](${p.file}) |`);
  }
  lines.push('', '## 统计', '', `- 模式：${patterns.length} 个`, `- 错误：${errorCount} 个`);

  const indexFile = `${PATTERNS_DIR}/index.md`;
  const tmp = indexFile + '.tmp';
  fs.writeFileSync(tmp, lines.join('\n') + '\n');
  fs.renameSync(tmp, indexFile);
}

/** 标记 human-gate 待确认 */
function queueGate(action, sid) {
  ensureDir(LEARN_STATE_DIR);
  let queue = [];
  if (fs.existsSync(QUEUE_FILE)) {
    try { queue = JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8')); } catch { queue = []; }
  }
  queue.push({
    id: `gate-${new Date().toISOString().replace(/[:.]/g, '-')}`,
    type: 'human-gate',
    reason: action.gate || 'collaboration-conflict',
    detail: String(action.detail || ''),
    sid,
    status: 'pending',
    created: new Date().toISOString()
  });
  const tmp = QUEUE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(queue, null, 2));
  fs.renameSync(tmp, QUEUE_FILE);
  return { ok: true, queued: true, pending: queue.length };
}

function usage() {
  return `learn — 学习循环主入口

用法:
  learn [--sid <session-id>] [--dry-run] [--json]

选项:
  --sid      会话 ID，从对应 events.jsonl 读取
  --dry-run  预览学习结果但不写入文件
  --json     输出 JSON
  --help     显示此帮助

流程:
  1. 读取 events.jsonl（最近 1 次任务）
  2. 通过 learn-rules 分类（A/B/C/BLOCKED）
  3. 按分类执行：errors/ / patterns/ / human-gate / skip
  4. 所有操作 best-effort，不阻塞主流程
`;
}

export function main(argv) {
  const args = argv || [];
  if (args.includes('--help') || args.includes('-h')) return usage();

  const sidIdx = args.indexOf('--sid');
  const sidRaw = sidIdx >= 0 ? args[sidIdx + 1] : 'unknown';
  // F16：--sid 在末位缺值时 args[sidIdx+1] 为 undefined，此前会向字面量
  // `sessions/undefined/` 目录写事件（探针实证）——拒掉非字符串/flag 取值。
  const sid = typeof sidRaw === 'string' && sidRaw.trim() && !sidRaw.startsWith('--')
    ? sidRaw
    : 'unknown';
  const dryRun = args.includes('--dry-run');
  const jsonOut = args.includes('--json');

  // Step 1: 读取事件
  const events = readEvents(sid);

  // Step 2: 分类
  const result = classify(events);

  // Step 3: 执行（F15：文件头与 usage 均承诺 best-effort——errors/、patterns/、
  // queue、index 任何一处只读/权限异常都不得让 learn 整体未捕获崩溃）
  const actions = [];
  for (const action of result.actions) {
    if (dryRun) {
      actions.push({ ...action, executed: false });
      continue;
    }
    let outcome;
    try {
      switch (action.type) {
        case 'A': // skill description — 标记待处理（P1 实现 skill-evolve）
          actions.push({ ...action, executed: true, note: 'deferred to skill-evolve (P1)' });
          break;
        case 'B':
          outcome = writeError(action, sid);
          actions.push({ ...action, executed: true, ...outcome });
          break;
        case 'C':
          if (action.target === 'human-gate') {
            outcome = queueGate(action, sid);
            actions.push({ ...action, executed: true, ...outcome });
          } else {
            outcome = writePattern(action, sid);
            actions.push({ ...action, executed: true, ...outcome });
          }
          break;
        case 'blocked':
          actions.push({ ...action, executed: true, note: 'BLOCKED recorded' });
          break;
        default:
          actions.push({ ...action, executed: false });
      }
    } catch (e) {
      // best-effort：单个动作失败降级记录，不中断其余动作
      actions.push({ ...action, executed: false, error: String(e && e.message ? e.message : e) });
    }
  }

  // 记录决策事件（type 须属于 event.mjs KINDS 枚举；extracted/skipped 通过 subject 区分）
  if (!dryRun) {
    appendEvent(sid, {
      type: 'decision.made',
      subject: `learn.${result.type === 'skip' ? 'skipped' : 'extracted'}`,
      detail: JSON.stringify({ type: result.type, actions: actions.length, dryRun }),
    });
  }

  const output = {
    ok: true,
    sid,
    dryRun,
    type: result.type,
    reason: result.reason,
    actions,
    eventsRead: events.length
  };

  return JSON.stringify(output, null, 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // F15：CLI 入口同样 best-effort——顶层异常转为结构化错误输出而非裸栈。
  try {
    console.log(main(process.argv.slice(2)));
  } catch (e) {
    process.stderr.write(`learn.mjs 异常（best-effort，不影响主流程）: ${e && e.message ? e.message : e}\n`);
    process.exitCode = 1;
  }
}
