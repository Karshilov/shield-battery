// Site-wide settings. Read at build time only; nothing here ships to the browser.
// Values can be overridden through environment variables or a local `.env` file.

try {
  process.loadEnvFile();
} catch {
  // no .env file — fall back to process env / defaults
}

const env = process.env;

export const site = {
  fullName: env.FULL_NAME || 'Youyuan Liu',
  firstName: env.FIRST_NAME || 'Youyuan',
  /**
   * Base URL for images referenced by relative path (e.g. `![](foo.jpg)` in posts).
   * Default: the CloudFront distribution in front of the S3 bucket the old site used.
   */
  assetBase: env.CF_DOMAIN ?? 'https://d3mlyq3uvnpo4w.cloudfront.net/',
};

/** Resolve a relative asset path against `site.assetBase`; absolute URLs pass through. */
export function assetUrl(path, base = site.assetBase) {
  if (/^([a-z][a-z\d+.-]*:|\/|#)/i.test(path)) return path;
  const prefix = base ? base.replace(/\/?$/, '/') : '/';
  return prefix + path.replace(/^\.\//, '');
}

export const POSTS_PER_PAGE = 7;
