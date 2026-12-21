// A review export contains distinct record types, not a journal or tax return.
import {documentTotals} from './calc';
import {issued,validDate} from './businessOverview';
import {bankMatchStatus,bankTargets} from './accountingMigration';
const cell=value=>{
 let text=String(value??'');
 if(typeof value==='string'&&/^[\s\uFEFF]*[=+@\-\t\r]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
};
const dollars=cents=>cents===null||cents===undefined?'':cents/100;
export function reviewYears(state){
 const years=new Set();
 for(const r of [...state.documents,...state.documents.flatMap(d=>d.payments||[]),...state.expenses,...state.mileage,...(state.legacyInvoices||[]),...(state.legacyInvoices||[]).flatMap(r=>r.payments||[]),...(state.bankTransactions||[])])if(validDate(r.date))years.add(r.date.slice(0,4));
 return [...years].sort().reverse();
}
export function accountingReviewCsv(state,year='all'){
 if(year!=='all'&&!/^\d{4}$/.test(year))throw Error('Choose a valid review year.');
 const rows=[['Record type','Record ID','Date','Business','Job','Invoice number','Description','Category / source','Currency','Subtotal / net','GST','PST','Invoice total','Payment received','Expense paid','Statement amount (signed)','Historical paid','Historical balance','Kilometres','Status','Linked record key','Date review','Account nickname','Combined historical tax','Historical taxable','Calculated historical remainder','Historical payment amount (not posted)','Source review flags','Due date','Payment method']];
 const brand=id=>id==='unassigned'?'Unassigned division':state.brands.find(b=>b.id===id)?.displayName||'';
 const job=r=>state.jobs.find(j=>j.id===r.jobId);
 const owns=r=>brand(r.brandId||job(r)?.brandId);
 const dateReview=date=>validDate(date)?'':'Missing or invalid date';
 const include=date=>year==='all'||(validDate(date)&&date.startsWith(year+'-'))||!validDate(date);
 const client=d=>d.billTo?.name||state.customers.find(c=>c.id===job(d)?.customerId)?.name||'';
 for(const d of state.documents){
  if(d.type!=='invoice')continue;
  if(include(d.date)){
   const t=documentTotals(d,state.settings);
   rows.push([issued(d)?'Issued invoice':'Excluded invoice',d.id,d.date,owns(d),job(d)?.name,d.number,client(d),'Native invoice','CAD',t.subtotal,t.gst,t.pst,t.total,'','','','','','',d.status,'',dateReview(d.date),'']);
  }
  if(issued(d))for(const p of d.payments||[])if(include(p.date))rows.push(['Payment',p.id,p.date,owns(d),job(d)?.name,d.number,client(d),'Recorded invoice payment','CAD','','','','',Number(p.amount),'','','','','',d.status,JSON.stringify(['payment',d.id,p.id]),dateReview(p.date),'']);
 }
 for(const e of state.expenses)if(include(e.date)){
  const net=Number(e.netAmount??e.amount??0),gst=Number(e.gst||0),pst=Number(e.pst||0);
  rows.push([e.businessUse===false?'Personal expense (excluded)':'Expense',e.id,e.date,owns(e),job(e)?.name,'',e.vendor,e.category,'CAD',net,gst,pst,'','',Math.round((net+gst+pst)*100)/100,'','','','','','',dateReview(e.date),'']);
 }
 for(const m of state.mileage)if(include(m.date))rows.push(['Mileage',m.id,m.date,owns(m),job(m)?.name,'',m.purpose,'Travel','','','','','','','','','','',Number(m.km),'','',dateReview(m.date),'']);
 for(const r of state.legacyInvoices||[]){
  if(include(r.date))rows.push(['Historical invoice (not posted)',r.id,r.date,brand(r.brandId),'',r.number,r.customer,r.source,'CAD',dollars(r.subtotalCents),dollars(r.gstCents),dollars(r.pstCents),dollars(r.totalCents),'','','',dollars(r.paidCents),dollars(r.balanceCents),'',r.status,'',dateReview(r.date),'',dollars(r.sourceTaxCents),dollars(r.sourceTaxableCents),dollars(r.calculatedRemainingCents),'',(r.reviewFlags||[]).join('; '),r.dueDate,'']);
  for(const [index,p] of (r.payments||[]).entries())if(include(p.date)){
   const row=Array(rows[0].length).fill('');
   Object.assign(row,{0:'Historical payment (not posted)',1:r.id+':payment:'+index,2:p.date,3:brand(r.brandId),5:r.number,6:r.customer,7:r.source,8:'CAD',20:r.id,21:dateReview(p.date),26:dollars(p.amountCents),29:p.method});rows.push(row);
  }
 }
 const targetIndex=new Map(bankTargets(state).map(t=>[t.key,t]));
 for(const r of state.bankTransactions||[])if(include(r.date))rows.push(['Statement entry (not posted)',r.id,r.date,brand(r.match?.brandId),'','',r.description,r.source,'CAD','','','','','','',dollars(r.amountCents),'','','',bankMatchStatus(state,r,targetIndex),r.match?.key,dateReview(r.date),r.accountName]);
 return rows.map(row=>Array.from({length:rows[0].length},(_,i)=>cell(row[i])).join(',')).join('\r\n');
}
