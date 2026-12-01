# Tool guidance

The `${OPENCODE_TOOL_GUIDANCE}` placeholder in `default.md` and the GPT prompts is replaced by these lines, depending on which tools are registered:

## When `shell` is present

- Prefer dedicated tools over shell commands; fall back to the shell when a tool cannot do what you need.
- Do not chain shell commands with separators like `echo "====";` or `printf '---'`; the output becomes noisy in a way that makes the user's side of the conversation worse.

## When `write` is present

- Use the write tool to create files or completely replace their content. Prefer using the edit tool for targeted changes.

## When `edit` is present

- Use the edit tool for targeted changes to existing text files. It replaces the exact text in `oldString` with `newString`, and the values must differ. By default, `oldString` must occur exactly once. If it occurs multiple times, include more surrounding context to make it unique or set `replaceAll` to true to replace every occurrence.
