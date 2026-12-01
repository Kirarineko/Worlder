# Source paths

These are the original paths inside `@opencode/core@2.3.2` before bundling.

| Output | Source |
| --- | --- |
| `01-system/default.md` | `src/session/runner/prompt/system.txt` |
| `01-system/provider-gpt.md` | `src/plugin/system-prompt/gpt.txt` |
| `01-system/provider-gpt-astra.md` | `src/plugin/system-prompt/gpt-astra.txt` |
| `01-system/provider-kimi.md` | `src/plugin/system-prompt/kimi.txt` |
| `01-system/provider-meta.md` | `src/plugin/system-prompt/meta.txt` |
| `01-system/provider-trinity.md` | `src/plugin/system-prompt/trinity.txt` |
| `01-system/provider-anthropic-append.md` | `src/plugin/system-prompt/anthropic.txt` |
| `01-system/provider-claude-code-append.md` | `src/plugin/provider/claude-agent/language-model/system-prompt.ts` |
| `02-agents/explore.md` | `src/plugin/agent.ts` (`PROMPT_EXPLORE`) |
| `02-agents/title.md` | `src/plugin/agent.ts` (`PROMPT_TITLE`) |
| `02-agents/summary.md` | `src/plugin/agent.ts` (`PROMPT_SUMMARY`) |
| `02-agents/plan-enter.md` | `src/plugin/plan.ts` (`enter`) |
| `02-agents/plan-leave.md` | `src/plugin/plan.ts` (`leave`) |
| `03-session/compaction-*` | `src/session/compaction.ts` |
| `03-session/max-steps.md` | `src/session/runner/max-steps.ts` |
| `03-session/title-user-prompts.md` | `src/session/title.ts` |
| `04-commands/init.md` | `src/plugin/command/initialize.txt` |
| `04-commands/review.md` | `src/plugin/command/review.txt` |
| `04-commands/automation.md` | `src/plugin/command/automation.txt` |
| `05-goal/continuation.md` | `src/plugin/goal/continuation.txt` |
| `05-goal/judge.md` | `src/plugin/goal/judge.txt` |
| `05-goal/kickoff.md` | `src/plugin/goal/kickoff.txt` |
| `05-goal/reminder.md` | `src/plugin/goal/reminder.txt` |
| `06-tools/patch.md` | `src/tool/patch.txt` |
| `06-tools/patch-grammar.txt` | `src/tool/patch-grammar.txt` |
| `06-tools/todowrite.md` | `src/tool/todowrite.txt` |
| `07-instructions/code-mode.md` | `src/codemode/instructions.ts` |
| `07-instructions/environment-and-date.md` | `src/instructions/builtins.ts` |
| `07-instructions/subagent-prefix.md` | `src/tool/plugin/subagent.ts` and `src/config/plugin/command.ts` |
| `07-instructions/text-generation-helper.md` | `src/plugin/provider/claude-agent/language-model/system-prompt.ts` |
