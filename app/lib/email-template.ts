// The transactional email bodies: the same navy band, violet accent and footer the
// site uses, in plain table markup so mail clients render it without CSS support.
// Every value that comes from a club is escaped; nothing here decides who receives
// a message, that is the caller's job.
import {latinDigits} from './invoice-pdf.ts';

export type EmailDocument={subject:string;text:string;html:string};

const escapeHtml=(value:unknown)=>String(value??'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  .replace(/"/g,'&quot;').replace(/'/g,'&#39;');

const clean=(value:unknown,max=300)=>latinDigits(String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim()).slice(0,max);

type ShellInput={
  lang:'ar'|'en';
  clubName?:string;
  eyebrow?:string;
  title:string;
  bodyHtml:string;
  bodyText:string;
  preheader?:string;
};

const BRAND='GymEG';
const LOGO_URL='https://gymeg.com/icons/icon-128.png';
const NAVY='#17233C';
const ACCENT='#7C3AED';
const SOFT='#F6F5FA';
const MUTED='#6B6880';
const INK='#232233';

function shell(input:ShellInput):string{
  const rtl=input.lang==='ar';
  const dir=rtl?'rtl':'ltr';
  const align=rtl?'right':'left';
  return `<!DOCTYPE html>
<html lang="${input.lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&display=swap" rel="stylesheet">
<title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;padding:0;background:${SOFT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.preheader??input.title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SOFT};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#ffffff;border-radius:14px;overflow:hidden;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;color:${INK};">
<tr><td style="background:${NAVY};border-bottom:3px solid ${ACCENT};padding:18px 24px;">
<table role="presentation" width="100%"><tr>
<td align="${rtl?'right':'left'}" style="color:#ffffff;font-size:22px;font-weight:800;letter-spacing:-.3px;"><img src="${LOGO_URL}" width="30" height="30" alt="" style="vertical-align:middle;border-radius:8px;margin-${rtl?'left':'right'}:10px;display:inline-block;">${BRAND}</td>
<td align="${rtl?'left':'right'}" style="color:#CFC9E4;font-size:12px;"><bdi dir="ltr">${escapeHtml(input.clubName??'')}</bdi></td>
</tr></table>
</td></tr>
<tr><td dir="${dir}" style="padding:26px 24px 8px;text-align:${align};">
${input.eyebrow?`<div style="color:${ACCENT};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;margin-bottom:8px;">${escapeHtml(input.eyebrow)}</div>`:''}
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.5;font-weight:800;color:${NAVY};">${escapeHtml(input.title)}</h1>
${input.bodyHtml}
</td></tr>
<tr><td style="padding:8px 24px 26px;">
<div style="border-top:1px solid #E7E5EE;margin-top:8px;padding-top:14px;color:${MUTED};font-size:11.5px;line-height:1.9;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;">
<div dir="rtl" style="text-align:right;">صدرت هذه الرسالة من نظام <b>GymEG</b> بالنيابة عن النادي. للاستفسار: <a href="mailto:support@gymeg.com" style="color:${ACCENT};text-decoration:none;">support@gymeg.com</a></div>
<div dir="ltr" style="text-align:left;">Sent by <b>GymEG</b> on behalf of the club. Questions: <a href="mailto:support@gymeg.com" style="color:${ACCENT};text-decoration:none;">support@gymeg.com</a></div>
<div style="margin-top:8px;text-align:center;">
<a href="https://gymeg.com" style="color:${MUTED};text-decoration:none;">gymeg.com</a>
<span style="color:#C9C5D6;"> · </span>
<a href="https://gymeg.com/terms" style="color:${MUTED};text-decoration:none;">الشروط / Terms</a>
<span style="color:#C9C5D6;"> · </span>
<a href="https://gymeg.com/privacy" style="color:${MUTED};text-decoration:none;">الخصوصية / Privacy</a>
</div>
</div>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

function paragraph(text:string,extra=''):string{
  return `<p style="margin:0 0 12px;font-size:14px;line-height:1.9;color:${INK};${extra}">${text}</p>`;
}

function button(label:string,href:string):string{
  return `<div style="margin:18px 0 6px;"><a href="${escapeHtml(href)}" style="display:inline-block;background:${ACCENT};color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 22px;border-radius:9px;">${escapeHtml(label)}</a></div>`;
}

function factTable(rows:{label:string;value:string}[],rtl:boolean):string{
  const align=rtl?'right':'left';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="${rtl?'rtl':'ltr'}" style="background:${SOFT};border-radius:10px;margin:6px 0 16px;">
${rows.map((row)=>`<tr>
<td align="${align}" style="padding:9px 14px;color:${MUTED};font-size:12.5px;white-space:nowrap;">${escapeHtml(row.label)}</td>
<td align="${rtl?'left':'right'}" style="padding:9px 14px;color:${INK};font-size:13px;font-weight:700;direction:ltr;text-align:${rtl?'left':'right'};">${escapeHtml(row.value)}</td>
</tr>`).join('\n')}
</table>`;
}

