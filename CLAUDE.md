# CLAUDE.md — 智能助教系统（Harness 版）开发指引

> 每次会话自动加载。本项目工作模式迁移自 project01（该模式支撑了 990 次提交的稳定开发），按本文件的规则执行。

---

## 项目概述

**教材阅读器 + AI 助教**：以教材为产品本体、AI 教学为智能层的个性化学习系统。基于 DeepSeek Harness 插件化开发（模型 + Harness + 教学插件 = AI 家教）。

- 定位与产品：`ai-tutor-plan/02-prd.md`（PRD）· `04-learning-page.md`（学习页）· `05-textbook-format.md`（标准教材文档）
- 技术方案：`ai-tutor-plan/01-tech-stack.md`（TS 主栈 + Python 摄取微服务）· `00-feasibility.md`（分层可行）
- 执行计划：`ai-tutor-plan/10-implementation-plan.md`（**当前执行依据**）+ `06-execution.md`（顺序已修订：Step1 渲染 → Step2 划线提问 → Step3 语音 → Step4 RAG+分级 → Step5 发布生态）
- MVP 闭环：`ai-tutor-plan/07-mvp-prd.md`
- 工作模式来源：`E:\.claude\project01\CLAUDE.md` + `docs/modules/_dev_workflow.md`（探查时对照）

---

## 核心工作模式（必须遵守）

### 1. 说明书先行 —— 先有说明书，再实施
- 每个功能模块（插件）必须先在 `docs/modules/<模块ID>_<名称>.md` 写好模块说明书（模板见 `docs/modules/_TEMPLATE.md`）
- 说明书含功能契约（F01/F02… + 输入输出 + 副作用）与验收标准
- **用户确认说明书后，才允许写实现代码**。无说明书的实现 = 返工

### 2. 探查先行 —— 实施前先探查，减少重复探索
每实施一个模块，动手前**必须完成两类探查**并在回复中给出探查结论：
1. **project01 对应实现**：该功能在 project01 的代码路径、设计文档（`E:\.claude\project01\docs/flow_design/`、`docs/modules/`）、可复用的算法/数据模型/组件
2. **harness 对应能力**：`E:\.claude\project07\deepseek-harness\docs\cookbook/`（adding-a-tool / adding-a-package 等）与 `packages/` 对应源码，确认"官方怎么扩展、有没有现成轮子"
**探查结论必须写进模块说明书的 §0（探查结论）**

### 3. 文档同步 —— 改了代码必须同步文档
- 新增/修改模块 → 更新其说明书 + `docs/modules/_progress.md`
- 文档滞后 = 引入 bug。每次 commit 前检查受影响文档

### 4. 一个模块一个模块开发，每步可验证
- 按 `06-execution.md` 的步骤顺序，一个模块完成验收后再进入下一个
- 每模块的验收标准在说明书中预先定义（测试驱动验证）

### 5. AI 操作分级自检（每次代码变更完成后输出自检回执）
| 改动级别 | 定义 | 必须执行的检查 |
|---------|------|---------------|
| 小改动 | 单文件、≤20 行、不改业务逻辑 | 语法检查 + 相关测试 |
| 中改动 | 单文件、涉及业务逻辑、新增函数 | 类型检查 + 该模块测试 + 说明书对照 |
| 大改动 | 多文件、跨模块、API/契约变更 | 全量测试 + 说明书 §2 契约逐条对照 + 依赖检查 |

### 6. 测试强制规则
- 说明书 §2 每个功能点（F01…）必须有对应测试用例（功能测试覆盖矩阵）
- 新增功能 = 新增测试；无测试的实现不提交

### 7. 改插件流程（可插拔的操作化）
- **改一个插件前**：先从 profile 移除它（`dsh plugin --profile tutor remove <pkg>`）或停掉 harness——**绝不在一份「装配中加载、代码只改一半」的中间态下运行 harness**（分步删文件会留下 import 已删文件的状态，拖垮同进程的其他插件）
- **改完**：构建 + `dsh plugin add <pkg>` + 重启（client 改动可硬刷新，host 半改动需重启）
- **判定**：每次改动都要自问「这个插件现在拔掉，别人还正常吗？」——答案是「否」= 用了非官方依赖，重设计

---

## 核心开发原则（2026-08-15 定稿，实施铁律）

