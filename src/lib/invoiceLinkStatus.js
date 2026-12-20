export function linkState(link,now=Date.now()){
 if(!link)return null;
 if(link.revoked_at)return {label:'Link revoked',tone:'muted'};
 if(!Number.isFinite(Date.parse(link.expires_at))||Date.parse(link.expires_at)<=now)return {label:'Link expired',tone:'muted'};
 if(link.first_opened_at&&Number.isFinite(Date.parse(link.first_opened_at)))return {label:'Link opened',tone:'good'};
 return {label:'Link not opened',tone:'muted'};
}
export function latestInvoiceLinks(rows){
 const result=new Map();
 for(const link of rows||[]){
  const current=result.get(link.document_id);
  if(!current||String(link.created_at)>String(current.created_at))result.set(link.document_id,link);
 }
 return result;
}
export function openedDateTime(link){
 const stamp=Date.parse(link?.first_opened_at);
 return Number.isFinite(stamp)?new Date(stamp).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short'}):'';
}
