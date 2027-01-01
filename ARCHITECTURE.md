# Architecture

One script, `grokbot.mjs`, no runtime dependencies (the optional MCP server in `mcp.mjs` loads FastMCP). Coding agents (Claude Code, Codex, Hermes over SSH…) talk to Grok Bots in the same way: send a tagged message, wait for the tagged reply.

```
agent ──send──▶ HTTPS POST + Bearer key ──▶ Bot routine (webhook trigger)
                (pass grokbot/<bot>/url|key                │
                 or GROKBOT_<BOT>_URL|KEY)                 ▼ replies starting with #tag
agent ◀──wait/read── Grok Bot.app chat (cua-driver AX tree, background, macOS)
                 └── GitHub mailbox issue comments (gh api)
serve ──every 60 s──▶ mailboxes ──▶ Orca terminal that asked │ notification │ inbox
```

## Outbound

The routine's official webhook trigger (`https://api2.cursor.sh`, origin pinned in `isWebhookUrl`). URL and key come from the environment or `pass`, never from arguments. A `200` means a run started, not that it finished. Every message carries an `[agent #tag session]` header. The POST times out after 30 s; sends are serialized with a lock directory so the rate limit holds across agents.

## Return paths (`bots.json`)

The registry is read from `GROKBOT_BOTS`, `~/.config/grokbot/bots.json` or `bots.json` beside the script. Each Bot entry names its chat in the app and, optionally, a mailbox issue (`owner/repo#n`).

- **app**: `cua-driver` reads the window's accessibility tree; an AX press opens the Bot's chat without stealing focus. Only the chat pane is parsed (from the chat heading to the message box). A reply is the first text starting with `#tag` up to the next time stamp; its id is a hash of chat and text. Fast, needs the app running, and depends on the app's layout.
- **issue**: the Bot comments on its mailbox issue starting with `#tag`; read with `gh api --paginate --slurp`. Only comments GitHub marks as made through the `cursor` app by the owner count: other agents share the owner's login. Works with the app closed and on any OS.

`wait` polls both every 15 s and returns the first match (exit 3 on timeout). A source that is unavailable is skipped with a note unless it was asked for with `--source`. Tags must be fresh per request.

## serve

`grokbot serve` (launchd) checks mailbox issues each minute. It looks for unanswered tags in the app, then in one temporary Grok Web tab for the remaining bots. After ten minutes, checks for older tags slow to every fifteen minutes and stop after a day. Web reads require a matching bot URL, heading and assistant author. A new reply that no `wait` is holding goes to the originating Orca terminal only while the bot, tag, route and session match; otherwise a macOS notification. Deliveries go to `inbox.jsonl` (0600).

## Traffic log

Every tagged message, sent or read, is appended once to `traffic.jsonl` in the state dir (0600): `{at, dir: "out" | "in", bot, agent?, tag, id, text}`. Untagged messages are never written. Nothing in this repo sends it anywhere.

## Guardrails

- Refuses to send text that looks like a secret (exit 2).
- Our rate limit: one run every 20 s, 30 per 24 h (state in `~/.local/state/grokbot-cli/`). Grok's own cap is 200 runs/h per routine.
- `grokbot pause` stops every send on the machine (exit 6) until `grokbot unpause`.
- Bots refuse config changes that arrive by webhook; the owner confirms those in the app.
- Kill switch on the Grok side: pause the routine in the app or rotate its key.

Decision record: [docs/adr/0001-return-path-app-and-issue.md](docs/adr/0001-return-path-app-and-issue.md).
