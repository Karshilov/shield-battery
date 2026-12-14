import { site } from '../site.config.mjs';

/** A run of text, optionally a link. Paragraphs are arrays of these. */
export type Segment = string | { text: string; href: string };

export const role = 'Ph.D. Candidate · Temple University';
export const focus = 'HPC · lossy compression for scientific data';

/** Rendered on the homepage and as `~/bio` in the shell. */
export const bio: Segment[][] = [
  [
    `${site.fullName} is a Ph.D. candidate at Temple University, advised by `,
    { text: 'Dr. Sian Jin', href: 'https://www.sianjin.com/' },
    ', and expects to graduate in Spring 2028. His research focuses on high-performance computing, with a particular interest in lossy compression for scientific data. His work has appeared at leading conferences, including HPDC, ICS, VLDB, and SC.',
  ],
  [
    'He is also a long-term visiting student at Argonne National Laboratory, working on compression and scheduling under the supervision of ',
    { text: 'Dr. Robert Underwood', href: 'https://www.anl.gov/profile/robert-underwood' },
    '.',
  ],
];

export const links = [
  { label: 'GitHub', href: 'https://github.com/Karshilov' },
  { label: 'Email', href: 'mailto:youyuan.liu@temple.edu' },
  { label: 'Google Scholar', href: 'https://scholar.google.com/citations?user=wJ8qrbwAAAAJ&hl=en' },
  { label: 'ORCID', href: 'https://orcid.org/0009-0002-6353-3659' },
];

export const scholarUrl = links.find((l) => l.label === 'Google Scholar')!.href;

export const service = [
  {
    role: 'Reviewer',
    items: [
      'Journal of Parallel and Distributed Computing (JPDC)',
      'IEEE Transactions on Parallel and Distributed Systems (TPDS)',
    ],
  },
];

/** Every external URL in the profile: the only external targets the shell's `open` accepts. */
export const externalLinks = [
  ...links.map((l) => l.href),
  ...bio.flat().flatMap((s) => (typeof s === 'string' ? [] : [s.href])),
];
