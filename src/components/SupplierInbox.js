import React,{useEffect,useRef,useState} from 'react';
import {Alert,AppState,Linking,Text,View} from 'react-native';
import {Card,H2,Small,Button,Field,Chip,Row,s,C} from './ui';
import {cloud,authenticatedUser} from '../lib/cloud';
import {EXPENSE_CATEGORIES,pendingSupplierDrafts,reviewFields,emailSourceUrl,recordSupplierExpense,dismissSupplierDraft,buildSupplierExpense} from '../lib/supplierExpenses';

const wrap={flexDirection:'row',flexWrap:'wrap'};
const fieldValue=x=>x==null?'':String(x);
const money=x=>x==null?'Needs review':Number(x).toLocaleString('en-CA',{style:'currency',currency:'CAD'});
function Review({row,state,userId,onSave,onDismiss,onCancel}){
 const original=reviewFields(row);
 const [fields,setFields]=useState({...original,brandId:state.activeBrandId,confirmed:false,allowSimilar:false});
 const [error,setError]=useState('');
 const update=(key,value)=>setFields(v=>({...v,[key]:value,confirmed:key==='confirmed'?value:false}));
 const originalLink=emailSourceUrl(original.source);
 const save=()=>{try{buildSupplierExpense(state,row,userId,fields);onSave(fields)}catch(e){setError(e.message)}};
 const availableJobs=state.jobs.filter(j=>j.brandId===fields.brandId);
 return <Card>
  <Text style={{fontSize:19,fontWeight:'900',color:C.ink}}>Review supplier document</Text>
  <Small>{original.documentKind==='invoice'?'Supplier invoice — payment not verified':'Supplier receipt'} · {original.source.filename||'Original email'}</Small>
  <View style={{height:12}}/><Button title="Open original email" kind="soft" onPress={()=>Linking.openURL(originalLink).catch(()=>Alert.alert('Cannot open email','Open the original message in Gmail.'))}/>
  <View style={{height:12}}/>
  <Field label="Supplier" value={fields.vendor} onChangeText={v=>update('vendor',v)}/>
  <Field label="Invoice / receipt number" value={fields.invoiceNumber} onChangeText={v=>update('invoiceNumber',v)}/>
  <Field label="Document date (YYYY-MM-DD)" value={fields.date} onChangeText={v=>update('date',v)}/>
  <Text style={s.label}>Business</Text><View style={wrap}>{state.brands.map(b=><Chip key={b.id} text={b.displayName} active={fields.brandId===b.id} onPress={()=>setFields(v=>({...v,brandId:b.id,jobId:'',confirmed:false}))}/>)}</View>
  <Text style={s.label}>Job</Text><View style={wrap}><Chip text="General business" active={!fields.jobId} onPress={()=>update('jobId','')}/>{availableJobs.map(j=><Chip key={j.id} text={j.name} active={fields.jobId===j.id} onPress={()=>update('jobId',j.id)}/>)}</View>
  <Text style={s.label}>Category — suggested, confirm below</Text><View style={wrap}>{EXPENSE_CATEGORIES.map(c=><Chip key={c} text={c} active={fields.category===c} onPress={()=>update('category',c)}/>)}</View>
  <Field label="Net amount before tax" value={fieldValue(fields.netAmount)} onChangeText={v=>update('netAmount',v)} keyboardType="decimal-pad"/>
  <Field label="GST (enter 0 only if none)" value={fieldValue(fields.gst)} onChangeText={v=>update('gst',v)} keyboardType="decimal-pad"/>
  <Field label="PST (enter 0 only if none)" value={fieldValue(fields.pst)} onChangeText={v=>update('pst',v)} keyboardType="decimal-pad"/>
  <Field label="Total on supplier document" value={fieldValue(fields.total)} onChangeText={v=>update('total',v)} keyboardType="decimal-pad"/>
  <Small>Review whether this is a business cost and check the tax shown on the invoice. This records the cost locally, not a bank payment or QuickBooks transaction.</Small>
  <View style={wrap}><Chip text="I checked the original document" active={fields.confirmed} onPress={()=>update('confirmed',!fields.confirmed)}/></View>
  {error.startsWith('Possible duplicate')&&<View style={wrap}><Chip text="I checked — separate expense" active={fields.allowSimilar} onPress={()=>update('allowSimilar',!fields.allowSimilar)}/></View>}
  {!!error&&<Small style={{color:C.red,marginBottom:12}}>{error}</Small>}
  <Button title="Record reviewed expense" disabled={!fields.confirmed} onPress={save}/>
  <View style={{height:8}}/><Button title="Already recorded / not a business expense" kind="soft" onPress={onDismiss}/>
  <View style={{height:8}}/><Button title="Back to inbox" kind="soft" onPress={onCancel}/>
 </Card>;
}
export function SupplierInbox({state,setState}){
 const [owner,setOwner]=useState(null),[rows,setRows]=useState([]),[selected,setSelected]=useState(null),[status,setStatus]=useState('Sign in under More to receive supplier invoices.'),[busy,setBusy]=useState(false);
 const userRef=useRef(null),active=useRef(true),generation=useRef(0),loading=useRef(false);
 const refresh=async()=>{
  const expected=userRef.current;if(!expected||loading.current)return;
  loading.current=true;const version=generation.current;setBusy(true);
  try{
   const user=await authenticatedUser();if(user.id!==expected)return;
   const data=[];
   // Fetch all pages so older unreviewed invoices are not hidden behind recent ones.
   for(let offset=0;;offset+=100){
    if(!active.current||generation.current!==version||userRef.current!==expected)return;
    const result=await cloud.from('supplier_expense_drafts').select('id,user_id,payload,created_at').eq('user_id',expected).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+99);
    if(result.error)throw result.error;data.push(...(result.data||[]));if((result.data||[]).length<100)break;
   }
   const latest=await cloud.auth.getSession();
   if(active.current&&generation.current===version&&userRef.current===expected&&latest.data.session?.user.id===expected){setRows(data||[]);setStatus('Supplier inbox is up to date.');}
  }catch(e){if(active.current&&generation.current===version){setStatus('Supplier inbox unavailable. You can still enter expenses manually.');}}
  finally{loading.current=false;if(active.current)setBusy(false)}
 };
 useEffect(()=>{
  active.current=true;let changed=false, timer;
  const apply=user=>{const next=user?.id||null;if(userRef.current===next){if(next){clearTimeout(timer);timer=setTimeout(refresh,0)}return;}generation.current++;userRef.current=next;setOwner(next);setRows([]);setSelected(null);setStatus(next?'Checking supplier inbox…':'Sign in under More to receive supplier documents.');if(next){clearTimeout(timer);timer=setTimeout(refresh,0)}};
  cloud.auth.getSession().then(({data})=>{if(active.current&&!changed)apply(data.session?.user)}).catch(()=>{});
  const {data:{subscription}}=cloud.auth.onAuthStateChange((_e,session)=>{changed=true;if(active.current)apply(session?.user)});
  const foreground=AppState.addEventListener('change',v=>{if(v==='active')refresh()});
  const interval=setInterval(()=>{if(!AppState.currentState||AppState.currentState==='active')refresh()},30000);
  return()=>{active.current=false;generation.current++;userRef.current=null;clearTimeout(timer);clearInterval(interval);foreground.remove();subscription.unsubscribe()};
 },[]);
 let pending=[],ownerError='';if(owner){try{pending=pendingSupplierDrafts(rows,state,owner)}catch(e){ownerError=e.message}}
 const selectedRow=pending.find(r=>r.id===selected);
 const withOwner=async action=>{
  try{const user=await authenticatedUser();if(!active.current||user.id!==owner||userRef.current!==owner)throw Error('Your account changed. Reopen the supplier inbox.');action(user.id)}
  catch(e){Alert.alert('Review not saved',e.message)}
 };
 const save=(row,fields)=>withOwner(userId=>{
  try{buildSupplierExpense(state,row,userId,fields)}catch(e){Alert.alert('Review not saved',e.message);return;}
  setState(current=>{try{return recordSupplierExpense(current,row,userId,fields)}catch{return current}});
  setSelected(null);
 });
 const dismiss=row=>Alert.alert('Remove from review?','Use this for a duplicate or a document that is not a business expense. No expense will be recorded.',[{text:'Cancel',style:'cancel'},{text:'Remove from review',onPress:()=>withOwner(userId=>{setState(current=>{try{return dismissSupplierDraft(current,row,userId)}catch{return current}});setSelected(null)})}]);
 let validSelected=false;if(selectedRow){try{reviewFields(selectedRow);validSelected=true}catch{}}
 return <>
  <H2>Supplier inbox</H2>
  <Card><Row label="Awaiting review" value={ownerError?'—':String(pending.length)} bold/><Small>{ownerError||status}</Small>
   <Small style={{marginTop:6}}>Supplier documents do not enter your books until you review them. Original emailed PDFs stay in Gmail.</Small>
   {!!owner&&!ownerError&&<View style={{marginTop:10}}><Button title={busy?'Checking…':'Refresh supplier inbox'} kind="soft" disabled={busy} onPress={refresh}/></View>}
  </Card>
  {validSelected?<Review key={selectedRow.id} row={selectedRow} state={state} userId={owner} onSave={f=>save(selectedRow,f)} onDismiss={()=>dismiss(selectedRow)} onCancel={()=>setSelected(null)}/>:pending.map(row=>{
   let fields;try{fields=reviewFields(row)}catch{return <Card key={row.id}><Small>Incomplete supplier document. The importer needs to correct this item.</Small><Button title="Remove from review" kind="soft" onPress={()=>dismiss(row)}/></Card>}
   return <Card key={row.id}><Row label={fields.vendor} value={money(fields.total)} bold/><Small>{fields.date||'Date unknown'} · {fields.invoiceNumber||fields.documentKind} · {fields.category||'Category needed'}</Small><View style={{height:10}}/><Button title="Review document" onPress={()=>setSelected(row.id)}/></Card>;
  })}
 </>;
}
