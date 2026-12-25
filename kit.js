// Shared by Ledge, Scraps and Open Mic. One owner for: reaching the Mac, running commands, files, setup, toasts, themes.

export const SUPPORT = '~/Library/Application Support/Cutaway';
export const THEMES = ['midnight', 'espresso', 'forest', 'paper'];
const BIN = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin';

/**
 * Where the page is running. Exactly one of:
 *   {kind:'app', d, mac, home}   the installed window; d is the desktop API; home is '' until full access is granted
 *   {kind:'web', install}        a browser or side panel; install is null or {state(), request(), open()}
 */
export async function openDesk() {
  let d = null;
  try { d = await window.claude?.use('desktop'); } catch { /* same as absent */ }
  if (!d?.fs) return { kind: 'web', install: d?.install ?? null };
  const desk = { kind: 'app', d, mac: (await d.os.platform()) === 'darwin', home: '' };
  if ((await d.permissions.state('full-access')) === 'granted') desk.home = await d.os.homedir();
  return desk;
}

/** Call from a click. Asks for everything the page lists, then fills in desk.home. Returns the permission map. */
export async function askAccess(desk) {
  const got = await desk.d.permissions.request();
  if (got['full-access'] === 'granted') desk.home = await desk.d.os.homedir();
  return got;
}

/** '~/x' to an absolute path, for command arguments. The fs module takes '~/' itself. */
export const abs = (desk, path) => path.replace(/^~(?=\/|$)/, desk.home);

export class MacError extends Error {
  /** @param {'accessibility'|'automation'|'notfront'|'missing'|'failed'} kind */
  constructor(kind, message) { super(message); this.kind = kind; }
}

/** Runs a program with an argument list (never through a shell). Resolves {code,out,err}; rejects MacError('missing') if it cannot start. */
export function run(desk, cmd, args = [], { input, env, onOut, onErr } = {}) {
  return new Promise((resolve, reject) => {
    const p = desk.d.childProcess.spawn(cmd, args, {
      env: { PATH: BIN, HOME: desk.home, LANG: 'en_US.UTF-8', LC_CTYPE: 'UTF-8', ...env },
    });
    let out = '', err = '';
    p.stdout.on('data', (s) => { out += s; onOut?.(s); });
    p.stderr.on('data', (s) => { err += s; onErr?.(s); });
    p.on('error', (e) => reject(new MacError('missing', e.message)));
    p.on('close', (code) => resolve({ code, out, err }));
    if (input !== undefined) p.stdin.write(input).then(() => p.stdin.end()).catch(() => {});
  });
}

/** Runs JavaScript for Automation. `script` defines function run(argv). Resolves its printed text. */
export async function jxa(desk, script, args = []) {
  const r = await run(desk, 'osascript', ['-l', 'JavaScript', '-e', script, ...args]);
  if (r.code !== 0) throw macError(r.err);
  return r.out.trim();
}

function macError(text) {
  if (/assistive access|not allowed to send keystrokes|\(1002\)|-25211|-1719/i.test(text)) return new MacError('accessibility', text.trim());
  if (/-1743|not authori[sz]ed to send apple events/i.test(text)) return new MacError('automation', text.trim());
  return new MacError('failed', text.trim() || 'The command failed.');
}

/** Puts text on the clipboard, Cyrillic included. */
export async function copyText(desk, text) {
  const r = await run(desk, 'pbcopy', [], { input: text });
  if (r.code !== 0) throw new MacError('failed', r.err);
}

/** Bundle id of the app in front, or ''. */
export const frontApp = (desk) => jxa(desk,
  `function run(){ObjC.import('AppKit');var a=$.NSWorkspace.sharedWorkspace.frontmostApplication;return a.isNil()?'':ObjC.unwrap(a.bundleIdentifier)||''}`);

/**
 * Brings bundleId to the front, waits until it really is there, then presses Command+V.
 * Rejects MacError('notfront') and presses nothing when the app is unknown or does not come forward within two seconds,
 * MacError('accessibility' | 'automation') when macOS blocks it.
 */
export async function pasteInto(desk, bundleId) {
  if (!/^[\w.-]+$/.test(bundleId || '')) throw new MacError('notfront', 'Could not tell which app to paste into.');
  const script = [
    `tell application id "${bundleId}" to activate`,
    'set f to ""',
    'repeat 20 times',
    'delay 0.1',
    'tell application "System Events" to set f to bundle identifier of first application process whose frontmost is true',
    `if f is "${bundleId}" then exit repeat`,
    'end repeat',
    `if f is not "${bundleId}" then error "NOTFRONT"`,
    'tell application "System Events" to key code 9 using command down', // key code 9 is V on every keyboard layout
  ];
  const r = await run(desk, 'osascript', script.flatMap((line) => ['-e', line]));
  if (r.code === 0) return;
  throw /NOTFRONT/.test(r.err) ? new MacError('notfront', 'The app you came from did not come forward.') : macError(r.err);
}

/** Opens the macOS settings pane where the person allows key presses. */
export const openAccessibility = (desk) => run(desk, 'open', ['x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility']);

