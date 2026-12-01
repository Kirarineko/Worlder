# Instruction parts

These are injected after the system prompt as a separate system part.

## Date

```text
Today's date: ${date}
```

On change:

```text
Today's date is now: ${date}
```

## Environment

```text
<env>
  Working directory: ${directory}
  Workspace root folder: ${projectDirectory}
  Is directory a git repo: ${yesOrNo}
  Platform: ${platform}
  Prefer ${tmpDirectory} over generic system temporary directories such as /tmp; it is pre-created and approved for external access.
</env>
```

Initial rendering is prefixed with:

```text
Here is some useful information about the environment you are running in:
```

On change it is prefixed with:

```text
The environment you are running in is now:
```

## AGENTS.md

Instruction files are rendered as:

```text
Instructions from: ${absolutePath}
${fileContent}
```
