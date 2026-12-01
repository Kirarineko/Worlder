Create or update `AGENTS.md` for this world.

The goal is a compact instruction file that helps future assistant sessions avoid mistakes and ramp up quickly. Every line should answer: "Would an assistant likely miss this without help?" If not, leave it out.

User-provided focus or constraints (honor these):
$ARGUMENTS

## How to investigate

Read the highest-value sources first:
- `worlder.json`: the section registry, presets, paths, `baseFile` names and calendar files
- existing instruction files (`AGENTS.md` in the world root and section directories)
- `README*` files describing the world
- the history section's `date.json` calendar definition
- a small number of representative entry documents per section, to learn real frontmatter fields and document layout

If the structure is still unclear after reading the registry and docs, inspect a few representative entry directories to find naming patterns, sub-document layout, and how entries link to each other. Prefer reading the files that explain how the world is organized over random leaf files.

Prefer the actual files over prose. If docs conflict with real documents, trust the documents and only keep what you can verify.

## What to extract

Look for the highest-signal facts for an assistant working in this world:
- which sections exist and what belongs in each, especially non-obvious or custom sections
- frontmatter conventions actually in use: required fields, id scheme, multi-value fields, calendar references
- naming and directory conventions for entries, sub-documents and attachments
- link conventions between documents, and any rename/move rules the user follows
- canon constraints the user has written down: calendar rules, fixed dates, naming systems, tone
- important constraints from existing instruction files worth preserving

Good `AGENTS.md` content is usually hard-earned context that took reading multiple files to infer.

## Questions

Only ask the user questions if the world cannot answer something important. Use the `question` tool for one short batch at most.

Good questions:
- undocumented conventions for naming, dating or linking
- which sections or documents are authoritative when they conflict
- known but unwritten rules about canon that must not be changed

Do not ask about anything the world already makes clear.

## Writing rules

Include only high-signal, world-specific guidance such as:
- conventions the assistant would otherwise guess wrong
- structural facts that are not obvious from directory names
- canon rules that differ from common genre defaults
- references to existing instruction sources that matter

Exclude:
- generic writing advice
- long tutorials or exhaustive file trees
- obvious Markdown or YAML conventions
- speculative claims or anything you could not verify

When in doubt, omit.

Prefer short sections and bullets. If the world is simple, keep the file simple. If the world is large, summarize the few structural facts that actually change how an assistant should work.

If `AGENTS.md` already exists at `${path}`, improve it in place rather than rewriting blindly. Preserve verified useful guidance, delete fluff or stale claims, and reconcile it with the current state of the world.
