import {documentTotals,round2} from './calc';

// Display-only selectors. Do not rewrite or migrate stored records.
export function documentParty(state, doc) {
  const job=state.jobs.find(j=>j.id===doc.jobId);
  const customer=state.customers.find(c=>c.id===job?.customerId);
  return {job,customer,name:doc.billTo?.name||customer?.name||'Client not specified'};
}
export function salesDocuments(state,type,filter='all',query='') {
  const needle=query.trim().toLowerCase();
  return state.documents.filter(doc=>{
    if(doc.type!==type||(doc.brandId||state.jobs.find(j=>j.id===doc.jobId)?.brandId)!==state.activeBrandId) return false;
    const {job,customer,name}=documentParty(state,doc);
    if(![doc.number,doc.title,job?.name,name,doc.billTo?.email,customer?.email].join(' ').toLowerCase().includes(needle)) return false;
    if(filter==='archived') return !!doc.archived;
    if(doc.archived&&!(type==='invoice'&&filter==='outstanding')) return false;
    if(filter==='draft') return doc.status==='draft';
    if(filter==='outstanding') return doc.status!=='void'&&doc.status!=='draft'&&(type==='invoice'?documentTotals(doc,state.settings).balance>0:!['accepted','converted','declined','rejected'].includes(doc.status));
    if(filter==='paid') return doc.status!=='void'&&doc.status!=='draft'&&(type==='invoice'?documentTotals(doc,state.settings).balance<=0:['accepted','converted'].includes(doc.status));
    return true;
  }).reverse().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
}
export function documentStatus(doc, totals) {
  if(doc.archived)return 'Archived';
  if(doc.status==='draft')return 'Draft';
  if(doc.status==='void')return 'Void';
  if(doc.type==='invoice'&&totals.balance<=0)return 'Paid';
  if(doc.type==='invoice'&&doc.status==='paid'&&totals.balance>0)return totals.paid>0?'Part paid':'Outstanding';
  return ({partial:'Part paid',sent:'Sent',accepted:'Accepted',converted:'Converted',paid:'Paid',declined:'Declined',rejected:'Rejected'})[doc.status]||doc.status||'Draft';
}

// Dates come from the stored document or payment. Never substitute today's date.
export function displayDate(value){
  const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return '';
  const date=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3])));
  if(date.toISOString().slice(0,10)!==m[0])return '';
  return date.toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
}
export function rowStatus(doc,totals){
  const status=documentStatus(doc,totals);
  if(status==='Paid'){
    const dated=(doc.payments||[]).filter(p=>Number(p.amount)>0).map(p=>p.date).filter(d=>displayDate(d)).sort();
    const date=displayDate(dated[dated.length-1]);
    return {text:date?'Paid '+date:'Paid',tone:'good'};
  }
  if(doc.type==='invoice'&&!doc.archived&&!['draft','void'].includes(doc.status)&&totals.balance>0){
    const date=displayDate(doc.dueDate);
    const partial=totals.paid>0;
    return {text:partial?'Part paid · '+(date?'Due '+date:'Balance due'):date?'Due '+date:'Payment due',tone:partial?'part':'neutral'};
  }
  return {text:status,tone:status==='Accepted'?'good':status==='Draft'?'draft':'neutral'};
}
export function groupSalesByYear(docs,settings,filter,type){
  const groups=new Map();
  for(const doc of docs){
    const year=/^\d{4}-/.test(doc.date||'')?String(doc.date).slice(0,4):'Undated';
    if(!groups.has(year))groups.set(year,{year,docs:[],amount:0,label:filter==='outstanding'&&type==='invoice'?'Balance due':filter==='draft'?'Draft total':type==='invoice'?'Issued total':'Estimate total'});
    const group=groups.get(year);
    group.docs.push(doc);
    if(doc.status==='draft'){group.draftCount=(group.draftCount||0)+1;group.draftTotal=round2((group.draftTotal||0)+documentTotals(doc,settings).total);}
    if(doc.status==='void'||(type==='invoice'&&filter!=='draft'&&doc.status==='draft'))continue;
    const t=documentTotals(doc,settings);
    group.amount=round2(group.amount+(filter==='outstanding'&&type==='invoice'?t.balance:t.total));
  }
  return [...groups.values()].sort((a,b)=>a.year==='Undated'?1:b.year==='Undated'?-1:b.year.localeCompare(a.year));
}
export function recordedPayments(state){
  return state.documents.filter(d=>(d.brandId||state.jobs.find(j=>j.id===d.jobId)?.brandId)===state.activeBrandId&&d.type==='invoice'&&d.status!=='void').flatMap(doc=>(doc.payments||[]).filter(p=>Number.isFinite(Number(p.amount))&&Number(p.amount)>0).map((payment,index)=>({doc,payment,key:doc.id+':'+(payment.id||index),name:documentParty(state,doc).name}))).sort((a,b)=>String(b.payment.date||'').localeCompare(String(a.payment.date||'')));
}

// Drafts and void documents are not money currently owed. Include all brands.
export function openIssuedInvoiceBalance(state){
 return round2(state.documents.filter(d=>d.type==='invoice'&&!['draft','void'].includes(d.status)).reduce((sum,d)=>sum+Math.max(0,documentTotals(d,state.settings).balance),0));
}
