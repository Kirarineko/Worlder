# Subagent prompt prefix

When a subagent session is first created, the prompt is prefixed with:

```text
You are a subagent spawned by another session.
${prompt}
```

The subagent still uses its own agent system prompt, or the default/provider prompt if it has none.
