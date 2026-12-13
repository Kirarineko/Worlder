# 内置助手与 AI 配置

- **状态**: 实施中; 基础助手和系统提示词替换已实现, 世界专用能力和文件级回滚待做
- **日期**: 2026-11-22
- **更新**: 2026-12-01
- **范围**: AI 配置, 右侧 Harness 栏, OpenCode V2 SDK 运行时, 权限与系统提示词
- **相关**: [文档管理总览](document-management.md), [Git 面板](git.md), [ADR-0002](../adr/0002-ai-integration.md), [地图数据模型](map-model.md)

## 总览

- AI 运行时使用 OpenCode V2 SDK.
- 不 fork OpenCode. 使用 `@opencode/sdk` 加服务端插件和自写 React UI.
- 不使用 OpenCode TUI 和 desktop.
- 保留 bash, 文件读写, 网络, subagent 等一般 coding agent 能力.
- Git 是固定硬限制; 另外提供标准/完全访问模式和危险命令拦截. 提交和 checkpoint 只在主进程.
- 世界根目录和子目录的 `AGENTS.md` 默认加载.
- 项目插件默认不加载; 信任流程未实现, 当前不加载任意项目插件.

## 实现进度 (2026-11-30)

已实现:

- OpenCode SDK utility process, IPC, 启动, 停止, 重启和状态显示.
- 同一世界的并发请求共用一次启动. 切换或关闭世界会取消未完成的启动并停止旧进程.
- Provider, 模型, API Key, 模型列表获取和 reasoning effort.
- 模型上下文上限可手动覆盖; 留空时使用提供商元数据, 未知模型回退到 200k.
- 流式聊天, 会话历史, 搜索, 置顶, 分支, 重命名, 删除和对话回滚.
- 工具卡片, 权限审批, 工作区外路径确认, shell 命令确认, 完全访问模式, 危险命令拦截和权限决定通知.
- `AGENTS.md` 启动时递归注入.
- Skills, Build/Plan 模式, 文件和图片附件.
- 附件气泡, 图片缩略图和全图预览, 文件跳转或只读预览.
- 上下文占用环, token 详情气泡和手动上下文压缩.
- 压缩后保留历史并显示压缩分割线; 等待首个回复时显示折叠思考占位卡.
- Git/gh 和 `.git` 路径拦截.
- 系统提示词替换: 主系统 prompt 按模型选择 Worlder/provider 版本, Explore 和 Summary 使用专用 prompt, 工具说明按可用工具渲染.

部分实现:

- Subagent 工具可用, 但没有专门 UI.
- 真实在线回归只覆盖部分 provider; Anthropic, Gemini 和 OpenAI Responses 仍需补测.
- 权限只有审批和访问模式; 规则编辑, 审计日志和始终允许的撤销入口未做.
- 右侧栏有工具卡片和 diff 展示, 但没有 checkpoint 和步骤回滚.

未实现:

- 当前文档, 选区, 地图视口和相关条目的上下文注入.
- 提示词查看和编辑界面; 当前提示词随应用打包, 修改需要改源码.
- 压缩请求的用户提示词, 标题代理和 `/init` 等命令仍使用 SDK 默认内容.
- World Operations 检索和地图编辑提案.
- 会话 checkpoint 和 OpenCode snapshot; 当前 `snapshots: false`.
- 项目插件信任流程.
- token/费用, trajectory 和运行时日志.

## 阶段

- 设置页 `AI 助手` 配置. (基础已实现)
- OpenCode SDK 运行在 utility process, 随应用分发, 用户不需要安装 OpenCode. (已实现)
- 右侧 Harness 栏, 可以聊天, 带上下文, 显示工具调用, 审批, diff 和 subagent. (基础已实现; 当前文档上下文, subagent 专门 UI 和地图 diff 未完成)
- 系统提示词替换. (基础已实现: 主 prompt, Explore 和 Summary; 压缩用户提示词, 标题和命令仍用 SDK 默认)
- `AGENTS.md` 默认加载. (已实现)
- 项目插件信任提示, 未信任插件不加载. (未实现, 当前不加载项目插件)
- World Operations 检索和地图编辑工具. (未实现)
- 地图编辑的 diff, 接受/拒绝. (未实现)
- bash, 文件写入和网络工具的权限管理. (基础已实现; 规则编辑和审计未实现)
- Git 命令和 `.git` 路径拦截. (已实现)
- 会话 checkpoint 和 OpenCode snapshot. (未实现)

