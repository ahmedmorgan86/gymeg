'use client';
/**
 * مساعد GymEG — a chat panel that belongs to the console but sits away from the
 * sidebar: it slides up from the bottom edge on the opposite side, closes with
 * a button, and minimizes to a small round button.
 *
 * It only ever receives the question the user typed and the id of the section
 * they are looking at. Answers come from the static app guide on the server,
 * and an answer that names a screen takes the member to that screen itself:
 * the panel lets them read the answer, then navigates and closes. There is no
 * button to press for any screen the panel can open.
 */
import { useEffect, useRef, useState } from 'react';
import { guideFor } from './lib/assistant-guide';
import { matchSection } from './lib/assistant-fallback';
import { suggestionsFor } from './lib/assistant-suggestions';
import styles from './assistant-panel.module.css';

type Message = {
  role: 'user' | 'assistant';
  text: string;
  /** The section this answer is about; the panel opens it for the member. */
  action?: string;
  /** 'guide' means the model did not answer and the screen guide did. */
  source?: 'model' | 'guide';
};

type Note = { text: string; action?: string };

/** How long the answer stays on screen before the panel takes the member there. */
const AUTO_OPEN_DELAY_MS = 1400;

export default function AssistantPanel({
  ar,
  section,
  onNavigate,
  canManage = false,
  isAdmin = false,
  floating = true,
}: {
  ar: boolean;
  section: string;
  /** The workspace opens the assistant from its top bar, so it draws no floating launcher
   *  there: a launcher over the table covered a row action (measured 19 Dec, both widths). */
  floating?: boolean;
  onNavigate: (id: string, modal?: string) => void;
  /** Whether this role can change club data; gates the chips that need it. */
  canManage?: boolean;
  /** Owner-level screens; gates the chips only an owner can act on. */
  isAdmin?: boolean;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const [open, setOpen] = useState(false);
  /* The pill's label has to be readable on whatever accent the club picked, so the ink is chosen
     from the accent's own luminance rather than being fixed white. Both this and the one-time tip
     are read once at first render, so there is no effect that sets state on mount. */
  const [ink] = useState(() => {
    try {
      if (typeof window === 'undefined') return '#ffffff';
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
        || getComputedStyle(document.body).getPropertyValue('--accent').trim();
      const hex = raw.replace('#', '');
      const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
      if (full.length < 6) return '#ffffff';
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
      const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      return luminance > 0.45 ? '#14131c' : '#ffffff';
    } catch {
      return '#ffffff';
    }
  });

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const autoOpen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  /**
   * The panel closes as it navigates, so the page it named is the one on screen
   * instead of changing underneath a panel that stayed on top.
   */
  const openSection = (id: string, modal?: string) => {
    onNavigate(id, modal);
    setOpen(false);
  };

  /**
   * An answer that names a screen takes the member there itself. The move waits
   * long enough to read the answer, then the panel navigates and closes, so the
   * named screen is open on screen and there is nothing to tap. A destination the
   * member is already on needs no move, and a second question cancels a pending one.
   */
  const takeToSection = (id: string, modal?: string) => {
    if (autoOpen.current) clearTimeout(autoOpen.current);
    if (id === section) {
      autoOpen.current = null;
      setOpening(null);
      // Already on the screen the answer names: no move is needed, but a form the answer asked
      // for still has to open - the member asked to add someone, not to be shown the room again.
      if (modal) onNavigate(id, modal);
      return;
    }
    setOpening(id);
    autoOpen.current = setTimeout(() => {
      autoOpen.current = null;
      setOpening(null);
      openSection(id, modal);
    }, AUTO_OPEN_DELAY_MS);
  };

  /**
   * The screen the question itself names. When the model is slow, busy or down,
   * the panel still takes the member where they asked to go instead of answering
   * with a chip they have to press.
   */
  const askedFor = (question: string) => {
    const guess = matchSection(question, ar ? 'ar' : 'en');
    return guess && guideFor(guess) ? guess : undefined;
  };

  /**
   * Take the member where the question asked to go and say so in the same words
   * a person would use, never an error line beside a screen that just moved.
   * Returns false when the question names no screen, which is the only case
   * that keeps the chips.
   */
  const moveAsAsked = (question: string) => {
    const guess = askedFor(question);
    if (!guess) return false;
    const name = sectionName(guess);
    if (guess === section) {
      setMessages((current) => [
        ...current,
        { role: 'assistant', text: t(`إنت بالفعل في قسم «${name}».`, `You are already in “${name}”.`), source: 'guide' },
      ]);
      return true;
    }
    setMessages((current) => [
      ...current,
      { role: 'assistant', text: t(`ودتك لقسم «${name}».`, `I took you to “${name}”.`), action: guess, source: 'guide' },
    ]);
    takeToSection(guess);
    return true;
  };

  const sectionName = (id: string) => {
    const entry = guideFor(id);
    if (!entry) return id;
    return ar ? entry.ar : entry.en;
  };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'j') {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // On a screen wide enough to have the app bar, the assistant is a button in that bar
  // instead of a floating launcher. The bar belongs to the workspace component, so it asks
  // for the panel through a window event rather than the two sharing state.
  useEffect(() => {
    function onOpen() { setOpen(true); }
    window.addEventListener('gymos:assistant-open', onOpen);
    return () => window.removeEventListener('gymos:assistant-open', onOpen);
  }, []);

  // On a phone this panel covers the bottom of the screen and its height depends on the conversation, so a
  // toast cannot guess where to sit. The measured height goes to the document as --assistant-sheet and the
  // toast reads it (2026-12-17).
  // The composer has to stay above the phone keyboard. iOS keeps the layout viewport at full height and
  // draws the keyboard over it, so the sheet is lifted by the height the keyboard covers, read from the
  // visual viewport (2026-12-17).
  useEffect(() => {
    const vv = typeof window === 'undefined' ? null : window.visualViewport;
    const root = document.documentElement;
    if (!vv || !open) {
      root.style.removeProperty('--assistant-keyboard');
      return;
    }
    const apply = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--assistant-keyboard', Math.round(covered) + 'px');
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      root.style.removeProperty('--assistant-keyboard');
    };
  }, [open]);

  useEffect(() => {
    const root = document.documentElement;
    if (!open) {
      root.style.removeProperty('--assistant-sheet');
      return;
    }
    const measure = () => {
      const height = panelRef.current?.offsetHeight ?? 0;
      if (height > 0) root.style.setProperty('--assistant-sheet', height + 'px');
    };
    measure();
    window.addEventListener('resize', measure);
    // The panel changes height as the conversation grows and as the language changes, and the toast reads
    // this value to stay above it: a height measured only on open left the toast on top of the panel
    // (2026-12-17, English at 390 after switching language).
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (observer && panelRef.current) observer.observe(panelRef.current);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--assistant-sheet');
    };
  }, [open]);

  useEffect(
    () => () => {
      if (autoOpen.current) clearTimeout(autoOpen.current);
    },
    []
  );

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy, note]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setNote(null);
    setMessages((current) => [...current, { role: 'user', text: question }]);
    setInput('');
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: question, section, lang: ar ? 'ar' : 'en' }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        action?: { type: string; section: string; modal?: string } | null;
        source?: 'model' | 'guide';
        error?: string;
      };
      if (response.ok && data.reply) {
        setMessages((current) => [
          ...current,
          {
            role: 'assistant',
            text: data.reply as string,
            action: data.action?.type === 'open' ? data.action.section : undefined,
            source: data.source === 'guide' ? 'guide' : 'model',
          },
        ]);
        const target = data.action?.type === 'open' ? data.action.section : undefined;
        // A capped or busy model still answered from the screen guide. Say why in one quiet line
        // and keep the answer and its control: the owner called the old red dead-end line
        // "كله مشاكل و مش تفاعلي" (10 Dec).
        const degraded = response.headers.get('x-assistant-degraded');
        if (degraded) {
          setNote({
            text:
              degraded === 'busy'
                ? t('المساعد مشغول الآن، فجاوبتك من دليل الشاشة.', 'The assistant is busy, so this came from the screen guide.')
                : t('وصلت للحد اليومي لأسئلة المساعد، فجاوبتك من دليل الشاشة.', 'You reached the daily assistant limit, so this came from the screen guide.'),
            action: target ?? (guideFor(section) ? section : undefined),
          });
        }
        if (target) takeToSection(target, data.action?.modal);
      } else if (response.status === 429) {
        setNote({
          text: t(
            'وصلت للحد اليومي لأسئلة المساعد. يمكنك المتابعة من الشاشة التي أنت فيها الآن.',
            'You have reached the daily assistant limit. You can carry on from the screen you are on.'
          ),
          action: guideFor(section) ? section : undefined,
        });
      } else if (data.error === 'notEnabled' || data.error === 'notConfigured') {
        if (!moveAsAsked(question)) {
          setNote({
            text: t('المساعد غير متاح الآن. حاول مرة أخرى بعد قليل.', 'The assistant is not available right now. Try again shortly.'),
            action: guideFor(section) ? section : undefined,
          });
        }
      } else if (response.status === 401) {
        setNote({
          text: t('الجلسة انتهت. سجّل دخول تاني وأنا هنا.', 'Your session ended. Sign in again and I am here.'),
        });
      } else {
        if (!moveAsAsked(question)) {
          setNote({
            text: t(
              'لا أستطيع الوصول إلى المساعد الآن. الشاشة التي أنت فيها تحتوي أغلب ما تسأل عنه.',
              'I cannot reach the assistant right now. The screen you are on covers most of what you are asking about.'
            ),
            action: guideFor(section) ? section : undefined,
          });
        }
      }
    } catch {
      if (!moveAsAsked(question)) {
        setNote({
          text: t('النت قطع. جرّب تاني.', 'The connection dropped. Try again.'),
        });
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    if (!floating) return null;
    return (
      <div className={styles.launcherWrap}>
        <span className={styles.launcherLabel} aria-hidden="true">{t('مساعد GymEG', 'GymEG assistant')}</span>
        <button
          type="button"
          className={styles.launcher}
          style={{ color: ink }}
          onClick={() => setOpen(true)}
          aria-label={t('افتح مساعد GymEG', 'Open the GymEG assistant')}
        >
          <span className={styles.orb} aria-hidden="true" />
          <span className={styles.launcherText}>{t('مساعد GymEG', 'GymEG assistant')}</span>
        </button>
      </div>
    );
  }

  const asked = new Set(messages.filter((message) => message.role === 'user').map((message) => message.text));
  const openers = suggestionsFor(section, ar, { canManage, isAdmin }).filter((suggestion) => !asked.has(suggestion));

  return (
    <section ref={panelRef} className={styles.panel} data-assistant="open" aria-label={t('مساعد GymEG', 'GymEG assistant')} dir={ar ? 'rtl' : 'ltr'}>
      <header className={styles.head}>
        <span className={styles.orb} aria-hidden="true" />
        <div className={styles.headText}>
          <b>{t('مساعد GymEG', 'GymEG assistant')}</b>
          <small>{t('من دليل النظام فقط', 'Answers from the app guide only')}</small>
        </div>
        <button type="button" className={styles.headButton} onClick={() => setOpen(false)} aria-label={t('تصغير المساعد', 'Minimize the assistant')}>
          ▾
        </button>
      </header>

      <div className={styles.list} ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className={styles.empty}>
            <p>{t('اسألني عن أي شاشة في النظام، وأوديك لها.', 'Ask me about any screen in the system and I will take you there.')}</p>
          </div>
        )}
        {messages.map((message, index) =>
          message.role === 'user' ? (
            <p key={index} className={styles.user}>
              {message.text}
            </p>
          ) : (
            <div key={index} className={styles.assistant}>
              <p>{message.text}</p>
              {message.source === 'guide' && <span className={styles.tag}>{t('من دليل النظام', 'From the app guide')}</span>}
              {message.action && opening === message.action && (
                <span className={styles.opening} role="status">
                  {t(`بفتح لك «${sectionName(message.action)}»…`, `Opening “${sectionName(message.action)}”…`)}
                </span>
              )}
            </div>
          )
        )}
        {busy && (
          <p className={styles.thinking} role="status">
            <span className={styles.dots} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {t('بكتب…', 'Writing…')}
          </p>
        )}
        {note && (
          <div className={styles.note} role="status">
            <p>{note.text}</p>
          </div>
        )}
        {!busy && openers.length > 0 && (
          <div className={styles.chips}>
            {openers.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => void send(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>

      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          void send(input);
        }}
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={500}
          placeholder={t('اكتب سؤالك…', 'Ask anything…')}
          aria-label={t('سؤالك', 'Your question')}
        />
        <button type="submit" disabled={busy || !input.trim()} aria-label={t('إرسال', 'Send')}>
          ↑
        </button>
      </form>
    </section>
  );
}