/** A new club: the owner gets the welcome, in Arabic and English in one message. */
export function welcomeEmail(input:{clubName:string;ownerName?:string;trialEnd?:string}):EmailDocument{
  const club=clean(input.clubName,120);
  const owner=clean(input.ownerName??'',80);
  const subject='أهلاً بك في GymEG — ناديك جاهز / Welcome to GymEG, your club is ready';
  const arabicMonth=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const englishMonth=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const iso=/^(\d{4})-(\d{2})-(\d{2})/.exec(clean(input.trialEnd??'',10));
  const arDate=iso?`${Number(iso[3])} ${arabicMonth[Number(iso[2])-1]} ${iso[1]}`:'';
  const enDate=iso?`${Number(iso[3])} ${englishMonth[Number(iso[2])-1]} ${iso[1]}`:'';
  const trialAr=arDate?`، وبتنتهي ${arDate}`:'';
  const trialEn=enDate?`, ending ${enDate}`:'';
  const bodyHtml=[
    `<div dir="rtl" style="text-align:right;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;">`,
    `<p style="margin:0 0 12px;font-size:15px;line-height:1.95;color:${INK};">مرحبًا ${escapeHtml(owner)}،</p>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.95;color:${INK};">نادي «<bdi dir="ltr">${escapeHtml(club)}</bdi>» جاهز على GymEG. تجربتك المجانية 30 يوم، من غير كارت ومن غير التزام${trialAr}.</p>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.95;color:${INK};">أول 3 خطوات: أضف فرعك وباقاتك من الإعدادات، وسجّل أول أعضاء أو استوردهم، واربط رقم واتساب النادي.</p>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.95;color:${INK};">ولو عايز، ردّ على الرسالة دي وأنا أعملك مكالمة 10 دقايق نمشي فيها الإعداد خطوة بخطوة.</p>`,
    `<p style="margin:0 0 4px;font-size:14px;line-height:1.95;color:${NAVY};font-weight:700;">فريق GymEG · <a href="mailto:support@gymeg.com" style="color:${ACCENT};text-decoration:none;">support@gymeg.com</a></p>`,
    `<p style="margin:10px 0 0;font-size:12.5px;line-height:1.9;color:${MUTED};">ملاحظة: اسم النادي على حسابك مكتوب «<bdi dir="ltr">${escapeHtml(club)}</bdi>». لو ده بالغلط، قوللي وأنا أعدله.</p>`,
    `</div>`,
    `<div style="border-top:1px solid #E7E5EE;margin:20px 0 18px;"></div>`,
    `<div dir="ltr" style="text-align:left;font-family:'Cairo','Segoe UI',Tahoma,Arial,sans-serif;">`,
    `<h2 style="margin:0 0 12px;font-size:19px;line-height:1.6;font-weight:800;color:${NAVY};">Welcome to GymEG, your club is ready</h2>`,
    `<p style="margin:0 0 12px;font-size:15px;line-height:1.95;color:${INK};">Hi ${escapeHtml(owner)},</p>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.95;color:${INK};">Your club <bdi dir="ltr">${escapeHtml(club)}</bdi> is set up on GymEG. The free trial is 30 days, no card and no commitment${trialEn}.</p>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.95;color:${INK};">First three steps: add your branch and plans in settings, register or import your first members, and link the club WhatsApp number.</p>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.95;color:${INK};">If you would like, reply to this email and I will do a 10-minute walkthrough with you.</p>`,
    `<p style="margin:0 0 4px;font-size:14px;line-height:1.95;color:${NAVY};font-weight:700;">The GymEG team · <a href="mailto:support@gymeg.com" style="color:${ACCENT};text-decoration:none;">support@gymeg.com</a></p>`,
    `<p style="margin:10px 0 0;font-size:12.5px;line-height:1.9;color:${MUTED};">One note: the club name on your account reads "<bdi dir="ltr">${escapeHtml(club)}</bdi>". If that was a slip, tell me and I will change it.</p>`,
    `</div>`,
  ].join('\n');
  const text=[
    `مرحبًا ${owner}،`,
    `نادي «${club}» جاهز على GymEG. تجربتك المجانية 30 يوم، من غير كارت ومن غير التزام${trialAr}.`,
    'أول 3 خطوات: أضف فرعك وباقاتك من الإعدادات، وسجّل أول أعضاء أو استوردهم، واربط رقم واتساب النادي.',
    'ولو عايز، ردّ على الرسالة دي وأنا أعملك مكالمة 10 دقايق نمشي فيها الإعداد خطوة بخطوة.',
    'فريق GymEG · support@gymeg.com',
    `ملاحظة: اسم النادي على حسابك مكتوب «${club}». لو ده بالغلط، قوللي وأنا أعدله.`,
    '',
    `Hi ${owner},`,
    `Your club <bdi dir="ltr">${escapeHtml(club)}</bdi> is set up on GymEG. The free trial is 30 days, no card and no commitment${trialEn}.`,
    'First three steps: add your branch and plans in settings, register or import your first members, and link the club WhatsApp number.',
    'If you would like, reply to this email and I will do a 10-minute walkthrough with you.',
    'The GymEG team · support@gymeg.com',
    `One note: the club name on your account reads "${club}". If that was a slip, tell me and I will change it.`,
  ].join('\n');
  return {subject,text,html:shell({lang:'ar',clubName:club,title:'أهلاً بك في GymEG',bodyHtml,bodyText:text,preheader:`نادي ${club} جاهز على GymEG — تجربتك 30 يوم`})};
}

