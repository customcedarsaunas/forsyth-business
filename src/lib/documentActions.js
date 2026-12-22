import {documentTotals,nextDocumentNumber,round2} from './calc';
export function recordPaymentFor(state,id,raw,date,entryId){
 const doc=state.documents.find(d=>d.id===id);
 const amount=Number(raw);
 if(!doc||doc.type!=='invoice'||(doc.status==='void'||doc.draftIncomplete))throw Error('Choose a valid invoice.');
 if((doc.payments||[]).some(p=>p.id===entryId))return state;
 const totals=documentTotals(doc,state.settings);
 if(!Number.isFinite(amount)||amount<=0||round2(amount)!==amount||amount>totals.balance)throw Error('Enter a positive dollar amount, with no more than two decimal places, no larger than the balance.');
 
 const payments=[...(doc.payments||[]),{id:entryId,date,amount}];
 // Payment history must not be lost if a draft arrives while this document is open.
 const updated={...doc,payments,status:'partial'};
 if(documentTotals(updated,state.settings).balance<=0)updated.status='paid';
 return {...state,documents:state.documents.map(d=>d.id===id?updated:d)};
}
export function copyDocument(state,id,newId,date,convert=false){
 const original=state.documents.find(d=>d.id===id);
 if(!original||original.draftIncomplete)throw Error('Document no longer available.');
 if(convert&&(original.type!=='estimate'||original.status!=='accepted'||original.convertedTo))throw Error('Only an accepted, unconverted estimate can become an invoice.');
 if(state.documents.some(d=>d.id===newId))return state;
 const type=convert?'invoice':original.type;
 const doc={...JSON.parse(JSON.stringify(original)),id:newId,type,number:nextDocumentNumber(state,type),date,status:'draft',payments:[],archived:false};
 for(const key of ['convertedTo','prototypeId','assistantDraftId','assistantAccountId','assistantRequestId','sentAt','sendHistory','delivery','paidAt','sourceEstimateId'])delete doc[key];
 if(!convert){doc.items=doc.items.map(i=>{const {expenseId,receiptUri,...copy}=i;return copy});if(doc.items.some(i=>i.reimbursementMode==='agency'))doc.draftIncomplete=true;}
 if(convert){doc.dueDate='';doc.sourceEstimateId=original.id;}
 return {...state,documents:[...state.documents.map(d=>convert&&d.id===id?{...d,convertedTo:doc.number,status:'converted'}:d),doc]};
}
