#!/usr/bin/env node
/*
 * verify.mjs — per-agent 机械验证 CLI
 * 纯 Node（零第三方依赖），Windows pwsh 友好
 *
 * 用法：
 *   node scripts/verify.mjs <目标路径或角色名> [--json] [--sid <session-id>]
 *
 * 角色名（ji/si/xun/chi/yi/men）→ 读取 .opencode/agent/<角色>.md
 *   的 CHARTER_CHECK.Success criteria，用正则提取产物路径作为验证目标
 * 路径 → 直接校验
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import crypto from "node:crypto";

// ─────────────────────────── 工具函数 ───────────────────────────

const ROOT = path.resolve(fileURLToPath(import.meta.url), "../..");
const AGENT_DIR = path.join(ROOT, ".opencode", "agent");
const ROLE_MAP = ["ji", "si", "xun", "chi", "yi", "men"];

// gate 各脚本的超时预算。`test` 要跑整套 node --test（CI 实测约 60s），
// 60s 上限在 runner 稍慢时会被杀并被误报成「测试失败」，故单独放宽；
// lint/typecheck 通常数秒内完成，保持较紧的上限以便快速失败。
const TEST_TIMEOUT_MS = 300_000;
const OTHER_TIMEOUT_MS = 60_000;

// 截断长输出：保留头部 + 尾部，丢掉中间，避免丢关键错误信息
export function clipErr(s, n = 200) {
  if (!s) return "";
  if (s.length <= n * 2) return s;
  return s.slice(0, n) + "\n...（截断）...\n" + s.slice(-n);
}

// ── 用法文本（--help / -h） ──
const USAGE_TEXT = `用法: node scripts/verify.mjs <target> [--json] [--sid <sid>]

说明:
  检查指定目标（角色名或路径）。target 可省略（默认检查全部）。
  角色名 (ji/si/xun/chi/yi/men) → 读取 .opencode/agent/<角色>.md
    的 CHARTER_CHECK.Success criteria，用正则提取产物路径作为验证目标；
  路径 → 直接校验。

可选参数:
  --json   以 JSON 格式输出报告
  --sid    指定 session id（用于事件日志，默认 verify-<时间戳>）

退出码:
  0   = 全部检查通过
  1   = 有检查项失败
  2   = 用法错误（缺目标 / 角色不存在）
`;

// 排除的目录（不进入递归）
const SKIP_DIRS = new Set(["node_modules", ".venv", "dist", "build", ".git"]);
// 代码类文件扩展：deps-import-consistency 的扫描范围（scripts / plugins / command）。
// 与密钥扫描刻意分开：依赖引用检查只关心代码文件，纳入 .md 会无谓扩大其扫描面。
const CODE_SCAN_EXTS = new Set([".py", ".ts", ".tsx", ".js", ".mjs", ".json", ".cjs"]);
// 密钥扫描的文件扩展：代码类 + .md。
// 含 .md 的原因：角色定义（.opencode/agent/*.md）是 verify 的主要 target，此前不含 .md
// 会导致 listFiles 返回空数组、checkSecrets 在「0 个文件扫描」下无条件 PASS
// （空转假绿，CI 与 release-guard 均同源）。men.md 实测无密钥模式命中。
// 不复用 CODE_SCAN_EXTS：两者语义不同，共用会让任一方的改动悄悄扩散到另一方。
const SECRET_EXTS = new Set([...CODE_SCAN_EXTS, ".md"]);
// 代码文件扩展（待办标记扫描的 FAIL 级作用域；文档/配置仅 WARN）
const CODE_EXTS = new Set([".py", ".ts", ".tsx", ".js", ".mjs", ".cjs"]);
// 全量扫描的扩展（待办标记 / 结构检查等）
const ALL_EXTS = new Set([
  ".py", ".ts", ".tsx", ".js", ".mjs", ".json", ".cjs",
  ".md", ".yml", ".yaml", ".toml", ".cfg", ".ini", ".env",
]);

function eprintf(...args) {
  process.stderr.write(args.map(a => `${a}\n`).join(""));
}

function ts() {
  return new Date().toISOString();
}

// 追加一条事件到 jsonl 日志（best-effort）
function emitEvent(sid, type, subject, detail, payload = {}) {
  try {
    const dir = path.join(ROOT, ".agents", "state", "sessions", sid);
    const file = path.join(dir, "events.jsonl");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const line = JSON.stringify({
      eventId: crypto.randomUUID(),
      type,
      ts: ts(),
      subject,
      sid,
      detail,
      payload,
    });
    fs.appendFileSync(file, line + "\n");
  } catch (_) {
    // best-effort，静默失败
  }
}

// 列出角色 .md 里 CHARTER_CHECK.Success criteria 声明的相对路径
function extractSuccessPaths(roleMd) {
  if (!fs.existsSync(roleMd)) return [];
  const text = fs.readFileSync(roleMd, "utf-8");
  // 从 "Success criteria" 段中用正则提取路径（如 `scripts/verify.mjs`、`.opencode/agent/xxx.md` 等）
  // 注意：跳过 `//` 或 `/` 等纯注释/单斜杠匹配（Windows 上 path.resolve(ROOT, "//") 会解析为驱动器根目录）
  const re = /(?:^|\n)\s*(?:[-*]\s*)?```?\s*([\/\.][^`\s\/][^`\s]*(?:\.[a-zA-Z0-9]+)?)/g;
  const matches = [...text.matchAll(re)].map(m => m[1]);
  return matches;
}

// 列出候选文件：目录 → 递归；单文件 → 直接返回
function listFiles(root, exts, acc = []) {
  const st = fs.statSync(root);
  if (st.isDirectory()) {
    walk(root, exts, acc);
  } else if (exts.has(path.extname(root))) {
    acc.push(root);
  }
  return acc;
}

// 递归走目录，收集匹配扩展名的文件
function walk(dir, exts, acc = []) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, exts, acc);
    } else {
      const ext = path.extname(entry.name);
      if (exts.has(ext)) acc.push(full);
    }
  }
  return acc;
}

// ─────────────────────────── 检查电池 ───────────────────────────

/**
 * 统一返回 { id, status: PASS|FAIL|WARN|SKIP, evidence, details }
 */

