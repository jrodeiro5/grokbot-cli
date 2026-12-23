# ADR-0001: Return path from Grok Bots — app chat and GitHub mailbox issue

- Status: accepted
- Date: 2026-12-20

## Context

`grokbot send` could hand work to a Bot routine through its webhook, but nothing came back: Grok Bot has no public chat API, and a webhook run reports only in the Bot's chat. The owner wanted agents to have send/wait/read with the Grok Bots, as they have with other chat assistants, adapted to the app.

## Decision

Both return paths, chosen by the owner on 2026-12-20:

1. **App chat** for agile exchanges: `cua-driver` reads Grok Bot.app's accessibility tree in the background.
2. **GitHub mailbox issue** for durable, machine-readable replies: the Bot comments starting with `#tag`, read with `gh api`.

`wait`/`read` read both; `bots.json` maps each Bot to its chat and issue.

## Alternatives rejected

- **Typing into the app with cua-driver.** Grok Bot is Electron, so background text input is refused and typing needs the window in front, which takes the owner's screen. Sending stays on the webhook.
- **Bot email.** It works as an inbound trigger, but every outgoing mail from the Bot's mailbox needs the owner to press Send on a draft card.
- **App chat only.** It breaks when the app is closed or its layout changes.
- **Issue only.** Slower, and it leaves the exchange out of the chat where the owner approves.
- **Deep links (`grokbot://app/v1/prompt`).** They only prefill the message box and never send.

## Consequences

- The app parser is tied to the AX layout (marked `ponytail:` in the code). If a release breaks it, the issue path still works.
- Each Bot needs its own «agentes» webhook routine, `pass` entry and `bots.json` line.
- GitHub Issues is not a tracker here: the mailbox issue is a channel, and pending work stays on the board.
