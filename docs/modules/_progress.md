# 模块进度追踪

> 更新时间：2026-08-15 · 规则：每完成一个模块更新本文件 + 该模块说明书
> 当前阶段：MVP（`07-mvp-prd.md`，迭代 I1 渲染 → I2 划线提问 → I3 语音）

## MVP 模块注册表

| 模块ID | 名称 | 说明书 | 状态 | 对应迭代 |
|---|---|---|---|---|
| s1 | 教材存储与生命周期 | [s1_material-storage.md](s1_material-storage.md) | ✅ 已测试（Step 1 最小版：工作目录/文件状态机/渲染副本/去重） | MVP-I1 |
| b1 | 课程标准化解析器 | [b1_material-import.md](b1_material-import.md) | ✅ 已测试（F08 格式转换）；v0.4 新增两解析器拆分 + 标准教材站 + 保真策略 A/B | MVP-I1 |
| b2 | 锚点系统 | [b2_anchor-system.md](b2_anchor-system.md) | ✅ 已测试（Step 1 最小版：块级锚点注入/选中捕获/渲染副本 data-anchor） | MVP-I1 |
| s2 | RAG 检索服务 | [s2_rag-retrieval.md](s2_rag-retrieval.md) | 📝 设计中（v0.2 块级向量索引 + 邻块扩展/概念聚合 + 发布后云端检索） | MVP-I2 |
| p1 | 教材发布与生态 | [p1_publish-ecosystem.md](p1_publish-ecosystem.md) | 📝 设计中（待确认） | P1 |
| h1 | 引擎接口抽象（ask） | [h1_engine-interface.md](h1_engine-interface.md) | 📝 说明书已写（v0.1 + 视口票据/L2 视口化注入） | MVP-I2 |
| h2 | focus-reader 专注阅读器 | [h2_focus-reader.md](h2_focus-reader.md) | 📝 校正轮 v0.4（静态站渲染 + 视口票据 + 对话复用 harness；废弃 v0.1 拦截/v0.2 root/v0.3 srcdoc 单文件） | MVP-I1 |
| h3 | 设计系统（Warm Mineral） | [h3_design-system.md](h3_design-system.md) | 📝 说明书已写（待确认） | MVP-I1 |
| t1 | 划线提问 | [t1_annotation-question.md](t1_annotation-question.md) | 📝 说明书已写（待确认） | MVP-I2 |
| t2 | 语音助教（输入+全双工 S2S） | [t2_voice-tutor.md](t2_voice-tutor.md) | 📝 设计 v0.2（两阶段：装现成语音输入 + 全双工 S2S 迁移 project01 微服务 + 灵动岛设计） | MVP-I3 |
| f1 | 学习痕迹（最小版） | 待编写 | ⬜ 概念（Step 2 前补写） | MVP-I2 |

状态图例：⬜ 概念 → 📝 设计中（说明书已确认）→ 🔨 开发中 → ✅ 已测试 → 🔗 已集成

## 后续模块（P1+，不阻塞 MVP）

- 掌握度算法（M2-1）、出题（M2-3）、课程小结、标准教材包完整化（概念层/AI 视图）、PDF 摄取（M3-1）、认证计费（p_）

## 历史