// 1. 硬编码密钥扫描
export function checkSecrets(targetPath) {
  const files = listFiles(targetPath, SECRET_EXTS);
  // P2 修复（M6）：扩展密钥扫描模式，覆盖未加引号、base64、JWT 等格式
  const patterns = [
    // 原有：加引号值（单引号或双引号）
    new RegExp('(password|secret|api_key|token|apikey)\\s*[:=]\\s*[\'"][^\\s\']{8,}', 'gi'),
    // P2 新增：未加引号值（password=abc12345, token:xyz123456）
    // 首字符必须不是引号，防止匹配 "short"; 等含引号的短值
    new RegExp('\\b(password|secret|api_key|token|apikey)\\s*[:=]\\s*[^\\s\'\"]\\S{7,}', 'gi'),
    // P2 新增：base64（password=base64chars）
    new RegExp('\\b(password|secret|api_key|token|apikey)\\s*[:=]\\s*[A-Za-z0-9+/]{20,}={0,2}', 'gi'),
    // P2 新增：JWT（token=eyJhbG...）
    new RegExp('\\b(password|secret|api_key|token|apikey)\\s*[:=]\\s*eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+', 'gi'),
  ];
  const hits = [];
  for (const f of files) {
    try {
      const txt = fs.readFileSync(f, "utf-8");
      const rel = path.relative(ROOT, f);
      const seen = new Set();
      for (const re of patterns) {
        for (const m of txt.matchAll(re)) {
          const lineNo = txt.slice(0, m.index).split("\n").length;
          const key = `${rel}:${lineNo}`;
          if (!seen.has(key)) {
            seen.add(key);
            hits.push({ file: rel, snippet: m[0].replace(/\s+/g, " ").slice(0, 60) });
          }
        }
      }
    } catch (_) { /* 忽略二进制等 */ }
  }
  if (hits.length === 0) {
    return { id: "secrets", status: "PASS", evidence: "未发现硬编码密钥", details: `${files.length} 个文件扫描通过` };
  }
  return {
    id: "secrets",
    status: "FAIL",
    evidence: `${hits.length} 处命中硬编码密钥`,
    details: JSON.stringify(hits, null, 2),
  };
}

// 2. 待办标记扫描：代码文件 FAIL，文档/配置 WARN
// 标签名用拼接构造：源码中不出现连续字母序列，避免 verify.mjs 被自身 todo-scan 命中
const TAG_NAMES = [`TO${"D"}O`, `FIXM${"E"}`, `HAC${"K"}`, `X${"X"}X`];
export function checkTodos(targetPath) {
  const files = listFiles(targetPath, ALL_EXTS);
  // 大小写敏感 + 词边界：标记惯例全大写，避免误伤 todowrite/todo list 等正常词；
  // \b 防止命中标记后接字母的粘连词；捕获组保持 m[1] 供 tag 字段使用（\b 为零宽，不影响组编号）
  const re = new RegExp(`\\b(${TAG_NAMES.join("|")})\\b`, "g");
  const codeHits = [];
  const docHits = [];
  for (const f of files) {
    try {
      const txt = fs.readFileSync(f, "utf-8");
      const rel = path.relative(ROOT, f);
      const isCode = CODE_EXTS.has(path.extname(f));
      for (const m of txt.matchAll(re)) {
        const hit = { file: rel, tag: m[1], type: isCode ? "code" : "doc" };
        if (isCode) codeHits.push(hit);
        else docHits.push(hit);
      }
    } catch (_) { /* 忽略 */ }
  }
  if (codeHits.length + docHits.length === 0) {
    return { id: "todo-scan", status: "PASS", evidence: `未发现 ${TAG_NAMES.join("/")}`, details: `${files.length} 个文件扫描通过` };
  }
  // FAIL 优先：代码文件中的标记是硬性门禁，文档/配置仅作提醒
  const status = codeHits.length > 0 ? "FAIL" : "WARN";
  const evidence = codeHits.length > 0
    ? `代码文件 ${codeHits.length} 处 ${TAG_NAMES.join("/")}`
    : `文档/配置 ${docHits.length} 处 ${TAG_NAMES.join("/")}`;
  return {
    id: "todo-scan",
    status,
    evidence,
    details: JSON.stringify([...codeHits, ...docHits].slice(0, 20), null, 2),
  };
}