/** Whole-file write that never leaves half a file behind. */
export async function writeAtomic(desk, path, data) {
  const tmp = `${path}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await desk.d.fs.writeFile(tmp, data, typeof data === 'string' ? 'utf8' : undefined);
  await desk.d.fs.rename(tmp, path);
}

/**
 * One JSON file with one writer. load() returns parse(data) and parse(undefined) when the file is absent.
 * An unreadable file is moved aside, never overwritten. save() calls made while one is running collapse into the last.
 */
export function jsonFile(desk, path, parse) {
  const dir = path.slice(0, path.lastIndexOf('/'));
  let next = null, running = null;
  const drain = async () => {
    while (next) { const s = next; next = null; await writeAtomic(desk, path, JSON.stringify(s.value)); }
  };
  return {
    async load() {
      await desk.d.fs.mkdir(dir, { recursive: true });
      let text;
      try { text = await desk.d.fs.readFile(path, 'utf8'); }
      catch (e) { if (e.message.startsWith('ENOENT')) return parse(undefined); throw e; }
      try { return parse(JSON.parse(text)); }
      catch { await desk.d.fs.rename(path, `${path}.broken-${Date.now()}`); return parse(undefined); }
    },
    save(value) {
      next = { value };
      return (running ??= drain().finally(() => { running = null; }));
    },
  };
}

// ---------- page pieces ----------

/** el('button.ct-btn', {onclick, 'aria-label':'x'}, 'text', child) ; strings are always text, never markup. */
export function el(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') || k in n && !k.includes('-') && k !== 'list' && k !== 'style') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}

let toastBox;
/** toast('Deleted', {label:'Undo', run}) */
export function toast(text, action, ms = 5000) {
  toastBox ??= document.body.appendChild(el('div.k-toasts', { role: 'status', 'aria-live': 'polite' }));
  const t = el('div.k-toast', {}, el('span', {}, text),
    action && el('button.k-link', { type: 'button', onclick: () => { t.remove(); action.run(); } }, action.label));
  toastBox.append(t);
  while (toastBox.children.length > 3) toastBox.firstChild.remove();
  setTimeout(() => t.remove(), ms);
}

export function setTheme(name) {
  const t = THEMES.includes(name) ? name : 'midnight';
  document.body.dataset.theme = t;
  document.documentElement.style.background = getComputedStyle(document.body).getPropertyValue('--bg');
  try { localStorage.setItem('theme', t); } catch { /* kept for this visit only */ }
  return t;
}
export const savedTheme = () => { try { return localStorage.getItem('theme') || 'midnight'; } catch { return 'midnight'; } };

/** draw(ctx, 256) paints the app icon. */
export function setIcon(desk, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  draw(c.getContext('2d'), 256);
  desk.d.app.dock.setIcon(c.toDataURL('image/png')).catch(console.error);
}

/**
 * Strip shown outside the installed app: says the content is sample data and offers Install or Open.
 * Resolves nothing; fills `box`.
 */
export async function installStrip(box, desk, name) {
  const note = el('span', {}, `Preview with sample data. ${name} works on your Mac once it is installed.`);
  box.replaceChildren(note);
  box.hidden = false;
  const state = desk.install ? await desk.install.state().catch(() => 'unavailable') : 'unavailable';
  if (state === 'unavailable') { note.append(' Open this page in the Claude app on your Mac to install it.'); return; }
  const open = state === 'installed' && desk.install.open;
  const b = el('button.ct-btn.k-sm', { type: 'button' }, open ? 'Open App' : 'Install App');
  b.onclick = async () => {
    const r = await desk.install[open ? 'open' : 'request']().catch(() => 'failed');
    if (r === 'installed') note.textContent = `${name} is installing. Open it from your apps.`;
    if (r === 'failed' || r === 'unavailable') note.textContent = 'That did not work. Try the artifact menu, then Install as app.';
  };
  box.append(b);
}

/**
 * Setup checklist. steps: [{id, title, detail, check():Promise<boolean>, label, act(log):Promise<void>, optional?}]
 * Steps run in order: a step's button is live only when every required step before it is done. Calls onDone(true|false) after each check.
 */
export function setupList(box, steps, onDone) {
  const rows = steps.map((s) => {
    const mark = el('span.k-mark', { 'aria-hidden': 'true' });
    const btn = el('button.ct-btn.ct-btn--outline.k-sm', { type: 'button' }, s.label);
    const log = el('p.ct-note.k-log', { role: 'status' });
    const row = el('li.k-step', {}, mark, el('div', {}, el('strong', {}, s.title), el('p', {}, s.detail), log), btn);
    btn.onclick = async () => {
      btn.disabled = true; log.textContent = '';
      try { await s.act((t) => { log.textContent = t; }); log.textContent = ''; }
      catch (e) { log.textContent = e.message; row.dataset.state = 'error'; }
      await refresh();
    };
    return { s, row, btn, mark };
  });
  box.replaceChildren(...rows.map((r) => r.row));
  async function refresh() {
    let open = true, all = true;
    for (const { s, row, btn } of rows) {
      const ok = open && await s.check().catch(() => false);
      row.dataset.state = ok ? 'done' : row.dataset.state === 'error' ? 'error' : 'todo';
      btn.hidden = ok; btn.disabled = !open;
      if (!ok && !s.optional) { open = false; all = false; }
    }
    onDone(all);
  }
  refresh();
  return { refresh };
}

export const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
/** '14:05' today, '24 Dec' this year, '24 Dec 2025' before. */
export function when(iso) {
  const t = new Date(iso), now = new Date();
  if (isToday(iso)) return t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(t.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}
