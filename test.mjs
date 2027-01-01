import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseQuota } from './web.mjs';
import { findSecret, header, rateError, isWebhookUrl, payload, repliesFromTree, appMessages, issueMessages, resolveBot, sidebarChats, registryErrors, envName, tagOf, configPath, parseArgs, sessionId, execCli, imageNote, DRIVE_FOLDER, openChat, previewHasTag, traffic } from './grokbot.mjs';

const personal = 'Weekly included usage\nUpgrade\n13%\nused\nx\nAPI 13%\nResets Jan 2, 2027 (UTC)';
const akv = 'Weekly included usage\n100%\nused\nx\nGrok Bot 69%\nGrok Build 31%\nResets Dec 31, 2026 (UTC)';
assert.deepEqual(parseQuota(`Other usage\n80%\nused\n${personal}\nBilling`), {
  used_pct: 13, reset_date: '2027-01-02', products: { API: 13 },
});
assert.deepEqual(parseQuota(akv), {
  used_pct: 100, reset_date: '2026-12-31', products: { 'Grok Bot': 69, 'Grok Build': 31 },
});
assert.deepEqual(parseQuota('Weekly included usage\n0%\nused\nResets Feb 29, 2028 (UTC)'), {
  used_pct: 0, reset_date: '2028-02-29', products: {},
});
for (const invalid of [
  `${akv}\n${personal}`, akv.replace('100%', '101%'), akv.replace('31%', '-1%'),
  personal.replace('Jan 2', 'Feb 29'), personal.replace('(UTC)', '(EST)'),
  personal.replace('API', 'private@example.test'), personal.replace('13%\nused', ''),
  personal.replace('API 13%', 'API 13%\nAPI 14%'), personal.split('Resets')[0],
]) assert.equal(parseQuota(invalid), null);

assert.equal(header('claude', '1295'), '[claude #1295]');
assert.equal(header('hermes'), '[hermes]');
assert.equal(header('claude', '#7', 'ab12cd34'), '[claude #7 ab12cd34]');
assert.ok(findSecret('my key sk-abcdefghijklmnopqrstuvwxyz123'));
assert.ok(findSecret('Bearer ' + 'a'.repeat(24)));
assert.ok(findSecret('sk\u200b-abcdefghijklmnopqrstuvwxyz123'), 'zero-width chars are stripped');
assert.ok(findSecret('glpat-' + 'a'.repeat(20)));
assert.ok(findSecret('contraseña: hunter2hunter2'));
assert.equal(findSecret('fix instinct-cli#3: readMsgs truncates long messages'), null);
assert.match(rateError([1000], 5000), /cooldown/);
assert.equal(rateError([1000], 30_000), null);
assert.match(rateError(Array.from({ length: 15 }, (_, i) => i * 60_000), 16 * 60_000), /daily cap/);
assert.equal(isWebhookUrl('https://api2.cursor.sh/hooks/abc'), true);
assert.equal(isWebhookUrl('http://api2.cursor.sh/hooks/abc'), false);
assert.equal(isWebhookUrl('https://api2.cursor.sh.evil.example/'), false);
assert.equal(isWebhookUrl('https://user:pw@api2.cursor.sh/'), false);
assert.equal(isWebhookUrl('not a url'), false);
assert.deepEqual(payload('claude', '#7', 'hi'), { from: 'claude', tag: '7', session: null, text: '[claude #7]\nhi' });
assert.deepEqual(payload('claude', '7', 'hi', 'ab12cd34'), { from: 'claude', tag: '7', session: 'ab12cd34', text: '[claude #7 ab12cd34]\nhi' });
assert.equal(envName('litellm-local', 'key'), 'GROKBOT_LITELLM_LOCAL_KEY');
assert.equal(tagOf('#reddit-7 Encaja bien'), 'reddit-7');
assert.equal(tagOf('#v1.2 sí'), 'v1.2');
assert.equal(tagOf('#7.'), '7');
assert.equal(tagOf('sin tag'), null);

const tree = [
  '      - [8] AXButton (bot.com, Unread activity) [actions=[press]]',
  '        - [10] AXStaticText = "#grok-orca preview del sidebar"',
  '    - [35] AXHeading (bot.com)',
  '    - [81] AXStaticText = "[claude #grok-orca] pregunta #grok-orca"',
  '    - [89] AXStaticText = "#grok-orca Encaja bien"',
  '      - [94] AXStaticText = "detalle"',
  '      - [95] AXStaticText = "#grok-orca"',
  '    - [139] AXStaticText = "2:46 PM"',
  '    - [140] AXStaticText = "#grok-orca-test recibido."',
].join('\n');
assert.deepEqual(repliesFromTree(tree, 'grok-orca', 'bot.com'), ['#grok-orca Encaja bien detalle #grok-orca']);
assert.deepEqual(repliesFromTree(tree, '#grok-orca-test', 'bot.com'), ['#grok-orca-test recibido.']);
assert.equal(repliesFromTree(tree, null, 'bot.com').length, 2, 'null tag: every tagged reply, never the agent header');
const am = appMessages(['#a x', '#a x', '#b y'], 'bot.com');
assert.equal(am[0].id, am[1].id, 'same text, same id');
assert.notEqual(am[0].id, am[2].id);
const grok = { author_association: 'OWNER', performed_via_github_app: { slug: 'cursor' } };
const im = issueMessages([{ id: 1, body: '#7 hecho', created_at: 't', html_url: 'u', ...grok }, { id: 2, body: '#70 otro', ...grok }, { id: 3, body: 'x #7', ...grok }], '7');
assert.deepEqual(im, [{ id: 'issue:1', source: 'issue', at: 't', url: 'u', text: '#7 hecho' }]);
assert.deepEqual(issueMessages([{ id: 1, body: '#v1.2 sí', ...grok }, { id: 2, body: '#v1x2 no', ...grok }], 'v1.2').map((m) => m.text), ['#v1.2 sí']);
assert.equal(issueMessages([{ id: 1, body: '#a', ...grok }, { id: 2, body: 'no', ...grok }, { id: 3, body: '#b', ...grok }], null).length, 2);

