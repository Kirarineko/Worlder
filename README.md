# Worlder

基于 Git 的世界观管理器：用文档、地图和 AI 辅助，把设定变成可版本化、可追溯、可协作的世界。

> **状态：初始化阶段。** 当前仓库只包含工程骨架、许可证和架构决策记录，尚未包含功能代码。总体设计方案与 UI 设计确认后开始实现。

## 技术栈

- **Electron + Node.js**：桌面客户端与本地能力（文件系统、Git、模型调用）
- **TypeScript**：主进程、预加载脚本与渲染进程统一类型
- **React**：界面层
- **Git**：世界观数据的版本层，AI 与人工修改都可审查、可回滚
- **许可证**：[Apache-2.0](LICENSE)

## 目标能力（待设计确认）

- **文档管理**：设定条目、分类、双向链接、全文检索、历史与差异对比
- **地图管理**：世界地图、区域标注、地点与文档互链、图层
- **AI 辅助创作**：续写与润色、从笔记生成条目、一致性检查、地图区域描述
- **Git 集成**：自动提交、分支/检查点、冲突处理、导出与备份

## 仓库结构

```text
.
├── docs/
│   ├── adr/                 # 架构决策记录
│   └── design/              # UI / 交互设计资料
├── resources/               # 图标、模板等打包资源
├── scripts/                 # 构建、发布、数据迁移脚本
├── src/
│   ├── main/                # Electron 主进程
│   ├── preload/             # contextBridge 预加载脚本
│   ├── renderer/            # React 渲染进程
│   └── shared/              # 跨进程共享类型与契约
├── LICENSE
└── package.json
```

## 文档

- [技术栈基线](docs/adr/0001-tech-stack.md)
- [AI 集成方式评估（内置 harness vs MCP）](docs/adr/0002-ai-integration.md)
- [UI 设计资料](docs/design/README.md)（待补充）

## 开发

构建工具链、依赖与脚本将在总体设计方案确认后补齐。当前环境建议使用 Node.js >= 20.19 与 pnpm。

## 许可证

本项目以 [Apache License 2.0](LICENSE) 开源。