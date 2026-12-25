'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';

/**
 * Member sign-in with a phone number and a code that arrives on the club's own
 * WhatsApp line. The code is the credential: there is no PIN in this path.
 *
 * The PIN form stays on the page underneath, because a club whose line dies must
 * still have a door. This form never claims a code arrived, only that one was
 * queued, and it says plainly when a number has no membership or a club has no
 * line at all.
 */

type Props = {
  ar: boolean;
  onSignedIn: () => void;
  /** The card owns the one mobile field: the PIN form below reads the same number, so a
   *  member types it once. Passing it in keeps both doors on one value. */
  phone?: string;
  onPhoneChange?: (value: string) => void;
};

const copy = {
  heading: ['الدخول بكود على الموبايل', 'Sign in with a code'],
  intro: [
    'اكتب رقمك، وهنبعتلك كود على واتساب النادي. الكود هو اللي بيفتح حسابك.',
    'Enter your number and we will send a code on the club WhatsApp. The code is what opens your account.',
  ],
  phone: ['رقم الموبايل', 'Mobile number'],
  send: ['أرسل لي رمزًا', 'Send me a code'],
  sending: ['جارٍ الإرسال…', 'Sending…'],
  code: ['الكود', 'Code'],
  verify: ['دخول', 'Sign in'],
  verifying: ['جارٍ الدخول…', 'Signing in…'],
  queued: ['طلبنا كود لرقمك. لو مجاش خلال دقيقة، اطلب كود تاني.', 'We requested a code for your number. If it does not arrive within a minute, ask for another one.'],
  change: ['تغيير الرقم', 'Change the number'],
  resend: ['أعد إرسال الرمز', 'Send the code again'],
  wait: ['أعد الإرسال بعد', 'Resend in'],
} as const;

const messages = {
  noMember: ['لا يوجد عضو بهذا الرقم في أي نادٍ مسجل. راجع الرقم أو اسأل استقبال ناديك.', 'No member has this number at any registered club. Check the number or ask your club reception.'],
  noChannel: ['ناديك غير موصول بخط واتساب أو SMS الآن، فلا توجد طريقة لإرسال رمز إليك. استخدم رقم العضوية والرقم السري تحت.', 'Your club has no WhatsApp or SMS line connected right now, so no code can reach you. Use your membership number and PIN below.'],
  tooSoon: ['بعتنالك كود من شوية. استنى دقيقة قبل ما تطلب تاني.', 'A code went out a moment ago. Wait a minute before asking again.'],
  rateLimit: ['طلبات كثيرة على الرقم ده. استنى ربع ساعة.', 'Too many requests for this number. Wait fifteen minutes.'],
  wrongCode: ['الكود غلط. راجع الأرقام الستة.', 'That code is wrong. Check the six digits.'],
  codeExpired: ['الكود انتهت صلاحيته. اطلب كود جديد.', 'That code has expired. Ask for a new one.'],
  codeLocked: ['محاولات كثيرة على الكود ده. اطلب كود جديد.', 'Too many tries on that code. Ask for a new one.'],
  noCode: ['لا يوجد رمز مطلوب لهذا الرقم. اطلب رمزًا أولًا.', 'No code was requested for this number. Ask for one first.'],
  connection: ['تعذر الاتصال. جرّب تاني.', 'Connection failed. Try again.'],
  unavailable: ['الدخول بالرمز غير متاح الآن. حاول مرة أخرى بعد قليل.', 'Code sign-in is unavailable right now. Try again in a moment.'],
  invalidPhone: ['اكتب رقم موبايل صحيح.', 'Enter a valid mobile number.'],
} as const;

