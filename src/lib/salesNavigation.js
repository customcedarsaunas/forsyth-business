import {documentTotals} from './calc';

// Display-only selectors. Do not rewrite or migrate stored records.
export function documentParty(state, doc) {
  const job=state.jobs.find(j=>j.id===doc.jobId);
  const customer=state.customers.find(c=>c.id===job?.customerId);
  return {job,customer,name:doc.billTo?.name||customer?.name||'Client not specified'};
}
export function salesDocuments(state,type,filter='all',query='') {
  const needle=query.trim().toLowerCase();
  return state.documents.filter(doc=>{
    if(doc.type!==type||doc.brandId!==state.activeBrandId) return false;
    const {job,customer,name}=documentParty(state,doc);
    if(![doc.number,doc.title,job?.name,name,doc.billTo?.email,customer?.email].join(' ').toLowerCase().includes(needle)) return false;
    if(filter==='archived') return !!doc.archived;
    if(doc.archived) return false;
    if(filter==='draft') return doc.status==='draft';
    if(filter==='outstanding') return doc.status!=='void'&&doc.status!=='draft'&&(type==='invoice'?documentTotals(doc,state.settings).balance>0:!['accepted','converted','declined','rejected'].includes(doc.status));
    if(filter==='paid') return doc.status!=='void'&&doc.status!=='draft'&&(type==='invoice'?documentTotals(doc,state.settings).balance<=0:['accepted','converted'].includes(doc.status));
    return true;
  }).reverse();
}
export function documentStatus(doc, totals) {
  if(doc.archived)return 'Archived';
  if(doc.status==='draft')return 'Draft';
  if(doc.status==='void')return 'Void';
  if(doc.type==='invoice'&&totals.balance<=0)return 'Paid';
  return ({partial:'Part paid',sent:'Sent',accepted:'Accepted',converted:'Converted',paid:'Paid',declined:'Declined',rejected:'Rejected'})[doc.status]||doc.status||'Draft';
}
