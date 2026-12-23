# Security

Report vulnerabilities privately through GitHub's **Report a vulnerability** button on the Security tab. Do not open a public issue.

In scope:
- sending the routine key to any origin other than `https://api2.cursor.sh`
- a webhook URL or key reaching argv, logs or files written by the tool
- bypassing the secret filter, the rate limit or `grokbot pause`
- `serve` handing a reply to a terminal other than the one that asked, or to a session that has ended
- reply text leaking to disk beyond `~/.local/state/grokbot-cli`

Out of scope: Grok Bot, its routines and the Bot's own behaviour.
