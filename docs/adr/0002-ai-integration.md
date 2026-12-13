# ADR-0002: AI 辅助创作的集成方式 (OpenCode SDK)

- **状态**: 基础助手和内置提示词已实现. 世界专用能力和文件级回滚待做.
- **日期**: 2026-11-15
- **更新**: 2026-11-30
- **相关**: [ADR-0001 技术栈基线](0001-tech-stack.md), [内置助手设计](../design/assistant.md), [AGENTS.md](../../AGENTS.md)

## 决策更新 (2026-11-22)

用户已确认以下方向:

1. AI 核心直接使用 OpenCode V2 SDK, 不再使用 DeepSeek Harness.
2. 不 fork OpenCode. 使用 `@opencode/sdk` 加服务端插件和自写 React UI; 不使用 TUI 和 desktop.
3. SDK 运行在 Electron utility process, 不开 HTTP 监听; 渲染进程通过 IPC 通信.
4. 安全模型采用 OpenCode 默认权限体系. 保留 bash, 文件读写, 网络, subagent 等一般 coding agent 能力; 不另建沙箱或自定义审批层.
5. 只对 Git 做硬限制: AI 工具不能执行 `git` 或 `gh`, 不能读写 `.git`, `.gitignore`, `.gitattributes`; 提交和 checkpoint 只在主进程.
6. 通过 OpenCode 插件增加 World Operations 定制工具, 只提供世界观检索和地图编辑; 文档编辑使用内置文件工具.
7. 不配置 MCP server, 不对外提供 MCP. OpenCode 自带的 MCP 客户端代码保留在依赖中, 但不启用.
8. 系统提示词可以完全替换: `agents.<id>.system` 替换基础 prompt, `session.hook("context")` 清空 `event.system` 后写入 Worlder prompt. compaction, generate, title 等辅助请求需要单独覆盖.
9. 固定 OpenCode 2.3.2, 不自动更新, 升级前跑插件契约和权限回归.
10. 世界根目录和子目录的 `AGENTS.md` 默认加载. 世界目录里的 `.opencode` 插件和项目插件默认不加载; 用户明确信任后才启用.

## 决策更新 (2026-11-29)

World Operations 的职责收窄:

1. 去掉文档编辑工具. 文档的读取, 新建, 修改和移动使用 OpenCode 内置的 `read`, `write`, `edit`, `patch` 和 `bash`.
2. World Operations 只保留世界观检索, 地图检索和地图编辑.
3. 地图编辑仍生成提案, 用户接受后由主进程落盘.
4. 文档写入作为普通工具调用直接执行, 依赖 OpenCode 权限规则和 snapshot, 不走领域提案.

## 决策更新 (2026-11-30)

权限模型在原 OpenCode 默认体系上增加一层可关闭的产品策略. 本更新取代 2026-11-22 决策第 4 条中 "不另建..." 的表述, 以及后文 "不自定义 shell 扫描器, 不限制目录访问" 的表述.

1. 标准模式:
   - 文件工具访问世界目录外的路径时询问.
   - shell 命令执行前询问, 不区分读写删除, 因为 shell 语法可以隐藏写入.
   - Git 和 gh 命令, `.git` 路径继续直接拒绝.
2. 审批选项:
   - 允许一次.
   - 在当前工作区始终允许该范围.
   - 禁止, 原因返回模型.
3. 完全访问模式:
   - 跳过常规询问, 包括工作区外路径, `.env` 读取和非危险 shell 命令.
   - 危险 shell 命令始终拦截, 例如 `rm`, `del`, `rmdir`, `erase`, `Remove-Item`, `format`, `diskpart`, `dd`, `shutdown`, `rimraf`.
4. 权限决定通过隐藏的 synthetic 消息告知模型, 包括允许一次, 始终允许和拒绝.
5. 该策略通过 OpenCode permission hook 执行, 仍属于同一条权限管线, 不是独立沙箱. 脚本内部的操作无法可靠识别.
6. Git 仍是唯一硬限制; shell 拦截和外部路径确认是产品层的启发式防护, 不是硬边界.

### 被取代的旧决策

2026-11-15 曾确认 "MCP 先行, 内置 Harness 后置", 之后又改为 DeepSeek Harness. 这些方向都已被 OpenCode SDK 取代. 保留这段记录是为了说明变更原因, 不作为实现依据.

## 背景