## AI 配置

当前实现入口在应用设置页的 "AI 助手" 区块, 不是左侧轨道. 左侧轨道方案未采用.

当前已实现: Provider, 模型, API Key, Base URL, 默认模型, reasoning effort, 模型列表获取和访问模式. 其余项目仍是目标.

内容:

- Provider: DeepSeek, Moonshot, 阿里云百炼, OpenAI, Anthropic, Gemini, OpenAI 兼容接口, Ollama, LM Studio 和手动设置.
- 模型列表和默认模型.
- API Key, Base URL. Key 由主进程使用系统安全存储保存; 系统没有安全存储时会明文保存并提示.
- OpenCode 运行时: 版本, 状态, 启动, 停止, 重启, 日志入口.
- 系统提示词:
  - 使用 Worlder 默认 prompt.
  - 可以查看和编辑.
  - 可以恢复默认.
  - 保存前提示会影响所有会话.
- 权限规则:
  - 查看 OpenCode 当前规则.
  - 调整 allow, ask, deny.
  - Git 规则固定为 deny, 不允许在 UI 里放开.
- 上下文开关:
  - 当前文档.
  - 选区.
  - 相关条目.
  - 地图视口.
- 会话 checkpoint: 是否包含未跟踪文件, 保留时长, 清理方式.
- OpenCode snapshot 开关和存储位置.
- 插件信任: 当前世界发现的插件, 状态, 指纹, 撤销.
- `AGENTS.md`: 默认加载, 可以查看加载了哪些文件.

配置面板不包含 MCP Server 列表, 传输状态和连接测试.

## 右侧 Harness 栏

和 Copilot 一样:

- 独立于左侧轨道, 在任何板块都可以打开.
- 默认关闭, 从顶栏按钮或快捷键打开.
- 宽度 320-560px, 可拖拽, 可折叠. 窄窗口变成覆盖层.
- 不改变左侧状态, 只压缩编辑区.

布局:

- 顶部: 当前会话, 新会话, 历史, 关闭.
- 中间: 聊天流, 工具调用卡片, 审批卡片, 提案卡片, diff, 接受/拒绝, 回滚.
- 底部: 输入框, 附加上下文, 模型选择, 发送/停止.
- 详情抽屉: trajectory, 工具参数, 耗时, token, subagent.

当前实现: 聊天, 工具卡片, 审批卡, 对话回滚, 模型选择, 附件, Skills, Build/Plan 模式和访问模式. 地图提案卡, diff 接受/拒绝和详情抽屉未实现.

右侧栏自己写 React UI, 不直接复用 OpenCode 的 TUI 或 desktop.

事件处理:

- 事件流不补发. 打开右侧栏时先调 `session.context` 拉历史, 再订阅实时事件.
- 流式文本, 工具调用, 权限请求, subagent 和错误都通过事件推送.
- 工具卡片显示命令或路径, 参数和结果.
- 权限卡片显示动作, 资源, 始终允许的范围, 支持一次, 始终允许, 拒绝.
- 文档编辑以 diff 卡片展示; 地图提案卡和待审地图编辑未实现.

## OpenCode SDK

- 使用 `@opencode/sdk` 2.3.2, MIT 许可证.
- SDK 在应用进程内启动, 不监听 HTTP 端口.
- 运行在 Electron utility process, 崩溃不影响主应用.
- 主进程启动和停止 SDK, 管理配置, 数据库路径, 密钥和日志.
- 使用固定配置, 不把世界目录的 `opencode.json` 当作运行时配置; 只读取其中的插件清单用于信任提示. `.opencode` 插件不自动加载, `AGENTS.md` 由 Worlder 读取注入, 受信任插件显式传给 SDK.
- 渲染进程不直接连 SDK, 只和主进程说话.
- 包一层 `AssistantRuntime`, 以后可以换实现.
- feature flag, OpenCode 挂了不影响主应用启动.
- 不使用 OpenCode GUI 插件或外部 server.
- 固定版本, 不自动更新, 不追每个 OpenCode 版本.
- 打包时附带 OpenCode 许可证和第三方声明.
- OpenCode 的 provider 适配, session, permission, event 和 tool loop 直接复用.
- OpenCode 的 session log 和事件用于 UI, 审计, 调试和恢复.
- 不使用 OpenCode CLI, TUI 和 desktop. Worlder 仍然是 GUI 应用.

