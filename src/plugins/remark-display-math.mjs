import { visit } from 'unist-util-visit';

/**
 * remark-math treats `$$x$$` written inside a paragraph as inline math.
 * The old renderer showed it in display mode, so keep that behaviour:
 * inline math delimited by `$$` gets the class rehype-katex uses for display math.
 */
export default function remarkDisplayMath() {
  return (tree, file) => {
    const source = String(file.value);
    visit(tree, 'inlineMath', (node) => {
      const start = node.position?.start.offset;
      if (start === undefined || !source.startsWith('$$', start)) return;
      node.data ??= {};
      node.data.hProperties = {
        ...node.data.hProperties,
        className: ['language-math', 'math-display'],
      };
    });
  };
}
