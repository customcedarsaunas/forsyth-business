import {nextDocumentNumber} from './calc';
const norm=v=>String(v??'').trim().toLowerCase();
export function draftChanged(initial,current){
 const clean=x=>({...x,items:(x.items||[]).filter(i=>String(i.description||'').trim()||String(i.unitPrice||'').trim()||String(i.notes||'').trim()||String(i.qty)!=='1'||String(i.unit||'ea')!=='ea'||String(i.internalCost??'0')!=='0'||i.taxCode!=='GST'||i.receiptUri||i.expenseId||i.reimbursementMode).map(({id,...i})=>i)});
 const a=clean(initial),b=clean(current);
 // Choosing a document type without entering anything isn't a draft.
 delete a.type;delete b.type;delete a.showTitle;delete b.showTitle;
 return JSON.stringify(a)!==JSON.stringify(b);
}
export function saveEditorDraft(state,document,editorDraft,id){
 const old=state.documents.find(d=>d.id===id);
 if(old&&old.status!=='draft')throw Error('Issued documents require explicit saving.');
 const finite=n=>Number.isFinite(Number(n))&&Number(n)>=0?Number(n):0;
 const normalized={...document,id,number:old?.type===document.type?old.number:nextDocumentNumber(state,document.type),status:'draft',draftIncomplete:true,editorDraft,items:document.items.map(i=>({...i,qty:finite(i.qty),unitPrice:finite(i.unitPrice),internalCost:finite(i.internalCost)})),paymentPlan:(document.paymentPlan||[]).every(n=>Number.isFinite(n)&&n>0)?document.paymentPlan:[100],depositPct:finite(document.depositPct),lateFeeRate:finite(document.lateFeeRate),payments:old?.payments||[]};
 return {...state,documents:old?state.documents.map(d=>d.id===id?normalized:d):[...state.documents,normalized]};
}
export function savedClientDetails(state,customer,brandId){
 const jobIds=new Set(state.jobs.filter(j=>j.customerId===customer.id&&j.brandId===brandId).map(j=>j.id));
 const docs=state.documents.filter(d=>jobIds.has(d.jobId)&&norm(d.billTo?.name)===norm(customer.name)).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 const out={...customer};
 for(const field of ['email','phone','address'])if(!String(out[field]||'').trim())out[field]=docs.find(d=>d.billTo?.[field])?.billTo[field]||'';
 const latest=docs.find(d=>d.contacts?.length);
 out.secondaryEmail=latest?.contacts.find(c=>c.role==='Additional billing')?.email||'';
 out.contacts=(latest?.contacts||[]).filter(c=>c.role!=='Additional billing').map(c=>[c.name,c.role,c.email].filter(Boolean).join(' — ')).join('\n');
 return out;
}
export function mergeClientDetails(current,selected){
 const same=norm(current.name)===norm(selected.name);
 const out={name:selected.name};
 for(const field of ['email','phone','address','secondaryEmail','contacts'])out[field]=same?(current[field]||selected[field]||''):(selected[field]||'');
 return out;
}
export function hasContactConflict(current,selected){
 return norm(current.name)!==norm(selected.name)&&['email','phone','address','secondaryEmail','contacts'].some(k=>String(current[k]||'').trim());
}
