// The /shell page: boots unkernel (Linux in WebAssembly) in this tab and attaches a terminal.
//
// Security model: everything runs in the visitor's own tab. The guest gets
//   - no network (no `net` option, no Wisp proxy): it cannot reach anything outside the tab;
//   - no persistent storage (no data disk): a reload is a fresh machine;
//   - one host command, `open`, which only renders this site's own pages or the profile's links.
// Nothing here reads commands from the URL, so a link can't make a visitor's shell run anything.

import { Terminal, type ITheme } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import {
  checkSupport,
  ConsoleRouter,
  createKernel,
  MemoryFs,
  type BootProgress,
  type FsTree,
  type HostCommandContext,
  type KernelHandle,
  type Pty,
} from 'unkernel/web';
import type { HomeData } from './home';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const darkScheme = matchMedia('(prefers-color-scheme: dark)');

// ---- ANSI ------------------------------------------------------------------------------

const sgr = (codes: string) => (s: string) => `\x1b[${codes}m${s}\x1b[0m`;
const bold = sgr('1');
const dim = sgr('2');
const red = sgr('31');
const green = sgr('32');
const orange = sgr('93');

// ---- theme: the site's palette ------------------------------------------------------------

function theme(): ITheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const base: ITheme = {
    background: v('--panel'),
    foreground: v('--fg'),
    cursor: v('--fg'),
    cursorAccent: v('--panel'),
    // Selection is the headline highlighter.
    selectionBackground: 'rgba(252, 169, 15, 0.35)',
    brightYellow: '#fca90f',
  };
  return darkScheme.matches
    ? {
        ...base,
        black: '#151513', red: '#f2867c', green: '#8ccf5f', yellow: '#f0b443',
        blue: '#7fa8e8', magenta: '#d19be0', cyan: '#6cc5cf', white: '#d8d4ca',
        brightBlack: '#77736a', brightRed: '#ff9e94', brightGreen: '#a6e07d',
        brightBlue: '#9dbdf0', brightMagenta: '#e0b3ec', brightCyan: '#8fd8e0', brightWhite: '#ffffff',
      }
    : {
        ...base,
        black: '#1c1b19', red: '#b3261e', green: '#2e7d1f', yellow: '#9a5b00',
        blue: '#2559a8', magenta: '#8e3c97', cyan: '#1d7a85', white: '#66625a',
        brightBlack: '#8f8a7f', brightRed: '#d14a3f', brightGreen: '#3f9a2c',
        brightBlue: '#3a73c9', brightMagenta: '#a752b0', brightCyan: '#2a95a2', brightWhite: '#1c1b19',
      };
}

// ---- boot status lines (the loading animation) ----------------------------------------------

const SPINNER = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const LABEL = 9;

/** One status line at a time, redrawn in place: spinner, label, detail (a progress bar, ...). */
class Status {
  #label = '';
  #detail = '';
  #frame = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  constructor(private term: Terminal) {}

  get active() {
    return this.#label !== '';
  }

  start(label: string, detail = '') {
    this.done();
    this.#label = label;
    this.#detail = detail;
    this.#draw(orange(reducedMotion ? '…' : SPINNER[0]));
    if (!reducedMotion) {
      this.#timer = setInterval(() => this.#draw(orange(SPINNER[++this.#frame % SPINNER.length])), 80);
    }
  }

  update(detail: string) {
    this.#detail = detail;
    if (this.active && reducedMotion) this.#draw(orange('…'));
  }

  done(detail?: string) {
    this.#end(green('✓'), detail);
  }

  fail(detail?: string) {
    this.#end(red('✗'), detail);
  }

  /** A finished line on its own. */
  line(label: string, detail: string) {
    this.done();
    this.term.write(`  ${green('✓')} ${label.padEnd(LABEL)} ${detail}\r\n`);
  }

  #end(mark: string, detail?: string) {
    if (!this.active) return;
    clearInterval(this.#timer);
    this.#draw(mark, detail);
    this.term.write('\r\n');
    this.#label = '';
  }

