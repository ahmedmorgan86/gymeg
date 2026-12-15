/**
 * Where a header menu opens.
 *
 * The branch selector was a native <select>, and the menu it opened was clipped: the popup sized
 * itself to the 155px control, so a long branch name was cut mid-word and the second row vanished
 * under the edge. A menu that is part of the page can be placed instead of clipped, so this decides
 * the position and the component that draws it does not have to guess.
 *
 * The menu opens below the trigger when there is room for all of it, above when there is not, and
 * otherwise on whichever side has more room - clamped into the viewport either way, so the last item
 * is always reachable. Horizontally it lines up with the trigger's start edge, or its end edge in a
 * right-to-left interface, and is pulled back inside the viewport if that would overflow.
 */
export type Rect = {top: number; bottom: number; left: number; right: number; width: number};
export type Size = {width: number; height: number};
export type Placement = {top: number; left: number; up: boolean; maxHeight: number};

export function placeMenu(anchor: Rect, menu: Size, viewport: Size, options: {gap?: number; margin?: number; rtl?: boolean} = {}): Placement {
  const gap = options.gap ?? 8;
  const margin = options.margin ?? 8;
  const below = viewport.height - anchor.bottom - gap - margin;
  const above = anchor.top - gap - margin;
  const fitsBelow = menu.height <= below;
  const fitsAbove = menu.height <= above;
  const up = !fitsBelow && (fitsAbove || above > below);
  const available = Math.max(0, up ? above : below);
  const maxHeight = Math.min(menu.height, available);
  const top = up ? anchor.top - gap - maxHeight : anchor.bottom + gap;
  const left = options.rtl ? anchor.right - menu.width : anchor.left;
  const clampedLeft = Math.min(Math.max(margin, left), Math.max(margin, viewport.width - menu.width - margin));
  return {top: Math.max(margin, top), left: clampedLeft, up, maxHeight};
}
