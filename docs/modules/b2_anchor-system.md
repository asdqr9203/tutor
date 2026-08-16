# B2 锚点系统

> **状态**：✅ Step 1 最小版已测试（用户已确认说明书；F01 锚点注入/F02 映射表/F03 选中捕获已验收，F04 引用回链/F05 痕迹回跳/F06 重建校验属 Step 3）
> **版本**：0.2 | **最后更新**：2026-08-15（§4.3 渲染选型论证完成：保真线 iframe / 生成线 Shadow DOM 分层并存）
> **分类**：教材域（b_）
> **对应执行步骤**：MVP-I1

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现
- 代码路径：`docs/flow_design/v4_textbook_refactor_plan.md`（P4 已上线：包内桥上报选区→浮层问 AI→节字段 payload）、`docs/flow_design/v5_course_container_plan.md`（C9 契约：data-section-id 必填）
- 设计文档：`docs/modules/i19_position_pointer.md`（视口指针）、`c9_course_container.md`（节渲染容器）
- 可复用资产：**划线提问 payload 契约 `{section_id, chapter_id, section_title, quote}`（2000 字截断）——v4 已上线 + v5 延续，直接对齐**；选中提问"open shadow DOM getSelection 穿透"的选型论证

### 0.2 harness 对应能力
- harness 会话日志可承载锚点字段（消息事件的 anchor 字段）
- 结论：**锚点契约对齐 project01 v4（不发明新字段）；块级 block_id 为本系统扩展（v4 是节级，我们增加块级用于回链精度）**

---

## 1. 概述

### 1.1 一句话描述
渲染线与 AI 线的对齐系统：为每个内容块生成稳定 block_id（DOM 锚点 + 数据库锚点双向对应），承载划线选中、引用回链、痕迹回跳——所有用户数据与 AI 引用的挂载点。

### 1.2 解决的问题
1. 划线提问要定位到"书里哪个位置"——块级稳定锚点
2. AI 回答引用要回链正文高亮——数据库 block_id ↔ DOM 锚点映射
3. 渲染层换形态/存储层换格式，用户数据不受影响——稳定 ID 挂载
4. 选中提问契约字段需要与已有实践对齐（project01 v4）

### 1.3 在系统中的位置
教材域核心。上游：b1 结构化产出块；下游：t1 划线提问、s2 检索、f1 痕迹、渲染层回链——全部经锚点寻址。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 锚点注入：渲染时给内容块注入稳定 id（DOM `data-anchor` + 数据库 blockId 一致）；HTML 保真渲染走注入包装节点不破坏原样式 | 渲染文档 | 锚点化文档 | 🔴 P0 |
| F02 | 锚点映射表：blockId ↔（materialId, sectionId, chapterId, sectionTitle, order）映射维护 | 结构化结果 | anchors 表 | 🔴 P0 |
| F03 | 选中捕获：文本选择 → 定位所属块 → 组装 AnchorContext（对齐 v4 契约 + blockId） | 选区 | AnchorContext | 🔴 P0 |
| F04 | 引用回链：AI 回答中的 `[[blockId]]` 标记 → 渲染层解析 → 正文对应块高亮滚动定位 | 回答文本 + 锚点映射 | 定位指令 | 🔴 P0 |
| F05 | 痕迹回跳：学习痕迹清单条目点击 → 定位原文位置并高亮 | annotationId | 定位指令 | 🟡 P1 |
| F06 | 锚点稳定性保证：投影重建后 blockId 不变（稳定规则：material 内顺序号 + 内容 hash 校验）；重建时失配告警 | 重建投影 | 校验结果 | 🟡 P1 |

### 2.2 输入契约

```ts
// 对齐 project01 v4 已上线契约（D-3 决策）
interface AnchorContext {
  section_id: string;
  chapter_id: string;
  section_title: string;
  quote: string;              // 选中原文，≤2000 字符截断
  block_id?: string;          // 块级扩展（比节更精确时使用）
}
```

### 2.3 输出契约

```ts
interface LocateResult {
  blockId: string;
  domPath?: string;           // 渲染层定位路径（HTML 保真渲染时）
  highlightText?: string;     // 高亮片段（模糊匹配时）
}
```

### 2.4 副作用
写 anchors 表；DOM 注入（无持久副作用，可重注入）；回答文本解析（无副作用）。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | s1（投影数据）、渲染层（DOM） | |
| 被调用 | t1（AnchorContext）、s2（锚点约束检索）、f1（痕迹挂载）、渲染层（回链） | |
| 数据 | anchors 表（s1 投影层之一） | |
| 可复用性 | 高——所有渲染形态（教材/文章/清单/题卷）共用同一锚点系统 | |

