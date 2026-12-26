// Invoice and payment-receipt PDFs for system email, built with the brand's own Cairo font.
//
// Two things make this more than a text dump:
//  · Arabic. The font shapes the letters, but a right-to-left line has to be laid out
//    run by run: an Arabic run is drawn as one string (the font joins its letters),
//    while a number or a Latin word inside the line keeps its own left-to-right order.
//    Without that split "1,250.00" prints as "00,052,1".
//  · Numbers stay Latin in both languages, matching the product's own convention.
//
// Nothing here throws for missing optional data: an invoice without a discount, a
// member without a membership number, or a single payment all print cleanly.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {PDFDocument, type PDFFont, type PDFPage, rgb, type RGB} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {displayMemberPhone} from './member-phone-format.ts';

const PAGE_WIDTH=595.28;
const PAGE_HEIGHT=841.89;
const MARGIN=40;
const CONTENT_LEFT=MARGIN;
const CONTENT_RIGHT=PAGE_WIDTH-MARGIN;

const INK=rgb(0.09,0.14,0.24);
const MUTED=rgb(0.42,0.4,0.49);
const ACCENT=rgb(0.486,0.227,0.929);
const BAND=rgb(0.09,0.14,0.24);
const LINE=rgb(0.9,0.89,0.94);
const SOFT=rgb(0.965,0.96,0.98);
const HEAD=rgb(0.94,0.93,0.97);
const WHITE=rgb(1,1,1);

type FontKey='regular'|'bold';
type Fonts={regular:PDFFont;bold:PDFFont};
type Piece={text:string;font:FontKey;width:number;space:boolean};
type Align='start'|'end'|'center';
type Box={left:number;right:number};

let fontFiles:{regular:Buffer;bold:Buffer}|null=null;
function fontData(){
  if(!fontFiles){
    const dir=join(process.cwd(),'public','fonts');
    fontFiles={regular:readFileSync(join(dir,'cairo-0.ttf')),bold:readFileSync(join(dir,'cairo-3.ttf'))};
  }
  return fontFiles;
}
async function embedFonts(doc:PDFDocument):Promise<Fonts>{
  doc.registerFontkit(fontkit);
  const data=fontData();
  return{regular:await doc.embedFont(data.regular,{subset:true}),bold:await doc.embedFont(data.bold,{subset:true})};
}

const ARABIC=/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const SPACE=/[\s\u00A0\u2009\u202F]/;

/** Latin digits everywhere, so a phone number or an amount never prints as Arabic-Indic. */
export function latinDigits(text:string):string{
  return String(text??'')
    .replace(/[\u0660-\u0669]/g,(c)=>String(c.charCodeAt(0)-0x0660))
    .replace(/[\u06F0-\u06F9]/g,(c)=>String(c.charCodeAt(0)-0x06F0))
    .replace(/[\u00A0\u2009\u202F]/g,' ')
    .replace(/[\u2013\u2014]/g,'-')
    .replace(/[\u2018\u2019]/g,"'")
    .replace(/[\u201C\u201D]/g,'"');
}

/** True when the first strong character is Arabic. */
export function isRightToLeft(text:string):boolean{
  for(const char of latinDigits(text)){
    if(ARABIC.test(char))return true;
    if(/[A-Za-z]/.test(char))return false;
  }
  return false;
}