### 1. 插件隔离铁律（一切皆插件，与 harness 兼容）
1. **不修改** `deepseek-harness/vendor/`、核心包、任何 shipped 代码——一切经官方扩展点（微内核原则："No row modifies the loop"）
2. **前端复用 harness Client（官方扩展点 + better-sidebar 整合）**：文件管理交给 better-sidebar（目录树/预览/终端/Git）；本插件只经自有 `ctx.webServer` 路由 serve 标准教材站 + iframe `allow-same-origin`（禁脚本）渲染（锚点 + 划线 + 多页真跳转 + 视口票据）+ `shell.overlay` 挂轮盘，`betterSidebar.registerFileViewer` 仅作可选入口；**不拦截 ui-layout、不复刻 ctx.layout、不接管 root 槽**；视觉走 h3 设计系统（图标集 + 颜色对齐 `--dsw-alias-*`，不搬暖色、不混入自定义 SVG/硬编码色）
3. **平台服务独立**：DB/存储/摄取不进 harness 进程——经 HTTP Gateway 被工具调用
4. **out-of-tree 挂载**：我们的插件独立包 + 自有 profile + `cordis.patch.yml`，代码不进 harness 仓库；harness 升级 = 重装基座 + profile 原样挂载
5. **命名遵守官方角色词表**（Store/Registry/Gateway/Provider/Backend/Policy…，见 adding-a-package.md §3）
6. **可插拔铁律**：每个功能 = 一个独立 out-of-tree 插件，**只依赖 harness 官方扩展点（服务 / 槽 / 工具注册）**；禁止拦截、替换、复刻别的插件的内部实现（bundle 拦截、`ctx` 服务复刻、内部握手协议硬编码均属违规）。每份说明书 §2 声明「隔离性」：依赖哪些官方扩展点、提供哪些服务/槽、禁用后影响哪些模块（无 = 写「无，可独立拔除」）
7. **可发布铁律**：每个 out-of-tree 插件从创建起就是「可发布的完整插件」——`package.json` 必须带 `dsh.bundle.patch`（cordis.patch.yml）+ `dsh.client`（inject/platform）+ `files`（lib + cordis.patch.yml + README + LICENSE）+ `repository`（GitHub）+ `publishConfig.access: public` + `prepublishOnly`（自动构建）+ `peerDependencies`（`@deepseek-ai/*` 全 peer，绝不打进插件包）；`private` 必须为 false。发布 = `npm publish`，用户 `dsh plugin --profile <p> add <npm包名>` 一键装

### 1.5 插件交付标准（每个插件 = 一个独立目录 + 完整文件体系 + README 门面）

每个 out-of-tree 插件是一个独立目录，文件体系完整、可直接发布：

```
<plugin>/
├── package.json        # 可发布 manifest（dsh.bundle + dsh.client + files + repository + peerDeps + publishConfig，private:false）
├── cordis.patch.yml    # 装配 patch（insert 本包）
├── tsdown.config.ts    # 构建（node 半边 + client bundle）
├── tsconfig.json
├── src/index.tsx       # node 半边（host 职责，可空）
├── src/invariant.ts    # 运行时不变量（harness 要求）
├── src/client/         # client 半边（registerFileViewer / registerTab / slots.register）
├── lib/                # 构建产物（不提交，发布白名单）
├── README.md           # ★ 门面（见下）
├── LICENSE             # MIT
└── .gitignore
```

**README 是门面**——用户靠它判断「这插件是干嘛的、怎么用、边界在哪」，绝不能让名称靠猜。README 必须含 8 节：① 一句话定位 ② 功能一览（F01…） ③ 安装（`dsh plugin add <npm名>`） ④ 用法 ⑤ 作用域/隔离性（依赖哪些官方扩展点、提供哪些服务/槽、禁用影响） ⑥ 安全 ⑦ 已知限制 ⑧ License。参考 better-sidebar / modlens 的 README。

### 2. 模块隔离架构（harness 侧插件 + 平台服务独立）
- **tutor-bridge**（协议驱动，形态=ACP）：学习页 ↔ harness 唯一主接触面（session/event 消费 + agent.followup 驱动）
- **tutor-tools**（工具组）：get_anchor_context / read_section / search_knowledge / save_annotation 等
- **tutor-context**（注入策略）：L0 常注 + 条件使用指令（D-1 决策落地）
- **h2 focus-reader 专注阅读器 / h3 设计系统**：标准教材站（静态多页 HTML 无 JS）经自有 `ctx.webServer` 路由 serve + iframe `allow-same-origin`（禁脚本）渲染 + 锚点注入 + 划线 + 多页真跳转 + 视口票据；对话复用 harness 会话；betterSidebar 仅作可选入口（见 docs/modules/h2_focus-reader.md、h3_design-system.md）
- 平台服务：s1 存储 / s2 RAG / b1 摄取 / p1 发布——独立于 harness

### 3. 实施步骤（按 10-implementation-plan.md，用户可感知优先；顺序已修订）
Step 1 渲染 → Step 2 划线提问（先直连 DeepSeek 兜底）→ Step 3 语音（全双工 S2S）→ Step 4 RAG+分级 → Step 5 发布生态。每步有明确验收标准；Step 1 第一个动作 = 渲染技术选型论证（iframe vs Shadow DOM，已完成）。

