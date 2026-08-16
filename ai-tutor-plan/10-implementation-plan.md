# 10 · 实施步骤计划（用户可感知优先 + 插件隔离）

> 版本：v1.0 | 日期：2026-08-15 | 状态：**现行实施依据（取代 06-execution.md 的执行顺序部分）**
> 原则：① 用户可感知优先——先渲染、再语音、后文字提问；② 每步有明确验收标准；③ 一切皆插件——所有模块按 harness 插件方法论设计，与基座兼容、可插拔

---

## 1. harness 插件方法论调研结论（如何兼容）

> 来源：`deepseek-harness/docs/cookbook/extension-cookbook.md`、`adding-a-package.md`、`docs/architecture.md`（2026-08-15 实读）

### 1.1 微内核原则

**一切产品功能 = 对文档化扩展点的监听器（"No row modifies the loop"）**。官方 feature→mechanism 映射表覆盖所有功能形态：hook 系统 → `agent/pre-step` 等监听；上下文压缩 → `ctx.compaction` seam；内置工具 → `ctx.tools.register()`；计划模式 → 日志状态 + 策略章节。**我们的模块绝不修改 harness 循环或核心包**。

### 1.2 四种插件形态（我们的模块全部落入这四类）

| 形态 | 机制 | 我们的对应 |
|---|---|---|
| **Tool 插件** | `ctx.tools.register()` / `defineTool`（类型化） | 教学工具组（锚点查询/教材读取/检索/标注保存） |
| **Hook/策略插件** | `tools/pre-execute`、`system-prompt/assemble` 等监听 | 注入策略插件（L0 常注 + 条件使用指令）、权限门 |
| **UI/事件消费插件** | `session/event` 流消费 + `agent.followup()`/`steer()` 驱动 | 教学协议桥（学习页 ↔ harness 会话） |
| **协议驱动插件** | 适配 wire peer 到 `ctx.agents`（ACP 为 worked example） | **tutor-bridge**：我们与 harness 的主接触面 |

### 1.3 外挂机制（代码不进 harness 仓库）

- **out-of-tree 插件**：profile 持有"its out-of-tree plugins it installs"——官方支持仓库外插件挂载
- **bundle/profile 声明**：包内 `package.json` 的 `dsh` 字段（`dsh.profile` 列 bundles、`dsh.bundle` 指 patch 文件）
- **cordis.patch.yml**：按行 id 覆盖装配——我们的装配写在自己的 patch 文件，harness 核心零修改
- **结论**：我们的插件独立包 + 自有 profile + patch 装配；harness 升级时我们的代码不动（API 变化只影响插件包声明处）

### 1.4 命名分类学（遵守官方角色词表）

Store/Registry/Runtime/Resolver/Gateway/Provider/Backend/Policy/Service 等角色名按其定义使用（见 adding-a-package.md §3）——我们的包名与类名遵守该词表，保证与生态一致。

---

## 2. 模块隔离架构（一切皆插件的落地映射）

```text
┌─ 我们的代码（全部在 deepseek-harness 仓库之外）──────────────┐
│                                                            │
│  h2 壳层 + 学习页（复用 harness Client：官方 conversation.view  │  ← 已修订：不再"独立不嵌"
│      槽「学习」标签页 + 全屏双屏；Next.js 平台服务 ai-tutor 独立进程）│
│      ↕ HTTP/SSE/WS                                           │
│  tutor-bridge 插件（协议驱动，形态 = ACP worked example）    │  ← 唯一主接触面
│      ├─ 会话流：session/event 消费 → SSE 推送前端            │
│      └─ 输入驱动：前端消息/锚点 → agent.followup()           │
│                                                            │
│  tutor-tools 插件（工具组，ctx.tools.register）              │  ← 模型侧接口
│      get_anchor_context · read_section · search_knowledge   │
│      save_annotation · get_learning_guide                   │
│                                                            │
│  tutor-context 插件（注入策略，system-prompt/assemble）      │  ← D-1 落地
│      L0 常注（教材身份+锚点行）+ 条件使用指令                 │
│                                                            │
│  平台服务（独立进程，不进 harness）：                         │
│      s1 存储生命周期 · s2 RAG（pgvector）· b1 摄取管线        │
│      p1 发布 · 教材库 API —— 经 Gateway 包被工具插件调用      │
└────────────────────────────────────────────────────────────┘
        ↑ 插件经 out-of-tree 机制挂入 profile（自有 cordis.patch.yml）
```