  #draw(mark: string, detail = this.#detail) {
    this.term.write(`\r\x1b[2K  ${mark} ${this.#label.padEnd(LABEL)} ${detail}`);
  }
}

const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

function progressBar(loaded: number, total: number, width: number) {
  if (!total) return `${mb(loaded)} MB`;
  const filled = Math.round((Math.min(loaded, total) / total) * width);
  return `${orange('━'.repeat(filled))}${dim('─'.repeat(width - filled))}  ${mb(loaded)} / ${mb(total)} MB`;
}

// ---- `open`: render a file as the site's page ------------------------------------------------

/** `arg` (relative to `cwd`, or ~/..., or absolute) as a path relative to `home`, or null if outside. */
function relativeToHome(arg: string, cwd: string, home: string): string | null {
  const path = arg.startsWith('~') ? home + arg.slice(1) : arg.startsWith('/') ? arg : `${cwd}/${arg}`;
  const parts: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  const abs = '/' + parts.join('/');
  if (abs === home) return '';
  return abs.startsWith(home + '/') ? abs.slice(home.length + 1) : null;
}

/** History entry of a page shown in place; the shell's own entry is `{ shell: true }`. */
interface PageState {
  page: string;
  /** Page entries between this one and the shell's entry, so "back to the shell" is one history.go(). */
  depth: number;
}

/**
 * Shows the site's pages in place of the terminal, as full pages: fetched (same origin), swapped
 * into this document, with the page's real URL in a history entry. The kernel keeps running
 * underneath, so Back, Esc or the "back to the shell" button return to the session as it was
 * (cwd, history, screen). Same-origin links on a shown page are shown the same way; external links
 * open in a new tab. A page that can't be shown here is navigated to normally.
 */
class Pages {
  #view: HTMLElement;
  #shellPath = location.pathname;
  #shellClass = document.body.className;
  #shellTitle = document.title;
  #shellLang = document.documentElement.lang;
  /** Path shown, or null for the shell. */
  #current: string | null = null;
  #docs = new Map<string, Document>();
  #scroll = new Map<string | null, number>();
  #inlineStyles = new Set([...document.querySelectorAll('head style')].map((s) => s.textContent));
  #token = 0;

  constructor(private onShell: () => void) {
    this.#view = document.querySelector('.page-view')!;
    history.scrollRestoration = 'manual';
    history.replaceState({ shell: true }, '');
    addEventListener('popstate', () => {
      const state = history.state as Partial<PageState> | null;
      if (state?.page) void this.#show(state.page, false);
      else if (location.pathname === this.#shellPath) void this.#showShell();
    });
    document.querySelector('.shell-back')!.addEventListener('click', () => this.back());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.#current !== null) this.back();
    });
    document.addEventListener('click', (e) => this.#onClick(e));
  }

  /** Show `path` (a page of this site) in place of the terminal. */
  open(path: string) {
    void this.#show(path, true);
  }

  /** Back to the terminal, dropping the page entries in between. */
  back() {
    const depth = (history.state as Partial<PageState> | null)?.depth;
    if (depth) history.go(-depth);
    else void this.#showShell();
  }

  #onClick(e: MouseEvent) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest('a');
    if (!a || a.target || a.hasAttribute('download') || !/^https?:$/.test(a.protocol)) return;
    if (a.origin !== location.origin) return;
    e.preventDefault();
    if (a.pathname === this.#shellPath) return this.back();
    if (a.pathname === location.pathname && a.hash) {
      // In-page anchor (a post's table of contents): scroll without a new history entry.
      document.getElementById(decodeURIComponent(a.hash.slice(1)))?.scrollIntoView();
      history.replaceState(history.state, '', a.hash);
      return;
    }
    this.open(a.pathname + a.search + a.hash);
  }