const NEUTRAL=/[:;!?()[\]{}«»"'\u060C\u061B\u061F.,\-\u2013\u2014\/·&%$#@*+=<>_|~^`]/;
type CharClass='rtl'|'ltr'|'neutral'|'space';
const classify=(char:string):CharClass=>SPACE.test(char)?'space':ARABIC.test(char)?'rtl':NEUTRAL.test(char)?'neutral':'ltr';

/**
 * Splits a line into directional tokens. Latin words, numbers and the punctuation
 * inside them stay one left-to-right token ("EGP 600.00", "INV-2026-0042"); Arabic
 * words and the punctuation trailing them stay one right-to-left token
 * ("الفاتورة:"); spaces between two Arabic words are their own neutral gap.
 */
function tokenize(text:string):{text:string;space:boolean;rtl:boolean}[]{
  const chars=[...latinDigits(text)];
  const tokens:{text:string;space:boolean;rtl:boolean}[]=[];
  let current:{text:string;rtl:boolean}|null=null;
  const flush=()=>{if(current){tokens.push({text:current.text,space:false,rtl:current.rtl});current=null;}};
  for(let index=0;index<chars.length;index++){
    const char=chars[index];
    const kind=classify(char);
    if(kind==='space'){
      // A space stays inside a Latin run only when another Latin word follows it;
      // otherwise it is a neutral gap between two directional runs.
      let next:CharClass='space';
      for(let look=index+1;look<chars.length&&next==='space';look++)next=classify(chars[look]);
      if(current&&!current.rtl&&(next==='ltr'||next==='neutral'))current.text+=char;
      else{flush();tokens.push({text:char,space:true,rtl:false});}
      continue;
    }
    if(kind==='neutral'){
      if(current)current.text+=char;
      else current={text:char,rtl:false};
      continue;
    }
    const rtl=kind==='rtl';
    if(current&&current.rtl!==rtl)flush();
    if(!current)current={text:'',rtl};
    current.text+=char;
  }
  flush();
  return tokens;
}

function piecesFor(text:string,size:number,bold:boolean,fonts:Fonts):Piece[]{
  const font:FontKey=bold?'bold':'regular';
  return tokenize(text).map((token)=>({
    text:token.text,
    font,
    width:fonts[font].widthOfTextAtSize(token.text,size),
    space:token.space,
  }));
}

/** Hard-splits a piece wider than the box so an unbroken word can never run off the page. */
function splitWide(piece:Piece,maxWidth:number,fonts:Fonts,size:number):Piece[]{
  if(piece.width<=maxWidth||piece.space)return [piece];
  const out:Piece[]=[];
  let chunk='';
  for(const char of piece.text){
    const candidate=chunk+char;
    if(chunk&&fonts[piece.font].widthOfTextAtSize(candidate,size)>maxWidth){
      out.push({...piece,text:chunk,width:fonts[piece.font].widthOfTextAtSize(chunk,size)});
      chunk=char;
    }else chunk=candidate;
  }
  if(chunk)out.push({...piece,text:chunk,width:fonts[piece.font].widthOfTextAtSize(chunk,size)});
  return out;
}

function wrap(text:string,size:number,bold:boolean,fonts:Fonts,maxWidth:number):Piece[][]{
  const lines:Piece[][]=[];
  let line:Piece[]=[];
  let width=0;
  for(const raw of piecesFor(text,size,bold,fonts)){
    for(const piece of splitWide(raw,maxWidth,fonts,size)){
      if(piece.space){
        if(line.length){line.push(piece);width+=piece.width;}
        continue;
      }
      if(width+piece.width>maxWidth&&line.length){
        while(line.at(-1)?.space)width-=line.pop()!.width;
        lines.push(line);
        line=[];
        width=0;
      }
      line.push(piece);
      width+=piece.width;
    }
  }
  while(line.at(-1)?.space)line.pop();
  if(line.length)lines.push(line);
  return lines.length?lines:[[]];
}

function drawLine(page:PDFPage,fonts:Fonts,line:Piece[],options:{box:Box;y:number;size:number;color:RGB;align:Align;rtl:boolean}):number{
  const {box,y,size,color,align,rtl}=options;
  const lineWidth=line.reduce((total,piece)=>total+piece.width,0);
  if(rtl){
    // Logical order runs right to left: the first piece ends at the right edge of the line.
    const boxWidth=box.right-box.left;
    const rightEdge=align==='start'?box.right:align==='end'?box.left+lineWidth:box.left+(boxWidth-lineWidth)/2+lineWidth;
    let cursor=rightEdge;
    for(const piece of line){
      cursor-=piece.width;
      page.drawText(piece.text,{x:cursor,y,size,font:fonts[piece.font],color});
    }
  }else{
    const boxWidth=box.right-box.left;
    let cursor=align==='start'?box.left:align==='end'?box.right-lineWidth:box.left+(boxWidth-lineWidth)/2;
    for(const piece of line){
      page.drawText(piece.text,{x:cursor,y,size,font:fonts[piece.font],color});
      cursor+=piece.width;
    }
  }
  return lineWidth;
}

/** Draws one paragraph and returns the y of the next baseline. */
function paragraph(page:PDFPage,fonts:Fonts,text:string,options:{box:Box;y:number;size:number;bold?:boolean;color?:RGB;align?:Align;rtl?:boolean;lineHeight?:number}):number{
  const {box,y:startY,size}=options;
  const color=options.color??INK;
  const rtl=options.rtl??isRightToLeft(text);
  const align:Align=options.align??'start';
  let y=startY;
  for(const line of wrap(text,size,options.bold??false,fonts,box.right-box.left)){
    drawLine(page,fonts,line,{box,y,size,color,align,rtl});
    y-=Math.round(size*(options.lineHeight??1.45));
  }
  return y;
}

/** One "label: value" row, with the label on the reading side of the value. */
function labelRow(page:PDFPage,fonts:Fonts,label:string,value:string,options:{box:Box;y:number;size:number;rtl:boolean;labelColor?:RGB;valueColor?:RGB}):number{
  const {box,y,size,rtl}=options;
  const labelWidth=fonts.regular.widthOfTextAtSize(label,size);
  const gap=6;
  if(rtl){
    page.drawText(label,{x:box.right-labelWidth,y,size,font:fonts.regular,color:options.labelColor??MUTED});
    paragraph(page,fonts,value,{box:{left:box.left,right:box.right-labelWidth-gap},y,size,color:options.valueColor??INK,align:'end',rtl:isRightToLeft(value)});
  }else{
    page.drawText(label,{x:box.left,y,size,font:fonts.regular,color:options.labelColor??MUTED});
    paragraph(page,fonts,value,{box:{left:box.left+labelWidth+gap,right:box.right},y,size,color:options.valueColor??INK,align:'start',rtl:isRightToLeft(value)});
  }
  return y;
}

export type DocumentLanguage='ar'|'en';
export type Money=(minor:number)=>string;

export type InvoicePdfInput={
  kind:'invoice'|'receipt';
  lang:DocumentLanguage;
  currency:string;
  club:{name:string;branch?:string};
  member:{name:string;phone:string;membershipNumber?:string;email?:string};
  invoice:{id:string;title:string;total:number;due:string;issuedAt?:string;discount?:number;promo?:string;voided?:boolean};
  payments:{amount:number;method:string;day:string}[];
  outstanding:number;
  receipt?:{amount:number;method:string;day:string;reference:string;invoiceTitle?:string};
  link?:string;
};

const LABELS={
  ar:{
    invoice:'فاتورة',receipt:'إيصال دفع',number:'رقم الفاتورة',date:'التاريخ',due:'تاريخ الاستحقاق',
    member:'العضو',phone:'الهاتف',membership:'رقم العضوية',email:'البريد الإلكتروني',item:'البيان',amount:'المبلغ',
    total:'الإجمالي',discount:'الخصم',paid:'المدفوع',remaining:'المتبقي',method:'طريقة الدفع',reference:'رقم العملية',
    invoiceRef:'الفاتورة',thank:'شكراً لتعاملكم معنا.',auto:'صدرت هذه الوثيقة آلياً من نظام GymEG.',
    support:'للاستفسار: support@gymeg.com',site:'gymeg.com',voided:'ملغاة',payments:'الدفعات المسجلة',amountPaid:'المبلغ المدفوع',
  },
  en:{
    invoice:'Invoice',receipt:'Payment receipt',number:'Invoice number',date:'Date',due:'Due date',
    member:'Member',phone:'Phone',membership:'Membership number',email:'Email',item:'Description',amount:'Amount',
    total:'Total',discount:'Discount',paid:'Paid',remaining:'Remaining',method:'Method',reference:'Reference',
    invoiceRef:'Invoice',thank:'Thank you for choosing us.',auto:'This document was generated automatically by GymEG.',
    support:'Questions: support@gymeg.com',site:'gymeg.com',voided:'Voided',payments:'Recorded payments',amountPaid:'Amount paid',
  },
} as const;

const methodLabel=(method:string,lang:DocumentLanguage)=>{
  const ar=lang==='ar';
  if(method==='cash')return ar?'نقدي':'Cash';
  if(method==='card')return ar?'بطاقة':'Card';
  if(method==='transfer')return ar?'تحويل':'Transfer';
  return method;
};

export function moneyFormatter(currency:string):Money{
  let format:(value:number)=>string;
  try{
    const formatter=new Intl.NumberFormat('en-GB',{style:'currency',currency:currency||'EGP',currencyDisplay:'code'});
    format=(value)=>formatter.format(value);
  }catch{
    format=(value)=>`${currency} ${value.toFixed(2)}`;
  }
  return (minor)=>latinDigits(format((Number(minor)||0)/100));
}

const displayDay=(day:string)=>{
  const iso=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(day??''));
  return iso?`${iso[3]}/${iso[2]}/${iso[1]}`:String(day??'');
};

