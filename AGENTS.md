# AGENTS.md — Men Agent 团队

> **会话约定**：开始任何工作前，先读根目录 `LESSONS.md`（本仓库从真实失误沉淀的「教训→规则」清单）并遵循其中所有规则；遇到新失误按其 §维护 追加。依据：Anthropic Claude Code memory/best practices + 社区 lessons.md 惯例。

> **仓库用途**：OpenCode Agent 团队配置（6 个角色定义）+ 纯 Node 脚本 + OpenCode 插件。运行时全部靠 `.opencode/` 配置。

## 项目状态

v0.6.2（M0–M7 完成）。npm 包 `@cgartlab/men` 已发布（`npx @cgartlab/men` 一行安装）。GitHub 私有仓库 `cgartlab/men`，MIT 许可证。

# Argus Design Review 集成（Optional）

- **协议版本**：`men-api-version: 1`（集成说明见 `docs/integrations/argus.md`）。
- **状态**：集成已完成（`.argus.yml` 存于 `2026-08-31` commit，`design-review.yml` 已升级）。
- **形态**：Cloud-only（云端 GitHub Actions workflow `design-review.yml`），不在本地 chi judge 链路中。
- **License**：本项目（men）使用 MIT。但我们依赖 `cgartlab/argus`，其 License 为 **BSL 1.1**（Business Source License 1.1，5 年后转 Apache 2.0），仅限内部使用。集成时请在 `docs/integrations/argus.md §5` 阅读完整 License 警告，避免商业用途合规风险。
- **集成入口**：push 一个 PR → GitHub Actions `design-review.yml` 会自动触发 `cgartlab/argus/.github/actions/argus-review`（Composite Action），评审结果会写入 PR 评论（四段模板映射见 `docs/integrations/argus.md §2`）。
- **调试/本地**：若想在本地复现，参考 `docs/integrations/argus.md §4`（需配置 OpenCode API key + GitHub App token 伪造环境）。
- **风险**：若未来对外发布 `@cgartlab/men` 或在商业产品中使用 argus 评审结果，请自行评估 BSL 1.1 合规风险或推动 `cgartlab/argus` License 变更。

> **一句话**：Argus 是云端独立前端设计评审官，结果映射到 men 的汇总报告模板；内部使用、license 见警告。

## 关键文件

| 路径 | 用途 |
|------|------|
| `opencode.json` | OpenCode 根配置：`default_agent: "men"`，加载 `AGENTS.md`，**不含 MCP**（CC Switch 统一管理） |
| `~/.config/opencode/men.jsonc` | 全局 Agent 模型配置（用户级，preset 切换 + 逐 Agent 覆盖） |
| `.opencode/agent/*.md` | **6 个 agent 定义（唯一源代码）**。每次编辑必须先 read 再 edit |
| `.opencode/skills/*/SKILL.md` | 16 个技能包（ji×4/si×2/xun×3/chi×2/yi×2/men×2 + 跨角色 hermes-bot-mode） |
| `.opencode/command/*.md` | 自定义命令：`ultrawork` / `verify` / `hyperplan` / `gh-issue`（本地意图 → issue → 云端执行） |
| `gh-flow/` | 半自动化 GitHub 工作流模板：`AGENTS.gh-flow.md`（云端执行 agent 约束）+ `opencode.gh-flow.json`；由 `.github/workflows/agent-run.yml` 触发 |
| `.opencode/plugins/men-verify.ts` | 产物机械验证自动插件（write/edit 后自动跑 verify.mjs） |
| `.opencode/plugins/men-learn.ts` | 自动学习插件（任务完成后提取经验写入 knowledge/） |
| `.opencode/plugins/men-sidebar/` | TUI 侧边栏插件；V2 自动发现（`index.js`+`tui.js`，无需 `tui.json`），`@opentui/*` 为运行时依赖 |
| `scripts/*.mjs` | 验证/门禁/审计/学习/发布脚本，纯 Node 零依赖 |
| `config/models.json` | 模型知识基（providers/roleDefaults/presets），`setup.mjs` 数据源；`config/men.schema.json` 为 men.jsonc schema |
| `config/free-models.json` | **免费模型单一事实源**：primary + fallback 队列 + 6 角色映射 + 被否决模型及原因；只收实测可调用的模型 |
| `knowledge/` | 团队知识库（patterns/decisions）；`errors/` 在根目录 |
| `.opencode/package.json` | `@opencode/plugin` + `@opentui/*` 本地依赖 |

