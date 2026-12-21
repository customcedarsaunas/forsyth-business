// Keep current-company totals, drafts, issued balances, and cash separate.
import {documentTotals,round2} from './calc';
export const localDate=(date=new Date())=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
export function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function scopedRecords(state,brandId=state.activeBrandId){
 const jobIds=new Set(state.jobs.filter(j=>j.brandId===brandId).map(j=>j.id));
 // Explicit ownership wins; the job is only a fallback for older records.
 const owns=row=>row.brandId?row.brandId===brandId:jobIds.has(row.jobId);
 return {...state,documents:state.documents.filter(owns),expenses:state.expenses.filter(owns),mileage:state.mileage.filter(owns),jobs:state.jobs.filter(owns)};
}
export const issued=d=>d.type==='invoice'&&!['draft','void'].includes(d.status);
export function businessOverview(state,brandId=state.activeBrandId){
 const scoped=scopedRecords(state,brandId),invoices=scoped.documents.filter(issued),drafts=scoped.documents.filter(d=>d.type==='invoice'&&d.status==='draft'&&!d.archived);
 const sum=(docs,key)=>round2(docs.reduce((s,d)=>s+documentTotals(d,state.settings)[key],0));
 const received=sum(invoices,'paid'),expenses=round2(scoped.expenses.filter(e=>e.businessUse!==false).reduce((s,e)=>s+Number(e.netAmount??e.amount??0)+Number(e.gst||0)+Number(e.pst||0),0));
 return {received,expenses,cash:round2(received-expenses),balance:sum(invoices,'balance'),archivedBalance:sum(invoices.filter(d=>d.archived),'balance'),draftTotal:sum(drafts,'total'),draftCount:drafts.length,openCount:invoices.filter(d=>documentTotals(d,state.settings).balance>0).length};
}
export function availableYears(state,now=new Date()){
 const years=new Set([String(now.getFullYear())]);
 for(const row of [...state.documents,...state.expenses,...state.mileage])if(validDate(row.date))years.add(row.date.slice(0,4));
 return [...years].sort((a,b)=>b.localeCompare(a));
}
export function recordsInYear(scoped,year){
 const matches=row=>validDate(row.date)&&row.date.startsWith(year+'-');
 return {...scoped,documents:scoped.documents.filter(matches),expenses:scoped.expenses.filter(matches),mileage:scoped.mileage.filter(matches)};
}
