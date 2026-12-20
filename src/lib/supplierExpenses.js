// Supplier email intake. All imported rows are review-only and never posted to accounting.
export const EXPENSE_CATEGORIES = ['Materials','Subcontractors','Fuel & auto','Tools & supplies','Travel','Meals - review','Insurance','Office & software','Telephone','Other'];
const norm = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g,'');
const cents = (v, label) => {
 if (v === '' || v === null || v === undefined || (typeof v !== 'number' && typeof v !== 'string') || !/^(?:\d+)(?:\.\d{1,2})?$/.test(String(v).trim())) throw Error('Enter a valid '+label+'.');
 const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 10000000) throw Error('Invalid '+label+'.');
 return Math.round(n*100);
};
const optionalMoney = v => {try{return cents(v,'amount')/100}catch{return null}};
const str = (v,max=250) => typeof v==='string'?v.trim().slice(0,max):'';
export function suggestCategory(vendor){
 const v = String(vendor||'').toLowerCase();
 if (/tri[\s-]*town|home depot|lumber|tricon truss|building suppl|rona|timber mart/.test(v)) return 'Materials';
 if (/contracting|electrician|plumbing|roofing contractor/.test(v)) return 'Subcontractors';
 if (/\b(shell|petro.canada|esso|chevron|husky|coop fuel|co.op fuel)\b/.test(v)) return 'Fuel & auto';
 if (/\b(icbc|insurance)\b/.test(v)) return 'Insurance';
 if (/quickbooks|intuit|netlify|invoice simple|software/.test(v)) return 'Office & software';
 if (/\b(telus|rogers|bell mobility|fido|koodo|virgin plus)\b/.test(v)) return 'Telephone';
 if (/restaurant|cafe|café|grocery|grocer|tim hortons|mcdonald/.test(v)) return 'Meals - review';
 return '';
}
export function emailSourceUrl(source){
 if(!source || !/^[a-zA-Z0-9_-]{5,128}$/.test(source.messageId||'') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(source.mailbox||'')) return null;
 return 'https://mail.google.com/mail/u/?authuser='+encodeURIComponent(source.mailbox)+'#all/'+encodeURIComponent(source.messageId);
}
export function draftKey(userId,rowId){return userId+':'+rowId;}
export function assertInboxOwner(state,userId) {
 if(!userId || [state.expenseInboxUserId,state.assistantSyncUserId,state.cloudBackupUserId].some(owner=>owner&&owner!==userId)) throw Error('Expense inbox account differs from this device. Sign in to the original account.');
}
export function pendingSupplierDrafts(rows,state,userId) {
 assertInboxOwner(state,userId);
 const done = state.expenseInboxDecisions||{};
 return rows.filter(row=>row.user_id===userId && typeof row.id==='string' && row.id && !done[draftKey(userId,row.id)] && !state.expenses.some(e=>e.supplierDraftKey===draftKey(userId,row.id)));
}
export function reviewFields(row){
 const p=row.payload||{}, source=p.source||{};
 if(!['invoice','receipt'].includes(p.documentKind)||!str(p.vendor)||!str(source.messageId)||!emailSourceUrl(source)) throw Error('Supplier document is incomplete. Review the original email.');
 return {
  vendor:str(p.vendor), invoiceNumber:str(p.invoiceNumber,100), date:str(p.date,10),
  netAmount:optionalMoney(p.netAmount),gst:optionalMoney(p.gst),pst:optionalMoney(p.pst),total:optionalMoney(p.total),
  category:EXPENSE_CATEGORIES.includes(p.category)?p.category:suggestCategory(p.vendor),
  documentKind:p.documentKind,source:{messageId:source.messageId,mailbox:source.mailbox,filename:str(source.filename,250),attachmentKey:str(source.attachmentKey,128)},brandId:null,jobId:''
 };
}
export function buildSupplierExpense(state,row,userId,fields){
 assertInboxOwner(state,userId);
 if(row.user_id!==userId)throw Error('Supplier document belongs to a different account.');
 const original=reviewFields(row),key=draftKey(userId,row.id);
 if(!pendingSupplierDrafts([row],state,userId).length)throw Error('This supplier document was already reviewed.');
 const vendor=str(fields.vendor), date=str(fields.date,10), reference=str(fields.invoiceNumber,100);
 if(!vendor)throw Error('Enter the supplier.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Enter the invoice date (YYYY-MM-DD).');
 if(!EXPENSE_CATEGORIES.includes(fields.category))throw Error('Choose an expense category.');
 if(!state.brands.some(b=>b.id===fields.brandId))throw Error('Choose a business.');
 if(fields.jobId&&!state.jobs.some(j=>j.id===fields.jobId&&j.brandId===fields.brandId))throw Error('Choose a job for the selected business.');
 const net=cents(fields.netAmount,'net amount'),gst=cents(fields.gst,'GST'),pst=cents(fields.pst,'PST'),total=cents(fields.total,'document total');
 if(total<=0||net+gst+pst!==total)throw Error('Net amount + GST + PST must equal the document total.');
 if(fields.confirmed!==true)throw Error('Confirm the cost and tax amounts against the original document.');
 if(state.expenses.some(e=>sameSupplierSource(e.supplierSource,original.source)))throw Error('This source document is already recorded.');
 if(reference && state.expenses.some(e=>norm(e.vendor)===norm(vendor)&&norm(e.supplierInvoiceNumber||e.invoiceNumber)===norm(reference)))throw Error('This supplier invoice number is already recorded.');
 if(state.expenses.some(e=>norm(e.vendor)===norm(vendor)&&e.date===date&&Math.round((Number(e.netAmount??e.amount??0)+Number(e.gst||0)+Number(e.pst||0))*100)===total) && fields.allowSimilar!==true)throw Error('Possible duplicate: same supplier, date and total. Check your expenses first.');
 return {id:'supplier-'+key,date,brandId:fields.brandId,vendor,jobId:fields.jobId||'',category:fields.category,netAmount:net/100,gst:gst/100,pst:pst/100,businessUse:true,receiptUri:null,supplierDraftKey:key,supplierInvoiceNumber:reference,supplierDocumentKind:original.documentKind,supplierSource:original.source};
}
export function recordSupplierExpense(state,row,userId,fields){
 const expense=buildSupplierExpense(state,row,userId,fields);
 return {...state,expenseInboxUserId:userId,expenses:[...state.expenses,expense],expenseInboxDecisions:{...(state.expenseInboxDecisions||{}),[expense.supplierDraftKey]:'recorded'}};
}
export function dismissSupplierDraft(state,row,userId){
 assertInboxOwner(state,userId);
 if(!pendingSupplierDrafts([row],state,userId).length)return state;
 return {...state,expenseInboxUserId:userId,expenseInboxDecisions:{...(state.expenseInboxDecisions||{}),[draftKey(userId,row.id)]:'dismissed'}};
}

