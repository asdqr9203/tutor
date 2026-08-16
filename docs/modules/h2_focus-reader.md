# H2 focus-reader 专注阅读器（原 ai-tutor-ui）

> **状态**：📝 校正轮 v0.5（静态站渲染 + 视口票据；v0.1 拦截 ui-layout、v0.2 root 接管、v0.3 better-sidebar srcdoc 单文件，均已废弃/升级）
> **版本**：0.5 | **最后更新**：2026-08-16（轮盘 GlobalWheel 移除，职责移交 tutor-voice）
> **分类**：harness 对接层（h_）
> **对应执行步骤**：MVP-I1（教材阅读器承载）；Step 2 接划线提问引擎；Step 3 接双工语音（复用视口票据）

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现
- 代码路径：`E:\.claude\project01\` LearnWheel（学习轮盘）、c9_course_container（渲染容器）
- 可复用资产（已吸收）：
  - **LearnWheel 轮盘规格**：52px hub、180° 弧扇 6 项、portal + 视口钳制、不持久化——**已移交 tutor-voice 插件**（GlobalWheel 从本插件移除，灵动岛轮盘 = tutor-voice 独立可插拔）
  - **c9 v4 iframe 四宗罪教训**：平台壳层职责不进内容页；锚点注入是阅读器职责，不塞进教材文件本身（标准教材站可自带静态 id，运行时注入作为兜底）

### 0.2 harness 对应能力（静态站服务 + 沙箱模型，本轮查证）

- **官方 HTTP 扩展点**：harness 核心服务 `webServer`（`@deepseek-ai/dsh-host-webserver`）——`ctx.webServer.register({ kind: 'prefix', path, handler })` 可注册插件自有 HTTP 前缀路由。**这是「把教材当静态网站 serve」的官方通道**（`packages/host/webserver/src/index.ts`，`WebServer extends Service`）。
- **先例验证**：better-sidebar 用同机制注册 `/sidebar/html/<session>/<path>` 预览路由（`dsh-better-sidebar/lib/types/html-route.d.ts`），把路径编码进 URL 正是为了让 HTML 内的相对链接 `./第2讲.html` 与相对资源 `./style.css` 按文档 URL 正确解析——**证明「index + 多章节 + 相对资源」的静态站多页渲染机制已验证**。
- **沙箱模型（2026-08-15 修正）**：标准教材站是**可信内容（可含 JS 翻页/动画）**，用 `sandbox="allow-scripts"`（**不 `allow-same-origin` = 不透明源）——教材 JS 原样运行（100% 还原），但跑在不透明源里碰不到父窗口、逃不出去（better-sidebar 浏览器标签页同款安全模型）。锚点/选中/视口不再靠父窗口同源 DOM 访问，改由**桥脚本**（`bridge.js`，b1 发布时注入 `<script src>`）在 iframe 内 `postMessage` 回传，父窗口校验 `event.source`。不可信内容（用户乱传 HTML）仍走禁脚本基线（b2 §4.3）。
- **挂载方式**：`betterSidebar.registerFileViewer`（可选入口）+ 自有 `ctx.webServer` 静态站路由。**不拦截 ui-layout、不复刻 ctx.layout、不接管 root 槽、不硬编码 better-sidebar 内部路由**（v0.1/v0.2/v0.3 的违规点全部废弃）。轮盘（shell.overlay）已移交 tutor-voice。

---

## 1. 概述

### 1.1 一句话描述
教材的「专注阅读器」：把**标准教材站（静态多页网站，可含 JS 翻页/动画，`<a href>` 真链接导航）**渲染成可划线提问的阅读器；**内容区独立**，**对话区复用 harness 单会话**（不自建对话面板）。

### 1.2 解决的问题
1. 沉浸阅读：多页真链接跳转给出「完整课程感」（点章节 → 切页），不靠 JS 卡片组、不靠渲染展平
2. 划线提问：同源 iframe 才能注入锚点 + 捕获选区（better-sidebar 不透明沙箱做不到）
3. 高频对话的 token 纪律：**视口票据**让每次注入只取「当前视角快照」，不随缩放忽大忽小
4. 格式无关：阅读器只认「标准 HTML 站」，Word/PDF/MD 的转换全部下沉到 b1 解析器

### 1.3 在系统中的位置
harness 对接层（h_）。以 profile 插件 `focus-reader` 挂载。上游：b1 课程标准化解析器（产出标准教材站）、s1 存储（courses/ 目录）；下游：h1 引擎接口（消费视口票据/锚点）、t1 划线提问、t2 语音。对话区复用 harness 会话（harness 已有 conversation 面板），不重建。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 静态教材站全屏渲染（左内容区 + 右 harness 会话对话区） | 标准教材站（book.yaml + 多页 HTML） | 阅读器 UI | 🔴 P0 |
| F02 | 块级锚点注入（每页 `data-anchor`，块 id 与 AI 线 block_id 对齐） | 页面 DOM + 块投影 | 带锚点的页面 | 🔴 P0 |
| F03 | 划线提问（选中文字 → 问 AI） | 选区 | AnchorContext | 🔴 P0 |
| F04 | 引用回链（回答 `[[blockId]]` → 点回原文高亮） | 回答文本 | 定位指令 | 🔴 P0 |
| F05 | 多页导航（`<a href>` 真链接跳转，无 JS） | 相对链接 | 页面切换 | 🔴 P0 |
| F06 | 教材包关联渲染（book.yaml 讲次清单 → 目录） | book.yaml | 目录 + 多文件站 | 🔴 P0 |
| F07 | 入口可插拔（better-sidebar 双击 / CLI / 未来教材库；轮盘入口移交 tutor-voice） | 打开动作 | 阅读器 | 🔴 P0 |
| F08 | **视口锚定上下文票据**（当前视角快照 → 引擎按需注入） | 视口变化（防抖） | ViewportTicket | 🟡 P1 |

### 2.2 输入契约

```ts
// 阅读器打开目标：标准教材站（book.yaml 声明的多页静态站）
interface ReaderTarget {
  bookId: string;              // 教材包 id（courses/<bookId>/）
  entry?: string;              // 入口页，默认 'index.html'
  manifest: BookManifest;      // book.yaml 解析产物（见 05 §2）
}

