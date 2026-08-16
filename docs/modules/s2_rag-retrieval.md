# S2 RAG 检索服务

> **状态**：设计中（待用户确认）
> **版本**：0.2 | **最后更新**：2026-08-15（块级向量索引 + 邻块扩展/概念聚合 + 发布后云端检索链路）
> **分类**：基础设施（s_）
> **对应执行步骤**：MVP-I2（划线提问需要检索旁证时启用）

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现
- 代码路径：`services/knowledge/vector.py`（Chroma 内嵌向量库）、`f7_content_search`（ILIKE 精确 + Chroma 语义混合搜索，精确优先）
- 设计文档：`docs/modules/f7_content_search.md`
- 可复用资产：混合检索策略（精确 ILIKE 优先 → 语义降级 exact_only）、SearchHit 契约（snippet 高亮 ±80 字符、match_type、score）

### 0.2 harness 对应能力
- harness **无内建向量库 RAG**（有 web search/fetch，无向量检索）
- 两个标准接入点：`ctx.tools` 工具注册（`search_knowledge` 工具）＋ MCP client（RAG 做成 MCP server 时）
- 结论：**检索以工具形式接入 harness（agentic RAG，模型按需调用）——与 D-1 决策"L0 轻量 + 工具按需取"完全一致；向量存储选型为 pgvector（复用 PostgreSQL，`01-tech-stack.md` 结论）**

---

## 1. 概述

### 1.1 一句话描述
AI 助教"找内容"的能力：块内容向量化存 pgvector，以 `search_knowledge` 工具形式接入 harness，模型按需检索相关块作为回答旁证——AI 消费数据库投影的唯一检索通道。

### 1.2 解决的问题
1. 模型上下文有限且对话频率高——不能全文注入（检索替代预注入）
2. 回答需要旁证时"找到哪个块"——向量检索 + 精确检索混合
3. RAG 与 harness 的兼容形态——工具接入 vs 预注入管道（agentic RAG 是 harness 推荐形态）
4. 向量化的归属——embedding 生成在摄取管线，存储检索在数据库，harness 纯消费

### 1.3 在系统中的位置
基础设施层。上游：s1 投影层（blocks）、b1 摄取管线（embedding 生成触发）；下游：harness 工具（search_knowledge）、t1 划线提问的旁证检索。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 向量化管线：块文本 → embedding（批量异步）→ pgvector 写入；向量是索引不是存储，可重建 | blocks | vectors | 🔴 P0 |
| F02 | 语义检索：查询向量 → topK 相关块（含相似度阈值过滤） | query + materialId? | SearchHit[] | 🔴 P0 |
| F03 | 精确检索：ILIKE 关键词匹配（精确优先，对齐 project01 f7 策略） | query | SearchHit[] | 🟡 P1 |
| F04 | 锚点约束检索：优先在当前教材/章节/节范围内检索，范围外降权 | query + anchor | SearchHit[] | 🔴 P0 |
| F05 | harness 工具注册：`search_knowledge(query, anchor?)` 注册为 harness tool（或 MCP server 接入） | 工具调用 | 块文本 + blockId 引用 | 🔴 P0 |
| F06 | 检索结果引用化：命中块返回时携带 blockId（供 b2 回链定位） | SearchHit | 引用信息 | 🔴 P0 |
| F07 | 邻块扩展：命中块连同其同节相邻块一起返回（补全被拆开的论证） | blockId + 节 | SearchHit[] | 🟡 P1 |
| F08 | 概念层聚合：按概念检索时聚合 concepts.yaml 声明的多个块 | 概念名 | SearchHit[] | 🟡 P1 |

### 2.2 输入契约

```ts
interface SearchQuery {
  query: string;              // 检索语句（模型生成）
  materialId?: string;        // 限定教材（默认当前教材）
  anchor?: AnchorContext;     // 锚点约束（当前节优先）
  topK?: number;              // 默认 5
  threshold?: number;         // 相似度阈值（默认 0.6）
}
```

### 2.3 输出契约

```ts
interface SearchHit {
  blockId: string;            // 引用回链用
  content: string;            // 块文本
  score: number;              // 语义距离或精确匹配分
  matchType: 'exact'|'semantic';
  sectionTitle?: string;      // 上下文标注
}
```

### 2.4 副作用
写 vectors 表（可重建）；无用户可见副作用；检索日志（用量埋点，成本可观测）。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | s1（blocks 投影）、embedding 服务（火山/DeepSeek/本地） | |
| 被调用 | harness（工具）、t1（旁证检索） | |
| 数据 | PostgreSQL + pgvector | 复用现有数据库，不新增向量库服务（01-tech-stack 结论） |
| 可复用性 | 高——未来语义搜索/相关推荐复用同一检索服务 | |

---

## 4. 内部设计

### 4.1 核心流程

```
摄取管线 → F01 批量向量化（异步，blocks 变更触发增量）
模型调用 search_knowledge(query, anchor)
  → F04 锚点约束（当前节优先）→ F03 精确匹配（若有命中直接返回）
  → F02 语义检索 topK → F06 携带 blockId 返回
harness → 回答引用 [[blockId]] → b2 回链高亮
```

### 4.2 关键决策

