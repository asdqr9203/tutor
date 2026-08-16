# S1 教材存储与生命周期

> **状态**：✅ Step 1 最小版已测试（用户已确认说明书；F01/F07/F08 + 去重已验收，F03 向量化/F04 发布/F05 删除/F06 引用计数属后续步骤）
> **版本**：0.3 | **最后更新**：2026-08-15（F08 工作目录管理：文档管理器底座 + harness workspace 概念对齐）
> **分类**：基础设施（s_）
> **对应执行步骤**：MVP-I1（与 b1/b2 共同构成 I1 底座）

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现
- 代码路径：`services/knowledge/raw_store.py`（S4：Raw 层强制仅追加，禁止 UPDATE/DELETE）、`services/knowledge/upload_service.py`（F6：SHA-256 去重 + 上传撤销）、`infrastructure/storage.py`（S18：S3 抽象，回落本地）、`s19_course_status`（creating/private/published/archived 状态机）
- 设计文档：`docs/modules/s4_raw_store.md`、`f6_upload.md`、`s18_object_storage.md`、`s19_course_status.md`、**`docs/database/_README.md`（43 表 6 层 + 三层知识库 + 数据隔离合约）**
- 可复用资产：Raw 层 INSERT-only 哲学、sha256 去重三分支（失败可重传/处理中 blocked/已存在引用）、课程状态机、对象存储抽象
- **三层知识库映射（2026-08-15 查证）**：project01 是「Raw 只增不改 / Compiled 版本化+source_ids 追溯 / Rules 可回滚」三层 + 43 表 6 层。映射到我们：**Raw/Compiled/用户数据三层照搬**；**Rules 层（skills/souls/params 存表）与设计系统层（tokens/icons 存表）不进 DB**（harness 原生：skill/preset 是文件、token 是 ui-primitives CSS）；**向量库 pgvector（弃 Chroma 独立进程）**

### 0.2 harness 对应能力
- harness 会话日志（append-only，`packages/core/session`）——用户数据层消息的承载参考
- harness 无教材存储概念——本模块完全自建，不在 harness 内
- 结论：**复用 project01 的 Raw/去重/状态机哲学；harness 不参与教材存储，只消费检索工具结果（见 s2）**

---

## 1. 概述

### 1.1 一句话描述
教材"四层双轨"存储的地基：原始文件为唯一真源，结构化投影+向量索引+用户数据入数据库，通过稳定 blockId 对齐渲染线与 AI 线，并定义发布/删除的全生命周期语义。

### 1.2 解决的问题
1. "本地文件渲染 vs 向量化入库"的二选一困境（答案是分层：原始文件保真渲染、数据库投影供 AI 消费）
2. 创作者删本地文件导致已发布课程失效的风险（发布=复制，解耦）
3. 课程下架时学生数据资产丢失的风险（稳定 ID 挂载 + 内容快照降级）
4. 同一材料重复上传的存储浪费（sha256 去重 + 引用计数）

