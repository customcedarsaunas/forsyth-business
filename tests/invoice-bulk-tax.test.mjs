import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../App.js',import.meta.url),'utf8');
test('invoice tax summary opens invoice-level tax editor',()=>{
 assert.match(s,/accessibilityLabel="Edit invoice taxes"/);
 assert.match(s,/onPress=\{\(\)=>openPage\("tax"\)\}/);
 assert.match(s,/tax:"Invoice taxes"/);
});
test('bulk tax changes preserve agency and exempt lines by default',()=>{
 assert.match(s,/x\.reimbursementMode==="agency"\|\|x\.taxCode==="EXEMPT"\?x:/);
 assert.match(s,/x\.reimbursementMode==="agency"\?x:/);
 assert.match(s,/setTaxIncludeExempt\(true\)/);
});

import {documentTotals} from '../src/lib/calc.js';
test('legacy percentage-point GST cannot inflate Anne estimate by 500 percent',()=>{
 const doc={type:'estimate',status:'draft',items:[{qty:1,unitPrice:1279.14,taxCode:'GST'}]};
 for(const gstRate of [5,0.05,'5','0.05']){
  const t=documentTotals(doc,{gstRate,pstRate:0.07});
  assert.equal(t.gst,63.96);assert.equal(t.total,1343.10);
 }
});
test('legacy document tax overrides preserve GST and PST totals',()=>{
 const doc={type:'invoice',status:'draft',gstRate:5,pstRate:7,items:[{qty:1,unitPrice:400,taxCode:'GST'},{qty:20,unitPrice:24,taxCode:'GST_PST'}]};
 const t=documentTotals(doc,{gstRate:0.05,pstRate:0.07});
 assert.equal(t.gst,44);assert.equal(t.pst,33.6);assert.equal(t.total,957.6);
});