const FILE_OWNER='local-file-import';
function sameSupplierSource(a,b){
 if(!a||!b||typeof a.mailbox!=='string'||typeof b.mailbox!=='string'||a.mailbox.toLowerCase()!==b.mailbox.toLowerCase()||a.messageId!==b.messageId)return false;
 return a.attachmentKey&&b.attachmentKey?a.attachmentKey===b.attachmentKey:a.filename===b.filename;
}
const offlineView=state=>({...state,expenseInboxUserId:null,assistantSyncUserId:null,cloudBackupUserId:null});
export function parseSupplierImport(text){
 if(typeof text!=='string'||text.length>2000000)throw Error('Choose a supplier inbox JSON file under 2 MB.');
 let envelope;try{envelope=JSON.parse(text)}catch{throw Error('Not valid JSON. Choose a Forsyth supplier inbox file.')}
 if(envelope?.format!=='forsyth-supplier-inbox-v1'||!Array.isArray(envelope.documents)||envelope.documents.length>500)throw Error('Not a Forsyth supplier inbox file.');
 const seen=new Set();
 return envelope.documents.map(doc=>{
  if(!/^[a-f0-9]{64}$/.test(doc?.id||'')||seen.has(doc.id))throw Error('Invalid or repeated supplier document identifier.');
  seen.add(doc.id);
  const row={id:doc.id,user_id:FILE_OWNER,payload:doc.payload};
  const f=reviewFields(row);
  if(f.source.attachmentKey!==doc.id)throw Error('Supplier document identifier does not match its source.');
  // Store only validated fields, not any extra content included in an imported file.
  return {...row,payload:{documentKind:f.documentKind,vendor:f.vendor,invoiceNumber:f.invoiceNumber,date:f.date,netAmount:f.netAmount,gst:f.gst,pst:f.pst,total:f.total,category:f.category,source:f.source}};
 });
}
export function mergeSupplierImports(state,rows){
 if(!Array.isArray(rows))throw Error('Invalid supplier inbox rows.');
 const current=state.supplierFileDrafts||[],ids=new Set(current.map(r=>r.id));
 const add=[];
 for(const row of rows){
  if(row.user_id!==FILE_OWNER||!/^([a-f0-9]{64})$/.test(row.id))throw Error('Invalid local supplier document.');
  reviewFields(row);
  if(ids.has(row.id)||state.expenses.some(e=>sameSupplierSource(e.supplierSource,row.payload.source)))continue;
  ids.add(row.id);add.push(row);
 }
 return add.length?{...state,supplierFileDrafts:[...current,...add]}:state;
}
export function pendingFileSupplierDrafts(state){
 return pendingSupplierDrafts(state.supplierFileDrafts||[],offlineView(state),FILE_OWNER);
}
export function buildFileSupplierExpense(state,row,fields){
 return buildSupplierExpense(offlineView(state),row,FILE_OWNER,fields);
}
export function recordFileSupplierExpense(state,row,fields){
 const expense=buildFileSupplierExpense(state,row,fields);
 return {...state,expenses:[...state.expenses,expense],expenseInboxDecisions:{...(state.expenseInboxDecisions||{}),[expense.supplierDraftKey]:'recorded'}};
}
export function dismissFileSupplierDraft(state,row){
 if(!pendingFileSupplierDrafts(state).some(r=>r.id===row.id))return state;
 return {...state,expenseInboxDecisions:{...(state.expenseInboxDecisions||{}),[draftKey(FILE_OWNER,row.id)]:'dismissed'}};
}