export type InvoiceEmailInput={
  lang:'ar'|'en';
  clubName:string;
  branchName?:string;
  memberName:string;
  invoiceNumber:string;
  invoiceTitle:string;
  total:string;
  paid:string;
  remaining:string;
  due:string;
  link?:string;
  promo?:string;
};

export function invoiceEmail(input:InvoiceEmailInput):EmailDocument{
  const rtl=input.lang==='ar';
  const club=clean(input.clubName,120);
  const subject=rtl
    ? `فاتورة ${club} — ${clean(input.invoiceTitle,80)} (${input.total})`
    : `Invoice from ${club} — ${clean(input.invoiceTitle,80)} (${input.total})`;
  const rows=rtl
    ?[
      {label:'رقم الفاتورة',value:input.invoiceNumber},
      {label:'العضو',value:input.memberName},
      {label:'البيان',value:input.invoiceTitle},
      ...(input.promo?[{label:'العرض',value:input.promo}]:[]),
      {label:'الإجمالي',value:input.total},
      {label:'المدفوع',value:input.paid},
      {label:'المتبقي',value:input.remaining},
      {label:'تاريخ الاستحقاق',value:input.due},
    ]
    :[
      {label:'Invoice number',value:input.invoiceNumber},
      {label:'Member',value:input.memberName},
      {label:'Description',value:input.invoiceTitle},
      ...(input.promo?[{label:'Offer',value:input.promo}]:[]),
      {label:'Total',value:input.total},
      {label:'Paid',value:input.paid},
      {label:'Remaining',value:input.remaining},
      {label:'Due date',value:input.due},
    ];
  const bodyHtml=[
    paragraph(rtl
      ?`مرحباً ${escapeHtml(clean(input.memberName,80))}،<br>مرفق ملف PDF بفاتورتك من <b>${escapeHtml(club)}</b>.`
      :`Hi ${escapeHtml(clean(input.memberName,80))},<br>Your invoice PDF from <b>${escapeHtml(club)}</b> is attached.`),
    factTable(rows,rtl),
    input.link?button(rtl?'عرض الفاتورة أونلاين':'View invoice online',input.link):'',
    paragraph(rtl
      ?'لو المبلغ المتبقي غير صحيح أو محتاج توضيح، تواصل مع إدارة النادي.'
      :'If the remaining amount looks wrong or you need clarification, contact the club.',`color:${MUTED};font-size:12.5px;`),
  ].join('\n');
  const text=[
    ...(rtl?[`مرحباً ${input.memberName}،`,`مرفق فاتورتك من ${club}.`]:[`Hi ${input.memberName},`,`Your invoice from ${club} is attached.`]),
    ...rows.map((row)=>`${row.label}: ${row.value}`),
    ...(input.link?[`${rtl?'رابط الفاتورة':'Invoice link'}: ${input.link}`]:[]),
  ].join('\n');
  return {
    subject,
    text,
    html:shell({lang:rtl?'ar':'en',clubName:club,eyebrow:rtl?'فاتورة':'Invoice',title:rtl?'فاتورتك جاهزة':`Your invoice ${input.invoiceNumber}`,bodyHtml,bodyText:text,preheader:`${input.invoiceNumber} · ${input.total}`}),
  };
}

