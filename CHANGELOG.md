# Changelog

本项目的所有重要变更都会记录在此文件中。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。

## 怎么读这份日志

**每个版本的三层结构**：

1. **TL;DR（顶部一句话）** —— 这版改了什么 + 你需不需要动。只想知道"要不要升级"，读这一行就够。
2. **分类条目** —— ✨ Added / 🔄 Changed / 🐛 Fixed / 🗑️ Removed / ⚠️ Deprecated / 🔒 Security（无内容的类别不写小标题）。工程细节完整保留，不删减。
3. **`<details>` 折叠** —— 纯内部质量项（测试守卫、审计脚本等使用者不直接感知的部分）默认折叠，点开即看。

版本标题带 **compare 链接**，直接跳转到两个 tag 之间的 commit 差异；条目中的 issue/PR 编号可直接点击。

---

## [Unreleased](https://github.com/cgartlab/men/compare/v0.6.2...main)

### Added

- **补齐 D19 的 R1/R5 学习回流闭环**：`men.md` 在意图混合 / 模糊 / 低置信时先运行 `node scripts/route-hint.mjs --json` 预检 `knowledge/patterns/`（避开 `action: avoid`，参考 `consider`，输出为空时不阻塞）；`si-knowledge` SKILL.md 增加「规划/归档前预检 patterns」节引用 `knowledge/patterns/index.md`。`test/agent-consistency.test.mjs` 新增 2 条契约断言防再次漂移；D19 文档同步更新，仅剩 R2 `learn.mjs --apply` 未实现。
- **`route-hint.mjs` / `migrate-events.mjs` 回归测试**（`test/route-hint-migrate.test.mjs`，此前零测试覆盖）：锁住 route-hint 的标题解析（h1 优先、无 h1 退回 ## 小节、统计字段）与 migrate-events 的 `processSession`（精确匹配 `"type":"decision"`、dry-run 不改写、保留行尾、不留 tmp）。
- **防漂移测试 `test/site-docs-facts.test.mjs`**（进 CI）：锁住 `site/src/data/content.json` 与 `scripts/verify.mjs` 的检查 id 集合、`.opencode/command/` 命令文件、`scripts/event.mjs` 的 KINDS 枚举、`.opencode/skills` / `scripts` 真实数量，以及 README / quickstart 中的计数表述；并禁止 content.json 再出现已下线的 Docker / ghcr.io / `npm run deploy` 错误信息。
- **首页拓扑图窄屏可发现性**：≤768 也启用右侧渐隐（此前只有 ≤480）并显示「左右滑动查看完整协作图」提示，避免平板宽度下误以为图被截断。

### Changed

- **Argus 模型队列差异记录**（`docs/integrations/argus.md §6.2`）：记录 2027-01-02 核对到的上游队列状态（`config/free-models.yml` 仍为 2026-10-29，刷新 PR #218 BLOCKED、weekly workflow 停于 2026-11-16）及与 men `config/free-models.json` 的差异（`beam-free` 在本机因 RegionError 被否决，但 argus 跑在 GitHub runner 不可直接类推）。明确本仓库不 pin、不代改上游的处理口径。
- **Dependabot 对 `solid-js` 大版本升级加 ignore**（`.github/dependabot.yml`）：`@opentui/solid@0.9.19`（当前最新版）的 peer 要求 `solid-js: ^1.9.12`，而 solid-js 2.0.6 会导致 `npm install --prefix .opencode` ERESOLVE 失败，且未同步 `FALLBACK_OPENCODE_DEPS` 时 CI 必红。从机制上阻止该不兼容 PR 反复出现，关闭 #215；待上游 `@opentui/solid` 支持 2.x 后移除此 ignore。

### Fixed

- **首页残留 70 行装饰标识死样式**：`175b193` 重做 hero 时删掉了模板中的 `hero-install__art*` 元素，却留下了对应的 CSS 规则与 4 组 `@keyframes`（`art-halo`/`art-orbit`/`art-pass`/`art-spark`）。这些死样式使 `site/scripts/text-contrast-audit.mjs` 长期把 `.hero-install__art-mark`（`--color-accent` 3.04:1）列为「字号待定、需人工确认」的假阳性。删除未被任何模板或脚本引用的死规则，审计输出的不确定项归零。
- **`route-hint.mjs` 的路由提示全是泛化标题**：标题取的是第一个 `## ` 小节名（「模式」「问题」），而真实标题在 `# 模式：xxx`（h1），导致 6 条提示都变成「参考模式: 模式」「已知错误模式: 问题」这类无用文本。改为 h1 优先并剥掉「模式：/反模式：」前缀，无 h1 时退回第一个 `## ` 小节名（learn 自动生成的 pattern 没有 h1）。
- **`learn.mjs` 的 `parseFrontmatter` 在 Windows CRLF 下失效**：正则只匹配 `^---\n`，而仓库文件在 Windows 检出为 CRLF（`core.autocrlf=true`），`created` 被读成空字符串、`id` 回退为文件名，`rebuildIndex()` 生成的索引缺日期与真实 id。改为 `^---\r?\n` 兼容两种行尾。
- **`docs/architecture.md` D19 声明与代码不符**：原写「学习回流闭环（R1-R5）已落地」，实际仅 R3 chi plan review 与 R4 KPI 落盘已落地；R1 `route-hint.mjs` 虽已实现但 men 未接入路由前预检（`men.md` 无调用），R2 `learn.mjs --apply` 未实现，R5 si-knowledge 未引用 patterns 索引。改为如实描述为「部分落地」。
- **`release.mjs` 产出的 CHANGELOG 版本标题丢失 compare 链接**：`bumpChangelog()` 只写 `## [vX.Y.Z] - <date>`，于是每次发版后新版本段与重置后的 `## [Unreleased]` 都不带链接，而其余 20 个历史版本段全是 `## [vX.Y.Z](…/compare/vPrev...vX.Y.Z)`。v0.6.2 就是这么发出去的。现在 `bumpChangelog` 接收上一个版本号，两处标题都补齐 compare 链接（`prevVersion` 可带或不带 `v` 前缀，缺省时退回无链接形式以兼容旧调用）
- **GitHub Release 标题被 TL;DR 整段污染**：`gh release create` 的 `--title` 直接取 CHANGELOG 里首个 `> ` 整行，而 TL;DR 后来改成了「一整段」的格式，导致 v0.6.2 的 Release 标题变成 **263 字**（历史惯例是 `vX.Y.Z — 短主题`，≤44 字）。新增 `shortReleaseTheme()`：剥掉 `> ` 与 `**TL;DR**：` 前缀、去掉行内 markdown 标记、按 `——` / 句号截断、超长硬截到 44 字加省略号
- **`## [v0.6.2]` 与 `## [Unreleased]` 的 compare 链接补回**（v0.6.2 已发布，属产物修正）：`v0.6.2` 段补 `compare/v0.6.1...v0.6.2`，Unreleased 段补 `compare/v0.6.2...main`；同时修掉 v0.6.2 段 TL;DR 与「你需要做什么」之间的多余空行
- **main 分支上线产物无产物级校验**：`deploy.yml` 构建后新增 `Check built site` 步骤（跑 `check-site.mjs`），main push 从「构建成功即上线」变为「产物级门禁通过才上线」；`site.yml` 的 PR 触发不变
- **`verify.mjs` 的 secrets 门禁 0 文件空转**：`SECRET_EXTS` 补 `.md`（角色目标 `men.md` 此前从未被扫描，CI 与 Release Guard 同源空转）；并拆出 `CODE_SCAN_EXTS` 隔离 deps 检查扫描面，避免扩展集共用导致改动扩散
- **site lockfile 211 条 `resolved` 指向 npmmirror 致 npm 12 拒装**：统一改回 `registry.npmjs.org`（`integrity` 不变）
- **网站信息与仓库实态脱节**：`configure.astro` 的模型表仍停在 sensenova 时代（6 行全错）、技能包 15→16、自定义命令 3→4、删掉 opencode.json 不存在的 `version` 字段描述、「模型以配置为准」改为与实测一致的 frontmatter 优先级；`releases.astro` 的当前版本亮点三处主题被 TL;DR 整段污染、infobox 日期写成 v0.6.1 的 2026-10-07；`docs/index.astro` 九章→十章；`about.astro` 与 `content.json` 的周刊期数 18→No.27、链接 `/weekly/`→`/column/`、栏目名改「玄光专栏」
- **`update-release-page.mjs` 的 infobox 日期正则永不命中真实页面**：`dateRe` 原为 `/\d{4}-\d{2}-\d{2} 发布/`，是首次匹配替换语义，`:13` 措辞夹了「正式对外」故永不命中，而 `:158` 每次先被 highlight 步骤更新成新值，导致 infobox 日期永远「无变化」。改为括号锚定 `/（\d{4}-\d{2}-\d{2} 发布）/`，只命中 infobox 的括号句式，`:158` 的裸日期不再误匹配。测试夹具此前用的是规范句式，从未复现真实页面的偏离措辞——这是测试全绿而线上一直错的原因
- **`release.mjs` 的版本同步清单含一个空操作条目**：`opencode.json` 无 `version` 字段（OpenCode 配置不含 version 概念），`syncVersionFiles` 对其静默跳过、dry-run 显示「无需变更」，但文档与测试都把它当真实同步项。已从清单移除，同步清单收敛为 13 处（3 JSON + 10 文本）
- **`AGENTS.md` 两处计数失真**：技能包「15 个」→ 16 个（补跨角色 `hermes-bot-mode`）；版本同步清单「11 个文件」→ 13 处并说明 `opencode.json` 为何不参与
- **`.opencode` 依赖 peer 冲突导致安装失败**：`.opencode/package.json` 锁 `@opentui/core` / `@opentui/solid` 0.5.10（`solid-js` 1.9.17），但 `@opencode/plugin@2.2.1` 的 peer 要求精确 `@opentui/core@0.7.0` / `@opentui/solid@0.7.0`，而 `@opentui/solid@0.7.0` 又要求 `solid-js@1.9.12` → `npm install --prefix .opencode` 直接 `ERESOLVE` 失败，安装器在真实新装时会卡在这一步。修复：`@opencode/plugin` 升到 2.7.0，`@opentui/core` / `@opentui/solid` 升到 0.9.19（peer 为 `>=0.8.0`，solid-js 1.9.17 满足），并同步 `scripts/install.mjs` 的 `FALLBACK_OPENCODE_DEPS`（由 `test/install.test.mjs` 逐字锁定）。实测 `npm install --prefix .opencode` 通过、`npm test` 288/288、`npm run verify` 10/10
- **网站与文档信息与仓库现状全面对齐**：`site/src/data/content.json`、`site/src/pages/{about,mechanisms,roles,index}.astro`、`site/src/pages/docs/architecture.astro`、`README.md` 与 `docs/` 现状口径统一——verify 五项→**10 项**；技能 15→**16**；命令 3→**4**（补 `/gh-issue`）；脚本 17→**19**；事件数组按 `event.mjs` 的 KINDS 重写为正确的 **14 种**；删除不实的 Docker 平台与 `npm run deploy` 说明（改为 main push 自动触发 GitHub Actions 部署）；M1 计数、角色模型、过时 `@opencode-ai/plugin` 表述同步修正；不可核实的作者统计（「累计发表 181,790+ 字」「玄光专栏 No.27」）移除；历史里程碑保留并标注为历史阶段；验证检查项增加中文 `label`（机器名保留在 `name`），中文页面不再直接显示英文规则 ID
- **首页按 `docs/design/men-home-redesign.html` 重设计**：保留 hero 双栏（截图）与现有拓扑动效图，新增设计稿的 philosophy 引言区；`index.astro` 硬编码文案里的「五项检查」→ 十项机械检查、并发表述改为「能并行则并行」；设计稿已纳入版本控制并标注为历史设计依据
- **`config/free-models.json` 的 `$schema` 指向不存在的 `config/free-models.schema.json`**：删除悬空的远程 `$schema` 引用，避免编辑器校验指向 404
- **`gate.mjs` 的 `GATE_EXHAUSTED` 事件语义矛盾**：此前记 `gate.failed` 却 `process.exit(0)`（允许收工），与 KPI 的失败计数冲突；改为 `gate.passed` 并在 payload 记 `reason: "exhausted"`，与其余 SKIP 路径（exit 0 → gate.passed）一致
- **`test/release.test.mjs` 的「无 git 目录」用例名不副实**：该用例并未把临时目录作为 cwd 传入，只断言了返回结构；如实改名为「返回结构合法」，真正的早退分支仍由专门的 PATH shim + GIT_DIR 用例覆盖
- **`verify.md` 与 `AGENTS.md` 仍写「五项检查」，`AGENTS.md` / `docs/integrations/argus.md` 指向不存在的 `docs/men-integration.md`**：检查说明更新为十项；悬空文档引用移除或改指现有 `docs/integrations/argus.md`