export async function buildInvoicePdf(input:InvoicePdfInput):Promise<Uint8Array>{
  const lang:DocumentLanguage=input.lang==='ar'?'ar':'en';
  const t=LABELS[lang];
  const rtl=lang==='ar';
  const money=moneyFormatter(input.currency);
  const receipt=input.kind==='receipt';
  const doc=await PDFDocument.create();
  const fonts=await embedFonts(doc);
  const page=doc.addPage([PAGE_WIDTH,PAGE_HEIGHT]);
  doc.setTitle(`${receipt?t.receipt:t.invoice} ${input.invoice.id}`);
  doc.setAuthor('GymEG');
  doc.setProducer('GymEG');
  doc.setCreator('GymEG');
  doc.setSubject(input.club.name);

  // Brand band: the platform wordmark on one side, the club on the other.
  page.drawRectangle({x:0,y:PAGE_HEIGHT-92,width:PAGE_WIDTH,height:92,color:BAND});
  page.drawRectangle({x:0,y:PAGE_HEIGHT-95,width:PAGE_WIDTH,height:3,color:ACCENT});
  page.drawText('GymEG',{x:CONTENT_LEFT,y:PAGE_HEIGHT-56,size:22,font:fonts.bold,color:WHITE});
  // The club name always hugs the right edge of the band, whichever script it is in.
  paragraph(page,fonts,input.club.name,{box:{left:CONTENT_LEFT+140,right:CONTENT_RIGHT},y:PAGE_HEIGHT-50,size:14,bold:true,color:WHITE,align:isRightToLeft(input.club.name)?'start':'end',rtl:isRightToLeft(input.club.name)});
  if(input.club.branch)paragraph(page,fonts,input.club.branch,{box:{left:CONTENT_LEFT+140,right:CONTENT_RIGHT},y:PAGE_HEIGHT-68,size:9,color:rgb(0.78,0.76,0.88),align:isRightToLeft(input.club.branch)?'start':'end',rtl:isRightToLeft(input.club.branch)});

  // Title block.
  const fullBox:Box={left:CONTENT_LEFT,right:CONTENT_RIGHT};
  let y=PAGE_HEIGHT-140;
  paragraph(page,fonts,receipt?t.receipt:t.invoice,{box:fullBox,y,size:24,bold:true,color:INK,align:'start',rtl});
  y-=32;
  y=paragraph(page,fonts,`${t.number}: ${input.invoice.id}`,{box:fullBox,y,size:10,color:MUTED,align:'start',rtl})-6;
  if(receipt&&input.receipt){
    y=paragraph(page,fonts,`${t.date}: ${displayDay(input.receipt.day)}`,{box:fullBox,y,size:10,color:MUTED,align:'start',rtl})-12;
  }else{
    y=paragraph(page,fonts,`${t.date}: ${displayDay(input.invoice.issuedAt??input.invoice.due)}`,{box:fullBox,y,size:10,color:MUTED,align:'start',rtl})-4;
    y=paragraph(page,fonts,`${t.due}: ${displayDay(input.invoice.due)}`,{box:fullBox,y,size:10,color:MUTED,align:'start',rtl})-10;
  }

  if(input.invoice.voided){
    paragraph(page,fonts,t.voided,{box:fullBox,y,size:11,bold:true,color:rgb(0.7,0.2,0.25),align:'start',rtl});
    y-=24;
  }

  // Member block.
  const memberRows:{label:string;value:string}[]=[
    {label:t.member,value:input.member.name},
    {label:t.phone,value:displayMemberPhone(input.member.phone)},
    ...(input.member.membershipNumber?[{label:t.membership,value:input.member.membershipNumber}]:[]),
    ...(input.member.email?[{label:t.email,value:input.member.email}]:[]),
  ];
  const memberTop=y;
  const rowStep=17;
  const blockHeight=14+memberRows.length*rowStep;
  page.drawRectangle({x:CONTENT_LEFT,y:memberTop-blockHeight,width:CONTENT_RIGHT-CONTENT_LEFT,height:blockHeight,color:SOFT});
  let rowY=memberTop-20;
  for(const row of memberRows){
    labelRow(page,fonts,`${row.label}:`,row.value,{box:{left:CONTENT_LEFT+14,right:CONTENT_RIGHT-14},y:rowY,size:10,rtl});
    rowY-=rowStep;
  }
  y=memberTop-blockHeight-28;

  // Line item(s). The description column sits on the reading side of the amount column.
  const descBox:Box=rtl?{left:CONTENT_LEFT+150,right:CONTENT_RIGHT-12}:{left:CONTENT_LEFT+12,right:CONTENT_RIGHT-150};
  const amountBox:Box=rtl?{left:CONTENT_LEFT+12,right:CONTENT_LEFT+150}:{left:CONTENT_RIGHT-150,right:CONTENT_RIGHT-12};
  const amountAlign:Align='end';
  page.drawRectangle({x:CONTENT_LEFT,y:y-8,width:CONTENT_RIGHT-CONTENT_LEFT,height:24,color:HEAD});
  paragraph(page,fonts,t.item,{box:descBox,y:y+1,size:10,bold:true,color:MUTED,align:'start',rtl});
  paragraph(page,fonts,t.amount,{box:amountBox,y:y+1,size:10,bold:true,color:MUTED,align:amountAlign,rtl});
  y-=26;
  const rows:{title:string;amount:number}[]=receipt&&input.receipt
    ?[{title:input.receipt.invoiceTitle??input.invoice.title,amount:input.receipt.amount}]
    :[{title:input.invoice.title,amount:input.invoice.total}];
  if(!receipt&&input.invoice.discount&&input.invoice.discount>0){
    rows.push({title:input.invoice.promo?`${t.discount} - ${input.invoice.promo}`:t.discount,amount:-input.invoice.discount});
  }
  for(const row of rows){
    const nextY=paragraph(page,fonts,row.title,{box:descBox,y,size:11,color:INK,align:'start',rtl:isRightToLeft(row.title)});
    paragraph(page,fonts,money(row.amount),{box:amountBox,y,size:11,color:INK,align:amountAlign,rtl:false});
    y=Math.min(nextY,y-16)-6;
    page.drawLine({start:{x:CONTENT_LEFT,y:y+14},end:{x:CONTENT_RIGHT,y:y+14},thickness:0.6,color:LINE});
  }
  y-=6;

  // Totals: label column on the reading side, amount column on the other.
  const totalLabelBox:Box=rtl?{left:CONTENT_RIGHT-300,right:CONTENT_RIGHT}:{left:CONTENT_RIGHT-300,right:CONTENT_RIGHT-170};
  const totalAmountBox:Box=rtl?{left:CONTENT_RIGHT-500,right:CONTENT_RIGHT-300}:{left:CONTENT_RIGHT-170,right:CONTENT_RIGHT};
  const totalRows=receipt&&input.receipt
    ?[
      {label:t.amountPaid,value:input.receipt.amount,bold:true},
      {label:t.remaining,value:input.outstanding,bold:false},
    ]
    :[
      {label:t.total,value:input.invoice.total,bold:true},
      {label:t.paid,value:input.invoice.total-input.outstanding,bold:false},
      {label:t.remaining,value:input.outstanding,bold:true},
    ];
  for(const row of totalRows){
    const size=row.bold?12:10;
    paragraph(page,fonts,row.label,{box:totalLabelBox,y,size,bold:row.bold,color:row.bold?INK:MUTED,align:rtl?'start':'end',rtl});
    paragraph(page,fonts,money(row.value),{box:totalAmountBox,y,size,bold:row.bold,color:row.bold?ACCENT:INK,align:rtl?'start':'end',rtl:false});
    y-=row.bold?22:18;
  }

  // Receipt details, or the payment history of an invoice.
  y-=12;
  if(receipt&&input.receipt){
    const details=[
      `${t.method}: ${methodLabel(input.receipt.method,lang)}`,
      `${t.reference}: ${input.receipt.reference}`,
      ...(input.receipt.invoiceTitle?[`${t.invoiceRef}: ${input.receipt.invoiceTitle}`]:[]),
    ];
    for(const detail of details){
      y=paragraph(page,fonts,detail,{box:fullBox,y,size:10,color:MUTED,align:'start',rtl:isRightToLeft(detail)})-4;
    }
  }else if(input.payments.length){
    y=paragraph(page,fonts,t.payments,{box:fullBox,y,size:10,bold:true,color:MUTED,align:'start',rtl})-4;
    for(const payment of input.payments.slice(0,8)){
      const line=`${displayDay(payment.day)}    ${methodLabel(payment.method,lang)}    ${money(payment.amount)}`;
      y=paragraph(page,fonts,line,{box:fullBox,y,size:10,color:INK,align:'start',rtl})-3;
    }
  }

  // Footer.
  const footerY=92;
  page.drawLine({start:{x:CONTENT_LEFT,y:footerY+18},end:{x:CONTENT_RIGHT,y:footerY+18},thickness:0.6,color:LINE});
  paragraph(page,fonts,t.thank,{box:fullBox,y:footerY,size:10,bold:true,color:INK,align:'start',rtl});
  paragraph(page,fonts,t.auto,{box:fullBox,y:footerY-14,size:8.5,color:MUTED,align:'start',rtl});
  paragraph(page,fonts,`${t.site}  ·  ${t.support}`,{box:fullBox,y:footerY-28,size:8.5,color:MUTED,align:'start',rtl:false});
  if(input.link)paragraph(page,fonts,input.link,{box:fullBox,y:footerY-42,size:7.5,color:MUTED,align:'start',rtl:false});

  return doc.save();
}