## 插件信任

当前未实现. 项目插件不加载, 只加载 Worlder 内置权限插件.

- 打开世界时扫描 `.opencode/plugins` 和项目配置里的插件条目.
- 默认禁用, 不 import, 不执行.
- 发现插件时弹出信任提示, 显示名称, 路径, 版本或 hash, 来源, 并说明插件可以执行代码, 修改 prompt, 添加工具, 访问网络和文件系统.
- 选项: 仅本次启用, 对此世界始终启用, 取消.
- 信任按世界加插件指纹记录. 插件文件变化后重新提示.
- 首版只支持世界目录内的本地插件. 插件路径必须解析到世界目录内, 拒绝符号链接逃逸. npm 包插件后续再支持.
- 只有受信任的插件才传入 `OpenCode.create({ plugins: [...] })`.
- Worlder 内置插件始终启用, 不需要用户信任.
- 设置里可以查看和撤销信任.
- 信任变更后重启 host, 确保插件加载或卸载.
- 未信任插件不能通过项目配置绕过.
- Host 使用独立配置目录, 不自动继承全局 OpenCode 插件.
- 用 `config.project: false` 或等价配置关闭自动发现, 并在启动后检查已加载插件列表; 发现未信任插件立即停止 host.

## AGENTS.md

当前实现 (2026-11-30):

- 世界根目录和子目录的 `AGENTS.md` 默认加载.
- 由 Worlder 读取后作为项目 instructions 注入, 不依赖 OpenCode 的项目配置发现.
- 跳过 `.git`, `.opencode`, `node_modules`; 最多加载 100 个文件; 不跟随目录符号链接.
- 只在 host 启动时扫描. 新增或修改 `AGENTS.md` 后需要重启助手.
- 配置面板还不能查看加载列表.

约束:

- `AGENTS.md` 路径必须解析到世界目录内, 拒绝符号链接逃逸.
- 内容是项目说明, 不是 Worlder 的安全策略; 不能覆盖 Git 拦截和权限规则.
- 仍可能包含提示注入. 工具权限和 Git 规则在模型外执行, 不依赖 `AGENTS.md` 遵守.

## 系统提示词

基础替换已实现. 提示词文件在 `src/main/assistant/prompts/`, 由 `src/main/assistant/prompt-plugin.ts` 通过 `?raw` 引入并随主进程打包.

组装方式:

1. `agents.<id>.system` 为 `build`, `plan`, `general`, `compaction` 设置 Worlder 默认 prompt. 这样 SDK 内置的 provider prompt 插件会跳过这些 agent, 不会二次覆盖.
2. `worlder.prompt` 插件在 `context`, `compaction`, `generate` 请求发出前, 按模型 ID 选择默认或 provider 版本, 替换 `event.system[0]`. GPT, GPT Astra, Claude, Kimi, Trinity 和 Meta Muse 都有对应文件.
3. Claude 使用默认 prompt 加 `provider-anthropic-append.md`; Meta 替换 `{{MODEL_NAME}}`.
4. Tool guidance 按 `event.tools` 中的 `shell`, `write`, `edit` 从 `01-system/tool-guidance.md` 渲染.
5. `explore` 和 `summary` 使用各自的专用 prompt. `title` 保持 SDK 默认, 当前会话标题由 `ensureSessionTitle` 直接写入.
6. 只替换 `event.system[0]`, 不清空 `event.system`. AGENTS.md, 环境, 日期和 Code Mode 的 instruction part 保留.

测试:

