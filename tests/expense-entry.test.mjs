import assert from 'node:assert/strict';
import {expenseAmounts,suggestedExpenseTaxes} from '../src/lib/expenseEntry.js';
const rates={gstRate:.05,pstRate:.07};
assert.deepEqual(expenseAmounts({amount:"68",gstEnabled:true,pstEnabled:true,...rates}),{netAmount:60.71,gst:3.04,pst:4.25,total:68});
assert.deepEqual(expenseAmounts({amount:"68",gstEnabled:true,...rates}),{netAmount:64.76,gst:3.24,pst:0,total:68});
assert.deepEqual(expenseAmounts({amount:"68",...rates}),{netAmount:68,gst:0,pst:0,total:68});
assert.deepEqual(expenseAmounts({amount:"100",inclusive:false,gstEnabled:true,pstEnabled:true,...rates}),{netAmount:100,gst:5,pst:7,total:112});
assert.deepEqual(expenseAmounts({amount:"68",actualGst:"2.01",actualPst:"1.23",...rates}),{netAmount:64.76,gst:2.01,pst:1.23,total:68});
assert.deepEqual(suggestedExpenseTaxes("Materials"),{gst:true,pst:true});
assert.deepEqual(suggestedExpenseTaxes("Subcontractors"),{gst:true,pst:false});
assert.throws(()=>expenseAmounts({amount:"68",actualGst:"70",actualPst:"0",...rates}));
for(const amount of ["","0","1.234","-2","2e2","NaN"])assert.throws(()=>expenseAmounts({amount,...rates}));
for(let n=1;n<10000;n++){const a=expenseAmounts({amount:(n/100).toFixed(2),gstEnabled:true,pstEnabled:true,...rates});assert.equal(Math.round((a.netAmount+a.gst+a.pst)*100),n);assert.ok(a.netAmount>=0)}
console.log("PASS: inclusive taxes, mixed receipts, exclusive taxes, rounding, category suggestions.");
