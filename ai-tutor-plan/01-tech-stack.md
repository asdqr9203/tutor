# 01 · 技术栈评估：智能助教功能域 TS/JS vs Python（2026-08）

> 评估问题：智能助教系统的功能要求下，用 JavaScript/TypeScript 技术栈实现是否反而更好？
> 方法：9 个功能域逐项对比 2026 年生态现状（经网络调研核实，来源见文末）
> 结论：**主栈 TS/Node 成立（对话/流式/前端/编排域 TS 明显更好）；但存在两个 Python 不可替代域（中文教材摄取、OCR/公式识别），必须保留 Python 微服务** —— 即"全 TS 化"假设部分成立

---

## 1. 功能域逐项对比

| # | 功能域 | TS 侧方案（2026 活跃） | Python 侧方案 | 判定 |
|---|---|---|---|---|
| 1 | **Agent 编排** | Vercel AI SDK v6、Mastra v1、OpenAI agents-js、Claude Agent SDK（TS 一等公民） | pydantic-ai v2.0（2026-06）、LangChain 1.0 LTS | **TS 更活跃**：交互式对话产品 4 个官方/准官方框架同台；Python 仅在长周期自治 Agent 上领先 1–2 季度 |
| 2 | **流式/SSE/WS** | Node 原生 ReadableStream + EventSource，Hono 12.1万 req/s | sse-starlette 生产级但处处需补配置（keepalive/代理） | **TS 明显更好**：吞吐 1.5–2×，心智负担低 |
| 3 | **对话 UI / 多模态渲染** | TS 原生（React + SSE 同栈），Vercel AI SDK 封装 LLM 流为标准模式 | 前后端跨语言，类型不同构 | **TS 更好** |
| 4 | **RAG 向量检索（在线）** | pgvector（`pgvector-node` + 现有 Postgres）、LanceDB（Rust 内核 napi）、Qdrant TS | Chroma 内嵌、FAISS（无 TS 等价物） | **持平**：向量库本身两边打平；检索质量取决于 embedding 与切块策略，与语言无关 |
| 5 | **文档解析（中文教材/扫描 PDF/公式）** | 仅 unpdf（无 OCR、无版式、扫描件静默空文本）；MinerU 只有云 API SDK | MinerU（OmniDocBench 95.69，109 语种 OCR+公式→LaTeX）、Marker 2（数学最强）、Docling（MIT，表格最强） | **Python 完胜，无悬念**：TS 无本地等价物 —— **这是全 TS 方案真正的短板** |
| 6 | **OCR + 数学公式识别** | tesseract.js（20 年前引擎，中文落后 5–15 字符点）；PaddleJS 停更 | PaddleOCR 3.5（PP-OCRv5 五合一，精度 +13pt）、Pix2Text/LaTeX-OCR | **Python 唯一现实选项**：TS 侧无严肃数学 OCR |
| 7 | **实时语音（托管 API 路线）** | OpenAI Realtime TS SDK、LiveKit Agents TS v1.4、Deepgram v5 GA；WebRTC 原生 | Pipecat v1.4（2026 冷启动 0.3s） | **TS 更好**：WebRTC + 官方 SDK 最成熟；豆包类 S2S 走托管 API 时 TS 集成成本低 |
| 8 | **实时语音（本地/私有化）** | whisper.node 绑定可用，中文弱 | FunASR-Flash（中文 ASR 事实标准）、CosyVoice、Qwen-Omni | **Python 明显强**：中文语音事实标准全在 Python |
| 9 | **后台任务/队列** | BullMQ v6（2026-08，可插拔 Redis、Postgres 后端、FlowProducer DAG）、Inngest | arq（2026 社区第一）、Celery（重） | **持平**：I/O 密集 LLM 任务两者均优；主栈为 TS 时选 BullMQ |
| 10 | **性能** | Node 单核 I/O 1.5–2×；LLM API 延迟 500ms–3s 下语言非瓶颈 | uvloop 拉近但追不平 | **Node 略优**；本地模型推理（whisper/PaddleOCR）由 C++ 内核决定，与宿主语言无关 |

## 2. 对本产品（AI 家教）的三个关键结论

### 结论 A：核心体验域 TS 实现效果更好 —— 用户的假设在此成立 ✅
对话（SSE 流式 + 工具事件 + 中断续写）、多模态卡片渲染、前端产品层、后台任务队列——这些是本产品的**主链路**，2026 年 TS 生态（Vercel AI SDK / Mastra / BullMQ / React）在活跃度、开发效率、流式体验上均优于或持平 Python，且 **harness 本身就是 TS**——主栈统一意味着类型共享、一套代码、AI 编程工具（Claude Code 类）对 TS 的生成质量最高。原 project01 中"Python 写 agent 编排"的优势项（pydantic-ai）已被 TS 侧追平甚至反超。