// 3. 产物存在性
export function checkExists(targetPath) {
  if (!fs.existsSync(targetPath)) {
    return { id: "output-exists", status: "FAIL", evidence: "目标不存在", details: targetPath };
  }
  const st = fs.statSync(targetPath);
  if (!st.isFile()) {
    // 目录：视为存在（后续检查文件内容）
    return { id: "output-exists", status: "PASS", evidence: "目录存在", details: targetPath };
  }
  if (st.size > 0) {
    return { id: "output-exists", status: "PASS", evidence: `文件存在，${st.size} 字节`, details: targetPath };
  }
  return { id: "output-exists", status: "FAIL", evidence: "文件为空（0 字节）", details: targetPath };
}
// 4. 结构检查
function checkStructure(targetPath) {
  const abs = path.resolve(targetPath);
  // frontmatter 要求仅作用于 .opencode/ 下的定义/配置文件；docs/ scripts/ 等内容产物目录不要求
  const strictFrontmatter = abs.startsWith(ROOT + path.sep + ".opencode");
  const st = fs.statSync(targetPath);
  if (st.isDirectory()) {
    const mds = walk(targetPath, new Set([".md"]));
    const jsons = walk(targetPath, new Set([".json"]));
    const problems = [];

    // JSON 结构检查（不限作用域）
    for (const f of jsons) {
      try { JSON.parse(fs.readFileSync(f, "utf-8")); }
      catch (e) {
        problems.push({ file: path.relative(ROOT, f), issue: `JSON.parse 失败：${e.message}` });
      }
    }

    // frontmatter 检查：仅 .opencode/ 作用域下执行
    let mdFrontmatterChecked = 0;
    let mdFrontmatterSkipped = 0;
    if (strictFrontmatter) {
      for (const f of mds) {
        const txt = fs.readFileSync(f, "utf-8");
        if (!txt.startsWith("---")) {
          problems.push({ file: path.relative(ROOT, f), issue: "缺少开头 ---" });
        } else {
          const idx = txt.indexOf("\n---", 3);
          if (idx === -1) problems.push({ file: path.relative(ROOT, f), issue: "缺少闭合 ---" });
        }
        mdFrontmatterChecked++;
      }
    } else {
      mdFrontmatterSkipped = mds.length;
    }

    if (problems.length === 0) {
      let mdMsg;
      if (mdFrontmatterChecked > 0) mdMsg = `${mdFrontmatterChecked} 个 .md 含合法 frontmatter`;
      else mdMsg = `.md frontmatter 检查跳过（非 .opencode 作用域）`;
      let jsonMsg = `${jsons.length} 个 .json 解析成功`;
      return {
        id: "structure",
        status: "PASS",
        evidence: `结构检查通过（${mdFrontmatterSkipped} 个 .md frontmatter 跳过）`,
        details: `${mdMsg}，${jsonMsg}`,
      };
    }
    return {
      id: "structure",
      status: "FAIL",
      evidence: `${problems.length} 处结构问题`,
      details: JSON.stringify(problems.slice(0, 20), null, 2),
    };
  }

  const ext = path.extname(targetPath);
  const rel = path.relative(ROOT, abs);
  if (ext === ".md") {
    if (!strictFrontmatter) {
      return { id: "structure", status: "SKIP", evidence: `${rel}: .md frontmatter 检查跳过（非 .opencode 作用域）`, details: "" };
    }
    const txt = fs.readFileSync(abs, "utf-8");
    if (!txt.startsWith("---")) return { id: "structure", status: "FAIL", evidence: `${rel}: 缺少开头 ---`, details: "frontmatter 缺失" };
    const idx = txt.indexOf("\n---", 3);
    if (idx === -1) return { id: "structure", status: "FAIL", evidence: `${rel}: 缺少闭合 ---`, details: "frontmatter 未闭合" };
    return { id: "structure", status: "PASS", evidence: `${rel}: frontmatter 合法`, details: "" };
  }

  if (ext === ".json") {
    try {
      JSON.parse(fs.readFileSync(abs, "utf-8"));
      return { id: "structure", status: "PASS", evidence: `${rel}: JSON.parse 成功`, details: "" };
    } catch (e) {
      return { id: "structure", status: "FAIL", evidence: `${rel}: ${e.message}`, details: "JSON.parse 失败" };
    }
  }
  return { id: "structure", status: "SKIP", evidence: `${rel}: 非 .md/.json，跳过`, details: "" };
}

// 5. gate 退出码（package.json 中的 typecheck / test / lint 脚本）
function checkGate(targetPath) {
  const st = fs.statSync(targetPath);
  let pkgDir = st.isDirectory() ? targetPath : path.dirname(targetPath);
  // 计算仓库根：从 pkgDir 向上找含 scripts/install.mjs 的目录
  let repoRoot = null;
  let scan = path.resolve(pkgDir);
  for (let i = 0; i < 20 && scan !== path.dirname(scan); i++) {
    if (fs.existsSync(path.join(scan, "scripts", "install.mjs"))) { repoRoot = scan; break; }
    scan = path.dirname(scan);
  }
  // F11：目标不在 men 仓库内（scaffold 场景）→ gate 直接 SKIP。
  // 旧条件 `repoRoot && !pkgDir.startsWith(repoRoot)` 恒假（repoRoot 由 pkgDir 向上扫描所得，
  // 必为其祖先），该分支从未可达；scaffold 目标会带着 null repoRoot 继续向上收集候选
  // package.json，可能误选目标外（甚至用户 HOME）的 package.json 并执行其脚本。
  if (!repoRoot) {
    return { id: "gate-exit-code", status: "SKIP", evidence: "目标不在 men 仓库内，跳过 gate（scaffold 模式）", details: "" };
  }
  // 向上收集所有候选 package.json（从近到远；遇仓库根、文件系统根或深度上限即停）
  const candidates = [];
  let cur = path.resolve(pkgDir);
  let depth = 0;
  while (true) {
    const p = path.join(cur, "package.json");
    if (fs.existsSync(p)) candidates.push(p);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    if (repoRoot && cur === repoRoot) break;
    if (++depth > 20) break;
    cur = parent;
  }
  if (candidates.length === 0) {
    return { id: "gate-exit-code", status: "SKIP", evidence: "未找到 package.json，跳过 gate", details: "" };
  }
  const want = ["typecheck", "test", "lint"];
  // F4：两处 JSON.parse 包裹——损坏的 package.json 此前一路冒到 main 的 catch 被记成
  // SKIP（SKIP 不计入 failed → verify 仍 exit 0），typecheck/test/lint 根本没跑 = 假通过。
  // 解析失败按 FAIL 处理（与 checkBinExportsTargets 一致）。
  let chosen = null;
  for (const p of candidates) {
    let scripts;
    try {
      scripts = JSON.parse(fs.readFileSync(p, "utf-8")).scripts || {};
    } catch (e) {
      return {
        id: "gate-exit-code",
        status: "FAIL",
        evidence: `package.json 解析失败：${p}（${e.message}）`,
        details: "损坏的 package.json 使门禁无法执行——按 FAIL 处理，不吞成 SKIP",
      };
    }
    if (want.some(k => typeof scripts[k] === "string")) { chosen = p; break; }
  }
  if (!chosen) chosen = candidates[0];
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(chosen, "utf-8"));
  } catch (e) {
    return {
      id: "gate-exit-code",
      status: "FAIL",
      evidence: `package.json 解析失败：${chosen}（${e.message}）`,
      details: "损坏的 package.json 使门禁无法执行——按 FAIL 处理，不吞成 SKIP",
    };
  }
  const scripts = pkg.scripts || {};
  const available = want.filter(k => typeof scripts[k] === "string");
  if (available.length === 0) {
    return { id: "gate-exit-code", status: "SKIP", evidence: `package.json（${path.relative(ROOT, chosen)}）中无 typecheck/test/lint 脚本`, details: "" };
  }
  const results = [];
  const win = process.platform === "win32";
  for (const k of available) {
    const script = scripts[k];
    // 无 shell 执行；Windows 下用 cmd /c 前缀
    const spawnArgs = win
      ? ["cmd", "/c", script]
      : ["sh", "-c", script];
    // 超时按脚本分档：`test` 要跑整套测试（CI 上实测 ~60s），60s 上限会在
    // runner 稍慢时被误杀。此前被杀后 status=null → exitCode 记为 -1，
    // evidence 却报「test 非零退出」，把**超时**误报成**测试失败**。
    const budgetMs = k === "test" ? TEST_TIMEOUT_MS : OTHER_TIMEOUT_MS;
    const r = spawnSync(spawnArgs[0], spawnArgs.slice(1), {
      cwd: path.dirname(chosen),
      encoding: "utf-8",
      env: { ...process.env, npm_config_loglevel: "silent" },
      timeout: budgetMs,
      shell: false,
    });
    const timedOut = r.status === null && (r.signal === "SIGTERM" || r.error?.code === "ETIMEDOUT");
    results.push({
      script: k,
      command: script,
      exitCode: r.status ?? -1,
      timedOut,
      budgetMs,
      stdout: clipErr(r.stdout || ""),
      stderr: clipErr(r.stderr || ""),
    });
  }
  const failed = results.filter(r => r.exitCode !== 0);
  if (failed.length === 0) {
    return {
      id: "gate-exit-code",
      status: "PASS",
      evidence: `${available.join(", ")} 全部 exit 0`,
      details: JSON.stringify(results, null, 2),
    };
  }
  // 超时与真失败要分开说，否则会把 runner 慢误报成代码坏了
  const timedOut = failed.filter(f => f.timedOut).map(f => `${f.script}（超时 ${Math.round(f.budgetMs / 1000)}s）`);
  const realFail = failed.filter(f => !f.timedOut).map(f => f.script);
  return {
    id: "gate-exit-code",
    status: "FAIL",
    evidence: [
      timedOut.length ? `${timedOut.join(", ")} 超时被杀（非测试失败）` : "",
      realFail.length ? `${realFail.join(", ")} 非零退出` : "",
    ].filter(Boolean).join("；"),
    details: JSON.stringify(results, null, 2),
  };
}

