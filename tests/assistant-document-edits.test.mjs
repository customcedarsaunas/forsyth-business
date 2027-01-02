import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const calc=await fs.readFile('src/lib/calc.js','utf8');
const source=(await fs.readFile('src/lib/assistantDrafts.js','utf8')).replace("import {nextDocumentNumber} from './calc';",calc);
const {mergeAssistantDraftsResult,editableDraftIndex,documentTotals}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const owner='account',device='phone',line={id:'line-1',description:'Deck',qty:1,unit:'lot',unitPrice:100,internalCost:50,taxCode:'GST',notes:'keep'};
const doc={id:'local-1',number:'EST-0042',type:'estimate',brandId:'jfe',jobId:'job',status:'draft',title:'Deck',notes:'existing',billTo:{name:'Customer',email:'client@example.invalid'},items:[line],photos:[{uri:'private-local-photo'}],contacts:[{name:'Contact'}],paymentPlan:[50,50],depositPct:50,payments:[],date:'2027-01-01'};
const state={assistantSyncUserId:owner,brands:[{id:'jfe'}],settings:{gstRate:.05,pstRate:.07},customers:[{id:'c',name:'Customer'}],jobs:[{id:'job',name:'Roof',customerId:'c'}],documents:[doc]};
const request=(s=state,patch={items:[{...line,unitPrice:150}],notes:'revised'},id='edit-1')=>({id,user_id:owner,payload:{operation:'edit_document',edit:{deviceId:device,documentId:doc.id,expectedRevision:editableDraftIndex(s,owner,device).documents[0].revision,patch}}});
const merge=(s,row,dev=device)=>mergeAssistantDraftsResult(s,[row],owner,[],dev);

test('updates existing manually made estimate, same number and ID, no new document, private metadata kept',()=>{
 const original=JSON.stringify(state),row=request();const r=merge(state,row);assert.equal(r.added,0);assert.equal(r.errors.length,0);assert.equal(JSON.stringify(state),original);
 const d=r.state.documents[0];assert.equal(r.state.documents.length,1);assert.equal(d.number,doc.number);assert.equal(d.id,doc.id);assert.equal(d.jobId,doc.jobId);assert.deepEqual(d.billTo,doc.billTo);assert.deepEqual(d.photos,doc.photos);assert.deepEqual(d.contacts,doc.contacts);assert.deepEqual(d.paymentPlan,doc.paymentPlan);assert.equal(d.items[0].unitPrice,150);assert.equal(documentTotals(d,state.settings).total,157.5);assert.equal(d.notes,'revised');assert.equal(r.state.assistantDocumentEditReceipts[0].status,'applied');assert.equal(merge(r.state,row).state,r.state);
});
test('stale revision rejected atomically and never silently retried',()=>{
 const row=request(),changed={...state,documents:[{...doc,items:[{...line,unitPrice:120}]}]};const r=merge(changed,row);assert.deepEqual(r.state.documents,changed.documents);assert.equal(r.state.assistantDocumentEditReceipts[0].status,'rejected');assert.match(r.errors[0].message,/changed on your device/);assert.equal(merge(r.state,row).state,r.state);
});
test('wrong device, wrong account and missing target do not create records',()=>{
 const row=request();assert.equal(merge(state,row,'desktop').state,state);assert.equal(merge(state,{...row,user_id:'other'}).state,state);assert.equal(mergeAssistantDraftsResult(state,[row],'other',[],device).state,state);
 const missing={...state,documents:[]};const r=merge(missing,row);assert.equal(r.state.documents.length,0);assert.equal(r.state.assistantDocumentEditReceipts[0].status,'rejected');
});
test('issued, paid, archived, signed, monthly and linked-expense drafts are protected',()=>{
 for(const change of [{status:'sent'},{payments:[{amount:1}]},{archived:true},{sentAt:'2027-01-01'},{signature:'signature'},{monthlyPayment:{amount:5}},{items:[{...line,expenseId:'expense'}]}]){
  const s={...state,documents:[{...doc,...change}]};assert.equal(editableDraftIndex(s,owner,device).documents.length,0);const r=merge(s,request());assert.deepEqual(r.state.documents,s.documents);assert.equal(r.state.assistantDocumentEditReceipts[0].status,'rejected');
 }
});
test('incomplete draft raw editor values update too, unrelated unfinished fields remain',()=>{
 const incomplete={...doc,draftIncomplete:true,editorDraft:{client:'Customer',jobName:'Roof',title:'Deck',notes:'existing',items:[{...line,qty:'1',unitPrice:'100',internalCost:'50'}],customPlan:'35/65',photos:['draft-photo']}};
 const s={...state,documents:[incomplete]};const r=merge(s,request(s,{title:'Updated',notes:'better',items:[{...line,unitPrice:200}]}));const d=r.state.documents[0];assert.equal(d.draftIncomplete,true);assert.equal(d.editorDraft.items[0].unitPrice,'200');assert.equal(d.editorDraft.title,'Updated');assert.equal(d.editorDraft.notes,'better');assert.equal(d.editorDraft.customPlan,'35/65');assert.deepEqual(d.editorDraft.photos,['draft-photo']);
});
test('unrecognized patch fields and invalid replacement lines cannot alter even valid preceding fields',()=>{
 for(const patch of [{title:'changed',status:'sent'},{title:'changed',items:[{...line,unitPrice:-1}]},{items:[{...line,id:'foreign'}]},{items:[{...line},{...line}]}]){
  const r=merge(state,request(state,patch));assert.deepEqual(r.state.documents,state.documents);assert.equal(r.state.assistantDocumentEditReceipts[0].status,'rejected');
 }
});
test('add and remove normal lines without duplications and retain only device-scoped acknowledgements',()=>{
 const r=merge(state,request(state,{items:[{description:'New material',qty:2,unit:'ea',unitPrice:25,taxCode:'GST'}]}));assert.equal(r.state.documents[0].items.length,1);assert.equal(r.state.documents[0].items[0].id,'assistant-edit-edit-1-0');assert.equal(editableDraftIndex(r.state,owner,device).receipts[0].status,'applied');assert.equal(editableDraftIndex(r.state,owner,'desktop').receipts.length,0);assert.equal(editableDraftIndex(r.state,'other',device),null);assert.equal(JSON.stringify(editableDraftIndex(r.state,owner,device)).includes('private-local-photo'),false);
});
