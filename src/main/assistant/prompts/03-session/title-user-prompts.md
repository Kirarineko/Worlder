# Title user prompts

## First message

```text
Here is the first message of the conversation:

<message>
${text}
</message>

Reply with only the title.
```

## Conversation so far

```text
Here is the conversation so far:

<conversation>
${text}
</conversation>

Reply with only the title.
```

The first message is truncated to 2000 characters. The conversation context is capped at 8000 characters. The final title is truncated to 100 characters.
