// @ts-check
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import remarkAssetUrl from './src/plugins/remark-asset-url.mjs';
import remarkDisplayMath from './src/plugins/remark-display-math.mjs';
import { site } from './src/site.config.mjs';
import { unkernelKernel } from './src/shell/kernel.mjs';

export default defineConfig({
  site: 'https://shield-battery.com',
  // Writes the gzipped kernel for /shell into the build output.
  integrations: [unkernelKernel()],
  // The unkernel SDK chunk (~1.4 MB, ~420 KB gzipped) loads only on /shell, after the visitor opens it.
  vite: { build: { chunkSizeWarningLimit: 1600 } },
  // Emit `posts/foo.html` rather than `posts/foo/index.html`, so the old
  // extension-less, no-trailing-slash URLs keep working unchanged.
  build: { format: 'file' },
  trailingSlash: 'never',
  // Astro 7 defaults to JSX whitespace rules, which drop the space in
  // `advised by\n<a>…` and similar hand-written HTML. `true` compresses losslessly.
  compressHTML: true,

  markdown: {
    // highlight.js (via rehype-highlight) instead of Shiki, to keep the existing One Light theme.
    syntaxHighlight: false,
    // The remark/rehype pipeline rather than Astro 7's default Sätteri processor,
    // so remark-math / rehype-katex / rehype-highlight can be used as-is.
    processor: unified({
      smartypants: false,
      remarkPlugins: [remarkMath, remarkDisplayMath, [remarkAssetUrl, { base: site.assetBase }]],
      rehypePlugins: [[rehypeKatex, { throwOnError: false }], rehypeHighlight],
    }),
  },
});
