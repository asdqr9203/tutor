# 00 · 智能助教平台迁移可行性评估

> 日期：2026-08-15 · 评估对象：DeepSeek Harness v0.1（`deepseek-ai/deepseek-harness`，MIT）
> 迁移来源：project01（个性化 LLM 知识学习平台，Python/FastAPI + Next.js，生产运行中）
> 结论先行：**总体可行，但必须分层迁移 —— 不是"平台整体迁移"，而是"Agent 层上移、平台层不动、Python 专属能力外置为微服务"**

---

## 1. 评估方法

以 project01 的 8 大功能域为行、harness 已验证能力为列，逐域判定迁移等级：

- **A 级 · 直接可行**：harness 原生能力覆盖，迁移收益大、成本低（这正是自研代码最不稳的部分）
- **B 级 · 条件可行**：harness 可承载，但需自建插件/选型替代方案
- **C 级 · 保留外部**：harness 无法承载，必须保留为 Python 微服务或独立系统（桥接可行）

## 2. Harness 已验证能力清单（2026-08-15 本地构建核实）

| 能力 | 验证方式 | 备注 |
|---|---|---|
| Agent 主循环（turn/step 状态机） | `docs/architecture.md` | 流式、工具事件、续写原生支持 |
| 会话日志（append-only、可回放/分支/续写） | `packages/core/session` | "模型可见即已记录"运行时不变量 |
| 模型适配器（40+ 提供商） | `packages/llm` + dsh-base | DeepSeek 为默认适配器 |
| Skill 注册表 + 文件系统技能源 | `packages/skill/skill-filesystem` | frontmatter 风格，零代码扩展 |
| Agent Preset（每会话组合） | `packages/preset` | ≈ project01 的 soul 系统 |
| Plan mode（计划即日志状态） | `packages/plan` | ≈ Plan-Execute |
| Workflow（worker-thread provider） | `packages/workflow/workflow-worker-thread` | ≈ 课程流水线后台任务 |
| 权限/审批/沙箱（Windows ACL 链） | dsh-base + `sandbox-windows-acl` | win32 可用（受限令牌） |
| MCP 客户端 | `packages/mcp/mcp-client` | 与 project01 现有 MCP 集成对齐 |
| ACP server（自动化协议） | `packages/acp` | 外部程序驱动 harness |
| Python SDK（JSON-RPC over stdio） | `python/sdk` + `sdk-runtime` | **关键桥接**：FastAPI 可驱动 harness 子进程 |
| 上下文压缩/compaction | `packages/compaction` | ≈ I13 上下文缓冲 |
| 子代理（subagent） | `packages/subagent` | 教师/诊断等角色分工 |
| 工具系统（bash/pwsh/fs/subprocess/terminal/web/lsp） | dsh-base | Windows 走 pwsh 栈 |
| 设置/凭据/遥测 | dsh-base | LLM 配置、用量日志 |
| Web 控制台 UI | `packages/client-ui-*` | 聊天/轨迹/设置，非业务页面宿主 |

## 3. 功能域可行性矩阵

