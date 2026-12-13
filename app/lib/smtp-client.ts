// A small SMTP client for the platform's transactional mail (Brevo relay).
// It speaks just enough of RFC 5321 to deliver one message over STARTTLS with
// AUTH LOGIN: greeting, EHLO, STARTTLS, AUTH, MAIL, RCPT, DATA, QUIT. Anything
// unexpected fails loudly with the server's reply so a caller can log it.
// No dependency is added to the bundle and no message is ever retried here.
import {connect as netConnect, type Socket} from 'node:net';
import {connect as tlsConnect, type TLSSocket} from 'node:tls';
import {randomUUID} from 'node:crypto';

export type SmtpConfig={host:string;port:number;user:string;pass:string;timeoutMs?:number};
export type MailAttachment={filename:string;contentType:string;content:Buffer};
export type OutgoingMail={
  from:{address:string;name?:string};
  to:string[];
  replyTo?:string;
  subject:string;
  text:string;
  html?:string;
  attachments?:MailAttachment[];
  headers?:Record<string,string>;
};

const DEFAULT_TIMEOUT_MS=20_000;
const address=/^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
/** A single header value can never carry CR/LF, so a header can never be split. */
const headerSafe=(value:string)=>String(value).replace(/[\r\n]+/g,' ').trim();

export function validAddress(value:unknown):value is string{
  return typeof value==='string'&&value.length<=254&&address.test(value);
}

/** RFC 2047 encoded-word for headers that may hold Arabic. Plain ASCII stays readable. */
export function encodeHeaderValue(value:string):string{
  const text=headerSafe(value);
  if(/^[\x20-\x7e]*$/.test(text))return text;
  return `=?UTF-8?B?${Buffer.from(text,'utf8').toString('base64')}?=`;
}

function base64Lines(buffer:Buffer):string{
  return (buffer.toString('base64').match(/.{1,76}/g)??[]).join('\r\n');
}

function foldAddress(address:string,name?:string):string{
  return name?`${encodeHeaderValue(name)} <${address}>`:`<${address}>`;
}

export function buildMimeMessage(mail:OutgoingMail,now=new Date()):Buffer{
  if(!validAddress(mail.from.address))throw new Error('invalidFrom');
  if(!mail.to.length||mail.to.some((to)=>!validAddress(to)))throw new Error('invalidTo');
  const mixed='gymeg-mixed-'+randomUUID();
  const alternative='gymeg-alt-'+randomUUID();
  const headers:string[]=[
    `Date: ${now.toUTCString()}`,
    `From: ${foldAddress(mail.from.address,mail.from.name)}`,
    `To: ${mail.to.map((to)=>`<${to}>`).join(', ')}`,
    `Subject: ${encodeHeaderValue(mail.subject)}`,
    `Message-ID: <${randomUUID()}@${mail.from.address.split('@')[1]}>`,
    'MIME-Version: 1.0',
    ...(mail.replyTo&&validAddress(mail.replyTo)?[`Reply-To: <${mail.replyTo}>`]:[]),
    ...Object.entries(mail.headers??{}).map(([key,value])=>`${headerSafe(key).replace(/[^A-Za-z0-9-]/g,'')}: ${headerSafe(value)}`),
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
  ];
  const parts:string[]=[
    `--${mixed}`,
    `Content-Type: multipart/alternative; boundary="${alternative}"`,
    '',
    `--${alternative}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(Buffer.from(mail.text,'utf8')),
    `--${alternative}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(Buffer.from(mail.html??`<pre>${mail.text}</pre>`,'utf8')),
    `--${alternative}--`,
  ];
  for(const file of mail.attachments??[]){
    parts.push(
      `--${mixed}`,
      `Content-Type: ${headerSafe(file.contentType)}; name="${headerSafe(file.filename).replace(/"/g,'')}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${headerSafe(file.filename).replace(/"/g,'')}"`,
      '',
      base64Lines(file.content),
    );
  }
  parts.push(`--${mixed}--`);
  return Buffer.from(headers.concat('',parts.join('\r\n'),'').join('\r\n'),'utf8');
}

