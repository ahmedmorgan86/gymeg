'use client';
import {useEffect,useRef,type RefObject} from 'react';

const FOCUSABLE='button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * The dialog contract our hand-rolled modals kept missing, following the pattern
 * Flowbite's MIT modal documents: focus moves into the dialog when it opens, Tab
 * stays inside it, Escape closes it, and focus goes back where it came from when it
 * closes. The backdrop already hides the page behind, so letting focus walk out is
 * the failure this prevents.
 *
 * The opener is not always still on the page when the dialog closes: a menu item
 * closes with its menu, and focusing a detached node does nothing, which drops a
 * keyboard user on <body> at the top of the page. `restoreTo` is the stable control
 * that opened the dialog, used when the opener itself is gone.
 *
 * The close callback is kept in a ref: callers pass an inline arrow, and a new arrow
 * on every render must not re-run this effect and pull focus back to the first field
 * while someone is typing.
 */
export function useDialogFocus(root:RefObject<HTMLElement|null>,onClose:()=>void,{initial,restoreTo}:{initial?:string;restoreTo?:RefObject<HTMLElement|null>}={}){
  const close=useRef(onClose);
  useEffect(()=>{close.current=onClose;});
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const target=initial?root.current?.querySelector<HTMLElement>(initial):null;
    (target??root.current?.querySelector<HTMLElement>(FOCUSABLE)??root.current)?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.stopPropagation();close.current();return;}
      if(event.key!=='Tab')return;
      const items=root.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if(!items||items.length===0)return;
      const first=items[0],last=items[items.length-1],active=document.activeElement as HTMLElement|null;
      if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
      else if(event.shiftKey&&(active===first||!active||!root.current?.contains(active))){event.preventDefault();last.focus();}
    };
    document.addEventListener('keydown',onKey);
    return()=>{
      document.removeEventListener('keydown',onKey);
      const back=previous?.isConnected?previous:restoreTo?.current;
      if(back?.isConnected)back.focus();
    };
    // Mount to unmount: the dialog's own lifetime is the unit, not the caller's renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[root]);
}
