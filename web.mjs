import { execFileSync } from 'node:child_process';
import os from 'node:os';

// Runs inside our tab. Never copy a sidebar preview, a user message or another Bot's reply.
async function inspect(chats, tags, audit) {
  const settle = () => new Promise(resolve => setTimeout(resolve, 200));
  const buttons = () => Array.from(document.querySelectorAll('button')).filter(b => b.dataset.agentId);
  const name = b => b.ariaLabel?.replace(/(?:, Main Bot)?(?:, Unread activity)?$/, '');
  const result = [];
  for (let n = 0; n < 35 && !buttons().length; n++) await settle();
  if (!buttons().length) throw Error('Grok Bot sidebar unavailable');
  const more = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Show more' && b.parentElement?.parentElement?.querySelector('[data-agent-id]'));
  if (more) { more.click(); await settle(); }
  if (!chats.length) return buttons().map(name);
  for (const chat of chats) {
    const matches = buttons().filter(b => name(b) === chat);
    if (matches.length !== 1) throw Error('Bot missing or ambiguous');
    const id = matches[0].dataset.agentId;
    matches[0].click();
    const heading = () => Array.from(document.querySelectorAll('button')).find(b => b.hasAttribute('data-chat-identity-pill'));
    const selected = () => location.pathname === '/bot/' + id && heading()?.innerText.trim() === chat;
    for (let n = 0; n < 30 && !selected(); n++) await settle();
    if (!selected()) throw Error('Chat identity mismatch');
    const rows = () => Array.from(document.querySelectorAll('[data-row-key] [data-role="assistant"]'))
      .filter(row => row.firstElementChild?.textContent.trim() === chat);
    for (let n = 0; n < 15 && !rows().length; n++) await settle();
    if (!selected()) throw Error('Chat changed');
    const messages = [];
    let last = 0;
    for (const row of rows()) {
      const at = Date.parse(row.closest('[data-row-key]')?.querySelector('time')?.dateTime || '');
      if (at > last) last = at;
      const body = row.querySelector(':scope > div[dir]');
      const text = body instanceof HTMLElement ? body.innerText.trim() : '';
      const tag = /^#([\w.-]+)/.exec(text || '')?.[1]?.replace(/(?<![.-])[.-]+$/, '');
      if (tag && tags.includes(tag)) messages.push({ tag, at, text: audit ? undefined : text });
    }
    const routines = [];
    if (audit) {
      const pill = heading();
      if (pill && pill.ariaExpanded !== 'true') pill.click();
      const switches = () => Array.from(document.querySelectorAll('button[role="switch"]'));
      for (let n = 0; n < 12 && !switches().length; n++) await settle();
      if (!selected()) throw Error('Chat changed');
      for (const s of switches()) routines.push({ enabled: s.ariaChecked === 'true', label: s.ariaLabel });
      const close = document.querySelector('button[aria-label="Close"]');
      if (close instanceof HTMLButtonElement) close.click();
      await settle();
    }
    result.push({ chat, messages, last, routines });
  }
  return result;
}

function browser(deadline = Infinity) {
  const env = { ...process.env, PATH: `${process.env.PATH}:${os.homedir()}/Library/pnpm/bin` };
  const run = (cmd, args) => execFileSync(cmd, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: Math.max(1, Math.min(45000, deadline - Date.now())), maxBuffer: 8 << 20 });
  const sid = run('ai-chrome', []).trim();
  if (!sid) throw Error();
  return (...args) => {
    if (args[0] === 'close_page') deadline += 3000;
    return run('chrome-devtools', [...args, '--sessionId', sid]);
  };
}

export function webRead(chats, tags = [], audit = false) {
  try {
    const chrome = browser();
    const marker = `about:blank#read-${crypto.randomUUID()}`;
    const pages = chrome('new_page', marker);
    const page = pages.split('\n').find(line => line.includes(marker))?.match(/^(\d+):/)?.[1];
    if (!page) throw Error();
    try {
      chrome('navigate_page', page, '--url', 'https://grok.com/', '--timeout', '9000');
      const args = JSON.stringify([chats, tags, audit]);
      const output = chrome('evaluate_script', `async () => (${inspect})(...${args})`, '--pageId', page);
      const line = output.split('```json\n')[1]?.split('\n')[0];
      if (!line) throw Error();
      return JSON.parse(line);
    } finally { chrome('close_page', page); }
  } catch {
    // Subprocess errors can include the browser output and command arguments.
    throw Error('Grok Web unavailable: check ai-chrome, sign-in and chat identity');
  }
}