### 1.3 在系统中的位置
基础设施层。上游：b1 导入与分级处理产出原始文件与投影；下游：s2 RAG 检索、t1 划线提问、p1 发布、f1 学习痕迹全部挂载在本模块的数据结构上。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 原始文件存储：上传/导入材料落对象存储（本地文件系统或 S3 抽象），sha256 计算 + 去重（三分支：可重传/处理中 blocked/已存在引用） | 文件流 + 元数据 | fileRef（hash, path, size） | 🔴 P0 |
| F02 | 投影层管理：materials/blocks/anchors/concepts 四表的创建、查询、版本化（投影可重新生成，source_hash 变更触发重投影） | 原始文件 + 结构化结果 | 投影记录集 | 🔴 P0 |
| F03 | 向量索引管理：块内容 embedding 生成 + pgvector 写入（向量是索引不是存储，可重建） | blockId + 文本 | vector 记录 | 🟡 P1 |
| F04 | 发布状态机：private → published（复制原始文件到云端对象存储 + 投影入平台库）→ archived（下架）→ deleted（物理删除） | materialId + 动作 | 新状态 | 🔴 P0 |
| F05 | 删除分层处理：未发布删除（级联个人投影）/本地删除（不影响已发布）/下架（存量快照）/物理删除（备份窗口） | materialId + 删除级别 | 处理结果 | 🔴 P0 |
| F06 | 引用计数：同 hash 材料的引用增减，计数归零才物理删除对象存储文件 | hash + 增减 | 计数 | 🟡 P1 |
| F07 | 渲染副本存储（派生产物层④）：b1 格式转换产出的 HTML 渲染副本落对象存储 `{materialId}/render.html`，可从原始文件确定性重建（重建后 blockId 稳定，b2 F06 联动） | 转换结果 | renderRef | 🔴 P0 |
| F08 | 工作目录管理（文档管理器底座）：**本地仓库 = project07 真实目录（递归扫描 + 强制忽略 node_modules/.git/.next/dist/render）** + 目录约定路由（`courses/` 内走摄取解析，外走原始预览）+ 文件状态机（未处理/摄取中/可学/已教材化） | 工作目录路径 | 文件状态列表 | 🔴 P0 |

### 2.2 输入契约

```ts
interface MaterialRef {
  materialId: string;
  sourceHash: string;          // sha256，唯一真源标识
  sourcePath: string;          // 对象存储路径 {materialId}/source.{ext}
  renderer: 'html'|'markdown'|'article'|'exam'|'checklist'|'media';  // 渲染形态
  level: 'L0'|'L1'|'L2'|'L3';  // 分级（b1 产出）
  status: 'private'|'published'|'archived'|'deleted';
  refCount: number;            // 同 hash 引用计数
}
```

### 2.3 输出契约

```ts
interface DeleteResult {
  status: 'cascade_private'|'noop_published'|'archived'|'backup_window';
  affectedRefs: string[];      // 受影响的引用
  studentAssets: 'preserved'|'snapshot_degraded';
}
```

### 2.4 副作用
写对象存储（不可逆，物理删除走备份窗口）；写投影表（可重建）；更新引用计数；下架/删除事件广播（触发学生资产快照）。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | b1（投影数据）、s2（向量写入触发） | 投影与向量由上游产生，本模块管生命周期 |
| 被调用 | s2（检索读投影）、t1（锚点读投影）、p1（发布动作）、f1（用户数据挂载） | 所有上层模块以本模块为数据底座 |
| 数据 | PostgreSQL（materials/blocks/anchors/concepts/vectors）、对象存储抽象 | 借鉴 project01 s18（S3 回落本地） |
| 可复用性 | 高——所有学习材料的生命周期统一走本模块 | 未来 AI 教材生成（N-7）产物同样入本模块管理 |

---

## 4. 内部设计

### 4.1 核心流程

```
上传 → F01 存储 + sha256
  ├─ hash 已存在 → 引用计数 +1（去重分支）
  └─ 新 hash → 存储 → b1 分级处理（格式转换 → F07 渲染副本落存储）
      → F02 投影入库 → F03 向量化（异步）
发布 → F04：原文件复制云端 + status: published（与本地解耦）
删除 → F05 按级别处理（见 §2.1 表格）
```

### 4.2 关键决策

