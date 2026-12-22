export function formatDateInput(value){
 const digits=String(value).replace(/\D/g,'').slice(0,8);
 return [digits.slice(0,4),digits.slice(4,6),digits.slice(6,8)].filter(Boolean).join('-');
}
export function applyMaterialMarkup(item,rate){
 if(item.reimbursementMode)throw Error("Reimbursements are billed at cost.");
 const base=Number(item.markupBase??(Number(item.internalCost)>0?item.internalCost:item.unitPrice));
 const pct=Number(rate);
 if(!Number.isFinite(base)||base<=0||!Number.isFinite(pct)||pct<0)throw Error('Enter a material price first.');
 return {...item,markupBase:base,markupPct:pct,internalCost:String(base),unitPrice:String(Math.round((base*(1+pct/100)+Number.EPSILON)*100)/100)};
}
export function monthlyAmounts(total,amount){
 const t=Math.round(Number(total)*100),a=Math.round(Number(amount)*100);
 if(!Number.isSafeInteger(t)||!Number.isSafeInteger(a)||t<=0||a<=0||Math.ceil(t/a)>360)throw Error('Enter a positive monthly amount and no more than 360 payments.');
 return Array.from({length:Math.ceil(t/a)},(_,i)=>Math.min(a,t-i*a)/100);
}
export function monthlyPlan(total,amount){
 const amounts=monthlyAmounts(total,amount);
 return amounts.map(x=>x/total*100);
}
export function installmentDate(first,index){
 const [y,m,d]=String(first).split('-').map(Number);
 const end=new Date(Date.UTC(y,m+index,0)).getUTCDate();
 const date=new Date(Date.UTC(y,m-1+index,Math.min(d,end)));
 return date.toISOString().slice(0,10);
}
export function documentShareTitle(doc,job,brand){
 return [doc.type==='estimate'?'Estimate':'Invoice', doc.number, '–',job?.name||doc.title||'Document','|',brand?.displayName].filter(Boolean).join(' ');
}
export function documentFilename(doc,job,brand){
 return documentShareTitle(doc,job,brand).replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_|_$/g,'')+'.pdf';
}