### 结论 B：中文教材摄取域 Python 不可替代 —— 必须保留 Python 微服务 ❌
本产品的**核心输入是中文教材**（PDF/扫描件/公式/表格）。TS 侧（unpdf）对多栏、表格、标题层级、扫描件均不可用；MinerU/PaddleOCR 系是唯一现实选项。全 TS 化在此域**不成立**。

### 结论 C：语音按路线分流 🎯
- 走**托管 S2S API**（豆包/Qwen-Omni/OpenAI Realtime）→ TS 集成更好（WebRTC 官方 SDK），可完全 TS 化
- 走**本地私有化** → Python（FunASR + Pipecat）保留

## 3. 目标技术栈蓝图

```text
┌─ 主栈（TS/Node，占 ~85% 功能）────────────────────────┐
│ DeepSeek Harness（agent 引擎 + 插件集）               │
│   · 对话内核/技能/preset/记忆/轨迹 —— harness 原生    │
│   · 掌握度算法/判题/内容系统 —— TS 重写（纯函数）     │
│   · 课程流水线 —— harness workflow + BullMQ（可后移） │
│ Next.js 前端（保留） · RAG：pgvector 复用现有 Postgres │
│ 语音（托管 API 路线，可选）：LiveKit/豆包 TS SDK      │
└──────────────────────────────────────────────────────┘

┌─ Python 微服务（占 ~15%，摄取域）─────────────────────┐
│ 文档摄取服务：MinerU / Docling（教材→Markdown/LaTeX） │
│ OCR 服务：PaddleOCR 3.5 + Pix2Text（拍照/公式题）     │
│ 平台层后端（认证/计费，可继续用 FastAPI）             │
│ 桥接：HTTP API + 消息队列（BullMQ→arq 或直接 HTTP）  │
└──────────────────────────────────────────────────────┘
```

**选型要点**：
- **RAG 用 pgvector** 而非新增向量库——复用现有 PostgreSQL（可行性矩阵 #6 由"待定"落定为 B 级：**持平可迁**）
- **文档摄取/OCR 微服务化**：#5/#6 从"C 级"落定为"**C 级（永久保留 Python）**"，经 HTTP 调用
- **语音**：#9 由"先按 C 定"修订为"**C→A 可升级**"：托管 API 路线下 TS 可承担，本地路线留 Python
- 测试：vitest 1:1 移植 pytest 用例（53k 行 Python 测试中算法/契约类可平移）

## 4. 对"全 JS 实现"假设的最终判定

| 假设 | 判定 |
|---|---|
| "对话/流式/前端用 JS 效果更好" | ✅ 成立（且 harness 就是 TS，顺理成章） |
| "RAG 用 JS 可行" | ✅ 成立（pgvector/LanceDB，持平） |
| "语音用 JS 可行" | 🟡 视路线：托管 API 成立；本地私有化不成立 |
| "中文教材解析/OCR 用 JS 可行" | ❌ 不成立（MinerU/PaddleOCR 无 TS 等价物） |
| **整体结论** | **TS 主栈 + Python 摄取微服务的混合架构是最优解** —— 放弃"纯 JS"执念，换来主链路 85% 功能单栈化 |

---
来源（2026-08 检索）：[Vercel AI SDK](https://github.com/vercel/ai/releases) · [Mastra](https://github.com/mastra-ai/mastra) · [pydantic-ai v2](https://github.com/pydantic/pydantic-ai/releases/tag/v2.0.0) · [BullMQ changelog](https://docs.bullmq.io/changelog.md) · [unpdf](https://github.com/unjs/unpdf) · [Docling vs Marker 对比](https://pdfmux.com/blog/docling-vs-marker/) · [Marker 2 vs MinerU](https://techsparking.com/datalabs-marker-2-vs-mineru-docling-and-liteparse-76-0-on-olmocr-bench-at-5x-minerus-throughput/) · [PaddleOCR 3.5](https://www.paddleocr.ai/v3.5.0/index.html) · [Pix2Text](https://github.com/breezedeus/Pix2Text) · [OpenAI Realtime vs Pipecat TS](https://vadimall.com/posts/openai-realtime-vs-gemini-live-vs-pipecat-voice-ai-typescript) · [LiveKit Agents](https://github.com/livekit/agents) · [pgvector vs sqlite-vec](https://llbbl.blog/2026/04/26/pgvector-vs-sqlitevec-you-probably.html) · [向量库 2026 深度对比](https://www.youngju.dev/blog/culture/2026-05-16-vector-databases-pinecone-weaviate-qdrant-milvus-pgvector-lancedb-chroma-faiss-2026-deep-dive.en) · [Node vs Python AI 后端 2026](https://dev.to/krunal_groovy/nodejs-vs-python-for-ai-backends-in-2026-a-practical-decision-guide-2dpn)
