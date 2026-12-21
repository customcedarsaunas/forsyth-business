import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHandler} from '../supabase/functions/invoice-link/handler.mjs';
const {linkState,latestInvoiceLinks,openedDateTime}=await import('data:text/javascript;base64,'+Buffer.from(await readFile('src/lib/invoiceLinkStatus.js')).toString('base64'));
const owner='test-owner-A',other='test-owner-B',token='b4f6a9d1-a813-4a7e-b4a3-12a4ab562fe7',rows=[],storage=new Map();
let stamp='2026-12-20T20:00:00.000Z';
class Query{
 constructor(){this.filters=[];this.mode='select'}
 eq(key,value){this.filters.push(x=>x[key]===value);return this}
 is(key,value){this.filters.push(x=>(x[key]??null)===value);return this}
 gte(key,value){this.filters.push(x=>x[key]>=value);return this}
 gt(key,value){this.filters.push(x=>x[key]>value);return this}
 select(_fields,opts){this.count=opts?.count;return this}
 insert(row){this.mode='insert';this.row=row;return this}
 update(values){this.mode='update';this.values=values;return this}
 maybeSingle(){this.singleRow=true;return this}
 single(){this.singleRow=true;return this}
 then(resolve,reject){try{
  let matches=rows.filter(x=>this.filters.every(f=>f(x)));
  if(this.mode==='insert'){const row={first_opened_at:null,revoked_at:null,...this.row};rows.push(row);matches=[row]}
  if(this.mode==='update')matches.forEach(x=>Object.assign(x,this.values));
  resolve({data:this.singleRow?matches[0]||null:matches,count:this.count?matches.length:null,error:null});
 }catch(e){reject(e)}}
}
const admin={from:()=>new Query(),auth:{getUser:async bearer=>({data:{user:bearer===owner?{id:owner}:bearer===other?{id:other}:null},error:bearer!==owner&&bearer!==other})},storage:{from:()=>({upload:async(path,pdf)=>{storage.set(path,new Blob([pdf]));return {error:null}},download:async path=>({data:storage.get(path)||null,error:!storage.has(path)}),remove:async paths=>{for(const path of paths)storage.delete(path);return {error:null}}})}};
const handler=createHandler(admin,()=>stamp,()=>token),url='https://example.invalid/functions/v1/invoice-link',pdf=btoa('%PDF-1.4\n% Synthetic invoice test fixture\n%%EOF');
const post=(who,body)=>handler(new Request(url,{method:'POST',headers:who?{Authorization:'Bearer '+who,'Content-Type':'application/json'}:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
const get=(method='GET',headers={})=>handler(new Request(url+'?token='+token,{method,headers}));
const create={action:'create',documentId:'demo',brandId:'jfe',pdf};
assert.equal((await post(null,create)).status,401);
assert.equal((await post(owner,{...create,pdf:btoa('<html>')})).status,400);
assert.equal((await get()).status,404);
const response=await post(owner,create);assert.equal(response.status,201);
const created=(await response.json()).link;assert.equal(created.id,token);assert.equal(created.user_id,undefined);
assert.equal(linkState(created,Date.parse(stamp)).label,'Link not opened');
assert.equal((await get('HEAD')).status,200);assert.equal(rows[0].first_opened_at,null);
assert.equal((await get('GET',{'Sec-Purpose':'prefetch'})).status,200);assert.equal(rows[0].first_opened_at,null);
stamp='2026-12-21T20:00:00.000Z';
const viewed=await get();assert.equal(viewed.status,200);assert.equal(viewed.headers.get('content-type'),'application/pdf');assert.match(await viewed.text(),/^%PDF-/);
assert.equal(rows[0].first_opened_at,stamp);assert.equal(linkState(rows[0],Date.parse(stamp)).label,'Link opened');assert.ok(openedDateTime(rows[0]));
stamp='2026-12-22T20:00:00.000Z';assert.equal((await get()).status,200);assert.equal(rows[0].first_opened_at,'2026-12-21T20:00:00.000Z');
assert.equal((await post(other,{action:'revoke',id:token})).status,404);assert.equal(rows[0].revoked_at,null);
assert.equal((await post(owner,{action:'revoke',id:token})).status,200);assert.equal((await get()).status,404);assert.equal(storage.size,0);
assert.equal(linkState(rows[0],Date.parse(stamp)).label,'Link revoked');
assert.equal(linkState({...created,expires_at:'2026-12-20T20:00:00.000Z'},Date.parse(stamp)).label,'Link expired');
assert.equal(latestInvoiceLinks([{...created,created_at:'2026-12-01'},{...created,id:'latest',created_at:'2026-12-02'}]).get('demo').id,'latest');
console.log('PASS: authorized sharing, private PDF access, no tracking on prefetch/HEAD, first-open stability, ownership checks, revocation and expiry.');
