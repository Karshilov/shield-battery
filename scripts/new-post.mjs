// Usage: pnpm new-post My Post Title
import { existsSync, writeFileSync } from 'node:fs';

const title = process.argv.slice(2).join(' ').trim();
if (!title) {
  console.error('Usage: pnpm new-post <title>');
  process.exit(1);
}

// The file name becomes the URL slug; drop characters that are invalid in Windows file names.
const fileName = `${title.replace(/[<>:"/\\|?*]/g, '').trim().replace(/\s+/g, '_')}.md`;
const file = new URL(`../src/posts/${fileName}`, import.meta.url);
if (existsSync(file)) {
  console.error(`Already exists: src/posts/${fileName}`);
  process.exit(1);
}

const date = new Date().toISOString().replace('T', ' ').replace(/\..+/, '');
writeFileSync(
  file,
  `---
title: ${JSON.stringify(title)}
date: ${date}
description: ''
tags: []
---

`,
);
console.log(`New post created: src/posts/${fileName}`);