### 4. 已定稿的关键决策（不可倒退，改动需用户确认）
- **数据飞轮是核心**：功能只是 DeepSeek 基座 + 教材展示 + AI 讲解；数据资产沉淀（引擎一教材创作生态 + 引擎二学生数据）才是差异化要点
- **语音必须全双工真实对话**（用户定调，朗读跟随废弃）：接豆包 S2S/Qwen-Omni；成本控制 C-1~C-7（3900 字符指令预算/语音记忆 10 轮/空闲 3min 暂停/S2S 按音频计费）
- **学习页不体现掌握度**（专注干净），掌握度统一在知识星图
- **存储四层双轨**：原始文件唯一真源（保真渲染）+ 数据库投影（AI 消费唯一源），blockId 对齐；发布=复制不是引用；删除分层语义
- **注入策略 D-1**：L0 轻量常注 + 工具按需取（agentic RAG，search_knowledge 工具接入）
- **锚点契约**对齐 project01 v4：`{section_id, chapter_id, section_title, quote}`
- **材料分级 L0-L2**：先可学再深度；清单=概念层捷径
- **教学法**：默认直接讲解，苏格拉底为可切换模式（Khanmigo 实证教训）
- **本地/云端仓库模型（git 式）**：本地仓库 = project07 真实目录（可读写），云端仓库 = 已发布课程（只读）；非创建者只能读云端，创建者「改本地 → 推送更新云端」
- **目录约定路由**：`courses/` 子目录内走摄取解析（可发布上云），外走原始预览；**material 表只存课程**，普通文件（代码/说明书）只预览不进表
- **发布 = 新版本 v2，不原地覆盖**：学习者数据挂旧版 blockId，改稿重发 = 发布 v2 新快照（v1 转 archived 存量可学）
- **设计系统（筛选移植）**：只搬 project01 的图标集 + 幽灵按钮基元 + 强制规则（中性资产）；颜色层复用 harness `--dsw-alias-*` 主题 token，不搬 Warm Mineral 暖色（见 h3_design-system.md）

---

## 技术栈与环境（本机已核实）

| 项 | 值 |
|---|---|
| Node.js | v24.16.0（满足 harness 要求 ^22.19 \|\| >=24） |
| pnpm | 11.5.0（harness 仓库用 `npx pnpm@11.7.0`） |
| harness | `deepseek-harness/`（v0.1.0-rc.5，本地已构建） |
| 新系统代码 | 待建（建议 `ai-tutor/` 目录，Next.js + TS） |
| Python | 摄取微服务保留（M3-1），版本随 project01 |

**网络注意**：本机无法直连 github.com —— git 操作走 `https://gh-proxy.com/https://github.com/...` 镜像；npm registry 可直连。

## 常用命令

```powershell
# harness（在 deepseek-harness/ 下）
npx pnpm@11.7.0 run build          # 构建全部包
npx pnpm@11.7.0 dsh web            # 启动 Web 控制台（:3080）
npx pnpm@11.7.0 run test           # 单元测试
npx pnpm@11.7.0 dsh --profile web --dump-config   # 查看可 patch 的配置树

# 探查 project01
# 模块设计文档: E:\.claude\project01\docs\modules\<模块ID>.md
# 流程设计文档: E:\.claude\project01\docs\flow_design\
# 模块进度:     E:\.claude\project01\docs\modules\_progress.md
```

## 模块分类（新系统插件分类体系）

| 前缀 | 域 | 示例 |
|---|---|---|
| `b_` | 教材域（导入/结构化/渲染） | b1_教材导入与渲染 |
| `t_` | 教学域（对话/划线提问/语音/掌握度/出题/小结） | t1_划线提问 |
| `h_` | harness 对接层（引擎接口/插件/preset/skill） | h1_引擎接口抽象 |
| `p_` | 平台域（认证/计费/用户） | p1_认证 |
| `f_` | 基础功能（痕迹/标注/设置） | f1_学习痕迹 |
| `s_` | 基础设施（存储/上传/DB） | s1_教材存储 |

## 文档索引

```
ai-tutor-plan/     ← 规划文档集（00 可行性 → 06 执行 → 07 MVP PRD）
docs/modules/      ← 模块说明书（_TEMPLATE.md 模板 + _progress.md 进度 + 各模块说明书）
ai-tutor/          ← 新系统源代码（待建）
deepseek-harness/  ← harness 源码（只读，不修改 vendor/ 和核心）
```

## 禁止事项

- 禁止在未写说明书的情况下直接实现功能
- 禁止修改 `deepseek-harness/vendor/`（上游同步目录）
- 禁止把新系统功能写进 harness 核心包（一切新功能 = 插件/独立包）
- 禁止在本工作区直接改 project01 的代码（探查只读；要复用先抄进新系统）
- 禁止使用 Google 系服务作为生产依赖（国内网络），语音/OCR 优先火山/阿里系
