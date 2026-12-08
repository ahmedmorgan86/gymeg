'use client';
import {useState,type CSSProperties,type ReactNode} from 'react';

// A photo or a logo is only painted when it can actually load. When the address is
// empty, malformed, or dead, the slot shows what the caller chose as a fallback (an
// initial, or the GymEG mark) instead of the browser's broken-image glyph. A dead
// provider URL (an old Google picture, a deleted upload) is the common case, and it
// used to paint a broken icon inside a coloured square.
const USABLE = /^(data:image\/(jpeg|png|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+|https:\/\/[^\s"'<>]{1,600})$/;

export function usableImage(src: string | null | undefined): string | null {
  return typeof src === 'string' && USABLE.test(src.trim()) ? src.trim() : null;
}

export function BrandImage({src,label,alt='',className,imgClassName,style,fallback}:{
  src: string | null | undefined;
  label?: string | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
  style?: CSSProperties;
  fallback?: ReactNode;
}) {
  const url = usableImage(src);
  // Remember which address failed, so a new address gets a fresh try without an effect.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initial = ((label ?? '').trim().charAt(0) || '?').toUpperCase();
  if (!url || failedSrc === url) {
    return <>{fallback ?? <span className={['brand-image-fallback', className].filter(Boolean).join(' ')} aria-hidden="true">{initial}</span>}</>;
  }
  return (
    /* eslint-disable-next-line @next/next/no-img-element -- a data URL or a provider photo has nothing to optimise */
    <img
      src={url}
      alt={alt}
      className={[className, imgClassName].filter(Boolean).join(' ')}
      style={style}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(url)}
    />
  );
}

export default BrandImage;
