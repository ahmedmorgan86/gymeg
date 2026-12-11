'use client';
import {useEffect,type RefObject} from 'react';

const FOCUSABLE='button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * The dialog contract our hand-rolled modals kept missing, following the pattern
 * Flowbite's MIT modal documents: focus moves into the dialog when it opens, Tab
 * stays inside it, Escape closes it, and focus goes back where it came from when it
 * closes. The backdrop already hides the page behind, so letting focus walk out is
 * the failure this prevents.
 */
export function useDialogFocus(root:RefObject<HTMLElement|null>,onClose:()=>void,{initial}:{initial?:string}={}){
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const target=initial?root.current?.querySelector<HTMLElement>(initial):null;
    (target??root.current?.querySelector<HTMLElement>(FOCUSABLE)??root.current)?.focus();
    const onKey=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.stopPropagation();onClose();return;}
      if(event.key!=='Tab')return;
      const items=root.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if(!items||items.length===0)return;
      const first=items[0],last=items[items.length-1],active=document.activeElement as HTMLElement|null;
      if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
      else if(event.shiftKey&&(active===first||!active||!root.current?.contains(active))){event.preventDefault();last.focus();}
    };
    document.addEventListener('keydown',onKey);
    return()=>{document.removeEventListener('keydown',onKey);previous?.focus();};
  },[root,onClose,initial]);
}
