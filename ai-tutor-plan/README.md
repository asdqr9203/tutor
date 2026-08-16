# 智能助教平台迁移规划（project01 → DeepSeek Harness）

> 2026-08-15 建立 · 规划文档集，按顺序阅读

| 文档 | 内容 | 状态 |
|---|---|---|
| [00-feasibility.md](00-feasibility.md) | 迁移可行性评估（分层可行，A/B/C 矩阵） | ✅ 已定稿 |
| [01-tech-stack.md](01-tech-stack.md) | 技术栈评估：TS/JS vs Python（9 域对比） | ✅ 已定稿 |
| [02-prd.md](02-prd.md) | 智能助教系统 PRD（capability-driven 重设计） | ✅ 草案 v0.1 |
| [03-modules.md](03-modules.md) | 功能模块拆解与迁移策略（M1–M4 + 顺序 + 出口标准） | ✅ 已定稿 |
| [04-learning-page.md](04-learning-page.md) | 学习页规格：教材阅读器核心体验（划线提问/双模式/锚点） | ✅ 已定稿 |
| [05-textbook-format.md](05-textbook-format.md) | 标准教材文档规格（核心工件：双视图 + 概念层 + 注入预算） | ✅ 草案 v0.1 |
| [06-execution.md](06-execution.md) | **新系统构建顺序（体验先行）**：Step1 学习页渲染 → Step2 划线提问+语音 → Step3 引擎迁移 | ✅ 已定稿（当前执行依据） |
| [07-mvp-prd.md](07-mvp-prd.md) | MVP 初稿（**已被 08 取代**，仅保留历史） | ⬜ 已取代 |
| [08-prd-v2.md](08-prd-v2.md) / [.html](08-prd-v2.html) | **PRD v2 定稿（现行开发依据）**：教材阅读器定位 + 新基座决策 D-1~D-10 + 15 项 UX 优化 + MVP 功能 v2 | ✅ 定稿（待用户审阅） |
| [09-market-analysis.md](09-market-analysis.md) / [.html](09-market-analysis.html) | **市场调研与差异化分析**：vs 微信读书/作业帮/豆包，三层论证 + 重心囚笼 + 市场数据 | ✅ 定稿（待用户审阅） |
| [styles.css](styles.css) | Warm Mineral 设计系统（HTML 版共享样式） | ✅ |
| [10-implementation-plan.md](10-implementation-plan.md) | **实施步骤计划（现行执行依据）**：插件方法论调研 + 模块隔离架构 + Step 1–5（渲染→语音→划线→RAG→发布）每步验收标准 | ✅ 已定稿 |

## 一句话结论

**可行，但分层迁移**：Agent 层（对话内核/技能/soul/记忆/轨迹）上移到 harness 插件（M1）；算法与内容层 TS 重写（M2）；中文教材摄取/OCR 与平台层保留 Python 微服务（M3）；语音按托管 API 路线可 TS 化。**主栈 TS/Node 成立，但非纯 JS**。

## 下一步（按 06-execution.md 执行）

**Step 1（1–3 天）**：HTML 教材上传 → 学习页渲染（四区布局 + 锚点注入，无 AI 依赖）
→ **Step 2a** 划线提问（锚点上下文注入 → 引擎接口 `ask(anchorContext)`）→ **Step 2b** 语音助教
→ **Step 3** harness 全面接入 + 按 03-modules.md 逐模块迁移

**当前状态（2026-08-15）**：08 PRD v2 与 09 市场分析已定稿并生成 HTML（用户阅读版），等待用户审阅确认后进入 b1 模块说明书 → MVP-I1 实施。

## 里程碑

M0 技术验证 → M1 对话内核迁移（F1–F5）→ M2 内容流水线（F6–F7）→ M3 学习增强（F8–F11）→ M4 桥接增强（F12–F15）
