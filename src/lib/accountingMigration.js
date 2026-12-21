// CSV staging only: imported summaries and statement entries are NOT accounting postings.
import {validDate,issued} from './businessOverview';
const norm=v=>String(v??'').trim().toLowerCase();
const header=v=>norm(v).replace(/[^a-z0-9]/g,'');
const fail=msg=>{throw Error(msg)};
export function parseCsv(text){
 if(typeof text!=='string'||text.length>2000000)fail('Choose a CSV smaller than 2 MB.');
 text=text.replace(/^\uFEFF/,'');
 const rows=[];let row=[],value='',quoted=false,closed=false;
 const field=()=>{row.push(value);value='';closed=false;};
 const line=()=>{field();if(row.some(v=>v.trim()))rows.push(row);row=[];};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c;continue;}
  if(c==='"'){if(value||closed)fail('Unexpected quote in CSV.');quoted=true;continue;}
  if(c===','){field();continue;}
  if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue;}
  if(closed)fail('Unexpected text after quoted CSV field.');
  value+=c;
 }
 if(quoted)fail('Unclosed quoted CSV field.');if(row.length||value||closed)line();
 if(rows.length<2)fail('CSV needs headings and at least one data row.');
 if(rows.length>10001)fail('Please split CSV files into 10,000 rows or fewer.');
 const headings=rows.shift().map(v=>v.trim()),keys=headings.map(header);
 if(keys.some(k=>!k)||new Set(keys).size!==keys.length)fail('Missing or duplicate CSV headings.');
 rows.forEach((r,i)=>{if(r.length!==headings.length)fail('Incorrect column count in data row '+(i+1)+'.')});
 return {headings,rows};
}
export function csvCents(raw){
 let s=String(raw??'').trim();
 if(!s)fail('Missing amount.');
 if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);
 s=s.replace(/^([+-]?)\$/,'$1');
 if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))fail('Invalid CAD amount: '+String(raw).slice(0,50));
 const sign=s.startsWith('-')?-1:1;
 const [whole,fraction='']=s.replace(/^[+-]/,'').replaceAll(',','').split('.');
 const cents=sign*(Number(whole)*100+Number(fraction.padEnd(2,'0')));
 if(!Number.isSafeInteger(cents)||Math.abs(cents)>1e12)fail('Amount exceeds supported range.');
 return cents||0;
}
const optionalCents=v=>String(v??'').trim()?csvCents(v):null;
export function csvDate(raw,format='ISO'){
 const s=String(raw??'').trim();if(validDate(s))return s;
 if(/^\d{4}\/\d{2}\/\d{2}$/.test(s)&&validDate(s.replaceAll('/','-')))return s.replaceAll('/','-');
 const p=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
 if(!p||!['MDY','DMY'].includes(format))fail('Use YYYY-MM-DD dates or select the export date format.');
 const d=p[3]+'-'+(format==='MDY'?p[1]:p[2]).padStart(2,'0')+'-'+(format==='MDY'?p[2]:p[1]).padStart(2,'0');
 if(!validDate(d))fail('Invalid date: '+s);return d;
}
const invoiceFields={
 number:['Invoice','Invoice Number','Invoice #','Invoice No','Invoice ID','Number'],
 customer:['Client','Client Name','Customer','Customer Name','Bill To'],
 date:['Invoice Date','Date','Issue Date','Date Issued'],
 due:['Due','Due Date','Payment Due Date'],total:['Total','Invoice Total','Total Amount','Amount','Grand Total'],
 paid:['Paid','Amount Paid','Total Paid','Payments'],balance:['Balance','Balance Due','Outstanding','Amount Due','Outstanding Balance'],
 status:['Status','Invoice Status'],currency:['Currency','Currency Code'],
 subtotal:['Subtotal','Sub Total'],gst:['GST','GST/HST','GST Amount'],pst:['PST','PST Amount'],
 tax:['Tax','Total Tax'],taxable:['Taxable','Taxable Amount'],paidDate:['Paid Date','Last Payment Date'],paymentDetails:['Payment Details'],email:['Client Email','Customer Email'],mobile:['Mobile','Mobile Phone'],phone:['Phone','Client Phone'],po:['PO #','PO Number','Purchase Order']
};
const bankFields={
 date:['Transaction Date','Date','Posting Date'],description:['Description 1','Description','Memo','Payee','Transaction Description'],
 detail:['Description 2','Details'],reference:['Cheque Number','Reference','Reference Number','Transaction ID'],
 amount:['CAD$','CAD','Amount','Transaction Amount','Signed Amount'],debit:['Debit','Withdrawal','Withdrawals','Debit Amount'],credit:['Credit','Deposit','Deposits','Credit Amount'],
 currency:['Currency','Currency Code'],usd:['USD$','USD'],account:['Account Number','Account'],accountType:['Account Type']
};
export const importFields=mode=>mode==='invoice'?invoiceFields:bankFields;
export function autoMapping(headings,mode){
 const keys=headings.map(header);
 return Object.fromEntries(Object.entries(importFields(mode)).map(([key,aliases])=>[key,aliases.map(a=>keys.indexOf(header(a))).find(i=>i>=0)??-1]));
}
const read=(row,map,key)=>String(row[map[key]]??'').trim();
function mappingCheck(map,required){
 if(required.some(k=>!(Number.isInteger(map[k])&&map[k]>=0)))fail('Map all required columns: '+required.join(', ')+'.');
 const used=Object.values(map).filter(x=>x>=0);if(new Set(used).size!==used.length)fail('A CSV column cannot fill two fields.');
}
function currencyCheck(v){if(v&&!['cad','canadian dollar','canadian dollars'].includes(norm(v)))fail('Only CAD records are supported.');}
function mapRows(rows,fn){return rows.map((r,i)=>{try{return fn(r)}catch(e){fail('Data row '+(i+1)+': '+e.message)}})}
const identity=(brand,number)=>JSON.stringify([brand,norm(number)]);
// The real Invoice Simple export's balance can be the next instalment, not total remaining.
// Preserve original amounts and actual dated payment rows, with discrepancies flagged rather than fabricated.
export function isInvoiceSimpleSummary(parsed){
 const keys=new Set(parsed.headings.map(header));
 return ['Invoice','Date','Due','Client','Tax','Subtotal','Total','Taxable','Paid','Paid date','Balance due','Payment details'].every(k=>keys.has(header(k)));
}
function parseHistoricalPayments(raw){
 if(!raw)return [];
 return raw.split('|').map((entry,index)=>{
  const parts=entry.split(';').map(s=>s.trim());
  if(parts.length!==3||!parts[2])fail('Unrecognized payment detail. Preserve the original export for review.');
  const amountCents=csvCents(parts[0]),date=csvDate(parts[1],'ISO');
  if(amountCents<=0)fail('Nonpositive payment detail requires separate review.');
  return {index,date,amountCents,method:parts[2]};
 });
}
export function stageInvoiceCsv(parsed,map,brandId,dateFormat){
 mappingCheck(map,['number','customer','date','total']);if(!brandId)fail('Choose a business.');
 const actual=isInvoiceSimpleSummary(parsed);
 return mapRows(parsed.rows,row=>{
  const v=k=>read(row,map,k);currencyCheck(v('currency'));
  if(!v('number')||!v('customer'))fail('Invoice number and customer are required.');
  const total=csvCents(v('total')),paid=optionalCents(v('paid')),balance=optionalCents(v('balance')),subtotal=optionalCents(v('subtotal')),gst=optionalCents(v('gst')),pst=optionalCents(v('pst'));
  const tax=optionalCents(v('tax')),taxable=optionalCents(v('taxable')),reviewFlags=[];
  // Historical credits/overpayments only for the recognized Invoice Simple format.
  if([total,paid,subtotal,gst,pst,tax,taxable].some(n=>n!==null&&n<0)||(!actual&&balance!==null&&balance<0))fail('Negative invoice summaries need separate review.');
  if(paid!==null&&balance!==null&&paid+balance!==total){if(!actual)fail('Paid plus balance does not equal total. Review credits or adjustments first.');reviewFlags.push('Reported due differs from total less paid');}
  if((paid!==null&&paid>total)||(balance!==null&&balance>total)){if(!actual)fail('Payment or balance exceeds total.');reviewFlags.push(paid!==null&&paid>total?'Reported overpayment / credit':'Reported balance exceeds invoice total');}
  if(subtotal!==null&&gst!==null&&pst!==null&&subtotal+gst+pst!==total){if(!actual)fail('Subtotal plus tax does not equal total.');reviewFlags.push('Subtotal plus GST/PST differs from total');}
  if(subtotal!==null&&tax!==null&&subtotal+tax!==total)reviewFlags.push('Subtotal plus source tax differs from total');
  const paymentDetails=v('paymentDetails'),payments=actual?parseHistoricalPayments(paymentDetails):[];
  if(paymentDetails&&paid!==null&&payments.reduce((sum,p)=>sum+p.amountCents,0)!==paid)reviewFlags.push('Payment detail sum differs from reported paid');
  if(!paymentDetails&&paid>0&&actual)reviewFlags.push('Paid amount has no individual payment details');
  const paidDate=v('paidDate')?csvDate(v('paidDate'),dateFormat):null;
  return {id:actual?'legacy:invoice-simple:'+norm(v('number')):'legacy:'+identity(brandId,v('number')),source:'Invoice Simple CSV',brandId,number:v('number'),customer:v('customer'),date:csvDate(v('date'),dateFormat),dueDate:v('due')?csvDate(v('due'),dateFormat):null,currency:'CAD',totalCents:total,paidCents:paid,balanceCents:balance,subtotalCents:subtotal,gstCents:gst,pstCents:pst,status:v('status')||'Unknown',sourceTaxCents:tax,sourceTaxableCents:taxable,paidDate,paymentDetails,payments,calculatedRemainingCents:paid===null?null:total-paid,reviewFlags,contact:{email:v('email'),mobile:v('mobile'),phone:v('phone')},purchaseOrder:v('po'),recognizedInvoiceSimple:actual};
 });
}
export function assignHistoricalInvoice(state,id,brandId){
 if(!state.brands.some(b=>b.id===brandId)&&brandId!=='unassigned')fail('Unknown business.');
 const row=(state.legacyInvoices||[]).find(r=>r.id===id);
 if(!row||!row.recognizedInvoiceSimple)fail('Historical invoice unavailable.');
 return {...state,legacyInvoices:state.legacyInvoices.map(r=>r.id===id?{...r,brandId}:r)};
}
export function invoiceImportPlan(state,rows){
 const previous=new Map((state.legacyInvoices||[]).map(r=>[r.id,r])),added=[],conflicts=[],duplicates=[];
 const native=new Set(state.documents.filter(d=>d.type==='invoice').map(d=>identity(d.brandId,d.number)));
 for(const row of rows){
  if(!state.brands.some(b=>b.id===row.brandId)&&!(row.recognizedInvoiceSimple&&row.brandId==='unassigned'))fail('Unknown business.');
  const old=previous.get(row.id);
  if(native.has(identity(row.brandId,row.number))){conflicts.push({row,reason:'Invoice number already exists in the app'});continue;}
  if(old){const comparable=row.recognizedInvoiceSimple?{...row,brandId:old.brandId}:row;if(JSON.stringify(old)===JSON.stringify(comparable))duplicates.push(row);else conflicts.push({row,reason:'Existing history differs; no record overwritten'});continue;}
  previous.set(row.id,row);added.push(row);
 }
 const conflicted=new Set(conflicts.map(c=>c.row.id));
 return {added:added.filter(r=>!conflicted.has(r.id)),duplicates,conflicts};
}
export function importInvoices(state,rows,skipConflicts=false){
 const p=invoiceImportPlan(state,rows);
 if(p.conflicts.length&&!skipConflicts)fail('Resolve invoice conflicts before importing. Existing records are unchanged.');
 return p.added.length?{...state,legacyInvoices:[...(state.legacyInvoices||[]),...p.added]}:state;
}
export function stageBankCsv(parsed,map,accountName,dateFormat){
 mappingCheck(map,['date','description']);
 const signed=map.amount>=0;
 if(!signed&&!(map.debit>=0&&map.credit>=0))fail('Map signed CAD amount, or both debit and credit columns.');
 if(signed&&(map.debit>=0||map.credit>=0))fail('Choose either signed amount or separate debit and credit columns.');
 const name=String(accountName||'').trim();
 if(!name||name.length>60||/\d{6,}/.test(name))fail('Enter a short account nickname, not an account number.');
 const accountIds=new Set(),accountTypes=new Set(),occurrences=new Map();
 return mapRows(parsed.rows,row=>{
  const v=k=>read(row,map,k);currencyCheck(v('currency'));
  if(v('usd')&&csvCents(v('usd'))!==0)fail('USD transactions need separate review.');
  const rawAccount=v('account'),type=v('accountType');
  if(map.account>=0&&!rawAccount)fail('Missing account number.');
  if(rawAccount)accountIds.add(rawAccount);if(type)accountTypes.add(type);
  if(accountIds.size>1||accountTypes.size>1)fail('Import one account at a time.');
  const suffix=rawAccount?rawAccount.slice(-4):'';
  const date=csvDate(v('date'),dateFormat),description=[v('description'),v('detail')].filter(Boolean).join(' · ');
  if(!description)fail('Missing transaction description.');
  let amount;
  if(signed)amount=csvCents(v('amount'));
  else{const debit=optionalCents(v('debit'))??0,credit=optionalCents(v('credit'))??0;if(debit<0||credit<0||(debit&&credit))fail('Debit and credit must be separate nonnegative amounts.');amount=credit-debit;}
  if(!amount)fail('Zero-value transactions need separate review.');
  const reference=v('reference'),accountKey=norm(name),signature=JSON.stringify([accountKey,date,amount,norm(description),norm(reference)]);
  const occurrence=(occurrences.get(signature)||0)+1;occurrences.set(signature,occurrence);
  return {id:'bank:'+signature+':'+occurrence,signature,occurrence,source:'Bank CSV',accountName:name,accountKey,accountSuffix:suffix,accountType:type,date,description,reference,amountCents:amount,currency:'CAD',match:null};
 });
}
export function bankImportPlan(state,rows){
 const saved=state.bankTransactions||[],byId=new Map(saved.map(r=>[r.id,r])),counts=new Map(),incoming=new Map(),added=[],duplicates=[],conflicts=[];
 const accountDetails=new Map(),maskedAccountNames=new Map();
 for(const r of saved){const detail=JSON.stringify([r.accountSuffix,r.accountType]);if(!accountDetails.has(r.accountKey))accountDetails.set(r.accountKey,new Set());accountDetails.get(r.accountKey).add(detail);if(r.accountSuffix){if(!maskedAccountNames.has(detail))maskedAccountNames.set(detail,new Set());maskedAccountNames.get(detail).add(r.accountKey)}}
 for(const r of saved)if(r.signature)counts.set(r.signature,(counts.get(r.signature)||0)+1);
 for(const r of rows)incoming.set(r.signature,(incoming.get(r.signature)||0)+1);
 for(const row of rows){
  const detail=JSON.stringify([row.accountSuffix,row.accountType]),known=accountDetails.get(row.accountKey),names=maskedAccountNames.get(detail);
  const mismatch=known&&(known.size!==1||!known.has(detail));
  const renamed=row.accountSuffix&&names&&(names.size!==1||!names.has(row.accountKey));
  const count=counts.get(row.signature)||0;
  if(mismatch||renamed){conflicts.push({row,reason:'Account nickname or identifying details differ from earlier import'});continue;}
  if(count&&count!==incoming.get(row.signature)){conflicts.push({row,reason:'Identical transactions have different occurrence counts; compare original statements'});continue;}
  if(byId.has(row.id)){duplicates.push(row);continue;}
  byId.set(row.id,row);added.push(row);
 }
 return {added,duplicates,conflicts};
}
export function importBank(state,rows){
 const p=bankImportPlan(state,rows);
 if(p.conflicts.length)fail('Resolve statement conflicts before importing. Existing records are unchanged.');
 return p.added.length?{...state,bankTransactions:[...(state.bankTransactions||[]),...p.added]}:state;
}
const cents=n=>Number.isFinite(Number(n))?Math.round(Number(n)*100):NaN;
const days=(a,b)=>Math.abs(Date.parse(a)-Date.parse(b))/86400000;
export function bankTargets(state){
 const out=[],brand=r=>r.brandId||state.jobs.find(j=>j.id===r.jobId)?.brandId||'';
 for(const doc of state.documents.filter(issued))for(const p of doc.payments||[]){
  if(!p.id||!validDate(p.date)||!(Number(p.amount)>0))continue;
  const job=state.jobs.find(j=>j.id===doc.jobId),customer=doc.billTo?.name||state.customers.find(c=>c.id===job?.customerId)?.name||'';
  out.push({key:JSON.stringify(['payment',doc.id,p.id]),kind:'payment',recordId:doc.id,paymentId:p.id,brandId:brand(doc),label:[doc.number,customer].filter(Boolean).join(' · '),date:p.date,amountCents:cents(p.amount)});
 }
 for(const e of state.expenses){
  const total=cents(Number(e.netAmount??e.amount??0)+Number(e.gst||0)+Number(e.pst||0));
  if(!e.id||!validDate(e.date)||!(total>0))continue;
  out.push({key:JSON.stringify(['expense',e.id]),kind:'expense',recordId:e.id,brandId:brand(e),label:e.vendor||'Expense',date:e.date,amountCents:-total});
 }
 return out;
}
const compatible=(row,target)=>!!target&&row.amountCents===target.amountCents&&validDate(row.date)&&days(row.date,target.date)<=7;
export function matchCandidates(state,row){
 const taken=new Set((state.bankTransactions||[]).filter(b=>b.id!==row.id&&b.match).map(b=>b.match.key));
 return bankTargets(state).filter(t=>!taken.has(t.key)&&compatible(row,t)).sort((a,b)=>days(row.date,a.date)-days(row.date,b.date));
}
export function bankMatchStatus(state,row,targetIndex){
 if(!row.match)return 'Unmatched';
 const target=targetIndex?targetIndex.get(row.match.key):bankTargets(state).find(t=>t.key===row.match.key);
 return compatible(row,target)&&target.date===row.match.date&&target.amountCents===row.match.amountCents&&target.brandId===row.match.brandId?'Matched':'Needs review';
}
export function matchBank(state,rowId,targetKey){
 const row=(state.bankTransactions||[]).find(b=>b.id===rowId);
 if(!row||row.match)fail('Choose an unmatched transaction.');
 const target=matchCandidates(state,row).find(t=>t.key===targetKey);
 if(!target)fail('Record changed or has already been matched.');
 return {...state,bankTransactions:state.bankTransactions.map(b=>b.id===rowId?{...b,match:target}:b)};
}
export function unmatchBank(state,rowId){return {...state,bankTransactions:(state.bankTransactions||[]).map(b=>b.id===rowId?{...b,match:null}:b)}}
// Arithmetic check only. No balance assertion is saved or considered closed.
export function statementCheck(state,accountKey,from,to,opening,closing){
 if(!accountKey||!validDate(from)||!validDate(to)||from>to)fail('Choose an account and valid statement start/end dates.');
 const openingCents=csvCents(opening),closingCents=csvCents(closing);
 const entries=(state.bankTransactions||[]).filter(r=>r.accountKey===accountKey&&r.date>=from&&r.date<=to);
 if(!entries.length)fail('No imported statement entries in that period.');
 const movement=entries.reduce((sum,r)=>sum+r.amountCents,0),expected=openingCents+movement;
 const targets=new Map(bankTargets(state).map(t=>[t.key,t]));
 return {count:entries.length,movementCents:movement,expectedCents:expected,differenceCents:closingCents-expected,reviewCount:entries.filter(r=>bankMatchStatus(state,r,targets)!=='Matched').length};
}
