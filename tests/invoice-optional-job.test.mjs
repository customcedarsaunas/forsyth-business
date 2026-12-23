import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../App.js',import.meta.url),'utf8');
test('invoice requires client but not job name',()=>{
 assert.match(source,/if\(!client\.trim\(\)\)return Alert\.alert\("Choose a client"/);
 assert.doesNotMatch(source,/if\(!client\.trim\(\)\|\|\(!job&&!jobName\.trim\(\)\)\)/);
 assert.match(source,/name:jobName\.trim\(\)\|\|"General work"/);
});
test('optional job field is visible inside client details',()=>{
 assert.match(source,/<Field label="Job name \(optional\)"/);
});
test('client action blue and document details below line items',()=>{
 assert.match(source,/styles\.clientName,\{color:"#168BDB"\}/);
 const lines=source.lastIndexOf('<H2>Line items</H2>');
 const details=source.lastIndexOf('section("Document details"');
 assert.ok(details>lines);
});
