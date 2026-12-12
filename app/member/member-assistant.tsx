"use client";
import {useState} from 'react';
import {Sparkles,X} from 'lucide-react';
import {displayDate,displayDateTime} from '../lib/display-date';

/** The member's own questions, answered from the data this screen already holds: no model call,
 *  no network, no dead ends. Each answer ends in the real next step for that member. */
type Data = {
  member: {name: string; expires: string; card?: string | null};
  membership: {outstanding: number; credit: number; issue: string | null};
  visits: {id: string; at: string; activeAt?: string; leftAt?: string}[];
  payments: {id: string; minor: number; day: string; voided: boolean}[];
  invoices: {id: string; total: number; due: string; voided?: boolean}[];
  gym: {name: string; timezone?: string};
  branch?: {name?: string} | null;
  occupancy?: number;
};

export default function MemberAssistant({data, ar}: {data: Data; ar: boolean}) {
  const t = (a: string, e: string) => (ar ? a : e);
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState<{q: string; a: string} | null>(null);
  const [hint, setHint] = useState(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem('gymos.member.assistant.hint') !== '1';
    } catch {
      return false;
    }
  });
  function dismissHint() {
    setHint(false);
    try { localStorage.setItem('gymos.member.assistant.hint', '1'); } catch {}
  }
  const money = (minor: number) => new Intl.NumberFormat('en-GB', {style: 'currency', currency: 'EGP', maximumFractionDigits: minor % 100 ? 2 : 0}).format(minor / 100);
  const tz = data.gym.timezone ?? 'Africa/Cairo';
  const lastVisit = [...data.visits].sort((a, b) => Date.parse(b.activeAt ?? b.at ?? '') - Date.parse(a.activeAt ?? a.at ?? ''))[0];
  const paid = data.payments.filter((p) => !p.voided);

  const questions: {q: string; a: () => string}[] = [
    {
      q: t('امتى ينتهي اشتراكي؟', 'When does my membership end?'),
      a: () => t(
        `اشتراكك ساري حتى ${displayDate(data.member.expires)}. لو محتاج تجديد، كلّم استقبال ${data.gym.name} أو اطلبه من صفحة مدفوعاتي.`,
        `Your membership runs to ${displayDate(data.member.expires)}. To renew, ask reception at ${data.gym.name} or do it from the payments screen.`
      ),
    },
    {
      q: t('حضرت كام مرة؟', 'How many times have I visited?'),
      a: () => lastVisit
        ? t(
            `عندك ${data.visits.length} زيارة مسجلة، وآخرها ${displayDateTime(lastVisit.activeAt ?? lastVisit.at ?? '', ar, tz)}. سجل الحضور كامل في تبويب حضوري.`,
            `You have ${data.visits.length} recorded visits, the last on ${displayDateTime(lastVisit.activeAt ?? lastVisit.at ?? '', ar, tz)}. The full log is in the Attendance tab.`
          )
        : t('لا يوجد حضور مسجل بعد. أول زيارة تتسجل من الاستقبال أو بالكارت.', 'No visits recorded yet. Your first one is recorded at reception or by card.'),
    },
    {
      q: t('عليّا كام؟', 'What do I owe?'),
      a: () => data.membership.outstanding > 0
        ? t(
            `المتبقي في الفواتير ${money(data.membership.outstanding)}. التفاصيل في تبويب مدفوعاتي، والسداد من الاستقبال أو أونلاين لو متاح.`,
            `You have ${money(data.membership.outstanding)} outstanding. Details are in the Payments tab; pay at reception or online when available.`
          )
        : t('مفيش مبلغ مستحق عليك دلوقتي. رصيدك المقدم ' + money(data.membership.credit) + '.', 'Nothing is outstanding right now. Your advance credit is ' + money(data.membership.credit) + '.'),
    },
    {
      q: t('إيه آخر مدفوعاتي؟', 'What are my last payments?'),
      a: () => paid.length
        ? t(
            `آخر دفعة ${money(paid[paid.length - 1].minor)} بتاريخ ${displayDate(paid[paid.length - 1].day)}. عندك ${paid.length} دفعة مسجلة، والملغاة ظاهرة في نفس التبويب.`,
            `Your last payment was ${money(paid[paid.length - 1].minor)} on ${displayDate(paid[paid.length - 1].day)}. You have ${paid.length} recorded payments; voided ones are shown in the same tab.`
          )
        : t('لا توجد مدفوعات مسجلة بعد.', 'No payments recorded yet.'),
    },
    {
      q: t('فين كارت الدخول؟', 'Where is my entry pass?'),
      a: () => data.member.card
        ? t('كارتك جاهز: من زر «كارت الدخول» في الرئيسية، وفيه الباركود اللي بيتقرأ على البوابة.', 'Your pass is ready from the «Entry pass» button on the home screen; it carries the barcode the gate reads.')
        : t('مفيش كارت متاح لحسابك. اطلب إصداره من استقبال النادي.', 'No pass is issued for your account yet. Ask the club reception to issue one.'),
    },
  ];

  if (!open) {
    return (
      <div className="member-assistant">
        {hint && (
          <div className="member-assistant-hint" role="note">
            <span className="member-assistant-hint-mark" aria-hidden="true" />
            <div>
              <b>{t('مساعد GymEG', 'GymEG assistant')}</b>
              <span>{t('اسألني عن اشتراكك وحضورك ومدفوعاتك، وأنا أجاوبك من بياناتك.', 'Ask me about your membership, visits and payments; I answer from your own data.')}</span>
            </div>
            <button type="button" aria-label={t('إغلاق التوضيح', 'Dismiss the tip')} onClick={dismissHint}><X size={14} /></button>
          </div>
        )}
        <button
          type="button"
          className="member-assistant-pill"
          onClick={() => { dismissHint(); setOpen(true); }}
        >
          <Sparkles size={18} aria-hidden="true" />
          <span>{t('مساعد GymEG', 'GymEG assistant')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="member-assistant">
    <section className="member-assistant-panel" aria-label={t('مساعد GymEG', 'GymEG assistant')}>
      <header>
        <b>{t('مساعد GymEG', 'GymEG assistant')}</b>
        <button type="button" aria-label={t('إغلاق', 'Close')} onClick={() => setOpen(false)}><X size={16} /></button>
      </header>
      <p className="member-assistant-lead">
        {t('أسئلة من حسابك مباشرة. مفيش تخمين ومفيش وعود.', 'Questions answered straight from your account. No guesses, no promises.')}
      </p>
      <div className="member-assistant-chips">
        {questions.map((item) => (
          <button key={item.q} type="button" onClick={() => setAnswer({q: item.q, a: item.a()})}>{item.q}</button>
        ))}
      </div>
      {answer && (
        <div className="member-assistant-answer" role="status">
          <small>{answer.q}</small>
          <p>{answer.a}</p>
        </div>
      )}
    </section>
    </div>
  );
}
