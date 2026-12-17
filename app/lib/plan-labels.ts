// Arabic counts its branches: «الفرع» is one branch, «الفروع» is everything above it. The plan card
// printed «الفروع» for every count, so a single-branch plan read as a plural. One rule, in one
// place, so the label cannot drift from the number beside it.
export function branchLabel(count: number): string {
  return count === 1 ? 'الفرع: ' : 'الفروع: ';
}
