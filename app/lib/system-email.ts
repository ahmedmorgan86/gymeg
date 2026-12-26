// System email: the platform's own transactional mail, sent from support@gymeg.com
// through the Brevo relay, alongside WhatsApp rather than instead of it.
//
//  · Credentials come from the environment when it carries them, otherwise from one
//    platform row that is readable only through a database function (see the
//    migration): no club query, API response or client payload can carry the key.
//  · Sending never throws into a write path: a mail failure is logged and the
//    invoice or payment the club just saved stays saved.
//  · Only a member who gave an email address receives invoice and receipt mail, and
//    demo members never do.
import type {GymState, Member, Payment} from './domain.ts';
import type {Invoice} from './extensions.ts';
import {invoiceOutstanding} from './member-ledger.ts';
import {buildInvoicePdf, isRightToLeft, moneyFormatter} from './invoice-pdf.ts';
import {invoiceEmail, receiptEmail, welcomeEmail} from './email-template.ts';
import {sendMail, validAddress, type MailAttachment} from './smtp-client.ts';
import {signInvoiceLink} from './invoice-link.ts';
import {siteOrigin} from './seo.ts';
import {displayMemberPhone} from './member-phone-format.ts';

export type SystemEmailSettings={
  enabled:boolean;
  from:string;
  fromName:string;
  replyTo:string;
  host:string;
  port:number;
  user:string;
  pass:string;
};

export type SystemEmailKind='welcome'|'invoice'|'receipt';

const CACHE_MS=5*60_000;
let cache:{value:SystemEmailSettings|null;expires:number}|null=null;
export function clearSystemEmailCache(){cache=null;}

const text=(value:unknown,max=200)=>(typeof value==='string'?value.trim().slice(0,max):'');

function parseSettings(payload:unknown):SystemEmailSettings|null{
  if(!payload||typeof payload!=='object')return null;
  const row=payload as Record<string,unknown>;
  const user=text(row.smtpUser);
  const pass=text(row.smtpPassword,400);
  if(!user||!pass)return null;
  const port=Number(row.port);
  return{
    enabled:row.enabled!==false,
    from:validAddress(row.from)?String(row.from):'support@gymeg.com',
    fromName:text(row.fromName,80)||'GymEG',
    replyTo:validAddress(row.replyTo)?String(row.replyTo):'support@gymeg.com',
    host:text(row.host,120)||'smtp-relay.brevo.com',
    port:Number.isInteger(port)&&port>0&&port<65536?port:587,
    user,
    pass,
  };
}

function settingsFromEnv():SystemEmailSettings|null{
  const user=text(process.env.SYSTEM_EMAIL_SMTP_USER);
  const pass=text(process.env.SYSTEM_EMAIL_SMTP_PASSWORD,400);
  if(!user||!pass)return null;
  return parseSettings({
    smtpUser:user,
    smtpPassword:pass,
    enabled:process.env.SYSTEM_EMAIL_ENABLED!=='0',
    from:process.env.SYSTEM_EMAIL_FROM,
    fromName:process.env.SYSTEM_EMAIL_FROM_NAME,
    replyTo:process.env.SYSTEM_EMAIL_REPLY_TO,
    host:process.env.SYSTEM_EMAIL_SMTP_HOST,
    port:process.env.SYSTEM_EMAIL_SMTP_PORT,
  });
}

/** The platform's mail settings, cached for five minutes so a busy desk is not one query per invoice. */
export async function systemEmailSettings():Promise<SystemEmailSettings|null>{
  if(cache&&cache.expires>Date.now())return cache.value;
  let value=settingsFromEnv();
  if(!value){
    try{
      const {getPool}=await import('./database.ts');
      const result=await getPool().query('SELECT gymos.system_email_config() AS payload');
      value=parseSettings((result.rows[0] as {payload?:unknown}|undefined)?.payload);
    }catch(error){
      console.warn(JSON.stringify({evt:'system_email_config_unavailable',error:error instanceof Error?error.message.slice(0,120):'unknown'}));
      value=null;
    }
  }
  cache={value,expires:Date.now()+CACHE_MS};
  return value;
}

const maskAddress=(address:string)=>{
  const [name,domain]=address.split('@');
  return `${name.slice(0,1)}***@${domain??''}`;
};

export type DeliverInput={
  kind:SystemEmailKind;
  to:string;
  subject:string;
  text:string;
  html:string;
  attachments?:MailAttachment[];
  owner?:string;
};

