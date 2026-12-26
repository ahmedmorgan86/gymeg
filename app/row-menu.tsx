'use client';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {ReactNode} from 'react';
import {placeMenu} from './lib/menu-placement';

/**
 * A row menu that is part of the page, so it can be placed instead of clipped.
 *
 * The members table draws its row actions inside `.table-scroll`, which scrolls: a list positioned
 * inside that box is cut at the box's edge. Measured on the live console (26 Dec): the ⋯ menu
 * opened at 736→798 while the scroll container clipped at 660, so on the last rows the menu was
 * outside the visible area altogether. This draws the list on document.body and places it with
 * placeMenu (below, above, or clamped into the viewport), so the menu is whole on the first row and
 * on the last, at 1112 and at 390.
 *
 * Behaviour matches the header menu, which is the point: pointerdown outside closes, Escape closes
 * and returns focus to the trigger, choosing an item closes, and a scroll or resize closes it
 * instead of leaving it hanging over a row that moved away.
 */
export default function RowMenu({label, className, listClassName, children}:{
  label: string;
  className?: string;
  listClassName?: string;
  children: (close: (opener?: HTMLElement | null) => void, trigger: HTMLButtonElement | null) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<{top: number; left: number; maxHeight: number} | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);

  const place = () => {
    const anchor = trigger.current;
    const menu = list.current;
    if (!anchor || !menu) return;
    const a = anchor.getBoundingClientRect();
    const p = placeMenu(
      {top: a.top, bottom: a.bottom, left: a.left, right: a.right, width: a.width},
      {width: menu.offsetWidth || 180, height: menu.scrollHeight || menu.offsetHeight || 0},
      {width: window.innerWidth, height: window.innerHeight},
      {rtl: getComputedStyle(anchor).direction === 'rtl'},
    );
    setStyle({top: p.top, left: p.left, maxHeight: p.maxHeight});
  };

  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const shut = () => setOpen(false);
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (list.current?.contains(target) || trigger.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', shut, true);
      window.removeEventListener('resize', shut);
    };
  }, [open]);

  const close = (opener?: HTMLElement | null) => {
    setOpen(false);
    const back = opener ?? trigger.current;
    back?.focus();
  };

  return (
    <span className={className}>
      <button
        ref={trigger}
        type="button"
        className="row-menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={list}
          role="menu"
          aria-label={label}
          className={listClassName}
          style={style
            ? {position: 'fixed', top: style.top, left: style.left, maxHeight: style.maxHeight, overflowY: 'auto'}
            : {position: 'fixed', visibility: 'hidden'}}
          onClick={() => setOpen(false)}
        >
          {children(close, trigger.current)}
        </div>,
        document.body,
      )}
    </span>
  );
}
