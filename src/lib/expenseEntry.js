// Tax entry records receipt amounts, not eligibility for input tax credits.
// All calculations use cents and the business's configured rates.
function cents(value,label,allowZero=false){
 const text=String(value??'').trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(text))throw Error('Enter a valid '+label+' with up to two decimal places.');
 const n=Math.round(Number(text)*100);
 if(!Number.isSafeInteger(n)||n<0||(!allowZero&&n===0)||n>1000000000)throw Error('Check '+label+'.');
 return n;
}
export function suggestedExpenseTaxes(category){
 if(category==='Subcontractors')return {gst:true,pst:false};
 if(category==='Materials'||category==='Tools & supplies')return {gst:true,pst:true};
 return {gst:false,pst:false};
}
export function expenseAmounts({amount,inclusive=true,gstEnabled=false,pstEnabled=false,gstRate,pstRate,actualGst,actualPst}){
 const entered=cents(amount,'amount');
 const g=gstEnabled?Number(gstRate):0,p=pstEnabled?Number(pstRate):0;
 if(![g,p].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error('Check configured tax rates.');
 const unroundedBase=inclusive?entered/(1+g+p):entered;
 let gst=Math.round(unroundedBase*g),pst=Math.round(unroundedBase*p);
 if(actualGst!==undefined)gst=cents(actualGst,'GST paid',true);
 if(actualPst!==undefined)pst=cents(actualPst,'PST paid',true);
 const net=inclusive?entered-gst-pst:entered;
 if(net<0)throw Error('Taxes cannot exceed the total paid.');
 return {netAmount:net/100,gst:gst/100,pst:pst/100,total:(net+gst+pst)/100};
}
