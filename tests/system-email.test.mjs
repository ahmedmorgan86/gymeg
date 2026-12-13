import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {buildInvoicePdf,isRightToLeft,latinDigits,moneyFormatter} from '../app/lib/invoice-pdf.ts';
import {invoiceEmail,receiptEmail,welcomeEmail} from '../app/lib/email-template.ts';
import {buildMimeMessage,encodeHeaderValue,validAddress} from '../app/lib/smtp-client.ts';

process.env.PAYMENT_INTENT_SECRET ??= 'x'.repeat(64);

const invoice={
  kind:'invoice',
  lang:'ar',
  currency:'EGP',
  club:{name:'Morgan Club',branch:'الفرع الرئيسي'},
  member:{name:'أحمد محمد علي',phone:'01097905455',membershipNumber:'20261205-0001',email:'member@example.com'},
  invoice:{id:'INV-42',title:'باقة شهرية 30 يوم',total:125000,due:'2026-12-31',issuedAt:'2026-12-13',discount:5000,promo:'WELCOME10'},
  payments:[{amount:60000,method:'cash',day:'2026-12-13'}],
  outstanding:65000,
  link:'https://gymeg.com/inv/abc',
};

test('Arabic invoices keep Latin digits, dates and amounts in one piece',()=>{
  assert.equal(latinDigits('١٢٣٤'),'1234');
  assert.equal(isRightToLeft('باقة 30 يوم'),true);
  assert.equal(isRightToLeft('Gold plan'),false);
  const money=moneyFormatter('EGP');
  assert.equal(money(125000),'EGP 1,250.00');
  assert.equal(money(60000),'EGP 600.00');
  assert.match(money(65000),/650\.00$/);
});

test('Invoice PDF is a readable PDF with the brand page and the club',async()=>{
  const bytes=await buildInvoicePdf(invoice);
  assert.equal(Buffer.from(bytes.slice(0,5)).toString('latin1'),'%PDF-');
  const parsed=await PDFDocument.load(bytes);
  assert.equal(parsed.getPageCount(),1);
  assert.equal(parsed.getTitle(),'فاتورة INV-42');
  assert.equal(parsed.getSubject(),'Morgan Club');
  assert.ok(bytes.length>8000,'the PDF carries its embedded font subset');
});

test('Receipt PDF prints the payment and the remaining balance',async()=>{
  const bytes=await buildInvoicePdf({
    ...invoice,
    kind:'receipt',
    receipt:{amount:60000,method:'cash',day:'2026-12-13',reference:'PAY-1',invoiceTitle:'باقة شهرية 30 يوم'},
  });
  const parsed=await PDFDocument.load(bytes);
  assert.equal(parsed.getPageCount(),1);
  assert.equal(parsed.getTitle(),'إيصال دفع INV-42');
});

test('English documents lay out the same facts left to right',async()=>{
  const bytes=await buildInvoicePdf({...invoice,lang:'en',member:{...invoice.member,name:'Ahmed Ali'}});
  const parsed=await PDFDocument.load(bytes);
  assert.equal(parsed.getTitle(),'Invoice INV-42');
});

test('Invoice email carries the totals, the link and the club name, escaped',()=>{
  const body=invoiceEmail({
    lang:'ar',clubName:'Morgan <Club>',memberName:'أحمد',invoiceNumber:'INV-42',invoiceTitle:'باقة شهرية',
    total:'EGP 1,250.00',paid:'EGP 600.00',remaining:'EGP 650.00',due:'31/12/2026',link:'https://gymeg.com/inv/abc',promo:'WELCOME10',
  });
  assert.match(body.subject,/Morgan <Club>/);
  assert.match(body.text,/المتبقي: EGP 650\.00/);
  assert.match(body.text,/https:\/\/gymeg\.com\/inv\/abc/);
  assert.match(body.html,/Morgan &lt;Club&gt;/,'club names are escaped in HTML');
  assert.doesNotMatch(body.html,/Morgan <Club>/);
});

test('Receipt email states the amount, the method and the reference',()=>{
  const body=receiptEmail({
    lang:'en',clubName:'Morgan Club',memberName:'Ahmed Ali',amount:'EGP 600.00',method:'Cash',
    day:'13/12/2026',reference:'PAY-1',remaining:'EGP 650.00',invoiceTitle:'Monthly plan',
  });
  assert.match(body.subject,/EGP 600\.00/);
  assert.match(body.text,/Amount paid: EGP 600\.00/);
  assert.match(body.text,/Reference: PAY-1/);
});

test('Welcome email is bilingual and mentions the club',()=>{
  const body=welcomeEmail({clubName:'نادي مورجان',ownerName:'أحمد'});
  assert.match(body.subject,/Welcome to GymEG/);
  assert.match(body.text,/نادي مورجان/);
  assert.match(body.text,/Your club نادي مورجان is ready/);
});

test('MIME message encodes an Arabic subject and attaches a PDF',()=>{
  const message=buildMimeMessage({
    from:{address:'support@gymeg.com',name:'GymEG'},
    to:['member@example.com'],
    replyTo:'support@gymeg.com',
    subject:'فاتورة Morgan Club',
    text:'مرحباً',
    html:'<p>مرحباً</p>',
    attachments:[{filename:'GymEG-Invoice.pdf',contentType:'application/pdf',content:Buffer.from('%PDF-1.7 test')}],
  }).toString('utf8');
  assert.match(message,/^Subject: =\?UTF-8\?B\?/m);
  assert.match(message,/Content-Type: multipart\/mixed; boundary="/);
  assert.match(message,/Content-Type: application\/pdf; name="GymEG-Invoice.pdf"/);
  assert.match(message,/Content-Disposition: attachment; filename="GymEG-Invoice.pdf"/);
  assert.match(message,/Reply-To: <support@gymeg.com>/);
  assert.equal((message.match(/--gymeg-mixed-/g)??[]).length,3,'alternative part, attachment part, closing boundary');
});

test('A header value cannot smuggle a second header',()=>{
  assert.equal(encodeHeaderValue('Hello\r\nBcc: victim@example.com'),'Hello Bcc: victim@example.com');
  const message=buildMimeMessage({
    from:{address:'support@gymeg.com'},
    to:['member@example.com'],
    subject:'Hi\r\nBcc: victim@example.com',
    text:'body',
  }).toString('utf8');
  assert.doesNotMatch(message,/^Bcc:/m);
});

test('Recipient addresses are validated before anything is sent',()=>{
  assert.equal(validAddress('member@example.com'),true);
  assert.equal(validAddress('member@example'),false);
  assert.equal(validAddress('two words@example.com'),false);
  assert.equal(validAddress(''),false);
  assert.throws(()=>buildMimeMessage({from:{address:'support@gymeg.com'},to:['not-an-address'],subject:'x',text:'y'}));
});