export default function MemberCodeLogin({ ar, onSignedIn, phone: phoneProp, onPhoneChange }: Props) {
  const [ownPhone, setOwnPhone] = useState('');
  const phone = phoneProp === undefined ? ownPhone : phoneProp;
  const setPhone = (value: string) => { setOwnPhone(value); onPhoneChange?.(value); };
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [choices, setChoices] = useState<{ id: string; name: string }[]>([]);
  const [account, setAccount] = useState('');
  const codeInput = useRef<HTMLInputElement>(null);

  const t = (pair: readonly [string, string]) => (ar ? pair[0] : pair[1]);
  const say = (key: keyof typeof messages) => t(messages[key]);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  useEffect(() => {
    if (stage === 'code') codeInput.current?.focus();
  }, [stage]);

  async function send() {
    setBusy(true); setError(''); setNotice('');
    try {
      const r = await fetch('/api/member-session/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, ...(account ? { account } : {}) }),
        signal: AbortSignal.timeout(20000),
      });
      const d = (await r.json()) as { ok?: boolean; channel?: string; chooseAccount?: { id: string; name: string }[]; error?: string };
      if (d.chooseAccount) {
        setChoices(d.chooseAccount);
        setError(ar ? 'رقمك مسجل في أكثر من نادٍ. اختر ناديك الأول.' : 'Your number is at more than one club. Choose your club first.');
        return;
      }
      if (r.ok && d.ok) {
        setStage('code');
        setSeconds(60);
        setNotice(t(copy.queued));
        return;
      }
      if (d.error === 'noMember') setError(say('noMember'));
      else if (d.error === 'noChannel') setError(say('noChannel'));
      else if (d.error === 'tooSoon') setError(say('tooSoon'));
      else if (d.error === 'rateLimit') setError(say('rateLimit'));
      else if (d.error === 'invalidPhone') setError(say('invalidPhone'));
      else if (r.status === 503) setError(say('unavailable'));
      else setError(say('connection'));
    } catch {
      setError(say('connection'));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/member-session/code/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
        signal: AbortSignal.timeout(20000),
      });
      if (r.ok) {
        onSignedIn();
        return;
      }
      const d = (await r.json()) as { error?: string };
      if (d.error === 'wrongCode') setError(say('wrongCode'));
      else if (d.error === 'codeExpired') setError(say('codeExpired'));
      else if (d.error === 'codeLocked') setError(say('codeLocked'));
      else if (d.error === 'noCode') setError(say('noCode'));
      else if (d.error === 'noMember') setError(say('noMember'));
      else if (r.status === 429) setError(say('rateLimit'));
      else setError(say('connection'));
    } catch {
      setError(say('connection'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (stage === 'phone') void send(); else void verify(); }}
      style={{ display: 'grid', gap: '10px' }}
    >
      <p style={{ margin: 0, fontSize: '0.9rem', opacity: 0.85 }}>{t(copy.intro)}</p>

      <label>
        {t(copy.phone)}
        <input
          name="code-phone"
          type="tel"
          dir="ltr"
          autoComplete="tel"
          inputMode="tel"
          value={phone}
          maxLength={50}
          placeholder="01… / +20…"
          required
          disabled={busy || stage === 'code'}
          onChange={(e) => { setPhone(e.target.value); setError(''); setNotice(''); setChoices([]); setAccount(''); }}
        />
      </label>

      {choices.length > 0 && (
        <label>
          {ar ? 'اختيار النادي' : 'Choose your club'}
          <select value={account} onChange={(e) => { setAccount(e.target.value); setError(''); }} required>
            <option value="">{ar ? 'اختر النادي' : 'Choose your club'}</option>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}

      {stage === 'code' && (
        <>
          <label>
            {t(copy.code)}
            <input
              ref={codeInput}
              name="code"
              type="text"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              required
              disabled={busy}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
            />
          </label>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="button secondary" disabled={busy || seconds > 0} onClick={() => void send()}>
              {seconds > 0 ? `${t(copy.wait)} ${seconds}` : t(copy.resend)}
            </button>
            <button type="button" className="button secondary" disabled={busy} onClick={() => { setStage('phone'); setCode(''); setNotice(''); setError(''); }}>
              {t(copy.change)}
            </button>
          </div>
        </>
      )}

      {notice && <p role="status" style={{ margin: 0, fontSize: '0.9rem' }}>{notice}</p>}
      {error && <p role="alert" className="member-login-error">{error}</p>}

      <button className="button primary" disabled={busy || (stage === 'code' && code.length !== 6)}>
        {busy ? (stage === 'phone' ? t(copy.sending) : t(copy.verifying)) : stage === 'phone' ? t(copy.send) : t(copy.verify)}
        <ArrowUpRight size={20} />
      </button>
    </form>
  );
}
