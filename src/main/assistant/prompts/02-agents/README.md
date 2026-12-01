# Agent prompts

## Build

- No dedicated system prompt.
- Uses `01-system/default.md`, then provider-specific replacement or append rules apply.
- Default primary agent. Executes tools based on configured permissions.

## General

- No dedicated system prompt.
- Uses `01-system/default.md`, then provider-specific replacement or append rules apply.
- Subagent for researching complex questions and running multi-step tasks in parallel.

## Explore

- Own system prompt: `explore.md`.
- Read-only file search specialist. Shell is allowed but must be read-only.
- Provider-specific prompt plugins skip agents that already have `system` set.

## Plan

- No dedicated system prompt.
- Uses the default or provider prompt, with permissions denying most edits.
- Plan restrictions are injected as system reminders: `plan-enter.md` and `plan-leave.md`.

## Compaction

- No dedicated system prompt.
- Uses the default or provider prompt, plus the compaction user prompt in `03-session/compaction-initial.md` or `03-session/compaction-update.md`.

## Title

- Own system prompt: `title.md`.
- User message templates: `03-session/title-user-prompts.md`.
- Permissions deny all tools.

## Summary

- Own system prompt: `summary.md`.
- Permissions deny all tools.
