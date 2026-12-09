'use client';
/**
 * مساعد GymEG — a chat panel that belongs to the console but sits away from the
 * sidebar: it slides up from the bottom edge on the opposite side, closes with
 * a button, and minimizes to a small round button.
 *
 * It only ever receives the question the user typed and the id of the section
 * they are looking at. Answers come from the static app guide on the server.
 */
import { useEffect, useRef, useState } from 'react';
import styles from './assistant-panel.module.css';

type Message = { role: 'user' | 'assistant'; text: string };

const SUGGESTIONS_AR = ['إزاي أضيف عضو؟', 'فين تقارير الإيرادات؟', 'إزاي أربط واتساب النادي؟'];
const SUGGESTIONS_EN = ['How do I add a member?', 'Where are the revenue reports?', 'How do I connect the club WhatsApp?'];

export default function AssistantPanel({
  ar,
  section,
  onNavigate,
}: {
  ar: boolean;
  section: string;
  onNavigate: (id: string) => void;
}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setError('');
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
        action?: { type: string; section: string } | null;
        error?: string;
      };
      if (response.ok && data.reply) {
        setMessages((current) => [...current, { role: 'assistant', text: data.reply as string }]);
        if (data.action?.type === 'open' && data.action.section) onNavigate(data.action.section);
      } else if (response.status === 429) {
        setError(t('وصلت للحد اليومي للمساعد. جرب بكرة أو كمل بنفسك.', 'You have reached the daily assistant limit. Try tomorrow.'));
      } else if (data.error === 'notEnabled' || data.error === 'notConfigured') {
        setError(t('المساعد غير متاح دلوقتي.', 'The assistant is not available right now.'));
      } else {
        setError(t('مش قادر أرد دلوقتي. جرب تاني.', 'I could not answer that. Try again.'));
      }
    } catch {
      setError(t('تعذر الاتصال بالخادم.', 'Unable to connect.'));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className={styles.launcher} onClick={() => setOpen(true)} aria-label={t('افتح مساعد GymEG', 'Open the GymEG assistant')}>
        <span className={styles.orb} aria-hidden="true" />
        <span className={styles.launcherText}>{t('اسأل مساعد GymEG', 'Ask GymEG')}</span>
        <kbd className={styles.kbd}>{ar ? 'Ctrl J' : 'Ctrl J'}</kbd>
      </button>
    );
  }

  return (
    <section className={styles.panel} aria-label={t('مساعد GymEG', 'GymEG assistant')} dir={ar ? 'rtl' : 'ltr'}>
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

      <div className={styles.list} ref={listRef}>
        {messages.length === 0 && (
          <div className={styles.empty}>
            <p>{t('اسألني عن أي شاشة في النظام، وأوديك لها.', 'Ask me about any screen in the system and I will take you there.')}</p>
            <div className={styles.chips}>
              {(ar ? SUGGESTIONS_AR : SUGGESTIONS_EN).map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => void send(suggestion)} disabled={busy}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message, index) => (
          <p key={index} className={message.role === 'user' ? styles.user : styles.assistant}>
            {message.text}
          </p>
        ))}
        {busy && <p className={styles.assistant}>{t('بكتب…', 'Typing…')}</p>}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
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
