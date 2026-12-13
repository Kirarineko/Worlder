# ADR-0001：技术栈基线

- **状态**：已接受
- **日期**：2026-11-15
- **范围**：桌面客户端

## 背景

Worlder 是一个基于 Git 的世界观管理器，需要本地文件访问、Git 操作、富文本编辑、地图渲染，以及可审计的 AI 写入能力。项目以 Apache-2.0 开源。

## 决策

| 层 | 选择 | 理由 |
| --- | --- | --- |
| 桌面运行时 | Electron | Node.js 生态成熟，文件系统 / Git / 子进程能力完整，跨平台一致 |
| 语言 | TypeScript | 主进程、preload、渲染进程共享类型，工具契约可静态校验 |
| UI | React | 生态与组件资源丰富，便于后续实现编辑器、地图与 AI 内联交互 |
| 数据版本层 | Git | 用户可获得完整历史、分支、差异与离线备份，不绑定私有云 |
| 许可证 | Apache-2.0 | 宽松开源许可，含专利授权，适合桌面应用与生态集成 |

## 运行时基线

- Electron 45.3.2, 2026-11-15 的最新稳定版
- Chromium 156.0.8078.100
- Node.js 24.22.2 (Electron 内置)
- UI 规范要求全部组件使用 `corner-shape: squircle`, Chromium 139 起支持, 当前基线满足要求
- 当前依赖锁定 Electron 45.3.2.

## 已补充决定

- 地图渲染: OpenLayers, 见 [ADR-0003](0003-map-renderer.md).
- AI 集成: OpenCode V2 SDK, 见 [ADR-0002](0002-ai-integration.md).

## 实现补充决定（2026-11-15）

基础框架实现时确认：

- 构建: electron-vite 6 + Vite 8. 使用 electron-builder 配置 Windows NSIS 和 Linux AppImage, deb, rpm.
- 包管理器: pnpm 11.
- 测试: Vitest, 覆盖共享解析, Git 服务, 世界服务和保存队列.
- 文档编辑器: CodeMirror 6 原文编辑, react-markdown 预览.
- 状态管理: React 本地状态和 context, 不引入额外状态库.
- 数据格式: Markdown + YAML frontmatter, `worlder.json` 板块注册表, 文件树按需扫描.
- Git: 系统 Git CLI, 主进程 `execFile` 调用, 不经过 shell; 要求 Git 2.23 以上以使用 `git switch`.
- 资源读取: 主进程自定义 `worlder-asset` 协议, 只服务世界目录内文件.

## 尚未决定

以下事项等后续方案确认后, 以新的 ADR 记录:

- 自动更新, 代码签名与正式发布流程.
- 索引持久化: 是否需要 SQLite 或其他本地索引.
- 地图与时间线的具体渲染性能方案.

## 后果

- 主进程将成为权限边界：文件、Git、密钥、模型与 AI 运行时均在此收口。
- 渲染进程必须通过 preload 的白名单接口工作，不能直接使用 Node API。
- Git 既是用户功能，也是 AI 写入的安全底座；数据格式设计需优先考虑人类可读与可合并。
