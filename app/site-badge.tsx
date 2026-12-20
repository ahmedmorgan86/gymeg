"use client";
import {useEffect,useRef,useState} from 'react';

// The listing badge from Machroui. It has to be plain markup in the server HTML, not something
// a script injects after load, so every public footer renders it directly. The 240x56 box is
// fixed and the image loads lazily, so the footer never shifts while it arrives.
//
// Their badge endpoint can fail (it answered 503 in December 2026), and a broken-image icon in
// every footer is worse than no badge. The markup still ships in the server HTML; only after
// the image itself reports a failure does the whole badge quietly leave the footer.
export default function SiteBadge() {
  const [failed,setFailed]=useState(false);
  const image=useRef<HTMLImageElement>(null);
  // An image that failed before hydration never fires onError for React, so check the
  // already-settled state once on mount as well.
  useEffect(()=>{const img=image.current;if(img&&img.complete&&img.naturalWidth===0)setFailed(true);},[]);
  if(failed)return null;
  return (
    <a className="site-badge" href="https://machroui.com/s/gymeg?utm_source=badge" target="_blank" rel="noopener">
      <img ref={image} src="https://machroui.com/api/badge?slug=gymeg" alt="Featured on Machroui" width={240} height={56} loading="lazy" decoding="async" onError={()=>setFailed(true)} />
    </a>
  );
}
