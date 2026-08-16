# H3 设计系统（筛选移植：图标集 + 基元规范 + 品牌色对齐 harness）

> **状态**：📝 设计中（待用户确认）
> **版本**：0.2 | **最后更新**：2026-08-15
> **分类**：harness 对接层（h_）
> **对应执行步骤**：MVP-I1（校正轮：替换 focus-reader（原 ai-tutor-ui）第一版混入的自定义 SVG 与非标准 token）

---

## 0. 探查结论（实施前必填）

### 0.1 project01 对应实现（**筛选搬运，非整套移植**）

| 资产 | 路径 | 处置 | 理由 |
|---|---|---|---|
| **图标集（ic_ds 系列）** | harness `@deepseek-ai/dsh-client-ui-primitives` 的 `icons/index.tsx` | ✅ 直接用 | `fill="currentColor"` 16px 图标，与原生完全同源——比搬 project01 的 Lucide stroke 风格更对齐 harness |
| **基元组件** | harness `ui-primitives` 的 `Button`/`Pill`/`StateDot`/`Tooltip`/`DisclosureRow` | ✅ 直接用 | token 化原子组件，禁内联 style |
| **6 条强制规则** | `TOKENS.md` §5 | ✅ 搬 | 中性约束（禁 hex/禁 px/icon 必带 aria） |
| **Warm Mineral 暖色 token**（navy `#5B7CB5`/amber `#C49A40`/paper `#FAFAF8`） | `od/tokens.css` | ⚠️ **默认不搬；语音（t2 灵动岛）例外复用** | 全局暖色与 harness 冷色控制台风冲突；但语音灵动岛需多 tab 配色（5 卡片色），harness `--dsw-alias-*` 太少 → t2 复用 `--v2-*` token（见 t2 §4.2） |

### 0.2 当前 focus-reader（原 ai-tutor-ui）污染现状（校正对象）

1. emoji 图标 6 处（GlobalWheel `📖💬📁⚙📝🎙`）——无 aria、跨平台不一致
2. 硬编码主色 `rgba(65,118,230,*)`（harness 默认蓝，散落浮动条/分隔条/轮盘光环）
3. 硬编码 px 间距、全内联 `style={{...}}`、混用 `var(--dsw-alias-*)` 与硬编码值

### 0.3 harness 对应能力（颜色层对齐它，不自建）

- harness `ui-theme` 提供 `--dsw-alias-*` 全套语义 token（`bg-base/layer-1/layer-2/overlay`、`border-l1/l2`、`label-primary/secondary`、`state-error/success/warn`、**`brand-primary`**）+ `theme.register({id, colorScheme, tokens})` 注册主题，每 token 强制明暗两套（`ui-theme/src/client/index.ts`）
- 结论：**颜色/间距/圆角/字体一律复用 harness `--dsw-alias-*` 与主题机制；只搬「图标集 + 基元规范 + 强制规则」三样中性资产**。品牌色定制（如需）经 `theme.register()` 覆盖 `--dsw-alias-brand-primary`，明暗自动跟随。

---

## 1. 概述

### 1.1 一句话描述
筛选移植 project01 的中性资产（图标集 + 幽灵按钮基元 + 强制规则），颜色层对齐 harness 主题 token——替换第一版混入的 emoji/硬编码色/非标准 token，避免「暖色四不像」。

### 1.2 解决的问题
1. emoji 图标无无障碍、跨平台不一致 → 统一 stroke `currentColor` SVG
2. 硬编码主色/间距/token 混用 → 统一到 harness `--dsw-alias-*` + 强制规则
3. 与 harness 视觉冲突 → 颜色层不引入 Warm Mineral 暖色，复用 harness 主题

### 1.3 在系统中的位置
harness 对接层（h_）。上游：project01 图标/基元（搬运源）；下游：h2 壳层、PreviewPane/Reader/GlobalWheel、浮动条。与 b2 渲染副本「教材原文样式」互不干扰——设计系统只管平台 chrome，不管教材内容样式。

---

## 2. 功能规格与契约

### 2.1 功能清单

| 功能ID | 功能描述 | 输入 | 输出 | 优先级 |
|--------|---------|------|------|:------:|
| F01 | 图标集移植：`Icon.tsx` 51 图标（stroke=2、currentColor、aria-hidden） | 图标名 + size | React SVG | 🔴 P0 |
| F02 | 基元组件：`IconButton`（幽灵、size 32/36/40、label 必填） | props | 基元 | 🔴 P0 |
| F03 | 颜色层对齐：tutor 组件全部改用 `var(--dsw-alias-*)`（含 `brand-primary`），禁硬编码色 | 组件 | token 化样式 | 🔴 P0 |
| F04 | 强制规则：禁硬编码 hex/rgba、icon 必带 aria-label、禁 emoji 图标 | 代码 | lint/审查 | 🔴 P0 |
| F05 | 品牌色定制（可选）：`theme.register()` 覆盖 `--dsw-alias-brand-primary` 明暗两套 | 主题定义 | 品牌主题 | 🟡 P1 |

### 2.2 输入契约

```ts
interface IconProps { size?: number; color?: string /* 默认 currentColor */; className?: string }
interface IconButtonProps { size?: 32|36|40; label: string /* 必填 aria-label + title */ }
// 颜色引用（组件内唯一合法写法）：var(--dsw-alias-*)  —— harness 主题 token
```

### 2.3 输出契约

