'use client';
// Phone login: a 6-digit code delivered through the club's own channel.
// Rendered only when NEXT_PUBLIC_GYMOS_PHONE_OTP is on; email and password
// stay on the same screen and are never hidden behind this.
import { useEffect, useState, type FormEvent } from 'react';
import styles from './login.module.css';

type Reply = { status: number; data: { error?: string; ok?: boolean } };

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

  async function call(payload: unknown): Promise<Reply> {
    const response = await fetch('/api/session/otp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean };
    return { status: response.status, data };
  }

  function message(status: number, code?: string): string {
    if (status === 429 || code === 'rate_limit') return t('محاولات كتير. استنى دقيقة وجرب تاني.', 'Too many attempts. Wait a minute and try again.');
    if (status === 503 || code === 'connection' || code === 'notSupported' || code === 'notEnabled')
      return t('الدخول بالكود غير متاح دلوقتي. استخدم البريد وكلمة المرور.', 'Code login is unavailable right now. Use email and password.');
    if (code === 'invalid_phone') return t('رقم الموبايل غير صحيح. اكتبه بالشكل 01xxxxxxxxx.', 'That phone number is not valid. Use 01xxxxxxxxx.');
    if (code === 'invalid_code') return t('الكود غلط أو انتهت صلاحيته. اطلب كود جديد.', 'The code is wrong or expired. Ask for a new one.');
    return t('تعذر إتمام العملية. جرب تاني.', 'That did not work. Try again.');
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (busy || seconds > 0) return;
    setBusy(true);
    setError('');
    try {
      const { status, data } = await call({ action: 'send', phone });
      if (status === 200) {
        setStage('code');
        setSeconds(60);
        setNotice(t('لو الرقم ده متسجل عندنا، كود من ٦ أرقام بيوصلك على واتساب خلال دقيقة. لو مجاش، سجّل بالبريد وكلمة المرور.', 'If this number is registered with us, a 6-digit code arrives on WhatsApp within a minute. If it does not, sign in with email and password.'));
      } else {
        setError(message(status, data.error));
      }
    } catch {
      setError(t('تعذر الاتصال بالخادم.', 'Unable to connect.'));
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { status, data } = await call({ action: 'verify', phone, token: code });
      if (status === 200) {
        location.assign(new URL(returnTo, location.origin).href);
        return;
      }
      setError(message(status, data.error));
    } catch {
      setError(t('تعذر الاتصال بالخادم.', 'Unable to connect.'));
    } finally {
      setBusy(false);
    }
  }

  if (stage === 'phone') {
    return (
      <form onSubmit={send}>
        <p className="form-note">
          {t('الكود بيتبعت على واتساب النادي. لو النادي مش مربوط بواتساب دلوقتي، استخدم البريد وكلمة المرور.', "The code is sent on the club's WhatsApp. If the club has no WhatsApp connected right now, use email and password.")}
        </p>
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
        <p>{t('هنبعت كود من ٦ أرقام على واتساب النادي، ولو مفيش على SMS.', 'We send a 6-digit code on the club WhatsApp, or by SMS if WhatsApp is not connected.')}</p>
        {error && <p role="alert">{error}</p>}
        <button className={'primary ' + styles.submit} disabled={busy}>
          {busy ? t('جارٍ الإرسال…', 'Sending…') : t('ابعتلي الكود', 'Send me the code')}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={verify}>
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
          placeholder="••••••"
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