### Security

- **parse5 override 到 8.1.1**：npm `overrides` 强推，消除 `GHSA-wp8c-jm64-5g84`（低位代理数解码越界导致 DoS，影响 `>=7.0.0 <8.1.1`）带出的 4 个 high 审计条目（唯一独立公告为 `parse5`，其余 3 个为传递依赖继承等级），本地 `npm audit` 归零。已知限制：parse5 8 为 ESM-only，Node < 22.12 上 `require("parse5")` 会 `ERR_REQUIRE_ESM`；men 自身代码不走该加载链，无实际影响，但第三方在旧 Node 上走 `@opentui/solid` JSX 运行时转译会命中
- **site 依赖安全 override**（[#204](https://github.com/cgartlab/men/pull/204)）：`css-what` / `vite` / `semver` 钉到已修复版本
- **site `domutils` override 到 4.1.0**：domutils 被 `css-select@6.0.0` 钉在 `3.2.2`（`css-select@6` 声明 `domutils ^3.2.2`，经 `svgo@4.1.0` 引入），而安全公告要求 `>=4.1.0`，导致 Dependabot 的 /site domutils 安全更新工作流持续失败（`audit result not viable: dependency_still_vulnerable`）。`overrides` 强推 `domutils` 到 `4.1.0`，`npm audit` 归零；本地 `npm run build` 实测 16 页构建通过，证明 `domutils@4` 与 `css-select@6` 运行时兼容
- **`.opencode` 的 `parse5` override 到 8.1.1**：`.opencode` 是独立 npm 工程，不继承根 `overrides`，因此 `@opentui/solid` 传递的 `parse5` high 审计条目一直存在；补上 override 后 `.opencode` 审计 high 从 6 降到 1（剩余 1 条为 `@opencode/plugin` 传递的 `tar`，属上游依赖，需上游修复或人工评估 override，本轮未强改）

## [v0.6.2](https://github.com/cgartlab/men/compare/v0.6.1...v0.6.2) - 2026-11-01

> **TL;DR**：发布在 CI 侧可审计了 —— 新增 Release Guard workflow + 本地 `--require-ci` 预检，杜绝"本地打 tag 绕过 CI"的发布；站点品牌换新（暖纸底 + 新标识 + 文案去术语化）；新增 `docs/brand.md` 品牌规范。另外把 argus 设计评审的模型队列交还上游统一维护，不再在本仓库 pin 模型。**本仓库的 6 个 agent 全部改用 OpenCode free 模型**（此前 free 预设 100% 不可用，已修）。

> **你需要做什么**：无。纯 CI 与文档站改动，无 API / 配置 / CLI 变化。

### Added

- **发布门禁**（[#156](https://github.com/cgartlab/men/issues/156)）：新增 `.github/workflows/release-guard.yml`（Release Guard），tag push（`v*`）触发时对 tag commit 跑完整门禁（语法检查 / tests / verify.mjs / release dry-run / tag↔package.json 版本一致性 / CHANGELOG 条目检查），失败即 workflow 红，让「本地打 tag 绕过 CI 状态」的发布立即可见、可审计
- **`release.mjs --require-ci`**（[#156](https://github.com/cgartlab/men/issues/156) 方案 B）：发布前调用 GitHub API 查询目标 commit 的 combined status 与 check-runs，任一 check 为 failure / cancelled / timed_out / action_required 或 combined status 非 success（含 pending）时拒绝发布（exit 1）；`--dry-run` 组合可预览校验结果。与 Release Guard 构成本地+CI 双保险
- **`docs/brand.md`：品牌规范**——记录已定的标识造型（有机环 + 中心负形孔，单条复合路径 `fill-rule="evenodd"` 真负形）、孔径随尺寸切换的 φ 依据、配色令牌表与对比度基准。`global.css` 的 `:root` 注释此前已引用 `docs/brand`，本文件补上该引用目标
- **`config/free-models.json`：免费模型单一事实源**（对齐 argus 的 `config/free-models.yml`）：`primary` + `fallback_models` 队列 + 6 角色映射 + `rejected`（被否决模型及原因）+ `selection_rules`（为什么只收实测可调用的模型）。`config/models.json` 的 free 预设与 `roleDefaults.priority` 都从它派生
- **`verify.mjs` 新增 `free-models-manifest` 检查**（第 10 项机械门禁）：核对 `config/free-models.json` 与 6 个 agent 定义的 frontmatter `model` 是否一致，以及模型是否在清单内。**模型 ID 写错在调用时才失败，不在安装时、不在 CI 里**——此前所有检查都只验证「ID 在本文件内部自洽」，完全没查「这个 ID 在 OpenCode 里存不存在」，于是配置看起来完全健康而实际 100% 不可用

### Changed

- **站点品牌换新 · 配色**：全站令牌切换到暖纸底 `#faf9f5` + 暖墨褐 `#2b2a27`（非纯黑）+ 赤陶 `#d77656` 体系；角色色整体降饱和（雾蓝 / 苔绿 / 赭金 / 灰紫 / 蓝紫灰），并为每个角色补 `--role-*-text` 深色变体使小字达标；五级前景梯度重新校准到「纸底 + 暖底」双基准 ≥4.5:1
- **站点品牌换新 · 标识**：`favicon.svg` 与 `GateLogo.astro` 换为新造型；孔径按尺寸在 `R`（≥48px）与 `R/φ`（<48px）之间切换，避免下方凹口在小尺寸下断线
- **站点文案去术语化**：首页与文档页把内部术语（IntentGate / plan envelope / subagent / Wave / L1 验证 等）改写为面向读者的日常表达，`content.json` 与各页面同步
- **argus 评审模型改由上游队列提供，本仓库不再 pin**（[#175](https://github.com/cgartlab/men/pull/175)）：`design-review.yml` 不再传 `model` / `fallback-models`，直接使用 `cgartlab/argus` 自动刷新的队列（`config/free-models.yml`）作为单一事实源。此前 pin 是上游队列长期过期时的临时止血；上游已加 `deprecated` / `regions: []` 两道过滤后，pin 与队列内容完全相同，保留只会变成两份各自漂移、无告警的清单
- **`docs/integrations/argus.md` 补模型队列排查**（[#174](https://github.com/cgartlab/men/pull/174), [#176](https://github.com/cgartlab/men/pull/176)）：新增 §6.2「模型队列类」故障排查——区分三种失效模式（`Model not found` → `deprecated`；`RegionError` → `regions: []`；`Model access is disabled` → 换模型）及判定流程；补 §3 App 权限边界（不需要 `Contents: write`）、§4 本地验证的 OpenCode 1.x 要求
- **6 个 agent 全部改用 OpenCode free 模型**（此前是 SenseNova 付费/限免通道）：`men`/`si`/`ji`/`chi` → `opencode/deepseek-v4.1-flash-free`，`yi`/`xun` → `opencode/nemotron-3.5-super-vl-free`（VL 多模态，适配设计/研究类角色），`opencode/minimax-m3.1-flash-free` 作第三顺位备援。分配依据是**实测**：三个模型各跑推理题、代码题、指令遵循题，`deepseek` 与 `nemotron` 三项全过，`minimax` 代码题超时故不主用。`opencode.json` 的顶层 `model` 同步改为 `opencode/deepseek-v4.1-flash-free`
- **`AGENTS.md` 记录实测确定的 model 解析优先级**：subagent 的 frontmatter `model:` > 仓库 `opencode.json` 的 `agent.<name>.model` > 全局 `~/.config/opencode/opencode.json` 的顶层 `model`。**frontmatter 是 subagent 唯一稳定的生效点**——只改 `agent.<name>.model` 而不改 frontmatter，subagent 仍会跑在全局顶层模型上（6 组对照实测）

### Fixed

- **`setup.mjs` 在 Windows 上会随机崩溃（0xC0000409）**：`await fetch(...)` 之后紧接着 `process.exit()`，会在 libuv 里命中 `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), src\win\async.c:94`。原因是 undici 的跨线程 async 句柄还在收尾，强制退出把 loop 的 handle 关了，挂起的线程池回调再调 `uv_async_send` 就撞上断言。实测（Node v26.2.0 / Windows）`--json --dry-run` 跑 8 次崩 7 次、`--preset free --dry-run` 同样 8 崩 7、`--preset free` 8 崩 3 —— 也就是说**普通用户跑 `--preset free` 就有约四成概率拿到一个崩溃**。已改为「抛 `SetupExit` 哨兵 + 顶层落 `process.exitCode` 自然退出」：语义不变（仍然立即停止执行、退出码不变），但不再强制退出，实测 6 类调用各 8 次 **0 崩溃**。CI 跑 Linux 不会暴露这个问题，故另加 `F21` 源码级守卫（`main()` 内禁止裸 `process.exit`）
- **本仓库的 free 预设 100% 不可用**（provider id 写错）：`config/models.json` 里 7 个 `opencode-zen/*` 模型在 OpenCode CLI 里**一个都解析不出来**——Zen 的 provider id 是 `opencode`（CLI 内置，无需在用户 `opencode.json` 里配 provider/key），`opencode-zen` 这个 id 根本不存在（`opencode models` 在该前缀下是 0 条）。`free` 预设的 6 个角色模型因此全部无法调用，而既有检查只看「ID 在本文件内部自洽」，看不出任何问题。已把 provider key 与全部 19 处模型 ID 改为 `opencode/`，并把 `setup.mjs` 里 4 处硬编码前缀（含动态 free 预设的过滤逻辑）一并改正
- **动态 free 预设会把「目录里有但调不通」当可用**：`setup.mjs` 的 `fetchFreeModels()` 直接拿 `GET /zen/v1/models` 的返回当可用清单，但**目录里存在 ≠ 能调用**。实测 2026-10-21：9 个 `-free` 模型里只有 3 个真能调，其余 6 个是「CLI 无法解析」或「地区封锁」（`beam-free` 报 `This model is not available in your country`）。现在改为取 live 目录与「实测可调用」基准清单的交集
- **argus 评审 fallback 里含已下架的 `space-bunny-free`**（[#173](https://github.com/cgartlab/men/pull/173)）：该模型已从 Zen 目录下架（`GET /zen/v1/models` 不再返回），从 fallback 移除。同时确认上游失败根因不在本仓库的 secrets（三个 secret 均已配置且有效），而是上游队列推荐了不可调用的模型

## [v0.6.1](https://github.com/cgartlab/men/compare/v0.6.0...v0.6.1) - 2026-10-07

> **TL;DR**：完成 **OpenCode V2 迁移**（插件 API、权限配置、类型包全部切换），站点排版治理收敛，新增 5 项 CI 质量守卫，并修复一批 Windows 上必然失败的脚本 bug。
> **你需要做什么**：老用户如仍用 V1 `men.jsonc`，参考 `v1-compat` 分支的 `V1-COMPAT.md` 迁移；新装用户**什么都不用做**。

### Added

- **OpenCode V2 兼容回归守护**：新增 `test/opencode-v2-compat.test.mjs`（13 项黑盒源码扫描），断言 3 插件用 `Plugin.define` + `@opencode/plugin`（非 V1 `@opencode-ai/plugin`）、各插件用对应 V2 Context API（`ctx.tool.hook` / `ctx.event.subscribe` / `ctx.ui.slot`）、agent frontmatter 无 V1 `tools` 字段、配置 `$schema` 指向 opencode.ai、V1 类型包已移除、README badge 为 v2。审计依据见 `docs/research/opencode-v2-compat-audit.md`
- **OpenCode V2 兼容审计**：新增 `docs/research/opencode-v2-compat-audit.md`，对照官方 V2 `migrate-v1` / `permissions` / `plugins` / `cli/plugins` / `build/plugins/migrate-v1` 文档逐项核实。结论：插件 API native V2；V2 自动发现覆盖 men-sidebar（实测 `opencode v2.0.24 plugin list` 确认 3 插件加载）；V1 类型包已清理；`tui.json` 与权限 `permission` 已转 native V2（见下 Changed/Removed）
- **`v1-compat` 分支**：新增 `v1-compat` 分支（含 `V1-COMPAT.md` 说明），保留 V1 配置形态（`tui.json` + `permission` V1 + `@opencode-ai/plugin`），供习惯 V1 配置或需逐步迁移的用户。仍需 V2 OpenCode 运行（插件 API 是 V2，V1 OpenCode 无法运行 V2 插件）
- **`check-site.mjs` 新增两类产物级守卫**：① **转义 HTML 泄漏**——模板里用 `.map().join()` 拼 HTML 会被 Astro 转义、页面直接显示标签字面量（曾真实发生 19 处），现断言产物中不得出现带 `class` 的转义标签（白名单：`<code>--dir &lt;path&gt;</code>` 这类刻意占位符）；② **来源死链**——`blob/main/` 后的路径必须真实存在于 `git ls-files`，此前治理页把中文章节名当文件名传入、install 页传 Windows 绝对路径，共 24 条 404 无人拦截。两项均随 `site.yml` 在 CI 执行，并做了负向验证（注入即 FAIL exit 1）

<details><summary>内部质量与测试（点开看）——使用者不直接感知的测试守卫与审计脚本</summary>

- **`dynamic-el-audit.mjs`：JS 动态元素样式作用域守卫**：静态扫描全部 `.astro` 的 `<style>` 块，取出经 `createElement` + `className` 赋值的类名，校验其**每一条**规则都已被 `:global(...)` 覆盖；只要还剩一条 scoped 规则即失败。零依赖、**不需要浏览器**，故可进 CI（浏览器审计因 CI runner 未装浏览器本就覆盖不到此问题）。首次运行除已知的两处外，另揪出 `AgentFlow.astro` 一条冗余规则（该处因内联样式已覆盖，实为死 CSS 而非可见故障）。已对「整体未 `:global`」与「混用」两类回归分别做负向验证
- **状态路径与 cwd 无关的回归测试**：`event.test.mjs` 新增黑盒用例，从临时目录 spawn `event.mjs append`，断言事件落在仓库内、且该目录下不会被另建 `.agents`。此前无任何测试覆盖 cwd 相关性，而 `npm test` 的 spawn 一律用 `cwd: REPO_ROOT`，因此这类分裂恰好从测试视野里漏过
- **写入方契约回归测试**：新增黑盒测试跑一遍 `verify.mjs` / `gate.mjs`，再用 `event.mjs validate` 复核其产出的日志——不做源码正则匹配。此前两个写入方漏写 `eventId`（`event.mjs` 的 `REQUIRED_FIELDS` 要求），仓库自己的 verify/gate 日志一律校验失败，而没有任何测试能发现
- **meta description 产物级守卫**：`check-site.mjs` 现断言每页 `<meta name="description">` 存在、非空、互不重复、长度落在 20–160 字符，并已随 `site.yml` 在 CI 执行。此前若全部页面共用「men（门）Agent 团队 — XXX」这类同构短句，检查不会报警，搜索结果与分享卡片也拿不到任何页面信息
- **`role-token-verify.mjs` 断言过期导致长期假红**：`.topo-status` 期望值硬编码为修复前的亮色 `--role-ji`（`#2ea043`），而 v0.6.0 已把该小字换成合规的 `--role-ji-text`（`#258036`）——脚本在浏览器可跑通后第一件事就是 exit 1。现**拓扑图一节的期望值改为从页面令牌推导**（`--role-*` / `--role-*-text` 实时读取，令牌再变不会过期；令牌定义与 SVG marker 两节仍按固定黄金值比对），并新增 `--role-*-text` 的 4.5:1 对比度实测断言（6 项 4.64–4.67:1）
- **`text-contrast-audit.mjs`：全规则文本着色对比度门**：新增零依赖脚本，扫描全部 `.astro` CSS 规则，找出「颜色令牌用作 `color:` 但对比度不足」的写法（区分大/小文本阈值 3:1 与 4.5:1；按规则内显式 `background` 取真实承载体，避免把深底反白字误判）。已并入 `npm run check:source` → `site.yml`。此前 `contrast-check.mjs` 只覆盖手工登记的令牌级颜色对，页面里新写的规则无人拦截，只能靠人工发现
- **`text-contrast-audit.mjs` 覆盖盲区收敛**：`clamp()` 令牌按**下界 min** 判定（实际渲染只会更大，故不会漏报小文本风险），可判定规则 149 → **150**、字号待定 40 → 38（clamp 令牌 + 复合选择器伪元素）→ **37**（装饰分隔符豁免）、非文本/装饰跳过 → 13；装饰伪元素豁免改为锚定选择器末尾（原 `/^::(before|after)$/` 匹配不到 `.x li::before` 这类复合选择器），并只豁免「已证明是纯装饰」的带引号 `content`（`counter()`/`attr()` 等生成内容按 fail-safe 继续检查）。纯继承字号的规则不再静默丢弃——SVG 图形按非文本判据 1.4.11（3:1）处理，其余对比度 <4.5:1 的显式列出待人工复核；本轮收敛后该列表为 **0 条**
- **站点审计支持系统浏览器**：`site/scripts/lib/browser.mjs` 统一启动器 —— 先试 playwright 自带 chromium，失败回退系统 Edge/Chrome（`channel`）。此前 10 个审计脚本一律 `chromium.launch()`，依赖已下载的浏览器二进制；本机 `ms-playwright` 缓存为 0 字节、CDN 下载两次均卡死，这批审计因此长期无法运行。系统 Edge 可直接驱动（实测 ~790ms），`tiny-text-audit` / `overflow-check` 等随即可跑
- **站点源码级质量门进 CI**：`contrast-check.mjs`（WCAG 2.2 AA 对比度）与 `token-ratio-check.mjs`（令牌注释声称值 vs 实测）此前只能手工运行，回归无人拦截。两者零依赖、秒级，现经 `npm run check:source` 接入 `.github/workflows/site.yml`，且排在 astro 构建**之前**，配色回归在 ~1s 内失败而非等构建完成

</details>

### Changed

- **README OpenCode badge 对齐 V2**：`OpenCode-v1.18` → `OpenCode-v2`（v0.6.0 已迁移 V2，badge 此前未同步；CHANGELOG / docs/reports / docs/review 中的 v1.18 为历史记录，保留不改）
- **权限配置转 native V2**：`opencode.json` / `.opencode/agent/men.md` / `gh-flow/opencode.gh-flow.json` 的 V1 `permission` 对象 → V2 `permissions` 有序数组（`[{ action, resource, effect }]`，最后匹配胜出）；action 名 `bash`→`shell`、`task`→`subagent`。`men.md` 的 `todowrite` 移除（V2 无对应 action，men primary 默认 allow all 覆盖）。gh-flow 安全 deny（`git push --force*` / `gh pr merge*` / `npm publish*`）保留并置于 allow 之后确保 last-match-wins 生效。网站 `configure.astro` 同步说明 V2 权限形态与 `tui.json` 废弃
- **12 个页面的 meta description 改为逐页撰写**：原先几乎全部是「men（门）Agent 团队 — 架构设计」式的标题复述（19–25 字符），对搜索结果与分享卡片无信息量。现按每页真实内容改写为 54–93 字符的具体描述（如协议规范页写明「10 步编排协议（CERTAINTY → LEARN）、5 项机械验证、14 种事件类型」），并统一以 `pageDesc` 常量注入 `BaseLayout`，避免描述与标题再次脱节

### Removed

- **V1 类型包 `@opencode-ai/plugin`**：`@opencode/plugin@2.0.6` 的 `exports` 各子路径自带 `types`（`dist/*.d.ts`），V2 类型完全自足，插件代码不 import V1 包（仅迁移注释提及"对照 V1"）。从 `.opencode/package.json` / `install.mjs` `FALLBACK_OPENCODE_DEPS` / `verify.mjs` `DEP_IMPORT_WHITELIST` / `test/install.test.mjs` 移除；`npm test` 189 项全绿，实测 `opencode v2.0.24 plugin list` 确认 3 插件仍正常加载
- **`.opencode/tui.json`（V1 TUI 插件声明）**：V2 用 `.opencode/plugins/<name>/{index,tui}.js` 自动发现，`tui.json` 已废弃。删除项目级 `tui.json`；`install.mjs` `writeTuiPlugin` / `unregisterTuiPlugin` 改 no-op（men-sidebar 目录仍由 `GLOBAL_ASSETS` 部署到 `~/.config/opencode/plugins/`，V2 自动发现覆盖）；`scaffoldConflictPaths` 移除 tui.json 引用。实测删 `tui.json` 后 `opencode plugin list` 仍加载 3 插件
- **首页首屏的「杂乱」背景动画（按产品决策移除）**：`HeroArt` 原本是三层叠加 —— ①符号矩阵：40×28 = **1120 个** `M/E/N`、`门思记持艺寻` 等字形各自随机延迟/时长/透明度地漂移；②上下 ASCII dither 弧线字符带，16s 周期上下抖动；③AgentFlow WebGL 粒子流。前两层属纯装饰噪音，已连同其 CSS、生成脚本与 reduced-motion 覆盖一并移除；**保留第三层**（`门→Agent→verify→report` 网络流）与 `.hero-canvas` 全屏容器。
  附带清掉 frontmatter 中三个从未被引用的常量（`GLYPHS` / `GLYPHS_CN` / `GLYPHS_EN` —— 脚本内另有自己的局部 `GLYPHS`）与 `const props = Astro.props`。
  浏览器实测：`.sym` / `.dither-band` / `.symbol-matrix` 计数均为 0，`.agent-flow-overlay` 仍为 1、`.agent-flow` 尺寸 1440×900。
  全站通用的 `BackgroundCanvas`（点阵 + 20s 漂移，挂在 `BaseLayout` 上、影响全部 15 页）不在本次范围，未改动
- **7 个零引用死组件（1209 行）及其孤立 CSS**：`CollaborationGraph` 376 行、`MechanismSVG` 246、`HeroCanvas` 184、`MilestoneTimeline` 142、`RoleCard` 121、`SlideSection` 76、`Reveal` 64（行数以 `git diff --numstat` 为准）—— 全站 16 个组件中从未被任何 `.astro` 引用，产物中也零出现。同步删除它们在 `global.css` 里留下的 `.reveal*` / `.slide-section*` 规则：这些 CSS 此前**仍被打进产物却不匹配任何元素**（实测 dist 存在 `.reveal` 规则，而 dist HTML 中 `data-reveal` 命中数为 0）。删除前重跑引用扫描，第一版扫描因相对/绝对路径混比导致「排除自身」失效、把 `CollaborationGraph` 自身文件头注释误判为一处引用，修正为绝对路径比较后结论不变

### Fixed

- **新增的事件契约测试自身形成递归，把整套测试拖到约 60s 并让 CI 变红**：PR [#149](https://github.com/cgartlab/men/pull/149) 加的「verify/gate 写出的事件通过 validate」测试 spawn 了 `verify.mjs men`；而 `verify.mjs` 的 gate 步骤会对**仓库内**目标执行 `npm run test` —— 那正是本测试所在的套件，于是形成嵌套。Windows 上内层 `node --test` 被 `NODE_TEST_CONTEXT=child-v8` 短路而侥幸无事，CI（Linux）上则：内层套件跑满 **120s** 被杀，外层测试报 `verify.mjs 未在超时内结束`（`duration_ms: 120065`）；同时 gate 那层的 60s 预算耗尽，`status` 为 `null` 被记成 `exitCode: -1`，对外误报 `test 非零退出` —— 把超时说成了测试失败。
  修复：测试改为指向**仓库外的临时目标**，使 `checkGate` 走 scaffold 分支直接 SKIP（`verify.mjs:315`）；`emitEvent` 与目标无关、照常写事件，断言强度不变。该测试耗时由约 120s 降到 **707ms**，整套 `npm test` 由约 60s 降到 **2.3s**，`npm run verify` 由约 60s 降到 **2.4s**
- **verify 的 gate 步骤不再把「超时」误报成「测试失败」**：除上面的根因修复外，保留两项防御性改进 —— ①按脚本分档预算（`test` 300s、`lint`/`typecheck` 仍 60s，以便真出问题时快速失败）；②记录 `timedOut` 并在 evidence 中分开表述 `test（超时 300s）超时被杀（非测试失败）`，真实失败仍报「X 非零退出」。反向验证：把 test 预算压到 1ms，evidence 如期输出「超时被杀（非测试失败）」而非「非零退出」
- **运行时状态按 cwd 解析，导致事件流被劈成两半、门禁上限可被绕过**：`event.mjs` 用 `process.cwd()`、`gate.mjs` / `learn.mjs` / `eval-metrics.mjs` 用相对路径（由 `fs` 按 cwd 解析），而 `verify.mjs` 早已按模块位置解析。后果：
  - 同一 sid 在不同目录下写出**两份** `events.jsonl`，而 `learn.mjs` / `eval-metrics.mjs` 只看得到其中一片 —— 学习结论随工作目录翻转（一个目录判 `skip`、另一个判 `B`），KPI 分母失真且与「无数据」无法区分
  - `gate.mjs` 的 `.agents/state/gates/gate-<kw>.json` **按目录各存一份**，于是「强化次数上限 5」只要 `cd` 到别处即重置 —— 反spin 预算形同虚设。实测 main 版从 `a/`、`b/` 各失败 3 次会生成两份独立状态文件（各计 3 次），修复后全项目只有一份共享状态
  七个脚本（`event.mjs` / `gate.mjs` / `learn.mjs` / `learn-budget.mjs` / `eval-metrics.mjs` / `eval-report.mjs` / `migrate-events.mjs`）统一改为按 `import.meta.url` 解析（与 `verify.mjs` / `release.mjs` 一致），并在 `event.test.mjs` 加黑盒回归测试：从临时目录 spawn `event.mjs append`，断言日志落在仓库内、且 cwd 下**不会**被另建一份 `.agents`（反向验证：把 `ROOT` 改回 `process.cwd()` 该测试如期失败）
- **`learn.mjs` 的知识内容目录刻意保持相对 cwd**：`.agents/state/*`（运行时状态）改为模块相对，但 `errors/` 与 `knowledge/patterns/` 仍相对 cwd —— 它们是用户可见产物，用户的工作目录即其项目根，且 `test/learn.test.mjs` 正是依赖 chdir 到临时目录来隔离；若一并模块相对化，测试将写进仓库真实的 `knowledge/patterns/index.md`
- **JS 动态创建的元素样式被 Astro scoped 作用域挡掉（三处，分页点完全不可用）**：`.astro` 的 `<style>` 默认 scoped，Astro 依模板元素上的 `data-astro-cid-*` 改写选择器；而 `document.createElement()` 造出的元素拿不到该属性，于是对应规则**永不匹配**。实测（Edge，1440px）：
  - `index.astro` `.showcase__dot`（7 个分页点）→ 渲染为 **0×0、全透明**，即 carousel 分页控件从未显示、不可点。上一条 v0.6.0 记录的 §1.4.11 修复也因此**实际未生效**（改的是一条匹配不到的选择器）
  - `HeroArt.astro` `.sym`（1120 个字形）→ `animationName: none`，漂移动画不生效
  - `AgentFlow.astro` `.agent-flow-overlay` → 该条规则本身是**冗余**而非可见故障：`createOverlay()` 已用内联 `cssText` 设了 `position/inset/pointer-events`（内联优先级高于样式表），故实测 main 与修复后渲染完全一致。此处仅把冗余规则一并 `:global` 化，消除死 CSS
  三处均改为 `:global(...)`；修复后实测分页点为 8×8、`background: rgb(132,132,132)`，`.sym` 动画恢复为 `sym-drift`
- **`prefers-reduced-motion` 对字形失效**：`.sym` 的 `animation: sym-drift` 修好后，reduced-motion 覆盖块里的 `.symbol-matrix .sym { animation: none !important }` 因同样是 scoped 而对动态元素无效 —— 结果是**选择「减少动态」的用户反而开始看到 1120 个字形漂移**（main 只是因为主规则也失效才侥幸无动画）。已一并 `:global` 化；实测 `reducedMotion: 'reduce'` 下 `.sym` 的 `animationName` 为 `none`，正常模式下为 `sym-drift`
- **`dynamic-el-audit.mjs` 判据曾漏掉「混用」**：原判据只问「该类是否存在任一 `:global` 规则」，于是「主规则已 `:global`、`reduced-motion` 块里那条仍是 scoped」这类混合情况会被放行 —— 正是上面那条 reduced-motion 缺陷漏网的原因。改为**逐条检查**：剥离全部 `:global(...)` 后，若仍有 CSS 规则提到该类即判失败。同时限定只在 `<style>` 块内判定（扫全文会误报 JS 的 `querySelectorAll` 与注释），类名后用 `(?![-\w])` 防止匹配进 `.showcase__dot--active`。两类回归（整体未 `:global` / 混用）均做过负向验证
- **首页 showcase 分页点不满足 WCAG 2.2 §1.4.11 非文本对比度**：`.showcase__dot` 是裸 `<button>`（JS 动态创建，除填充外无任何可见文字/图标），其 `background: var(--color-line)` 在页面底 `#fafafa` 上仅 **1.35:1**，而「无其他可见识别方式的控件边界」需 3:1。新增语义令牌 `--color-line-ui: #848484`（实测 #ffffff 3.74 / #fafafa 3.58 / #f6f8fa 3.51 / #f5f5f5 3.43 / #f0f0f0 3.28 / #eaeef2 3.21 / #f0ebe2 3.15，全数 ≥3:1）并切换该处
- **缺少「控件边界」这一类非文本对比度守卫**：`text-contrast-audit.mjs` 已对 SVG 图形套用 §1.4.11 的 3:1，`contrast-check.mjs` 也有角色色的描边/圆点断言，但**没有任何一条针对「除填充外无可见文字/图标」的控件边界** —— 即本次的 showcase 分页点那一类，无人拦截。现新增 4 组 `--color-line-ui` 对真实承载体的 ≥3:1 断言，并纳入调色板漂移守卫（23 → 24 项）。两道防线分别做了负向验证：令牌漂移 → 守卫报错；两边「一致地」退回浅灰 → 对比度判据报错
- **`verify.mjs` / `gate.mjs` 写出的事件缺 `eventId`，机械证据链自断**：`event.mjs` 的 `REQUIRED_FIELDS` 要求 `eventId`，但两个写入方都未写——实测 `node scripts/event.mjs validate --sid <verify-*>` 对**仓库自己产出的日志**一律 `合法行: 0 / 坏行数: 1 / 缺少必填字段: eventId`，退出 1。本仓库以「机械优先、拒绝 LLM 自评」为架构原则，而校验工具恰好无法校验自己的日志。补齐 `eventId: crypto.randomUUID()`（与 `learn.mjs` 一致），修复后 verify/gate 日志校验 1/1 通过、退出 0
- **`checkOpenCode()` 在 Windows 上恒返回「未安装」**：`install.mjs` 用 `spawnSync("opencode", …, { shell: false })`，而 opencode 作为 npm 全局包是 `.cmd` shim，libuv 在无 shell 时不解析 → `ENOENT`。实测本机装有 opencode v2.0.6，修复前 `checkOpenCode()` 仍报 `installed: false`，安装器因此在每台 Windows 机器上误判并走错分支。新增通用 `runShim()`（Windows 走 `cmd /c`，与 `runNpm` 同一范式）并替换两处调用
- **`gate.mjs` 在 Windows 上必然失败（且 5 次后自我放行）**：`spawnSync("npm.cmd", …, { shell: false })` 在 Windows 上返回 `EINVAL`，而 `npm` 裸名返回 `ENOENT`（npm 只是 `.cmd` shim）。结果是门禁每次都 `GATE_FAILED`，`reinforcementCount` 累加到上限后 gate 反而**返回 exit 0**（`GATE_EXHAUSTED … 允许收工`）——把「执行失败」变成「静默放行」。改为 `cmd /c npm run <script>`（与 `verify.mjs` / `install.mjs` 同一写法）。顺带把超时判定收紧为 `status === null && (signal === 'SIGTERM' || error.code === 'ETIMEDOUT')`——实测 Node v26 超时为 `status=null, signal='SIGTERM', error.code='ETIMEDOUT'` 三者并存，原判 `signal === 'SIGTERM'` 本已成立，此处只是补上 `error.code` 这一路以兼容平台差异
- **`test/gate.test.mjs` 用源码正则把上述 bug 钉死**：原断言要求 gate.mjs 源码里出现 `npm.cmd` + `shell: false` 的写法，于是 169 项测试全绿却从未真正执行过 runner。改为**黑盒行为测试**（造一个通过的 `test` 脚本、真跑、断言 exit 0 且无 `GATE_SKIP`），另保留一条最小源码护栏只锁平台分支写法
- **`docs/agents.astro` 把原始 HTML 当正文打印 19 次**：`{roleTags[…].map((t) => `<span …>${t}</span>`).join(' ')}` 先被 `.join()` 压成字符串，Astro 遂将其 HTML 转义，页面直接显示 `<span class="wiki-tag">primary</span>` 字面量。改为 JSX map 直接渲染；产物中转义串由 19 处降为 0
- **`docs/install.astro` 的 14 个来源链接全部 404**：`SrcRef` 传入 Windows 反斜杠绝对路径（如 `D:\github-repos\men\install.sh`），JS 把 `\g` `\m` `\i` 当转义吞掉，渲染成 `blob/main/D:github-reposmeninstall.sh`；且该路径与仓库实际目录不符。改为仓库相对正斜杠路径（`install.sh` / `scripts/install.mjs` 等）
- **`SrcRef` 把中文章节名当文件名，治理页 9 条来源链接 404 + 概览页 1 条 glob 404**：与上一条同属「`blob/main/` 路径不存在」但发生在别的页面——`governance.astro` 传入 `'一、角色与责任'` 等**小节标题**，`CODEOWNERS` 漏了 `.github/` 前缀，`overview.astro` 传 glob `.opencode/agent/*.md`（GitHub blob 不展开）。组件现支持 `路径#小节` 形式并对锚点做 URL 编码，调用点相应改为锚点引用。**本轮共修复 24 条来源死链**（install 14 + governance 9 + overview 1），并已在 `check-site.mjs` 加产物级死链守卫防回归
- **`install.mjs` 交互式装 OpenCode 在 Windows 上恒失败**：调用点用 `spawnSync("npm", …, { shell: false })`，而 npm 只是 `.cmd` shim → 必然 `ENOENT`；同文件 `runNpm`（`cmd /c npm`）早已存在却漏用。失败被吞成一句「⚠ 可稍后手动执行」的警告。改为走 `runNpm`
- **`about.astro` 分隔符会被读屏念出**：`.about-brand-meta__sep`（内容为 `·`）是真实 DOM 文本节点，屏幕阅读器会读出「中间点」。加 `aria-hidden="true"`；颜色维持 `--color-line` 的浅色以与正文拉开层级（纯装饰件，按 WCAG 1.4.3 "pure decoration" 豁免，不适用正文对比度阈值），并在 `text-contrast-audit.mjs` 中显式豁免
- **`.agent-card__charter` 用 `--color-fg-muted` 于暖底面板，仅 3.99:1**：该块 `background: var(--color-bg-warm)`（`#f0ebe2`），而 `--color-fg-muted` 的对比度只在页面底 `#fafafa` 上验证过（4.54:1）——令牌自身注释已写明「勿用于浅底面板上的小字」，此处正是该误用。14px 文本需 4.5:1，故改用 `--color-fg-tertiary`（暖底 5.63:1 / 白底 6.69:1），层级不变
- **首页拓扑图 7 处小字对比度不达 WCAG AA**：`.topo-label--judge-tag`（11px）、`.topo-label--badge`（9px）、`.topo-elabel--pass/fail/report` 与 `.topo-status`（11px）用角色亮色作 `fill`，在节点底 `#f6f8fa` 上仅 **2.95–3.17:1**，而 <24px 文本需 4.5:1。新增 6 个同色相压暗的 `--role-*-text` 令牌（实测 4.64–4.67:1）并切换这 7 处；角色亮色仍用于大面积填充/描边与 20px 粗体大标题。`contrast-check.mjs` 同步纳入 12 组角色色断言，调色板守卫由 11 项扩到 **23 项**
- **`contrast-check.mjs` 调色板守卫不解析 `var()` 引用**：`--role-men` 等令牌写作 `var(--color-accent)` 而非字面量，原守卫只匹配 `#hex`，误报「缺少令牌」。改为递归解析 `var(--…)` 引用链
- **`token-ratio-check.mjs` 路径依赖 CWD**：用相对路径 `site/src/styles/global.css`，而脚本位于 `site/scripts/`、约定从 `site/` 运行，实际解析成 `site/site/src/...` 直接 ENOENT——即**从未被真正执行过**。改为基于 `import.meta.url` 解析（与 `check-site.mjs` 一致）
- **`contrast-check.mjs` 调色板漂移会假阳性通过**：脚本内 `colors` 是 global.css 令牌的手工副本，改了 global.css 而脚本没改时，审计仍用旧值跑出 PASS。现从 `global.css` 读真值逐项校验，不一致直接失败（与 `install.mjs` 兜底依赖漂移同源问题）

## [v0.6.0](https://github.com/cgartlab/men/compare/v0.5.0...v0.6.0) - 2026-10-04

> **TL;DR**：OpenCode **V2 API 迁移** + Argus 集成 + CI 加固；`install.mjs` 命令注入（CWE-78）与 `release.mjs` 版本同步污染历史引用两个严重 bug 修复；新增 116 项测试基线。
> **你需要做什么**：老用户参考 [#133](https://github.com/cgartlab/men/issues/133) 的 V2 迁移说明；MCP 配置**回归 CC Switch 统一管理**（仓库 `opencode.json` 不再带 MCP），需重新通过 CC Switch UI 配置。

### Added

- **Agent 自洽性机械检查**：新增 `test/agent-consistency.test.mjs`，锁定 6 个 agent 的红线引用、模型分配、角色边界、技能清单与关键流程表述，防后续提示词漂移
- **OpenCode V2 API 迁移**：3 个插件（`men-verify` / `men-learn` / `men-sidebar`）迁移到 OpenCode V2 API，并新增 SenseNova 混合预设（`config/models.json`、`config/models.schema.json`、`opencode.json`、`scripts/setup.mjs`）（[#133](https://github.com/cgartlab/men/issues/133)）
- **跨 Agent 执行契约**：补齐 prompt 模板、临时产物协议、事件类型、验收可消费性与重试归属，落到 6 个 agent 定义与 `ultrawork` / `verify` 命令（[#122](https://github.com/cgartlab/men/issues/122)）
- **SkillHub 发布链路**：新增 `scripts/skillhub-publish.mjs`、`.github/workflows/skillhub-publish.yml` 与 `docs/integrations/skillhub.md`
- **DSH 定制文档**：新增 `docs/dsh-customization.md`

### Changed

- **Agent 角色边界统一**：yi 上游只保留 men/si（chi 仅作评审输入）、xun 研究请求一律经 men 分发、si 成功标准改为临时目录落盘或保存建议、ji 明确设计实现落地与 Node 工程范围
- **流程阈值统一**：意图门判定永远先行；chi 连续 3 次 FAIL 即 BLOCKED，编排层立即停止，不再与通用 5 次上限冲突；judge 每轮复验所有标准
- **Exa MCP 表述修正**：xun 定义与 xun-search 技能改为「由 CC Switch 统一管理」，与仓库 `opencode.json` 不含 MCP 的实际配置一致
- **架构文档同步**：si 角色描述、命令数量与 gh-issue 命令补齐
- **依赖升级**：undici 8.10.0 → 8.11.2（[#127](https://github.com/cgartlab/men/issues/127)）、astro 7.2.9 → 7.3.5（[#131](https://github.com/cgartlab/men/issues/131)）、@iconify-json/lucide 1.2.127 → 1.2.138（[#129](https://github.com/cgartlab/men/issues/129)）、@opentui/solid 0.5.9 → 0.5.14（[#130](https://github.com/cgartlab/men/issues/130)）
- **网页质量审查 R1–R22 闭环**：12 维度多轮修复，无障碍 AA 违规 21 → 6 → 0；新增 CWV / 字号 / 对比度 / 溢出等实测脚本与 12 张截图，报告见 `docs/reports/web-quality-2026-09-19.md`

### Fixed

- **`release.mjs` 版本同步误改历史/他项目版本引用**：文本同步原为 `split(old).join(new)` 全文件替换，会把「当前版本号」之外的引用一并改掉——v0.6.0 发版实测把 `AGENTS.md` 的先例句「v0.5.0 发版手动补 `releases.astro`」改成 v0.6.0（篡改历史），把 `docs/integrations/argus.md` 的「若 argus v0.5.0 后 License 更新」改成 argus v0.6.0（argus 实际 0.5.8）。改为按文件登记的精确上下文替换（`VERSION_TEXT_PATTERNS`），未登记文件仍回退全文件替换
- **`install.mjs` 兜底依赖版本漂移**：`.opencode/package.json` 缺失时的兜底模板停在 `@opencode-ai/plugin` 1.18.25，而实际已 1.18.34，且缺 `@opencode/plugin` / `solid-js`、`@opentui/*` 仍锁 `^0.5.8`——新装用户会拿到旧依赖。现与 `.opencode/package.json` 对齐，并由 `test/install.test.mjs` 逐字锁定（原测试只断言「是非空字符串」，漂移不可见）
- **两处文档版本引用陈旧**：`docs/dsh-customization.md` 的「关联」行仍写 v0.5.0、`docs/integrations/skillhub.md` 的 frontmatter 示例仍写 `version: 0.5.0`；两者均已纳入版本同步清单
- **SkillHub 文档 token 占位符是脱敏残留**：`docs/integrations/skillhub.md` 写的是 `SKILLHUB_TOKEN=***`（730627d 脱敏事故残留），照抄会把 token 设成字面量 `***` 导致认证失败；改为 `skh_xxx` + 注释说明
- **设计文档日期在未来**：`docs/design/agent-flow-webgl.md` 标注 `2026-10-21`，而其提交日期为 2026-10-03（且晚于当前日期）；修正为 2026-10-03
- **SkillHub Publish 工作流 token 表达式损坏**：`skillhub-publish.yml` 的 `SKILLHUB_TOKEN` 被写成 `*** secrets.SKILLHUB_API_KEY }}`（自 730627d 起），工作流文件非法导致每次 push 都产生一条失败运行；恢复为 `${{ secrets.SKILLHUB_API_KEY }}`（[#135](https://github.com/cgartlab/men/issues/135)）
- **men-update 技能 v0.5.0 同步**：移除「必须删除 npm 缓存」的陈旧流程，改为相对路径部署说明
- **评审转交修正**：chi-judge 不再把语义/视觉评审推给 si/yi；yi-design 内容写作转交 ji
- **数据源与文档冲突**：8888 端口注明与 Wealth Tracker 共用；release.md 的 MCP 声明规则与 AGENTS.md 统一；si-plan-compose 示例移除框架 `.tsx`
- **install.mjs 命令注入（CWE-78）**：修复 `scripts/install.mjs` 的注入路径，代码质量与安全审查 P0/P1 归零，报告见 `docs/reports/code-quality-2026-09-19.md`
- **版本同步补齐**：`scripts/release.mjs` 补 3 处同步遗漏，lockfile 根版本泛化到任意 `*-lock.json`

### Security

- **brace-expansion 2.1.4 → 2.1.7**（[#132](https://github.com/cgartlab/men/issues/132)）：清除 high 级 advisory（[GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr)、[GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7)、[GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p)）。此前 `npm audit --audit-level=high` 在 CI 第 6 步失败，导致其后的 tests / verify / release --dry-run / install 全部被 skip——一个依赖告警掩盖了整条验证链
- **gate.mjs 命令注入**（[#124](https://github.com/cgartlab/men/issues/124)）：`scripts/gate.mjs` 不再经 shell 执行 `package.json` 脚本，改用固定 npm 入口 + 危险字符拒绝（修复 [#123](https://github.com/cgartlab/men/issues/123)）
- **http-cache-semantics 4.2.0 → 4.3.0**（[#136](https://github.com/cgartlab/men/issues/136)）：修复 [GHSA-ch52-4w7c-c8xp](https://github.com/advisories/GHSA-ch52-4w7c-c8xp)（high，`max-stale` 处理不当可泄露跨用户缓存响应）。`site/package-lock.json` 此前不在根目录 `npm audit` 的覆盖范围内，故 CI 全绿而 Dependabot 仍报 7 条告警
- **devalue 5.9.1 → 5.9.4**（[#134](https://github.com/cgartlab/men/issues/134)）：清除 6 条 advisory。与上一条合计使默认分支 Dependabot 告警 7 → 0

## [v0.5.0](https://github.com/cgartlab/men/compare/v0.4.0...v0.5.0) - 2026-09-11

> **TL;DR**：**Argus 云端设计评审** + `men.jsonc` 全局模型配置 + PR 阶段站点构建检查 + 侧边栏全局化（不再依赖 npm 缓存）。
> **你需要做什么**：如启用 Argus 评审，注意其 **BSL 1.1 许可证**限制（`docs/integrations/argus.md` §5）；模型配置改由 `men.jsonc` 管理，**provider/key 仍在 CC Switch**。

### Added

- **Argus 云端设计评审集成**：新增 `.github/workflows/design-review.yml` 与 `docs/integrations/argus.md`，PR 打开/同步时自动调用 `cgartlab/argus` 的 composite action，按 P0–P3 分级输出前端设计评审（设计 token、硬编码值、暗色覆盖、无障碍、CSS 质量），文档中同时标注 argus 的 **BSL 1.1** 许可证警告（[#109](https://github.com/cgartlab/men/issues/109) [#110](https://github.com/cgartlab/men/issues/110) [#111](https://github.com/cgartlab/men/issues/111)）
- **`men.jsonc` 全局配置**：新增 `~/.config/opencode/men.jsonc`，支持预设切换 + 逐 Agent 模型覆盖，职责切分为「CC Switch 管 provider/key，Men 管 agent 分配」；配套 `config/men.schema.json` 提供校验（[#88](https://github.com/cgartlab/men/issues/88)）
- **动态免费预设**：`setup.mjs` 实时拉取 OpenCode Zen 可用模型清单，不再依赖硬编码模型名（[#94](https://github.com/cgartlab/men/issues/94)）
- **安装前置条件检查 + 对话式模型引导**：安装前检测 OpenCode / Node 版本 / CC Switch 冲突，并引导完成模型配置（[#93](https://github.com/cgartlab/men/issues/93)）
- **PR 阶段站点构建检查**：新增 `.github/workflows/site.yml`，`site/**` 改动在 PR 阶段即跑 `npm ci && build && check-site`（此前只在 push main 的 `deploy.yml` 里构建）——仓库约定的产物级检查 `check-site.mjs`（UTF-8/mojibake/base 守卫 + 锚点）正式进入 CI（[#117](https://github.com/cgartlab/men/issues/117)）

### Changed

- **`--global` 插件本地部署**：men-sidebar 直接部署到 `~/.config/opencode/plugins/men-sidebar/`，tui.json 改用相对路径 `./plugins/men-sidebar/tui.js` 注册——侧边栏不再依赖 opencode 的 npm 缓存（`men@latest`），升级后无需删缓存即可读到最新版本；同时避免与 CC Switch 管理的全局配置冲突（opencode.json 仅合并 default_agent，不再写 plugin 字段）（[#87](https://github.com/cgartlab/men/issues/87)）
- **安装文档同步**：补充 `--global` 只合并 `default_agent` 的新行为描述，避免与 CC Switch 加载顺序混淆（[#92](https://github.com/cgartlab/men/issues/92)）
- **`@opencode-ai/plugin` pin 同步**：`.opencode/package.json` 1.18.29 → 1.18.30，与 CI 内 opencode CLI 版本对齐（否则评审 job 会把 pin 改写后当作无关提交推回 PR 分支）（[#117](https://github.com/cgartlab/men/issues/117)）

### Fixed

- **侧边栏版本号滞后不更新**：此前 `--global` 用 npm 包名注册，OpenCode 从 `~/.cache/opencode/packages/@cgartlab/men@latest` 加载并锁死在旧版（实测缓存停留 0.3.4），导致 `npx @cgartlab/men` 更新后侧边栏版本号不刷新——现改为部署 VERSION 标记文件（scaffold + global 均写入），tui.js 优先读取真实发布版本
- **卸载误删风险**：`--global-remove` 不再触碰 opencode.json 的 plugin 数组（CC Switch 统一管理），仅还原 default_agent；tui.json 迁移时移除旧 npm 包名注册避免重复加载侧边栏
- **men-sidebar 启动日志噪音**：移除启动时打印的 `[men-sidebar] SERVER ENTRY LOADED` 等日志，不再污染终端输出（[#113](https://github.com/cgartlab/men/issues/113) [#114](https://github.com/cgartlab/men/issues/114)）
- **argus-review workflow 两处解析失败**：`!` 开头的 YAML tag 使表达式被当作 tag 解析（[#110](https://github.com/cgartlab/men/issues/110)）、`jobs.<id>.if` 使用 `env` 上下文导致 422 parse error（[#111](https://github.com/cgartlab/men/issues/111)），并补上 job 级 `contents: write` 修复评审产物 push 403（[#108](https://github.com/cgartlab/men/issues/108)）
- **`check-site.mjs` 吞掉锚点检查错误**：catch 块保留错误详情，锚点缺失不再静默通过（[#101](https://github.com/cgartlab/men/issues/101) [#108](https://github.com/cgartlab/men/issues/108)）
- **dependabot PR 的 argus 检查假红**：dependabot 触发的 run 拿不到仓库 secrets（只认 Dependabot secrets），密钥 fail-fast 必然失败——改为按 `github.actor` 跳过该 job（lockfile bump 无前端设计可评审），并补齐 `chore`/`dependencies` 标签（[#116](https://github.com/cgartlab/men/issues/116) [#117](https://github.com/cgartlab/men/issues/117)）
- **发版漏同步版本号**：`site/package-lock.json` 根版本、`.opencode/skills/men-status/SKILL.md`、`docs/integrations/argus.md` 纳入自动同步；lockfile 根版本改为对任意 `*-lock.json` 生效——发版残留清单只剰 `releases.astro`（v0.3.2 曾漏 6 处、v0.4.0 漏 2 处）
- **批量 issue 修复**：发布前修正、`spawnSync`/`fetch` 超时、空 catch 块、知识库索引重建等六项（[#86](https://github.com/cgartlab/men/issues/86) [#91](https://github.com/cgartlab/men/issues/91) [#89](https://github.com/cgartlab/men/issues/89) [#90](https://github.com/cgartlab/men/issues/90) [#73](https://github.com/cgartlab/men/issues/73) [#71](https://github.com/cgartlab/men/issues/71)）

### Security

- **svgo 4.0.2 → 4.1.0**（site 传递依赖，经 astro 引入）：修复 [GHSA-w27v-7q3p-w38r](https://github.com/advisories/GHSA-w27v-7q3p-w38r)（high，`removeScripts` 可被 namespace / 控制字符绕过而放行可执行链接）与 [GHSA-4vpr-x523-8j87](https://github.com/advisories/GHSA-4vpr-x523-8j87)（medium，`foreignObject` 内可执行 HTML 清理不完整）（[#116](https://github.com/cgartlab/men/issues/116)）

## [v0.4.0](https://github.com/cgartlab/men/compare/v0.3.7...v0.4.0) - 2026-09-03

> **TL;DR**：**半自动化 GitHub 工作流**（本地意图 → 云端执行 → 人工 merge）+ 新用户默认 OpenCode Zen 免费模型；6 角色 system prompt 全面重构；修复 Windows 安装与 agent-run 工作流缺陷。
> **你需要做什么**：无。如需云端执行，见 `/gh-issue` 命令。

### Added

- **半自动化 GitHub 开发工作流**：新增 `/gh-issue` 命令、`gh-flow/` 远程工作区模板与 `.github/workflows/agent-run.yml` + issue 模板，实现「本地意图 → 云端执行 → 人工 merge」的轻量远端执行流程（[#77](https://github.com/cgartlab/men/issues/77)）
- **新用户默认 OpenCode Zen 免费模型 + 自动引导**：新用户零成本开箱即用，启动时自动引导（[#76](https://github.com/cgartlab/men/issues/76)）

### Changed

- **Agent 提示词与行为规范优化**：重构全 6 角色 system prompt、行为准则与 OpenCode 集成（[#75](https://github.com/cgartlab/men/issues/75)）

### Fixed

- **install.mjs readJsonSafe BOM 兼容**：自动剥离 UTF-8 BOM（`\uFEFF`）——修复 PowerShell `Set-Content` 创建的带 BOM 的 `opencode.json` 在 `--global` 合并时解析失败、原始 mcp/provider 配置全部丢失的问题
- **卸载时 tui.json 清理**：`--global-remove` 注销插件后若 plugin 数组为空，直接删除 `tui.json`（不再残留 `{"plugin": []}` 空文件）
- **install.ps1 退出码传播**：直接运行 `./install.ps1` 时传播 node 的退出码（`irm | iex` 管道模式仍 `return` 不关会话）
- **verify.mjs 路径解析修正**：`extractSuccessPaths` 正则跳过 `//` 注释与单字符路径，修复 Windows 上 `verify.mjs men` 将目标解析为驱动器根目录 `D:\`（导致扫描全盘）的问题
- **@opencode-ai/plugin 版本同步**：`.opencode/package.json` 缺失时模板 fallback 版本 1.18.23 → 1.18.25，并补充 `@opentui/core` / `@opentui/solid` 兜底依赖
- **agent-run 工作流三处缺陷修复**（[#79](https://github.com/cgartlab/men/issues/79)/[#81](https://github.com/cgartlab/men/issues/81)/[#82](https://github.com/cgartlab/men/issues/82)/[#84](https://github.com/cgartlab/men/issues/84)）：`actions/checkout` 清空工作目录导致 `issue-body.md` 丢失；gh 命令执行前无法推断仓库（补 `GH_REPO` 环境变量）；CI 缺少 opencode-go provider 配置并增强失败诊断

## [v0.3.7](https://github.com/cgartlab/men/compare/v0.3.6...v0.3.7) - 2026-09-02

> **TL;DR**：无实质变更，纯修复发版（空条目版本，仅补齐 tag 序列）。
> **你需要做什么**：无需升级。

## [v0.3.6](https://github.com/cgartlab/men/compare/v0.3.5...v0.3.6) - 2026-09-02

> **TL;DR**：`--global` **完整全局安装 + 一键卸载**（补齐 v0.3.2 只注册 tui.json 未覆盖的完整全局能力）。
> **你需要做什么**：需要全局使用 Men 侧边栏时改用 `--global` / `--global-remove`。

### Added

- **install.mjs 全局安装/卸载**：新增 `--global` 完整全局安装（部署 agents/commands/skills 到 `~/.config/opencode`，含 opencode.json 与 TUI 注册，任意目录生效）；新增 `--global-remove` 一键卸载（删除部署资产 + 还原 opencode.json + 注销 TUI 插件）——补齐 v0.3.2 侧边栏全局化（仅注册 tui.json）未覆盖的完整全局能力

## [v0.3.5](https://github.com/cgartlab/men/compare/v0.3.4...v0.3.5) - 2026-09-02

> **TL;DR**：**工程化加固**（116 项测试基线 + code-hygiene 扫描防线 + 知识沉淀）；**MCP 归属回归 CC Switch**（`opencode.json` 移除全部 7 个 MCP 配置）；men-update 新增刷新 npm 缓存步骤解决侧边栏版本滞后。
> **你需要做什么**：**MCP 配置全部移到 CC Switch 管理**（此前仓库 `opencode.json` 越权携带过时 MCP 导致 MCP 大面积瘫痪，本次修正）；更新后请执行 men-update 第 4 步刷新缓存。

### Added

- **测试基线**：新增 `test/` 目录（`node:test` 零依赖），覆盖 verify / release / install / event / update-check / learning 六模块 116 项测试；`verify.mjs` / `release.mjs` / `install.mjs` 导出 `main` + 入口守卫，纯函数可单测
- **code-hygiene 扫描防线**：`verify.mjs` 新增空 catch / 无 timeout spawnSync / 裸 console.log 不可回归检查
- **知识沉淀**：`knowledge/patterns` 新增 3 篇 pattern（巡检勘察 / 可测性重构 / 质量扫描），`index.md` 收录

### Changed

- **MCP 归属回归 CC Switch**：`opencode.json` 移除全部 7 个 MCP 配置，回归纯 Agent 定位——MCP 由 CC Switch 统一管理（模型 / 密钥 / MCP 本地托管），修复仓库越权携带过时 MCP 配置导致的 MCP 大面积瘫痪
- **men-update 新增第 4 步**：更新后强制刷新 opencode npm 包缓存（删除 `@cgartlab/men@latest` 缓存），解决侧边栏版本号滞后不更新的问题
- **verify 退出码判定修正**：任何非零退出码一律视为 FAIL（不再误判），JSON 作为失败回退
- 依赖升级：`.opencode` `@opencode-ai/plugin` → 1.18.25；`site` astro → 7.2.9

### Fixed

- 7 个 tech-debt issue 修复：[#63](https://github.com/cgartlab/men/issues/63) console.log MEN_DEBUG 门控 / [#66](https://github.com/cgartlab/men/issues/66) update-check 超时常量 / [#67](https://github.com/cgartlab/men/issues/67) release 超时分支防御 / [#64](https://github.com/cgartlab/men/issues/64) 空 catch 分级日志

## [v0.3.4](https://github.com/cgartlab/men/compare/v0.3.3...v0.3.4) - 2026-08-31

> **TL;DR**：安装体验大修 —— 运行环境检测、进度反馈、配置自动备份（不再静默覆盖）、更友好的错误提示；修复 Windows 一键安装误关终端。
> **你需要做什么**：无。首次使用且未配置模型的用户，文档已明确引导先配置。

### Added

- **运行环境检测**：安装器自动检查 `opencode` 命令与模型配置，未配置模型时安装完成即预警（不再"装完显示成功、一启动就报错"）
- **安装进度反馈**：每步显示 `[1/6] → [6/6]` 进度，安装过程不再长时间无输出
- **全局安装**：`npx @cgartlab/men --global` 一键把侧边栏注册到任意目录（重启 OpenCode 生效）
- README 新增"3 秒看懂"快速定位；安装文档补齐全局安装、MCP 联网与密钥要求、`.env` 用途说明

### Changed

- **安装更安全**：在已有项目目录安装时，已有的 `opencode.json` / `AGENTS.md` / `.opencode` 配置自动备份（`.men.bak`），不再静默覆盖
- **错误提示更友好**：验证失败时直接说明哪一项未通过、如何修复；依赖未装好时明确提示"插件可能不可用"与修复命令，不再误报"安装成功"
- **配置更规范**：`opencode.json` 移除不符合官方 schema 的字段，避免首次启动配置告警
- 首次使用但未配置模型的新用户，文档明确引导先配置模型（不再被"可选跳过"误导）

### Fixed

- Windows 一键安装不再误关终端（`irm | iex` 管道下正常保留 PowerShell 窗口）
- 官网修正一处必然报错的 Windows 安装示例（带参数的管道安装）
- 一键脚本网络失败时提供中文修复引导（git clone / curl 场景）

## [v0.3.3](https://github.com/cgartlab/men/compare/v0.3.2...v0.3.3) - 2026-08-29

> **TL;DR**：**两个自动化插件**（men-verify 自动验证 + men-learn 自动学习）+ 全量 rebrand 为「Men Agent 团队」+ 删除手写调度器（−1433 行，转 OpenCode 原生插件架构）；`question` 工具启用交互式建议。
> **你需要做什么**：无。若你的文档引用了旧协议步数（9 步），现为 **10 步**。

### Added
- men-verify 自动化插件：写产物后自动跑 `verify.mjs` 五项机械验证
- men-learn 自动学习插件：任务完成后自动提取经验写入 knowledge/
- men 内置 `question` 工具启用：下一步建议改为交互式选择题

### Changed
- 全量 rebrand 为「Men Agent 团队」（agent/command 定义 8 处同步）
- 删除手写调度器 `src/`（−1433 行），转向 OpenCode 原生插件架构
- men-verify 从 `output.metadata.filePath` 提取路径（不再依赖 `input.args`）
- 站点文档同步品牌名与协议表述

### Fixed
- 插件 `console.*` 改为文件日志，消除 UI 输入区污染
- README/CHANGELOG/architecture 协议步数 9→10（与实际 `ultrawork.md` 一致）
- 修复 `check-event-kinds.mjs` 硬编码路径死脚本（改相对路径，任意位置可运行）
- `learn.mjs` 事件 type 对齐 14 种 KINDS 枚举（消除坏事件行）
- 站点：10 步编排 SVG 标签、技能包计数 14→15 修正

## [v0.3.2](https://github.com/cgartlab/men/compare/v0.3.1...v0.3.2) - 2026-08-28

> **TL;DR**：侧边栏**全局化**（`--global` 把 `@cgartlab/men` 注册进全局 `tui.json`），任意目录启动 OpenCode 都能看到 Men 侧边栏。
> **你需要做什么**：希望侧边栏全局可用时运行 `npx @cgartlab/men --global`。

### Fixed

- 侧边栏全局化：新增 `install.mjs --global`（把 `@cgartlab/men` 注册进全局 `tui.json`）；根 `package.json` 补 `exports["./server"]`/`exports["./tui"]` 与 `@opentui/*` 依赖，使 OpenCode 启动自动安装 npm 包后，**任意目录**都能显示 Men 侧边栏（仅改 tui.json，不触碰 CC Switch 管理的 opencode.json）

## [v0.3.1](https://github.com/cgartlab/men/compare/v0.3.0...v0.3.1) - 2026-08-27

> **TL;DR**：修复 OpenCode 侧边栏不显示 Men 配置（TUI 插件无目录自动发现，必须在 `tui.json` 显式声明）。
> **你需要做什么**：重新安装即可修复侧边栏不显示的问题。

### Fixed

- 修复 OpenCode 侧边栏不显示 Men 配置：新增 `.opencode/tui.json` 声明 TUI 插件入口（TUI 插件无目录自动发现，必须在 `tui.json` 显式列出），并补 `@opentui/*` 依赖（`@opencode-ai/plugin` 的 peer deps），安装器 `npm install --prefix .opencode` 自动安装

## [v0.3.0](https://github.com/cgartlab/men/compare/v0.2.1...v0.3.0) - 2026-08-27

> **TL;DR**：**npm 一行安装**（`npx @cgartlab/men` 完成脚手架+依赖+环境+端到端验证）+ 插件启动自动版本检查 + men-status / men-update 内置 skill；MCP 从 4 个可用补到 7 个全部可加载；删除孤儿配置。
> **你需要做什么**：重新安装以获取一键安装能力；MCP 补齐 transport 后需在 `opencode.json` 重新启用。

### Added

- men 插件启动自动检查版本更新（弹窗提示 + men-update / men-status 内置 skill）
- npm 一行安装：发布 `@cgartlab/men`，任意目录 `npx @cgartlab/men` 即完成脚手架+依赖+环境+端到端验证（package.json 加 `bin`/`publishConfig`，install.mjs 新增 scaffold 模式）
- men-status / men-update 内置 skill 纳入文档与技能计数（15 个技能包：ji×4/si×2/xun×3/chi×2/yi×2/men×2）

### Changed

- 文档一致性修正：事件数 9→14、MCP×3→×7、技能 13→15、plugin 版本 1.18.18→1.18.23、配置来源澄清（仓库 opencode.json 即运行时配置，全局仅显式存在时覆盖）、quickstart 硬编码路径通用化

### Fixed

- 安装指令准确性：install.sh/install.ps1 的 `<REPO_URL>`/`<INSTALL_URL>` 占位符硬编码为真实地址；install.astro 的 `rawBase` 由 `cgartlab/main` 修正为 `cgartlab/men/main`
- `.opencode/package.json` 纳入版本控制（移出 .gitignore），手动 `cd .opencode && npm install` 不再因缺 manifest 报错
- MCP 服务器补齐 transport：`fetch`/`memory`/`sequential-thinking` 补 `type:local`+npx 命令；`github-mcp-server` 补 `type:remote`+GitHub MCP 端点+token 头。7 个 MCP 全部可加载（原 4 个仅 `enabled:true` 被 OpenCode 静默忽略）

### Removed

- config/mcporter.json：未被 opencode.json 引用的孤儿配置（exa 已由 opencode.json 原生声明），删除并清理全部残留引用

## [v0.2.1](https://github.com/cgartlab/men/compare/v0.2.0...v0.2.1) - 2026-08-27

> **TL;DR**：**6 个 agent 角色定位重构** —— men 确立为唯一任务编排核心（子角色不直接互编）、si 转思考者与知识管理者、ji 强化代码与写作执行、yi 转文生图提示词工程、chi 补数据统计、xun 强化"不核实不输出"；删除与 CC Switch 冲突的全局同步脚本。
> **你需要做什么**：无（角色行为内部调整）；如你此前用 `scripts/sync-to-opencode.ps1`，改为通过 CC Switch UI 手动管理全局配置。

### Changed

- **6 个 agent 角色定位重构**（`.opencode/agent/*.md`）— **是什么**：men 确立为**唯一任务编排与分工核心**（子角色不直接互编、协作经 men 分发）；si 从"规划器"转向**思考者与知识管理者**（深度思考、多角度方案，写作移交 ji）；ji 强化代码与写作执行、**文本绝对精准**；yi 核心转为**文生图提示词工程**（多方案提示词 → 出图，视频列为开发计划）；chi 补充**数据记录/统计/市场分析**；xun 强化**不核实不输出**。**为什么重要**：角色边界与调用关系更清晰，路由不再歧义。**怎么用**：任务分派直接按新定位执行。
- **网站角色信息同步**（`site/`）— **是什么**：9 个站点文件 + README 的角色描述、路由表、协作拓扑图全部同步新定位；协作图**删除 si→ji/yi 直接连线**（协作经 men 分发）。**为什么重要**：站点展示与 agent 定义一致，避免误导。**怎么用**：访问站点角色页即可看到新定位。
- **换行符规范化**：新增 `.gitattributes`（`* text=auto`），Git 自动统一 CRLF/LF，无需手动维护。
- **技能计数修正**：14 → 13 个技能包（`si-content-write` 为历史空壳，移除；实际 si×2 / ji×4 / xun×3 / chi×2 / yi×2），AGENTS.md 与站点配置同步。
- **hyperplan 术语同步**：`.opencode/command/hyperplan.md`、README、men 意图门表的"访谈式规划"统一为"深度思考与方案规划"。

### Removed

- **scripts/sync-to-opencode.ps1** — 删除 OpenCode 全局同步脚本。原因：全局配置由 CC Switch 统一管理，脚本写入会与 CC Switch 冲突（`provider`/`mcp`/`instructions` 等字段被覆盖后又被 CC Switch 回滚）。替代方案：通过 CC Switch UI 手动管理 agent / skills / commands 的全局配置。

## [v0.2.0](https://github.com/cgartlab/men/compare/v0.1.0...v0.2.0) - 2026-08-21
<!-- 注：此日期为发布日（CHANGELOG 记录日）；对应 git tag `v0.2.0` 创建于 2026-08-22。 -->

> 🏷️ **TL;DR**：从代码仓库到可协作团队 —— 补齐全部 GitHub 开源基础设施（LICENSE / CONTRIBUTING / SECURITY / 模板 / CODEOWNERS / Dependabot / CI）+ 接入 M7 自主学习回路（learn/eval 脚本 + knowledge/ 知识库）。
> **你需要做什么**：无。推送后自动获得 PR 模板与 CI 检查；每次 `/ultrawork` 完成后系统自动沉淀经验到 `knowledge/`，无需手动整理。
>
> **为什么重要**：开源项目要有统一贡献规范（否则别人不知道怎么参与）；团队要有自动学习能力（否则同样的错误会重复犯）。

### ✨ Added（新增）

#### M5 文档完善

- **产品需求文档（PRD）**：`docs/PRD.md` — **是什么**：记录 men 团队"做什么、为什么做"的完整规格书，含 6+1 角色定义、四类意图判定、Wave 并行调度、双层验证等所有核心机制。**为什么重要**：这是新人理解"men 团队到底做什么"的第一入口，比翻代码快得多。**怎么用**：想了解团队全貌时直接读这里。
- **架构说明**：`docs/architecture.md` — **是什么**：技术实现层的说明文档，含协作拓扑、10 步编排流程图、验证体系、学习回路 mermaid 图，以及 D1–D17 共 17 条技术决策记录。**为什么重要**：架构图和决策记录能让你看懂"为什么这样设计"，避免重复踩坑。**怎么用**：改代码前先查技术决策表（ADR）。
- **快速上手指南**：`docs/guide/quickstart.md` — **是什么**：从安装到第一次跑 /ultrawork 的完整入门教程。**为什么重要**：新手不用自己摸索，照教程走就能跑通第一个任务。**怎么用**：含命令示例、技能表、事件审计查看方法、M7 使用指南。
- **里程碑进度**：`docs/guide/milestones.md` — **是什么**：M0–M7 每个里程碑的逐条验收详情。**为什么重要**：能看到每个阶段"做了什么、验证结果如何"，如 M2 单兵验收 5/5 通过、M4 机械验证测试记录。**怎么用**：对照它检查当前进度。
- **版本发布方案**：`docs/guide/release.md` — **是什么**：发布流程文档，说明语义化版本（major/minor/patch）怎么定、一键发布怎么操作。**为什么重要**：发布规范明确，版本号才不会乱。**怎么用**：发新版本前按它执行。

#### M6 GitHub 基础设施

- **GitHub 标准文档全套** — **是什么**：`LICENSE`（MIT 许可证，别人可以合法使用你的代码）、`CONTRIBUTING.md`（贡献指南，告诉别人怎么改代码）、`SECURITY.md`（安全策略，承诺 72 小时内响应漏洞报告）、`CODE_OF_CONDUCT.md`（行为准则，明确社区沟通规范）。**为什么重要**：开源项目缺了这些，别人不敢用、不敢改、不敢报 bug。**怎么用**：新手照着 CONTRIBUTING.md 就能参与贡献。
- **PR/Issue 模板** — **是什么**：`.github/PULL_REQUEST_TEMPLATE.md`（描述/自审清单/关联 Issue）、`.github/ISSUE_TEMPLATE/bug_report.md`（问题描述/复现步骤/环境信息）、`.github/ISSUE_TEMPLATE/feature_request.md`（功能描述/使用场景/影响角色）。**为什么重要**：模板强制填写关键信息，避免"说不清 bug"的低质量 Issue。**怎么用**：在 GitHub 新建 PR 或 Issue 时自动套用。
- **CODEOWNERS**：`.github/CODEOWNERS` — **是什么**：文件所有权自动分配规则，所有文件默认归属 @cgartlab。**为什么重要**：谁改了哪些文件、该找谁 review，系统自动指派。**怎么用**：无需手动指定 reviewer，GitHub 自动添加。
- **FUNDING.yml**：`.github/FUNDING.yml` — **是什么**：项目支持（打赏/赞助）渠道配置，当前为占位状态。**为什么重要**：这是开源项目可持续运转的经费入口。**怎么用**：正式发布后填入赞助链接即启用。
- **Dependabot 自动更新**：`.github/dependabot.yml` — **是什么**：依赖自动更新机器人，每月检查 `.opencode/` 下的 npm 依赖。**为什么重要**：依赖有安全漏洞或新版本时自动开 PR，不用人工盯着。**怎么用**：看到它开的 PR，跑一遍验证再合并。
- **CI 工作流**：`.github/workflows/ci.yml` — **是什么**：持续集成流水线，每次 push/PR 自动执行脚本语法检查 + verify + release dry-run + installer smoke。**为什么重要**：任何改动合入前自动验证，坏代码进不了主干。**怎么用**：提交代码后看 GitHub Actions 的 run 结果，全绿才算通过。
- **团队治理文档**：`docs/governance.md` — **是什么**：角色权限、决策流程、变更管理、发布策略的完整规范。**为什么重要**：多人协作没有规矩会乱，这份文档定义"谁说了算、怎么变更"。**怎么用**：发生角色/流程争议时以它为准。

#### M7 自主学习回路

- **学习循环入口**：`scripts/learn.mjs` — **是什么**：自动学习脚本，每次 /ultrawork 完成后从 events.jsonl 提取经验。**为什么重要**：这是团队"会成长"的关键——把历史错误和成功模式沉淀下来，下次不再犯。**怎么用**：无需手动调用，/ultrawork 第 10 步自动执行；结果按 type-A/B/C 分类写入 knowledge/errors/ 和 knowledge/patterns/。
- **学习分类规则**：`scripts/learn-rules.mjs` — **是什么**：纯机械规则判定表，决定一条事件属于哪种错误/模式类型。**为什么重要**：用代码规则而非 AI 判断分类，结果可复现、可审计。**怎么用**：支持 men.* 事件类型归一化，兼容 ultrawork 历史事件格式。
- **学习预算控制**：`scripts/learn-budget.mjs` — **是什么**：控制学习触发频率和范围的脚本。**为什么重要**：避免每次任务都做全套学习导致资源浪费，只在需要时触发。**怎么用**：内部被 learn.mjs 调用，无需手动操作。
- **评估指标计算**：`scripts/eval-metrics.mjs` — **是什么**：计算团队 KPI 的脚本，每次 /verify 完成后从 events.jsonl 统计 8 项指标。**为什么重要**：用数据衡量团队是否在进步（任务完成率/一次通过率/回归率/平均重试/技能使用率/知识沉淀率/错误重复率/学习效率）。**怎么用**：/verify 第 5 步自动运行，输出 JSON KPI。
- **评估报告生成**：`scripts/eval-report.mjs` — **是什么**：把 KPI 变成可读报告的工具。**为什么重要**：数字本身无意义，报告让它可理解、可决策。**怎么用**：在 eval-metrics 结果基础上生成 human-readable 报告。
- **团队知识库**：`knowledge/` 目录 — **是什么**：项目记忆中心，含 README.md（结构说明）、decisions/（3 条决策记录：M0/M6/M7）、patterns/（3 条协作模式）、errors/（1 条自动提取错误）。**为什么重要**：决策、模式、错误全部沉淀，新人也能看到团队踩过的坑。**怎么用**：需查"以前为什么这么定"时翻 decisions/。
- **自主学习架构文档**：`docs/learning-architecture.md` — **是什么**：学习系统的设计文档，讲四层认知模型（评估/认知/行为/记忆）、学习循环时序、各 agent 在进化中的角色边界。**为什么重要**：这是理解整个学习回路运转方式的理论基础。**怎么用**：想深入理解 M7 时读这篇。
- **MCP 工具扩充（×3 → ×7）** — **是什么**：新增 fetch / github-mcp-server / memory / sequential-thinking 四个工具。**为什么重要**：工具越多，agent 能做的事越多——抓网页、操作 GitHub、记长期记忆、做复杂推理。**怎么用**：配置在 opencode.json 的 MCP×7 中，角色按需调用。

### 🐛 Fixed（修复）

- **AGENTS.md 仓库状态**：M0–M6 全部完成、CI 描述更新、关键文件表扩充（+8 行）——之前状态停留在旧进度，会误导新人。
- **PRD 里程碑**：M5 状态改为 ✅ 完成，新增 M6 行和验收标准——文档与实际进度对齐。
- **architecture 目录树**：全量重写，新增 .github/、LICENSE、CONTRIBUTING/SECURITY/CODE_OF_CONDUCT、knowledge/、learn/eval 脚本等路径——之前缺失 M6/M7 新增文件。
- **architecture 决策表**：D13 状态改为"已落地"，新增 D16（自主学习已验证）和 D17（事件类型归一化）——决策记录补全。
- **release.md License 引用**：Apache-2.0 → MIT——许可证从 Apache 改为 MIT 后文档引用未同步。
- **milestones 总进度**：M5/M6 已收官，M7 验证清单——进度表与实现同步。
- **quickstart**：新增 M7 使用指南（Learn/Eval/手动查看/知识库）、GitHub 使用指南——入门文档覆盖新功能。
- **package.json**：version 0.1.0 → 0.2.0、license Apache-2.0 → MIT、新增 repository/bugs/homepage 字段、新增 learn/eval scripts——元数据与仓库状态一致。
- **opencode.json**：MCP×4 禁用工具全部启用（fetch/github/memory/sequential-thinking）、新增 version 字段——之前配置导致部分 MCP 工具不可用。
- **Issue 模板去重**：bug_report.yml / feature_request.yml 合并到 .md 版本，.yml 删除——避免两套模板冲突。
- **events.jsonl 格式兼容**：learn-rules.mjs 和 eval-metrics.mjs 均实现 men.* 前缀 → 标准事件类型映射——历史事件与新脚本格式对齐。
- **learn-rules 规则扩充**：新增 4 条规则（B4: REVISION_NEEDED、B5: gate.failed、B6: gate.passed with failures、C3: PARTIAL）——错误分类覆盖更完整。
- **eval-metrics 增强**：parseOutcome() 支持 JSON payload.passed/failed、checks 数组、纯文本关键词匹配——结果解析更鲁棒。
- **knowledge/decisions/** 补全历史决策条目（M0/M6/M7）——决策知识库完整化。
- **knowledge/patterns/** 初始模式库（verdict-revision / wave-parallel / event-type-inconsistency）——协作模式知识库上线。
- **errors/** 自动提取错误（verdict-revision-needed）——第一条自动学习的错误样本。
- **nul 清理**：删除 Windows 保留名文件，.gitignore 追加 nul——修复 Windows 环境下把 `nul`（保留设备名）误当文件名的坑。

### 🧰 工具脚本补充

- **scripts/fix-port-4096.ps1** — **是什么**：一键修复 OpenCode 端口 4096 被占用的脚本。**为什么重要**：端口被占是开发常见问题，手动杀进程易误伤，脚本安全修复。**怎么用**：OpenCode 报端口错误时运行它。
- **scripts/sync-to-opencode.ps1**（已废弃）— **背景**：早期用于把 agent/skills/commands 同步到 OpenCode 全局配置的脚本。**现状**：已删除，因为全局配置由 CC Switch 统一管理，脚本写入会与 CC Switch 冲突。**替代方案**：通过 CC Switch UI 手动管理 agent / skills / commands 的全局配置。

### 📋 验证结果（实际运行数据）

| 脚本 | 测试 | 结果 |
|------|------|------|
| learn.mjs ultrawork | ultrawork-20260815-213941 | type: B，1 action classified，错误写入 errors/error-*.md ✅ |
| eval-metrics ultrawork | ultrawork-20260815-213941 | total: 3，knowledge: 5 条，efficiency: 50% ✅ |
| eval-metrics verify | verify-1787295186835 | 100% pass rate，1/1 tasks ✅ |
| 全部 11 个脚本 | node --check | 全部通过 ✅ |
| ci.yml | 最近 5 次 CI run | 全部 success ✅ |
| chi judge | 7/7 核心文档验收 | 全部 PASS ✅ |

## [v0.1.0](https://github.com/cgartlab/men/compare/v0.1.0) - 2026-08-20
<!-- 注：此日期为发布日（CHANGELOG 记录日）；对应 git tag `v0.1.0` 创建于 2026-08-21。 -->

> 🏷️ **TL;DR**：首发 —— 6+1 Agent 团队系统。从零搭建 6 个角色 + 1 个编排者（门/思/记/持/艺/寻）的完整 Agent 团队框架。
> **你需要做什么**：`/ultrawork` 让团队并行干活，`/verify` 机械验证产物，`/hyperplan` 做深度规划。
>
> **为什么重要**：这是 men 的骨架，后续所有版本都在这个框架上长出来的。

### ✨ Added（新增）

#### M0 调研（2026-08-15）

- **OmO 编排机制调研**：`docs/research/oh-my-openagent.md` — **是什么**：对开源项目 OmO 的编排机制调研笔记，覆盖 ultrawork / Team Mode / IntentGate。**为什么重要**：站在巨人肩膀上提取了 12 条可复用设计模式，避免从零发明。**怎么用**：后续编排设计直接引用这 12 条模式。
- **Oma 机械验证调研**：`docs/research/oh-my-agent.md` — **是什么**：对 oma 项目的 gate / judge / events 机制调研笔记，提取 12 条设计模式。**为什么重要**：确立了"机械验证"的设计源头，后面整个验证体系都来自这里。**怎么用**：理解 verify/gate/event 三件套的设计时读它。
- **合成决策笔记**：`docs/research/00-m0-synthesis.md` — **是什么**：将 OmO 12 条 + oma 12 条合并去重，映射到 F1–F7 功能框架。**为什么重要**：这是整个项目的决策原点——验证哲学（机械优先）和角色路由策略都在这里定死。**怎么用**：重大变更前必读。
- **自主学习 SOTA 调研**：`docs/research/05-agents-autonomous-evolution-sota.md` — **是什么**：调研自主学习 Agent 架构的笔记。**为什么重要**：为 M7 学习回路提供了理论基础，说明学习系统不是临时起意。**怎么用**：想理解 M7 设计来源时读它。

#### M1 骨架（2026-08-15）

- **6 角色 Agent 定义**：`.opencode/agent/{men,si,ji,chi,yi,xun}.md` — **是什么**：门/思/记/持/艺/寻 6 个角色的完整定义文件。**为什么重要**：每个角色有 YAML frontmatter、CHARTER_CHECK（权责边界）、7 条全员红线、协作边界——团队分工从此制度化。**怎么用**：改角色定义时必须先 read 再 edit（仓库硬性要求）。
- **13 项技能包**：`.opencode/skills/` — **是什么**：ji×3（frontend-design/github/l1-verify）、si×3（content-write/knowledge/plan-compose）、xun×3（search/factcheck/rss-scan）、chi×2（invest/judge）、yi×2（design/imagegen），每个含 "Use when" 路由描述、反触发约束、分步骤工作流、模板。**为什么重要**：给每个角色配了"专业工具书"，让角色知道什么时候用什么技能。**怎么用**：技能描述自动触发，无需手动加载。
- **3 个自定义命令**：`.opencode/command/{ultrawork,verify,hyperplan}.md` — **是什么**：ultrawork 10 步编排协议、verify 双层验证协议、hyperplan 访谈式规划。**为什么重要**：把"团队协作流程"固化成命令，任何人/任何 agent 调用同一套协议。**怎么用**：在 OpenCode 里直接输入 /ultrawork 等命令。
- **3 个核心脚本**：`scripts/{verify,gate,event}.mjs` — **是什么**：verify.mjs（五项机械检查）、gate.mjs（白名单门禁）、event.mjs（events.jsonl 审计）。**为什么重要**：全部纯 Node 零依赖，环境要求极低，任何机器能跑。**怎么用**：/verify 命令自动串起三件套。

#### M2 单兵验收（2026-08-15）

- **5 角色独立任务全部通过（5/5）** — **是什么**：让 si/ji/xun/yi/chi 各独立完成一个代表性任务并记录产物。**为什么重要**：证明每个角色不是"纸面定义"，而是真的能独立干活。**怎么用**：产物在 docs/m2-acceptance/ 下——si 团队简介、ji skill 结构审计、xun AI 新闻简报、yi Logo 概念、chi 独立 Judge 报告（13/13 标准 PASS）。

#### M3 编排（2026-08-15）

- **Ultrawork 三路并行跑通** — **是什么**：一次任务同时派 3 路工作：si 写 800 字 AI 生图工具系列第二篇 + xun 查 3 条行业新闻 + xun 查黄金价格。**为什么重要**：验证了核心编排能力——多角色并行、互不阻塞，最后由 chi judge 复核。**怎么用**：这是 /ultrawork 工作方式的第一次完整演示。

#### M4 机械验证（2026-08-15）

- **双层验证体系** — **是什么**：verify.mjs 五项机械检查全 PASS 之后，chi 再以 fresh-context（全新上下文）独立 Judge。**为什么重要**：机械检查保证"基础正确"，fresh-context judge 保证"没有自卖自夸"。**怎么用**：/verify 命令自动走完两层。
- **识破"假完成"** — **是什么**：output-exists 检查发现 subagent 声称完成但实际没有产出文件。**为什么重要**：这是「机械优先」哲学的第一个实战战果——机器证据拦截了"嘴上完成"。**怎么用**：现在每次任务都会检查产物文件是否存在。
- **structure 误报修复**：verify.mjs 增加 strictFrontmatter 开关，非 .opencode/ 作用域 .md 跳过 frontmatter 检查。**为什么重要**：修复了把无关文档当 agent 定义检查的误报。**怎么用**：通过配置文件控制开关。
- **Gate 强化上限**：连续 5 次失败 → GATE_EXHAUSTED，报"卡住"。**为什么重要**：避免 agent 无限重试浪费资源，卡住就喊人。**怎么用**：看到 GATE_EXHAUSTED 说明任务需要人工介入。

#### 全平台安装与发布

- **一键安装**：`scripts/install.mjs` + `install.sh`（Linux/macOS）+ `install.ps1`（Windows）— **是什么**：全平台安装脚本，自动检测 Node ≥ 18、拉取仓库、安装依赖、生成 .env。**为什么重要**：环境搭建从"十几步"变成"一条命令"，新手上手门槛极低。**怎么用**：按系统运行对应脚本即可。
- **版本发布脚本**：`scripts/release.mjs` — **是什么**：SemVer bump + CHANGELOG 更新 + git tag 一键发布工具，支持 patch/minor/major/dry-run。**为什么重要**：发版流程标准化，版本号/日志/tag 不会脱节。**怎么用**：如 `node scripts/release.mjs minor`。
- **CHANGELOG.md**：本文件 — **是什么**：Keep a Changelog 格式的变更记录。**为什么重要**：每个版本"改了什么"一目了然，是项目演进的编年史。**怎么用**：每次发布新版本时在此追加条目。