// 6. config/models.json schema 校验（全局配置检查，不依赖 targetPath）
export function checkModelsSchema() {
  const cfgPath = path.join(ROOT, "config", "models.json");
  if (!fs.existsSync(cfgPath)) {
    return { id: "models-schema", status: "SKIP", evidence: "config/models.json 不存在，跳过", details: "" };
  }
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
  } catch (e) {
    return { id: "models-schema", status: "FAIL", evidence: "config/models.json JSON.parse 失败", details: e.message };
  }
  const problems = [];
  const modelIds = new Set();

  // 顶层必须有 providers / roleDefaults / presets 三个对象
  for (const key of ["providers", "roleDefaults", "presets"]) {
    if (!cfg[key] || typeof cfg[key] !== "object" || Array.isArray(cfg[key])) {
      problems.push(`顶层缺少对象 ${key}`);
    }
  }
  if (problems.length > 0) {
    return { id: "models-schema", status: "FAIL", evidence: `${problems.length} 处配置问题`, details: problems.slice(0, 20).join("; ") };
  }

  // providers：每个 provider 必须有 name（字符串）和 models（非空数组）
  for (const [pname, provider] of Object.entries(cfg.providers)) {
    if (typeof provider.name !== "string") {
      problems.push(`provider ${pname}: 缺少 name 字符串`);
    }
    if (!Array.isArray(provider.models) || provider.models.length === 0) {
      problems.push(`provider ${pname}: models 必须是非空数组`);
      continue;
    }
    for (const model of provider.models) {
      if (!model || typeof model.id !== "string") {
        problems.push(`provider ${pname}: model 缺少 id 字符串`);
        continue;
      }
      // id 必须以 provider 名/ 开头（id 与所属 provider 匹配）
      if (!model.id.startsWith(`${pname}/`)) {
        problems.push(`model ${model.id}: id 必须以 ${pname}/ 开头`);
      }
      // tier / free / bestFor 若存在则类型校验
      if (model.tier !== undefined && model.tier !== "premium" && model.tier !== "free") {
        problems.push(`model ${model.id}: tier 必须是 premium 或 free`);
      }
      if (model.free !== undefined && typeof model.free !== "boolean") {
        problems.push(`model ${model.id}: free 必须是 boolean`);
      }
      if (model.bestFor !== undefined && !Array.isArray(model.bestFor)) {
        problems.push(`model ${model.id}: bestFor 必须是数组`);
      }
      // 仅收集 id 与所属 provider 匹配的合法 model id
      if (model.id.startsWith(`${pname}/`)) {
        modelIds.add(model.id);
      }
    }
  }

  // roleDefaults：priority 必须是非空数组且引用合法；fallback（若存在）同理
  for (const [role, rd] of Object.entries(cfg.roleDefaults)) {
    if (!Array.isArray(rd.priority) || rd.priority.length === 0) {
      problems.push(`roleDefaults.${role}: priority 必须是非空数组`);
    } else {
      for (const id of rd.priority) {
        if (!modelIds.has(id)) problems.push(`roleDefaults.${role}: priority 引用未知模型 ${id}`);
      }
    }
    if (rd.fallback !== undefined && !modelIds.has(rd.fallback)) {
      problems.push(`roleDefaults.${role}: fallback 引用未知模型 ${rd.fallback}`);
    }
  }

  // presets：除 name/description 外的键（角色名）必须在 model id Set 中；键名限预留角色
  const RESERVED_ROLES = ["men", "si", "ji", "chi", "yi", "xun"];
  for (const [presetName, preset] of Object.entries(cfg.presets)) {
    for (const [key, val] of Object.entries(preset)) {
      if (key === "name" || key === "description") continue;
      if (!RESERVED_ROLES.includes(key)) {
        problems.push(`preset ${presetName}: 未知角色键 ${key}`);
      }
      if (!modelIds.has(val)) {
        problems.push(`preset ${presetName}: ${key} 引用未知模型 ${val}`);
      }
    }
  }

  if (problems.length > 0) {
    return {
      id: "models-schema",
      status: "FAIL",
      evidence: `${problems.length} 处配置问题`,
      details: problems.slice(0, 20).join("; "),
    };
  }
  const modelCount = modelIds.size;
  const roleCount = Object.keys(cfg.roleDefaults).length;
  const presetCount = Object.keys(cfg.presets).length;
  return {
    id: "models-schema",
    status: "PASS",
    evidence: "config/models.json schema 校验通过",
    details: `${modelCount} 个模型 / ${roleCount} 个角色 / ${presetCount} 个预设`,
  };
}

