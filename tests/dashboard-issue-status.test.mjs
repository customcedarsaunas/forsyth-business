import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../App.js',import.meta.url),'utf8');
test('Home receives state setter and displays draft issue correction',()=>{
 assert.match(s,/<Home state=\{state\} setState=\{setState\}/);
 assert.match(s,/function Home\(\{state,setState,setModal,setTab\}\)/);
 assert.match(s,/Already sent an invoice\?/);
 assert.match(s,/pendingIssued\.map\(d=>/);
});
test('issued correction requires confirmation and marks the selected invoice only',()=>{
 assert.match(s,/Already delivered "\+d\.number/);
 assert.match(s,/x\.id===d\.id&&x\.status==="draft"/);
 assert.match(s,/issueConfirmedManually:true/);
});