---

## 4. 内部设计

### 4.1 核心流程

```
b1 结构化 → F02 锚点映射表（数据库）
渲染 → F01 DOM 锚点注入（与数据库 blockId 一致）
用户选中 → F03 AnchorContext（v4 契约 + blockId）
AI 回答含 [[blockId]] → F04 定位 DOM → 高亮滚动
```

### 4.2 关键决策

| 决策 | 理由 |
|---|---|
| 锚点契约对齐 v4 字段 | 语义相同、契约有据，不发明新字段（D-3 决策） |
| blockId = 稳定顺序号 + 内容 hash 校验 | 投影重建后锚点不漂移；hash 失配告警 |
| 渲染技术选型 = iframe（srcdoc + sandbox 禁脚本 + 锚点注入） | **选型论证已完成（2026-08-15，见 §4.3）**。保真渲染线（用户上传文件）选 iframe；AI 生成线（引擎一创作）未来走 Shadow DOM 节级容器——分层并存，各取所长 |
| HTML 保真 + 块投影双轨 | 保真靠原文件渲染，锚定靠投影——通过 blockId 对齐（POC 已验证 iframe 注入方案） |
| **发布副本 blockId 版本化（v2）** | 发布 = 复制会换 materialId → blockId 全变。MVP 采用「学生只学习已发布副本、标注/掌握度只挂副本 blockId」；创作者改原稿重发 = 发布 v2 新快照（v1 转 archived 存量可学），**不原地覆盖**。`content_hash` 字段作为未来「内容寻址 blockId 跨版本对齐」的升级钩子 |

### 4.3 渲染技术选型论证（Step 1 第一个动作，2026-08-15 完成）

**结论：保真渲染线（渲染用户上传的任意 HTML 教材）选 iframe——`srcdoc` 加载原文件 + `sandbox` 禁教材脚本 + 同源注入锚点脚本。AI 生成线（L3/N-7 引擎一创作的受控片段）未来走 Shadow DOM 节级容器——两种方案分层并存，各自适用自己的场景。**

> **⚠️ 2026-08-15 架构修正（可信/不可信双策略）**：上述「禁脚本 + 同源注入」只适用于**不可信内容**（用户随手传的任意 HTML）。对**可信标准教材**（b1 发布的标准站，含 JS 翻页/动画），「禁脚本」会销毁教材自身交互、还原度无法达标——这是当初「还原度不够」的根因。**修正为双策略**：
> - **不可信内容**：`sandbox` 禁脚本（不 `allow-scripts`）——防脚本逃逸，同源注入锚点。
> - **可信标准教材**：`sandbox="allow-scripts"`（**不 `allow-same-origin` = 不透明源**）——教材 JS 原样运行（100% 还原），但跑在不透明源里碰不到父窗口、逃不出去（better-sidebar 同款安全模型）。锚点/选中/视口改由**桥脚本**（`bridge.js`，b1 发布时注入 `<script src>`）在 iframe 内 `postMessage` 回传，父窗口校验 `event.source`。既保真、又安全、又可划线。

#### 4.3.1 三路证据

**证据一 · project01 c9 论证（v4 iframe 实证失控 → v5 转 Shadow DOM）**：v4 路线的四宗罪成立条件——①脚本失控：平台 `card-sandbox-boot.js` 渲染监听器被 `document.open()` 副作用抹除、srcdoc 重写 + load 事件循环；②样式互染：**多个 LLM 片段** `<style>` 共居一个全局命名空间；③观测失控：`sandbox="allow-scripts"` 不透明源 `contentDocument=null`；④chrome 污染：LLM 把平台壳层职责写进内容页。**其场景是"平台 LLM 生成片段 + 平台脚本重写渲染循环"，与本系统"用户上传单一原文件 + 一次性加载"场景本质不同**——四宗罪的成立条件在我们场景不存在。

**证据二 · POC 已验证事实（2026-08-14）**：《资本论》原 HTML 经 `frame.srcdoc = html` 加载 → `onload` 注入锚点（76 块/讲稳定）→ iframe 内捕获选区 → 浮动条跨边界定位 → 上下文包组装——**iframe 全链路已通，I1 技术风险清零**。观测问题在 srcdoc 同源下不存在（`contentDocument` 可访问，注入与捕获实测可用）。

