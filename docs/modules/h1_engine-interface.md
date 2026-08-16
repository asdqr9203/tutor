# H1 引擎接口抽象（ask）

> **状态**：📝 设计中（待用户确认）
> **版本**：0.1 | **最后更新**：2026-08-15
> **分类**：harness 对接层（h_）
> **对应执行步骤**：MVP-I2（Step 2 划线提问的引擎接入点；Step 3 替换直连为 harness）

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现
- 代码路径：`services/agent/agent.py`（1190 行 SSE 编排）、`routers/agent.py`、`h1_chatflow_adapter`（SSE 映射）
- 可复用资产：**引擎无关的「问」接口抽象思路**（chatflow 层隔离了模型/编排实现）；锚点上下文组装（v4 契约）
- 差异：project01 是「自研编排 + SSE」，本系统是「抽象一层接口，背后可切换 harness / 直连」——接口比 project01 更薄

### 0.2 harness 对应能力
- harness 原生：agent loop + session log + `agent.followup()` / `steer()` 驱动会话（协议驱动插件形态，ACP 为 worked example）
- 工具：`ctx.tools.register()` / `defineTool`（类型化工具）——`ask_with_anchor` 可做成工具
- 结论：**引擎接口做两层**：① 业务侧统一 `ask()`（引擎无关，前端只认它）；② 实现侧两套——`harnessAsk`（经 tutor-bridge 驱动 agent）与 `directAsk`（DeepSeek 直连兜底）。D-10 决策落地。

---

## 1. 概述

### 1.1 一句话描述
学习页唯一的「问 AI」接口：`ask(anchorContext, message) → stream`，引擎无关；背后可切换 harness（首选）与 DeepSeek 直连（兜底），前端与业务逻辑零改动。

### 1.2 解决的问题
1. harness v0.1 是 preview、API 无兼容承诺——引擎可替换是对冲，不重写前端（D-10）
2. 划线提问与语音共用同一引擎链路——接口统一，二者只差输入形态
3. 锚点上下文组装与注入预算纪律（D-1）集中在接口层，不在 UI 散落

### 1.3 在系统中的位置
harness 对接层核心。上游：t1 划线提问 / t2 语音（调用 ask）；下游：harness agent（tutor-bridge）或 DeepSeek 直连。与 tutor-context（注入策略）、tutor-tools（工具组）在 harness 侧协同。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 引擎无关接口 `ask()`：统一流式事件协议，输入可锚点（划线）或视口票据（语音/无选中） | AnchorContext \| ViewportTicket + message | AsyncIterable<AskEvent> | 🔴 P0 |
| F02 | 直连实现 `directAsk`：DeepSeek 直连（L0 常注 + 锚点上下文注入） | 同上 | 同 AskEvent | 🔴 P0 |
| F03 | harness 实现 `harnessAsk`：经 tutor-bridge 驱动 agent（工具 + preset） | 同上 | 同 AskEvent | 🟡 P1 |
| F04 | 引擎切换开关：配置项选择 harness / direct，前端无感知 | engine 配置 | 行为一致 | 🔴 P0 |

### 2.2 输入契约

```ts
// 对齐 project01 v4 契约（D-3）+ 块级扩展
interface AnchorContext {
  section_id: string;
  chapter_id: string;
  section_title: string;
  quote: string;            // 选中原文，≤2000 字符截断
  block_id?: string;        // 块级扩展（回链精度）
}

// 视口锚定上下文票据（h2 F08 产出，语音/无选中时用）——缩放无关、窗口恒定
interface ViewportTicket {
  bookId: string;
  pageId: string;                     // 当前页文件
  anchor: { blockId: string; sectionId?: string; sectionTitle?: string };
  windowBlockIds: string[];           // anchor ± K 块（K 常数，section 作用域）
  readingState: 'focus'|'preview'|'closed';  // 注入资格判定依据（h2 §4.6）
  selected?: { blockId: string; quote: string };  // 划线时优先级最高
}

type AskMessage = string;   // 用户问题/指令
```

### 2.3 输出契约

```ts
type AskEvent =
  | { type: 'thinking' }                         // 正在组织（UX-7 阶段文案）
  | { type: 'content'; delta: string }           // 流式正文
  | { type: 'tool_call'; name: string; input: unknown }  // 工具调用（harness 侧）
  | { type: 'citation'; blockId: string }        // 引用回链（[[blockId]] 解析后）
  | { type: 'done' }
  | { type: 'error'; message: string };
```