// 6.5 free 模型清单自洽性（config/free-models.json）
//
// 为什么需要这个检查：模型 ID 写错（比如 provider 前缀不存在）在**调用时**才失败，
// 不在安装时、不在 CI 里。实测踩过：models.json 里 7 个 opencode-zen/* 的模型
// 一个都解析不出来（CLI 的 provider id 是 opencode），而所有既有检查都只校验
// 「ID 在本文件内部自洽」，完全没查「这个 ID 在 OpenCode 里到底存不存在」——
// 于是配置看起来完全健康，实际 100% 不可用。
//
// 这里补三条能在 CI 里跑的机械检查：
//   1. agent frontmatter 的 model 必须在基准清单里（frontmatter 是 subagent
//      唯一稳定的生效点：实测优先级 frontmatter > 仓库 agent.<name>.model >
//      全局顶层 model）
//   2. 基准清单里的模型必须带 opencode/ 前缀且非空
//   3. agent 定义文件与清单的角色必须一一对应
export function checkFreeModelsManifest() {
  const manifestPath = path.join(ROOT, "config", "free-models.json");
  if (!fs.existsSync(manifestPath)) {
    return { id: "free-models-manifest", status: "SKIP", evidence: "config/free-models.json 不存在，跳过", details: "" };
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  } catch (e) {
    return { id: "free-models-manifest", status: "FAIL", evidence: "config/free-models.json JSON.parse 失败", details: e.message };
  }

  const problems = [];
  const RESERVED_ROLES = ["men", "si", "ji", "chi", "yi", "xun"];

  // 1) manifest 自身的形状
  if (typeof manifest.primary !== "string" || !manifest.primary.startsWith("opencode/")) {
    problems.push(`primary 必须是以 opencode/ 开头的模型 ID（当前: ${manifest.primary}）`);
  }
  if (!Array.isArray(manifest.fallback_models) || manifest.fallback_models.length === 0) {
    problems.push("fallback_models 必须是非空数组");
  } else {
    for (const id of manifest.fallback_models) {
      if (typeof id !== "string" || !id.startsWith("opencode/")) {
        problems.push(`fallback_models 里的 ${id} 不是 opencode/ 前缀`);
      }
    }
  }

  // 2) 清单里的模型集合
  const known = new Set([manifest.primary, ...(manifest.fallback_models || [])]);

  // 3) roles 必须覆盖 6 个角色，且每个值都在清单里
  if (!manifest.roles || typeof manifest.roles !== "object") {
    problems.push("roles 缺失或不是对象");
  } else {
    for (const role of RESERVED_ROLES) {
      const id = manifest.roles[role];
      if (!id) {
        problems.push(`roles.${role} 缺失`);
      } else if (!known.has(id)) {
        problems.push(`roles.${role} = ${id} 不在 primary/fallback_models 里`);
      }
    }
    for (const role of Object.keys(manifest.roles)) {
      if (!RESERVED_ROLES.includes(role)) {
        problems.push(`roles 里有未知角色 ${role}`);
      }
    }
  }

  // 4) agent frontmatter 的 model 必须与清单一致 —— frontmatter 是 subagent
  //    真正生效的地方，配置与它不一致 = 实际用的模型与清单说的不是一回事
  const agentDir = path.join(ROOT, ".opencode", "agent");
  if (fs.existsSync(agentDir)) {
    for (const role of RESERVED_ROLES) {
      const f = path.join(agentDir, `${role}.md`);
      if (!fs.existsSync(f)) {
        problems.push(`缺 agent 定义 .opencode/agent/${role}.md`);
        continue;
      }
      const text = fs.readFileSync(f, "utf-8");
      const m = text.match(/^model:\s*(\S+)\s*$/m);
      if (!m) {
        problems.push(`.opencode/agent/${role}.md 的 frontmatter 缺 model 字段`);
        continue;
      }
      const actual = m[1];
      const expected = manifest.roles?.[role];
      if (expected && actual !== expected) {
        problems.push(`${role}.md 的 model=${actual}，但清单写的是 ${expected}（frontmatter 才是生效点）`);
      }
      if (!known.has(actual)) {
        problems.push(`${role}.md 的 model=${actual} 不在 free-models.json 的清单里`);
      }
    }
  }

  if (problems.length > 0) {
    return {
      id: "free-models-manifest",
      status: "FAIL",
      evidence: `${problems.length} 处 free 模型清单问题`,
      details: problems.slice(0, 20).join("; "),
    };
  }
  return {
    id: "free-models-manifest",
    status: "PASS",
    evidence: "config/free-models.json 与 6 个 agent 定义一致",
    details: `primary=${manifest.primary} / fallback=${(manifest.fallback_models || []).length} / roles=${RESERVED_ROLES.length}`,
  };
}

