// The answer pages keep their comparison tables as pipe rows inside the paragraph list, because
// that is how they were written and reviewed. This turns those rows into a real table instead of
// printing the pipes, and leaves every other paragraph exactly as it was.

export type ParaBlock =
  | {kind: 'p'; text: string}
  | {kind: 'table'; head: string[]; rows: string[][]};

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
const isSeparator = (row: string[]) => row.length > 0 && row.every((cell) => /^:?-{2,}:?$/.test(cell));
const isRow = (line: string) => line.trim().startsWith('|');

export function splitParagraphs(paras: string[]): ParaBlock[] {
  const out: ParaBlock[] = [];
  let i = 0;
  while (i < paras.length) {
    if (!isRow(paras[i])) {
      out.push({kind: 'p', text: paras[i]});
      i += 1;
      continue;
    }
    const head = cells(paras[i]);
    i += 1;
    if (i < paras.length && isRow(paras[i]) && isSeparator(cells(paras[i]))) i += 1;
    const rows: string[][] = [];
    while (i < paras.length && isRow(paras[i])) {
      const row = cells(paras[i]);
      if (!isSeparator(row)) rows.push(row);
      i += 1;
    }
    out.push({kind: 'table', head, rows});
  }
  return out;
}

// Inline runs carry two markers: `code` and **bold**. They are markers, not characters, so they
// are split here and the renderer prints a <code> or a <strong>. Printing the string whole is what
// put the asterisks themselves in front of a reader on the FAQ page and all seven topic articles.
export function inlineParts(text: string): {text: string; code: boolean; strong: boolean}[] {
  const source = String(text ?? '');
  const parts: {text: string; code: boolean; strong: boolean}[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > last) parts.push({text: source.slice(last, at), code: false, strong: false});
    const marker = match[0];
    if (marker.startsWith('**')) parts.push({text: marker.slice(2, -2), code: false, strong: true});
    else parts.push({text: marker.slice(1, -1), code: true, strong: false});
    last = at + marker.length;
  }
  if (last < source.length) parts.push({text: source.slice(last), code: false, strong: false});
  return parts.filter((part) => part.text !== '');
}

// The same text with the markers removed, for places that want words and cannot hold markup -
// the FAQPage JSON-LD is built from the answers the page prints.
export function plainText(text: string): string {
  return String(text ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
}