### 2.4 副作用
会话落库（harness session log 或直连的 conversation 表，均含 anchor + type 标记）；成本记录（C-7）。**注入预算纪律（D-1）**：L0 常注 ≤500 tokens，单次总注入 ≤2K tokens（工具结果除外）——由实现层保证，接口不感知。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | DeepSeek API（directAsk）/ harness agent + tutor-bridge（harnessAsk） | |
| 调用 | b2 锚点系统（AnchorContext 数据源）、h2 focus-reader（ViewportTicket 数据源） | |
| 被调用 | t1（划线提问）、t2（语音） | |
| 数据 | conversation/message 表（直连）或 harness session log | |
| 可复用性 | 高——语音、出题、小结等所有「问 AI」能力共用 ask() | |

---

## 4. 内部设计

### 4.1 关键决策

| 决策 | 理由 |
|---|---|
| **D-10 引擎可替换：接口薄、实现双轨** | harness v0.1 不稳定，最坏情况换引擎不重写前端与业务（PRD v2 D-10 定稿） |
| **Step 2 先直连、Step 3 换 harness** | 直连 30 行即可闭环划线提问，不阻塞于 harness 接入；接口不变，后续替换零前端改动（06-execution 兜底策略） |
| **注入预算集中在实现层** | D-1 纪律（L0 常注 + 工具按需取）是引擎实现细节，接口只传 anchor + message |
| **AskEvent 统一流式协议** | 直连与 harness 的流式事件映射到同一协议，前端渲染层只写一次 |

### 4.2 直连实现（Step 2，directAsk）

```
ask(anchor|ticket, message) →
  system = L0 常注（教材身份 + 锚点行 ~200 字符）
         + L2 锚定层（按输入取上下文，≤2K tokens）：
            划线：section_title + quote + 选中块前后相关块
            语音/无选中：ViewportTicket → get_anchor_context(windowBlockIds) 只取 K 块
  → DeepSeek chat.completions stream → AskEvent 映射
  → 回答中 [[blockId]] → citation 事件 → 前端回链高亮
```

> **视口化注入（L2 升级，2026-08-15 定稿）**：注入量 = 锚点 ± 固定 K 块，不随页面缩放变化——高频语音对话 token 消耗恒定可预测（1–4K），而非整讲 20K+ 全量注入。

> **注入资格（防上下文污染，2026-08-15 定稿）**：①划线（有 `selected`）= 显式意图，必注，无视 readingState；②语音/自由对话 = 仅 `readingState==='focus'` 注入视口正文，`preview`/`closed` 只保留 L0 教材身份（一行元数据）；③引擎侧对 focus 态做心跳校验（60s 无阅读活动 → 降级仅 L0）。

### 4.3 harness 实现（Step 3，harnessAsk）

```
ask(anchor, message) → tutor-bridge（ACP）驱动 harness agent
  → agent.followup(message + anchor 上下文)
  → 模型按需调用 read_section / search_knowledge 工具（tutor-tools）
  → session/event 流 → 映射 AskEvent → 前端
```

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| 直连 API key 缺失/超限 | error 事件，不重试 | "引擎暂不可用，请稍后重试" |
| harness 会话创建失败 | 降级 directAsk（若可用） | 同上 |
| 注入超预算（quote 超长） | quote 截断 2000 字符（D-3） | 无 |
| 流中断 | done 前连接断开 → 前端标记「已中断」，可重问 | "回答中断，可重新提问" |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 教学法切换（苏格拉底/直接讲解） | ask() 增加可选 `mode` 参数（UX-8） | 默认直接讲解 |
| 语音轮次复用 | ask() 不区分文字/语音；type 标记在会话层（D-2） | 接口不变 |
| 出题/小结/学习指南 | 复用 ask()（不同 system 注入） | AskEvent 协议不变 |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_ask_stream | ask() 返回 AsyncIterable，事件序列符合 AskEvent 协议 |
| F01 | test_ask_viewport_ticket | ask(ViewportTicket, msg) → 注入窗口 = anchor ± K 块（缩放无关），不随视口像素变化 |
| F02 | test_direct_anchor | 直连回答基于锚点上下文（引用选中块内容，非泛泛而谈） |
| F02 | test_injection_budget | 单次提问注入 ≤2K tokens（L0 常注 + 锚定层） |
| F03 | test_harness_ask | harnessAsk 经 agent 返回同 AskEvent 协议 |
| F04 | test_engine_switch | 切 harness↔direct，前端调用代码与渲染零改动 |

**验收标准**：
1. 选中"货币是交换过程的必然产物"→ ask() → 回答基于该段上下文
2. 引擎切换（直连↔harness）不改前端
3. 单次提问注入 ≤2K tokens（D-1 纪律）