| 决策 | 理由 |
|---|---|
| pgvector 复用 PostgreSQL | 不新增向量库运维（01-tech-stack 结论：持平可迁） |
| 精确优先，语义兜底 | project01 f7 已验证的策略（ILIKE 精确 + 语义降级） |
| 工具按需调用（非预注入） | harness 上工具是一等能力；检索延迟只在需要时发生 |
| 锚点约束检索 | 教材即边界——默认在当前节/章范围内找，范围外降权 |
| embedding 生成在摄取管线 | harness 纯消费；embedding 模型可随市场切换 |
| **块级向量索引（复用 block_id）** | 块是唯一结构化投影，向量索引复用同一 block_id——RAG 不在块外另切一套 chunk；回链/痕迹/掌握度/检索全对齐同一 id，检索命中的块 = 人看到的块 |
| **检索粒度可粗于块，命中回链块** | embedding 可在「块 + 节标题 + 相邻上下文」层生成（更粗、信息更全），但返回块原文 + block_id——粒度细在锚点、粗在检索 |
| **语义分块（非固定 token 滑动窗）** | 块边界 = 标题/段落/列表项/引用/公式/表格/对比栏/研讨题/hook，每块一个完整语义单元，绝不半句切开（截断风险低）；单块过大按句边界拆子块 |

### 4.3 分块 → RAG 关联（2026-08-15 定稿）

```text
切块（block，语义粒度，稳定 id，b1 摄取产出）
  → 向量化：每块生成 embedding → pgvector 列（block_id + embedding）   ← 本模块 F01
  → 检索：search_knowledge(query) → 命中 block → 返回块文本 + block_id（回链）
  → 邻块扩展（F07）＋ 概念层聚合（F08）→ 补全跨块论证，防语义截断
  → 发布：blocks（投影）+ vectors（索引）随原始文件一起复制上云（05 §7.4 发布=复制）
         → 学习者检索云端只读副本；原始文件仍是唯一真源，向量/投影可再生成
```

**三点澄清**：
1. **块是检索的锚点，不是另一套 chunk**——分块在摄取（b1）做一次，检索（s2）只消费，不重复切。
2. **跨块语义不截断的两条兜底**：邻块扩展（同节相邻块一起返回）+ 概念层聚合（concepts.yaml 的 blocks 字段显式列「一个概念涉及的多个块」）。
3. **发布后进知识库**：课程发布时 blocks + vectors 随原始文件复制上云，学习者端检索云端副本；投影/向量是可再生成派生数据（模型升级重新 embedding，不动用户数据）。

### 4.4 存储模型与插件边界（2026-08-15 定稿）

**① 长期 vs 临时**：向量**长期持久化**在 pgvector（检索性能常驻），但性质是**可再生成的派生数据**（原始文件才是唯一真源）；embedding 模型升级 → 重新向量化，不动用户数据。两者不矛盾。

**② 分层结构**：`material（课程）→ section（节）→ block（块）`——每块一个 embedding，检索按层级约束（当前教材 → 当前节 → 命中块，F04）。

**③ 隔离**：物理同库（一张 vectors 表）、**逻辑按 materialId 隔离**；默认检索限定当前教材，跨课需显式打开（materialId 可选参数）；发布后 vectors 随课程复制上云，课程间天然隔离。

**④ 插件边界**：数据表 + 向量管理在 **平台服务**（`ai-tutor` 独立进程，建表/迁移/向量化/索引）；harness 侧 **s2 是工具接入插件**（注册 `search_knowledge`，HTTP 调平台服务）——可独立拔插，拔掉后 harness 照常（仅失去检索工具）。DB 不进 harness 进程（铁律 #1）。

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| 向量未生成（新材料异步中） | 精确检索兜底；无命中返回"暂无相关内容" | 无 |
| 检索超时（>2s） | 取消语义检索，精确检索/空结果兜底 | 无 |
| embedding 服务不可用 | 向量化暂停 + 重试队列；检索降级精确 | 无 |
| 相似度全部低于阈值 | 返回空 + 模型据实说明"教材中没有找到相关内容"（grounding 纪律） | AI 明说不知道 |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 跨教材检索（全局知识库） | materialId 可选参数已预留 | — |
| RAG 服务 MCP 化（Python 摄取服务侧） | MCP server 形态与工具形态契约一致 | — |
| 重排（rerank） | SearchHit 加 rerankScore 字段（预留） | — |
| 多媒体检索（音视频转写块） | 块类型扩展后自动纳入 | — |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_vectorize | 块向量化后 pgvector 可查，重建幂等 |
| F02 | test_semantic_hits | 语义相关块 topK 命中，阈值过滤生效 |
| F04 | test_anchor_scope | 锚点约束下当前节块优先于其他节 |
| F05 | test_tool_register | search_knowledge 在 harness 中作为工具可见、可调用 |
| F06 | test_citation_carry | 命中携带 blockId，回链定位成功 |
| F07 | test_neighbor_expand | 命中块返回时连同同节相邻块；跨节块不混入 |
| F08 | test_concept_aggregate | 按概念检索聚合 concepts.yaml 声明的多个块 |

**验收标准**：
1. 划线提问"货币职能" → 工具检索命中第 3 讲相关块 → 回答引用可回链
2. 锚点约束生效：同教材内当前节块排前
3. 检索无命中时 AI 明说"教材中没有相关内容"（不幻觉）
4. 向量重建后检索结果一致
5. 检索命中的 block_id 与渲染线（人看到）的块一致（同一投影，无两套 chunk）
6. 跨块论证（一个论点散在多块）→ 邻块扩展/概念聚合能补全，不语义截断