- `tests/assistant-prompts.test.ts` 覆盖 provider 选择, 工具说明, agent prompt 和 hook 注册.
- `tests/assistant-prompt-runtime.test.ts` 启动真实 SDK 和本地 OpenAI 兼容 mock 服务, 检查最终请求里的 system prompt.

仍有限制:

- 压缩请求的用户提示词, 标题代理和 `/init` 等命令仍使用 SDK 默认内容.
- 提示词查看和编辑界面未实现, 修改提示词需要改源码后重新构建.
- 不同 provider 的 system prompt 行为仍需持续回归.
- `event.messages` 中的历史 system message 暂未过滤; 当前依赖 SDK 的组装顺序.

## 上下文注入

当前未实现. 助手目前只能通过工具读取世界文件, 或接收手动附件.

- 当前文档, 选区, 地图视口, 相关条目通过 `session.instructions.entry.put` 按 key 更新.
- 条目在下一步边界生效, 上下文压缩后仍会保留.
- 只放结构化信息: 路径, 标题, 条目 ID, 选区范围, 地图 bbox.
- 文档正文通过 World Operations 的 `read_document` 读取, 作为 tool 结果传入, 不拼进 system prompt.
- 相关条目先传 ID 和摘要, 需要时再读取.
- 用户手动附加的文件走 prompt attachments.
- 如果使用完全替换 system prompt, `instructions.entry` 也会被清空; 需要在 hook 里重新加入, 或者改用自定义 prompt 组装.
- `instructions.entry` 目前是 experimental API, 升级时重点回归.

## 工具

当前状态: 只接入 OpenCode 内置工具. World Operations 检索和地图编辑工具还未实现.

OpenCode 内置工具:

- bash 和 shell.
- 文件读取, 写入, 编辑和 patch.
- glob, grep.
- 网络和 web search.
- subagent, skill, command, question.

文档编辑只使用 OpenCode 内置工具:

- 读取和搜索用 `read`, `glob` 和 `grep`; 新建和修改用 `write`, `edit` 和 `patch`; 移动或批量操作可以用 `bash`.
- World Operations 不提供 `create_document`, `patch_document`, `move_document`, `link_documents` 等文档写工具.
- 文档格式, frontmatter 字段, 板块目录结构和链接约定写进系统提示词, 不靠定制工具保证.
- 文件监听会增量更新索引, 全文和链接; 移动或重命名文档后不需要 World Operations 额外写索引.
- 编辑结果作为普通工具卡片和 diff 展示, 由 OpenCode 权限规则和 snapshot 约束.

World Operations 只提供世界观检索和地图编辑:

- 文档检索: `search_world`, `read_document`, `list_links`; 相关条目和全文搜索走世界索引.
- 地图检索: `list_maps`, `get_map_region`, `capture_region`.
- 地图编辑: `add_marker` 等结构化修改; 第一版先做新增地标, 移动和删除后续再加.
- 时间线和一致性: `query_timeline`, `check_timeline`, `check_consistency`, `find_orphans`.
- 除地图编辑外, 其他 World Operations 工具都是只读.
- 地图编辑生成 diff, 由右侧栏展示, 用户接受后由主进程落盘.

不允许:

- AI 执行 `git` 或 `gh`.
- AI 读取或修改 `.git`, `.gitignore`, `.gitattributes`.
- AI 创建提交, 分支, tag 或 push.

World Operations 是 OpenCode 的定制工具. 它不对外提供 HTTP 接口.

## 写入路径

当前 `snapshots: false`, 下列 snapshot 和整体文件回滚步骤还未实现. 文档编辑目前直接执行, 只能靠 Git 面板回滚.

文档写入:

1. AI 通过 OpenCode 内置的 `write`, `edit` 或 `patch` 修改 Markdown.
2. OpenCode 权限规则决定是否暂停.
3. 编辑直接执行, 工具卡片展示参数, 结果和 diff.
4. OpenCode snapshot 记录每一步的文件变化.
5. 会话结束展示完整变更, 支持整体回滚.

地图编辑提案:

1. AI 调用 World Operations 的地图编辑工具.
2. 服务层校验参数, 世界边界和要素 ID, 生成结构化变更.
3. 右侧栏显示地图变更摘要和 diff.
4. 用户接受后, 主进程写入 `map.json` 和 GeoJSON.
5. 拒绝后, 变更丢弃, 原因返回模型.

