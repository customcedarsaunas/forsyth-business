// Import drafts and verified delivery receipts without replacing local financial records.
import {nextDocumentNumber} from './calc';
const copy=value=>JSON.parse(JSON.stringify(value));
const text=(value,label,max=20000)=>{if(typeof value!=='string'||value.length>max)throw Error(`Invalid ${label}.`);return value;};
const amount=(value,label)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw Error(`Invalid ${label}.`);return value;};
const norm=v=>String(v??'').trim();
const email=v=>norm(v).toLowerCase();
const editableText=v=>String(v??'');
const editableTaxCodes=['GST','PST','GST_PST','EXEMPT'];
const editableLine=i=>!i.expenseId&&!i.receiptUri&&!i.reimbursementMode&&editableTaxCodes.includes(i.taxCode);
function eligibleDraft(doc){
 return doc&&doc.status==='draft'&&['invoice','estimate'].includes(doc.type)&&!doc.archived&&!doc.delivery&&!doc.sentAt&&!doc.signedAt&&!doc.signature&&!doc.monthlyPayment&&!doc.editorDraft?.monthly&&!(doc.sendHistory||[]).length&&!(doc.payments||[]).length&&Array.isArray(doc.items)&&doc.items.every(editableLine)&&(!doc.draftIncomplete||doc.editorDraft&&Array.isArray(doc.editorDraft.items)&&doc.editorDraft.items.every(editableLine));
}
const lineProjection=i=>({id:editableText(i.id),description:editableText(i.description),notes:editableText(i.notes),qty:editableText(i.qty),unit:editableText(i.unit||'item'),unitPrice:editableText(i.unitPrice),internalCost:editableText(i.internalCost??0),taxCode:editableText(i.taxCode)});
function draftRevision(doc,state){
 const raw=doc.editorDraft;
 return JSON.stringify({id:doc.id,number:doc.number,type:doc.type,brandId:doc.brandId,jobId:doc.jobId||'',customer:doc.billTo?.name||'',status:doc.status,title:editableText(doc.title),notes:editableText(doc.notes),items:doc.items.map(lineProjection),gstRate:doc.gstRate??state.settings.gstRate,pstRate:doc.pstRate??state.settings.pstRate,taxInclusive:!!doc.taxInclusive,draftIncomplete:!!doc.draftIncomplete,editor:raw?{title:editableText(raw.title),notes:editableText(raw.notes),items:(raw.items||[]).map(lineProjection)}:null});
}
// Publish only currently editable, unsent drafts and edit receipts, not the device backup.
export function editableDraftIndex(state,userId,deviceId){
 const owners=[state.assistantSyncUserId,state.cloudBackupUserId,state.expenseInboxUserId].filter(Boolean);
 if(!userId||!deviceId||owners.some(owner=>owner!==userId))return null;
 const documents=state.documents.filter(eligibleDraft).map(doc=>({id:doc.id,number:doc.number,type:doc.type,brandId:doc.brandId,customer:doc.billTo?.name||doc.editorDraft?.client||'',job:state.jobs.find(j=>j.id===doc.jobId)?.name||doc.editorDraft?.jobName||'',title:doc.title||'',notes:doc.notes||'',items:doc.items.map(lineProjection),gstRate:doc.gstRate??state.settings.gstRate,pstRate:doc.pstRate??state.settings.pstRate,taxInclusive:!!doc.taxInclusive,draftIncomplete:!!doc.draftIncomplete,revision:draftRevision(doc,state)}));
 const receipts=(state.assistantDocumentEditReceipts||[]).filter(r=>r.userId===userId&&r.deviceId===deviceId).slice(-100);
 return {version:1,documents,receipts};
}
function applyDocumentEdit(state,row,userId){
 const edit=row.payload.edit;
 if(!edit||typeof edit.documentId!=='string'||!edit.documentId||typeof edit.expectedRevision!=='string'||!edit.expectedRevision)throw Error('Edit requires a document ID and current revision.');
 const index=state.documents.findIndex(d=>d.id===edit.documentId),old=state.documents[index];
 if(!eligibleDraft(old))throw Error('The original editable draft is missing, issued, archived, or has linked accounting records. No document was changed.');
 if(draftRevision(old,state)!==edit.expectedRevision)throw Error('This draft changed on your device. No document was changed.');
 const p=edit.patch;
 if(!p||typeof p!=='object'||Array.isArray(p)||!Object.keys(p).length||Object.keys(p).some(k=>!['title','notes','items'].includes(k)))throw Error('Only draft title, notes and line items can be edited remotely.');
 const next={...old};
 if(Object.prototype.hasOwnProperty.call(p,'title'))next.title=text(p.title,'title',500);
 if(Object.prototype.hasOwnProperty.call(p,'notes'))next.notes=text(p.notes,'notes');
 if(Object.prototype.hasOwnProperty.call(p,'items')){
  if(!Array.isArray(p.items)||!p.items.length||p.items.length>200)throw Error('Invalid replacement line items.');
  const ids=new Set();
  next.items=p.items.map((item,i)=>{
   if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).some(k=>!['id','description','notes','qty','unit','unitPrice','internalCost','taxCode'].includes(k)))throw Error('Invalid line item.');
   const prior=item.id===undefined?null:old.items.find(x=>x.id===item.id);
   if(item.id!==undefined&&!prior)throw Error('Unknown existing line ID.');
   const id=prior?.id||`assistant-edit-${row.id}-${i}`;if(ids.has(id))throw Error('Duplicate line ID.');ids.add(id);
   const description=text(item.description,'description');if(!description.trim())throw Error('Line description is required.');
   const qty=amount(item.qty,'quantity');if(qty<=0)throw Error('Line quantity must be positive.');
   const unitPrice=amount(item.unitPrice,'price'),internalCost=amount(item.internalCost??prior?.internalCost??0,'cost');
   if(!editableTaxCodes.includes(item.taxCode))throw Error('Invalid line tax code.');
   const line={...prior,id,description,notes:text(item.notes??prior?.notes??'','line notes'),qty,unit:text(item.unit||'item','unit',100),unitPrice,internalCost,taxCode:item.taxCode};
   if(prior&&(Number(prior.unitPrice)!==unitPrice||Number(prior.internalCost??0)!==internalCost)){delete line.markupBase;delete line.markupPct;}
   return line;
  });
 }
 // Incomplete drafts reopen from editorDraft rather than the saved display document.
 // Mirror only changed fields; keep all unrelated unfinished entries and attachments.
 if(old.draftIncomplete&&old.editorDraft){
  next.editorDraft={...old.editorDraft};
  if(Object.prototype.hasOwnProperty.call(p,'title')){next.editorDraft.title=next.title;next.editorDraft.showTitle=!!next.title;}
  if(Object.prototype.hasOwnProperty.call(p,'notes'))next.editorDraft.notes=next.notes;
  if(Object.prototype.hasOwnProperty.call(p,'items'))next.editorDraft.items=next.items.map(i=>({...i,qty:String(i.qty),unitPrice:String(i.unitPrice),internalCost:String(i.internalCost??0)}));
 }
 state.documents[index]=next;
}
const receiptFor=(row,d,customer)=>{
 const r=row.payload?.delivery;
 if(!r)return null;
 if(r.provider!=='gmail'||!norm(r.messageId)||!norm(r.number)||!norm(r.recipient)||!Number.isFinite(Date.parse(r.sentAt))||r.number!==d.number||email(r.recipient)!==email(customer.email)||/^TEST/i.test(r.number)||/TEST ONLY|DO NOT PAY/i.test(d.title||''))throw Error('Invalid verified delivery receipt.');
 if(!Number.isFinite(d.gstRate)||!Number.isFinite(d.pstRate))throw Error('Sent document requires explicit tax rates.');
 return r;
};
const lineSignature=items=>JSON.stringify((items||[]).map(i=>[norm(i.description),norm(i.notes),Number(i.qty),norm(i.unit||'item'),Number(i.unitPrice),norm(i.taxCode)]));
function sameIssuedDocument(local,d,customer,job,settings){
 return local.number===d.number&&local.type===d.type&&local.brandId===d.brandId&&local.date===d.date&&norm(local.title)===norm(d.title||job.name)&&
 norm(local.billTo?.name)===norm(customer.name)&&email(local.billTo?.email)===email(customer.email)&&norm(local.billTo?.phone)===norm(customer.phone)&&norm(local.billTo?.address)===norm(customer.address)&&
 lineSignature(local.items)===lineSignature(d.items)&&norm(local.notes)===norm(d.notes)&&norm(local.paymentInstructions)===norm(d.paymentInstructions)&&
 norm(local.dueDate)===norm(d.dueDate)&&norm(local.taxExemptNumber)===norm(d.taxExemptNumber)&&
 Number(local.gstRate??settings.gstRate)===d.gstRate&&Number(local.pstRate??settings.pstRate)===d.pstRate&&!!local.taxInclusive===!!d.taxInclusive&&
 Number(local.depositPct||0)===Number(d.depositPct||0)&&JSON.stringify(local.paymentPlan||[100])===JSON.stringify(d.paymentPlan||[100])&&!local.lateFeeEnabled;
}
function applyReceipt(local,r){
 if(local.delivery?.messageId===r.messageId)return false;
 if(local.archived||local.status==='void')return false;
 if(local.status==='draft')local.status='sent';
 local.delivery={provider:'gmail',messageId:r.messageId,number:r.number,recipient:r.recipient,sentAt:r.sentAt};local.sentAt=local.sentAt||r.sentAt;return true;
}
export function mergeAssistantDraftsResult(current,rows,userId,profiles=[],deviceId=null){
 const owners=[current.assistantSyncUserId,current.cloudBackupUserId,current.expenseInboxUserId].filter(Boolean);
 if(!userId||owners.some(owner=>owner!==userId))return {state:current,added:0,errors:[{message:"Draft account differs from this device. Sign in with your original account."}]};
 const state=copy(current),applied=new Set(state.receivedAssistantDrafts||[]),errors=[];let added=0,changed=false;
 // Owner-scoped cloud profiles supply missing contact details; never overwrite user edits.
 for(const brand of state.brands){
  const profile=profiles.filter(p=>p.user_id===userId&&norm(p.name).toLowerCase()===norm(brand.displayName).toLowerCase());
  if(profile.length!==1)continue;
  for(const [local,remote] of [['address','address'],['phone','phone'],['email','email'],['gstNumber','tax_number']]){
   if(!norm(brand[local])&&norm(profile[0][remote])){brand[local]=profile[0][remote];changed=true;}
  }
 }
 for(const row of rows){
  const key=`${userId}:${row.id}`;
  try{
   if(row.user_id!==userId||typeof row.id!=='string'||!row.id)throw Error('Draft belongs to a different account.');
   if(row.payload?.operation==='edit_document'){
    if(!deviceId||row.payload.edit?.deviceId!==deviceId)continue;
    if(applied.has(key)||(current.assistantAppliedDraftIds||[]).includes(row.id))continue;
    let status='applied',message='Existing draft updated.';
    try{applyDocumentEdit(state,row,userId)}catch(error){status='rejected';message=String(error.message||error);errors.push({id:row.id,message});}
    state.assistantDocumentEditReceipts=[...(state.assistantDocumentEditReceipts||[]),{userId,deviceId,requestId:row.id,documentId:typeof row.payload.edit?.documentId==='string'?row.payload.edit.documentId:'',status,message}].slice(-100);
    state.assistantSyncUserId=userId;applied.add(key);changed=true;continue;
   }
   const {customer,job,document:d}=row.payload||{};
   if(applied.has(key)||(current.assistantAppliedDraftIds||[]).includes(row.id)){
    if(!row.payload?.delivery)continue;
    const r=receiptFor(row,d,customer);
    const local=state.documents.find(x=>x.assistantDraftId===row.id&&x.assistantAccountId===userId||x.id===`remote-${userId}-${row.id}`||d.id&&x.id===d.id);
    if(!local)continue; // a deleted local document is not recreated
    if(local.delivery?.messageId===r.messageId)continue;
    if(!sameIssuedDocument(local,d,customer,job,state.settings))throw Error('Sent invoice differs from the local document; no status changed.');
    changed=applyReceipt(local,r)||changed;continue;
   }
   if(!customer||!job||!d||d.status!=='draft'||!['invoice','estimate'].includes(d.type))throw Error('Only draft invoices and estimates can be delivered.');
   const receipt=receiptFor(row,d,customer);
   const brandId=text(d.brandId,'business');if(job.brandId!==brandId||!state.brands.some(b=>b.id===brandId))throw Error('Unknown business.');
   const name=text(customer.name,'client name',250).trim(),title=text(d.title||job.name,'title',500);if(!name)throw Error('Client name is required.');
   if(!Array.isArray(d.items)||!d.items.length||d.items.length>200)throw Error('Invalid line items.');
   const docId=`remote-${userId}-${row.id}`;
   const items=d.items.map((i,n)=>({id:`${docId}-line-${n}`,description:text(i.description,'description'),notes:text(i.notes||'','line notes'),qty:amount(i.qty,'quantity'),unit:text(i.unit||'item','unit',100),unitPrice:amount(i.unitPrice,'price'),internalCost:amount(i.internalCost??0,'cost'),taxCode:['GST','PST','GST_PST','EXEMPT'].includes(i.taxCode)?i.taxCode:(()=>{throw Error('Invalid tax code.');})()}));
   const plan=d.paymentPlan||[100];if(!Array.isArray(plan)||!plan.length||plan.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<=0)||Math.abs(plan.reduce((a,b)=>a+b,0)-100)>.001)throw Error('Invalid payment plan.');
   const depositPct=amount(d.depositPct??0,'deposit');if(depositPct>100)throw Error('Invalid deposit.');
   const cleanCustomer={id:`${docId}-client`,name,email:text(customer.email||'','email',500),phone:text(customer.phone||'','phone',100),address:text(customer.address||'','address',2000),notes:text(customer.notes||'','client notes')};
   const cleanJob={id:`${docId}-job`,name:text(job.name,'job name',500),brandId,status:'active',taxProfile:items[0].taxCode,site:text(job.site||'','site',2000),notes:text(job.notes||'','job notes'),budget:amount(job.budget??0,'budget')};
   const date=text(d.date,'date',10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid date.');
   const doc={id:docId,type:d.type,brandId,title,status:'draft',date,items,notes:text(d.notes||'','notes'),paymentInstructions:text(d.paymentInstructions||'','payment instructions'),paymentPlan:plan,depositPct,taxInclusive:d.taxInclusive===true,photos:[],contacts:[],payments:[],lateFeeEnabled:false,assistantDraftId:row.id,assistantAccountId:userId};
   if(d.gstRate!==undefined)doc.gstRate=amount(d.gstRate,'GST rate');if(d.pstRate!==undefined)doc.pstRate=amount(d.pstRate,'PST rate');if(d.dueDate)doc.dueDate=text(d.dueDate,'due date',10);if(d.taxExemptNumber)doc.taxExemptNumber=text(d.taxExemptNumber,'tax exemption number',200);
   // Validate the entire incoming payload before any arrays are changed.
   const prior=state.documents.find(x=>x.id===docId||d.id&&x.id===d.id||x.assistantRequestId===row.id||x.assistantDraftId===row.id&&x.assistantAccountId===userId);
   if(prior){
    if(receipt){if(!sameIssuedDocument(prior,d,customer,job,state.settings))throw Error('Sent invoice differs from the local document; no status changed.');changed=applyReceipt(prior,receipt)||changed;}
    applied.add(key);continue;
   }
   const matching=state.customers.filter(c=>c.name.trim().toLowerCase()===name.toLowerCase());
   const byId=customer.id&&state.customers.find(c=>c.id===customer.id);
   if(byId&&byId.name.trim().toLowerCase()!==name.toLowerCase())throw Error('Draft client ID and name disagree.');
   if(!byId&&matching.length>1)throw Error('Multiple clients match the draft. A specific client ID is needed.');
   const existing=byId||(matching.length===1?matching[0]:null);const c=existing||cleanCustomer;
   cleanJob.customerId=c.id;doc.jobId=cleanJob.id;doc.number=receipt?text(receipt.number,'invoice number',100):nextDocumentNumber(state,d.type);
   if(receipt&&state.documents.some(x=>x.number===doc.number))throw Error('Sent invoice number already exists; no duplicate created.');
   doc.billTo={name:c.name,email:c.email||cleanCustomer.email,phone:c.phone||cleanCustomer.phone,address:c.address||cleanCustomer.address};
   if(receipt){
    // Preserve the exact customer snapshot on the already-issued PDF.
    doc.billTo={name:cleanCustomer.name,email:cleanCustomer.email,phone:cleanCustomer.phone,address:cleanCustomer.address};
    if(!sameIssuedDocument(doc,d,customer,job,state.settings))throw Error('Sent invoice details do not match.');
    applyReceipt(doc,receipt);
   }
   const sameJobs=state.jobs.filter(j=>j.customerId===c.id&&j.brandId===brandId&&j.name===cleanJob.name);
   const previousJob=job.id&&state.jobs.find(j=>j.id===job.id);
   if(!previousJob&&sameJobs.length>1)throw Error('Multiple jobs match the draft. A specific job ID is needed.');
   if(previousJob&&(previousJob.customerId!==c.id||previousJob.brandId!==brandId))throw Error('Draft job owner mismatch.');
   const targetJob=previousJob||sameJobs[0]||cleanJob;doc.jobId=targetJob.id;
   if(!existing)state.customers.push(cleanCustomer);if(targetJob===cleanJob)state.jobs.push(cleanJob);state.documents.push(doc);applied.add(key);state.assistantSyncUserId=userId;added++;
  }catch(error){errors.push({id:row.id,message:error.message});}
 }
 state.receivedAssistantDrafts=[...applied];
 return {state:changed||added||applied.size!==(current.receivedAssistantDrafts||[]).length?state:current,added,errors};
}

// Compatibility for callers expecting a state rather than a delivery report.
export function mergeAssistantDrafts(current,rows,userId){const result=mergeAssistantDraftsResult(current,rows,userId);if(result.errors.length)throw Error(result.errors[0].message);return result.state;}