export type ReceiptEmailInput={
  lang:'ar'|'en';
  clubName:string;
  memberName:string;
  amount:string;
  method:string;
  day:string;
  reference:string;
  remaining:string;
  invoiceTitle?:string;
  link?:string;
};

export function receiptEmail(input:ReceiptEmailInput):EmailDocument{
  const rtl=input.lang==='ar';
  const club=clean(input.clubName,120);
  const subject=rtl?`إيصال دفع ${club} — ${input.amount}`:`Payment receipt ${club} — ${input.amount}`;
  const rows=rtl
    ?[
      {label:'العضو',value:input.memberName},
      {label:'المبلغ المدفوع',value:input.amount},
      {label:'طريقة الدفع',value:input.method},
      {label:'التاريخ',value:input.day},
      {label:'رقم العملية',value:input.reference},
      ...(input.invoiceTitle?[{label:'الفاتورة',value:input.invoiceTitle}]:[]),
      {label:'المتبقي',value:input.remaining},
    ]
    :[
      {label:'Member',value:input.memberName},
      {label:'Amount paid',value:input.amount},
      {label:'Method',value:input.method},
      {label:'Date',value:input.day},
      {label:'Reference',value:input.reference},
      ...(input.invoiceTitle?[{label:'Invoice',value:input.invoiceTitle}]:[]),
      {label:'Remaining',value:input.remaining},
    ];
  const bodyHtml=[
    paragraph(rtl
      ?`مرحباً ${escapeHtml(clean(input.memberName,80))}،<br>تم تسجيل دفعتك في <b>${escapeHtml(club)}</b>. الإيصال مرفق كملف PDF.`
      :`Hi ${escapeHtml(clean(input.memberName,80))},<br>Your payment to <b>${escapeHtml(club)}</b> is recorded. The receipt PDF is attached.`),
    factTable(rows,rtl),
    input.link?button(rtl?'عرض التفاصيل':'View details',input.link):'',
  ].join('\n');
  const text=[
    ...(rtl?[`مرحباً ${input.memberName}،`,`تم تسجيل دفعتك في ${club}.`]:[`Hi ${input.memberName},`,`Your payment to ${club} is recorded.`]),
    ...rows.map((row)=>`${row.label}: ${row.value}`),
  ].join('\n');
  return {
    subject,
    text,
    html:shell({lang:rtl?'ar':'en',clubName:club,eyebrow:rtl?'إيصال دفع':'Receipt',title:rtl?`تم استلام دفعتك ${input.amount}`:`Payment received ${input.amount}`,bodyHtml,bodyText:text,preheader:`${input.amount} · ${input.method}`}),
  };
}