## Agent 团队拓扑

```
用户 → men(门, orchestrator) → si(思, planner/knowledge)
                                ji(记, engineer)
                                chi(持, investor + judge)
                                yi(艺, designer)
                                xun(寻, researcher)
```

- **men** 是 `primary`（用户唯一对话角色），其余 5 个均为 `subagent`
- **chi** 兼任独立 judge（fresh context spawn，机械验证）
- 所有 agent 共享全员红线（见各定义底部），路由/合并/事件/交互规范见 `.opencode/agent/men.md`

## 全员红线

> 七条红线的完整定义见 `docs/guide/quickstart.md`「九、红线提醒」。6 个 agent 定义底部统一引用本段落，逐字一致。

## 编辑 agent 定义规则

1. **先 read 再 edit** — OpenCode edit 要求此前已读取过文件
2. **YAML frontmatter 必须保留**：`description`, `mode`, `model`
3. **`CHARTER_CHECK` 字段**：每个 agent 必须有（Clarification level / Task domain / Must NOT do / Success criteria）
4. **`全员红线` 段落**：6 个 agent 必须逐字一致（复制粘贴，不修改）
5. **model 分配**（**实测确定的优先级**：subagent 的 frontmatter `model:` > 仓库 `opencode.json` 的 `agent.<name>.model` > 全局 `~/.config/opencode/opencode.json` 的顶层 `model`）：
   - **frontmatter 是 subagent 唯一稳定的生效点**：改了仓库 `agent.<name>.model` 而不改 frontmatter，subagent 仍会跑在全局顶层模型上（实测 6 组对照，frontmatter 赢过其余两层）
   - **职责划分**：CC Switch 管 providers/keys，Men 管 agent 分配；`config/free-models.json` 是模型的**单一事实源**（primary + fallback 队列 + 6 角色映射 + 被否决模型及原因）
   - **provider id 是 `opencode`**（OpenCode Zen，CLI 内置），**不是 `opencode-zen`** —— 后者在 CLI 里不存在，用了必然解析失败
   - **目录里存在 ≠ 能调用**：本仓库只收「实际发过请求并拿到正确答案」的模型。被否决的模型及原因记在 `config/free-models.json` 的 `rejected` 里
   - 当前默认分配（全部免费）：
     - men/si/ji/chi: `opencode/deepseek-v4.1-flash-free`
     - yi/xun: `opencode/nemotron-3.5-super-vl-free`（VL 多模态）
     - 第三顺位备援: `opencode/minimax-m3.1-flash-free`
   - **改模型后必须跑 `npm run verify`**：新增的 `free-models-manifest` 检查会核对 frontmatter 与清单是否一致
6. **men 输出规范不得删除或弱化**（决策 D20）：`question` 工具交互、人类阅读优先（代号降噪）、todowrite 跟踪

## 常用命令

```bash
# 验证（十项机械检查：存在性/密钥/TODO/结构/exit code/模型 schema/free 清单/bin-exports/deps 引用/代码卫生）
node scripts/verify.mjs <角色名或路径> [--json] [--sid <sid>]

# 门禁（白名单 + 强化上限 5 次）
node scripts/gate.mjs lint|test|typecheck --dir <目录> --sid <sid>

# 事件审计
node scripts/event.mjs append --type <kind> --subject <s> --sid <sid> [--detail <json>]

# 学习回路
node scripts/learn.mjs --sid <sid> --json          # L0 经验提取
node scripts/eval-metrics.mjs --sid <sid> --json    # 8 项 KPI

# 发布
npm run release[:patch|:minor|:major]  # SemVer bump + CHANGELOG + 同步版本文件 + 本地 commit/tag
npm run release:dry-run                # 预览不执行
npm run release:all                    # = --push + --gh-release + --npm（外部操作，需确认）

# 测试
npm test                 # node --test（所有 *.test.mjs）

# CI 等价命令
for f in scripts/*.mjs test/*.mjs; do node --check "$f"; done
npm ci --ignore-scripts && npm audit --audit-level=high
node scripts/release.mjs --dry-run
node scripts/install.mjs --skip-deps --skip-verify --json
```