**隔离铁律**：
1. 不修改 `deepseek-harness/vendor/`、核心包、任何 shipped 代码——一切经官方扩展点
2. 前端**复用 harness Client 官方扩展点**（`conversation.view` 槽 + 全屏双屏），不拦截 ui-layout、不复刻 ctx.layout（已修订 2026-08-15）
3. 平台服务（DB/存储/摄取）不进 harness 进程——经 HTTP Gateway 被工具调用
4. harness 升级 = 重装基座 + 我们的 profile 原样挂载（API 变化只在插件声明处暴露）

---

## 3. 实施步骤（每步含模块 + 验收标准）

### Step 1：文档在学习页打开并正常渲染（用户可感知第一件事）

**实现模块**：b1（HTML 导入 + 锚点注入最小版）、b2（锚点注入 + 映射表）、s1（存储最小版：本地文件 + materials/blocks/anchors 表）、前端学习页（三区布局 + 教材库入口）

**内容**：上传《资本论》HTML → 解析讲次 → 原文件保真渲染（iframe，POC 已验证）→ 块级锚点注入 → 左栏目录导航 + 痕迹空态 → 沉浸阅读基础（UX-12）

**验收标准**：
1. ✅ 上传《资本论》HTML 后 10 秒内，浏览器看到学习页完整渲染（8 讲导航可点、样式与原件一致）
2. ✅ 每块有稳定锚点 id（DOM `data-anchor` == 数据库 blockId），第 1 讲 ≥ 70 块
3. ✅ 刷新页面后教材仍在（存储落盘）、锚点不漂移
4. ✅ 无 AI 依赖——本步不调用任何 LLM，纯前端+存储
5. ✅ 目录点击跳转、正文滚动、选中文字有反馈（浮动条 UI 出现，暂不接 AI）

### Step 2：打开的文档中直接接入语音对话（旗舰体验先行）

**实现模块**：h1/tutor-bridge（协议桥最小形态）、t2 语音（全双工 S2S：豆包/Qwen-Omni + 成本控制 C-1~C-7）、tutor-context（L0 常注 + 当前阅读位置上下文）、平台服务最小 API（当前节内容读取）

**内容**：语音球（常驻阅读区）→ 用户开口 → S2S 全双工对话 → AI 回答时正文跟读高亮 → 可打断 → 会话以 voice 类型落库。上下文 = L0 教材身份 + **当前阅读位置（节级）**——语音不需要块级精确锚点，先做节级（比划线提问简单，但体验完整）

**验收标准**：
1. ✅ 打开教材 → 点语音球 → 说"这一节讲了什么" → AI 语音回答（首音频 p95 ≤ 300ms 于本地网络）且回答针对**当前节**内容（非泛泛而谈）
2. ✅ 回答时正文对应节高亮跟随；打断后重新提问正常（思考停顿不误判为抢话）
3. ✅ 连续 3 轮对话上下文延续（记得上一轮话题）
4. ✅ 语音轮次以 type:'voice' 落库，切到文字面板可见完整转写
5. ✅ 单次语音会话注入 ≤ 3900 字符指令预算 + 成本记录落库（C-2/C-7 生效）

### Step 3：划线提问文字链路（精确锚定 + 引用回链）

**实现模块**：t1 划线提问完整版、b2 选中捕获 + 引用回链、f1 学习痕迹、tutor-tools（get_anchor_context/read_section）、s2 最小检索（精确匹配，语义后置）

**内容**：选中文字 → 浮动条【问 AI】→ AnchorContext（v4 契约）注入 → 流式回答 → 引用三级（角标/hover 预览/点击回链高亮）→ 痕迹清单回跳 → 标注导出 Markdown（N-3）

