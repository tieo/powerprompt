// Formats the talk's source with typstyle at 100 columns, the formatter of Typst (spec/requirements.md R4a, R5). Loaded
// when first used: its wasm is not part of the first page.
export const WIDTH = 100;

export async function formatSource(src: string): Promise<string> {
  const t = await import('@typstyle/typstyle-wasm-bundler');
  return t.format(src, { max_width: WIDTH, tab_spaces: 2, line_ending: 'lf', wrap_mode: 'none' });
}