- `Icon` 组件：51 个命名导出，`fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap/Linejoin="round" aria-hidden="true"`
- 组件内禁止：`#[0-9A-Fa-f]{3,8}` / `rgba(65,118,230` 等硬编码色、emoji 图标
- F05 主题：`theme.register({id:'tutor', colorScheme, tokens: { '--dsw-alias-brand-primary': {light,dark} }})`

### 2.4 副作用
注入图标组件（无全局副作用）；F05 注册主题（可撤销）。不触碰教材渲染副本样式（iframe 内自包含）。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | project01 `Icon.tsx`/`IconButton.tsx`（搬运源，只读） | |
| 调用 | harness `ui-theme`（`--dsw-alias-*` + `theme.register`，F03/F05） | |
| 被调用 | h2 壳层、PreviewPane/Reader/GlobalWheel、浮动条、Step 2-6 tutor UI | |
| 数据 | 无（静态资产 + 主题注册） | |
| 可复用性 | 高——所有 tutor UI 组件唯一视觉源 | |

---

## 4. 内部设计

### 4.1 关键决策

| 决策 | 理由 |
|---|---|
| **颜色层不搬 Warm Mineral 暖色，复用 harness `--dsw-alias-*`** | 用户定调：Warm Mineral 自带暖色 UI 风格，与 harness 冷色控制台不搭，整套搬 = 四不像。正确做法是「tutor 组件跟随 harness 主题」，而非另起色系 |
| **只搬图标集 + 基元组件 + 强制规则（全部来自 harness `ui-primitives`）** | 图标用 harness `ic_ds` 系列（`fill=currentColor`，与原生同源）、组件用 `Button`/`Pill`/`StateDot`，规则中性——不搬 project01 的 Lucide stroke 图标（风格不一致） |
| **品牌色定制走 `theme.register()` 而非独立 CSS 变量** | harness 主题机制强制明暗两套 + 自动切换；独立 `--v2-*` 变量要自己管明暗，还会与 harness token 混用 |
| **图标直接 import harness `ui-primitives`（不逐个搬运）** | `@deepseek-ai/dsh-client-ui-primitives` 在 externals 白名单，随 harness 升级自动同步，零搬运成本 |

### 4.2 图标映射表（GlobalWheel 6 项 + 布局 + 浮动条）

| 当前（emoji/文字） | 目标 icon | 源 |
|---|---|---|
| 📖 学习 | `IconBrowseOutline16` | ui-primitives |
| 💬 对话 | `IconNewChatOutline16` | ui-primitives |
| 📁 文件目录 | `IconFolderOpenOutline16` | ui-primitives |
| ⚙ 设置 | `IconSettingsOutline16` | ui-primitives |
| 📝 考核 | `IconListPenOutline16` | ui-primitives |
| 🎙 语音 | `IconPlayOutline16` | ui-primitives |
| hub 加号 | `IconPlusOutline16` | ui-primitives |
| 专注模式 / 返回 | `IconFullscreenOutline16` / `IconChevronLeftOutline14` | ui-primitives |
| 刷新 | `IconRefreshOutline16` | ui-primitives |

### 4.3 强制规则（移植 project01 TOKENS.md §5，MVP 先上 3 条硬门）

| # | 规则 | MVP 执行 |
|---|---|---|
| 1 | 禁硬编码 hex/rgba 颜色（一律 `var(--dsw-alias-*)`） | eslint + review |
| 2 | icon 按钮必带 `aria-label` | `Button` icon-only 时必带 aria-label（review 门） |
| 3 | 禁 emoji 图标（一律 `ic_ds` fill=currentColor SVG） | review |
| 4-6 | 禁硬编码 px / Layer2 禁 primitive / 禁内联 style | 🟡 P1 渐进 |

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| `--dsw-alias-*` token 未加载 | 组件内默认值兜底 | 无（视觉降级不阻断功能） |
| 图标名不存在 | TS `keyof typeof` 编译期报错 | 开发期可见 |
| F05 主题注册冲突 | `theme.register` 抛错，捕获告警 | 无 |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 独立 Next.js 前端复用 | Icon.tsx 纯组件 + harness token 定义可导出 | 图标命名不破坏性变更 |
| 组件库扩充（Button/Badge/Card） | 按 harness `ui-primitives` 渐进，不引 project01 暖色 | 基元只增不改 |
| 品牌色定制 | F05 `theme.register` 覆盖 `--dsw-alias-brand-primary` | 只改值不改名 |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_icon_render | 51 图标渲染 `<svg aria-hidden="true" stroke="currentColor">`，无 emoji/`<text>` |
| F01 | test_wheel_no_emoji | GlobalWheel 6 项 DOM 无 emoji，替换为 svg |
| F03 | test_no_hardcoded_hex | 组件源码无 `#[0-9A-Fa-f]{3,8}` / `rgba(65,118,230` |
| F04 | test_icon_aria | 所有 icon-only 按钮有 `aria-label` |
| F05 | test_brand_theme | `theme.register` 覆盖 `--dsw-alias-brand-primary`，明暗切换生效 |

**验收标准**：
1. GlobalWheel/浮动条/文件卡片零 emoji、零硬编码色
2. 图标集 51 个自 Icon.tsx 搬运，stroke=currentColor、aria-hidden
3. 颜色层统一到 `--dsw-alias-*`，不出现 Warm Mineral 暖色硬编码
4. 品牌色（如需）经 `theme.register` 注入，明暗跟随 harness
