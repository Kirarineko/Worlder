# ADR-0002：AI 辅助创作的集成方式（内置 harness vs MCP）

- **状态**：方向已确认 (MCP 先行, MCP 运行在主进程, 无 headless; 内置 Harness 基于 DeepSeek Harness, 后置); 详细方案待定, 尚未开工
- **日期**：2026-11-15
- **相关**：[ADR-0001 技术栈基线](0001-tech-stack.md)、[AGENTS.md](../../AGENTS.md)

## 决策更新（2026-11-15）

用户已确认以下方向：

1. 第一阶段先做 MCP。
2. MCP 与内置 harness 尽量共用同一套核心（World Operations）。
3. 为内置 harness 提前预留接口，但不在第一阶段实现。
4. MCP Server 运行在 Electron 主进程, 不提供 headless 模式或独立 CLI; 应用未运行时 MCP 不可用. 外部客户端只通过本机 Streamable HTTP 连接.

具体实现范围, 工具清单与里程碑尚未确认. 在收到详细设计方案并明确开工前, 不写代码; 协作规则见 [AGENTS.md](../../AGENTS.md).

## 内置 Harness 决策更新（2026-11-15）

用户已确认：

1. 内置 Harness 后置. 第一版只做左侧 AI 配置, 主要服务 MCP; 右侧栏只保留入口.
2. 内置 Harness 基于 DeepSeek Harness (DSH) 核心, 不自行实现 Agent 循环.
3. DSH 通过 utility process 加 SDK/JSON-RPC 接入, 随应用分发固定版本, 用户不需要安装 DSH/Node; 主进程分配内部端口和令牌, 不暴露 Web UI.
4. 右侧栏是内置 Harness 的 UI, 按 Copilot 方式做; 不复用 DSH 自带 Web UI.
5. 权限按普通 harness 模型: shell, 文件读写, 网络, 后续定制工具; 不允许 AI 操作 Git.
6. 默认审批: 只读 shell 自动; 写入, 删除, 网络, 访问世界外路径需要审批.
7. 会话前 checkpoint 包含未跟踪文件; DSH 遥测关闭.
8. 外部 MCP 继续只暴露领域工具, 使用严格信任模型; 内置 Harness 使用本地 agent 信任模型.
9. DSH 处于 developer preview, 随应用固定版本, 不自动更新, 不追每个版本; 包一层 `AssistantRuntime`, feature flag, 升级前回归.
10. DSH 的 headless 模式不使用; Worlder 仍然是 GUI 应用.

## 背景

AI 辅助创作是 Worlder 的核心能力，而不只是附加功能。目标场景包括：续写与润色、从零散笔记生成设定条目、跨条目一致性检查、地图区域描述、批量补全与重命名。

约束条件：

1. 世界观数据存放在本地 Git 仓库中，AI 的任何写入都必须可审查、可回滚。
2. 项目以 Apache-2.0 开源，需要控制长期维护成本，并避免替所有用户承担推理费用。
3. 目标用户既包括技术型作者，也包括不熟悉命令行与配置文件的小说作者、TRPG 主持人。
4. AI 需要理解“当前上下文”（打开的文档、选区、地图视口、相关条目），而不只是仓库里的文本。
5. 本地优先与隐私是产品基调，不能强制数据上云。

两条候选路线：

- **A. 内置 harness**：应用内实现 Agent 运行时，包括模型接入、工具调用循环、上下文组装、流式 UI、写操作审批与回滚。
- **B. 暴露 MCP**：Worlder 作为 MCP Server，把文档、地图、检索和写操作暴露为 tools / resources / prompts，由用户自己的 Agent 客户端（Claude、Cursor、Codex 等）驱动。

## 对比

| 维度 | A. 内置 harness | B. 暴露 MCP |
| --- | --- | --- |
| 首次体验 | 开箱即用，交互统一 | 需配置客户端、重启、选择 Server，门槛明显 |
| 模型能力 | 取决于用户接入的模型 | 直接使用用户已有的前沿 Agent 与订阅 |
| 上下文深度 | 可读取编辑器选区、地图视口、撤销栈等应用状态 | 只能看到显式暴露的资源与工具结果 |
| 交互形态 | 可做内联 diff、接受/拒绝、引用跳转、地图标注 | 以对话和工具调用为主，原生 UI 受客户端限制 |
| 写入安全 | 完全可控：审批、dry-run、快照、回滚 | 需在 Server 侧另做权限、审计、限流；调用方不可控 |
| 开发成本 | 高：Agent 循环、上下文工程、流式、重试、评测 | 中：协议适配、工具设计、跨进程调试 |
| 维护成本 | 高：模型与 Provider 频繁变化 | 中：MCP 规范演进与客户端能力差异 |
| 生态与传播 | 封闭在应用内 | 可被多个 Agent 客户端复用，利于传播与集成 |
| 开源可持续性 | 密钥管理、推理成本、滥用风险更复杂 | 定位为数据与工具层 |
| 主要风险 | 模型锁定、上下文窗口、做成“平庸的聊天框” | 配置摩擦、客户端能力参差、写权限滥用 |

