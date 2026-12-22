export const expenseGross=e=>Math.round((Number(e.netAmount??e.amount??0)+Number(e.gst||0)+Number(e.pst||0)+Number.EPSILON)*100)/100;
export const reimbursementLabel=i=>i.reimbursementMode==='agency'?'Client disbursement':i.reimbursementMode==='billable'?'At-cost reimbursement':'';
export function setReimbursementMode(item,mode){
 if(!mode)return {...item,reimbursementMode:undefined,expenseId:undefined,receiptUri:undefined,taxCode:item.taxCode==='AGENCY'?'GST':item.taxCode};
 const cost=Number(item.internalCost)>0?item.internalCost:item.markupBase??item.unitPrice;
 return {...item,reimbursementMode:mode,markupBase:undefined,markupPct:undefined,internalCost:String(cost??''),unitPrice:String(cost??''),taxCode:mode==='agency'?'AGENCY':item.taxCode==='AGENCY'?'GST':item.taxCode};
}
export function expenseAvailable(state,expense,brandId,documentId,type,items,lineId){
 if((expense.brandId||state.jobs.find(j=>j.id===expense.jobId)?.brandId)!==brandId||expense.businessUse===false)return false;
 if(items.some(i=>i.id!==lineId&&i.expenseId===expense.id))return false;
 return !state.documents.some(d=>d.id!==documentId&&d.type==='invoice'&&d.status!=='void'&&d.items?.some(i=>i.expenseId===expense.id));
}
export function validateReimbursements(state,doc,items){
 const linked=new Set();
 for(const i of items){
  if(!i.reimbursementMode)continue;
  if(Number(i.unitPrice)!==Number(i.internalCost))throw Error('Reimbursements must be entered at cost.');
  if(i.reimbursementMode==='agency'&&doc.type!=='invoice')throw Error('Record client disbursements on an invoice, not an estimate.');
  if(i.reimbursementMode==='agency'&&(!i.expenseId||!i.receiptUri||i.taxCode!=='AGENCY'))throw Error('Link the original expense and attach its receipt for a client disbursement.');
  if(!i.expenseId)continue;
  const expense=state.expenses.find(e=>e.id===i.expenseId);
  if(!expense||linked.has(expense.id)||!expenseAvailable(state,expense,doc.brandId,doc.id,doc.type,items,i.id))throw Error('The linked expense is unavailable or already linked to another invoice.');
  if(expense.agencyDisbursement&&i.reimbursementMode!=='agency')throw Error('This expense is recorded as a client disbursement.');
  if(i.reimbursementMode==='agency'&&Math.round(Number(i.qty)*Number(i.unitPrice)*100)!==Math.round(expenseGross(expense)*100))throw Error('A client disbursement must equal the exact receipt total, including tax.');
  linked.add(expense.id);
 }
}
export function classifyAgencyExpenses(expenses,doc){
 const ids=new Set(doc.items.filter(i=>i.reimbursementMode==='agency').map(i=>i.expenseId));
 return expenses.map(e=>ids.has(e.id)?{...e,agencyDisbursement:true,agencyDocumentId:doc.id}:e);
}
