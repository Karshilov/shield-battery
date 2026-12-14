// The unkernel kernel file the /shell page boots, served gzipped from our own origin.
//
// The npm package ships `unkernel.wasm` (13 MB). At build time we gzip it (~5 MB on the wire,
// independent of whether the CDN compresses wasm) into a versioned, immutable URL; the SDK's
// loader recognises gzip by its magic bytes and decompresses it.

import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

const require = createRequire(import.meta.url);

export const unkernelVersion = require('unkernel/package.json').version;
export const kernelUrl = `/shell/unkernel-${unkernelVersion}.wasm.gz`;

/** Astro integration: write the gzipped kernel into the build output. */
export function unkernelKernel() {
  return {
    name: 'unkernel-kernel',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const out = new URL(kernelUrl.slice(1), dir);
        await mkdir(new URL('./', out), { recursive: true });
        await pipeline(
          createReadStream(require.resolve('unkernel/unkernel.wasm')),
          createGzip({ level: 9 }),
          createWriteStream(out),
        );
        logger.info(`${kernelUrl} (${((await stat(out)).size / 1e6).toFixed(1)} MB)`);

        // Vite also emits the package's own wasm files (the bundled-kernel default URL, and the
        // GL/Vulkan renderers we never enable). The page always passes `kernel`, so they are
        // never fetched: drop them to keep ~15 MB of dead files out of the deployment.
        const assets = new URL('_astro/', dir);
        for (const name of await readdir(assets)) {
          if (/^(unkernel|virgl|kwvk-naga)[.-].*\.wasm$/.test(name)) {
            await rm(new URL(name, assets));
            logger.info(`removed unused _astro/${name}`);
          }
        }
      },
    },
  };
}