const reg = { web: { chat: 'web.com', repos: ['site'] }, code: { chat: 'gg' } };
assert.deepEqual(resolveBot(reg, { repo: 'site' }), { key: 'web' });
assert.deepEqual(resolveBot(reg, { bot: 'code' }), { key: 'code' });
assert.match(resolveBot(reg, { repo: 'other' }).err, /no bot owns/);
assert.match(resolveBot(reg, { bot: 'nope' }).err, /unknown bot/);
assert.match(resolveBot(reg, {}).err, /required/);
assert.deepEqual(sidebarChats([
  '      - [8] AXButton (web.com, Needs attention) [actions=[press]]',
  '        - [9] AXStaticText = "web.com"',
  '      - [11] AXButton (gg) [actions=[press]]',
  '        - [12] AXStaticText = "gg"',
  '      - [20] AXButton (View conversation details) [actions=[press]]',
  '      - [21] AXButton (Reply to web.com message) [actions=[press]]',
].join('\n')), ['web.com', 'gg']);
assert.deepEqual(registryErrors({ a: { chat: 'A', repos: ['x'] }, b: { chat: 'A', repos: ['x'] } }), ['repo x is in a and b', 'chat A is listed twice']);
assert.deepEqual(registryErrors({ a: { chat: 'A', issue: 'not-an-issue' } }), ['bot a: issue must be owner/repo#n']);
// The shipped example registry: CI fails if an edit breaks it.
assert.deepEqual(registryErrors(JSON.parse(fs.readFileSync(new URL('./bots.example.json', import.meta.url), 'utf8'))), []);

assert.equal(configPath({ GROKBOT_BOTS: '/x.json' }), '/x.json');
assert.equal(configPath({}, (p) => p === '/h/.config/grokbot/bots.json', '/h', '/repo'), '/h/.config/grokbot/bots.json');
assert.equal(configPath({}, (p) => p === '/repo/bots.json', '/h', '/repo'), '/repo/bots.json');
assert.equal(configPath({}, () => false, '/h', '/repo'), null);
assert.deepEqual(parseArgs(['read', '--bot', 'a', '-n', '3', '--json']), { _: ['read'], bot: 'a', n: '3', json: true });
assert.equal(sessionId(1, '/nonexistent', { CODEX_THREAD_ID: 'ses_0123-4567-89ab' }), '0123456789ab'.slice(0, 8));

// The CLI contract, without network: a secret never leaves, and errors carry their exit code.
process.env.GROKBOT_STATE_DIR = fs.mkdtempSync('/tmp/grokbot-test-');
assert.equal((await execCli(['send', '--as', 'x', '--bot', 'a', 'key sk-abcdefghijklmnopqrstuvwxyz123'])).code, 2);
assert.equal((await execCli(['send', '--bot', 'a', 'hi'])).code, 1);
assert.equal((await execCli([])).code, 0);
assert.equal((await execCli(['nope'])).code, 1);
// --image: the note names the Drive folder and file id; a bad drive setting is a registry error.
assert.match(imageNote({ id: 'F1', name: 'a.png' }), new RegExp(`"a.png" in the Google Drive folder ${DRIVE_FOLDER}, file id F1`));
assert.deepEqual(registryErrors({ a: { chat: 'a', drive: 1 } }), ['bot a: drive must be a gws config dir']);
assert.equal((await execCli(['send', '--as', 'x', '--bot', 'a', '--image', '/nonexistent.png', 'hi'])).code, 1);
// A reply out of view still shows in the chat's sidebar preview.
const side = '- [8] AXButton (site.com) [actions=[press]]\n  - [9] AXStaticText = "site.com"\n  - [10] AXStaticText = "#img-1 Texto exacto…"';
assert.equal(previewHasTag(side, 'site.com', 'img-1'), true);
assert.equal(previewHasTag(side, 'site.com', 'img-2'), false);
// Same login without the Cursor app is another agent or the owner; the app on someone else's account is a stranger.
assert.deepEqual(issueMessages([{ id: 1, body: '#7 x', author_association: 'OWNER', performed_via_github_app: null }, { id: 2, body: '#7 x', ...grok, author_association: 'NONE' }], '7'), []);
// The traffic log keeps tagged messages once, and never untagged ones.
const tf = process.env.GROKBOT_STATE_DIR + '/t/traffic.jsonl';
for (const e of [{ tag: 'a', id: '1', text: 'x' }, { tag: 'a', id: '1', text: 'x' }, { tag: null, id: '2', text: 'private' }]) traffic(e, tf);
assert.deepEqual(fs.readFileSync(tf, 'utf8').trim().split('\n').map((l) => JSON.parse(l).id), ['1']);
assert.equal(fs.statSync(tf).mode & 0o777, 0o600);
// openChat keeps trying: the row is missing on the first read, and the first click does not land.
const row = '- [8] AXButton (site.com) [actions=[press]]', reads = ['- [1] AXHeading (Grok Bot)', row, row, row + '\n- [9] AXHeading (site.com)'], clicks = [];
const opened = await openChat('site.com', () => ({ tree_markdown: reads.shift() }), (_, r) => clicks.push(r), async () => {});
assert.ok(opened.tree_markdown.includes('AXHeading (site.com)'));
assert.deepEqual(clicks, ['8', '8']);
console.log('ok');
