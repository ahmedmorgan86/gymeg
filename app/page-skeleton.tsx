"use client";
/**
 * The shape a page holds while its own chunk is on the way. It draws the blocks the page starts
 * with - a heading, a row of cards and a table body - at the heights the real page uses, so the
 * screen keeps its height and nothing jumps when the page lands. Only the pages that are now
 * loaded on demand use it; the ones that were already split still show the centred dots.
 */
export default function PageSkeleton({ rows = 8, cards = 0 }: { rows?: number; cards?: number }) {
  const block = (height: number, key: string) => (
    <i key={key} style={{ display: 'block', height, borderRadius: 12, background: 'color-mix(in srgb,var(--pt-text) 8%,transparent)' }} />
  );
  return (
    <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '4px 0' }}>
      {block(34, 'head')}
      {cards > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + cards + ',minmax(0,1fr))', gap: 12 }}>
          {Array.from({ length: cards }, (_, i) => block(84, 'c' + i))}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {Array.from({ length: rows }, (_, i) => block(52, 'r' + i))}
      </div>
    </div>
  );
}