type Reply={code:number;lines:string[]};
class LineReader{
  private buffer='';
  private failure:Error|null=null;
  private waiter:{resolve:(line:string)=>void;reject:(error:Error)=>void}|null=null;
  constructor(socket:Socket|TLSSocket){
    // No setEncoding: the plain socket is handed to TLS, which needs its raw bytes.
    socket.on('data',(chunk:Buffer|string)=>{this.buffer+=typeof chunk==='string'?chunk:chunk.toString('utf8');this.pump();});
    socket.on('error',(error:Error)=>this.fail(error));
    socket.on('close',()=>this.fail(new Error('smtpClosed')));
  }
  private pump(){
    while(this.waiter&&this.buffer.includes('\r\n')){
      const index=this.buffer.indexOf('\r\n');
      const line=this.buffer.slice(0,index);
      this.buffer=this.buffer.slice(index+2);
      const waiter=this.waiter;this.waiter=null;waiter.resolve(line);
    }
  }
  private fail(error:Error){
    this.failure=error;
    const waiter=this.waiter;this.waiter=null;waiter?.reject(error);
  }
  next(deadline:number):Promise<string>{
    if(this.failure)return Promise.reject(this.failure);
    const index=this.buffer.indexOf('\r\n');
    if(index>=0){const value=this.buffer.slice(0,index);this.buffer=this.buffer.slice(index+2);return Promise.resolve(value);}
    const remaining=deadline-Date.now();
    if(remaining<=0)return Promise.reject(new Error('smtpTimeout'));
    return new Promise<string>((resolve,reject)=>{
      const timer=setTimeout(()=>{this.waiter=null;reject(new Error('smtpTimeout'));},remaining);
      timer.unref?.();
      this.waiter={
        resolve:(value)=>{clearTimeout(timer);resolve(value);},
        reject:(error)=>{clearTimeout(timer);reject(error);},
      };
    });
  }
}

async function readReply(reader:LineReader,deadline:number):Promise<Reply>{
  const lines:string[]=[];
  for(;;){
    const line=await reader.next(deadline);
    if(!/^\d{3}[ -]/.test(line))throw new Error('smtpProtocol');
    lines.push(line);
    if(line[3]===' ')return {code:Number(line.slice(0,3)),lines};
  }
}

/**
 * Delivers one message. Resolves with the accepted recipients; throws with the
 * server's own words when it refuses, so a failed send is never silent.
 */
export async function sendMail(config:SmtpConfig,mail:OutgoingMail):Promise<{accepted:string[]}>{
  if(!config.host||!Number.isInteger(config.port)||config.port<=0)throw new Error('smtpConfig');
  if(!config.user||!config.pass)throw new Error('smtpCredentials');
  const timeout=config.timeoutMs??DEFAULT_TIMEOUT_MS;
  const deadline=Date.now()+timeout;
  const message=buildMimeMessage(mail);
  const envelopeFrom=mail.from.address;
  const recipients=[...new Set(mail.to)];

  let socket:Socket|TLSSocket=netConnect({host:config.host,port:config.port});
  socket.setNoDelay(true);
  let reader=new LineReader(socket);
  const close=()=>{try{socket.destroy();}catch{}};
  const step=async(command:string|null,expect:number[]):Promise<Reply>=>{
    if(command!==null)socket.write(command+'\r\n');
    const reply=await readReply(reader,deadline);
    if(!expect.includes(reply.code))throw new Error(`smtp${reply.code}:${reply.lines.at(-1)?.slice(4)??''}`);
    return reply;
  };
  try{
    await new Promise<void>((resolve,reject)=>{
      socket.once('connect',()=>resolve());
      socket.once('error',reject);
    });
    await step(null,[220]);
    await step('EHLO gymeg.com',[250]);
    await step('STARTTLS',[220]);
    socket.pause();
    const secured:TLSSocket=tlsConnect({socket,servername:config.host});
    await new Promise<void>((resolve,reject)=>{
      secured.once('secureConnect',()=>resolve());
      secured.once('error',reject);
    });
    socket=secured;
    reader=new LineReader(secured);
    await step('EHLO gymeg.com',[250]);
    await step('AUTH LOGIN',[334]);
    await step(Buffer.from(config.user,'utf8').toString('base64'),[334]);
    await step(Buffer.from(config.pass,'utf8').toString('base64'),[235]);
    await step(`MAIL FROM:<${envelopeFrom}>`,[250]);
    for(const recipient of recipients)await step(`RCPT TO:<${recipient}>`,[250,251]);
    await step('DATA',[354]);
    const body=message.toString('utf8').replace(/^\./gm,'..');
    socket.write(body.endsWith('\r\n')?body:body+'\r\n');
    await step('.',[250]);
    try{await step('QUIT',[221]);}catch{/* the message is already accepted */}    
    return {accepted:recipients};
  }finally{
    close();
  }
}
