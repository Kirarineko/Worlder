# 源码目录约定

> 目录职责先于实现确定，具体技术选型见 `docs/adr/`。

| 目录 | 职责 |
| --- | --- |
| `src/main/` | Electron 主进程：窗口、文件系统、Git、索引、模型调用、OpenCode SDK 运行时 |
| `src/preload/` | 通过 `contextBridge` 暴露白名单 API，不承载业务逻辑 |
| `src/renderer/` | React 界面：文档编辑器、地图视图、AI 交互 |
| `src/shared/` | 跨进程共享的类型、常量与纯函数（不依赖 Electron / Node 专有 API） |

## 边界规则

1. **渲染进程不直接访问 Node.js / Electron API**，一律经 preload 暴露的窄接口。
2. **所有文件、Git、网络与密钥操作留在主进程**，避免渲染进程获得过高权限。
3. **AI 领域工具契约只有一份**（定义在 `shared`），OpenCode 插件与主进程服务共用，禁止各自维护一套。
4. **共享层保持无副作用**，便于主进程与渲染进程复用及单元测试。