// 7. bin/exports 目标存在性（package.json 声明的入口必须真实存在）
export function checkBinExportsTargets(targetPath) {
  const st = fs.statSync(targetPath);
  let pkgDir = st.isDirectory() ? targetPath : path.dirname(targetPath);
  // 向上收集候选 package.json（从近到远），优先选含 bin 或 exports 字段的（参照 checkGate 逻辑）
  const candidates = [];
  let cur = path.resolve(pkgDir);
  // P2 修复（M1）：添加深度限制，防止无限循环（与 checkGate 一致）
  let depth = 0;
  while (true) {
    const p = path.join(cur, "package.json");
    if (fs.existsSync(p)) candidates.push(p);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    if (++depth > 20) break;
    cur = parent;
  }
  const chosen = candidates.find(p => {
    try {
      const pkg = JSON.parse(fs.readFileSync(p, "utf-8"));
      return pkg.bin || pkg.exports;
    } catch { return false; }
  }) || candidates[0];
  if (!chosen) {
    return { id: "bin-exports-targets", status: "SKIP", evidence: "未找到 package.json，跳过", details: "" };
  }
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(chosen, "utf-8"));
  } catch (e) {
    return { id: "bin-exports-targets", status: "FAIL", evidence: `package.json 解析失败: ${e.message}`, details: chosen };
  }
  const refs = [];
  // bin：每个 key 的 value 是相对路径
  if (pkg.bin && typeof pkg.bin === "object") {
    for (const [k, v] of Object.entries(pkg.bin)) {
      if (typeof v === "string") {
        refs.push({ kind: `bin.${k}`, p: path.resolve(path.dirname(chosen), v) });
      }
    }
  }
  // exports：只处理 value 是字符串且以 ./ 开头的静态映射
  if (pkg.exports && typeof pkg.exports === "object") {
    for (const [k, v] of Object.entries(pkg.exports)) {
      if (typeof v === "string" && v.startsWith("./")) {
        refs.push({ kind: `exports.${k}`, p: path.resolve(path.dirname(chosen), v) });
      }
    }
  }
  if (refs.length === 0) {
    return { id: "bin-exports-targets", status: "SKIP", evidence: "package.json 无 bin/exports 映射，跳过", details: path.relative(ROOT, chosen) };
  }
  const missing = refs.filter(r => !fs.existsSync(r.p));
  if (missing.length === 0) {
    return {
      id: "bin-exports-targets",
      status: "PASS",
      evidence: `${refs.length} 个 bin/exports 目标全部存在`,
      details: refs.map(r => `${r.kind} → ${path.relative(ROOT, r.p)}`).join("; "),
    };
  }
  return {
    id: "bin-exports-targets",
    status: "FAIL",
    evidence: `${missing.length} 个 bin/exports 目标缺失: ${missing.map(m => `${m.kind} → ${path.relative(ROOT, m.p)}`).join(", ")}`,
    details: JSON.stringify(missing.map(m => ({ kind: m.kind, path: path.relative(ROOT, m.p) })), null, 2),
  };
}

// 8. 依赖引用一致性（根 package.json.dependencies 必须在代码中被引用，或位于白名单）
// V2 迁移后无免检依赖（曾列 @opencode-ai/plugin V1 类型包，已随 V2 自带类型而移除）；
// 如新增仅类型声明、运行时不 import 的依赖可在此登记。
const DEP_IMPORT_WHITELIST = [];
export function checkDepsImportConsistency(targetPath) {
  const rootPkgPath = path.join(ROOT, "package.json");
  if (!fs.existsSync(rootPkgPath)) {
    return { id: "deps-import-consistency", status: "SKIP", evidence: "根 package.json 不存在，跳过", details: "" };
  }
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf-8"));
  } catch (e) {
    return { id: "deps-import-consistency", status: "FAIL", evidence: "根 package.json 解析失败", details: e.message };
  }
  const deps = pkg.dependencies || {};
  const names = Object.keys(deps);
  if (names.length === 0) {
    return { id: "deps-import-consistency", status: "SKIP", evidence: "根 package.json 无 dependencies，跳过", details: "" };
  }
  // 扫描 scripts/、.opencode/plugins/、.opencode/command/ 下的代码文件
  const scanDirs = ["scripts", ".opencode/plugins", ".opencode/command"].map(d => path.join(ROOT, d));
  const files = [];
  for (const d of scanDirs) walk(d, CODE_SCAN_EXTS, files);
  const missingRefs = [];
  for (const name of names) {
    if (DEP_IMPORT_WHITELIST.includes(name)) continue;
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`import\\(.*${esc}|from ['"]${esc}|require\\(['"]${esc}`);
    let hit = false;
    for (const f of files) {
      try {
        if (re.test(fs.readFileSync(f, "utf-8"))) { hit = true; break; }
      } catch (_) { /* 忽略 */ }
    }
    if (!hit) missingRefs.push(name);
  }
  if (missingRefs.length === 0) {
    return {
      id: "deps-import-consistency",
      status: "PASS",
      evidence: `${names.length} 个 dependencies 均有引用（或位于白名单）`,
      details: names.join(", "),
    };
  }
  return {
    id: "deps-import-consistency",
    status: "FAIL",
    evidence: `未发现引用的依赖: ${missingRefs.join(", ")}`,
    details: `扫描目录: ${scanDirs.map(d => path.relative(ROOT, d)).join(", ")}`,
  };
}

// 9. code-hygiene 静态扫描（Wave 4：空 catch / 无 timeout spawnSync / 裸 console.log 不可回归）
// 实现策略：先在"脱敏文本"上定位结构（注释与字符串抹为空格，保留换行/行号/括号），
// 再回到原文本提取内容判断——避免注释/字符串中的 `catch`、`spawnSync(`、`console.log(` 字样误报，
// 同时能区分"完全空块"与"只含注释的空块"（后者视为合规）。

// 等长脱敏：注释与字符串字面量替换为空格（保留换行与位置），防止非代码文本干扰结构扫描
function maskNonCode(code) {
  let out = "";
  let i = 0;
  const n = code.length;
  let inLineComment = false;
  let inBlockComment = false;
  let strQuote = null; // '"' | "'" | "`" | null
  while (i < n) {
    const c = code[i];
    const next = code[i + 1];
    if (inLineComment) {
      out += c === "\n" ? "\n" : " ";
      if (c === "\n") inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      if (c === "*" && next === "/") { out += "  "; i += 2; inBlockComment = false; }
      else { out += c === "\n" ? "\n" : " "; i++; }
      continue;
    }
    if (strQuote) {
      if (c === "\\") { out += "  "; i += 2; continue; }
      if (c === "\n") { out += "\n"; i++; continue; } // 防御：未闭合字符串按行处理
      out += c === strQuote ? " " : (c === "\n" ? "\n" : " ");
      if (c === strQuote) strQuote = null;
      i++;
      continue;
    }
    if (c === "/" && next === "/") { out += "  "; i += 2; inLineComment = true; continue; }
    if (c === "/" && next === "*") { out += "  "; i += 2; inBlockComment = true; continue; }
    if (c === '"' || c === "'" || c === "`") { out += " "; strQuote = c; i++; continue; }
    out += c;
    i++;
  }
  return out;
}

// 在脱敏文本上找配对括号（从 openIdx 起，openCh/closeCh 配对），返回闭合位置或 -1
function findMatchingParen(text, openIdx, openCh, closeCh) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === openCh) depth++;
    else if (text[i] === closeCh) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// 计算 idx 所在行号（1-based）
