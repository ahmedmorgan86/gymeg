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

// Cell text carries inline `code` markers; split them so the renderer can keep them monospaced.
// A paragraph, a bullet or an answer can open with a bold lead-in written as **label**. Split it
// so the renderer can show the words in bold instead of printing the asterisks.
export function strongParts(text: string): {text: string; strong: boolean}[] {
  return text
    .split('**')
    .map((part, index) => ({text: part, strong: index % 2 === 1}))
    .filter((part) => part.text !== '');
}

export function inlineParts(text: string): {text: string; code: boolean}[] {
  return text
    .split('`')
    .map((part, index) => ({text: part, code: index % 2 === 1}))
    .filter((part) => part.text !== '');
}
