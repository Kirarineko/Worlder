# 内置助手与 AI 配置

- **状态**: 设计草案
- **日期**: 2026-11-15
- **范围**: 左侧 AI 配置, 右侧内置 Harness 栏, DeepSeek Harness 运行时, 信任模型
- **相关**: [文档管理总览](document-management.md), [Git 面板](git.md), [ADR-0002](../adr/0002-ai-integration.md), [地图数据模型](map-model.md)

## 阶段

第一版:

- 只做左侧 `AI 配置`.
- 主要服务 MCP 和模型 Provider 配置.
- 不做右侧内置 Harness 栏.
- 右侧栏只保留入口和占位状态.

后续:

- 接入 DeepSeek Harness 核心.
- 右侧栏按 Copilot 方式提供聊天, 上下文, 工具卡片, 提案, diff, 轨迹.

## 左侧 AI 配置

选中左侧轨道 `AI 配置` 时, 资源管理器显示配置面板, 编辑区保持当前文档.

内容:

- Provider: DeepSeek, OpenAI 兼容接口, Anthropic, Gemini, Ollama, LM Studio.
- 模型列表和默认模型.
- API Key, Base URL. Key 只存主进程和系统钥匙串.
- MCP Server 列表, 传输状态, 连接测试.
- 审批策略:
  - 只读命令自动.
  - 写入, 删除, 网络, 访问世界外路径需要审批.
  - 可以切换为全部审批. 全部自动作为高风险选项, 默认关闭.
- 上下文开关:
  - 当前文档.
  - 选区.
  - 相关条目.
  - 地图视口.
- 内置 Harness 状态: 未启用, 启动, 停止, 打开右侧栏.

第一版即使不做内置 Harness, 也要保留 Provider 和 MCP 配置.

## 右侧 Harness 栏

后续版本实现, 和 Copilot 一样:

- 独立于左侧轨道, 在任何板块都可以打开.
- 默认关闭, 从顶栏按钮或快捷键打开.
- 宽度 320-420px, 可拖拽, 可折叠. 窄窗口变成覆盖层.
- 不改变左侧状态, 只压缩编辑区.

布局:

- 顶部: 当前会话, 模型, 新会话, 历史, 关闭.
- 上下文条: 当前文档, 选区, 地图视口, 相关条目.
- 中间: 聊天流, 工具调用卡片, 提案卡片, diff, 接受/拒绝, 回滚.
- 底部: 输入框, 附加上下文, 模型选择, 发送/停止.
- 详情抽屉: trajectory, 工具参数, 耗时, token.

右侧栏自己写 React UI, 不直接复用 DSH 的 Web UI.

## DeepSeek Harness

- 内置 Harness 基于 DeepSeek Harness 核心, 不自行实现 Agent 循环.
- DSH 采用 MIT 许可证, 和 Apache-2.0 兼容, 保留第三方许可证.
- DSH 处于 developer preview, 会有 breaking changes.
- 随应用附带固定版本, 不自动更新, 不追每个 DSH 版本.
- 用户不需要安装 DSH 或 Node, 分发时直接带运行时.
- 接入方式: utility process 加 SDK/JSON-RPC.
- 主进程启动和停止 DSH, 分配内部端口和访问令牌.
- 内部端口绑定 `127.0.0.1`, 不使用 3080, 端口冲突时自动换一个.
- 渲染进程不直连 DSH, 只和主进程说话.
- 包一层 `AssistantRuntime`, 以后可以换实现.
- feature flag, DSH 挂了不影响主应用启动.
- DSH 自带 Web UI 和外部 server 不使用; 只走内部 SDK/JSON-RPC.
- 打包时附带 DSH 许可证和第三方声明.
- DSH 的模型适配是插件, DeepSeek 只是其中之一.
- DSH 的 session log 和 trajectory 用于审计, 调试, 恢复.
- DSH 的 headless 模式不使用. 不会把 Worlder 做成 headless.

## 更新与分发

- DSH 版本随应用发布, 不自动更新.
- 不追每个 DSH 版本, 只在需要修 bug, 安全, 模型兼容时升级.
- 升级前跑回归: 工具调用, 审批, 会话恢复, 中断, 端口, 许可证.
- 安装包包含 DSH runtime 和许可证, 不要求用户单独安装.
- 安装包体积会增加; 安装或更新失败不影响主应用启动.
- 端口和令牌由主进程管理, 用户不需要配置.