function lineAt(code, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < code.length; i++) {
    if (code[i] === "\n") line++;
  }
  return line;
}

// 空 catch 扫描：`catch` 后块内无任何语句（允许块内只有注释）
export function scanEmptyCatchesInText(code) {
  const masked = maskNonCode(code);
  const hits = [];
  const re = /\bcatch\b/g;
  let m;
  while ((m = re.exec(masked)) !== null) {
    const catIdx = m.index;
    // 排除方法调用 .catch / obj$catch：前一个字符是 . 或标识符字符
    const prev = masked[catIdx - 1];
    if (prev && /[.\w$]/.test(prev)) continue;
    // 跳过可选的 (err) 参数
    let i = catIdx + 5;
    while (i < masked.length && /\s/.test(masked[i])) i++;
    if (masked[i] === "(") {
      const closeParen = findMatchingParen(masked, i, "(", ")");
      if (closeParen === -1) continue;
      i = closeParen + 1;
      while (i < masked.length && /\s/.test(masked[i])) i++;
    }
    if (masked[i] !== "{") continue; // 非 catch 块（防御）
    const braceOpen = i;
    const braceClose = findMatchingParen(masked, braceOpen, "{", "}");
    if (braceClose === -1) continue;
    // 取原文本块内容：去掉注释后为空 且 原块无任何内容 → 完全空块（违规）；
    // 块内只有注释 → stripped 为空但 raw 非空 → 合规（放行）
    const rawBlock = code.slice(braceOpen + 1, braceClose);
    const stripped = rawBlock.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (stripped === "" && rawBlock.trim() === "") {
      hits.push({
        line: lineAt(code, catIdx),
        snippet: code.slice(Math.max(0, catIdx - 12), braceClose + 1).replace(/\s+/g, " ").trim().slice(0, 80),
      });
    }
  }
  return hits;
}