**证据三 · 2026 业界共识（调研 2026-08-15）**：不可信上传内容的唯一浏览器原生安全边界 = sandbox iframe；**Shadow DOM 只隔离样式与 DOM 树，不隔离 JS**（影子树内脚本可触达宿主 `document`/`window.parent`/`localStorage`）——上传内容带脚本时 Shadow DOM 需额外 JS 沙箱层（解释器/Proxy，成本爆炸）或剥脚本。Shadow DOM 适用场景 = 可信/半可信内容（业界明示，如 hubble #49 的 MVP 建议）。

#### 4.3.2 场景对照（为什么结论与 project01 v5 不同）

| 维度 | project01 v4 iframe（失败场景） | 本系统保真渲染线（POC 已验证） |
|---|---|---|
| 内容来源 | LLM 生成多个片段，共居一个 iframe | 用户上传的**一个**原文件，一次加载 |
| 脚本 | 平台脚本 + render 监听 + document.open/close 循环 | sandbox 禁教材脚本；锚点注入脚本平台自控、只跑一次 |
| 样式互染 | 多片段 `<style>` 全局命名空间互击 | 单文件自身样式 = 保真要求（是特性不是 bug） |
| 观测 | 不透明源 `contentDocument=null` | srcdoc 同源，`contentDocument` 可访问（实测） |
| chrome 污染 | LLM 写目录/翻页 | 渲染的是教材原文，自带目录是内容的一部分 |

**Shadow DOM 方案在保真线的致命冲突**：①保真破坏——DOMPurify 净化 + 剥脚本 + 剥 `<link>`/`@import` + base reset 注入，与 Step 1 验收标准"样式与原件一致"直接冲突；②外部样式表两难（剥=失真，全局加载=污染平台 UI）；③8 讲全文进主 DOM（内存/性能/壳层样式风险）；④Safari 跨 shadow 选区需双分支降级。

#### 4.3.3 吸收 c9 论证的正确内核（约束施加在物理边界层）

1. **安全基线补强**（业界分层管道共识）：`sandbox` 最小权限（禁教材脚本）+ 服务端写时净化 + 渲染时 DOMPurify 一层 + `postMessage` `event.origin` 校验 + CSP——iframe 是边界，不是唯一的防线
2. **分层并存**：AI 生成线（引擎一创作生态、L3 生成教材）的受控片段 = Shadow DOM 节级容器——project01 c9 论证（样式隔离物理保证/可内省/getSelection 穿透）**在该场景直接适用**；本模块锚点契约对两条线统一（blockId 对齐），渲染层换形态锚点不动
3. **iframe 成本规避**：postMessage 通信量极小（锚点注入/选区/定位指令，非瓶颈）；应用状态存父页面（不在 iframe 内存储，规避 opaque origin 刷新丢失）；学习页需登录不靠 SEO（可爬性无关）

**验收影响**：F01 锚点注入/F03 选中捕获/F04 引用回链的测试断言不变；新增安全测试用例（sandbox 下教材脚本不执行、postMessage origin 校验）。

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| 选中文本跨块（跨两段） | 取起始块为锚点，quote 完整保留 | 无 |
| 引用 blockId 找不到（投影重建漂移） | 按内容 hash 模糊匹配 → 找不到则引用降级为纯文本 | 无（静默降级） |
| 选中无文字（点击空白） | 不弹操作条 | 无 |
| 锚点注入与原样式冲突 | 包装节点注入（不修改原 DOM 结构） | 无 |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 段落级锚点（当前块级） | block 内可再切 span 级（预留 data-anchor-offset） | — |
| 媒体时间轴锚点（音视频） | 时间戳锚点（blockId + t） | — |
| 视口指针（project01 i19 思路） | 节级指针作为导航增强，与本模块块级锚点互补 | — |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_anchor_inject | 注入后 DOM data-anchor 与数据库 blockId 一致；原样式无破坏 |
| F01 | test_sandbox_no_script | sandbox 下教材自带脚本不执行；锚点注入脚本不受影响（平台自控） |
| F01 | test_postmessage_origin | 跨 iframe 消息校验 event.origin，非预期来源丢弃 |
| F03 | test_select_capture | 选中文本组装 AnchorContext 字段对齐 v4 契约 |
| F04 | test_citation_locate | `[[blockId]]` 解析后定位正确块并高亮 |
| F06 | test_rebuild_stable | 投影重建后 blockId 不变；内容变更时 hash 失配告警 |
| F05 | test_trace_jump | 痕迹条目点击回跳原文位置 |

**验收标准**：
1. 《资本论》8 讲渲染后每块有稳定 id（POC 已验证 76 块/讲）
2. 划线选中 → AnchorContext 与 v4 契约字段一致
3. 引用回链 ≥80% 可定位（MVP 验收指标）
4. 投影重建前后，同一块 blockId 不变
