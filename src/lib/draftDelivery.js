// Paginate the immutable, owner-scoped inbox so old drafts never hide more recent ones.
export async function fetchDraftPages(fetchPage,isCurrent=()=>true,pageSize=100){
 const result=[],seen=new Set();
 for(let offset=0;;offset+=pageSize){
  if(!isCurrent())return null;
  const rows=await fetchPage(offset,offset+pageSize-1);
  if(!isCurrent())return null;
  if(!Array.isArray(rows))throw Error('Invalid draft inbox response.');
  const before=result.length;
  for(const row of rows){if(!row||typeof row.id!=='string'||!row.id)throw Error('Invalid draft identifier.');if(!seen.has(row.id)){seen.add(row.id);result.push(row);}}
  if(rows.length<pageSize)return result;
  if(result.length===before)throw Error('Draft inbox pagination repeated a page.');
 }
}
export function deliveryStatus(result){
 if(!result)return 'Checking assistant drafts…';
 if(result.errors.length)return result.errors.some(e=>/account differs|account mismatch/i.test(e.message))?'Draft account differs from this device. Sign in to your original account.':result.errors.length+' draft(s) need correction. Valid drafts appear in Invoices or Estimates.';
 if(result.added)return 'Applying '+result.added+' new draft(s)…';
 return 'Assistant drafts checked. New drafts appear in Invoices or Estimates.';
}
