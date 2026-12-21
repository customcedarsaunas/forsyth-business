import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform,Share} from 'react-native';
import {cloud} from './cloud';
import {invoicePDFBase64} from './pdf';
export const LINK_URL='https://tcgkgzwsvsoebuquhbws.supabase.co/functions/v1/invoice-link';
const columns='id,document_id,brand_id,created_at,expires_at,first_opened_at,revoked_at';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function invokeFor(owner,body){
 const {data:{session},error}=await cloud.auth.getSession();
 if(error||!session||session.user.id!==owner)throw new Error('Sign in to the same cloud account first.');
 const response=await fetch(LINK_URL,{method:'POST',headers:{'Authorization':'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const json=await response.json();
 if(!response.ok||!json.link)throw new Error(json.error||'Invoice link service unavailable.');
 return json.link;
}
export async function createInvoiceLink(state,doc,owner){
 if(doc.type!=='invoice'||doc.status==='void')throw new Error('Choose a valid invoice.');
 const pdf=await invoicePDFBase64(state,doc);
 return invokeFor(owner,{action:'create',documentId:doc.id,brandId:doc.brandId,pdf});
}
export async function revokeInvoiceLink(owner,id){return invokeFor(owner,{action:'revoke',id})}
export async function shareInvoiceLink(doc,link){
 if(!UUID.test(link.id)||link.revoked_at||Date.parse(link.expires_at)<=Date.now())throw new Error('This link has expired or been revoked.');
 const url=LINK_URL+'?token='+encodeURIComponent(link.id),message='Invoice '+doc.number+'\n'+url+'\nThis link records when the invoice is accessed.';
 if(Platform.OS==='web'){
  if(navigator.share&&navigator.userActivation?.isActive){try{await navigator.share({text:'Invoice '+doc.number+' — this link records when accessed.',url});return}catch(e){if(e?.name==='AbortError')return}}
  if(navigator.clipboard){try{await navigator.clipboard.writeText(message);return}catch{}}
  throw new Error('Link created. Tap Share existing link, or copy the visible link.');
 }
 await Share.share({message});
}
// Read status on the signed-in owner's account only, scoped to the active business.
// No link tokens are written into local backups or document records.
export function useInvoiceLinks(brandId){
 const [owner,setOwner]=useState(null),[snapshot,setSnapshot]=useState({owner:null,brand:null,rows:[],status:'signed-out'});
 const current=useRef({owner:null,brand:brandId}),request=useRef(0);
 current.current={owner,brand:brandId};
 useEffect(()=>{
  let live=true,changed=false;
  cloud.auth.getSession().then(({data})=>{if(live&&!changed)setOwner(data.session?.user.id||null)}).catch(()=>{});
  const {data:{subscription}}=cloud.auth.onAuthStateChange((_event,session)=>{if(live){changed=true;setOwner(session?.user.id||null)}});
  return()=>{live=false;subscription.unsubscribe()};
 },[]);
 const refresh=useCallback(async()=>{
  const seq=++request.current;
  if(!owner||!brandId)return;
  try{
   const rows=[];
   for(let start=0;;start+=500){
    const {data,error}=await cloud.from('invoice_view_links').select(columns).eq('user_id',owner).eq('brand_id',brandId).order('created_at',{ascending:false}).order('id').range(start,start+499);
    if(error)throw error;
    rows.push(...(data||[]));
    if(!data||data.length<500)break;
   }
   if(seq===request.current&&current.current.owner===owner&&current.current.brand===brandId)setSnapshot({owner,brand:brandId,rows,status:'ready'});
  }catch{
   if(seq===request.current&&current.current.owner===owner&&current.current.brand===brandId)setSnapshot({owner,brand:brandId,rows:[],status:'unavailable'});
  }
 },[owner,brandId]);
 useEffect(()=>{
  if(!owner||!brandId)return;
  refresh();
  const timer=setInterval(()=>{if(!AppState.currentState||AppState.currentState==='active')refresh()},30000);
  const sub=AppState.addEventListener('change',s=>{if(s==='active')refresh()});
  return()=>{request.current++;clearInterval(timer);sub.remove()};
 },[owner,brandId,refresh]);
 const isCurrent=snapshot.owner===owner&&snapshot.brand===brandId;
 return {owner,rows:owner&&isCurrent?snapshot.rows:[],status:!owner?'signed-out':isCurrent?snapshot.status:'checking',refresh};
}