**验收标准**：
1. ✅ 选中"货币是交换过程的必然产物"→ 问 AI → 回答基于该段上下文（锚点契约字段齐全）
2. ✅ 回答引用可点击回链正文高亮 ≥80% 可定位；"返回对话"回程可用
3. ✅ 20 轮测试：单次提问注入 ≤ 2K tokens（L0 + 按需工具，D-1 纪律）
4. ✅ 划线/提问进左栏痕迹清单，点击回跳原文
5. ✅ 标注导出 Markdown（含章节/时间戳元数据）可下载

### Step 4：RAG 完整化 + 材料分级扩展（"任何材料都能学"）

**实现模块**：s2 完整版（向量化管线 + pgvector 语义检索 + 锚点约束）、b1 分级扩展（L0 粘贴即学 + L1 清单/文章形态识别）、学习指南生成（N-1）

**内容**：向量化异步管线 → search_knowledge 工具接入 → 粘贴文本秒级可学 → 知识要点清单识别 → 清单形态（概念层捷径）→ 教材级学习指南一键生成

**验收标准**：
1. ✅ 划线提问"货币职能"→ 工具检索命中相关块（锚点约束：当前节块排前）→ 引用可回链
2. ✅ 检索无命中时 AI 明说"教材中没有相关内容"（grounding 纪律，零幻觉）
3. ✅ 粘贴一篇网页教程 → 10 秒内可划线提问（L0）
4. ✅ 上传一份知识要点清单 → 清单形态渲染 + 概念层生成 ≥ 10 概念
5. ✅ 一键生成《资本论》第 3 讲学习指南（大纲+自测题+术语表，可回链）

### Step 5：发布生态与数据飞轮起步

**实现模块**：p1 发布生态（发布=复制/状态机/权限/下架快照）、教材库浏览入口、学生数据资产可视化起点

**内容**：发布课程 → 云端托管 → 他人加入学习 → 下架语义验证 → 学生资产导出验证

**验收标准**：
1. ✅ 发布《资本论》→ 删除本地原文件 → 课程仍完整可学（发布=复制）
2. ✅ 第二账号加入课程 → 学习 → 标注/掌握度与第一账号隔离
3. ✅ 下架 → 新加入被拒、存量学习者无感（快照）
4. ✅ 学生退出 → 学习数据（标注/提问）可导出 Markdown
5. ✅ 同材料重复上传 → 对象存储仅一份（sha256 去重 + 引用计数）

---

## 4. 依赖关系与里程碑

```text
Step 1 渲染（无 AI）──→ Step 2 语音（h1 桥 + S2S + 节级上下文）
                          │
                          ├──→ Step 3 划线提问（块级锚点 + 回链 + 痕迹）
                          │          │
                          │          └──→ Step 4 RAG 完整 + 材料分级
                          │                     │
                          └─────────────────────┴──→ Step 5 发布生态
```

**并行线**：Step 1 期间可并行做 tutor-bridge 的 ACP 源码研读（`packages/acp`）与 S2S 通道连通性验证（豆包/Qwen key + 首音频延迟实测）；Step 2/3 期间并行做向量化管线选型验证（embedding 服务连通 + pgvector 建表）。

**里程碑对照**：Step 1 = MVP-I1 完成；Step 2+3 = MVP 核心闭环（US-2/US-3）；Step 4 = N-1/N-8；Step 5 = P1 起步 + 引擎一运转。

## 5. 每步执行纪律（沿用工作模式）

1. 模块说明书已确认（s1/b1/b2 为 Step 1 依据；h1/t2 说明书在 Step 2 前补写并确认）
2. 探查先行：每步动手前完成 §0 探查（project01 对应 + harness cookbook）
3. 分级自检 + 功能覆盖矩阵测试（验收标准即测试断言）
4. 渲染技术选型（iframe vs Shadow DOM）在 Step 1 实施前完成论证（b2 §4.2 已列为第一步动作）
5. 插件代码全部 out-of-tree——违反"隔离铁律"的提交直接拒绝
