# My blog

This is a blog written for fun. It started as ejs + fastify, a product of me passing the time in the evenings after submitting my resignation; it is now a static [Astro](https://astro.build) site and personal homepage.

BTW, this site is still JS-free :) except `/shell`, which you have to ask for.

## Usage

Requires Node ≥ 22.23.4 (`.node-version` pins 24 for fnm) and pnpm (via corepack).

```sh
corepack pnpm install
pnpm dev                     # local dev server
pnpm build                   # static output in dist/
pnpm preview                 # serve dist/
pnpm new-post My Post Title  # scaffold src/posts/My_Post_Title.md
```

Optional settings (`FULL_NAME`, `FIRST_NAME`, `CF_DOMAIN`) go in `.env`; see `.example.env`.

## Layout

- `src/posts/*.md` — posts; the file name is the URL slug (`/posts/<file name>`)
- `src/pages/` — routes: `/` (homepage: bio, selected publications, service), `/posts`, `/posts/X`, `/tags/X`, `/publications`, `/shell`, 404
- `src/data/` — bio, links, academic service, publications (`selected: true` puts a paper on the homepage)
- `src/styles/` — CSS; `public/assets/` — headline font, favicon
- `public/_redirects` — old URLs (`/about`, `/pages/N`); `public/_headers` — caching, no framing, CORP on the kernel
- `wrangler.jsonc` — Cloudflare Workers static-assets deployment

## The shell (`/shell`)

A real Linux kernel ([unkernel](https://github.com/pithings/unkernel), Linux compiled to WebAssembly) boots in the visitor's tab, with a busybox shell as `youyuan.liu@shield-battery`. The only page with JavaScript; nothing loads until someone opens it.

- `src/shell/home.ts` — builds `/home/youyuan.liu` (index, bio, publications, posts/*.md, .shrc) from the same data as the pages; served as `/shell/home.json`
- `src/shell/client.ts` — terminal (xterm.js), boot animation, the `open` host command (shows a file's page in place of the terminal, with its real URL; the kernel keeps running, so Back/Esc return to the same session)
- `src/shell/kernel.mjs` — build step that writes the gzipped kernel to `/shell/unkernel-<version>.wasm.gz` (~5 MB)

Security: the guest has no network (no `net`, no Wisp proxy) and no persistent disk; its only host command, `open`, renders this site's pages or the profile's own links; nothing runs from the URL. Compute happens in the visitor's browser, never on the server.

`unkernel` changes ABI often: it is pinned to an exact version. Upgrade deliberately and re-test `/shell`.