## 工具

内置 Harness 使用普通 harness 权限:

- Shell.
- 文件读写.
- 网络和 web search.
- 后续定制工具: World Operations, 地图工具, 文档检索, 提案写入.

不允许:

- AI 操作 Git.
- AI 修改 `.git`, `.gitignore`, `.gitattributes`.
- AI 调用 `git`, `gh` 等命令.

World Operations 仍然是领域工具层. MCP 和内置 Harness 共用这一层, 但信任模型不同.

## 审批

默认策略:

- 只读 shell 命令自动执行.
- 写入, 删除, 网络, 访问世界外路径需要审批.
- 设置可以切换为全部审批. 全部自动作为高风险选项, 默认关闭.

审批 UI:

- 显示命令, cwd, 影响范围.
- 批准一次, 批准本会话, 拒绝.
- 拒绝后把原因返回给模型.
- 记录审批日志.

## Git 防护

- Shell 工具拦截 `git`, `gh`, `.git`, `.gitignore`, `.gitattributes`.
- Git 操作只在主进程执行.
- 不向 DSH 暴露 Git 凭据.
- 每次会话前, 主进程在临时 ref 上创建 checkpoint, 包含未跟踪文件.
- 会话结束展示变更, 支持整体回滚.
- Shell 的 cwd 固定在世界根目录.
- Shell 环境不继承模型 API Key 和系统密钥.
- DSH 遥测默认关闭.

## 残留风险

Git 不是完整安全网:

- Git 只覆盖已跟踪文件. 未跟踪文件靠会话前 checkpoint.
- 世界目录外的文件, 凭据, 浏览器数据, 网络外传, Git 管不了.
- 有 shell 就能间接调用 Git, 例如通过 Python 或脚本. 命令拦截不是沙箱.
- 真要硬隔离, 需要容器或只读 `.git` 的沙箱, 比普通 harness 重很多.

按当前产品决策, 第一版内置 Harness 接受普通 harness 风险, 用 "拦截 Git, 会话 checkpoint, 危险命令审批" 作为最低护栏. 文档和 UI 要明确这些风险, 不能写成 "Git 能兜住一切".

## 与 MCP 的边界

- 外部 MCP 客户端只暴露领域工具, 保持严格安全模型.
- 内置 Harness 是用户主动调用的本地 agent, 使用普通 harness 信任模型.
- 两套信任模型分开, 不要把 MCP 的安全边界一起放宽.
- ADR-0002 的安全要求需要按这个区分更新.

## 工作流

1. 用户在左侧 AI 配置里选择 Provider, 模型, 填写 Key.
2. 用户打开右侧 Harness.
3. 主进程启动随应用附带的 DSH utility process, 分配内部端口和访问令牌.
4. 渲染进程通过主进程发送消息, 上下文和审批.
5. DSH 调用工具, 需要审批时暂停.
6. 写操作生成提案, 右侧栏展示 diff.
7. 用户接受后, 主进程落盘并创建 Git 检查点.
8. 用户拒绝后, 提案丢弃, 原因返回模型.
9. 会话结束, 主进程展示变更, 支持整体回滚.

## 第一版不做

- 右侧 Harness 栏.
- DSH 运行时.
- 自动批准所有命令.
- 容器或沙箱隔离.
- 多 Agent 并行 UI.
- 语音, 图片输入.

## 验收

第一版:

- 左侧 AI 配置可以配置 Provider, 模型, Key.
- MCP Server 可以添加, 测试, 查看状态.
- 审批策略可以设置.
- 内置 Harness 显示未启用状态.

后续:

- 右侧栏可以打开, 关闭, 拖宽.
- 聊天可以流式输出.
- 工具调用和审批卡片可以显示.
- 写操作可以 diff, 接受, 拒绝, 回滚.
- Shell 命令审批可用.
- Git 命令被拦截.
- 会话 checkpoint 包含未跟踪文件.
- DSH 随应用启动, 不需要用户安装.
- 内部端口不是 3080, 每次启动有访问令牌, 渲染进程不直连.
- DSH 崩溃不影响主应用.