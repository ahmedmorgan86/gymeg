import {useEffect, useRef} from 'react';
import styles from './whatsapp-contact.module.css';

// One contact button for the public pages. The number is the platform owner's own
// WhatsApp (also shown in the app footer); the message is prefilled so the owner
// knows which page the visitor came from.
export const WHATSAPP_NUMBER = '201097905455';

export default function WhatsAppContact({en, page}: {en: boolean; page: 'home' | 'pricing' | 'features'}) {
  const names = {
    home: en ? 'the GymEG home page' : 'الصفحة الرئيسية لـ GymEG',
    pricing: en ? 'the GymEG pricing page' : 'صفحة الباقات في GymEG',
    features: en ? 'the GymEG features page' : 'صفحة المميزات في GymEG',
  } as const;
  const text = en
    ? `Hello, I saw ${names[page]} and I have a question about GymEG.`
    : `السلام عليكم، شفت ${names[page]} وعندي سؤال عن GymEG.`;
  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  // The hero already carries its own WhatsApp line. While that line is on screen this floating
  // button would sit on top of body copy at 390 (measured: the last benefit line ran under it),
  // so it steps aside until the line has scrolled away. Nothing is removed: it comes back as
  // soon as the reader moves past the hero.
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const targets = Array.from(document.querySelectorAll('[data-float-avoid]'));
    if (!targets.length) return;
    const seen = new Map<Element, boolean>();
    const apply = () => {
      const covered = targets.some((t) => seen.get(t) === true);
      el.setAttribute('data-yield', covered ? 'true' : 'false');
    };
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
      apply();
    }, {threshold: 0});
    targets.forEach((t) => io.observe(t));
    apply();
    return () => io.disconnect();
  }, []);
  return (
    <a ref={ref} data-yield="false" className={styles.button} href={href} target="_blank" rel="noopener noreferrer" aria-label={en ? 'Chat with us on WhatsApp' : 'كلمنا على واتساب'}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 1 1 6.97 3.85Zm4.5-6.1c-.25-.12-1.46-.72-1.69-.8-.23-.09-.39-.12-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-1.97-1.22 7.4 7.4 0 0 1-1.36-1.69c-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.41-.56-.42h-.47c-.16 0-.43.06-.65.31-.23.25-.86.84-.86 2.06s.88 2.39 1 2.55c.12.17 1.74 2.65 4.2 3.72.59.25 1.05.4 1.4.52.59.19 1.12.16 1.55.1.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.14-1.17-.06-.1-.23-.16-.48-.29Z"/></svg>
      <span className={styles.label}>{en ? 'WhatsApp' : 'واتساب'}</span>
    </a>
  );
}