文档编辑和地图编辑必须在 UI 上分开显示. 不要把已经执行的文档编辑伪装成待审提案, 也不要把地图编辑说成普通文件修改. 如果 AI 直接用内置文件工具修改地图文件, 按普通文件编辑显示, 不冒充地图提案.

## 权限

采用 OpenCode 权限管线, 加一层 Worlder 产品策略:

标准模式:

- 文件工具访问世界目录外的路径时询问.
- shell 命令执行前询问, 不区分读写删除. 因为 shell 语法可以隐藏写入, 例如重定向和脚本.
- `.env` 等敏感文件按 OpenCode 默认规则询问.
- Git 和 gh 命令, `.git` 路径直接拒绝.
- 保留 shell, 文件编辑, 网络和 subagent.

完全访问模式:

- 跳过常规询问, 包括工作区外路径, `.env` 读取和非危险 shell 命令.
- 危险 shell 命令始终拦截, 例如 `rm`, `del`, `rmdir`, `erase`, `Remove-Item`, `format`, `diskpart`, `dd`, `shutdown`, `rimraf`.
- 拦截是规则判断, 不是沙箱. 脚本内部的操作无法可靠识别.

审批选项:

- 允许一次.
- 在当前工作区始终允许该范围; 由 OpenCode 保存为项目级 allow 规则.
- 禁止, 原因返回模型.
- 权限决定通过隐藏的 synthetic 消息告知模型.

当前限制:

- 设置界面只能切换访问模式; 规则编辑, 审计日志和始终允许的撤销入口未实现.
- Git deny 规则固定; 完全访问模式也不会放开.

Git 规则:

- `shell` 资源 `git *`, `gh *`: deny.
- `read` 和 `edit` 资源 `.git/**`, `.gitignore`, `.gitattributes`: deny.
- Git 提交, checkpoint, 分支, tag 和 push 只在主进程.

## Git 防护

- Shell 工具拦截 `git` 和 `gh` 命令; 文件工具拒绝 `.git`, `.gitignore`, `.gitattributes`.
- Git 提交, 分支, tag 和 push 只在主进程执行.
- 不向 OpenCode 暴露 Git 凭据.
- 每次会话前, 主进程在临时 ref 上创建 checkpoint, 包含未跟踪文件.
- 会话结束展示变更, 支持整体回滚.
- Shell 的 cwd 固定在世界根目录.
- Shell 环境不继承模型 API Key 和系统密钥.
- 关闭 OpenCode 自动更新和遥测.

OpenCode snapshot:

- 每个模型步骤前后抓取工作区文件.
- 使用 OpenCode 自己的内部 Git 对象库.
- 不创建世界仓库的提交, 不移动分支, 不修改索引.
- Snapshot 需要 Git 工作区; 世界不是 Git 仓库时只能回滚对话.
- 可以和 Worlder 的会话 checkpoint 同时存在.
- UI 要区分 "步骤回滚" 和 "会话回滚".
- OpenCode 的 VCS 和 snapshot 是运行时内部能力, 不作为模型工具暴露.

## 残留风险

Git 不是完整安全网:

- Git 只覆盖已跟踪文件. 未跟踪文件靠会话前 checkpoint.
- 世界目录外的文件, 凭据, 浏览器数据, 网络外传, Git 管不了.
- 有 shell 就能间接调用 Git, 例如通过 Python 或脚本. 命令拦截不是沙箱.
- AI 拥有当前系统用户的权限. 这是接受的信任模型.
- OpenCode snapshot 不覆盖进程, 服务, 网络资源和 Git 状态.

按当前产品决策, AI 第一版接受一般 coding agent 风险, 用 "Git 拦截, 会话 checkpoint, OpenCode snapshot, 权限规则" 作为护栏. 文档和 UI 要明确这些风险, 不能写成 "Git 能兜住一切".

当前实现只有 Git 拦截, 权限和对话回滚. checkpoint 和 OpenCode snapshot 尚未实现; 在补齐前, 文件级回滚需要用户依赖 Git 面板.

