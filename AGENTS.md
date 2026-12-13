# AGENTS.md

## 硬性规则：没有明确开工指令，禁止写代码

**本项目在任何阶段都遵循此规则，直到用户给出详细计划/设计方案并明确要求开工。**

未获得明确开工指令前，禁止：

- 创建或修改任何应用代码、测试、构建配置、脚手架、依赖清单
- 执行 `pnpm add` / `npm install` 等会修改依赖与 lockfile 的命令
- 生成 `src/**`、`tests/**`、`tsconfig*`、`electron.vite.config.*` 等实现文件
- 以“顺手”“提前预留”“先验证一下”为由提前实现功能
- 把“方向性描述”当作开工指令

### 什么算明确开工指令

只有用户明确表达且范围清楚时才算，例如：

- “按这个方案开始实现”
- “现在开工，先做 X”
- “写代码实现 AI 助手”

以下**不算**开工指令，必须继续讨论或先提问确认：

- “先做 AI 助手”
- “参考这份设计文档”
- “初始化项目”
- “你觉得这个方案怎么样”
- 仅提供设计稿、技术选型或产品方向

一次开工指令只对当时明确确认的范围生效；该范围完成后，自动回到“只读/设计”状态，下一步仍需新的明确指令。

### 允许的工作（无需开工指令）

- 阅读、分析、评审代码与文档
- 讨论方案、权衡利弊、指出风险
- 编写/更新文档、ADR、设计说明、任务拆解、验收标准
- 用户明确点名的文件（例如本文件）

### 有歧义时

先提问确认，不要默认开工。宁可少做，不要越界。

## 项目背景

Worlder 是一个基于 Git 的世界观管理器，目标能力包括文档管理、地图管理和 AI 辅助创作。

- 技术栈：Electron + Node.js + TypeScript + React
- 许可证：Apache-2.0
- 当前阶段: 预览版迭代
- AI 方向: OpenCode V2 SDK 作为核心, 不分叉, 不提供 MCP

## 当前仓库状态

- 已有桌面应用源码, 类型检查与测试, 以及 Windows 和 Linux 的打包配置
- 已实现世界目录管理, 文档编辑, 历史与日历, 地图, Git 面板和基础 AI 助手
- 当前功能见 README, 架构决策和后续设计见 docs/
- 任何实现工作都必须等待明确开工指令

## 协作约定

1. 改动前先读现有文件，尊重已有结构与用户改动。
2. 严格按用户确认的范围实施，不做未被要求的“顺手重构”。
3. 文档与代码分开：设计阶段只产出文档，不提前落实现。
4. 交付时说明实际改动、验证方式与未验证项，禁止夸大完成度。
5. 不要自行合并 Git 分支; 只有用户明确要求合并时才合并.

## Assistant

1. Do not operate remote servers, including read-only operations.
2. Do not operate the user's 'gh' CLI.
3. Communicate with the user in Chinese, regardless of the project language.
4. The user may explicitly request the above operations, but any such permission is temporary.

## Natural language

1. Except for the text itself, non-ASCII characters such as arrows and emoji are prohibited. Even Chinese body text
must use English punctuation, and pay attention to spacing required by typography.
2. Watch the wording. The user not a experienced developers,The design plan may have issues (such as logical problems, content omissions, or solutions that are difficult to implement with this tech stack). If any problems are found, please point them out and explain in as much detail as possible.;but do not use a childish or over-explaining tone.
3. Titles, steps, and similar content must not be too long; short phrases of a few words are sufficient.

## Comments

1. Avoid comments as much as possible. Only when explicitly required, follow the rules below.
2. Comments may only use '// single-line', '/** single-line or multi-line documentation */'; '/* ordinary multi-line
*/' is prohibited.
1. Documentation comments include single-line and multi-line forms. In the multi-line form, the first line is a brie
f description, and the remaining lines must use JSDoc or the corresponding language's doc tags (e.g. '@params').
1. If comments are required, general functions or hook functions get multi-line documentation comments, but only a o
ne-line brief description is allowed.
1. If required, add a single-line documentation comment to each field of classes, interfaces, etc.
2. For a large number of parallel items, '#region name' and '#endregion' blocks may be used, but only for large numb
ers of parallel items.
