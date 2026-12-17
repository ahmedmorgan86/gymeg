// Arabic counts its branches: «الفرع» is one branch, «الفروع» is everything above it. The plan card
// printed «الفروع» for every count, so a single-branch plan read as a plural. One rule, in one
// place, so the label cannot drift from the number beside it.
export function branchLabel(count: number): string {
  return count === 1 ? 'الفرع: ' : 'الفروع: ';
}

// The plan card printed the raw limit and /pricing printed the grouped one, so the same plan read
// «1000» on the homepage and on /en/about and «1,000» on the pricing page. One formatter, used by
// both, so the number beside a label cannot depend on which page is asking.
export function limitCount(count: number): string {
  return Number(count).toLocaleString('en-US');
}