## Node 环境

- **Node >= 18**（OpenCode CLI 运行时要求；`@opencode/plugin@2.0.6` 自带类型，V1 `@opencode-ai/plugin` 已移除）
- 依赖在 `.opencode/node_modules/` 下**本地安装**，不共享根目录
- `.opencode/.gitignore` 排除了 `node_modules`、`package-lock.json`、`bun.lock`

## 架构决策（重大变更前必读 `docs/research/00-m0-synthesis.md`）

- **验证哲学**：机械优先（退出码 / 文件存在性），拒绝 LLM 自评
- **角色路由**：关键词判定表 + 低置信时向用户确认，不猜
- **本地优先**：内网数据源（192.168.31.x），SenseNova 生图仅 yi 挂载
- **事件类型归一化**：learn-rules.mjs / eval-metrics.mjs 支持 `men.*` 前缀 → 标准类型映射

## 版本同步（发版步骤）

`node scripts/release.mjs` 自动同步版本号到：JSON（`package-lock.json` / `site/package-lock.json` / `site/package.json`）+ 文本（`site/src/pages/docs/configure.astro` / `AGENTS.md` / `docs/guide/milestones.md` / `docs/governance.md` / `knowledge/README.md` / `.opencode/skills/men-status/SKILL.md` / `docs/integrations/argus.md` / `docs/integrations/skillhub.md` / `docs/dsh-customization.md` / `scripts/skillhub-publish.mjs`），共 **13 处**。lockfile 的 `packages[""]` 根版本对任意 `*-lock.json` 生效。`opencode.json` 无 `version` 字段（OpenCode 配置不含 version 概念），不参与同步——此前的清单条目是空操作，已移除。

**唯一不在同步列表的只有一处，发版后必须手动**：

- `site/src/pages/docs/releases.astro`（发布历史表 + 计数 + 当前版本亮点；`update-release-page.mjs` 能自动改，但仅在 `--push`/`--gh-release` 时由 release.mjs 调用，PR 式发版需手动跑一次：`node scripts/update-release-page.mjs --version X.Y.Z --date YYYY-MM-DD --theme "主题" --notes "- 要点"`）

先例：v0.3.2 发版漏 6 处版本引用；v0.5.0 发版手动补 `releases.astro` + `men-status`；v0.5.0 把 `site/package-lock.json` / `men-status` / `docs/integrations/argus.md` 纳入自动同步，并用 `test/release.test.mjs` 锁住清单。

## 进程管理红线（Windows · 2026-08-24 事故后新增）

> 事故背景：跨 session 存活的僵尸 `astro preview` 占用 4399 端口并按旧 base 路由，导致站点访问异常；OpenCode 在 Windows 上存在已知的 child process leak / orphan 问题。

1. **常驻服务仅限受管形态**：只允许 `astro preview` 守护进程（自带 stop/status/logs）。必须使用仓库配置端口（4399），向用户报告 pid 与停止命令；禁止裸 `Start-Process` / detached / 管道截流。
2. **静态站验证走产物级检查**：一律使用 `node site/scripts/check-site.mjs`（扫描 dist：UTF-8/mojibake/空 slot/base 回归/路由锚点），不依赖活服务器。
3. **站点源码级检查用零依赖脚本**：配色对比度与令牌注释一致性用 `cd site && npm run check:source`（= `contrast-check.mjs` 令牌级颜色对 + `token-ratio-check.mjs` 令牌注释声称值 + `text-contrast-audit.mjs` 全规则文本着色扫描，均只读源码、秒级、不启动浏览器）。这三个脚本已接入 `site.yml`，本地改动 `global.css` 或页面样式后应先跑它再构建。需浏览器计算样式的其余审计（`font-audit` / `overflow-check` / `tiny-text-audit` 等）依赖 playwright，**不在 CI**，仅按需手工运行。
4. **确需 HTTP 冒烟时的唯一合法形态**：单个 Node 脚本内 `spawn` 子进程 + `finally { kill }` 自终止，超时上限 60s，禁止脱离本次命令的进程树存活。
5. **会话收尾自查**：结束前运行 `Get-CimInstance Win32_Process -Filter "Name='node.exe'"` 过滤本仓库路径残留并清理；确认 4399 端口无监听。
