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
export function paymentPercent(value){
 const number=Number(value);
 return Number.isFinite(number)?number.toLocaleString("en-CA",{maximumFractionDigits:2,minimumFractionDigits:0,useGrouping:false})+"%":"";
}
const cents=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
export function paymentStages(doc,total){
 let cumulative=0;
 return (doc.paymentPlan||[]).map(p=>{
  const next=cents(cumulative+Number(total)*Number(p)/100);
  const amount=cents(next-cumulative);
  cumulative=next;
  return {percent:paymentPercent(p),amount};
 });
}
export function depositAmount(doc,total){
 return cents(Number(total)*Number(doc.depositPct||0)/100);
}