// 标准教材站 = 静态多页网站（结构标准，CSS 自由）：
//   courses/<bookId>/
//     book.yaml                  ← 元数据 + 讲次清单（目录）
//     index.html                 ← 课程索引页（<a href="./lectures/03.html"> 导航）
//     lectures/03.html           ← 每讲一页，纯 HTML+CSS、无 JS、块级 id
//     assets/                    ← 相对资源（css/img/font）
```

### 2.3 输出契约

```ts
// 视口锚定上下文票据（F08）——h1 ask() 的「无选中」输入，t2 语音复用
interface ViewportTicket {
  bookId: string;
  pageId: string;                     // 当前页文件（如 'lectures/03.html'）
  anchor: {                           // 阅读位置锚点 = 视口参考线命中的块
    blockId: string;
    sectionId?: string;
    sectionTitle?: string;
  };
  windowBlockIds: string[];           // anchor ± K 块（K 常数，如 ±2）；**按 section 作用域**（同节内取，不跨节/跨页）
  readingState: 'focus'|'preview'|'closed';  // 阅读状态（注入资格判定的依据，见 §4.7）
  selected?: {                        // 划线时：选中块优先级最高
    blockId: string;
    quote: string;                    // 选中原文，≤2000 字符
  };
}
// 关键语义（2026-08-15 定稿）：
// ① 注入窗口 = 锚点 ± 固定 K 块，不随页面缩放变化（缩放只改「看得多清楚」，不改「读到哪」锚点）
// ② 窗口按 section 作用域（同节内），不跨节/跨页 —— 人看第 N 章时 AI 不会悄悄注入上一章正文；
//    AI 需要的跨章旁证由 search_knowledge 显式检索（D-1），不靠窗口溢出。
```

### 2.4 副作用

| 副作用 | 可回滚 |
|---|---|
| `ctx.webServer.register` 静态站路由 | ✅ 返回 disposer，fiber 销毁自动移除 |
| `betterSidebar.registerFileViewer`（若 betterSidebar 存在） | ✅ 同上 |

### 2.5 隔离性（可插拔铁律 #6）

| 维度 | 声明 |
|---|---|
| 依赖官方扩展点 | `webServer`（register 静态站路由）、`betterSidebar`（registerFileViewer）、`@deepseek-ai/dsh-client-ui-primitives`（图标/基元） |
| 可选依赖 | `betterSidebar`（`inject` 硬依赖等待，viewer 宿主；缺失则仅静态站路由） |
| 提供扩展点 | 静态站路由 `/focus-reader/site/*`、（可选）文件预览器 `focus-reader:reader` |
| 禁用后影响 | **无** —— 拔掉本插件，路由 + viewer 一并 disposal，better-sidebar/harness 无感；不接管 root、不拦截、不复刻服务 |

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | webServer（静态站路由）、ui-primitives（ic_ds 图标 + 基元）、betterSidebar（可选，viewer 入口） | |
| 调用 | s1 存储（courses/ 目录读取）、b1（标准教材站已就绪） | |
| 被调用 | h1 引擎接口（消费 ViewportTicket / AnchorContext）、t1 划线提问、t2 语音 | |
| 数据 | 标准教材站（渲染线）+ 块投影（AI 线），双轨经 block_id 对齐 | |
| 可复用性 | 高——Reader 独立组件；静态站路由 = 官方 webServer 扩展点；对话复用 harness 会话不重复实现 | |

---

## 4. 内部设计

### 4.1 挂载（F01/F07）

```
profile（dsh --profile tutor）装配 bundles=[dsh-base, dsh-web-app, focus-reader, ...]
  └─ focus-reader HOST 半边（index.ts）：
        inject: ['webServer']
        ctx.effect(() => ctx.webServer.register({
          kind: 'prefix', path: '/focus-reader/site',
          handler: serve 标准教材站（courses/<bookId>/**，isWithin 边界 + fence 信任检查）
        }))
  └─ focus-reader CLIENT 半边（client/index.tsx）：
        inject: ['betterSidebar']                              // 硬依赖等待（bundle 顺序）
        betterSidebar.registerFileViewer({ id:'focus-reader:reader',
            exts:['html','htm'], priority:20, fetchStrategy:'custom',
            load: bookId 解析, component: TutorReader })
        // 轮盘（shell.overlay）已移除 → 移交 tutor-voice 插件
```

### 4.2 静态站渲染 + 锚点注入（F01/F02/F05/F06）

- iframe：`<iframe sandbox="allow-scripts" src="/focus-reader/site/<bookId>/index.html">`——**不 `allow-same-origin`（不透明源）**：教材 JS 原样运行（翻页/动画 100% 还原），但碰不到父窗口、逃不出去
- 多页导航：`<a href="./lectures/03.html">` 真链接跳转，相对资源在同路由内解析（html-route 同型机制）
- 锚点/选中/视口：**桥脚本**（`bridge.js`，b1 注入 `<script src>`）在 iframe 内完成锚点注入 + 选中捕获 + 视口跟踪，经 `postMessage` 回传父窗口；父窗口校验 `event.source` 后渲染浮动条/视口票据
- 教材包目录（F06）：book.yaml 的讲次清单渲染为左栏目录，点讲次 = 切换 iframe `src` 到该页（b1 产出 book.yaml 后接入）

### 4.3 视口票据（F08）

```
IntersectionObserver 盯 data-anchor 块（防抖 200ms）
  → 取视口参考线（顶部边缘）命中块 = anchor
  → windowBlockIds = anchor 所在节内 ± K 块（K 常数，缩放无关，不跨节/跨页）
  → 组装 ViewportTicket → 发给 h1（引擎按需 get_anchor_context 注入）
划线时：selected.blockId 覆盖 anchor，窗口 = selected ± K（最稳定）
```

### 4.4 对话区（复用 harness 会话）

- **不自建对话面板**（定稿：避免上下文缓存割裂 / 重复造 harness 会话 UI / 双流冲突）
- 划线提问 / 语音 → h1 `ask(ticket|anchor, message)` → 回答在 **harness 会话面板**流式渲染；引用回链由 t1 解析 `[[blockId]]` → 定位回本阅读器 iframe 高亮

### 4.5 轮盘（已移交 tutor-voice，2026-08-16）

本插件不再注册 shell.overlay 轮盘。灵动岛轮盘（LearnWheel 弧扇 + 语音完整面板）由 **tutor-voice 插件**独立承载（见 `t2_voice-tutor.md` §4.2），避免与语音功能重复实现同一轮盘。

### 4.6 注入资格判定（防上下文污染，2026-08-15 定稿）

**问题**：非专注模式下开着教材、实际在写代码/聊天，若仍注入教材上下文 = 污染。

**三态 readingState**（focus-reader 发出，来源全在 h2 内）：

| 状态 | 含义 | 注入教材正文？ |
|---|---|---|
| `focus` | 专注模式全屏 + 前台可见 + 近期有阅读活动 | ✅ 注入视口票据 |
| `preview` | 侧边栏小窗 / 切走 / 最小化 | ❌ 仅 L0 教材身份（一行元数据） |
| `closed` | 未开阅读器 | ❌ 仅 L0 |

**三条注入资格规则**（h1 引擎侧执行）：

1. **划线提问 = 显式意图，必注**：用户选中文字 = 正在读，无论 focus/preview 都注入选中块（显式动作，非污染）。
2. **语音 / 自由对话 = 仅 focus 态注入**：`focus` 注入视口票据；`preview`/`closed` 不带教材正文，当普通对话处理。
3. **空闲降级 = 心跳超时**：focus 态下 N 秒（默认 60s）无滚动/选中/翻页 → 心跳超时 → 降级「仅 L0 教材身份，不带正文」（防「挂着专注模式去干别的」）。

**信号来源**（全在 h2，不新增外部依赖）：专注模式开关（全屏 overlay）、页面可见性 API（tab 切走/最小化）、IntersectionObserver（阅读器是否前台）、阅读活动心跳（滚动/选中/翻页时间戳）。

### 4.7 关键决策

| 决策 | 理由 |
|---|---|
| 教材 = 静态多页网站（可含 JS，`<a href>` 导航） | 真实页面跳转给出「完整课程感」；教材 JS 翻页/动画原样运行（100% 还原） |
| 自注册 `ctx.webServer` 静态站路由，不复用 better-sidebar 的 /sidebar/html | 可插拔铁律：不硬编码别的插件的内部路由；自持路由拔了即净 |
| iframe `allow-scripts` + 无 `allow-same-origin`（不透明源） | 教材 JS 能跑（还原度 100%）且碰不到父窗口（安全）；锚点/划线改走桥脚本 postMessage |
| 视口票据 = 锚点 ± K 块，缩放无关 | token 消耗恒定可预测；避免「缩小→全量注入」失效 |
| 对话复用 harness 单会话 | 上下文缓存 / 会话 UI / 单流三不冲突（定稿不可倒退） |
| betterSidebar 为 viewer 宿主（inject 硬依赖） | 入口可插拔：无 betterSidebar 时仅静态站路由，阅读器经 CLI/未来教材库打开 |
| 注入资格 = 三态 readingState + 心跳降级 | 防上下文污染：非专注/空闲不注教材正文；划线=显式意图必注（见 §4.6） |

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| book.yaml 缺失/损坏 | 回退单文件渲染（把入口页当单页站） | "教材包清单缺失，已按单页打开" |
| 静态站路由越界（`..` 逃出 courses/） | isWithin 边界拒绝（403，html-route 同型） | 无 |
| 页面 load 后锚点注入失败（跨源异常） | 告警，渲染不中断（无划线能力） | 无 |
| 教材包某讲次文件缺失 | 目录项置灰 + 跳过 | "该讲次文件缺失" |
| 视口票据发送失败（引擎离线） | 静默降级为「无票据」提问（仅 message） | 无 |
| iframe onLoad 未触发（React 18 偶发） | 原生 load + readyState 双保险 | 无 |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 划线提问接引擎（Step 2） | 浮动条「问 AI」→ h1 `ask(selected, message)` | ViewportTicket/AnchorContext 契约不变 |
| 双工语音（Step 3） | t2 复用 F08 ViewportTicket | 票据契约不变 |
| 未来教材库入口 | 打开动作统一收敛到 `openReader(ReaderTarget)` | 各入口是它的适配器 |
| 多格式 viewer | 阅读器只认标准 HTML 站；docx/pdf 经 b1 转站后进入 | 阅读器零改动 |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_reader_render | 打开教材包 → iframe 渲染 index.html；`[data-anchor] > 0` |
| F02 | test_anchor_inject | 每页 load 后注入 data-anchor，块 id 与块投影 block_id 一致 |
| F03 | test_floatbar | 选中文字 → 浮动条；点空白消失 |
| F04 | test_citation_locate | `[[blockId]]` 解析 → 点击定位回 iframe 原文高亮 |
| F05 | test_multipage_nav | 点 index 内 `<a href="./lectures/03.html">` → iframe 切到第 3 讲（真跳转） |
| F06 | test_book_toc | book.yaml 讲次清单渲染目录；点讲次切页 |
| F07 | test_isolate | 拔掉 focus-reader → 路由/viewer 全 disposal，better-sidebar/harness 无感；tutor-voice 轮盘不受影响 |
| F08 | test_viewport_ticket | 缩放/滚动 → 票据 windowBlockIds 恒为 K 块（不随缩放变）；窗口不跨节/跨页；划线时 selected 覆盖 anchor |
| F08 | test_reading_state | preview/closed 态不注正文（仅 L0）；focus 态注入；心跳超时 60s 降级；划线在 preview 态仍注入选中块 |

**验收标准**：
1. 标准教材站（index + N 讲）→ 全屏渲染 + 多页真跳转 + 每页锚点可划线
2. 缩放页面 → 视口票据注入窗口恒定（K 块），token 不随缩放波动
3. 划线提问 → 回答在 harness 会话流式渲染 + 引用回链高亮
4. 拔掉 focus-reader → harness + better-sidebar 无感（可插拔）
5. harness git 零改动
