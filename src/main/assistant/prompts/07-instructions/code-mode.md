# Code Mode instruction

This block is injected as an instruction part when Code Mode tools exist. It is not a system prompt, but it is part of the model context.

## Catalog complete

```text
# Code Mode

The tools listed below cannot be called directly: they only work as JavaScript inside the `execute` tool. Every other tool you have is a normal tool call: call it directly, never inside `execute`.

The catalog is complete. Do not guess tool names.

## Code Mode tools (call only inside `execute`)
```

## Catalog partial

```text
# Code Mode

The tools listed below, and `search`, cannot be called directly: they only work as JavaScript inside the `execute` tool. Every other tool you have is a normal tool call: call it directly, never inside `execute`.

The catalog is partial. Before calling a tool that is not listed below, find it with the global `search(...)` function. Do not guess tool names. Each result's `path` is the complete call expression: write it out as code, for example `await tools.ns.tool_name({ ... })`. Do not use it as a key such as `tools[path]`.

- searchSignature

## Code Mode tools (call only inside `execute`)
```

## Empty catalog

```text
No Code Mode tools are currently available. Later Code Mode catalog updates may add or remove tools. Do not call `execute` unless there is at least one available Code Mode tool.
```
