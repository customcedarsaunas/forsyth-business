import React,{useMemo,useState,useRef} from 'react';
import {View,Text,Platform} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {AppAlert as Alert} from '../lib/alerts';
import {H1,H2,Small,Card,Button,Field,Chip,Row,C} from './ui';
import {money} from '../lib/calc';
import {parseCsv,autoMapping,importFields,stageInvoiceCsv,stageBankCsv,invoiceImportPlan,bankImportPlan,importInvoices,importBank,matchCandidates,bankTargets,bankMatchStatus,matchBank,unmatchBank,statementCheck,isInvoiceSimpleSummary,csvDate,assignHistoricalInvoice} from '../lib/accountingMigration';
const cash=cents=>cents===null||cents===undefined?'Not supplied':money(cents/100);
const label=key=>({number:'Invoice number',customer:'Customer',date:'Date',due:'Due date',total:'Total',paid:'Paid amount',balance:'Outstanding balance',status:'Status',currency:'Currency',subtotal:'Subtotal',gst:'GST',pst:'PST',tax:'Combined source tax',taxable:'Taxable amount',paidDate:'Paid date',paymentDetails:'Individual payment details',email:'Client email',mobile:'Client mobile',phone:'Client phone',po:'Purchase order',description:'Description',detail:'Description 2',reference:'Reference / cheque',amount:'Signed CAD amount',debit:'Debit / withdrawal',credit:'Credit / deposit',usd:'USD amount',account:'Account number (last four kept)',accountType:'Account type'}[key]||key);
const wrap={flexDirection:'row',flexWrap:'wrap'};
const brandName=(state,id)=>state.brands.find(b=>b.id===id)?.displayName||'Unassigned';
export function MigrationPanel({state,setState}){
 const [statementAccount,setStatementAccount]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[opening,setOpening]=useState(''),[closing,setClosing]=useState(''),[showCheck,setShowCheck]=useState(false);
 const [mode,setMode]=useState('invoice'),[parsed,setParsed]=useState(null),[mapping,setMapping]=useState({}),[mapOpen,setMapOpen]=useState(false),[editing,setEditing]=useState(''),[filename,setFilename]=useState(''),[dateFormat,setDateFormat]=useState('ISO'),[account,setAccount]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[page,setPage]=useState(1),[filter,setFilter]=useState('review'),[selected,setSelected]=useState(null);
 const [historyBrand,setHistoryBrand]=useState('unassigned'),[historyFilter,setHistoryFilter]=useState('all'),[historyQuery,setHistoryQuery]=useState('');
 const latest=useRef(state);latest.current=state;
 const writing=useRef(false);
 const changeMode=v=>{setMode(v);setParsed(null);setMapping({});setFilename('');setMessage('');setPage(1);setSelected(null);setMapOpen(false);setEditing('');};
 const load=async()=>{
  setBusy(true);setMessage('');
  try{
   const res=await DocumentPicker.getDocumentAsync({type:['text/csv','text/comma-separated-values','text/plain','application/vnd.ms-excel','application/octet-stream'],copyToCacheDirectory:true});if(res.canceled)return;
   const a=res.assets[0];if(!/\.csv$/i.test(a.name||''))throw Error('Choose a CSV export, not a PDF or Excel workbook.');
   if(a.size>2000000)throw Error('Choose a CSV smaller than 2 MB.');
   const raw=Platform.OS==='web'?await a.file.text():await new File(a.uri).text(),table=parseCsv(raw);
   const map=autoMapping(table.headings,mode);
   setParsed(table);setFilename(a.name);setMapping(map);setMapOpen(!isInvoiceSimpleSummary(table)||mode!=='invoice');setEditing('');
   if(mode==='invoice'&&isInvoiceSimpleSummary(table)){
    setHistoryBrand('unassigned');
    // Detect only unambiguous date formats. Otherwise the user must choose.
    const possible=['ISO','MDY','DMY'].filter(format=>table.rows.every(r=>{try{csvDate(r[map.date],format);return true}catch{return false}}));
    setDateFormat(possible.includes('ISO')?'ISO':possible.length===1?possible[0]:'ISO');
   }
  }catch(e){setMessage(String(e.message||e));setParsed(null);}finally{setBusy(false);}
 };
 const result=useMemo(()=>{
  if(!parsed)return null;
  try{
   const rows=mode==='invoice'?stageInvoiceCsv(parsed,mapping,isInvoiceSimpleSummary(parsed)?historyBrand:state.activeBrandId,dateFormat):stageBankCsv(parsed,mapping,account,dateFormat);
   const plan=mode==='invoice'?invoiceImportPlan(state,rows):bankImportPlan(state,rows);
   return {rows,plan};
  }catch(e){return {error:String(e.message||e)}}
 },[parsed,mapping,mode,dateFormat,account,state,historyBrand]);
 const apply=(skipConflicts=false)=>{
  if(!result?.plan||(!skipConflicts&&result.plan.conflicts.length)||!result.plan.added.length||writing.current)return;
  const rows=result.rows,kind=mode,add=kind==='invoice'?(current,items)=>importInvoices(current,items,skipConflicts):importBank;
  Alert.alert('Import '+result.plan.added.length+' records?',kind==='invoice'?'Adds historical summaries only. No invoices will be issued and no revenue or payments will be posted.'+(skipConflicts?' Conflicting invoice numbers will be skipped and remain in your source file.':''):'Adds raw statement transactions for review only. No income, expenses or payments will be created.',[{text:'Cancel',style:'cancel'},{text:'Import',onPress:()=>{
   if(writing.current)return;
   try{const next=add(latest.current,rows);writing.current=true;setState(current=>{try{return add(current,rows)}catch{return current}});setMessage(next===latest.current?'Already imported.':'Imported for review. Live totals were not changed.'+(skipConflicts?' Conflicts remain listed below.':''));if(!skipConflicts){setParsed(null);setFilename('');}setPage(1);setSelected(null);}
   catch(e){setMessage(String(e.message||e));}finally{writing.current=false;}
  }}]);
 };
 const history=(state.legacyInvoices||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
 const shownHistory=history.filter(r=>(historyFilter==='all'||(historyFilter==='flagged'?r.reviewFlags?.length:r.brandId===historyFilter))&&[r.number,r.customer].join(' ').toLowerCase().includes(historyQuery.trim().toLowerCase()));
 const historicalBalance=history.reduce((sum,r)=>sum+Math.max(0,r.balanceCents??0),0);
 const historicalRemaining=history.reduce((sum,r)=>sum+Math.max(0,r.calculatedRemainingCents??0),0);
 const allBank=(state.bankTransactions||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
 // Build candidates and match-status index once per render; do not mutate records.
 const targetIndex=new Map(bankTargets(state).map(t=>[t.key,t]));
 const bankRows=allBank.map(row=>({row,status:bankMatchStatus(state,row,targetIndex)}));
 const visible=bankRows.filter(r=>filter==='all'||r.status!=='Matched');
 const counts=bankRows.reduce((acc,r)=>(acc[r.status]=(acc[r.status]||0)+1,acc),{});
 const accounts=[...new Map(allBank.map(r=>[r.accountKey,r.accountName])).entries()];
 const check=useMemo(()=>{if(!showCheck)return null;try{return {value:statementCheck(state,statementAccount,from,to,opening,closing)}}catch(e){return {error:String(e.message||e)}}},[showCheck,state,statementAccount,from,to,opening,closing]);
 const changeMatch=(row,candidate)=>{
  Alert.alert('Confirm match?',row.description+' · '+cash(row.amountCents)+'\n'+candidate.label+' · '+candidate.date+' · '+cash(candidate.amountCents)+'\nOnly match if these are the same real transaction.',[{text:'Cancel',style:'cancel'},{text:'Match',onPress:()=>{
   try{matchBank(latest.current,row.id,candidate.key);setState(current=>{try{return matchBank(current,row.id,candidate.key)}catch{return current}});setSelected(null);}
   catch(e){setMessage(String(e.message||e));}
  }}]);
 };
 return <>
  <H1>Import & reconciliation</H1>
  <View style={[wrap,{marginTop:12}]}><Chip text="Invoice history" active={mode==='invoice'} onPress={()=>changeMode('invoice')}/><Chip text="Bank review" active={mode==='bank'} onPress={()=>changeMode('bank')}/></View>
  <Card>
   <H2>{mode==='invoice'?'Import Invoice Simple':'Import bank statement'}</H2>
   <Small>{mode==='invoice'?'Import invoice history across both brands. Keep original PDFs. Historical summaries, payment details and contact information are reference only; no live invoices or payments are created.':'Import a CAD CSV for one account at a time. Bank transactions are shared across the business brands and never create accounting entries by themselves.'}</Small>
   {mode==='bank'&&<View style={{marginTop:12}}><Field label="Account nickname" value={account} onChangeText={setAccount} placeholder="e.g. RBC chequing" autoCorrect={false}/></View>}
   <Small style={{marginTop:12,marginBottom:5}}>Date format in file</Small><View style={wrap}>{[['ISO','YYYY-MM-DD'],['MDY','M/D/YYYY'],['DMY','D/M/YYYY']].map(([v,t])=><Chip key={v} text={t} active={dateFormat===v} onPress={()=>setDateFormat(v)}/>)}</View>
   <Button title={busy?'Opening CSV…':'Choose CSV file'} disabled={busy} onPress={load}/>
   {filename&&parsed&&<><Small style={{marginTop:12}}>{filename} · {parsed.rows.length} rows</Small>
    {mode==='invoice'&&isInvoiceSimpleSummary(parsed)&&<><Small style={{marginTop:7}}>Business division for this import (choose Unassigned for mixed records)</Small><View style={wrap}><Chip text="Unassigned" active={historyBrand==='unassigned'} onPress={()=>setHistoryBrand('unassigned')}/>{state.brands.map(b=><Chip key={b.id} text={b.displayName} active={historyBrand===b.id} onPress={()=>setHistoryBrand(b.id)}/>)}</View></>}
    <Button title="Clear file" kind="soft" small onPress={()=>{setParsed(null);setFilename('');setMessage('')}}/>
    <Button title={mapOpen?'Hide column mapping':'Check column mapping'} kind="soft" small onPress={()=>setMapOpen(!mapOpen)}/>
    {mapOpen&&<View style={{marginTop:8}}><Small>Verify the selected headings against your file. Tap a field to change its column.</Small>
     {Object.keys(importFields(mode)).map(key=><View key={key} style={{paddingVertical:5}}><Button title={label(key)+': '+(parsed.headings[mapping[key]]||'Not mapped')} kind="soft" small onPress={()=>setEditing(editing===key?'':key)}/>
       {editing===key&&<View style={wrap}><Chip text="Not mapped" active={mapping[key]===-1} onPress={()=>{setMapping(m=>({...m,[key]:-1}));setEditing('')}}/>{parsed.headings.map((h,i)=><Chip key={i} text={h} active={mapping[key]===i} onPress={()=>{setMapping(m=>({...m,[key]:i}));setEditing('')}}/>)}</View>}</View>)}
    </View>}
   </>}
   {result?.error&&<Small style={{color:C.red,marginVertical:10}}>{result.error}</Small>}
   {result?.plan&&<View style={{gap:8,marginTop:12}}>
    <Row label="New records" value={result.plan.added.length}/><Row label="Already present" value={result.plan.duplicates.length}/><Row label="Conflicts (import blocked)" value={result.plan.conflicts.length}/>
    {result.plan.conflicts.slice(0,5).map(({row,reason},i)=><Small key={i} style={{color:C.red}}>{row.number||row.date+' '+row.description}: {reason}</Small>)}
    {mode==='invoice'&&<><Row label="Invoice totals in file" value={cash(result.rows.reduce((a,r)=>a+r.totalCents,0))}/><Row label="Reported paid in file" value={cash(result.rows.reduce((a,r)=>a+(r.paidCents??0),0))}/><Row label="Individual payment entries" value={result.rows.reduce((a,r)=>a+(r.payments?.length||0),0)}/><Row label="Source discrepancies to review" value={result.rows.filter(r=>r.reviewFlags?.length).length}/><Small>Source amounts are preserved, including overpayments and any difference between reported due and total remaining. This import will not post revenue or issue invoices.</Small></>}
    <Small>Preview (first five new records)</Small>
    {result.plan.added.slice(0,5).map(r=><View key={r.id}><Row label={mode==='invoice'?r.number+' · '+r.customer:r.description} value={cash(mode==='invoice'?r.totalCents:r.amountCents)}/><Small>{r.date}{mode==='invoice'?' · '+r.status+' · balance '+cash(r.balanceCents):''}</Small></View>)}
    {mode==='bank'&&<Small>Review duplicate counts against the original statement, especially overlapping dates. Exact repeated rows may represent separate transactions.</Small>}
    <Button title={'Import '+result.plan.added.length+' new records'} disabled={!!result.plan.conflicts.length||!result.plan.added.length} onPress={()=>apply(false)}/>
    {mode==='invoice'&&!!result.plan.conflicts.length&&!!result.plan.added.length&&<Button title="Import non-conflicting summaries only" kind="soft" onPress={()=>apply(true)}/>}
   </View>}
   {!!message&&<Small style={{marginTop:12}}>{message}</Small>}
  </Card>
  {mode==='invoice'?<>
   <H2>Historical invoices · both businesses</H2>
   <Card><Row label="Imported summaries" value={history.length}/><Row label="Reported positive due" value={cash(historicalBalance)}/><Row label="Calculated positive remainder" value={cash(historicalRemaining)}/><Row label="Reported credits" value={cash(history.reduce((sum,r)=>sum+Math.min(0,r.balanceCents??0),0))}/><Row label="Flagged for review" value={history.filter(r=>r.reviewFlags?.length).length}/><Row label="Unassigned division" value={history.filter(r=>r.brandId==='unassigned').length}/><Small>Reported due may represent an instalment. Calculated remainder is invoice total minus reported paid. Neither is live accounts receivable. Review original invoices and payment records first.</Small></Card>
   <Field label="Search history" value={historyQuery} onChangeText={v=>{setHistoryQuery(v);setPage(1)}} placeholder="Customer or invoice number"/>
   <View style={wrap}>{[['all','All'],['unassigned','Unassigned'],['flagged','Discrepancies'],...state.brands.map(b=>[b.id,b.division||b.displayName])].map(([id,t])=><Chip key={id} text={t} active={historyFilter===id} onPress={()=>{setHistoryFilter(id);setPage(1)}}/>)}</View>
   {shownHistory.slice(0,page*20).map(r=><Card key={r.id}><Row label={r.number} value={cash(r.totalCents)} bold/><Text style={{fontWeight:'700',color:C.ink}}>{r.customer}</Text><Small>{r.date} · {brandName(state,r.brandId)} · {r.status}</Small><Row label="Reported paid" value={cash(r.paidCents)}/><Row label="Reported due" value={cash(r.balanceCents)}/><Row label="Total less paid" value={cash(r.calculatedRemainingCents)}/>{r.sourceTaxCents!==null&&r.sourceTaxCents!==undefined&&<Row label="Combined source tax" value={cash(r.sourceTaxCents)}/>}
    {!!r.reviewFlags?.length&&r.reviewFlags.map(flag=><Small key={flag} style={{color:C.amber}}>{flag}</Small>)}
    <Button title={selected===r.id?'Hide details':'View history details'} kind="soft" small onPress={()=>setSelected(selected===r.id?null:r.id)}/>
    {selected===r.id&&<View style={{gap:5,marginTop:8}}>
      {!!r.contact?.email&&<Small>{r.contact.email}</Small>}{!!r.contact?.mobile&&<Small>{r.contact.mobile}</Small>}{!!r.contact?.phone&&<Small>{r.contact.phone}</Small>}
      {!!r.dueDate&&<Small>Due date: {r.dueDate}</Small>}
      {(r.payments||[]).map((p,i)=><Row key={i} label={p.date+' · '+p.method} value={cash(p.amountCents)}/>)}
      {r.recognizedInvoiceSimple&&<><Small>Assign business division</Small><View style={wrap}><Chip text="Unassigned" active={r.brandId==='unassigned'} onPress={()=>setState(current=>assignHistoricalInvoice(current,r.id,'unassigned'))}/>{state.brands.map(b=><Chip key={b.id} text={b.displayName} active={r.brandId===b.id} onPress={()=>setState(current=>assignHistoricalInvoice(current,r.id,b.id))}/>)}</View></>}
     </View>}
   </Card>)}
   {shownHistory.length>page*20&&<Button title="Load more" kind="soft" onPress={()=>setPage(p=>p+1)}/>}
  </>:<>
   <H2>Bank review · all businesses</H2>
   <Card><Row label="Statement entries" value={allBank.length}/><Row label="Matched" value={counts.Matched||0}/><Row label="Unmatched / needs review" value={allBank.length-(counts.Matched||0)}/><Small>Possible matches are based on the exact amount and direction within seven days. Confirm individually. This is not a closed statement reconciliation.</Small></Card>
   {accounts.length>0&&<Card><H2>Statement balance check</H2><Small>Compare a single imported period against your actual bank statement. The balance check alone does not prove all entries are correct.</Small><View style={[wrap,{marginTop:8}]}>{accounts.map(([id,name])=><Chip key={id} text={name} active={statementAccount===id} onPress={()=>setStatementAccount(id)}/>)}</View><Field label="Statement start (YYYY-MM-DD)" value={from} onChangeText={setFrom}/><Field label="Statement end (YYYY-MM-DD)" value={to} onChangeText={setTo}/><Field label="Opening balance (CAD)" value={opening} onChangeText={setOpening} keyboardType="numbers-and-punctuation"/><Field label="Closing balance (CAD)" value={closing} onChangeText={setClosing} keyboardType="numbers-and-punctuation"/><Button title={showCheck?'Hide balance check':'Compare balances'} kind="soft" onPress={()=>setShowCheck(!showCheck)}/>{check?.error&&<Small style={{color:C.red,marginTop:8}}>{check.error}</Small>}{check?.value&&<><Row label="Statement entries" value={check.value.count}/><Row label="Imported net movement" value={cash(check.value.movementCents)}/><Row label="Expected closing balance" value={cash(check.value.expectedCents)}/><Row label="Difference" value={cash(check.value.differenceCents)} bold/><Row label="Still needs matching / review" value={check.value.reviewCount}/></>}</Card>}
   <View style={wrap}><Chip text="Needs review"  active={filter==='review'} onPress={()=>{setFilter('review');setPage(1)}}/><Chip text="All" active={filter==='all'} onPress={()=>{setFilter('all');setPage(1)}}/></View>
   {visible.slice(0,page*20).map(({row,status})=><Card key={row.id}><Row label={row.description} value={cash(row.amountCents)} bold/><Small>{row.date} · {row.accountName}{row.accountSuffix?' · •'+row.accountSuffix:''} · {status}</Small>
    {row.match?<><Small>{row.match.label} · {brandName(state,row.match.brandId)}</Small><Button title="Remove match" kind="soft" small onPress={()=>setState(current=>unmatchBank(current,row.id))}/></>:<>
     <Button title={selected===row.id?'Hide matches':'Find existing record'} small kind="soft" onPress={()=>setSelected(selected===row.id?null:row.id)}/>
     {selected===row.id&&<View style={{gap:8,marginTop:8}}>{matchCandidates(state,row).length?matchCandidates(state,row).map(t=><Button key={t.key} title={t.label+' · '+t.date+' · '+brandName(state,t.brandId)} kind="soft" onPress={()=>changeMatch(row,t)}/>):<Small>No exact amount match near this date. Record or review the underlying transaction separately; do not create a duplicate.</Small>}</View>}
    </>}
   </Card>)}
   {visible.length>page*20&&<Button title="Load more" kind="soft" onPress={()=>setPage(p=>p+1)}/>}
  </>}
 </>;
}
