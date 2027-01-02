import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {cloud,authenticatedUser} from '../lib/cloud';
import {mergeAssistantDraftsResult,editableDraftIndex} from '../lib/assistantDrafts';
import {fetchDraftPages,deliveryStatus} from '../lib/draftDelivery';
import {saveState,assistantEditDeviceId} from '../lib/store';
import {Small} from './ui';
export function DraftSync({state,setState,visible=true,paused=false}){
 const [batch,setBatch]=useState(null),[status,setStatus]=useState('Sign in under More to receive assistant drafts.');
 const [editStatus,setEditStatus]=useState('');
 const [deviceId,setDeviceId]=useState(null);
 const owner=useRef(null),generation=useRef(0),inFlight=useRef(false),alive=useRef(true);
 const isPaused=useRef(paused);isPaused.current=paused;
 useEffect(()=>{let mounted=true;assistantEditDeviceId().then(id=>{if(mounted)setDeviceId(id)}).catch(()=>{if(mounted)setEditStatus('Existing draft editing could not identify this device.')});return()=>{mounted=false};},[]);
 const preview=useMemo(()=>!paused&&state&&batch&&batch.owner===owner.current?mergeAssistantDraftsResult(state,batch.rows,batch.owner,batch.profiles,deviceId):null,[state,batch,paused,deviceId]);
 useEffect(()=>{
  if(!batch||!preview||preview.state===state)return;
  setState(current=>!current||isPaused.current||!alive.current||owner.current!==batch.owner||generation.current!==batch.generation?current:mergeAssistantDraftsResult(current,batch.rows,batch.owner,batch.profiles,deviceId).state);
 },[batch,preview,state,setState,deviceId]);
 // Keep a separate owner-only index, even when optional full-cloud backups are off.
 // Wait until a remote edit has merged and the exact state has been saved on device.
 // Never publish or apply edits with an active editor/modal that holds unsaved inputs.
 useEffect(()=>{
  if(paused||!state||!batch||!deviceId||!preview||preview.state!==state||owner.current!==batch.owner)return;
  const snapshot=editableDraftIndex(state,batch.owner,deviceId);if(!snapshot)return;
  if(!state.assistantSyncUserId&&!state.cloudBackupUserId&&!state.expenseInboxUserId){
   setState(current=>!current||isPaused.current||owner.current!==batch.owner||current.assistantSyncUserId||current.cloudBackupUserId||current.expenseInboxUserId?current:{...current,assistantSyncUserId:batch.owner});return;
  }
  let cancelled=false;const valid=()=>!cancelled&&!isPaused.current&&alive.current&&owner.current===batch.owner&&generation.current===batch.generation;
  const timer=setTimeout(async()=>{
   try{
    const user=await authenticatedUser();if(!valid()||user.id!==batch.owner)return;
    await saveState(state);if(!valid())return;
    const {error}=await cloud.from('native_editable_documents').upsert({user_id:user.id,device_id:deviceId,snapshot,updated_at:new Date().toISOString()},{onConflict:'user_id,device_id'});
    if(error)throw error;
    if(valid())setEditStatus('Existing draft editing is connected.');
   }catch(error){if(valid())setEditStatus('Existing draft editing is paused: '+String(error.message||error));}
  },500);
  return()=>{cancelled=true;clearTimeout(timer)};
 },[state,batch,preview,paused,deviceId,setState]);
 useEffect(()=>{
  alive.current=true;let timer;
  const sync=async()=>{
   if(!alive.current||inFlight.current||!owner.current||(AppState.currentState&&AppState.currentState!=='active'))return;
   const expected=owner.current,version=generation.current;inFlight.current=true;
   const isCurrent=()=>alive.current&&owner.current===expected&&generation.current===version;
   try{
    const user=await authenticatedUser();if(!isCurrent()||user.id!==expected)return;
    const rows=await fetchDraftPages(async(from,to)=>{
     const {data,error}=await cloud.from('assistant_drafts').select('id,user_id,payload,created_at').eq('user_id',expected).order('created_at',{ascending:true}).order('id',{ascending:true}).range(from,to);
     if(error)throw error;return data||[];
    },isCurrent);
    if(!rows||!isCurrent())return;
    const latest=await cloud.auth.getSession();
    if(!isCurrent()||latest.data.session?.user.id!==expected)return;
    const {data:profiles,error:profileError}=await cloud.from('businesses').select('user_id,name,email,phone,address,tax_number').eq('user_id',expected);
    if(!isCurrent())return;
    setBatch({owner:expected,generation:version,rows,profiles:profileError?[]:profiles||[]});setStatus(profileError?'Business profile sync will retry.':'');
   }catch(error){if(isCurrent())setStatus('Draft sync paused: '+String(error.message||error));}
   finally{inFlight.current=false;if(alive.current&&owner.current&&generation.current!==version)schedule();}
  };
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(sync,0)};
  const apply=session=>{
   const next=session?.user.id||null;
   if(owner.current!==next){generation.current++;owner.current=next;setBatch(null);setEditStatus('');setStatus(next?'Checking assistant drafts…':'Sign in under More to receive assistant drafts.');}
   if(next)schedule();
  };
  let authChanged=false;
  cloud.auth.getSession().then(({data})=>{if(alive.current&&!authChanged)apply(data.session)}).catch(()=>{if(alive.current&&!authChanged)setStatus('Could not check the cloud session. Sign in under More.')});
  const {data:{subscription}}=cloud.auth.onAuthStateChange((_event,session)=>{authChanged=true;if(alive.current)apply(session)});
  const foreground=AppState.addEventListener('change',s=>{if(s==='active')schedule()});
  const interval=setInterval(sync,30000);
  return()=>{alive.current=false;generation.current++;owner.current=null;clearTimeout(timer);clearInterval(interval);subscription.unsubscribe();foreground.remove()};
 },[]);
 return visible?<><Small style={{paddingHorizontal:20,paddingVertical:6}}>{status||deliveryStatus(preview)}</Small>{editStatus?<Small style={{paddingHorizontal:20,paddingVertical:6}}>{editStatus}</Small>:null}</>:null;
}
