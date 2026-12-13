# Worlder

基于 Git 的世界观管理器: 用文档, 地图和 AI 辅助, 把设定变成可版本化, 可追溯, 可协作的世界。

> **状态: 1.0.0.** 当前版本已具备世界管理, 文档编辑, 历史与日历, 地图, Git 和 AI 助手基础能力.

## 当前能力

- **世界**: 新建或打开一个本地目录, 自动生成 `worlder.json` 和基础, 角色, 城市, 生物, 历史, 地图六个默认板块. 打开旧世界时会补齐缺失的默认板块.
- **基础板块**: 文件树, 新建文件或文件夹, 重命名, 删除到回收站, 拖拽移动文件和目录, 在系统中显示.
- **自定义板块**: 从侧栏加号创建文件树, 通用卡片或时间线板块, 自定义板块名称, 目录名和图标; 卡片可配置标签组, 标签保存在条目基础档案并可筛选.
- **角色与城市**: 基础档案模板, 卡片列表, 名称和别名搜索, 元数据筛选, 单项展开资料树, 新建条目和右键操作.
- **生物**: 七级分类树, 物种名称和别名搜索, 属性筛选, 缺失分类自动创建, 分类层级改名, 物种索引.
- **地图**: 底图导入, 多地图管理, 主地图与置顶, 直线/自由画笔/贝塞尔/折线绘制, 线型选择, 套索与选区画笔, 城市等级标记, 地标图标与颜色, 区域与国界描边, 图层开关, 地标卡片, 关联文档, 子地图导航.
- **历史与日历**: 时间线, 同一年聚簇, 未来和未知列表, 事件创建; Dater 历法, 农历基准与循环农历, 日历事件和节日编辑.
- **编辑**: Markdown 原文和预览, YAML 属性面板, 自动保存, 多标签页.
- **搜索**: 跨板块全文搜索, 点击结果跳到对应行. 修改或清空关键词时取消前一次扫描.
- **Git**: 状态, 暂存, 提交, Amend, 文件 diff, 提交 diff, 分支创建与切换, 树状提交图. 已配置上游时支持后台抓取, 也可手动拉取和推送.
- **设置**: 世界标题, 板块显示名, 生物分类层级名, Git 身份与 Git 可执行文件路径, 编辑器字号与行距, AI 提供商和默认模型, 版本信息.
- **AI 助手**: 右侧栏对话, 流式输出, 会话历史, 模型切换, 工具调用卡片, 权限确认, 对话回滚; 支持 AGENTS.md 注入, Skills, Build/Plan 模式, 文件和图片附件, 工作区外路径确认, shell 命令确认, 完全访问模式和危险命令拦截; 附件以气泡展示, 图片支持缩略图和全图预览, 文件可在编辑区打开, 世界外文件以只读方式预览; 输入框显示上下文占用环, 可查看当前 token 占用并手动压缩上下文; 压缩后保留完整聊天历史并插入压缩分割线, 等待首个回复时显示折叠的思考占位卡; 支持 DeepSeek, Moonshot, 阿里云百炼, OpenAI, Anthropic, Gemini, OpenAI 兼容接口, Ollama, LM Studio 和手动设置; 系统提示词按 provider 选择, 内置世界目录和文档规则; 模型列表可增删和启用, 每个模型可配置上下文上限和 reasoning effort; API Key 由主进程使用系统安全存储保存, 系统没有安全存储时会明文保存并提示.

## 尚未实现

- 角色和城市的属性编辑建议, 头像上传与性别符号清洗.
- 地图大图分块, 底图替换, 区域绘制, 导入导出和 Git LFS.
- AI 文件级检查点和回滚, 系统提示词编辑界面, 权限规则编辑, 当前文档和选区上下文, World Operations 检索, 地图编辑提案, 项目插件信任.
- Git 冲突解决 UI, LFS 和远程凭据管理.
- 代码签名, 自动更新和正式发布流程.

## 技术栈

- **Electron 45.3.2** + **electron-vite 6** + **Vite 8**
- **React 19** + **TypeScript 5.9**
- **CodeMirror 6** + **react-markdown**
- **OpenLayers 10** 平面图片地图与矢量编辑
- **@opencode/sdk 2.3.2** 内置 AI 运行时
- **yaml** 解析 frontmatter
- **lunar-typescript** 农历, 节气和节日
- **系统 Git** (需要 Git 2.23 或更高版本, 使用 `git switch`)

## 开发

要求 Node.js >= 22.12, pnpm 11, 系统 Git.

```bash
pnpm install
pnpm dev
```

其他命令:

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm start
pnpm run dist:win
pnpm run dist:linux
```

- `pnpm dev` 启动 Electron 和渲染进程开发服务器.
- `pnpm build` 输出到 `out/`.
- `pnpm test` 运行 Vitest.
- `pnpm typecheck` 分别检查主进程和渲染进程.
- `pnpm run dist:win` 生成 Windows NSIS 安装包, `pnpm run dist:linux` 生成 AppImage, deb 和 rpm.
- 推送 `v*` 标签或手动触发 GitHub Actions 的 `Package` 工作流, 会在 Windows 和 Linux 上构建安装包并上传为 artifact.
- Windows 和 Linux 已配置应用图标. 安装包暂未启用 asar, 以便 AI 运行时直接使用原生可执行文件. 代码签名尚未配置.

## 仓库结构

```text
.
├── docs/
│   ├── adr/                 # 架构决策记录
│   └── design/              # UI / 交互设计资料
├── resources/               # 图标, 模板等打包资源
├── scripts/                 # 构建, 发布, 数据迁移脚本
├── src/
│   ├── main/                # Electron 主进程: 世界, 文件, Git, IPC
│   ├── preload/             # contextBridge 白名单 API
│   ├── renderer/            # React 界面
│   └── shared/              # 跨进程类型, 路径, YAML, Git 解析
├── tests/                   # Vitest 单元和集成测试
├── LICENSE
└── package.json
```

## 数据

Worlder 不维护私有云数据. 世界数据保留在用户选择的目录中, 由 Git 记录历史. 应用设置集中在 Electron userData 目录的 `settings.json`, 包括最近世界, 编辑器字号和行距, 资源管理器宽度, Git 可执行文件路径, 以及每个世界的最近文件列表.

默认世界结构:

```text
world/
  worlder.json
  基础/
  Character/
  City/
  生物/
  history/
  地图/
  .worlder/cache/
  .gitignore
```

`.worlder/` 是本地缓存, 不提交 Git.

地图底图单边最多 32768 像素, 总计最多 67108864 像素. 超限的旧底图不加载, 矢量图层仍可查看和编辑.

## 文档

- [技术栈基线](docs/adr/0001-tech-stack.md)
- [AI 集成方式 (OpenCode SDK)](docs/adr/0002-ai-integration.md)
- [地图渲染器](docs/adr/0003-map-renderer.md)
- [地图数据模型](docs/design/map-model.md)
- [地图编辑器](docs/design/map-editor.md)
- [UI 设计资料](docs/design/README.md)
- [文档管理总览](docs/design/document-management.md)
- [板块预设](docs/design/section-presets.md)
- [Git 面板](docs/design/git.md)

## 许可证

本项目以 [Apache License 2.0](LICENSE) 开源. 日历核心包含 Dater 和 lunar-typescript 的 MIT 代码, 详见 [第三方声明](THIRD_PARTY_NOTICES.md).