// Sent to the dashboard so that only meter fields ever leave the tab.
export function parseQuota(text) {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  const start = lines.indexOf('Weekly included usage');
  if (start < 0 || lines.lastIndexOf('Weekly included usage') !== start) return null;
  let i = start + 1;
  if (lines[i] === 'Upgrade') i++;
  const total = /^(\d+(?:\.\d+)?)%$/.exec(lines[i++]);
  if (!total || +total[1] > 100 || lines[i++] !== 'used') return null;
  if (lines[i] === 'x') i++;
  const products = {};
  for (; i < lines.length; i++) {
    const reset = /^Resets ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) \(UTC\)$/.exec(lines[i]);
    if (reset) {
      const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(reset[1]);
      const day = +reset[2];
      const date = new Date(Date.UTC(+reset[3], month, day));
      if (month < 0 || date.getUTCMonth() !== month || date.getUTCFullYear() !== +reset[3]) return null;
      return { used_pct: +total[1], reset_date: date.toISOString().slice(0, 10), products };
    }
    const product = /^(API|Grok Bot|Grok Build)\s+(\d+(?:\.\d+)?)%$/.exec(lines[i]);
    if (!product || +product[2] > 100 || Object.hasOwn(products, product[1])) return null;
    products[product[1]] = +product[2];
  }
  return null;
}

async function dashboard(parse, until) {
  const names = { akv: 'Auto Knowledge Vault', personal: 'Personal' };
  const button = () => document.querySelector('button[aria-label^="Workspace:"]');
  const selected = key => (button() ? button().ariaLabel === `Workspace: ${names[key]}` : key === 'personal');
  const exact = (selector, label) => Array.from(document.querySelectorAll(selector))
    .find(el => el instanceof HTMLElement && el.getClientRects().length && el.innerText.trim() === label);
  const usage = key => selected(key) && exact('a', key === 'akv' ? 'Usage' : 'Usage & Billing');
  async function waitFor(get, end) {
    while (Date.now() < end && location.origin === 'https://grok.com') {
      const value = get();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  async function settled(get, end) {
    let previous;
    return waitFor(() => {
      const value = get();
      const same = value && value === previous;
      previous = value;
      return same && value;
    }, end);
  }
  async function choose(key, end) {
    if (!selected(key)) {
      const toggle = await waitFor(button, end);
      if (!toggle) return;
      toggle.click();
      const option = await waitFor(() => exact('[role=menuitem],[role=option],[role=menuitemradio]', names[key]), end);
      if (!option) return;
      option.click();
    }
    return settled(() => usage(key), end);
  }
  const rows = [];
  const stop = until - 7000;
  const initial = await settled(() => Object.keys(names).find(key => usage(key)), Math.min(stop, Date.now() + 5500));
  if (!initial) return { rows, restored: true };
  const targets = button() ? [initial, initial === 'akv' ? 'personal' : 'akv'] : [initial];
  let restored = false;
  try {
    let previous;
    for (const workspace of targets) {
      const end = Math.min(stop, Date.now() + (workspace === initial ? 6500 : 12000));
      const link = await choose(workspace, end);
      if (!link) continue;
      link.click();
      const meter = await settled(() => {
        if (!usage(workspace)) return;
        const data = parse(document.body.innerText);
        if (!data) return;
        // The new sidebar can render while the previous meter is still visible.
        const snapshot = JSON.stringify(data);
        if (snapshot !== previous) return snapshot;
      }, end);
      if (meter) rows.push({ workspace, ...JSON.parse(meter), observed_at: Math.floor(Date.now() / 1000) });
      previous = meter || JSON.stringify(parse(document.body.innerText));
    }
  } finally {
    restored = !button() || !!await choose(initial, until);
  }
  return { rows, restored };
}

export function webQuota() {
  const deadline = Date.now() + 46000;
  let result;
  let phase = 'session';
  try {
    const chrome = browser(deadline);
    // ai-chrome sets backgroundNewPages. Identify our tab before any redirects.
    const marker = `about:blank#quota-${crypto.randomUUID()}`;
    phase = 'background tab';
    const pages = chrome('new_page', marker);
    const page = pages.split('\n').find(line => line.includes(marker))?.match(/^(\d+):/)?.[1];
    if (!page) throw Error();
    try {
      phase = 'dashboard';
      chrome('navigate_page', page, '--url', 'https://grok.com/dashboard', '--timeout', '9000');
      phase = 'workspace selection';
      const until = Math.min(Date.now() + 32500, deadline - 4500);
      const output = chrome('evaluate_script', `async () => (${dashboard})(${parseQuota}, ${until})`, '--pageId', page);
      result = JSON.parse(output.split('```json\n')[1]?.split('\n')[0]);
    } finally { chrome('close_page', page); }
  } catch {
    throw Error(`Grok quota unavailable at ${phase}: check ai-chrome and sign-in`);
  }
  if (!result.restored) throw Error('Grok quota: could not verify original workspace');
  if (!result.rows.length) throw Error('Grok quota: no verified weekly meters');
  return result.rows;
}
