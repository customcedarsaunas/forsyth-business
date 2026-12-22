import {documentFilename} from "./invoiceWorkflow";
import {documentTotals,money} from './calc';
import {customerFacingBrand,paymentPresentation} from './documentPresentation';
// The browser renders the same invoice fields to high-resolution letter pages.
// This image-based PDF avoids native-only printing APIs and preserves Unicode text.
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
export function jpegPagesToPdf(images){
 if(!images.length)throw Error('No invoice pages.');
 const parts=[],offsets=[0];let length=0;
 const append=v=>{const b=typeof v==='string'?bytes(v):v;parts.push(b);length+=b.length};
 const object=(id,content)=>{offsets[id]=length;append(id+' 0 obj\n');append(content);append('\nendobj\n')};
 const stream=(id,dictionary,content)=>{offsets[id]=length;append(id+' 0 obj\n<< '+dictionary+' /Length '+content.length+' >>\nstream\n');append(content);append('\nendstream\nendobj\n')};
 append('%PDF-1.4\n% Forsyth PDF\n');
 object(1,'<< /Type /Catalog /Pages 2 0 R >>');
 object(2,'<< /Type /Pages /Count '+images.length+' /Kids [ '+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+' ] >>');
 images.forEach((image,i)=>{
  const page=3+i*3,x=page+1,content=page+2;
  object(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 '+x+' 0 R >> >> /Contents '+content+' 0 R >>');
  stream(x,'/Type /XObject /Subtype /Image /Width 1224 /Height 1584 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',image);
  stream(content,'',bytes('q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ'));
 });
 const xref=length;append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(let i=1;i<offsets.length;i++)append(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 const out=new Uint8Array(length);let pos=0;for(const p of parts){out.set(p,pos);pos+=p.length}return out;
}
const toBase64=b=>{let str='';for(let i=0;i<b.length;i+=16384)str+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(str)};
const fromBase64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const loadImage=uri=>new Promise((resolve,reject)=>{
 const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('An invoice image could not be loaded.'));img.src=uri;
});
export async function renderBrowserPdf(state,doc){
 const brand=customerFacingBrand(state.brands.find(b=>b.id===doc.brandId),{forDocument:true});
 const job=state.jobs.find(j=>j.id===doc.jobId),customer=doc.billTo||state.customers.find(c=>c.id===job?.customerId);
 const t=documentTotals(doc,state.settings),payment=paymentPresentation(doc,t,brand),pages=[],M=42,R=570,W=528,B=746;
 const type=doc.type==='invoice'?'INVOICE':doc.type==='estimate'?'ESTIMATE':'CHANGE ORDER';
 let canvas,ctx,y;
 const font=(size=11,bold=false,color='#17202a')=>{ctx.font=(bold?'700 ':'400 ')+size+'px system-ui, sans-serif';ctx.fillStyle=color;ctx.textBaseline='top';};
 const rule=()=>{ctx.strokeStyle='#d7dce0';ctx.beginPath();ctx.moveTo(M,y);ctx.lineTo(R,y);ctx.stroke();y+=10;};
 const start=()=>{
  canvas=document.createElement('canvas');canvas.width=1224;canvas.height=1584;ctx=canvas.getContext('2d');if(!ctx)throw Error('PDF rendering unavailable.');
  ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,612,792);y=M;
  if(pages.length){font(10,true);ctx.fillText((brand.displayName||'Forsyth Business')+' · '+doc.number+' — continued',M,y);y+=24;rule()}
 };
 const finish=()=>{
  font(9,false,'#65717d');ctx.textAlign='right';ctx.fillText('Page '+(pages.length+1),R,768);ctx.textAlign='left';
  pages.push(fromBase64(canvas.toDataURL('image/jpeg',.86).split(',')[1]));
 };
 const ensure=h=>{if(y+h>B){finish();start()}};
 const wrap=(value,width)=>{
  const ls=[];for(const p of String(value??'').split(/\r?\n/)){
   let line='';for(const word of p.split(/\s+/).filter(Boolean)){if(ctx.measureText((line?line+' ':'')+word).width<=width){line+=(line?' ':'')+word;continue}
    if(line){ls.push(line);line=''}let rest='';for(const ch of word){if(ctx.measureText(rest+ch).width>width&&rest){ls.push(rest);rest=''}rest+=ch}line=rest;
   }ls.push(line);
  }return ls;
 };
 const paragraph=(v,{size=11,bold=false,color='#17202a',width=W,gap=3,x=M}={})=>{
  if(v===null||v===undefined||v==='')return;
  font(size,bold,color);const ls=wrap(v,width);
  for(const line of ls){ensure(size+5);font(size,bold,color);ctx.fillText(line,x,y);y+=size+4}y+=gap;
 };
 const row=(label,value,bold=false)=>{
  ensure(22);font(11,bold);ctx.fillText(label,M,y);ctx.textAlign='right';ctx.fillText(value,R,y);ctx.textAlign='left';y+=19;
 };
 const image=async(uri,maxW,maxH)=>{
  if(!uri)return;const img=await loadImage(uri),ratio=Math.min(maxW/img.naturalWidth,maxH/img.naturalHeight,1),w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
  ensure(h+8);ctx.drawImage(img,M,y,w,h);y+=h+8;
 };
 start();await image(brand.logoUri,116,72);
 paragraph(brand.displayName,{size:17,bold:true});if(brand.address)paragraph(brand.address,{size:10});paragraph([brand.email,brand.phone,brand.website].filter(Boolean).join(' · '),{size:10});
 if(brand.gstNumber||brand.pstNumber)paragraph([brand.gstNumber?'GST #: '+brand.gstNumber:'',brand.pstNumber?'PST: '+brand.pstNumber:''].filter(Boolean).join(' · '),{size:10});
 y+=6;paragraph(type,{size:24,bold:true});paragraph(doc.number+' · '+doc.date,{bold:true});if(doc.dueDate)paragraph(payment.dueDateLabel+': '+doc.dueDate);y+=8;
 paragraph('Bill to',{bold:true});for(const v of [customer?.name,customer?.email,customer?.phone,customer?.address])paragraph(v);
 for(const c of (doc.contacts||[]))paragraph([c.name,c.role,c.email].filter(Boolean).join(' · '));
 y+=10;paragraph(doc.title,{size:15,bold:true});paragraph(doc.notes);y+=6;ensure(25);rule();
 for(const item of doc.items||[]){
  ensure(58);paragraph(item.description,{bold:true});if(item.reimbursementMode)paragraph(item.reimbursementMode==="agency"?"Client disbursement":"At-cost reimbursement",{size:10});paragraph(item.notes,{color:'#65717d',size:10});
  paragraph(String(item.qty)+' '+(item.unit||'')+' × '+money(item.unitPrice)+' = '+money(Number(item.qty)*Number(item.unitPrice))+'   ·   '+(item.taxCode==='AGENCY'?'No tax added':item.taxCode||'EXEMPT'),{size:10});ensure(10);rule();
 }
 ensure(112);row('Subtotal',money(t.subtotal));row('GST',money(t.gst));row('PST',money(t.pst));row('Total',money(t.total),true);
 if(doc.type==='invoice'&&(t.paid>0||t.lateFee>0)){row('Paid',money(t.paid));if(t.lateFee)row('Late fee',money(t.lateFee));row('Balance remaining',money(t.balance),true);if(t.paid>0&&payment.multiple&&t.dueNow>0)row('Next payment remaining',money(t.dueNow),true)}
 if(doc.taxExemptNumber)paragraph('Tax exemption reference: '+doc.taxExemptNumber);
 y+=10;if(payment.rows.length){paragraph('Payment schedule',{bold:true});for(const item of payment.rows)row(item.label,money(item.amount));}
 if(payment.separateDeposit)row('Separate deposit requested',money(payment.separateDeposit));paragraph(payment.terms);
 if(payment.instructions){y+=6;paragraph('Payment instructions',{bold:true});paragraph(payment.instructions);}
 if(doc.footer){y+=10;paragraph(doc.footer)}
 for(const uri of doc.photos||[]){y+=12;await image(uri,W,490)}
 for(const item of doc.items||[])if(item.reimbursementMode&&item.receiptUri){y+=12;paragraph("Receipt — "+item.description,{bold:true});await image(item.receiptUri,W,490)}
 finish();return jpegPagesToPdf(pages);
}
export async function browserPdfBase64(state,doc){return toBase64(await renderBrowserPdf(state,doc))}
export async function downloadBrowserPdf(state,doc){
 const pdf=await renderBrowserPdf(state,doc);
 const name=documentFilename(doc,state.jobs.find(j=>j.id===doc.jobId),state.brands.find(b=>b.id===doc.brandId));
 const file=new File([pdf],name,{type:'application/pdf'});
 if(navigator.userActivation?.isActive&&navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file],title:doc.number});return}catch(e){if(e?.name==='AbortError')return}
 }
 const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