| # | 功能域（project01） | 规模 | 迁移等级 | Harness 承载方式 | 关键障碍 |
|---|---|---|---|---|---|
| 1 | **AI 助教对话内核**（agent.py 1190 行 SSE 编排、上下文缓冲 I13、记忆 F8、指令注册表） | 9.4k 行 | **A** | 原生：agent loop + session log + compaction + preset + skill | 无（这是 harness 的产品核心，语义完全对齐） |
| 2 | **Soul 人设 / 技能库**（9 souls、41 skills） | prompts/ | **A** | agent preset + skill 注册表（frontmatter 迁移） | 需编写 prompt 到 harness skill 格式的转换器（一次性） |
| 3 | **对话记忆**（conversation_messages + 语义记忆 EMA） | 2.5k 行 | **A** | 会话日志原生承载；语义记忆抽提做成插件（异步 fire-and-forget） | 旧数据迁移脚本 |
| 4 | **课程创建流水线**（bf_01~05 状态机、arq 队列） | 6.2k 行 | **B** | workflow 能力 + 状态机以插件实现（`ALLOWED_TRANSITIONS` 概念可保留） | workflow API 为 v0.1 新能力，需验证稳定性 |
| 5 | **学习引擎**（SM-2+认知熵、自适应出题、判题、错题本、星图） | 5.5k 行 | **B** | 算法纯函数 TS 重写（零依赖，可 1:1 移植）+ 判题走 agent 工具 | 算法验证需对照原测试（53k 行测试可移植） |
| 6 | **RAG 知识库**（Chroma 三层 Raw/Compiled/Rules） | services/knowledge | **B** | **pgvector 复用现有 PostgreSQL**（`01-tech-stack.md` 落定：持平可迁） | 摄取流水线由 Python 摄取服务承担 |
| 7 | **内容系统/卡片渲染**（多模态 fence、模板注册表、版本化） | 5.2k 行 | **B** | TS 重写 + 前端组件平移（React→React 可直接复用） | 前端是 Next.js，harness UI 非宿主 → 页面保留在 Next.js |
| 8 | **认证/用户/计费/用量**（JWT、商品、兑换码、llm_usage_logs） | ~3k 行 | **C** | 平台层：保留 PostgreSQL + Python 或 TS 重写，harness 之外 | harness 无多用户/业务账务概念 |
| 9 | **语音**（Pipecat v2、豆包 S2S、TTS、音色库） | 3.3k 行 | **C→A 可升级** | 托管 S2S API 路线 → TS 可承担；本地私有化 → Python 保留（`01-tech-stack.md` 结论 C） | WebRTC/官方 SDK TS 侧最成熟，按路线定 |
| 10 | **OCR / 文档解析**（rapidocr、pypdf、docx、epub） | content 子域 | **C（永久保留）** | Python 摄取微服务：MinerU/Docling + PaddleOCR 3.5 + Pix2Text，HTTP 调用 | **TS 无等价物**（unpdf 无 OCR/版式，`01-tech-stack.md` 结论 B） |
| 11 | **前端产品 UI**（Next.js 50k 行：教材阅读、星图、管理端） | 50k 行 | **A（保留）** | **不迁移**：Next.js 保留，对话后端切换为 harness（经 ACP/Python SDK/HTTP 网关） | — |
| 12 | **部署运维**（docker-compose 5 容器、nginx SSE/WS） | — | **B** | harness 作为独立容器接入现有 nginx；SSE/WS 反代配置沿用 | 单 Node 进程 vs 多容器编排的形态调整 |

## 4. 结论

### 4.1 总体判定：**可行（有条件）**

1. **核心命题成立**：本产品最不稳、最难维护的代码（SSE 编排、上下文压缩阈值、记忆去重、指令注册、状态机）正是 harness 的原生领域，迁移即"用社区维护的基座替换自研的血泪代码"，收益最大。
2. **边界清晰**：迁移范围 = 功能域 1–7（Agent 层 + 算法层 + 内容层）；保留范围 = 功能域 8–11（平台层 + Python 专属能力 + 前端 UI）。
3. **桥接存在**：`deepseek-harness-sdk`（Python 驱动 harness 子进程）+ ACP server + MCP client，三条桥使"FastAPI 保留 + harness 做 agent 引擎"成立。

### 4.2 前提条件（不满足则结论降级）

| 前提 | 说明 |
|---|---|
| P1 | harness 社区动量保持（v0.1 起 50k+ stars）；若 3 个月内无稳定版且核心 API 反复破坏，暂停迁移等待 |
| P2 | 语音/OCR 先按 Python 微服务保留（避免首版范围失控） |
| P3 | 平台层（认证/计费/用户）不迁入 harness，长期维持 PostgreSQL 单一真源 |
| P4 | 前端 UI 不迁入 harness Web 控制台；产品体验层继续由 Next.js 承担（**已修订 2026-08-15**：改为「复用 harness Client 官方 `conversation.view` 槽 + 全屏双屏」，不拦截不复刻，见 10-implementation-plan §2 与 h2/h3 说明书） |

### 4.3 不可行/不建议的范围（明确排除）

- 把整个多用户平台搬进 harness（范式不匹配：单用户运行时 vs 多用户 SaaS）
- 用 harness 的 Web UI 替代 Next.js 产品页（它是 agent 控制台，不是业务页面宿主）
- 在 v0.1 阶段就全量押注（breaking changes 无兼容承诺，需插件隔离 + 逐步迁移对冲）

## 5. 判定

✅ **进入 PRD 阶段**（约束：上述 P1–P4 为前提）。PRD 将以"harness 能力边界内的智能助教系统"为产品形态，而非 project01 的逐功能平移。

---
关联文档：`01-tech-stack.md`（技术栈评估）→ `02-prd.md`（PRD）→ `03-modules.md`（模块拆解与迁移策略）