## 关键判断

### 1. MCP 是集成面，不是产品体验

MCP 解决的是“外部 Agent 如何读写 Worlder”，不解决“作者如何顺手地使用 AI”。MCP-only 会把核心体验交给第三方客户端：你无法控制提示词、上下文组装、diff 展示与错误恢复，也很难保证非技术用户能完成配置。跨客户端调试还会显著拉长问题定位链路。

但 MCP 的优势同样明确，直接借用前沿 Agent 的规划能力、天然融入 Agent 生态，并且非常适合自动化与团队工作流。

### 2. 内置 harness 的难点不是推理，而是上下文与写入安全

不建议从零写 Agent 循环。模型接入、流式输出、工具调用可以用现有 SDK（Vercel AI SDK、各家官方 SDK、Agent SDK）完成。真正的产品差异在于：

- 能否把“当前文档 + 选区 + 关联条目 + 世界观规则 + 地图上下文”组装成高质量、可引用的上下文；
- 能否把 AI 写入变成可审查的补丁，而不是直接改文件；
- 能否用 Git 提供会话级检查点、差异对比和一键回滚；
- 能否针对领域任务做评测，而不是凭感觉调提示词。

如果这四点做不好，内置助手只会是一个比不过 Claude / Cursor 的聊天框；如果做好，它才是 Worlder 的护城河。

### 3. 两条路线应共享同一套工具契约

这是本 ADR 最重要的架构结论。不要把“内置工具”和“MCP 工具”做成两套实现，否则权限、校验和语义必然分叉。

建议先定义与传输无关的 **World Operations** 层，例如：

| 类别 | 操作示例 | 权限级别 |
| --- | --- | --- |
| 检索 | `search_world`、`read_document`、`list_links` | read |
| 文档 | `create_document`、`patch_document`、`move_document`、`link_documents` | propose-write |
| 地图 | `list_maps`、`get_map_region`、`add_marker`、`describe_region` | propose-write |
| 时间线 | `query_timeline`、`check_timeline` | read |
| 一致性 | `check_consistency`、`find_orphans` | read |

用一份 schema（如 Zod）定义参数与返回值，再导出 JSON Schema 给 MCP。权限分级、路径校验、审计日志在服务层统一实现。内置 Assistant 直接调用服务层；MCP Server 只是这层能力的协议适配器。

### 4. Git 是两条路线共同的安全底座

World Operations 和外部 MCP 的写入遵循同一流程：

1. 基于当前 HEAD 创建会话检查点（或临时分支）；
2. AI 只提交“建议补丁”，不直接覆盖工作区；
3. 应用内展示 diff，用户接受后落盘并提交；
4. 提交信息记录模型、会话 ID、工具调用摘要，作者标记为 `Worlder AI`；
5. 支持一键回滚整个 AI 会话。

对外部 MCP 客户端, Server 强制 "写入先进入待审队列"; 应用运行时统一审阅. 应用退出后 MCP 不可用, 客户端需要重新连接并重试. 这样外部客户端不能绕过审查直接改历史.

内置 Harness 如果使用 shell 或文件写工具, 可能直接修改工作区, 不再只提交建议补丁. 这条路径依靠会话前 checkpoint, 危险命令审批和 Git 回滚, 而不是逐条补丁审批. World Operations 的写操作仍然走提案; MCP 仍然走待审队列.

## 安全要求

### 外部 MCP

- **把仓库内容视为不可信输入**: 文档中可能藏有提示注入, 不能因为内容来自本地就信任.
- **只暴露领域操作**: 不暴露任意文件系统, Shell 或网络工具; 所有路径必须解析到世界根目录内, 拒绝越界与符号链接逃逸.
- **MCP 传输**: 仅使用 Streamable HTTP, 绑定 `127.0.0.1`, 校验 `Origin`, 要求本地访问令牌, 不开放通配 CORS. 不提供 stdio 模式.
- **最小权限**: 默认只读; 写操作逐次确认或按会话授权; 限制单次会话的写入次数与范围.
- **审计日志**: 记录客户端, 会话, 工具名, 参数摘要, diff 与提交哈希, 便于追责与回滚.
- **密钥管理**: 内置模式的 API Key 只存主进程与系统钥匙串, 绝不下发渲染进程或写入明文配置.

### 内置 Harness

