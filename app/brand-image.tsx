'use client';
import {useState,type CSSProperties,type ReactNode} from 'react';
import {usableImage} from './lib/usable-image';
export {usableImage};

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