- 2026-08-15：**存储模型对齐 project01 + 注入资格定稿（用户免审放行，进入实现）**：①查证 project01 数据库（43 表 6 层 + 三层知识库 Raw/Compiled/Rules + (user,course) 双键隔离）→ 映射结论：Raw/Compiled/用户数据三层照搬，**Rules 层 + 设计系统层不进 DB**（harness 原生文件 + tokens），向量库 pgvector 弃 Chroma；②**注入资格判定**（防上下文污染）：三态 readingState（focus/preview/closed）+ 划线必注 + 语音仅 focus + 心跳 60s 降级；③插件边界：数据表/向量管理 = 平台服务（独立进程），harness 侧 s2 = 薄工具插件。**文档产出**：s1/s2 补存储映射与插件边界、h2 补 readingState/§4.6 注入资格、h1 补注入资格执行。**用户明示「不用审，直接开始执行」→ 进入 focus-reader 实现**
- 2026-08-15：**教材形态转向「静态多页网站」+ focus-reader 定稿（用户定调）**：①命名 ai-tutor-ui → **focus-reader** ②教材本质 = 包含多个网页的静态网站（index + 章节页），导航用 `<a href>` 真跳转不用 JS 卡片组/渲染展平（完整课程感）③查证官方 `ctx.webServer.register` 静态站路由 + better-sidebar `/sidebar/html` 先例，定方案：自注册 `/focus-reader/site/**` + iframe `allow-same-origin`（禁脚本）④**视口票据**（F08）：注入 = 锚点 ± K 块，缩放无关，token 恒定 ⑤对话复用 harness 会话（不可独立）⑥**两解析器拆分**：格式转换（机械→HTML）+ 内容规范（AI→标准教材站），保真策略 A（HTML 源 CSS 原样）/ B（非 HTML 源 AI 重写）⑦betterSidebar 降级可选入口。**文档产出**：h2 重写为 h2_focus-reader.md（v0.4）、b1 重定位为课程标准化解析器（v0.4）、h1/t1 补视口票据、05 渲染线改静态站
- 2026-08-15：**架构校正轮（审核 + 说明书回写，待用户确认）**：多轮讨论定稿 5 项架构决策——①前端复用 harness Client 官方扩展点（`conversation.view` 标签页 + 双击进全屏双屏），**废弃 v0.1 的 webserver 拦截 ui-layout 方案**；②本地仓库 = project07 真实目录（递归扫描 + 忽略 node_modules），`courses/` 目录约定路由（内解析/外预览），material 表只存课程；③本地/云端仓库 git 式模型 + 发布=新版本 v2 不覆盖；④三件止损（sandbox 禁脚本 / api 地址配置注入 / root 接管记脆弱点+回退预案）；⑤设计系统移植 project01 Warm Mineral（`--v2-*` token + 图标集）。**文档产出**：新增 h1/h3/t1/t2 四份说明书、校正 h2/s1/b2/p1/b1 五份、回写 CLAUDE.md 铁律与决策
- 2026-08-15：**双屏壳层第一版验收（✅ 13/13）+ 交互 demo 定稿（17/17）**：①demo（ai-tutor-ui/demo/layout-demo.html）定双屏+轮盘+状态机交互细节，用户确认 ②全保真渲染修正（源文件原样：目录/翻页脚本保留，锚点改前端运行时注入）③自建壳层替换 ui-layout：patch config.disabled（node 半边）+ **exact 路由拦截 client bundle 返回空插件**（client 扫描不看 disabled——官方机制外的唯一干净拦截点）+ 壳注册 root（sidebar/conversation/details/shell.overlay/tutor.preview 五槽声明）+ 复刻 ctx.layout 服务与主题投影 ④TutorFrame 双屏（左预览右对话+分隔条+sidebar 窄轨）+ GlobalWheel 轮盘（6 项弧扇）+ 状态机（split⇄focus-learn⇄focus-chat）⑤文件目录=workspace 学习视图定调（与 agent 共享目录，变更检测待补）。验证：壳层 13 断言全绿、harness git 零改动
- 2026-08-15：**前端架构转向 harness 嵌入（用户定调：预览区定位 + 全局轮盘 + 复用 harness UI 资产）**：两个调研 agent 结论——out-of-tree client 插件官方支持（conversation.view 槽注册标签页，turtle-ui 范例）+ ui-primitives 整包零耦合可用 + ui-theme token CSS 直接 import。**A1 挂载验证 ✅**（ai-tutor-ui 包：dsh.client 声明 + bundle 握手契约复刻 + profile bundles=[base,web-app,ai-tutor-ui]，`dsh --profile tutor` 启动，「学习」tab 出现在 harness 原生界面，harness git 零改动）；**A2 渲染迁入 ✅**（文件列表→双击摄取→iframe srcdoc 渲染《资本论》83 锚点→选中浮动条，与 harness 原生对话区同屏）。技术要点：srcdoc 同源注入（跨域 iframe contentDocument 不可访问）、CORS 白名单、动态 import 会拆 chunk（loader 模块表无法解析，禁）、React 18.2（harness 锁版本）。**现存 ai-tutor React 19 前端标记为过渡实现**
- 2026-08-15：**学习页壳层补全（用户指出右栏/入口缺口）**：右栏痕迹面板 → AI 助教面板（文字/语音双 tab + 上下文状态条 + 对话区空态 + 输入框占位，为 Step 2/3 铺路）；痕迹归位左栏底部（POC 位置）；顶栏「📁 工作目录」入口强化。e2e 扩至 16 断言全绿
- 2026-08-15：**Step 1 渲染验收通过（✅ e2e 14/14 + 摄取管线 23/23）**：《资本论》index.html 双击 → 350ms 渲染（<10s）、8 讲导航、第 1 讲 83 锚点（≥70）、刷新 83→83 不漂移、讲切换/卡片跳转/选中浮动条/高亮痕迹全通、零 AI 请求。实现：ai-tutor/（Next.js 16 + pg + cheerio + mammoth + markdown-it），独立 PG 容器 ai-tutor-db:5433，工作目录 E:\.claude\project07\workspace（资本论 9 文件种子）。关键实现：卡片流→长文档转换（剥 toc/navbar/script + 覆盖样式）、sha256 去重、blockId={materialId}:b{seq}、sandbox=allow-same-origin iframe、React 19 iframe onLoad 坑用原生 load+readyState 双保险
- 2026-08-15：**工作目录文档管理器 + PDF 双分支管线定稿（s1 F08 + b1 §4.4）**：①用户定调产品形态"工作目录=文档管理器，放资料进去双击打开"——探查确认 harness workspace 是"目录↔会话归属记录"非文件管理器，不直接复用但概念对齐（同一目录未来可同时是 harness 会话 cwd）；工作目录=原始文件层用户可见视图，文件状态机（未处理/摄取中/可学/已教材化）②PDF 双分支：文本型→pdf2htmlEX（原生 HTML 文本/可选中/多栏重组）；扫描件→Qwen-OCR/文档智能 API（或 PaddleOCR/OvisOCR2 自部署）→LLM 结构重建→标准 HTML 渲染副本（转码产物是 HTML 不是 PDF）；成本纪律类比语音 C 系。s1 v0.3 / b1 v0.3
- 2026-08-15：**多格式转换管线定稿（用户提出 docx/md 渲染问题，写入 b1 F08 + s1 F07）**：归一线（任何格式 → HTML 渲染副本 → 下游只处理 HTML）+ 语义保真分层定义（html=样式保真；md/txt/docx=语义结构保真）+ 轻/重摄取分离（md/txt/docx 走 Next.js JS 库，pdf/epub 后置 M3-1 Python）。转换矩阵：md=markdown-it、txt=转义、docx=mammoth（调研确认语义化路线）。渲染副本=派生产物层④（可重建，blockId 稳定）。b1/s1 版本 → 0.2
- 2026-08-15：**渲染技术选型论证完成（Step 1 第一个动作，写入 b2 §4.3）**：三路证据（project01 c9 v4 四宗罪场景对照 + POC 已验事实 + 2026 业界共识"Shadow DOM 不隔离 JS，不可信内容唯一原生边界=iframe"）→ 结论：保真渲染线选 iframe（srcdoc+sandbox 禁脚本+锚点注入），AI 生成线未来走 Shadow DOM 节级容器，分层并存；新增安全测试用例（sandbox 禁脚本/postMessage origin 校验）。b2 版本 → 0.2
- 2026-08-15：**实施步骤计划定稿（10-implementation-plan.md）**：harness 插件方法论调研（微内核/四形态/out-of-tree/profile/patch）+ 模块隔离架构（tutor-bridge/tutor-tools/tutor-context 三插件 + 平台服务独立）+ Step 1–5（渲染→语音→划线→RAG→发布）每步明确验收标准。渲染技术选型（iframe vs Shadow DOM）为 Step 1 第一个动作
- 2026-08-15：**存储架构讨论定稿并写入文档**（05 §7–§8：四层双轨/发布=复制/删除分层/RAG 工具接入）；提炼 5 个主要功能模块并完成说明书初稿：s1 存储生命周期、b1 导入分级、b2 锚点系统、s2 RAG 检索、p1 发布生态（均含 §0 探查结论，待用户确认）
- 2026-08-15：**PRD v2（08）与市场分析（09）定稿**（md + HTML 双格式，含 UX 调研 15 项优化 + MVP 新增功能 N-1~N-8 + 新基座决策 D-1~D-10 + 数据飞轮双引擎 + 材料分级体系 L0-L2）。等待用户审阅确认
- 2026-08-15：MVP-I1 POC 验证完成（`ai-tutor-poc/`）——8 讲解析 ✓ / iframe 保真渲染 ✓ / 锚点注入 76 个 ✓ / 划线浮动条 ✓ / 上下文包组装 ✓ / 痕迹 ✓。结论：I1 技术风险清零
- 2026-08-15：MVP PRD 确认后建立本表
