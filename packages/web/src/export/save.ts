// Hands a finished file to the person: a download in the browser; where the host owns files (VS Code), the host's own
// save dialog.
export type Saver = (name: string, bytes: Uint8Array, mime: string) => Promise<void>;

export const downloadFile: Saver = async (name, bytes, mime) => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  // The click has started the download; the URL is released a little later.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