/** Sends one message. Returns whether the relay accepted it; never throws. */
export async function deliverSystemEmail(input:DeliverInput):Promise<boolean>{
  const settings=await systemEmailSettings();
  if(!settings){
    console.info(JSON.stringify({evt:'system_email_skipped',kind:input.kind,reason:'notConfigured'}));
    return false;
  }
  if(!settings.enabled){
    console.info(JSON.stringify({evt:'system_email_skipped',kind:input.kind,reason:'disabled'}));
    return false;
  }
  if(!validAddress(input.to)){
    console.warn(JSON.stringify({evt:'system_email_skipped',kind:input.kind,reason:'recipient'}));
    return false;
  }
  try{
    await sendMail({host:settings.host,port:settings.port,user:settings.user,pass:settings.pass,timeoutMs:15_000},{
      from:{address:settings.from,name:settings.fromName},
      to:[input.to],
      replyTo:settings.replyTo,
      subject:input.subject,
      text:input.text,
      html:input.html,
      attachments:input.attachments,
      headers:{'X-GymEG-Kind':input.kind},
    });
    console.info(JSON.stringify({evt:'system_email_sent',kind:input.kind,to:maskAddress(input.to)}));
    return true;
  }catch(error){
    console.warn(JSON.stringify({evt:'system_email_failed',kind:input.kind,to:maskAddress(input.to),error:error instanceof Error?error.message.slice(0,160):'unknown'}));
    return false;
  }
}

export function memberEmail(member:Member|undefined):string|null{
  const value=text((member as {email?:unknown}|undefined)?.email,200).toLowerCase();
  return validAddress(value)?value:null;
}

const displayDay=(day:string)=>{
  const iso=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(day??''));
  return iso?`${iso[3]}/${iso[2]}/${iso[1]}`:String(day??'');
};

const methodLabel=(method:string,ar:boolean)=>{
  if(method==='cash')return ar?'نقدي':'Cash';
  if(method==='card')return ar?'بطاقة':'Card';
  if(method==='transfer')return ar?'تحويل':'Transfer';
  return method;
};

const safeFilePart=(value:string)=>String(value??'').replace(/[^A-Za-z0-9_-]+/g,'').slice(0,40)||'document';

const memberLanguage=(member:Member):'ar'|'en'=>(member.waLang==='en'?'en':'ar');

function invoiceLink(owner:string,branch:string,invoice:string):string|undefined{
  try{
    return `${siteOrigin()}/inv/${signInvoiceLink(owner,branch,invoice)}`;
  }catch{
    return undefined;
  }
}

export type WorkspaceEmailInput={owner:string;before:GymState;after:GymState};

const MAX_PER_WRITE=3;

/**
 * Emails the invoices and payments a write just created. Called after the write is
 * saved, so nothing here can undo or delay it.
 */
export async function systemEmailForWorkspaceWrite(input:WorkspaceEmailInput):Promise<void>{
  const {owner,after}=input;
  const settings=await systemEmailSettings();
  if(!settings||!settings.enabled)return;
  const beforeInvoices=new Set((input.before.invoices??[]).map((invoice)=>invoice.id));
  const beforePayments=new Set(input.before.payments.map((payment)=>payment.id));
  const newInvoices=(after.invoices??[]).filter((invoice)=>!beforeInvoices.has(invoice.id)&&!invoice.voided).slice(0,MAX_PER_WRITE);
  const newPayments=after.payments.filter((payment)=>!beforePayments.has(payment.id)&&!payment.voided).slice(0,MAX_PER_WRITE);
  for(const invoice of newInvoices)await sendInvoiceEmail(owner,after,invoice);
  for(const payment of newPayments)await sendReceiptEmail(owner,after,payment);
}

