import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {cloud,authenticatedUser} from '../lib/cloud';
import {mergeAssistantDraftsResult} from '../lib/assistantDrafts';
import {mergeBusinessProfileDefaults} from '../lib/businessProfiles';
import {fetchDraftPages,deliveryStatus} from '../lib/draftDelivery';
import {Small} from './ui';
export function DraftSync({state,setState,visible=true}){
 const [batch,setBatch]=useState(null),[status,setStatus]=useState('Sign in under More to receive assistant drafts.');
 const owner=useRef(null),generation=useRef(0),inFlight=useRef(false),alive=useRef(true);
 const preview=useMemo(()=>state&&batch&&batch.owner===owner.current?mergeAssistantDraftsResult(state,batch.rows,batch.owner):null,[state,batch]);
 useEffect(()=>{
  if(!batch||!preview||preview.state===state)return;
  setState(current=>!current||!alive.current||owner.current!==batch.owner||generation.current!==batch.generation?current:mergeAssistantDraftsResult(current,batch.rows,batch.owner).state);
 },[batch,preview,state,setState]);
 useEffect(()=>{
  alive.current=true;let timer;
  const sync=async()=>{
   if(!alive.current||inFlight.current||!owner.current||(AppState.currentState&&AppState.currentState!=='active'))return;
   const expected=owner.current,version=generation.current;inFlight.current=true;
   const isCurrent=()=>alive.current&&owner.current===expected&&generation.current===version;
   try{
    const user=await authenticatedUser();if(!isCurrent()||user.id!==expected)return;
    // This is an owner-scoped read only. The private business table is protected by RLS.
    try{
     const {data:profiles,error:profileError}=await cloud.from('businesses').select('user_id,name,phone,address,tax_number,email').eq('user_id',expected);
     if(!profileError&&isCurrent()){
      const session=await cloud.auth.getSession();
      if(isCurrent()&&session.data.session?.user.id===expected)setState(current=>isCurrent()?mergeBusinessProfileDefaults(current,profiles,expected):current);
     }
    }catch(_profileError){/* no profile import must not block invoice draft delivery */}
    if(!isCurrent())return;
    const rows=await fetchDraftPages(async(from,to)=>{
     const {data,error}=await cloud.from('assistant_drafts').select('id,user_id,payload,created_at').eq('user_id',expected).order('created_at',{ascending:true}).order('id',{ascending:true}).range(from,to);
     if(error)throw error;return data||[];
    },isCurrent);
    if(!rows||!isCurrent())return;
    const latest=await cloud.auth.getSession();
    if(!isCurrent()||latest.data.session?.user.id!==expected)return;
    setBatch({owner:expected,generation:version,rows});setStatus('');
   }catch(error){if(isCurrent())setStatus('Draft sync paused: '+String(error.message||error));}
   finally{inFlight.current=false;if(alive.current&&owner.current&&generation.current!==version)schedule();}
  };
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(sync,0)};
  const apply=session=>{
   const next=session?.user.id||null;
   if(owner.current!==next){generation.current++;owner.current=next;setBatch(null);setStatus(next?'Checking assistant drafts…':'Sign in under More to receive assistant drafts.');}
   if(next)schedule();
  };
  let authChanged=false;
  cloud.auth.getSession().then(({data})=>{if(alive.current&&!authChanged)apply(data.session)}).catch(()=>{if(alive.current&&!authChanged)setStatus('Could not check the cloud session. Sign in under More.')});
  const {data:{subscription}}=cloud.auth.onAuthStateChange((_event,session)=>{authChanged=true;if(alive.current)apply(session)});
  const foreground=AppState.addEventListener('change',s=>{if(s==='active')schedule()});
  const interval=setInterval(sync,30000);
  return()=>{alive.current=false;generation.current++;owner.current=null;clearTimeout(timer);clearInterval(interval);subscription.unsubscribe();foreground.remove()};
 },[]);
 return visible?<Small style={{paddingHorizontal:20,paddingVertical:6}}>{status||deliveryStatus(preview)}</Small>:null;
}
