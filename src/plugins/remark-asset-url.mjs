import { visit } from 'unist-util-visit';
import { assetUrl } from '../site.config.mjs';

/**
 * Point relative image paths in posts (`![](foo.jpg)`) at the asset host,
 * the same way the old marked renderer prefixed CF_DOMAIN.
 * Runs before Astro's image collection, so these are never treated as local imports.
 *
 * `base` is passed explicitly from astro.config so it is part of the config Astro
 * hashes for its content cache; reading the env var here would leave stale URLs
 * in cached posts after CF_DOMAIN changes.
 */
export default function remarkAssetUrl({ base } = {}) {
  return (tree) => {
    visit(tree, 'image', (node) => {
      node.url = assetUrl(node.url, base);
    });
  };
}
