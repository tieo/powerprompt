// The exports: which kinds there are, and each one written from a reel into a file.
import { documentationHtml, confluenceZip, slug } from './pages';
import { writePdf } from './pdf';
import { writePptx } from './pptx';
import type { Reel } from './reel';

export type ExportKind = 'docs' | 'pdf' | 'pptx' | 'confluence';

export const KINDS: Record<ExportKind, { label: string; ext: string; mime: string }> = {
  docs: { label: 'Documentation page', ext: 'html', mime: 'text/html' },
  pdf: { label: 'PDF', ext: 'pdf', mime: 'application/pdf' },
  pptx: { label: 'PowerPoint', ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  confluence: { label: 'Confluence import file', ext: 'zip', mime: 'application/zip' },
};

export function writeExport(kind: ExportKind, reel: Reel): { name: string; bytes: Uint8Array; mime: string } {
  const k = KINDS[kind];
  const bytes = kind === 'docs' ? new TextEncoder().encode(documentationHtml(reel)) : kind === 'pdf' ? writePdf(reel) : kind === 'pptx' ? writePptx(reel) : confluenceZip(reel);
  const base = slug(reel.name);
  return { name: kind === 'confluence' ? `${base}.confluence.zip` : `${base}.${k.ext}`, bytes, mime: k.mime };
}
