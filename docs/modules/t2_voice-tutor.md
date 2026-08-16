# T2 语音助教（语音输入 + 全双工 S2S）

> **状态**：📝 设计中（待用户确认）
> **版本**：0.3 | **最后更新**：2026-08-16（灵动岛重设计：轮盘+完整面板一体化，新增 F08 麦克风设备选择）
> **分类**：教学域（t_）
> **对应执行步骤**：MVP-I3（Step 3 语音）

---

## 0. 探查结论（实施前必填）

### 0.1 GitHub 现有 dsh 语音插件（2026-08-15 检索）

| 插件 | 能力 | 满足全双工 S2S？ |
|---|---|---|
| [dsh-plugin-voice-input](https://github.com/Hjay1101/dsh-plugin-voice-input) | 录音 → STT 转写 → 填 composer（阿里 qwen3-asr-flash / 小米 MiMo，priority failover，实时字幕 + 文本润色） | ❌ 仅 STT（**正好补「语音输入到文字框」缺口**） |
| [dsh-voice](https://github.com/Jesse-njx/dsh-voice) | 语音笔记转文字 + 朗读回复（STT+TTS 级联） | ❌ 级联，非原生 S2S |
| @meomeo-dev/dsh-voice / @liniukesi/dsh-voice-input | 同上 | ❌ |

**结论**：GitHub **无全双工 S2S 插件**（都是 STT/TTS 级联）；但 `dsh-plugin-voice-input` 可复用为**阶段 1「语音输入」**。

### 0.2 project01 对应实现（I18 语音助教 v3，生产跑通）

- 代码路径：`app/services/voice/`（16 文件 ~160KB Python：`s2s_base.py`/`doubao_realtime.py`/`qwen_realtime.py`/`pipecat_agent.py`/`voice_tool_bridge.py`/`voice_teaching_skill.py`/`i13_persist.py` 等）、`app/routers/voice_v2.py`（WS 端点）、前端 `VoiceOrb.tsx`/`useVoiceOrb.ts`
- 可复用资产（**高价值**）：
  - **S2S 协议层**：豆包 seeduplex（`doubao_realtime.py`，自定义二进制帧 352音频/550文本/450打断/359,559回合）+ Qwen-Omni Realtime（`qwen_realtime.py`）+ 通用注册表（`s2s_base.py`）
  - **Pipecat 管线**：编排（Pipecat v1.5，BSD-2）
  - **前端 VoiceOrb**：六态 + 双路 FFT 径向频谱环（Jarvis 风格）
  - **F17 麦克风选择器**（`VoiceTutorPanel`+`useVoiceOrb`，**本轮补迁的关键教训**）：`enumerateDevices` 枚举 audioinput + `deviceId:{exact}` 约束 + `localStorage`（key=`voice.input_device_id`）持久化 + `switchInputDevice` 热切换（失效回退系统默认）+ **实时电平条**（说话它不动=设备错了）+ **死流告警**（检测 >2.5s 数字黑 →「当前麦克风完全没有输入」）+ `inputDeviceLabel`（track.label 自查锚点）。project01 注释原话：「选错设备（系统默认通信设备被音箱/显示器抢占）是**语音无声的首要现场原因**」
  - **轮盘一体设计**：`LearnWheel`（52px hub 180° 弧扇 6 项，可拖动，portal→body，z160）是唯一常驻控件；「语音」项=灵动岛入口，语音激活时 hub 变波形+主色脉冲光环，**无独立语音球**；点开 `VoiceTutorPanel`（底部停靠完整面板）内含 F17 麦克风行
  - **真金教训**：`VOLCENGINE_API_KEY` 必须是**新版语音控制台 key**（X-Api-Key 形态，方舟文本 key 401）；豆包上下文改 system_role 合并注入（3900 字符预算）；559 帧≠TTS 完成（下行无声根因）；ChatRAGText(502)/ChatTTSText(500) 实网证死；豆包 `input_mod` 必须 `"audio"`（`"text"` 模式会丢弃音频帧 →「一直聆听不回话」）
- **不迁（会带 bug）**：STT（Whisper 本地 Python）、上下文注入（`set_context`→DB→`session.update`，依赖 project01 的 kp/cards/mastery schema）、7 语音工具（依赖 project01 DB schema）

### 0.3 兼容性评估（project01 → harness 基座）

| project01 组件 | 栈 | 兼容性 | 迁移判断 |
|---|---|---|---|
| S2S 协议层（doubao/qwen） | Python + WebSocket | ❌ | **提取为独立 Python 微服务**（符合「平台服务独立」铁律，同 PDF 摄取 M3-1） |
| Pipecat 管线 | Python | ❌ | 随微服务复用 |
| STT（Whisper） | Python | ❌ | 阶段 1 用云 ASR（豆包语音识别），不迁 Whisper |
| 上下文注入 | 依赖 project01 DB | ⚠️ | **重设计**（见 0.4） |
| 7 语音工具 | 依赖 project01 schema | ⚠️ | 适配到 blocks/锚点 |
| 前端 VoiceOrb | React + canvas | ✅ | 迁 UI（升级为「灵动岛」） |

### 0.4 上下文注入方式差异（关键，不可照搬）

| | project01（旧） | 本系统（新，已跑通） |
|---|---|---|
| 机制 | `set_context{kp_id}` → 后端查 DB → `session.update` **改系统指令**（mid-session） | 视口票据（锚点±K 块）+ `conversation.send(quote)` **上下文放进消息文本** |
| 依赖 | DB kp/cards/mastery | 块投影 + 锚点 |
| 状态 | 有状态（维护 session 指令） | 无状态（上下文随消息走） |

**迁移结论**：S2S 全双工的「上下文」不用 project01 的 `set_context`/`compose_instructions`，而是：**语音转写文本 + 当前视口锚点上下文（ViewportTicket），作为一条消息送进 harness 会话**——与「划线问 AI」完全同构（已跑通）。

---

## 1. 概述

### 1.1 一句话描述
两阶段：① **语音输入**（STT → 文字框，装现成插件）；② **全双工 S2S 语音助教**（豆包 seeduplex，Python 微服务复用 project01 协议层）+ **灵动岛/Jarvis 语音球**（酷炫 UI）。

### 1.2 解决的问题
1. 缺「语音输入到文字框」基础能力（阶段 1 补）
2. 全双工真实对话感（用户定调，朗读跟随废弃）
3. project01 语音迁移风险（Python 栈 + DB schema 差异）——用「微服务复用 + 上下文注入重设计」化解
4. 语音 UI 不够酷炫 → 灵动岛/Jarvis 效果

### 1.3 在系统中的位置
教学域旗舰体验。上游：h1 ask()（文字追问同源）、b2 锚点（跟读高亮）、h2 视口票据；下游：harness 会话日志（voice 标记）、成本记录。**Python 语音服务独立进程**（不进 harness）。

---

## 2. 功能规格与契约

### 2.1 功能清单（两阶段）

| 功能ID | 功能描述 | 阶段 | 优先级 |
|--------|---------|:------:|:------:|
| F01 | **语音输入**：composer 麦克风按钮 → STT → 填文字框（复用 `dsh-plugin-voice-input`） | 1 | 🔴 P0 |
| F02 | **S2S 全双工**：豆包 seeduplex 端到端语音，首音频 p95≤300ms | 2 | 🔴 P0 |
| F03 | **灵动岛语音球**：药丸形态 + 六态（idle/connecting/listening/thinking/speaking/degraded）+ 双路 FFT | 2 | 🔴 P0 |
| F04 | **正文跟读高亮**：AI 回答时对应块高亮跟随 | 2 | 🔴 P0 |
| F05 | **打断 barge-in**：五类事件区分（思考停顿不抢话） | 2 | 🔴 P0 |
| F06 | **会话落库**：voice 类型标记 + 转写 + 成本记录 | 2 | 🔴 P0 |
| F07 | **成本控制 C-1~C-7**：预算/记忆轻量/空闲暂停/硬顶/可观测 | 2 | 🔴 P0 |
| F08 | **麦克风设备选择**：枚举 audioinput + deviceId 精确约束 + localStorage 持久化 + 会话中热切换（失效回退默认）+ 实时电平条 + 死流告警（>2.5s 数字黑） | 2 | 🔴 P0 |

### 2.2 输入契约

```ts
// 语音轮次消息（harness 会话日志）
interface VoiceMessage {
  role: 'user'|'assistant';
  type: 'voice';
  content: string;               // 转写文本
  anchor?: ViewportTicket;       // 视口锚点上下文（0.4 差异：放消息文本，非 session 指令）
  voiceMeta?: { transcript?: string; interrupted?: boolean };
}
```

### 2.3 输出契约

```ts
interface VoiceCost {
  sessionId: string;
  audioSeconds: number; costEstimate: number;
  injectedChars: number;   // ≤3900 字符（C-2）
}
```

### 2.4 副作用
语音会话落库（voice 标记）；成本记录；S2S 连接生命周期（空闲 3min 暂停 C-5）。

---

## 3. 依赖

| 方向 | 模块/资产 | 说明 |
|---|---|---|
| 调用 | 豆包 S2S（seeduplex，`VOLCENGINE_API_KEY`）；阶段 1 云 ASR（豆包语音识别） | |
| 调用 | h1 ask()（文字追问）、b2（跟读锚点）、h2 ViewportTicket | |
| 调用 | **独立 Python 语音服务**（复用 project01 `services/voice/` 的 s2s_base/doubao_realtime/pipecat_agent） | 平台服务独立 |
| 被调用 | 会话 UI（转写显示）、轮盘语音入口 | |
| 数据 | conversation/message（type:voice）、成本表 | |

---

## 4. 内部设计

### 4.1 迁移方案（阶段 2 架构）

```
harness 侧（TypeScript）
  tutor-voice 插件（client 半边）
    ├── 灵动岛语音球（VoiceOrb 升级）
    ├── WS 客户端 → 连 Python 语音服务（:8xxx）
    └── 转写 text → conversation.send()（复用问 AI 机制）

Python 语音服务（独立进程，复用 project01）
  FastAPI + Pipecat
    ├── s2s_base.py / doubao_realtime.py / qwen_realtime.py（原样复用）
    ├── pipecat_agent.py（原样复用管线）
    ├── 上下文注入（重设计：接收 ViewportTicket，不查 project01 DB）
    └── 落库（重设计：转写回传 harness，由 harness 落会话日志）
```

**复用 vs 重写**：S2S 协议层 + Pipecat 管线**原样复用**；上下文注入、工具桥、落库**三处重写**（适配 harness blocks/锚点/会话）。

### 4.2 轮盘 + 灵动岛完整面板设计（一体，直接采用 project01 LearnWheel + VoiceTutorPanel）

**结构 = project01 的一体设计（`LearnWheel` 轮盘 + `VoiceTutorPanel` 灵动岛完整面板）**，不再用「独立语音球 + 悬浮 tab」的旧方案。

#### 4.2.1 轮盘（LearnWheel，唯一常驻控件）

- **52px hub**：点击展开 **180° 上半圆扇形**，6 项 = 学习 / 对话 / 文件 / 设置 / 考核 / **语音**；弧半径 122，逐项 36ms 错峰展开（cubic-bezier 弹性）。
- **纯图标圆钮**（44px）：`--ic` 主色 / `--icl` 浅底，悬停缩放 1.12 + 下方墨色文字 chip；选中/激活项实心主色 + 白色图标。
- **可拖动**（>6px 判定拖动，拖动即收拢扇形）：`fixed` 视口坐标 + `createPortal` 挂 body（真悬浮层，不被滚动容器/变换上下文裁剪）；z 高于 better-sidebar；刷新归位，不做持久化。
- **灵动岛语义**：语音激活时 **hub 变波形（4 根跳动音柱）+ 主色脉冲光环**，无独立语音件——hub 本身就是折叠态的灵动岛。
- hub 展开时旋转 135° 呈 ✕；常态呼吸光环（idleBreathe 2.6s）保可发现性。

#### 4.2.2 灵动岛完整面板（VoiceTutorPanel）

点「语音」项 → 底部停靠浮卡（宽 min(520px,100%)，max-height 70%，玻璃拟态），无遮罩（不因误点空白关闭）：

1. **头行**：上下文 chip（「语音助教」）+ 暂停/结束按钮
2. **主体**：Orb 频谱球（60px Jarvis 径向频谱环）+ 歌词蒙版字幕（闭合句 60% 透明度保留最近 ~4 句，当前句全亮）
3. **状态行**：连接中 / 聆听中 / 思考中 / 讲解中 / 已暂停
4. **F17 麦克风行**（见 4.2.3）：设备名 + 实时电平条 + 选择器 + 死流告警
5. 历史区（后续接入 harness 会话日志后补）

#### 4.2.3 F17 麦克风设备选择（**本轮补迁的核心，语音无声首要现场原因**）

| 组件 | 说明 |
|---|---|
| `enumerateDevices()` 枚举 `audioinput` | 列出所有麦克风设备（授权后 label 可读） |
| `deviceId:{exact}` 约束 | `getUserMedia` 指定设备；失效（OverconstrainedError）自动回退系统默认 |
| `localStorage` 持久化 | key=`voice.input_device_id`；null/缺项 = 系统默认 |
| `switchInputDevice()` 热切换 | 会话中换设备：旧流 stop + 旧源 disconnect → 接新流 |
| **实时电平条** | analyser RMS → volume 0–1，电平条填充宽度 = volume%；**探测器：说话它不动 = 设备错了，点名称切换** |
| **死流告警** | 采集链持续 ~2.5s 数字黑（RMS<1e-4）→ 「当前麦克风完全没有输入，点上方设备名切换试试」（仅聆听态显示，避免 TTS 回声消除误报） |
| `inputDeviceLabel` | track.label 自查锚点（显示当前设备名） |

**颜色复用 project01 `--v2-*` token（暖色系，用户定调）**——harness `--dsw-alias-*` 颜色太少，撑不起多 tab 配色：

| 用途 | token | 值 |
|---|---|---|
| 主品牌 | `--v2-primary` | `#5B7CB5` |
| 强调 | `--v2-accent` | `#C49A40` |
| 成功/说话态 | `--v2-success` | `#4A9B8E` |
| 失败/降级 | `--v2-fail` | `#C0755B` |
| tab ① 概念 | `--v2-card-concept` | `#4A9B8E` |
| tab ② 公式 | `--v2-card-formula` | `#5B7CB5` |
| tab ③ 理论 | `--v2-card-theory` | `#C49A40` |
| tab ④ 事件 | `--v2-card-event` | `#C0755B` |
| tab ⑤ 流程 | `--v2-card-process` | `#8B7AAA` |
| 背景/文字/边框 | `--v2-paper` / `--v2-ink` / `--v2-border` | `#FAFAF8` / `#1A1A1A` / `#EBEBE8` |

**状态色映射**：listening=primary、thinking=accent、speaking=success、degraded=fail、idle=neutral。

**酷炫要素**：
1. **Jarvis 径向频谱环**（24 柱双路 FFT + DPR 适配 + 六态：idle 慢呼吸 / connecting 脉冲 / listening mic 频谱 / thinking 旋转虚弧 / speaking tts 频谱 / degraded 灰阶呼吸）
2. **玻璃拟态**（半透明毛玻璃 + 边框高光 + 状态色流光）
3. **歌词蒙版字幕**：AI 说话字幕跟读（与 F04 正文高亮联动）
4. **打断反馈**：用户开口 → 快速色切 + 波纹扩散
5. **拖动钳制 + 刷新归位**；轮盘不持久化（麦克风选择持久化是唯一例外）

### 4.3 成本控制（C-1~C-7，沿用 project01 纪律）

| # | 策略 | 落点 |
|---|---|---|
| C-1 | S2S 按音频时长计费 | F02 豆包 seeduplex |
| C-2 | 指令预算 3900 字符 | 上下文注入（ViewportTicket 组装，优先级裁切） |
| C-3 | 不注入 soul 全文 | 助教定位行 + voice_modifier 片段 |
| C-4 | 语音记忆轻量化 | 最近 ~10 轮，不进文字压缩链 |
| C-5 | 空闲 3min 暂停 / 硬顶 | 连接生命周期 |
| C-6 | 工具按需取 | read_section 等按需（统一 D-1） |
| C-7 | 成本可观测 | 每次落库 + 面板可见 |

---

## 5. 错误处理

| 失败场景 | 处理策略 | 用户提示 |
|---|---|---|
| S2S 连接失败 | 重连（限次）→ 降级文字 | "语音暂不可用，可文字提问" |
| 空闲超时 | 自动暂停（C-5） | "已暂停，点击继续" |
| 打断误判 | 五类事件区分（思考停顿不抢话） | 无 |
| 豆包 key 无效（方舟文本 key 误用） | 校验 X-Api-Key 形态，启动报错 | "语音 key 无效，请用新版语音控制台 key" |

---

## 6. 扩展点

| 扩展方向 | 预留接口 | 向后兼容约束 |
|---|---|---|
| 音色库/多角色 | voice_modifier 参数 | 接口不变 |
| 本地私有化语音（M4-4） | 托管 API 抽象层可换本地 FunASR/Pipecat | 仅当托管不可行 |
| Qwen-Omni 双通道 | s2s_base 注册表（已支持 provider 切换） | 换 model=纯配置 |

---

## 7. 测试（功能覆盖矩阵）

| 功能ID | 测试用例 | 断言要点 |
|---|---|---|
| F01 | test_stt_input | 录音 → 转写填入 composer，可编辑后发送 |
| F02 | test_s2s_latency | 首音频 p95≤300ms（本地网络） |
| F03 | test_island_states | 灵动岛六态切换正确；FFT 频谱渲染 |
| F04 | test_follow_highlight | AI 回答时正文块高亮跟随 |
| F05 | test_barge_in | 打断后重新提问正常；思考停顿不抢话 |
| F06 | test_voice_persist | 语音轮次 type:'voice' 落库 |
| F07 | test_cost_budget | 注入 ≤3900 字符 + 成本落库 |
| F08 | test_mic_select | 枚举设备列表；选设备 → localStorage 持久化 + getUserMedia 带 deviceId.exact；说话电平条动；静音 >2.5s 出死流告警；失效 deviceId 回退系统默认 |

**验收标准**：
1. 阶段 1：composer 麦克风 → 说话 → 转写文本进文字框
2. 阶段 2：说「这一节讲了什么」→ 语音回答针对当前视口（锚点上下文）
3. 打断 → 重新提问正常；连续 3 轮上下文延续
4. 灵动岛六态 + 双路 FFT 频谱酷炫呈现
5. 成本记录落库，注入预算 3900 字符生效
6. **F08**：点「语音」→ 面板内可见当前设备名 + 电平条；说话电平条动；切设备热切换生效；静音 >2.5s 出死流告警