AI 辅助创作是 Worlder 的核心能力, 而不只是附加功能. 目标场景包括: 续写与润色, 从零散笔记生成设定条目, 跨条目一致性检查, 地图区域描述, 批量补全与重命名.

约束条件:

1. 世界观数据存放在本地 Git 仓库中, AI 的任何写入都必须可审查, 可回滚.
2. 项目以 Apache-2.0 开源, 需要控制长期维护成本, 并避免替所有用户承担推理费用.
3. 目标用户既包括技术型作者, 也包括不熟悉命令行与配置文件的小说作者, TRPG 主持人.
4. AI 需要理解 "当前上下文" (打开的文档, 选区, 地图视口, 相关条目), 而不只是仓库里的文本.
5. 本地优先与隐私是产品基调, 不能强制数据上云.

## 为什么选 OpenCode

- OpenCode V2 已经把 core, server, client, plugin, schema 拆成独立包. `@opencode/sdk` 2.3.2 采用 MIT 许可证, 可以在应用进程内启动, 不监听 HTTP 端口.
- TUI 和 desktop 是另外的包. 不安装就不会带. 自写 UI 不需要 fork.
- SDK 直接提供 session, event, permission, provider, model, tool, agent 等接口. 右侧栏可以用事件流渲染聊天, 工具调用, 审批和 diff.
- 插件 API 可以增删工具, 改 agent, 改 system prompt, 管理 provider 和权限. World Operations 可以作为定制工具接入.
- OpenCode 的权限模型和 shell scanner 已经过大量真实使用. 采用它比自建一套审批层更稳, 代码也更少.
- 移除 OpenCode Console 和自带订阅, 只使用用户自己的 Provider 和 Key.
- 桌面端已经证明同一套 API 可以支撑自定义客户端.

## 为什么不 fork

- 为了删除 TUI 和 desktop 去 fork 整个 monorepo 不划算. 直接依赖 SDK 即可.
- 插件 API 覆盖了工具, agent, provider, 权限, session, event 和 prompt hook. 大多数定制不需要改 core.
- OpenCode 发版快, core 体积大, 依赖 Effect 和原生模块. Fork 后每次升级都要合并安全修复, provider 更新和插件 API 变化.
- 只有当插件 API 无法完成某个必需行为时, 才考虑 fork 相关包或维护薄补丁. 不要复制整个仓库.
- 如果 fork, 固定上游 tag, 维护 patch series, 保留 MIT 声明, 不使用 OpenCode 品牌.

## 架构

```text
Electron main
  world service, Git, keychain, checkpoints
  |
  utility process
    @opencode/sdk host
    worlder plugin
      World Operations tools
      system prompt hooks
      Git deny rules
  |
  IPC
  |
Renderer
  React AI sidebar
```

- 主进程负责世界服务, Git, 密钥, checkpoint 和 OpenCode 生命周期.
- utility process 承载 SDK, 避免 OpenCode 崩溃拖垮主应用.
- 渲染进程不直接连 OpenCode, 只通过 IPC 收发消息和事件.
- World Operations 插件通过 IPC 调主进程服务, 不在 utility process 里直接读写世界.
- 不开 HTTP 端口, 不需要端口分配, 访问令牌或 Origin 校验.
- Worlder 内置插件始终加载.
- `AGENTS.md` 默认加载, 由 Worlder 读取后注入 instructions.
- 世界目录里的 `.opencode` 插件和项目配置里的插件条目默认不加载; 用户明确信任后才加入 SDK 的 `plugins` 列表.
- SDK 使用 Worlder 固定配置; 项目 `opencode.json` 只用于发现插件, 其他字段不加载.

## 关键判断

### 1. OpenCode 是运行时, Worlder 是产品

OpenCode 提供 agent loop, provider 适配, session, 工具调用, 权限和事件. Worlder 提供世界数据, 领域工具, UI, Git checkpoint 和产品体验.

不要把 OpenCode 的 TUI 或 desktop 当作产品壳, 也不要把 Worlder 做成 OpenCode 的发行版.

### 2. 保留一般 coding agent 能力

AI 可以使用:

- bash 和 shell.
- 文件读取, 写入, 编辑和 patch.
- glob, grep.
- 网络和 web search.
- subagent, skill, command.
- World Operations 检索和地图编辑工具.

不另建沙箱. Worlder 在 OpenCode 权限管线之上增加标准模式和完全访问模式, 以及危险命令拦截. 标准模式会询问工作区外路径和 shell 命令; 完全访问模式跳过常规询问, 但危险命令仍被拦截.

