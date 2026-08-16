# 03 · 功能模块拆解与迁移策略

> 日期：2026-08-15 · 上游：`00-feasibility.md`（分层可行）+ `01-tech-stack.md`（TS 主栈 + Python 摄取微服务）+ `02-prd.md`（P0–P2）
> 本文件是**逐模块迁移重写**的执行清单：每个模块给出迁移策略、来源、依赖、工作量与出口标准

---

## 1. 迁移策略总览

| 策略 | 含义 | 模块数 |
|---|---|---|
| **M1 · harness 插件原生** | 用 harness 能力直接承接（agent loop/preset/skill/session log/workflow），零自研编排 | 7 |
| **M2 · TS 重写** | 从 Python 1:1 移植到 TS（算法纯函数 / 服务逻辑），测试同步移植 | 6 |
| **M3 · Python 微服务保留** | 不可替代域（摄取/OCR/平台层），经 HTTP 桥接，**不迁移** | 4 |
| **M4 · 暂缓/可选** | 非 MVP，依赖 M1–M2 稳定后启用 | 4 |

## 2. 模块清单

### 2.1 M1 层 —— harness 插件原生（迁移收益最大）

| # | 模块 | 来源（project01） | 承载机制 | 依赖 | 工作量 | 出口标准 |
|---|---|---|---|---|---|---|
| M1-1 | **对话内核**（流式/工具事件/中断续写/SSE） | `services/agent/`（9.4k 行）、`routers/agent.py`（1190 行） | harness agent loop + session log（**删除自研编排**） | 无 | 3–5 人日 | 对话闭环与现网 A/B 对齐 |
| M1-2 | **Soul 人设**（9 个 → presets） | `prompts/souls/` | agent preset（cordis.yml） | M1-1 | 1 人日 | 9 个 preset 可切换 |
| M1-3 | **技能库**（41 个 → skills） | `prompts/skills/` | skill 注册表（frontmatter 自动注册） | M1-1 | 1 人日 + 转换器 | 41 skills 全量注册可用 |
| M1-4 | **对话记忆**（消息持久化 + 语义记忆 EMA） | `services/memory/`（2.5k 行） | 会话日志承载消息；语义提取为监听 `session/event` 的插件（异步 fire-and-forget） | M1-1 | 2 人日 | 记忆不阻塞主流程 |
| M1-5 | **教学轨迹/审计** | 无（新增能力） | trajectory 原生 + 教学摘要插件 | M1-1 | 2 人日 | 100% 会话可回放 |
| M1-6 | **上下文管理**（压缩/注入学生画像） | `services/agent/context_buffer.py`（I13） | session log + compaction + preset 上下文注入 | M1-1 | 1 人日 | 压缩触发与现网阈值对齐 |
| M1-7 | **权限/审批/工具注册** | `app/scripts/registry.py`（SCRIPT_REGISTRY） | `ctx.tools` 注册 + 权限分级（risk/timeout 沿用） | M1-1 | 1 人日 | 工具白名单等价 |

### 2.2 M2 层 —— TS 重写（算法/服务 1:1 移植）

| # | 模块 | 来源（project01） | 策略要点 | 依赖 | 工作量 | 出口标准 |
|---|---|---|---|---|---|---|
| M2-1 | **掌握度算法**（SM-2+认知熵、路径规划、学生画像） | `app/algorithms/`（15 文件） | 纯函数 TS 移植，**测试 1:1 移植**（vitest） | 无 | 2–3 人日 | 原 pytest 用例全绿 |
| M2-2 | **判题系统**（算法三路径 + LLM 主观题） | `services/teaching/`、`algorithms/answer_judge.py` | 算法移植 + LLM 判题做成 tool | M2-1 | 2 人日 | 判题准确率对比基线 |
| M2-3 | **自适应出题**（ZPD 难度） | `services/teaching/` | 算法移植 + 出题 tool | M2-1, M1-3 | 2 人日 | 难度曲线等价 |
| M2-4 | **课程生成流水线**（上传→章节→KP→卡片→题目→审查→发布） | `services/task/`（6.2k 行）、`pipeline_states.py` | harness workflow + 状态机插件（`ALLOWED_TRANSITIONS` 概念保留）；队列 BullMQ | M1-1, M2-3, M3-1 | 5–8 人日 | 全链路跑通一个真实教材 |
| M2-5 | **内容系统**（卡片模板注册表、版本化、多模态渲染） | `services/content/`（5.2k 行） | 前端组件复用（React→React）；模板注册表改 TS；渲染管线 TS 原生 | M1-1 | 3 人日 | 卡片渲染与现网一致 |
| M2-6 | **RAG 检索服务**（三层知识库 Raw/Compiled/Rules） | `services/knowledge/` | **pgvector** 复用现有 PostgreSQL；摄取结果由 M3-1 写入 | M3-1, M2-5 | 2–3 人日 | 检索召回与 Chroma 基线对照 |

### 2.3 M3 层 —— Python 微服务保留（不迁移，只桥接）

