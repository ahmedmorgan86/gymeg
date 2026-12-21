'use client';
// Phone login: a 6-digit code delivered through the club's own channel.
// Rendered only when NEXT_PUBLIC_GYMOS_PHONE_OTP is on; email and password
// stay on the same screen and are never hidden behind this.
import { useEffect, useState, type FormEvent } from 'react';
import styles from './login.module.css';
import {
  OTP_REQUEST_TIMEOUT_MS,
  otpErrorMessage,
  otpNetworkMessage,
  otpRetrySeconds,
} from '../lib/otp-messages';

type Reply = { status: number; data: { error?: string; ok?: boolean }; retryAfter: number | null };

export default function PhoneLogin({ ar, returnTo = '/clubs' }: { ar: boolean; returnTo?: string }) {
  const t = (a: string, e: string) => (ar ? a : e);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  // The request carries a deadline: without one a stalled connection leaves the
  // button spinning with no answer at all. Every path out of here sets words.
  async function call(payload: unknown): Promise<Reply> {
    const response = await fetch('/api/session/otp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(OTP_REQUEST_TIMEOUT_MS),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean };
    return { status: response.status, data, retryAfter: otpRetrySeconds(response.headers.get('retry-after')) };
  }

  function message(reply: Reply): string {
    return otpErrorMessage({ status: reply.status, code: reply.data.error, retryAfterSeconds: reply.retryAfter }, ar ? 'ar' : 'en');
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (busy || seconds > 0) return;
    // noValidate: the browser bubble speaks the device language and covers the
    // next label, so this form answers in the app's own language.
    if (!phone.trim()) {
      setError(t('اكتب رقم الموبايل. أرقام فقط مثل 01012345678.', 'Enter the mobile number, digits only, such as 01012345678.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const reply = await call({ action: 'send', phone });
      // Main's guard: a 200 with no delivery channel means the club has neither WhatsApp nor
      // SMS connected, so "we sent a code" would be a lie. It stays in front of the success
      // path, and the notice below is the one this branch introduced for that path.
      if (reply.status === 200 && (reply.data as { channel?: string }).channel === 'none') {
        setError(t('مش قادرين نبعت كود دلوقتي: مفيش خط واتساب أو SMS متاح. سجّل بالبريد وكلمة المرور.', 'We cannot send a code right now: no WhatsApp or SMS line is available. Sign in with email and password.'));
        return;
      }
      if (reply.status === 200) {
        setStage('code');
        setSeconds(60);
        // The notice says a code was requested, not that it arrived: the route answers the same
        // way for a number with no sign-in account, and promising delivery is the dishonesty the
        // channel-honesty test exists to catch (2026-12-16). The wording stays inline for that
        // reason: it is the sentence the guard reads.
        setNotice(t('طلبنا كود للرقم ده. لو مجاش خلال دقيقة، يبقى الرقم مش على حساب دخول — سجّل بالبريد وكلمة المرور.', 'We requested a code for this number. If it does not arrive within a minute, the number is not on a sign-in account - sign in with email and password.'));
      } else {
        setError(message(reply));
        // A refused send must not leave the resend button dead for a minute the
        // server never asked for: hold it for the wait the server did ask for.
        if (reply.retryAfter) setSeconds(Math.min(reply.retryAfter, 900));
      }
    } catch {
      setError(otpNetworkMessage(ar ? 'ar' : 'en'));
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (code.length < 6) {
      setError(t('الكود 6 أرقام. اكتبه كامل.', 'The code is 6 digits. Enter all of them.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const reply = await call({ action: 'verify', phone, token: code });
      if (reply.status === 200) {
        location.assign(new URL(returnTo, location.origin).href);
        return;
      }
      setError(message(reply));
    } catch {
      setError(otpNetworkMessage(ar ? 'ar' : 'en'));
    } finally {
      setBusy(false);
    }
  }

  if (stage === 'phone') {
    return (
      <form onSubmit={send} noValidate>
        <label>
          {t('رقم الموبايل', 'Mobile number')}
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            required
            maxLength={20}
            placeholder="01xxxxxxxxx"
          />
        </label>
        <p>{t('الدخول بالكود متاح لأرقام الحسابات اللي ليها حساب دخول في النظام (المالك أو الموظفين)، والكود بيوصل على واتساب النادي أو SMS. رقم عضو النادي لوحده مش كفاية — الأعضاء بيدخلوا من بوابة الأعضاء. أو ادخل بالبريد وكلمة المرور.', 'Code login works for numbers on an existing sign-in account (owner or staff), and the code arrives on the club WhatsApp or by SMS. A member record on its own is not enough - members sign in from the member portal. Or use email and password.')}</p>
        {error && <p role="alert">{error}</p>}
        <button className={'primary ' + styles.submit} disabled={busy}>
          {busy ? t('جارٍ الإرسال…', 'Sending…') : t('ابعتلي الكود', 'Send me the code')}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={verify} noValidate>
      <label>
        {t('الكود', 'Code')}
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          required
          maxLength={6}
          placeholder="123456"
        />
      </label>
      {notice && <p role="status" className={styles.confirmation}>{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <button className={'primary ' + styles.submit} disabled={busy || code.length < 6}>
        {busy ? t('جارٍ التحقق…', 'Checking…') : t('دخول', 'Sign in')}
      </button>
      <button type="button" className={styles.passwordToggle} disabled={busy || seconds > 0} onClick={() => void send()}>
        {seconds > 0 ? t(`ابعت تاني بعد ${seconds} ثانية`, `Resend in ${seconds}s`) : t('ابعت الكود تاني', 'Resend the code')}
      </button>
      <button type="button" className={styles.passwordToggle} disabled={busy} onClick={() => { setStage('phone'); setCode(''); setError(''); setNotice(''); }}>
        {t('تغيير الرقم', 'Change the number')}
      </button>
    </form>
  );
}
