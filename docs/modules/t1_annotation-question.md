# T1 划线提问（文字 AI 链路）

> **状态**：📝 设计中（待用户确认）
> **版本**：0.1 | **最后更新**：2026-08-15
> **分类**：教学域（t_）
> **对应执行步骤**：MVP-I2（Step 2 划线提问，用户定序「先划线后语音」）

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现
- 代码路径：`SelectionAskPopover`（选中浮动条）、`ChatFlowPanel`（回答渲染）、划线 payload 契约 v4 `{section_id, chapter_id, section_title, quote}`
- 设计文档：`docs/UI_design_V2/UI_architecture/UI_COMP_SelectionAskPopover.md`、`UI_COMP_ChatFlowPanel.md`
- 可复用资产：**引用三级渐进**（内联角标 → hover 预览 → 点击跳原文，UX-2）、**引用护栏/grounding**（UX-3）、选中提问「不死」论证（open shadow getSelection 穿透）

### 0.2 harness 对应能力
- harness 会话 UI 原生渲染流式回答/工具事件/引用；`agent.followup()` 驱动
- 结论：**引用回链 = 回答中 `[[blockId]]` 标记 + 渲染层解析高亮**（b2 F04 已定义）；划线提问链路 = b2 选中捕获 + h1 ask() + harness 会话 UI 渲染

---

## 1. 概述

### 1.1 一句话描述
「划线即提问」：选中教材文字 → 浮动条【问 AI】→ 组装 AnchorContext → ask() 流式回答 → 引用可回链原文高亮 → 提问沉淀为学习痕迹。

### 1.2 解决的问题
1. 用户无需复述「我在问什么」——选中即锚点（产品定位核心）
2. 回答可信度——引用三级回链（UX-2）+ grounding 护栏（UX-3）
3. 提问不打断阅读心流——浮动条 + 底部抽屉多轮追问（UX-1）

### 1.3 在系统中的位置
教学域核心链路。上游：h2 focus-reader 选中捕获（AnchorContext）、h1 ask()；下游：f1 学习痕迹、s2 检索（按需）。与 t2 语音共享同一会话与锚点——**划线 = 选中块锚点（本模块 AnchorContext），无选中（语音）= h2 视口票据（ViewportTicket，h2 F08），两者在 h1 `ask()` 统一收敛**。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 选中捕获：文本选择 → 定位所属块 → 组装 AnchorContext（对齐 v4 + blockId） | 选区 | AnchorContext | 🔴 P0 |
| F02 | 浮动条：选中 → 【问 AI】【标记不懂】【高亮重点】 | 选区位置 | 操作条 | 🔴 P0 |
| F03 | 提问：AnchorContext + message → ask() → 流式回答渲染 | AnchorContext + message | 流式回答 | 🔴 P0 |
| F04 | 引用回链：回答 `[[blockId]]` → 三级引用（角标/hover/点击高亮 + 返回对话） | 回答文本 | 定位指令 | 🔴 P0 |
| F05 | 痕迹：划线/提问进左栏痕迹清单，点击回跳原文 | annotation | 痕迹条目 | 🔴 P0 |

### 2.2 输入契约

```ts
// 复用 b2 AnchorContext 契约（D-3）
interface AskInput {
  anchor: AnchorContext;   // { section_id, chapter_id, section_title, quote, block_id? }
  message: string;
}
```

### 2.3 输出契约

```ts
// 引用（b2 F04）
interface Citation { blockId: string; index: number; previewText: string }
// 痕迹条目（f1 联动）
interface Annotation {
  id: string; materialId: string; blockId: string;
  quote: string; type: 'ask'|'mark'|'highlight';
  createdAt: string;
}
```

### 2.4 副作用
写 conversation/message（含 anchor + type:text）；写 annotation 表（痕迹）；成本记录（C-7）。回答仅基于教材、无命中时明说「教材中没有相关内容」（grounding 纪律，UX-3）。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | b2（AnchorContext/回链）、h1（ask）、s2（按需检索） | |
| 被调用 | f1（痕迹）、harness 会话 UI（回答渲染） | |
| 数据 | annotation、conversation/message | |
| 可复用性 | 高——划线提问是「教材即边界」定位的核心体验 | |

---

## 4. 内部设计

### 4.1 核心流程

```
选中文字 → F01 AnchorContext（v4 契约 + blockId）
  → F02 浮动条【问 AI】
  → F03 ask(anchor, message) → 流式回答
  → F04 解析 [[blockId]] → 三级引用 → 点击回链高亮 + 返回对话
  → F05 痕迹落库 → 左栏清单
```

### 4.2 关键决策

| 决策 | 理由 |
|---|---|
| 引用三级渐进（UX-2） | 内联角标 [1][2] → hover 预览原文 → 点击跳原文高亮 → 「返回对话」回程 |
| grounding 护栏（UX-3） | 回答仅基于教材，检索无命中时明说「教材中没有相关内容」，零幻觉 |
| 底部抽屉多轮追问（UX-1） | 提问不打断阅读，答案在抽屉内可继续追问（MVP 简化：全屏双屏右对话区即追问处） |
| 痕迹即导航 | 划线/提问进左栏清单，点击回跳（F05） |

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| 选中跨块（跨两段） | 取起始块为锚点，quote 完整保留（b2 已定义） | 无 |
| 引用 blockId 找不到（投影漂移） | 按 content_hash 模糊匹配 → 找不到降级纯文本（b2 F06） | 无（静默降级） |
| ask() 失败 | error 事件 → 浮动条保留，可重问 | "回答失败，请重试" |
| 检索无命中 | 明说「教材中没有相关内容」 | 同左 |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 教学法切换（苏格拉底） | ask() mode 参数（UX-8，h1 已预留） | 默认直接讲解 |
| 保存到笔记（UX-4） | 痕迹条目「存笔记」动作，保留引用可点击 | 单向（划线→对话）先入 MVP |
| 标注导出 Markdown（N-3） | 痕迹清单导出 | 含章节/时间戳元数据 |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_select_capture | 选中文本组装 AnchorContext 字段对齐 v4 契约 |
| F02 | test_floatbar | 选中弹浮动条；点空白消失 |
| F03 | test_ask_stream | 回答流式渲染，基于锚点上下文 |
| F04 | test_citation_locate | `[[blockId]]` 解析 → 角标/hover/点击高亮 ≥80% 可定位；「返回对话」可用 |
| F05 | test_trace | 划线/提问进痕迹清单，点击回跳原文 |

**验收标准**：
1. 选中"货币是交换过程的必然产物"→ 问 AI → 回答基于该段上下文，字段齐全
2. 引用回链 ≥80% 可定位（MVP 验收指标）
3. 20 轮测试：单次提问注入 ≤2K tokens（D-1 纪律）
4. 痕迹清单点击回跳原文