| # | 模块 | 现状 | 桥接方式 | 工作量 | 出口标准 |
|---|---|---|---|---|---|
| M3-1 | **文档摄取/OCR**（教材→Markdown/LaTeX，拍照/公式题） | `services/content/` 解析链 + rapidocr | 独立 Python 摄取服务（MinerU/Docling + PaddleOCR 3.5 + Pix2Text），HTTP API | 2 人日（封装现有代码） | 摄取质量 ≥ 现网 |
| M3-2 | **语音**（托管 API 路线优先） | `services/voice/`（3.3k 行） | 托管 S2S（豆包/Qwen）→ TS 直接集成；本地路线保留 Pipecat 服务 | 视路线 2–5 人日 | 首版只接托管路线 |
| M3-3 | **平台层**（认证/用户/计费/用量） | `routers/auth|users|billing|usage` | **原样保留**（FastAPI + PostgreSQL），业务表单一真源 | 0 | 不动 |
| M3-4 | **业务数据库**（36 表 + 70 迁移） | PostgreSQL 15 | **原样保留**；新增会话/记忆相关表增量迁移 | 0 | 不动 |

### 2.4 M4 层 —— 暂缓/可选（M1–M2 稳定后启用）

| # | 模块 | 说明 |
|---|---|---|
| M4-1 | 子代理分工（诊断/讲解/出题代理） | harness subagent 能力成熟后接入（PRD F13） |
| M4-2 | 第三方技能市场 | 插件化分发（PRD F14），依赖稳定版 API |
| M4-3 | 教学报告生成 | 会话日志 → 掌握度报告（PRD F15） |
| M4-4 | 语音本地化私有部署 | 仅当托管 API 不可行时启用（PRD F12 备选） |

## 3. 迁移顺序与依赖图

```text
M3-3/M3-4 平台层+DB（不动，全程底座）
   │
M0 · POC 验证（1–2 天，零代码改动）           ← 决策门：5 项验证通过才继续
   │
M3-1 摄取服务（独立，可最早并行）
   │
M1-1 对话内核 ──┬── M1-2 Soul ── M1-3 技能库
   │            ├── M1-4 记忆 ── M1-6 上下文
   │            ├── M1-5 轨迹
   │            └── M1-7 权限/工具
   │
M2-1 掌握度算法（可与 M1 并行）
   ├── M2-2 判题 ── M2-3 出题
   │
M2-4 课程流水线（依赖 M1-1 + M2-3 + M3-1）    ← 里程碑 M2
   │
M2-5 内容系统 ── M2-6 RAG（依赖 M3-1）
   │
M4-* 可选增强                                  ← 里程碑 M4
```

**并行原则**：M3-1、M2-1、M1-1 三条线可同时开工；M1 内部严格串行（内核→人设→技能→记忆）。

## 4. 里程碑 ↔ 模块 ↔ PRD 对照

| 里程碑 | 模块 | PRD | 出口标准 |
|---|---|---|---|
| M0 技术验证 | POC 插件 | §9 | 对话闭环 + 5 项验证通过 |
| M1 对话内核迁移 | M1-1 ~ M1-7 | F1–F5 | 与现网 A/B 质量对齐 |
| M2 内容流水线 | M2-4 (+M2-1/2/3) | F6–F7 | 真实教材全链路 |
| M3 学习增强 | M2-5/6, M3-1 | F8–F11 | RAG/测验/错题本上线 |
| M4 桥接增强 | M3-2, M4-* | F12–F15 | 语音/子代理/报告 |

## 5. 逐模块迁移通用流程（每个 M1/M2 模块执行）

1. **读源**：该模块的 project01 设计文档（`docs/flow_design/`、`docs/modules/`）+ 源码
2. **定契约**：模块接口 → TS 类型定义（Pydantic schema 1:1 映射）
3. **移植测试**：原 pytest 用例 → vitest（先红）
4. **实现**：TS 实现（或 harness 插件装配）
5. **对照**：跑移植测试 + 与现网行为对照（A/B 或数据对照）
6. **切换**：灰度开关（新对话走 harness，旧链路保留直至稳定）
7. **归档**：更新 `00-feasibility.md` 矩阵状态、本文件进度

## 6. 风险与对冲（模块级）

| 风险 | 涉及模块 | 对冲 |
|---|---|---|
| workflow API 不稳定 | M2-4 | 先做 workflow 单步 POC；失败则回退 BullMQ + harness 工具触发 |
| preset/skill 格式与预期不符 | M1-2/3 | 转换器先行 + 单个 skill 试跑 |
| 语义记忆行为差异 | M1-4 | 保留原 EMA 参数，插件内复刻 |
| pgvector 召回低于 Chroma | M2-6 | 保留 Chroma 服务作 A/B 对照（摄取侧仍 Python，成本低） |
| 桥接层故障 | M3-* | 桥接仅承载非主链路；主链路（对话）不依赖桥接 |

---
进度追踪：迁移每完成一个模块，更新本文件 §5 状态与 `00-feasibility.md` 矩阵。