## 单一信任模型

- 所有工具调用仍走 OpenCode 的权限管线.
- Worlder 通过内置 plugin 在 evaluate 阶段增加访问模式和危险命令拦截, 不绕过 OpenCode.
- 这不是独立沙箱, 也不是第二套审批系统.
- 审批审计日志还未实现.
- 以后若要增加外部集成, 必须新开 ADR, 重新设计边界.

## 更新与分发

当前只在开发环境验证; 安装包集成, 签名和发布流程还未完成.

- OpenCode 版本随应用发布, 不自动更新.
- 不追每个版本, 只在需要修 bug, 安全, 模型兼容时升级.
- 升级前跑回归: 工具调用, 系统提示词, 审批, Git 拦截, 会话恢复, 中断, 原生模块, 许可证.
- 安装包包含 OpenCode runtime, 依赖和许可证, 不要求用户单独安装.
- 安装包体积会增加; 安装或更新失败不影响主应用启动.
- 配置和数据库由主进程管理, 用户不需要配置端口或令牌.

## 工作流

当前已实现对话, 工具审批, 文档编辑和 `AGENTS.md` 加载; 项目插件信任, 地图提案和文件级 checkpoint/回滚未实现.

1. 用户在设置页的 AI 助手区块选择 Provider, 模型, 填写 Key.
2. 打开世界时加载 `AGENTS.md`; 发现项目插件时弹出信任提示.
3. 用户打开右侧 Harness.
4. 主进程启动随应用附带的 OpenCode SDK utility process, 加载固定配置, Worlder 插件和已信任项目插件.
5. 渲染进程通过主进程发送消息, 上下文和审批.
6. OpenCode 调用工具, 需要审批时暂停.
7. 文档编辑通过 `write`, `edit` 或 `patch` 直接执行, 右侧栏展示工具卡片和 diff, snapshot 记录变化.
8. 地图编辑通过 World Operations 生成提案, 右侧栏展示变更摘要.
9. 用户接受地图提案后, 主进程落盘.
10. 会话结束, 主进程展示变更, 支持整体回滚; Git 提交仍由用户在 Git 面板完成.

## 第一版不做

- 分叉 OpenCode core.
- OpenCode TUI 和 desktop.
- MCP Server 和任何外部 Agent 协议.
- 自定义沙箱或容器隔离.
- npm 包插件和全局 OpenCode 插件.
- 项目 `opencode.json` 的非插件配置.
- 多 Agent 并行 UI.

## 验收

以下为第一版目标, 不是当前完成清单. 当前完成情况见 "实现进度".

第一版:

- 设置页的 AI 助手可以配置 Provider, 模型, Key.
- 应用不提供 MCP 配置项, 不监听 MCP 端口.
- OpenCode 可以启动, 停止, 重启, 显示版本和状态.
- SDK 不监听 HTTP 端口.
- `AGENTS.md` 默认加载.
- 发现项目插件时弹出信任提示; 未信任插件不加载.
- 插件信任按世界和指纹记录, 可以撤销.
- 系统提示词可以完全替换, 且 context, compaction, generate, title 都生效.
- bash, 文件编辑和网络工具可用.
- 权限规则可以查看和调整.
- 右侧栏可以打开, 关闭, 拖宽.
- 聊天可以流式输出.
- 上下文条可以显示当前文档, 选区, 地图视口, 相关条目.
- 工具调用, 审批卡片和 subagent 可以显示.
- World Operations 的文档检索, 地图检索和地图编辑工具可以调用.
- World Operations 不提供文档写工具.
- 文档修改通过 OpenCode 内置的 `write`, `edit` 和 `patch` 完成.
- 地图编辑可以 diff, 接受, 拒绝.
- 会话 checkpoint 包含未跟踪文件, 可以整体回滚.
- OpenCode snapshot 可以按步骤回滚.
- Git 命令和 `.git` 路径被拦截.
- OpenCode 随应用分发, 不需要用户安装.
- OpenCode 版本固定 2.3.2, 许可证和第三方声明齐全.
- OpenCode 崩溃不影响主应用.
