import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

/** All posts, newest first. */
export async function getSortedPosts(): Promise<Post[]> {
  const posts = await getCollection('posts');
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const postHref = (post: Post) => `/posts/${encodeURI(post.id)}`;

/**
 * Front-matter dates have no zone (`2024-01-04 21:20:15`), so they are parsed as UTC.
 * Formatting in UTC shows exactly the wall-clock time that was written.
 */
const TIME_ZONE = 'UTC';

/** `2024-09-23` */
export const formatDate = (time: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: TIME_ZONE,
  }).format(time);

/** Full timestamp, used as a tooltip. */
export const formatPublishTime = (time: Date) =>
  new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(time);

/** Rough language guess so CJK posts get `lang="zh-CN"` (picks Chinese glyph forms and fonts). */
export const postLang = (post: Post) =>
  /[㐀-鿿]/.test(post.data.title + post.data.description) ? 'zh-CN' : 'en';