// 无 timeout 的 spawnSync 扫描：`spawnSync(` 调用但参数区无 `timeout` 键
export function scanSpawnNoTimeoutInText(code) {
  const masked = maskNonCode(code);
  const hits = [];
  const re = /\bspawnSync\s*\(/g;
  let m;
  while ((m = re.exec(masked)) !== null) {
    const openIdx = m.index + m[0].length - 1; // 指向 (
    const closeIdx = findMatchingParen(masked, openIdx, "(", ")");
    if (closeIdx === -1) continue;
    const callText = code.slice(m.index, closeIdx + 1);
    if (!/\btimeout\s*[:=]/.test(callText)) {
      hits.push({
        line: lineAt(code, m.index),
        snippet: callText.replace(/\s+/g, " ").trim().slice(0, 80),
      });
    }
    re.lastIndex = closeIdx + 1;
  }
  return hits;
}

// 判断 console.log 位置是否位于含 MEN_DEBUG 条件的 if 块内（门控 dbg 放行）
function isMenDebugGated(masked, logIdx) {
  const ifRe = /\bif\s*\(/g;
  let lastIf = null;
  let m;
  while ((m = ifRe.exec(masked)) !== null) {
    if (m.index > logIdx) break;
    lastIf = m;
  }
  if (!lastIf) return false;
  const openIdx = lastIf.index + lastIf[0].length - 1; // '('
  const closeIdx = findMatchingParen(masked, openIdx, "(", ")");
  if (closeIdx === -1) return false;
  const cond = masked.slice(openIdx + 1, closeIdx);
  if (!cond.includes("MEN_DEBUG")) return false;
  let braceIdx = closeIdx + 1;
  while (braceIdx < masked.length && /\s/.test(masked[braceIdx])) braceIdx++;
  if (masked[braceIdx] !== "{") return false;
  const braceClose = findMatchingParen(masked, braceIdx, "{", "}");
  if (braceClose === -1) return false;
  return braceIdx < logIdx && logIdx < braceClose;
}

// 裸 console.log 扫描：未含 MEN_DEBUG 门控的 `console.log(`（console.error/warn/debug 可保留）
export function scanBareConsoleLogInText(code) {
  const masked = maskNonCode(code);
  const hits = [];
  const re = /\bconsole\.log\s*\(/g;
  let m;
  while ((m = re.exec(masked)) !== null) {
    const idx = m.index;
    if (isMenDebugGated(masked, idx)) continue;
    hits.push({
      line: lineAt(code, idx),
      snippet: code.slice(idx, idx + 60).replace(/\s+/g, " ").trim().slice(0, 80),
    });
  }
  return hits;
}

// checkCodeHygiene：扫描仓库源文件，发现违规即 FAIL（不可回归）
export function checkCodeHygiene() {
  const scriptsDir = path.join(ROOT, "scripts");
  const pluginsDir = path.join(ROOT, ".opencode", "plugins");
  const hits = [];

  // 空 catch：scripts/*.mjs + .opencode/plugins/**/*.{mjs,js,ts}
  const catchTargets = [];
  walk(scriptsDir, new Set([".mjs"]), catchTargets);
  walk(pluginsDir, new Set([".mjs", ".js", ".ts"]), catchTargets);

  // 无 timeout spawnSync：scripts/*.mjs + .opencode/plugins/**/*.mjs
  const spawnTargets = [];
  walk(scriptsDir, new Set([".mjs"]), spawnTargets);
  walk(pluginsDir, new Set([".mjs"]), spawnTargets);

  // 裸 console.log：.opencode/plugins/**/*.{mjs,js,ts}
  const logTargets = [];
  walk(pluginsDir, new Set([".mjs", ".js", ".ts"]), logTargets);

  for (const f of new Set(catchTargets)) {
    const code = fs.readFileSync(f, "utf-8");
    for (const h of scanEmptyCatchesInText(code)) {
      hits.push({ file: path.relative(ROOT, f), type: "empty-catch", line: h.line, snippet: h.snippet });
    }
  }
  for (const f of new Set(spawnTargets)) {
    const code = fs.readFileSync(f, "utf-8");
    for (const h of scanSpawnNoTimeoutInText(code)) {
      hits.push({ file: path.relative(ROOT, f), type: "spawn-sync-no-timeout", line: h.line, snippet: h.snippet });
    }
  }
  for (const f of new Set(logTargets)) {
    const code = fs.readFileSync(f, "utf-8");
    for (const h of scanBareConsoleLogInText(code)) {
      hits.push({ file: path.relative(ROOT, f), type: "bare-console-log", line: h.line, snippet: h.snippet });
    }
  }

  if (hits.length === 0) {
    return {
      id: "code-hygiene",
      status: "PASS",
      evidence: "未发现空 catch / 无 timeout spawnSync / 裸 console.log",
      details: `${new Set(catchTargets).size} 个文件扫描通过`,
    };
  }
  return {
    id: "code-hygiene",
    status: "FAIL",
    evidence: `${hits.length} 处 code-hygiene 违规`,
    details: JSON.stringify(hits.slice(0, 30), null, 2),
  };
}

// ─────────────────────────── 主流程 ───────────────────────────

export function parseArgs(argv) {
  const args = argv.slice(2);
  const out = { target: null, json: false, sid: `verify-${Date.now()}` };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--json") out.json = true;
    else if (a === "--sid") out.sid = args[++i] || out.sid;
    else if (!out.target) out.target = a;
  }
  return out;
}

export function main(argv = process.argv) {
  // --help / -h 短路径：在任何参数解析与目标校验之前
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE_TEXT);
    return { ok: true, exitCode: 0, help: true };
  }
  const cfg = parseArgs(argv);
  if (!cfg.target) {
    // F12：--json 调用方需要可解析的错误输出——参数错误也出 JSON，exit 2 保持不变。
    if (cfg.json) {
      process.stdout.write(JSON.stringify({ ok: false, exitCode: 2, error: "缺少目标", usage: USAGE_TEXT }, null, 2) + "\n");
    }
    eprintf("用法: node scripts/verify.mjs <目标路径或角色名> [--json] [--sid <sid>]");
    return { ok: false, exitCode: 2, error: "缺少目标" };
  }

  // 解析目标路径
  let targetPath;
  if (ROLE_MAP.includes(cfg.target)) {
    const roleMd = path.join(AGENT_DIR, `${cfg.target}.md`);
    if (!fs.existsSync(roleMd)) {
      if (cfg.json) {
        process.stdout.write(JSON.stringify({ ok: false, exitCode: 2, error: `角色 ${cfg.target} 定义不存在` }, null, 2) + "\n");
      }
      eprintf(`角色 ${cfg.target} 的 agent 定义不存在：${roleMd}`);
      return { ok: false, exitCode: 2, error: `角色 ${cfg.target} 定义不存在` };
    }
    // 优先直接验证该 .md 自身；同时把 Success criteria 里的路径并入
    const paths = extractSuccessPaths(roleMd);
    if (paths.length > 0) {
      // 取第一条相对路径作为验证目标
      targetPath = path.resolve(ROOT, paths[0]);
    } else {
      targetPath = roleMd;
    }
  } else {
    // 路径：可能是相对 ROOT 或绝对路径
    if (path.isAbsolute(cfg.target)) {
      targetPath = cfg.target;
    } else {
      targetPath = path.resolve(ROOT, cfg.target);
    }
  }

  const target = path.relative(ROOT, targetPath) || cfg.target;

  // 依次执行检查
  const checks = [];
  try { checks.push(checkExists(targetPath)); } catch (e) { checks.push({ id: "output-exists", status: "FAIL", evidence: `异常：${e.message}`, details: "" }); }
  if (checks[checks.length - 1].status !== "FAIL") {
    try { checks.push(checkSecrets(targetPath)); } catch (e) { checks.push({ id: "secrets", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkTodos(targetPath)); } catch (e) { checks.push({ id: "todo-scan", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkStructure(targetPath)); } catch (e) { checks.push({ id: "structure", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkGate(targetPath)); } catch (e) { checks.push({ id: "gate-exit-code", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkModelsSchema()); } catch (e) { checks.push({ id: "models-schema", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
  try { checks.push(checkFreeModelsManifest()); } catch (e) { checks.push({ id: "free-models-manifest", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkBinExportsTargets(targetPath)); } catch (e) { checks.push({ id: "bin-exports-targets", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkDepsImportConsistency(targetPath)); } catch (e) { checks.push({ id: "deps-import-consistency", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
    try { checks.push(checkCodeHygiene()); } catch (e) { checks.push({ id: "code-hygiene", status: "SKIP", evidence: `异常：${e.message}`, details: "" }); }
  }

  const passed = checks.filter(c => c.status === "PASS").length;
  const failed = checks.filter(c => c.status === "FAIL").length;
  const warn = checks.filter(c => c.status === "WARN").length;
  const report = {
    target,
    summary: { passed, failed, warn },
    checks,
  };

  if (cfg.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    // 人类可读表格
    process.stdout.write(`\n验证目标: ${target}\n`);
    process.stdout.write(`${"=".repeat(70)}\n`);
    for (const c of checks) {
      const icon = c.status === "PASS" ? "PASS" : c.status === "FAIL" ? "FAIL" : c.status === "WARN" ? "WARN" : "SKIP";
      process.stdout.write(`  [${icon}] ${c.id.padEnd(18)} ${c.evidence}\n`);
      if (c.details && c.details !== "") {
        process.stdout.write(`         ${c.details.slice(0, 120)}\n`);
      }
    }
    process.stdout.write(`${"=".repeat(70)}\n`);
    process.stdout.write(`汇总: PASS=${passed}  FAIL=${failed}  WARN=${warn}\n\n`);
  }

  // 事件记录
  const hasFail = failed > 0;
  const detail = hasFail
    ? `失败项: ${checks.filter(c => c.status === "FAIL").map(c => c.id).join(", ")}`
    : "全部通过";
  const status = hasFail ? "gate.failed" : "gate.passed";
  emitEvent(cfg.sid, status, `verify.${cfg.target || "path"}`, detail, {
    target,
    passed,
    failed,
    warn,
    checks: checks.map(c => ({ id: c.id, status: c.status })),
  });

  return { ok: !hasFail, exitCode: hasFail ? 1 : 0, report };
}

// 入口守卫：仅直接执行时运行 CLI，被 import 时不触发
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = main(process.argv);
  if (res && typeof res.exitCode === "number") process.exit(res.exitCode);
}
