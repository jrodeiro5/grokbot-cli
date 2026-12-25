# Changelog

All notable changes to `grokbot-cli` are documented in this file.

## [Unreleased]

### Changed
- App reads skip the screenshot: only the accessibility tree is used.

### Fixed
- An unreadable app window (hidden or closed) is reported as such, not as every bot missing or an empty read.

## [0.3.1] - 2026-12-24

### Security
- Tag, app tree and sidebar parsing no longer backtracks polynomially on crafted text (CodeQL `js/polynomial-redos`).

## [0.3.0] - 2026-12-23

### Added
- `send --image <path>` (and `image` on `grokbot_send`): uploads the file to the Google Drive folder `grokbot-inbox` with gws, for the Bot to fetch with its Drive app; files older than 48 h are deleted on each upload. New optional registry field `drive` (gws config dir).
- `traffic.jsonl` in the state dir (0600): every tagged message sent or read, once, so the owner can read or forward what the agents said. Untagged messages are never written.

### Fixed
- `read`/`wait` (app source) missed a reply when the chat was scrolled up: the app renders only messages in view. When the sidebar preview carries the tag, the chat is reopened (AX press, no focus steal), which lands on the latest message.
- The app source could end on another chat and return `[]`: it now retries until the Bot's chat is open, and says so on stderr if it never opens.

### Security
- Mailbox comments only count as a Bot's reply when GitHub marks them as made through the Cursor app by the repo owner. Before, any agent commenting with the owner's token passed as the Bot.

## [0.2.0] - 2026-12-20

### Added
- `grokbot status` (JSON health: config, sources, pause, rate limit, lock, routes), `pause`/`unpause` (exit 6 while paused), `inbox`.
- `grokbot serve`: polls the mailbox issues (and the app for Bots asked in the last day) and hands a `#tag` reply nobody is waiting for to the Orca terminal that sent it, while that session is alive; otherwise a notification. Exits when its source changes so launchd reloads it.
- `grokbot mcp`: optional FastMCP stdio server (`grokbot_status`, `grokbot_bots`, `grokbot_send`, `grokbot_read`, `grokbot_wait`, `grokbot_inbox`) that serves `skills/grokbot` over MCP.
- Plugin manifests for Claude Code, Codex, Cursor, Gemini CLI and agent-plugins; `version.txt`.
- Credentials from `GROKBOT_<BOT>_URL`/`_KEY` as well as `pass`; registry from `GROKBOT_BOTS`, `~/.config/grokbot/bots.json` or `bots.json` beside the script. `bots.example.json` ships instead of a personal registry.
- Header carries the agent session id: `[as #tag session]`; the payload has `session`.

### Changed
- `read`, `wait` and `send` print JSON. Replies are `{id, source, text, at?, url?}`.
- `read`/`wait` without a working `cua-driver` or app fall back to the issue mailbox with a note on stderr; only an explicit `--source` makes that an error. `bots` checks the registry even when the app is closed.
- Relicensed from UNLICENSED to MIT.

### Fixed
- The webhook POST times out after 30 s instead of hanging.
- Sends are serialized with a lock, so two agents cannot both pass the rate limit.
- Clearer errors: a URL on another origin no longer reads "is not an https URL", and a `wait` timeout names the Bot when it was chosen with `--repo`.

### Security
- Secret filter normalizes NFKC, strips zero-width characters and adds the `glpat-`, `npm_`, `hf_`, `ya29.`, `rk_`, `xoxe-`, JWT and `contraseña`/`clave` patterns.
- The webhook URL may not carry credentials in its userinfo.

## [0.1.0] - 2026-12-12

### Added
- `send` through the routine's webhook trigger (origin pinned to `https://api2.cursor.sh`, URL and key from `pass`), `read`/`wait` from Grok Bot.app (cua-driver) or a GitHub mailbox issue, `bots` registry with drift check.
- Guardrails: secret filter, 20 s cooldown, 30 runs / 24 h, `[agent #tag]` header.