权限行为仍由 OpenCode 执行. 这不是沙箱, AI 的权限仍等于当前系统用户. 这是明确接受的信任模型.

### 3. Git 是唯一硬边界

AI 工具不能:

- 执行 `git` 或 `gh`.
- 读取或修改 `.git`, `.gitignore`, `.gitattributes`.
- 创建提交, 分支, tag 或 push.

Git 提交, checkpoint 和回滚只在主进程执行.

当前实现: Git/gh 和 `.git` 路径拦截已生效; 会话 checkpoint 和 OpenCode snapshot 未实现, 当前 `snapshots: false`, 回滚只处理对话.

OpenCode 的 snapshot 使用自己的内部 Git 对象库, 不创建世界仓库的提交, 不移动分支, 不修改索引. 它和 Worlder 的 Git checkpoint 是两套机制.

### 4. World Operations 是领域工具层

当前状态: 未实现.

World Operations 仍然需要, 但它是 OpenCode 的定制工具, 不是对外协议.

| 类别 | 操作示例 | 权限级别 |
| --- | --- | --- |
| 文档检索 | `search_world`, `read_document`, `list_links` | read |
| 地图检索 | `list_maps`, `get_map_region`, `capture_region` | read |
| 地图编辑 | `add_marker`, 后续的移动和删除 | propose-write |
| 时间线 | `query_timeline`, `check_timeline` | read |
| 一致性 | `check_consistency`, `find_orphans` | read |

- 文档编辑不经过 World Operations. AI 用 OpenCode 内置的 `read`, `write`, `edit` 和 `patch` 直接修改 Markdown.
- World Operations 只读世界观内容; 地图编辑走结构化工具, 由服务层校验并生成提案. 内置文件工具直接修改地图文件时, 按普通文件编辑处理.
- 地图编辑生成结构化变更, 用户在右侧栏接受后由主进程落盘.
- 用一份 schema 定义参数和返回值, 通过 `ctx.tool.transform` 注册. World Operations 自己的路径校验, 世界边界和审计日志在服务层统一实现.

### 5. 系统提示词可以完全替换

