'use client';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {ReactNode} from 'react';
import {placeMenu} from './lib/menu-placement';

/**
 * A header menu that is part of the page, so it can be placed instead of clipped.
 *
 * The branch selector was a native <select>: its popup sized itself to the control, so a long branch
 * name was cut mid-word and the second row was clipped. This draws the list itself, places it with
 * placeMenu (below, above, or clamped into the viewport), and gives each row an ellipsis and the full
 * name in its title. Every header dropdown can use it, which is the point: the account menu and the
 * language toggle should not each invent their own behaviour.
 */
export type HeaderMenuItem = {value: string; label: string};

export default function HeaderMenu({label, ariaLabel, items, value, onSelect, ar, className, icon}: {
  label: string;
  ariaLabel: string;
  items: HeaderMenuItem[];
  value: string;
  onSelect: (value: string) => void;
  ar: boolean;
  className?: string;
  /** Drawn before the value; below 520px it is the only thing the trigger shows, so the
   *  chip stays a 44px target that still says what it opens. */
  icon?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<{top: number; left: number; maxHeight: number} | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement | null>(null);

  const place = () => {
    const anchor = trigger.current;
    const list = menu.current;
    if (!anchor || !list) return;
    const a = anchor.getBoundingClientRect();
    const size = {width: list.offsetWidth || 240, height: list.scrollHeight || list.offsetHeight || 0};
    const p = placeMenu(
      {top: a.top, bottom: a.bottom, left: a.left, right: a.right, width: a.width},
      size,
      {width: window.innerWidth, height: window.innerHeight},
      {rtl: ar},
    );
    setStyle({top: p.top, left: p.left, maxHeight: p.maxHeight});
  };

  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menu.current?.contains(target) || trigger.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    const onResize = () => place();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ar]);

  return (
    <span className={'header-menu' + (className ? ' ' + className : '')}>
      <button
        ref={trigger}
        type="button"
        className="branch-select header-menu-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
        title={label}
      >
        {icon&&<span className="header-menu-icon" aria-hidden="true">{icon}</span>}
        <span className="header-menu-value">{label}</span>
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menu}
          className="header-menu-list"
          role="listbox"
          aria-label={ariaLabel}
          style={style ? {top: style.top, left: style.left, maxHeight: style.maxHeight} : {visibility: 'hidden'}}
        >
          {items.map(item => (
            <button
              key={item.value}
              type="button"
              role="option"
              aria-selected={item.value === value}
              className={'header-menu-item' + (item.value === value ? ' selected' : '')}
              title={item.label}
              onClick={() => { onSelect(item.value); setOpen(false); trigger.current?.focus(); }}
            >
              <span className="header-menu-item-text">{item.label}</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </span>
  );
}