| 决策 | 理由 |
|---|---|
| 发布 = 复制不是引用 | 消除"删本地文件导致课程失效"的耦合 |
| 投影可重新生成 | 模型升级后可重结构化/重向量化，用户数据不丢 |
| 学生资产挂 blockId + 快照降级 | 教材流动、学生资产沉淀，两者解耦 |
| sha256 去重 + 引用计数 | 同材料多人上传只存一份（project01 f6 F04 已验证） |
| 渲染副本 = 派生产物层④（可重建） | 学习页只加载 render.html（b1 F08 归一线）；副本损坏/升级转换器时从原始文件重建，重建后 blockId 稳定 |
| **本地仓库 = project07 真实目录 + 目录约定路由**（2026-08-15 定稿 v0.4） | 用户定调：本地仓库就是 project07（= 未来 harness 会话 cwd），代码/说明书/教材全都能预览；「算不算课程」用**目录约定**判定——`courses/` 内走摄取解析（可发布上云），外走原始预览（不进 material 表）。比「单独课程目录」更对：预览是普惠的、课程是稀缺的，边界落在目录约定而非物理隔离 |
| **material 表只存课程** | 普通文件（代码/说明书）只做文件级预览，不建 material 行——materials 语义纯净，云端天然只有课程，污染从数据层杜绝而非靠 UI 过滤 |
| **渲染副本定位抽象 `resolveRenderLocation(material)`** | 按 `status` 分流：private → 本地 `render/`；published → 云端对象存储。Reader 只认 materialId，不感知物理位置（本地/云端打开统一） |
| **存储模型 = project01 三层精简（2026-08-15 定稿）** | 采纳 Raw/Compiled/用户数据三层（原始文件唯一真源 + 投影可重建 + 用户数据挂稳定 id）；**Rules 层 + 设计系统层不进 DB**（harness 原生：skill/preset 是文件、token 是 ui-primitives CSS——硬存 DB 复刻 harness 违反可插拔铁律） |
| **向量库 = pgvector（同库，弃 Chroma）** | 少一个独立进程（Chroma），向量与 block 同库同事务对齐 block_id；embedding 模型升级 → 重建 vectors 列，不动用户数据 |
| **数据表/向量管理 = 平台服务，非 harness 插件** | DB 建表/迁移/向量化/索引在 `ai-tutor` 平台服务（独立进程）；harness 侧 s2 只注册检索工具（HTTP 调平台服务）——「可插拔、可维护」落在平台服务（独立部署）+ harness 薄工具壳两层，DB 不进 harness 进程 |

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| 上传中断 | 分片上传 + 断点续传；hash 校验失败可重传 | "上传中断，请重试" |
| hash 冲突（处理中） | blocked 分支返回"材料处理中" | "这份材料正在处理中" |
| 发布时对象存储失败 | 事务回滚，status 保持 private | "发布失败，请重试" |
| 物理删除时引用计数 >1 | 拒绝物理删除，仅减引用 | "该材料被多人引用，已为你移除引用" |
| 投影重建失败 | 保留旧投影（版本化），告警 | 无（静默降级，旧投影可用） |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| AI 教材生成产物入库（N-7） | 生成产物走同一 MaterialRef 契约（level: L3） | 契约字段只增不改 |
| 多租户/机构教材库 | materials 加 tenantId（预留） | — |
| 版权管理（出版社授权） | materials 加 license 字段（预留） | — |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_upload_dedup | 同 hash 二次上传引用计数 +1，不重复存储 |
| F04 | test_publish_copy | 发布后删除本地文件，课程仍可读 |
| F05 | test_delete_layers | 四种删除级别的结果符合 §2.1 表格 |
| F05 | test_student_asset_preserved | 下架后学生标注/掌握度保留，引用块降级快照 |
| F02 | test_reproject | source_hash 变更后投影重建，用户数据不丢 |
| F08 | test_dir_scan | 工作目录放入新文件 → 扫描登记（sha256 去重）；已登记文件不重复处理 |
| F08 | test_file_state_machine | 文件状态流转：未处理 → 摄取中 → 可学 → 已教材化；摄取失败回未处理可重试 |

**验收标准**：
1. 发布后删本地文件 → 课程完整可学
2. 下架课程 → 存量学习者可继续学习，新加入被拒
3. 同材料 100 次上传 → 对象存储仅 1 份
4. 投影重建 → 学生标注/提问全部完好
