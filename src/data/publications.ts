import { site } from '../site.config.mjs';

export interface Publication {
  /** Short label shown in the margin, e.g. `SC'26`. */
  tag: string;
  year: number;
  title: string;
  authors: string[];
  /** Author list is truncated; renders a trailing "et al.". */
  etAl?: boolean;
  /** Venue line, e.g. `SC 2026`. */
  venue: string;
  kind?: 'workshop' | 'poster';
  award?: string;
  /** Paper link (DOI / PDF). Makes the title clickable. */
  url?: string;
  /** Listed under "Selected Publications" on the homepage. */
  selected?: boolean;
}

/** Newest first. */
export const publications: Publication[] = [
  {
    tag: "SC'26",
    year: 2026,
    title: 'TOPIQ: Statistical Error Propagation for Quantity-of-Interest Prediction under Lossy Compression',
    authors: ['Youyuan Liu', 'Bo Jiang', 'Taolue Yang', 'Sheng Di', 'Robert Underwood', 'Sian Jin'],
    venue: 'SC 2026',
    selected: true,
  },
  {
    tag: "SC'26",
    year: 2026,
    title: '3D Gaussian Splatting for Scientific Particle Data Compression and Rendering',
    authors: ['Bo Jiang', 'Youyuan Liu', 'Taolue Yang', 'Sheng Di', 'Sian Jin'],
    venue: 'SC 2026',
  },
  {
    tag: "VLDB'26",
    year: 2026,
    title: 'Error-bounded Point Cloud Compression Using Truncated Octahedron Quantization',
    authors: [
      'Youyuan Liu',
      'Longtao Zhang',
      'Ruoyu Li',
      'Bo Jiang',
      'Taolue Yang',
      'Kai Zhao',
      'Sheng Di',
      'Eduard Dragut',
      'Sian Jin',
    ],
    venue: 'VLDB 2026',
    selected: true,
  },
  {
    tag: "ICS'26",
    year: 2026,
    title: 'GFAz: State-of-the-Art Graphical Fragment Assembly Compression',
    authors: ['Taolue Yang', 'Youyuan Liu', 'Bo Jiang', 'Xinghua Shi', 'Sian Jin'],
    venue: 'ICS 2026',
  },
  {
    tag: "BCB'26",
    year: 2026,
    title:
      'CuVert-Q: Resolving the Throughput-Ratio Tradeoff in Genomic Sequence Data Compression via GPU Acceleration',
    authors: ['Taolue Yang', 'Youyuan Liu', 'Bo Jiang', 'Chong Li', 'Xinghua Shi', 'Sian Jin'],
    venue: 'ACM BCB 2026',
    award: 'SIGBio Best Paper Award',
    selected: true,
  },
  {
    tag: "IPDPS'26",
    year: 2026,
    title: 'PackKV: Reducing KV Cache Memory Footprint through LLM-Aware Lossy Compression',
    authors: ['Bo Jiang', 'Taolue Yang', 'Youyuan Liu', 'Xubin He', 'Sheng Di', 'Sian Jin'],
    venue: 'IPDPS 2026',
  },
  {
    tag: "HPDC'25",
    year: 2025,
    title: 'Advancing Scientific Data Compression via Cross-Field Prediction',
    authors: ['Youyuan Liu', 'Wenqi Jia', 'Taolue Yang', 'Bo Jiang', 'Miao Yin', 'Sian Jin'],
    venue: 'ACM HPDC 2025',
    selected: true,
  },
  {
    tag: "ICS'25",
    year: 2025,
    title: 'NeurLZ: An Online Neural Learning-based Method to Enhance Scientific Lossy Compression',
    authors: ['Wenqi Jia', 'Zhewen Hu', 'Youyuan Liu'],
    etAl: true,
    venue: 'ICS 2025',
  },
  {
    tag: "DCC'25",
    year: 2025,
    title: 'Accurate Performance Modeling And Uncertainty Analysis of Lossy Compression in Scientific Applications',
    authors: ['Youyuan Liu', 'Taolue Yang', 'Sian Jin'],
    venue: 'DCC 2025',
    kind: 'poster',
  },
  {
    tag: "DRBSD'24",
    year: 2024,
    title: 'Enhancing Lossy Compression Through Cross-Field Information for Scientific Applications',
    authors: ['Youyuan Liu', 'Wenqi Jia', 'Taolue Yang', 'Miao Yin', 'Sian Jin'],
    venue: 'DRBSD-10 @ SC 2024',
    kind: 'workshop',
  },
  {
    tag: "BCB'24",
    year: 2024,
    title: 'SeqBench: A Benchmark Suite for Lossless and Lossy Compression of Sequence Data',
    authors: ['Taolue Yang', 'Youyuan Liu', 'Chong Li', 'Xinhua Mindy Shi', 'Sian Jin'],
    venue: 'ACM BCB 2024',
  },
];

export const isSelf = (author: string) => author === site.fullName;

export const firstAuthorCount = publications.filter((p) => isSelf(p.authors[0])).length;

/** `[year, papers]` pairs, newest year first. */
export const publicationsByYear = Object.entries(Object.groupBy(publications, (p) => p.year))
  .map(([year, pubs]) => [Number(year), pubs ?? []] as const)
  .sort((a, b) => b[0] - a[0]);
