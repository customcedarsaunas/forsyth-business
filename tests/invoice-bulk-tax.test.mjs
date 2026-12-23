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