当前实现会按模型选择 Worlder 内置提示词, 在 context, compaction 和 generate 中替换首段系统提示词, 保留其余上下文. Explore 和 Summary 有专用提示词. title hook 仍使用 SDK 默认行为. 实现细节见 [内置助手设计](../design/assistant.md#系统提示词).

有两种层级:

1. `agents.<id>.system` 替换 provider 的基础 prompt, 但项目 instructions, skills, references 等仍会追加.
2. `ctx.session.hook("context", ...)` 看到最终组装的 system, messages 和 tools. 可以直接清空 `event.system` 后写入自己的 `SystemPart`.

示例:

```ts
ctx.session.hook("context", (event) => {
  event.system.length = 0
  event.system.push({ type: "text", text: WORLDER_SYSTEM_PROMPT })
})
```

- `event.system` 是 `SystemPart[]`, 可以清空, 替换或追加.
- 需要同时注册 `compaction`, `generate`, `title` hook, 否则辅助请求仍使用默认 prompt.
- `compaction` 和 `generate` 也要带上必要的 `AGENTS.md` 和上下文, 否则压缩或临时生成会丢信息.
- 如果历史里存在 system message, 还要过滤 `event.messages`.
- 清空 `event.system` 会同时移除 `AGENTS.md` 和 `instructions.entry` 注入的上下文. 完全替换时, 必须由 Worlder 把这些内容重新加入.
- 推荐做法: 自定义 prompt 作为主 part, `AGENTS.md` 和当前上下文作为独立 part 加回, 不要依赖清空后的自动保留.
- 完全替换后, 工具使用说明, 环境信息, 安全约束都要自己写.
- 这是插件 API, 不需要 fork. 但不同 provider 的 prompt 行为要做回归测试.

### 6. UI 消费事件, 不直接连 core

- 右侧栏通过 IPC 订阅 OpenCode 事件, 渲染流式文本, 工具卡片, 审批, diff, subagent 和 checkpoint.
- 事件流不补发. UI 打开时先调 `session.context` 拉历史, 再订阅实时事件.
- 权限请求用 OpenCode 的 `permission` 事件和回复接口, 支持一次, 始终允许, 拒绝.
- 不需要 GUI 插件或 TUI 插件.

### 7. 上下文注入走 session instructions

- 当前文档, 选区, 地图视口和相关条目用 `session.instructions.entry.put` 按 key 更新.
- 只放结构化信息, 文档正文通过 World Operations 的 `read_document` 作为 tool 结果传入.
- 不要把世界文档正文拼进 system prompt, 避免把不可信内容提升为系统指令.
- `instructions.entry` 是 experimental API, 升级时重点回归.

### 8. 插件信任与 AGENTS.md

`AGENTS.md`:

- 世界根目录和子目录的 `AGENTS.md` 默认加载.
- 由 Worlder 读取后作为项目 instructions 注入, 不依赖 OpenCode 的项目配置发现.
- `AGENTS.md` 路径必须解析到世界目录内, 拒绝符号链接逃逸.
- 内容是项目说明, 不是 Worlder 的安全策略; 不能覆盖 Git 拦截和权限规则.
- 仍可能包含提示注入. 工具权限和 Git 规则在模型外执行, 不依赖 `AGENTS.md` 遵守.

项目插件:

- 打开世界时扫描 `.opencode/plugins` 和项目配置里的插件条目.
- 默认禁用, 不 import, 不执行.
- 发现插件时弹出信任提示, 显示名称, 路径, 版本或 hash, 来源, 并说明插件可以执行代码, 修改 prompt, 添加工具, 访问网络和文件系统.
- 选项: 仅本次启用, 对此世界始终启用, 取消.
- 信任按世界加插件指纹记录. 插件文件变化后重新提示.
- 首版只支持世界目录内的本地插件. 插件路径必须解析到世界目录内, 拒绝符号链接逃逸. npm 包插件后续再支持.
- 只有受信任的插件才传入 `OpenCode.create({ plugins: [...] })`.
- Worlder 内置插件始终启用, 不需要用户信任.
- 设置里可以查看和撤销插件信任.
- 信任变更后重启 host, 确保插件加载或卸载.
- Host 使用独立配置目录, 不自动继承全局 OpenCode 插件; 以后支持也走同一信任流程.
- 用 `config.project: false` 或等价配置关闭自动发现, 并在启动后检查已加载插件列表; 发现未信任插件立即停止 host.

## 安全模型

采用 OpenCode 权限管线, 加一层 Worlder 产品策略:

- 标准模式: 工作区外路径询问; shell 命令执行前询问; `.env` 等敏感文件按 OpenCode 默认规则询问.
- 完全访问模式: 跳过常规询问, 危险 shell 命令仍被拦截.
- 审批选项: 允许一次, 在当前工作区始终允许该范围, 禁止.
- 权限决定通过隐藏消息告知模型.
- 保留 shell, 文件编辑, 网络, subagent; 网络和 web search 默认开启.
- 该层由 OpenCode permission hook 执行, 不绕过 OpenCode, 不是独立沙箱.
- 设置界面目前只能切换访问模式; 规则编辑, 审计日志和撤销入口未实现.
- `AGENTS.md` 默认加载. 项目插件默认不加载; 信任流程尚未实现, 当前不加载任意项目插件.

Git 规则:

```jsonc
{
  "permissions": [
    { "action": "shell", "resource": "git *", "effect": "deny" },
    { "action": "shell", "resource": "git.exe *", "effect": "deny" },
    { "action": "shell", "resource": "gh *", "effect": "deny" },
    { "action": "shell", "resource": "gh.exe *", "effect": "deny" },
    { "action": "shell", "resource": "*/git *", "effect": "deny" },
    { "action": "shell", "resource": "*/git.exe *", "effect": "deny" },
    { "action": "read", "resource": ".git/**", "effect": "deny" },
    { "action": "read", "resource": "**/.git/**", "effect": "deny" },
    { "action": "edit", "resource": ".git/**", "effect": "deny" },
    { "action": "edit", "resource": "**/.git/**", "effect": "deny" },
    { "action": "read", "resource": ".gitignore", "effect": "deny" },
    { "action": "read", "resource": "**/.gitignore", "effect": "deny" },
    { "action": "edit", "resource": ".gitignore", "effect": "deny" },
    { "action": "edit", "resource": "**/.gitignore", "effect": "deny" },
    { "action": "read", "resource": ".gitattributes", "effect": "deny" },
    { "action": "read", "resource": "**/.gitattributes", "effect": "deny" },
    { "action": "edit", "resource": ".gitattributes", "effect": "deny" },
    { "action": "edit", "resource": "**/.gitattributes", "effect": "deny" }
  ]
}
```

这些是示例规则, 实际路径和可执行文件名要按平台补充.

注意:

- shell 规则按命令文本匹配. `python -c` 或其他程序间接调用 Git 仍可能绕过. 这是命令拦截的残留风险, 不是沙箱.
- `.git` 路径规则覆盖文件工具, 不覆盖任意脚本.
- OpenCode snapshot 会读取工作区并使用内部 Git 对象库. 它不操作世界仓库的分支和索引.
- API Key 只存主进程和系统钥匙串, 注入 OpenCode runtime, 不写入世界目录. 需要确认 OpenCode 的 credential store 不会落盘.
- 世界文档仍可能包含提示注入. 因为保留 bash, AI 拥有当前用户权限. 这是接受的信任模型.

不配置 MCP:

- 固定配置中 `mcp.servers` 为空.
- 通过 policy 禁止 MCP server 和 MCP 工具, 即使世界目录里有项目配置也不能开启.
- 不暴露 Worlder 的 MCP server, 不监听 MCP 端口.
- OpenCode 依赖里的 MCP 客户端代码保留, 但不启用.

## 决策

采用 **OpenCode SDK 单一运行时**, 按以下顺序落地:

1. **SDK 与进程**: Electron utility process 启动 `@opencode/sdk`, 固定 2.3.2, 确认无 HTTP 监听, 打包原生模块. (已实现)
2. **配置与权限**: provider, model, key, OpenCode 配置, 默认权限, Git deny 规则, 插件信任流程. (基础已实现; 规则编辑和插件信任未实现)
3. **系统提示词**: 已接入内置提示词和部分 hook. 提示词编辑界面与更多 provider 回归仍待做.
4. **右侧栏**: session, 流式事件, 工具卡片, 审批, diff, subagent, checkpoint. (基础已实现; subagent 专门 UI 和 checkpoint 未完成)
5. **定制工具**: World Operations 文档检索, 地图检索与编辑, 时间线和一致性检查. (未实现)
6. **场景打磨**: 续写, 生成条目, 一致性检查, 地图区域描述. (未开始)

AI 第一版包含第 1 到第 5 项, 第 6 项持续迭代. "第一版" 指能力范围, 可以拆成多个实现里程碑.

### 何时考虑 fork

只有同时满足以下条件, 才值得 fork:

- 插件 API 无法完全替换 system prompt 或工具集;
- 无法通过权限规则阻止 Git;
- 原生模块或运行时无法在 Electron 中打包;
- 上游拒绝必要的 hook, 且没有替代方案.

即使 fork, 也只修改相关包, 维护薄补丁, 不复制整个 monorepo.

## 后果

**正面**

- 直接获得成熟的 provider, session, permission, event 和 tool loop.
- 不监听 HTTP 端口, 少一个网络攻击面.
- 自写 UI, 不受 TUI 或 desktop 限制.
- 社区验证过的权限模型, 自建安全代码更少.
- 系统提示词和工具都可以通过插件定制.
- World Operations 负责世界观检索和地图编辑; 文档编辑复用 OpenCode 的内置文件工具.

**成本与风险**

- 依赖体积大, core 约 14MB, 还有 server, client, Effect 和原生模块.
- SDK 文档以 Bun 为主, 需要验证 Node 24 和 Electron 45 的兼容性.
- OpenCode 默认面向代码, 即使替换 prompt, 工具描述和行为仍可能有代码味.
- V2 仍在快速演进, 插件 API 和事件可能变化.
- 原生模块打包, 签名和升级需要持续投入.
- Git 拦截是命令级 best effort, 不是沙箱.
- OpenCode 的 session 数据库是内部数据, 不能替代 Worlder 自己的 checkpoint 元数据.
- 需要额外的插件信任 UI, 插件指纹和撤销流程.
- 放弃 MCP 后, 外部 Agent 客户端不能直接操作 Worlder.

## 待确认

- 是否继承用户的全局 OpenCode 配置 (非插件部分). 全局插件默认不继承.
- 插件指纹的计算方式: 文件 hash, 版本, 还是路径加修改时间.
- OpenCode snapshot 和 Worlder Git checkpoint 如何在 UI 上区分, 避免用户重复回滚.
- API Key 注入方式和 OpenCode credential store 的落盘行为.
- 原生模块在 Windows 和 macOS 的打包, 签名与升级方案.
- 系统提示词的内容和多 provider 回归清单.
- 多世界切换时复用同一个 SDK host, 还是每个世界一个 utility process.
- OpenCode 版本升级节奏和插件契约测试.
