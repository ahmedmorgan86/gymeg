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
    // noValidate: the browser bubble speaks the device language and covers the
    // next label, so this form answers in the app's own language.
    if (!phone.trim()) {
      setError(t('اكتب رقم الموبايل. أرقام فقط مثل 01012345678.', 'Enter the mobile number, digits only, such as 01012345678.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { status, data } = await call({ action: 'send', phone });
      if (status === 200 && (data as { channel?: string }).channel === 'none') {
        setError(t('مش قادرين نبعت كود دلوقتي: مفيش خط واتساب أو SMS متاح. سجّل بالبريد وكلمة المرور.', 'We cannot send a code right now: no WhatsApp or SMS line is available. Sign in with email and password.'));
        return;
      }
      if (status === 200) {
        setStage('code');
        setSeconds(60);
        setNotice(t('طلبنا كود للرقم ده. لو مجاش خلال دقيقة، يبقى الرقم مش على حساب دخول — سجّل بالبريد وكلمة المرور.', 'We requested a code for this number. If it does not arrive within a minute, the number is not on a sign-in account - sign in with email and password.'));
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
    if (code.length < 6) {
      setError(t('الكود 6 أرقام. اكتبه كامل.', 'The code is 6 digits. Enter all of them.'));
      return;
    }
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
