# My blog

This is a blog written for fun. It started as ejs + fastify, a product of me passing the time in the evenings after submitting my resignation; it is now a static [Astro](https://astro.build) site.

BTW, this site is still JS-free :).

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
- `src/pages/` — routes: `/`, `/pages/N`, `/tags/X`, `/posts/X`, `/about`, `/publications`, 404
- `src/styles/` — CSS; `public/assets/` — fonts, avatar, favicon
- `wrangler.jsonc` — Cloudflare Workers static-assets deployment
