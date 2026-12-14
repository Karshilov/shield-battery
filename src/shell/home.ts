// Build-time: the shell's home directory (/home/youyuan.liu) as a file tree, plus the
// map from its paths to the site's pages that the `open` command renders.

import { readFile } from 'node:fs/promises';
import { getSortedPosts, postHref } from '../lib/posts';
import { firstAuthorCount, isSelf, publications, publicationsByYear } from '../data/publications';
import { bio, externalLinks, focus, links, role, service, type Segment } from '../data/profile';
import { site } from '../site.config.mjs';

export const USER = 'youyuan.liu';
export const HOST = 'shield-battery';
export const HOME = `/home/${USER}`;

type Tree = { [name: string]: string | Tree };

export interface HomeData {
  user: string;
  host: string;
  home: string;
  tree: Tree;
  /** Paths relative to HOME ('' is HOME itself) → site URL. */
  routes: Record<string, string>;
  /** External URLs `open` may open (everything else is refused). */
  external: string[];
}

// ---- terminal text helpers -------------------------------------------------

const sgr = (codes: string) => (s: string) => `\x1b[${codes}m${s}\x1b[0m`;
const bold = sgr('1');
const dim = sgr('2');
const dirColor = sgr('1;34');
const awardColor = sgr('1;33');
const selfStyle = sgr('1;4');
/** Black on bright yellow (themed orange): the headline bar, terminal edition. */
const highlight = sgr('1;30;103');
/** OSC 8 hyperlink: clickable in the page's terminal. */
const link = (text: string, url: string) => `\x1b]8;;${url}\x1b\\${text}\x1b]8;;\x1b\\`;

const visibleLength = (s: string) =>
  s.replace(/\x1b\]8;;.*?\x1b\\/g, '').replace(/\x1b\[[0-9;]*m/g, '').length;

/** Word-wrap to `width` visible columns (ANSI codes and hyperlinks take none). */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && visibleLength(line) + 1 + visibleLength(word) > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Wrap `text` into a column: the first line after `first`, the rest after `rest` (same width). */
const hang = (first: string, rest: string, text: string, width: number) =>
  wrap(text, width)
    .map((l, i) => (i === 0 ? first : rest) + l)
    .join('\n');

const WIDTH = 76;
const KEY = 11;
const pad = (s: string, n: number) => s + ' '.repeat(Math.max(1, n - visibleLength(s)));

const plainSegments = (para: Segment[]) =>
  para.map((s) => (typeof s === 'string' ? s : link(s.text, s.href))).join('');

// ---- files -------------------------------------------------------------------

/** The welcome screen. Kept within ~44 columns so it fits a phone-width terminal. */
function indexFile(postCount: number): string {
  return [
    '',
    `  ${highlight(` ${site.fullName} `)}`,
    `  ${role}`,
    `  ${dim(focus)}`,
    '',
    `  ${pad(bold('bio'), 15)}${dim('who I am, links')}`,
    `  ${pad(bold('publications'), 15)}${dim(`${publications.length} papers, ${firstAuthorCount} first-author`)}`,
    `  ${pad(dirColor('posts/'), 15)}${dim(`${postCount} posts (markdown)`)}`,
    '',
    `  Try ${bold('cat bio')}, ${bold('ls posts')}, ${bold('open publications')},`,
    `  or ${bold('help')}.`,
    '',
    '',
  ].join('\n');
}

function bioFile(): string {
  const out = [`${highlight(` ${site.fullName} `)}  ${role}`, '', ...bio.flatMap((p) => [...wrap(plainSegments(p), WIDTH), ''])];
  out.push(bold('Links'));
  for (const l of links) out.push(`  ${pad(l.label, 16)}${link(l.href.replace(/^mailto:/, ''), l.href)}`);
  out.push('', bold('Academic Service'));
  for (const s of service) {
    s.items.forEach((item, i) => out.push(`  ${pad(i === 0 ? s.role : '', 16)}${item}`));
  }
  return out.join('\n') + '\n';
}

function publicationsFile(): string {
  const indent = ' '.repeat(KEY);
  const out = [
    `${bold('Publications')}  ${dim(`${publications.length} papers · ${firstAuthorCount} first-author`)}`,
    dim(`Rendered: open publications · Scholar: ${links.find((l) => l.label === 'Google Scholar')!.href}`),
  ];
  for (const [year, pubs] of publicationsByYear) {
    out.push('', bold(`${year} ${'─'.repeat(WIDTH - 5)}`));
    for (const p of pubs) {
      // A no-break space keeps the underlined name on one line (a wrap would underline the indent).
      const authors =
        p.authors.map((a) => (isSelf(a) ? selfStyle(a.replaceAll(' ', ' ')) : a)).join(', ') +
        (p.etAl ? ', et al.' : '');
      const venue = [p.venue, p.kind && p.kind[0].toUpperCase() + p.kind.slice(1)].filter(Boolean).join(' · ');
      out.push(
        hang(pad(dim(p.tag), KEY), indent, bold(p.title), WIDTH - KEY),
        hang(indent, indent, authors, WIDTH - KEY),
        indent + dim(venue) + (p.award ? `  ${awardColor(`★ ${p.award}`)}` : ''),
        '',
      );
    }
  }
  return out.join('\n');
}

/** Read by every interactive sh through $ENV (set by the page when it spawns the shell). */
function shrc(): string {
  return `# ~/.shrc: read by interactive shells through $ENV
E=$(printf '\\033')
PS1="\\[$E[1;32m\\]\\u@\\h\\[$E[0m\\]:\\[$E[1;34m\\]\\w\\[$E[0m\\]\\$ "
unset E
ls --color=auto / >/dev/null 2>&1 && alias ls='ls --color=auto'
alias ll='ls -l'

help() {
  cat <<'EOF'
A real Linux kernel (unkernel) running in your browser, with no network.
Home is ~ (/home/${USER}); nothing you change here outlives the tab.

  ls, cd, cat, grep, ...       the usual busybox tools
  open <file|dir>              render it as a page: open posts/<file>.md,
                               open publications, open posts, open bio
  cat index                    the welcome screen again
  exit                         end this session (a new one starts)
EOF
}

if [ -z "$SB_WELCOMED" ]; then
  export SB_WELCOMED=1
  cat ~/index
fi
`;
}

export async function buildHome(): Promise<HomeData> {
  const posts = await getSortedPosts();
  const postFiles: Tree = {};
  const routes: Record<string, string> = {
    '': '/',
    index: '/',
    bio: '/',
    publications: '/publications',
    posts: '/posts',
  };
  for (const post of posts) {
    const name = `${post.id}.md`;
    postFiles[name] = post.filePath ? await readFile(post.filePath, 'utf8') : post.body ?? '';
    routes[`posts/${name}`] = postHref(post);
  }
  return {
    user: USER,
    host: HOST,
    home: HOME,
    tree: {
      index: indexFile(posts.length),
      bio: bioFile(),
      publications: publicationsFile(),
      posts: postFiles,
      '.shrc': shrc(),
    },
    routes,
    external: externalLinks,
  };
}
