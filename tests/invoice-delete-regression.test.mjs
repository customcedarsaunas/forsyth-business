import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../App.js',import.meta.url),'utf8');
test('Sales receives state updater for archive duplicate and delete',()=>{
 assert.match(source, /<Sales\s+key=\{tab\+"\:"\+brand\.id\}\s+state=\{state\}\s+setState=\{setState\}/);
 assert.match(source,/function Sales\(\{state,setState,setModal,type,invoiceLinks\}\)/);
 assert.match(source,/documents:current\.documents\.filter\(x=>x\.id!==d\.id\)/);
});
test('Invoice list long press has explicit destructive delete action',()=>{
 assert.match(source,/ActionSheetIOS\.showActionSheetWithOptions/);
 assert.match(source,/destructiveButtonIndex:3/);
});