  async #show(path: string, push: boolean) {
    const token = ++this.#token;
    const [pathname, hash = ''] = path.split('#');
    let doc: Document;
    try {
      doc = await this.#load(pathname);
      await this.#adoptStyles(doc);
    } catch {
      location.assign(path);
      return;
    }
    if (token !== this.#token) return;
    if (push) {
      const depth = ((history.state as Partial<PageState> | null)?.depth ?? 0) + 1;
      history.pushState({ page: path, depth } satisfies PageState, '', path);
    }
    await this.#swap(() => {
      const body = document.importNode(doc.body, true);
      body.querySelectorAll('script').forEach((s) => s.remove());
      for (const a of body.querySelectorAll<HTMLAnchorElement>('a[href]')) {
        if (/^https?:$/.test(a.protocol) && a.origin !== location.origin) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
      }
      this.#view.replaceChildren(...body.childNodes);
      document.body.className = doc.body.className;
      document.body.dataset.view = 'page';
      document.title = doc.title;
      document.documentElement.lang = doc.documentElement.lang || 'en';
      this.#current = path;
      const target = hash && document.getElementById(decodeURIComponent(hash));
      if (target) target.scrollIntoView();
      else scrollTo(0, push ? 0 : (this.#scroll.get(path) ?? 0));
    });
  }