export async function sendInvoiceEmail(owner:string,state:GymState,invoice:Invoice):Promise<boolean>{
  const member=state.members.find((candidate)=>candidate.id===invoice.member&&candidate.branch===invoice.branch);
  if(!member||member.demo)return false;
  const to=memberEmail(member);
  if(!to)return false;
  const ar=memberLanguage(member)==='ar';
  const money=moneyFormatter(state.settings.currency);
  const outstanding=invoiceOutstanding(state,invoice);
  const paid=invoice.total-outstanding;
  const branch=state.branches.find((item)=>item.id===invoice.branch)?.name;
  const applied=(invoice.allocations??[])
    .map((allocation)=>state.payments.find((payment)=>payment.id===allocation.payment&&!payment.voided))
    .filter((payment):payment is Payment=>Boolean(payment))
    .map((payment)=>({amount:payment.minor,method:payment.method,day:payment.day}));
  const link=invoiceLink(owner,invoice.branch,invoice.id);
  const body=invoiceEmail({
    lang:ar?'ar':'en',
    clubName:state.settings.name,
    branchName:branch,
    memberName:member.name,
    invoiceNumber:invoice.id.slice(0,12).toUpperCase(),
    invoiceTitle:invoice.title,
    total:money(invoice.total),
    paid:money(paid),
    remaining:money(outstanding),
    due:displayDay(invoice.due),
    link,
    promo:invoice.pricing?.promo?.code,
  });
  let attachment:MailAttachment|undefined;
  try{
    const pdf=await buildInvoicePdf({
      kind:'invoice',
      lang:ar?'ar':'en',
      currency:state.settings.currency,
      club:{name:state.settings.name,branch},
      member:{name:member.name,phone:displayMemberPhone(member.phone),membershipNumber:member.membershipNumber,email:to},
      invoice:{id:invoice.id.slice(0,12).toUpperCase(),title:invoice.title,total:invoice.total,due:invoice.due,issuedAt:invoice.at,discount:invoice.pricing?.discount,promo:invoice.pricing?.promo?.code,voided:invoice.voided},
      payments:applied,
      outstanding,
      link,
    });
    attachment={filename:`GymEG-Invoice-${safeFilePart(invoice.id)}.pdf`,contentType:'application/pdf',content:Buffer.from(pdf)};
  }catch(error){
    console.warn(JSON.stringify({evt:'system_email_pdf_failed',kind:'invoice',error:error instanceof Error?error.message.slice(0,120):'unknown'}));
  }
  return deliverSystemEmail({kind:'invoice',to,owner,subject:body.subject,text:body.text,html:body.html,attachments:attachment?[attachment]:undefined});
}

export async function sendReceiptEmail(owner:string,state:GymState,payment:Payment):Promise<boolean>{
  const member=state.members.find((candidate)=>candidate.id===payment.member&&candidate.branch===payment.branch);
  if(!member||member.demo)return false;
  const to=memberEmail(member);
  if(!to)return false;
  const ar=memberLanguage(member)==='ar';
  const money=moneyFormatter(state.settings.currency);
  const invoice=(state.invoices??[]).find((candidate)=>!candidate.voided&&candidate.allocations?.some((allocation)=>allocation.payment===payment.id));
  const outstanding=invoice?invoiceOutstanding(state,invoice):0;
  const link=invoice?invoiceLink(owner,invoice.branch,invoice.id):undefined;
  const body=receiptEmail({
    lang:ar?'ar':'en',
    clubName:state.settings.name,
    memberName:member.name,
    amount:money(payment.minor),
    method:methodLabel(payment.method,ar),
    day:displayDay(payment.day),
    reference:payment.id.slice(0,12).toUpperCase(),
    remaining:money(outstanding),
    invoiceTitle:invoice?.title,
    link,
  });
  let attachment:MailAttachment|undefined;
  try{
    const pdf=await buildInvoicePdf({
      kind:'receipt',
      lang:ar?'ar':'en',
      currency:state.settings.currency,
      club:{name:state.settings.name,branch:state.branches.find((item)=>item.id===payment.branch)?.name},
      member:{name:member.name,phone:displayMemberPhone(member.phone),membershipNumber:member.membershipNumber,email:to},
      invoice:{id:(invoice?.id??payment.id).slice(0,12).toUpperCase(),title:invoice?.title??member.name,total:invoice?.total??payment.minor,due:payment.day,issuedAt:payment.day},
      payments:[],
      outstanding,
      receipt:{amount:payment.minor,method:payment.method,day:payment.day,reference:payment.id.slice(0,12).toUpperCase(),invoiceTitle:invoice?.title},
      link,
    });
    attachment={filename:`GymEG-Receipt-${safeFilePart(payment.id)}.pdf`,contentType:'application/pdf',content:Buffer.from(pdf)};
  }catch(error){
    console.warn(JSON.stringify({evt:'system_email_pdf_failed',kind:'receipt',error:error instanceof Error?error.message.slice(0,120):'unknown'}));
  }
  return deliverSystemEmail({kind:'receipt',to,owner,subject:body.subject,text:body.text,html:body.html,attachments:attachment?[attachment]:undefined});
}

/** The welcome mail for a club that was just created. */
export async function sendWelcomeEmail(input:{to:string;clubName:string;ownerName?:string}):Promise<boolean>{
  if(!validAddress(input.to))return false;
  const body=welcomeEmail({clubName:input.clubName,ownerName:input.ownerName});
  return deliverSystemEmail({kind:'welcome',to:input.to,subject:body.subject,text:body.text,html:body.html});
}

export const __testables={parseSettings,memberLanguage,isRightToLeft};
