# Contributing

Issues and pull requests are welcome. It's a small tool, so keep changes small.

## Setup

```sh
pnpm install
pnpm typecheck
pnpm test            # node test.mjs: the pure logic (secret filter, headers, registry, reply parsing, rate limit)
```

Install [gitleaks](https://github.com/gitleaks/gitleaks) and [prek](https://github.com/j178/prek), or `pre-commit`, and run `prek install`. The pre-commit hook scans staged changes for secrets.

## Ground rules

- **The guardrails are the product.** A pull request that lets the key go to another origin, puts secrets in argv, or weakens the secret filter, the rate limit or `pause` will be declined.
- **One file, no framework.** `grokbot.mjs` is plain Node ESM with no runtime dependency; the MCP server (`mcp.mjs`) is the only place dependencies are loaded, and only by `grokbot mcp`.
- **Logic you can test goes in a pure exported function**, with an assert in `test.mjs`.
- **The app reader breaks.** Reading Grok Bot.app depends on its accessibility tree. When a release changes it, fix `repliesFromTree`/`sidebarChats` with a trimmed tree fixture in `test.mjs` and say which app version you tested.
- **Never commit a real `bots.json`, chat content, webhook URLs or keys.** That includes fixtures and screenshots.

## Testing against a Bot

There is no mock. Create a routine with a webhook trigger on your own Bot, store its URL and key, and check `send`, `wait` and `read` by hand. Mind the rate limit: 30 runs in 24 h.
