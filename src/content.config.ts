import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({
    pattern: '*.md',
    base: './src/posts',
    // Keep the file name verbatim (case, CJK, underscores) so post URLs don't change.
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string().default(''),
    // An empty `tags:\n-` list parses as [null]; drop those instead of failing the build.
    tags: z
      .array(z.string().nullish())
      .nullish()
      .transform((tags) => (tags ?? []).filter((t): t is string => !!t)),
    banner: z.string().optional(),
  }),
});

export const collections = { posts };
