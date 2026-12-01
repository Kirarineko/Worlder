# Worlder prompts (based on OpenCode 2.3.2)

Extracted from the npm packages `@opencode/core@2.3.2` and `@opencode/schema@2.3.2`, then adapted for Worlder: the assistant is a worldbuilding helper, not a coding agent. The base and provider prompts describe the world directory layout, document editing conventions, and the hard Git limits. `04-commands/review.md` is kept as upstream and still targets code review; it relies on `git`/`gh`, which Worlder blocks.

The runtime prompts are bundled into the main process through `?raw` imports from `src/main/assistant/prompt-plugin.ts`; the remaining files are reference material. The original source paths are listed in `SOURCES.md` so they can be compared with the upstream repository if needed.

## Runtime use

- `build`, `plan`, `general` and `compaction` receive the default/provider prompt through `worlder.prompt`.
- `explore` and `summary` use their dedicated prompts.
- `title` stays on the SDK default because Worlder writes session titles directly.
- The plugin replaces the first system part only; `AGENTS.md`, environment, date and Code Mode stay in the instruction part.
- Compaction user prompts, title prompts, commands, goal prompts, patch and todowrite are not wired yet. They remain reference material.
- `ALL.md` concatenates every prompt for quick search.
- `SOURCES.md` maps each output file back to its upstream path.

## Upstream assembly (reference)

1. Base system prompt:
   - If the agent has its own `system`, use it as-is.
   - Otherwise use `01-system/default.md` and replace `${OPENCODE_TOOL_GUIDANCE}` with the lines in `01-system/tool-guidance.md`.
2. Provider override:
   - The provider plugins modify the first system part only.
   - They skip the override entirely when the agent already has its own `system`.
   - OpenAI models with `gpt` in the id use `provider-gpt.md`; `astra` uses `provider-gpt-astra.md`.
   - Claude models append `provider-anthropic-append.md` to the current prompt instead of replacing it.
   - Kimi models replace it with `provider-kimi.md`.
   - Trinity models replace it with `provider-trinity.md`.
   - Meta Muse models replace it with `provider-meta.md`, substituting `{{MODEL_NAME}}`.
   - The same hook runs for `context`, `compaction` and `generate` requests.
3. Instruction part:
   - A second system part is added after the base prompt.
   - It contains `AGENTS.md`, the environment block, the date, Code Mode instructions, and other runtime instructions.
   - The provider override does not touch this part.

## Index

### 01-system

- `default.md`: default base system prompt.
- `provider-gpt.md`, `provider-gpt-astra.md`, `provider-kimi.md`, `provider-meta.md`, `provider-trinity.md`: full replacement prompts for matching models.
- `provider-anthropic-append.md`: appended for Claude models.
- `provider-claude-code-append.md`: runtime info and role wrapper for the Claude Code harness.
- `tool-guidance.md`: lines inserted into `${OPENCODE_TOOL_GUIDANCE}`.

### 02-agents

- `explore.md`: Explore subagent system prompt.
- `title.md`: Title agent system prompt.
- `summary.md`: Summary agent system prompt.
- `plan-enter.md`, `plan-leave.md`: Plan mode system reminders.
- `README.md`: agent prompt map.

### 03-session

- `compaction-initial.md`: first compaction request.
- `compaction-update.md`: update request for an existing checkpoint.
- `compaction-update-legacy.md`: extra paragraph for checkpoints in the old format.
- `compaction-template.md`: summary template.
- `compaction-rules.md`: summary rules.
- `compaction-nudge.md`: retry message when the template is not followed.
- `max-steps.md`: message injected when the step limit is reached.
- `title-user-prompts.md`: title generation user prompts.

### 04-commands

- `init.md`: `/init` command prompt.
- `review.md`: `/review` command prompt.
- `automation.md`: `/automation` command prompt.

### 05-goal

- `continuation.md`, `judge.md`, `kickoff.md`, `reminder.md`: goal plugin prompts.

### 06-tools

- `patch.md`: patch tool description.
- `patch-grammar.txt`: patch grammar.
- `todowrite.md`: todo tool description.
- `README.md`: note about inline tool descriptions.

### 07-instructions

- `code-mode.md`: Code Mode instruction block.
- `environment-and-date.md`: environment, date and AGENTS.md rendering templates.
- `subagent-prefix.md`: prefix added to the first subagent prompt.
- `text-generation-helper.md`: fallback system prompt for Claude Code utility requests.

## Placeholders

- `${OPENCODE_TOOL_GUIDANCE}`: replaced by tool guidance lines.
- `${objective}`, `${feedback}`, `${background}`, `${wait}`: goal plugin values.
- `${text}`: title input.
- `${directory}`: Plan mode directory.
- `${path}`: project directory in the init command.
- `$ARGUMENTS`: user text passed to a command.
- `{{MODEL_NAME}}`: model name for the Meta prompt.
- `${role}`, `${instructions}`: Claude Code harness wrapper values.

## Not included

- Inline tool descriptions for shell, read, write, edit, glob, grep, webfetch, websearch, subagent, skill, question and other tools.
- Built-in skill contents such as `opencode.md` and `report.md`.
- User or project `AGENTS.md` contents.
- Runtime system reminders other than Plan mode and goal reminders.
