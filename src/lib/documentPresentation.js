// Shared presentation helpers. Do not round stored payment-plan percentages:
 // they may encode an exact dollar deposit.
export function customerFacingBrand(brand,{forDocument=false}={}){
 if(!brand||brand.id!=="jfe")return brand;
 const website=String(brand.website||"").trim();
 const domain=website.replace(/^https?:\/\//i,"").replace(/^www\./i,"").split(/[/?#]/)[0].toLowerCase();
 const email=String(brand.email||"").trim();
 const address=String(brand.address||"");
 const publicAddress=/^\s*\d+\s/.test(address)?address.replace(/^\s*[^\n,]+(?:\n|,)?\s*/,"").trim():address;
 return {...brand,...(forDocument&&brand.address!==undefined?{address:publicAddress}:{}),website:domain==="customcedarsaunas.com"?"":website,
  email:!email||/@customcedarsaunas\.com$/i.test(email)?"jforsyth.ent@gmail.com":email};
}
export function managedPaymentInstructions(brand={}){
 const stored=String(brand.defaultPaymentInstructions??"").trim();
 if(stored)return stored;
 const email=String(brand.email||"").trim();
 return email?"Please contact "+email+" to arrange payment.":"Please contact the business to arrange payment.";
}
export function paymentInstructionsForDocument(doc,brand={}){
 // Drafts use the current settings. Issued documents keep their payment snapshot.
 return doc.status==="draft"?managedPaymentInstructions(brand):String(doc.paymentInstructions??"").trim()||managedPaymentInstructions(brand);
}
export function paymentPercent(value){
 const number=Number(value);
 return Number.isFinite(number)?number.toLocaleString("en-CA",{maximumFractionDigits:2,minimumFractionDigits:0,useGrouping:false})+"%":"";
}
const cents=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
export function paymentStages(doc,total){
 let cumulative=0;
 const candidate=doc.paymentPlan;
 const plan=Array.isArray(candidate)&&candidate.length&&candidate.every(p=>Number.isFinite(Number(p))&&Number(p)>0)&&Math.abs(candidate.reduce((a,b)=>a+Number(b),0)-100)<.001?candidate:[100];
 return plan.map((p,i)=>{
  const next=i===plan.length-1?cents(total):cents(cumulative+Number(total)*Number(p)/100);
  const amount=cents(next-cumulative);
  cumulative=next;
  return {percent:paymentPercent(p),amount};
 });
}
export function depositAmount(doc,total){
 return cents(Number(total)*Number(doc.depositPct||0)/100);
}

// One shared schedule for the app preview, native PDF and web PDF.
// Legacy deposit metadata may duplicate the first payment. Never double count it.
export function paymentPresentation(doc,t,brand={}){
 if(doc.monthlyPayment){const {amount,firstDate}=doc.monthlyPayment;try{const totalCents=Math.round(t.total*100),monthlyCents=Math.round(amount*100),count=Math.ceil(totalCents/monthlyCents);if(!Number.isInteger(count)||count<1||count>360)throw Error("Invalid monthly plan");const [year,month,day]=firstDate.split("-").map(Number);const rows=Array.from({length:count},(_,i)=>{const end=new Date(Date.UTC(year,month+i,0)).getUTCDate(),date=new Date(Date.UTC(year,month-1+i,Math.min(day,end))).toISOString().slice(0,10);return {label:(i===count-1?"Final payment":"Monthly payment "+(i+1))+" · "+date,amount:Math.min(monthlyCents,totalCents-i*monthlyCents)/100}});return {rows,terms:doc.paymentTerms||"",instructions:paymentInstructionsForDocument(doc,brand),separateDeposit:0,multiple:rows.length>1,dueDateLabel:"Invoice due date"}}catch{}}
 const stages=paymentStages(doc,t.total),deposit=depositAmount(doc,t.total);
 const duplicateDeposit=deposit>0&&stages.length>1&&Math.abs(stages[0].amount-deposit)<.005;
 const multiple=stages.length>1;
 const rows=multiple?stages.map((stage,index)=>({
  label:index===0&&duplicateDeposit?'Deposit':index===stages.length-1?'Final payment':'Payment '+(index+1),
  amount:stage.amount
 })):deposit>0&&deposit<t.total?[
  {label:'Deposit',amount:deposit},
  {label:'Final payment',amount:cents(t.total-deposit)}
 ]:[];
 const defaultTerms=String(doc.paymentTerms??brand.defaultPaymentTerms??'').trim();
 const terms=rows.length>1&&/^due on receipt[.!]?$/i.test(defaultTerms)?'':defaultTerms;
 let instructions=paymentInstructionsForDocument(doc,brand);
 // Only remove an exact, fully understood duplicate of the two amounts. Custom terms stay intact.
 const amountText=n=>'$'+Number(n).toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2});
 if(rows.length===2&&rows[0].label==='Deposit'){
  const sentence=amountText(rows[0].amount)+' deposit required before commencement. '+amountText(rows[1].amount)+' payable upon completion.';
  if(instructions.startsWith(sentence)){
   rows[0].label='Deposit · before commencement';rows[1].label='Balance · upon completion';
   instructions=instructions.slice(sentence.length).trim();
  }
 }
 // If imported metadata differs from the stages, retain it as a separate recorded request.
 const separateDeposit=multiple&&deposit>0&&!duplicateDeposit?deposit:0;
 return {rows,terms,instructions,separateDeposit,multiple:rows.length>1,dueDateLabel:rows.length>1?'Invoice due date':'Due date'};
}


// Apply recorded receipts in schedule order; never create a second payment ledger.
export function paymentProgress(doc,t){
 const rows=paymentPresentation(doc,t).rows;
 const plan=rows.length?rows:[{label:'Payment',amount:t.total}];
 let unapplied=Math.max(0,t.paid),nextAssigned=false;
 return plan.map(stage=>{
  const paid=cents(Math.min(unapplied,stage.amount)),remaining=cents(stage.amount-paid);
  unapplied=cents(Math.max(0,unapplied-paid));
  const next=remaining>0&&!nextAssigned;
  if(next)nextAssigned=true;
  return {...stage,paid,remaining,next};
 });
}