- **普通 harness 信任模型**: 内置 Harness 是用户主动调用的本地 agent, 可以提供 shell, 文件读写, 网络和定制工具.
- **禁止 Git**: 拦截 `git`, `gh`, `.git`, `.gitignore`, `.gitattributes` 等命令和路径; Git 操作只在主进程执行.
- **审批**: 默认只读 shell 自动; 写入, 删除, 网络, 访问世界外路径需要审批; 设置可以切换为全部审批, 全部自动作为高风险选项默认关闭.
- **会话 checkpoint**: 每次会话前在临时 ref 上创建 checkpoint, 包含未跟踪文件; 结束展示变更并支持整体回滚.
- **环境隔离**: Shell 的 cwd 固定在世界根目录; 不继承模型 API Key 和系统密钥; 记录命令和工具日志.
- **内部端口**: DSH 绑定 `127.0.0.1`, 主进程分配端口和每次启动令牌, 不使用 3080, 不暴露 Web UI.
- **遥测**: DSH telemetry 默认关闭.
- **残留风险**: Git 只能覆盖世界目录内已跟踪和 checkpoint 覆盖的内容; 世界外文件, 凭据, 网络外传, 间接调用 Git 不在保护范围内.

## 决策建议

采用 **C：共享 World Operations 层 + 双适配器**，分阶段落地：

1. **先做工具层**：定义 World Operations 的 schema、权限与 Git 写入事务。它是两条路线的共同地基。
2. **第一版先发布 MCP Server**: 运行在主进程, 以本机 Streamable HTTP 为主, 用支持该传输的 Claude / Cursor 等客户端验证工具粒度, 上下文质量与写入策略. 成本低, 反馈真实, 也能尽早进入 Agent 生态.
3. **再实现内置 Assistant**: 基于 DeepSeek Harness 核心, 通过 utility process 和 SDK/JSON-RPC 接入; 复用 World Operations 作为定制工具; 右侧栏自己写 React UI; 不直接复用 DSH Web UI. 优先覆盖 3-5 个高频场景 (续写, 生成条目, 一致性检查, 地图区域描述), 而不是做通用聊天. Provider 层支持 OpenAI 兼容接口, Anthropic, Gemini, Ollama / LM Studio.
4. **内置 Assistant 不通过 MCP 回环**: 直接调用 World Operations 或 DSH 定制工具; MCP 只服务外部客户端. 这样可以避免同一套能力在两条链路上分叉.

### 何时调整顺序

| 首要目标 | 建议 |
| --- | --- |
| 非技术作者开箱即用，AI 是主要卖点 | 内置优先，但工具层仍先行 |
| 快速 MVP、验证工具设计、技术型用户 | MCP 优先 |
| 团队协作, 批量处理 | MCP + 应用内批量审批 |
| 深度内联交互（选区改写、diff、地图标注） | 内置 |
| 零推理成本、借用前沿 Agent | MCP |
| 隐私敏感、本地模型 | 内置（Ollama 等） |

## 后果

**正面**

- 工具契约、权限与 Git 事务只实现一次，两条路线不会分叉。
- MCP 先行可以用较低成本验证领域工具设计，并尽早获得外部生态反馈。
- 内置 Assistant 后续可以专注 UX 与上下文质量，而不是重复造协议层。
- 开源项目不承担默认推理成本，用户可用自己的模型或订阅。

**成本与风险**

- 需要同时维护协议适配与内置 Agent 两个前端，但共享核心后增量可控。
- MCP 客户端能力差异大（部分客户端对 resources / prompts 支持有限），读操作也应提供工具形式。
- 外部客户端的写入审查会增加一次交互，需要在安全与流畅度之间调参。
- MCP 可用性绑定应用运行状态, 应用退出后客户端无法调用; 只支持 Streamable HTTP 的客户端范围也比 stdio 窄.
- 内置 Assistant 需要持续做模型兼容与评测，属于长期投入。
- DSH 处于 developer preview, 有 breaking changes; 必须固定版本, 适配层隔离, 使用 feature flag.
- 内置 Harness 提供 shell 和网络后, Git 只能兜住世界目录内已跟踪和 checkpoint 覆盖的内容; 世界外文件, 凭据, 网络外传属于已知残留风险.
- 右侧栏和 AI 配置需要额外 UI; 第一版只做左侧 AI 配置, 右侧栏后置.
- 安装包包含 DSH runtime, 体积增加; DSH 不自动更新, 随应用发布.

## 待确认

- 目标用户中非技术作者的比例，以及 AI 是否作为首要获客点。
- 内置 Harness 使用 shell 直接写文件时, 会话 checkpoint 和 Git 回滚的具体交互.
- 需要支持哪些 MCP 客户端, 以及是否接受只支持 Streamable HTTP 带来的兼容性限制.
- 关闭主窗口后应用是否继续在托盘运行; 这决定 MCP 在窗口关闭后是否仍可用.
- 是否需要支持本地模型，以及最低硬件假设.