  async #showShell() {
    if (this.#current === null) return;
    ++this.#token;
    await this.#swap(() => {
      this.#view.replaceChildren();
      document.body.className = this.#shellClass;
      delete document.body.dataset.view;
      document.title = this.#shellTitle;
      document.documentElement.lang = this.#shellLang;
      this.#current = null;
      scrollTo(0, this.#scroll.get(null) ?? 0);
    });
    this.onShell();
  }

  async #load(pathname: string): Promise<Document> {
    const cached = this.#docs.get(pathname);
    if (cached) return cached;
    const res = await fetch(pathname, { headers: { accept: 'text/html' } });
    if (!res.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${pathname}: not a page`);
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    if (res.ok) this.#docs.set(pathname, doc);
    return doc;
  }

  /** Adds the page's stylesheets this document doesn't have yet, and waits (briefly) for them. */
  async #adoptStyles(doc: Document) {
    const loads: Promise<unknown>[] = [];
    for (const el of doc.head.querySelectorAll('link[rel="stylesheet"], style')) {
      if (el instanceof HTMLLinkElement) {
        if (document.head.querySelector(`link[rel="stylesheet"][href="${CSS.escape(el.getAttribute('href') ?? '')}"]`)) continue;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = el.getAttribute('href') ?? '';
        loads.push(new Promise<void>((resolve) => (link.onload = link.onerror = () => resolve())));
        document.head.append(link);
      } else if (!this.#inlineStyles.has(el.textContent)) {
        this.#inlineStyles.add(el.textContent);
        document.head.append(document.importNode(el, true));
      }
    }
    await Promise.race([Promise.all(loads), new Promise((resolve) => setTimeout(resolve, 3000))]);
  }

  /** Runs a view swap, cross-faded where supported, after noting where the old view was scrolled. */
  async #swap(update: () => void) {
    this.#scroll.set(this.#current, scrollY);
    if (reducedMotion || !('startViewTransition' in document)) return update();
    await document.startViewTransition(update).updateCallbackDone;
  }
}

function openCommand(home: HomeData, pages: Pages) {
  return (c: HostCommandContext): string => {
    if (c.args.length > 1) throw new Error('usage: open <file|dir>');
    const arg = c.args[0] ?? '.';
    if (/^[a-z][a-z\d+.-]*:/i.test(arg)) {
      if (!home.external.includes(arg)) throw new Error("only this site's pages and the links in ~/bio can be opened");
      // With noopener, window.open() returns null even on success, so a blocked pop-up can't be
      // told apart: always print the link too (OSC 8, clickable).
      window.open(arg, '_blank', 'noopener,noreferrer');
      return `opening \x1b]8;;${arg}\x1b\\${arg}\x1b]8;;\x1b\\\n`;
    }
    const rel = relativeToHome(arg, c.cwd, home.home);
    if (rel === null || !Object.hasOwn(home.routes, rel)) {
      throw new Error(`${arg}: nothing to render (try: open publications, open posts/<file>.md)`);
    }
    pages.open(home.routes[rel]);
    return '';
  };
}

// ---- boot ------------------------------------------------------------------------------------

export async function boot(root: HTMLElement) {
  const mount = root.querySelector<HTMLElement>('.shell-term')!;
  const narrow = matchMedia('(max-width: 40rem)').matches;
  const term = new Terminal({
    fontFamily: "ui-monospace, 'SF Mono', 'Cascadia Code', 'JetBrains Mono', Menlo, Consolas, 'Liberation Mono', monospace",
    fontSize: narrow ? 12 : 14,
    lineHeight: 1.2,
    cursorBlink: !reducedMotion,
    // Bold stays bold, not "bright": keeps black-on-orange (the name highlight) black.
    drawBoldTextInBrightColors: false,
    scrollback: 5000,
    theme: theme(),
    linkHandler: {
      allowNonHttpProtocols: true,
      activate: (_event, uri) => {
        if (/^(https?|mailto):/i.test(uri)) window.open(uri, '_blank', 'noopener,noreferrer');
      },
    },
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  root.dataset.state = 'ready';
  term.open(mount);
  // xterm's hidden input textarea follows the cursor, so browser writing aids anchored to the
  // focused field (Edge's inline Compose badge, text prediction, autofill) land on the cursor.
  term.textarea?.setAttribute('writingsuggestions', 'false');
  term.textarea?.setAttribute('autocomplete', 'off');
  // The terminal sits inset in the panel: a click anywhere on it (padding included) should focus it.
  root.addEventListener('click', () => term.focus());
  fit.fit();
  // Not while a page is shown instead (display: none): a zero-size fit would reflow the screen.
  new ResizeObserver(() => mount.clientWidth && fit.fit()).observe(mount);
  darkScheme.addEventListener('change', () => (term.options.theme = theme()));
  term.focus();

  const status = new Status(term);
  const version = root.dataset.version ?? '';
  term.write(`\r\n  ${bold('shield-battery')} ${dim('· booting Linux in your browser')}\r\n\r\n`);
  status.line('runtime', `xterm.js · unkernel ${dim(version)}`);

  let vm: KernelHandle;
  let home: HomeData;
  let showKernelLog = true;
  try {
    status.start('check', 'WebAssembly JSPI');
    const support = await checkSupport();
    if (!support.ok) {
      status.fail(support.problems.join('; '));
      term.write(`\r\n  This browser can't run the shell (needs Chrome/Edge 137+, Firefox 153+ or Safari 27+).\r\n`);
      root.dataset.state = 'unsupported';
      return;
    }
    status.done('ok');

    status.start('home', `/home/${'…'}`);
    home = (await (await fetch('/shell/home.json')).json()) as HomeData;
    status.done(home.home);

    const pages = new Pages(() => term.focus());
    const barWidth = Math.max(10, Math.min(28, term.cols - 40));
    let downloading = false;
    let downloaded = false;
    let compiling = false;
    let compiledMs: number | undefined;
    const router = new ConsoleRouter({
      onKernelLine: (line) => {
        if (!showKernelLog) return;
        const max = term.cols - 4;
        term.write(`     ${dim(line.length > max ? line.slice(0, max - 1) + '…' : line)}\r\n`);
      },
    });

    vm = await createKernel({
      kernel: root.dataset.kernel || undefined,
      kernelFetch: { cache: 'default' },
      memoryMiB: 256,
      consoleSize: { cols: term.cols, rows: term.rows },
      mounts: { [home.home]: { fs: new MemoryFs(home.tree as FsTree) } },
      commands: { open: openCommand(home, pages) },
      onOutput: (bytes) => router.write(bytes),
      log: (msg) => console.debug(msg),
      // The kernel compiles while it downloads ('compile' can come before the first 'download'),
      // so the download line owns the screen until it is done, then the compile line takes over.
      onProgress: (p: BootProgress) => {
        const compileLine = () => {
          if (compiledMs !== undefined) status.line('compile', `${(compiledMs / 1000).toFixed(1)} s`);
          else if (compiling) status.start('compile', 'WebAssembly');
        };
        switch (p.stage) {
          case 'download':
            if (p.done) {
              if (downloading) status.done(`${mb(p.loaded)} MB`);
              else status.line('kernel', `${mb(p.loaded)} MB`);
              downloading = false;
              downloaded = true;
              compileLine();
            } else if (!downloading) {
              downloading = true;
              status.start('kernel', progressBar(p.loaded, p.total, barWidth));
            } else status.update(progressBar(p.loaded, p.total, barWidth));
            break;
          case 'compile':
            compiling = true;
            if (downloaded) compileLine();
            break;
          case 'compiled':
            compiling = false;
            if (!downloaded) compiledMs = p.ms; // shown once the download line is done
            else if (status.active) status.done(`${(p.ms / 1000).toFixed(1)} s`);
            else status.line('compile', `${(p.ms / 1000).toFixed(1)} s`);
            break;
          case 'memory':
            status.line('memory', `${p.mib} MiB`);
            break;
          case 'start':
            status.line('boot', dim(p.cmdline));
            break;
        }
      },
    });
  } catch (err) {
    status.fail(red(err instanceof Error ? err.message : String(err)));
    term.write(`\r\n  Boot failed. Reload to try again, or read the plain pages linked below.\r\n`);
    root.dataset.state = 'error';
    return;
  }

  let alive = true;
  vm.exited.then((r) => {
    alive = false;
    delete root.dataset.live;
    term.write(`\r\n${red(`[kernel exited: ${r.kind ?? ''} ${r.code ?? ''}]`)} reload the page to boot again\r\n`);
  });

  // The base system boots as root with only a console shell: add the visitor's user and name the host.
  const { user, host } = home;
  try {
    const setup = await vm.exec('/bin/sh', ['-c', [
      `grep -q '^${user}:' /etc/passwd || echo '${user}:x:1000:1000::${home.home}:/bin/sh' >> /etc/passwd`,
      `grep -q '^${user}:' /etc/group || echo '${user}:x:1000:' >> /etc/group`,
      `echo ${host} > /etc/hostname`,
      `hostname ${host}`,
    ].join('\n')], { user: 'root', timeout: 120_000 });
    if (setup.exitCode !== 0) throw new Error(setup.stderr.trim() || `setup exited ${setup.exitCode}`);
  } catch (err) {
    showKernelLog = false;
    status.fail(red(err instanceof Error ? err.message : String(err)));
    root.dataset.state = 'error';
    return;
  }
  showKernelLog = false;
  status.line('login', `${user}@${host}`);
  if (!reducedMotion) await new Promise((r) => setTimeout(r, 450));
  term.reset();
  // Keys reach a shell from here on: shell.css shows the focus ring / "click here to type" hint.
  if (alive) root.dataset.live = '';

  // ---- the visitor's session --------------------------------------------------------------
  let pty: Pty | null = null;
  let onKey: (() => void) | null = null;
  term.onData((data) => {
    if (pty) void pty.write(data);
    else if (onKey) {
      const resume = onKey;
      onKey = null;
      resume();
    }
  });
  term.onResize(({ cols, rows }) => pty?.resize(cols, rows));

  while (alive) {
    try {
      pty = await vm.spawn('/bin/sh', ['-i'], {
        user,
        cwd: home.home,
        env: { ENV: `${home.home}/.shrc`, LANG: 'C.UTF-8' },
        cols: term.cols,
        rows: term.rows,
        term: 'xterm-256color',
        timeout: 60_000,
      });
      const reader = pty.output.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        term.write(value);
      }
      await pty.ended.catch(() => undefined);
    } catch (err) {
      term.write(`\r\n${red(err instanceof Error ? err.message : String(err))}\r\n`);
    }
    pty = null;
    if (!alive) break;
    term.write(`\r\n${dim('[session ended. Press any key for a new one]')}\r\n`);
    await new Promise<void>((resolve) => (onKey = resolve));
    term.write('\r\n');
  }
}
