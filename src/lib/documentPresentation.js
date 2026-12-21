// Shared presentation helpers. Do not round stored payment-plan percentages:
 // they may encode an exact dollar deposit.
export function customerFacingBrand(brand){
 if(!brand||brand.id!=="jfe")return brand;
 const website=String(brand.website||"").trim();
 const domain=website.replace(/^https?:\/\//i,"").replace(/^www\./i,"").split(/[/?#]/)[0].toLowerCase();
 const email=String(brand.email||"").trim();
 return {...brand,website:domain==="customcedarsaunas.com"?"":website,
  email:!email||/@customcedarsaunas\.com$/i.test(email)?"jforsyth.ent@gmail.com":email};
}
// All customer-facing document surfaces use the same optional issuer details.
export function issuerContactLines(brand={}){
 const clean=v=>typeof v==='string'?v.trim():'';
 const legal=clean(brand.legalName),display=clean(brand.displayName);
 return [legal&&legal!==display?legal:'',...clean(brand.address).split(/\r?\n/),clean(brand.phone),clean(brand.email),clean(brand.website),clean(brand.gstNumber)?'GST/HST: '+clean(brand.gstNumber):'',clean(brand.pstNumber)?'PST: '+clean(brand.pstNumber):''].filter(Boolean);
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
 let instructions=String(doc.paymentInstructions??brand.defaultPaymentInstructions??'').trim();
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
