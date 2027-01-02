import {expenseGross,setReimbursementMode,expenseAvailable,validateReimbursements,classifyAgencyExpenses} from "./src/lib/reimbursements";
import {expenseAmounts,suggestedExpenseTaxes} from "./src/lib/expenseEntry";
import {draftChanged,saveEditorDraft,savedClientDetails,mergeClientDetails,hasContactConflict} from "./src/lib/editorDraft";
import {formatDateInput,applyMaterialMarkup,monthlyPlan,monthlyAmounts,documentShareTitle} from "./src/lib/invoiceWorkflow";
import {AppAlert as Alert} from "./src/lib/alerts";
import React,{useEffect,useMemo,useRef,useState} from "react";
import {ActionSheetIOS,SafeAreaView,KeyboardAvoidingView,Keyboard,Platform,PanResponder,useWindowDimensions,View,Image,Text,TouchableOpacity,Modal,StyleSheet,StatusBar,Linking} from "react-native";
import {DraftSync} from "./src/components/DraftSync";
import {ConnectedSupplierInbox} from "./src/components/SupplierInbox";
import {EXPENSE_CATEGORIES,suggestCategory,emailSourceUrl} from "./src/lib/supplierExpenses";
import {JOB_STAGES,jobStageLabel,upcomingJobActions,validateJobProgress,updateJobProgress} from "./src/lib/jobWorkflow";
import {BackupPanel} from "./src/components/BackupPanel";
import {cloud,backupState,restoreState} from "./src/lib/cloud";
import {Contact} from "expo-contacts";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import {loadState,saveState,preserveRecoveryCopy} from "./src/lib/store";
import {money,nextDocumentNumber,documentTotals,jobSummary,yearSummary,round2} from "./src/lib/calc";
import {keepPhoto,resolvePhotoUri,isPhotoAvailable} from "./src/lib/photos";
import {WebView} from "react-native-webview";
import * as MailComposer from "expo-mail-composer";
import * as SMS from "expo-sms";
import {shareDocument,printDocument,namedDocumentFile} from "./src/lib/pdf";
import {customerFacingBrand,paymentPresentation,managedPaymentInstructions,paymentInstructionsForDocument,paymentProgress} from "./src/lib/documentPresentation";
import {salesDocuments,documentParty,documentStatus,groupSalesByYear,rowStatus,recordedPayments,displayDate} from "./src/lib/salesNavigation";
import {LINK_URL,useInvoiceLinks,createInvoiceLink,revokeInvoiceLink,shareInvoiceLink} from "./src/lib/invoiceLinks";
import {linkState,latestInvoiceLinks,openedDateTime} from "./src/lib/invoiceLinkStatus";
import {H1,H2,Small,Card,Button,Field,Chip,Row,Pill,C,s,KeyboardAwareScrollView as ScrollView} from "./src/components/ui";
import {recordPaymentFor,copyDocument} from "./src/lib/documentActions";
import {NavIcon} from "./src/components/NavIcon";
import {localDate,validDate,scopedRecords,businessOverview,availableYears,recordsInYear} from "./src/lib/businessOverview";

const TABS=["Home","Invoices","Estimates","Bookkeeping","More"];
const activeTab=t=>["Expenses","Mileage","Tax","Jobs","Payments","Backup"].includes(t)?"Bookkeeping":TABS.includes(t)?t:"More";
const brandLogo=b=>b.logoUri&&isPhotoAvailable(b.logoUri)?{uri:resolvePhotoUri(b.logoUri)}:b.id==="sauna"?require("./assets/sauna.png"):require("./assets/jfe.png");
const today=()=>localDate();

export default function App(){
  const [state,setState]=useState(null),[tab,updateTab]=useState("Home"),[modal,setModal]=useState(null),[chooseCompany,setChooseCompany]=useState(true),[cloudStatus,setCloudStatus]=useState("Automatic backup is off"),[cloudIsBusy,setCloudIsBusy]=useState(false);
 const previousTabs=useRef([]);
 const setTab=next=>{if(next!==tab){previousTabs.current.push(tab);updateTab(next)}};
 const goBack=()=>updateTab(previousTabs.current.pop()||"Home");
 const backAction=useRef(goBack);backAction.current=goBack;
 const swipe=useMemo(()=>PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Platform.OS==="ios"&&g.x0<26&&g.dx>22&&Math.abs(g.dy)<g.dx/2,onPanResponderRelease:(_,g)=>{if(g.dx>65)backAction.current()}}),[]);
 const invoiceLinks=useInvoiceLinks(state?.activeBrandId);
 const cloudPending=useRef(null),cloudRunning=useRef(false),cloudEnabled=useRef(null);
 cloudEnabled.current=state?.cloudBackupUserId||null;
  const [loadError,setLoadError]=useState("");
  const load=()=>{setLoadError("");loadState().then(setState).catch(error=>setLoadError(String(error.message||error)))};
  useEffect(()=>{load()},[]);
  useEffect(()=>{if(state)saveState(state).catch(error=>Alert.alert("Could not save on this device",String(error.message||error)))},[state]);
  useEffect(()=>{
   if(!state?.cloudBackupUserId){cloudPending.current=null;setCloudStatus("Automatic backup is off");return;}
   const timer=setTimeout(async()=>{
    cloudPending.current=state;
    if(cloudRunning.current)return;
    cloudRunning.current=true;setCloudIsBusy(true);
    try{while(cloudPending.current){const next=cloudPending.current;cloudPending.current=null;setCloudStatus("Saving cloud backup…");await backupState(next,next.cloudBackupUserId);}setCloudStatus(cloudEnabled.current?"Cloud backup saved":"Automatic backup is off");}
    catch(error){cloudPending.current=null;setCloudStatus("Cloud backup failed: "+String(error.message||error));}
    finally{cloudRunning.current=false;setCloudIsBusy(false);}
   },1000);
   return()=>clearTimeout(timer);
  },[state]);

  if(loadError)return <SafeAreaView style={styles.center}><Text style={{padding:20,textAlign:"center"}}>Saved business records could not be opened. They have not been replaced. {loadError}</Text><Button title="Try again" onPress={load}/></SafeAreaView>;
  if(!state) return <SafeAreaView style={styles.center}><Text>Loading Forsyth Business…</Text></SafeAreaView>;
  const brand=state.brands.find(b=>b.id===state.activeBrandId)||state.brands[0];
  return <SafeAreaView style={styles.safe} {...swipe.panHandlers}>
    <StatusBar barStyle="dark-content"/>
    <DraftSync state={state} setState={setState} paused={!!modal} visible={!chooseCompany&&tab==="More"}/>
    {chooseCompany?<View style={styles.startPage}>
      <Text style={styles.startTitle}>Forsyth Business</Text>
      <Small style={{marginBottom:24}}>Choose your business</Small>
      <BrandPicker state={state} setState={setState} close={()=>{setChooseCompany(false);setTab("Home")}}/>
    </View>:<>
    <View style={styles.header}>{!TABS.includes(tab)&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.backArrow}><Text style={styles.backArrowText}>‹</Text></TouchableOpacity>}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Switch company" onPress={()=>setModal({kind:"brand"})} style={styles.companyButton}>
        <Image source={brandLogo(brand)} style={styles.headerLogo} resizeMode="contain"/>
        <View style={{flex:1}}><Text numberOfLines={1} style={styles.brandName}>{brand.displayName}</Text><Text style={styles.brandTag}>{brand.division}</Text></View><Text style={styles.chevron}>⌄</Text>
      </TouchableOpacity>
    </View>
    {(tab==="Invoices"||tab==="Estimates")?<Sales key={tab+":"+brand.id} state={state} setState={setState} setModal={setModal} invoiceLinks={invoiceLinks} type={tab==="Invoices"?"invoice":"estimate"}/>:<ScrollView key={tab+":"+brand.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
      {tab==="Bookkeeping"&&<Bookkeeping state={state} setTab={setTab}/>}
      {tab==="Payments"&&<Payments state={state} setModal={setModal}/>}
      {tab==="Home"&&<Home state={state} setState={setState} setModal={setModal} setTab={setTab} cloudStatus={cloudStatus}/>} 
      {tab==="Clients"&&<Clients state={state} setModal={setModal}/>}
      {tab==="Jobs"&&<Jobs state={state} setState={setState} setModal={setModal}/>}
      {tab==="Expenses"&&<Expenses state={state} setState={setState} setModal={setModal}/>}
      {tab==="Mileage"&&<Mileage state={state} setState={setState} setModal={setModal}/>}
      {tab==="Tax"&&<Reports state={state}/>}
      {tab==="Backup"&&<BackupPanel state={state} setState={setState} cloudBusy={cloudIsBusy}/>}
      {tab==="More"&&<More state={state} setState={setState} setModal={setModal} setTab={setTab} cloudStatus={cloudStatus} cloudBusy={cloudIsBusy}/>}
    </ScrollView>}
    <View style={styles.nav}>{TABS.map(x=><TouchableOpacity accessibilityRole="tab" accessibilityLabel={x} accessibilityState={{selected:activeTab(tab)===x}} key={x} style={[styles.navCell,(activeTab(tab)===x)&&styles.navActive]} onPress={()=>setTab(x)}><View style={{marginBottom:2}}><NavIcon name={x} color={activeTab(tab)===x?C.accent:C.muted}/></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.navText,(activeTab(tab)===x)&&styles.navOn]}>{x==="Bookkeeping"?"Books":x}</Text></TouchableOpacity>)}</View>
    {modal&&<ModalRouter key={modal.kind+":"+(modal.id||modal.type||"")} state={state} setState={setState} invoiceLinks={invoiceLinks} modal={modal} setModal={setModal} close={()=>setModal(null)}/>}
    </>}

  </SafeAreaView>
}

function jobLongPressActions(job,state,setState){
 const linked=state.documents.some(d=>d.jobId===job.id)||state.expenses.some(e=>e.jobId===job.id)||state.mileage.some(m=>m.jobId===job.id);
 const options=[
  {text:"Cancel",style:"cancel"},
  {text:job.archived?"Restore job":"Archive job",onPress:()=>setState(current=>({...current,jobs:current.jobs.map(j=>j.id===job.id?{...j,archived:!j.archived}:j)}))}
 ];
 if(!linked)options.push({text:"Delete job",style:"destructive",onPress:()=>Alert.alert("Delete "+job.name+"?","This permanently removes the job. This cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>setState(current=>({...current,jobs:current.jobs.filter(j=>j.id!==job.id)}))}])});
 Alert.alert(job.name,linked?"This job has linked business records. Archive it to preserve invoice, expense and mileage history.":"Choose an action for this job.",options);
}
function Home({state,setState,setModal,setTab}){
 const summary=businessOverview(state),actions=upcomingJobActions(scopedRecords(state));
 const pendingIssued=state.documents.filter(d=>d.type==="invoice"&&d.status==="draft"&&!d.draftIncomplete&&d.brandId===state.activeBrandId);
 const confirmIssued=(d)=>Alert.alert("Already delivered "+d.number+"?","Only confirm if this invoice has actually been sent to the customer. This does not send it or record a payment.",[{text:"Cancel",style:"cancel"},{text:"Mark issued",onPress:()=>setState(current=>({...current,documents:current.documents.map(x=>x.id===d.id&&x.status==="draft"?{...x,status:"sent",sentAt:new Date().toISOString(),issueConfirmedManually:true,paymentInstructions:paymentInstructionsForDocument(x,customerFacingBrand(current.brands.find(b=>b.id===x.brandId)))}:x)}))}]);
 return <>
  <H1>Overview</H1>
  <View style={styles.owedCard}><Text style={styles.owedLabel}>Outstanding issued invoices</Text><Text style={styles.owedAmount}>{money(summary.balance)}</Text><TouchableOpacity accessibilityRole="button" onPress={()=>setTab("Payments")}><Text style={styles.owedLink}>{summary.openCount} open {summary.openCount===1?"invoice":"invoices"} · View payments ›</Text></TouchableOpacity></View>
  <View style={styles.quickActions}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="New Invoice" style={styles.primaryHomeAction} onPress={()=>setModal({kind:"doc",type:"invoice"})}><Text style={styles.homeActionText}>+ New invoice</Text></TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="New Estimate" style={styles.secondaryHomeAction} onPress={()=>setModal({kind:"doc",type:"estimate"})}><Text style={styles.homeSecondaryText}>+ New estimate</Text></TouchableOpacity>
  </View>
  <Card><TouchableOpacity accessibilityRole="button" onPress={()=>setTab("Invoices")} style={{gap:5}}><Small>{summary.draftCount} {summary.draftCount===1?"draft invoice":"draft invoices"}</Small><Text style={styles.cardTitle}>{money(summary.draftTotal)} <Text style={{fontSize:12,color:C.muted}}>not issued ›</Text></Text></TouchableOpacity><View style={{height:10}}/><Row label="Recorded payments" value={money(summary.received)}/><Row label="Recorded expenses" value={money(summary.expenses)}/><Row label="Net recorded cash" value={money(summary.cash)} bold/></Card>
  {pendingIssued.length>0&&<Card><H2>Already sent an invoice?</H2><Small>These invoices are still recorded as drafts. Confirm only those you have delivered; the outstanding total will update automatically.</Small>{pendingIssued.map(d=><TouchableOpacity key={d.id} accessibilityRole="button" accessibilityLabel={"Mark "+d.number+" issued"} style={styles.menuRow} onPress={()=>confirmIssued(d)}><View style={{flex:1}}><Text style={styles.menuText}>{d.number} · {d.billTo?.name||"Invoice"}</Text><Small>{money(documentTotals(d,state.settings).balance)} · Mark issued</Small></View><Text style={styles.chevron}>›</Text></TouchableOpacity>)}</Card>}
  <H2>Next job actions</H2>
  <Card style={{paddingVertical:4}}>{actions.length?actions.slice(0,5).map(j=><TouchableOpacity key={j.id} accessibilityRole="button" accessibilityLabel={"Open job "+j.name} style={styles.menuRow} onPress={()=>setModal({kind:"jobOverview",id:j.id})} onLongPress={()=>jobLongPressActions(j,state,setState)} delayLongPress={450}><View style={{flex:1,minWidth:0}}><Text style={styles.menuText}>{j.name}</Text><Small>{jobStageLabel(j.status)}</Small><Small>{j.nextAction||"Set next action"}{j.nextActionDate?" · "+displayDate(j.nextActionDate):""}</Small></View><Text style={styles.chevron}>›</Text></TouchableOpacity>):<Small style={{padding:12}}>No open jobs.</Small>}<TouchableOpacity accessibilityRole="button" style={styles.menuRow} onPress={()=>setTab("Jobs")}><Text style={styles.menuText}>All jobs</Text><Text style={styles.chevron}>›</Text></TouchableOpacity></Card>
  <Card style={{paddingVertical:4}}>{[["Expenses","Expenses"],["Clients","Clients"],["Bookkeeping","Bookkeeping"]].map(([label,destination])=><TouchableOpacity key={destination} accessibilityRole="button" onPress={()=>setTab(destination)} style={styles.menuRow}><Text style={styles.menuText}>{label}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}</Card>
 </>;
}

function Metric({label,value}){return <Card style={styles.metric}><Small>{label}</Small><Text style={styles.metricVal}>{value}</Text></Card>}
function Action({t,f}){return <TouchableOpacity onPress={f} style={styles.action}><Text style={styles.actionTxt}>{t}</Text></TouchableOpacity>}

function Jobs({state,setState,setModal}){
 return <><View style={styles.titleRow}><View><H1>Jobs</H1><Small>Each job keeps its sales, actual costs, payments, mileage and profit together.</Small></View><Button title="+ Job" small onPress={()=>setModal({kind:"job"})}/></View>
  {state.jobs.filter(j=>j.brandId===state.activeBrandId).map(j=><TouchableOpacity key={j.id} accessibilityRole="button" accessibilityLabel={"Open job "+j.name} onPress={()=>setModal({kind:"jobOverview",id:j.id})} onLongPress={()=>jobLongPressActions(j,state,setState)} delayLongPress={450}><JobCard state={state} job={j} detailed setModal={setModal}/>{j.archived&&<Small style={{marginBottom:12}}>Archived · long-press to restore</Small>}</TouchableOpacity>)}</>;
}
function JobCard({state,job,detailed,setModal}){
 const c=state.customers.find(x=>x.id===job.customerId),q=jobSummary(state,job.id);
 return <Card>
  <View style={styles.space}><View style={{flex:1,minWidth:0}}><Text style={styles.cardTitle}>{job.name}</Text><Small>{c?.name}</Small></View><Pill text={jobStageLabel(job.status)}/></View>
  <View style={styles.three}><Mini l="Received" v={money(q.payments)}/><Mini l="Costs" v={money(q.directCosts)}/><Mini l="Net cash" v={money(q.profit)}/></View>
  {detailed&&<><Row label="Payments received" value={money(q.payments)}/><Row label="Mileage" value={`${round2(state.mileage.filter(m=>m.jobId===job.id).reduce((s,m)=>s+Number(m.km||0),0))} km`}/><Small>{job.notes}</Small><Small>Next action: {job.nextAction||"Not set"}{job.nextActionDate?" · "+displayDate(job.nextActionDate):""}</Small>{!!job.scheduledDate&&<Small>Scheduled: {displayDate(job.scheduledDate)}</Small>}<Button title="Update job" kind="soft" small onPress={()=>setModal({kind:"jobProgress",id:job.id})}/></>}
 </Card>
}
const Mini=({l,v})=><View style={{flex:1}}><Small>{l}</Small><Text style={{fontWeight:"700",fontSize:15,marginTop:3}}>{v}</Text></View>;

function RoundAction({action,label,onPress,floating=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} activeOpacity={.8} onPress={()=>{Keyboard.dismiss();onPress()}} style={[styles.roundAction,floating&&styles.createFloating]}>{action==="add"?<View accessible={false} style={styles.plusIcon}><View style={styles.plusHorizontal}/><View style={styles.plusVertical}/></View>:<Text allowFontScaling={false} accessible={false} style={styles.sendIcon}>➤</Text>}</TouchableOpacity>;
}
function Sales({state,setState,setModal,type,invoiceLinks}){
 const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[searchOpen,setSearchOpen]=useState(false),[extraFilters,setExtraFilters]=useState(false);
 const docs=salesDocuments(state,type,filter,query),plural=type==="invoice"?"Invoices":"Estimates",groups=groupSalesByYear(docs,state.settings,filter,type);
 const latest=useMemo(()=>latestInvoiceLinks(invoiceLinks.rows),[invoiceLinks.rows]);
 const primary=[["all","All"],["outstanding",type==="invoice"?"Outstanding":"Open"],["paid",type==="invoice"?"Paid":"Accepted"]];
 const extra=[["draft","Drafts"],["archived","Archived"]];
 return <View style={{flex:1}}>
  <View style={styles.salesToolbar}>
   <View style={styles.salesHeading}><H1>{plural}</H1><View style={styles.two}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={searchOpen?"Close search":"Search documents"} accessibilityState={{expanded:searchOpen}} style={styles.toolButton} onPress={()=>{setSearchOpen(v=>!v);if(searchOpen)setQuery("")}}><NavIcon name={searchOpen?"Close":"Search"} color={C.accent}/></TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="More filters" accessibilityState={{expanded:extraFilters}} style={[styles.toolButton,(filter==="draft"||filter==="archived")&&styles.toolSelected]} onPress={()=>setExtraFilters(v=>!v)}><NavIcon name="Filter" color={C.accent}/></TouchableOpacity>
   </View></View>
   {searchOpen&&<Field label="Search" hideLabel autoFocus value={query} onChangeText={setQuery} placeholder="Customer, job or number"/>}
   <View style={styles.segmentBar}>{primary.map(([value,label])=><TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:filter===value}} key={value} onPress={()=>{setFilter(value);setExtraFilters(false)}} style={[styles.segment,filter===value&&styles.segmentActive]}><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.segmentText,filter===value&&styles.segmentActiveText]}>{label}</Text></TouchableOpacity>)}</View>
   {(extraFilters||filter==="draft"||filter==="archived")&&<View style={{flexDirection:"row",marginTop:8}}>{extra.map(([value,label])=><Chip key={value} text={label} active={filter===value} onPress={()=>setFilter(value)}/>)}</View>}
  </View>
  <ScrollView style={{flex:1}} contentContainerStyle={styles.salesContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
   {groups.length?groups.map(group=><View key={group.year} style={styles.yearGroup}>
    <View style={styles.yearHeader}><View><Text style={styles.yearText}>{group.year}</Text><Small>{group.docs.length} {group.docs.length===1?"document":"documents"}</Small></View><View style={{alignItems:"flex-end"}}><Small>{group.label}</Small><Text style={styles.yearAmount}>{money(group.amount)}</Text>{filter==="all"&&type==="invoice"&&group.draftCount>0&&<Small>Drafts: {money(group.draftTotal)}</Small>}</View></View>
    {group.docs.map((d,index)=>{const {name}=documentParty(state,d),t=documentTotals(d,state.settings),status=rowStatus(d,t),viewStatus=d.type==="invoice"?linkState(latest.get(d.id)):null;return <TouchableOpacity accessibilityRole="button" accessibilityLabel={labelType(type)+" "+d.number+" "+name} key={d.id} onLongPress={()=>{const archive=()=>setState(current=>({...current,documents:current.documents.map(x=>x.id===d.id?{...x,archived:!x.archived}:x)}));const duplicate=()=>setState(current=>copyDocument(current,d.id,String(Date.now()),today()));const confirmDelete=()=>Alert.alert("Delete "+d.number+"?","This permanently removes the invoice from this device. Previously shared links will remain active.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>setState(current=>({...current,documents:current.documents.filter(x=>x.id!==d.id)}))}]);if(Platform.OS==="ios"){ActionSheetIOS.showActionSheetWithOptions({options:["Cancel",d.archived?"Restore":"Archive","Duplicate","Delete"],cancelButtonIndex:0,destructiveButtonIndex:3,title:d.number+" · "+name},index=>{if(index===1)archive();else if(index===2)duplicate();else if(index===3)setTimeout(confirmDelete,400)});}else Alert.alert(d.number+" · "+name,"Choose an action",[{text:"Cancel",style:"cancel"},{text:d.archived?"Restore":"Archive",onPress:archive},{text:"Duplicate",onPress:duplicate},{text:"Delete",style:"destructive",onPress:confirmDelete}]);}} delayLongPress={350} onPress={()=>setModal(d.status==="draft"?{kind:"doc",type:d.type,id:d.id}:{kind:"document",id:d.id})} style={[styles.documentRow,index===group.docs.length-1&&{borderBottomWidth:0}]}>
      <View style={{flex:1,minWidth:0}}><Text style={styles.listClient} numberOfLines={2}>{name}</Text><Text style={styles.listNumber} numberOfLines={1}>{d.number}{d.date?" · "+displayDate(d.date):""}</Text></View>
      <View style={{alignItems:"flex-end",maxWidth:"53%",flexShrink:0}}><Text style={styles.listAmount} adjustsFontSizeToFit numberOfLines={1}>{money(filter==="outstanding"&&type==="invoice"?t.balance:t.total)}</Text><Text style={[styles.listStatus,status.tone==="good"&&styles.paidStatus,status.tone==="part"&&styles.partStatus,status.tone==="draft"&&styles.draftStatus]} numberOfLines={2}>{status.text}</Text>{viewStatus&&<Text style={[styles.listStatus,viewStatus.tone==="good"&&styles.paidStatus]}>{viewStatus.label}</Text>}</View>
    </TouchableOpacity>})}
   </View>):<Card><Text style={styles.cardTitle}>{query||filter!=="all"?"No matching documents":"No "+plural.toLowerCase()+" yet"}</Text><Small style={{marginTop:6}}>{query||filter!=="all"?"Try another search or filter.":"Tap + to create one."}</Small></Card>}
  </ScrollView>
  <RoundAction action="add" label={"New "+labelType(type)} onPress={()=>setModal({kind:"doc",type})} floating/>
 </View>;
}
function Bookkeeping({state,setTab}){
 const {received,expenses,cash}=businessOverview(state);
 return <><H1>Bookkeeping</H1><Card style={{marginTop:12}}><Row label="Recorded payments" value={money(received)} bold/><Row label="Recorded expenses" value={money(expenses)}/><Row label="Net recorded cash" value={money(cash)} bold/></Card>
 <Card style={{paddingVertical:4}}>{[["Payments","Payments"],["Expenses","Expenses"],["Mileage","Mileage"],["Job cash summary","Jobs"],["Tax & Reports","Tax"],["Backup & Export","Backup"]].map(([label,destination])=><TouchableOpacity accessibilityRole="button" key={destination} style={styles.menuRow} onPress={()=>setTab(destination)}><Text style={styles.menuText}>{label}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}</Card></>;
}
function Payments({state,setModal}){
 const [view,setView]=useState("due");
 const due=salesDocuments(state,"invoice","outstanding"), payments=recordedPayments(state);
 return <><H1>Payments</H1><Card style={{marginTop:12}}><Row label="Open invoice balance" value={money(due.reduce((sum,d)=>sum+documentTotals(d,state.settings).balance,0))} bold/><Row label="Payments recorded" value={money(payments.reduce((sum,p)=>sum+Number(p.payment.amount),0))}/></Card>
 <View style={styles.segmentBar}>{[["due","Outstanding"],["received","Recorded"]].map(([v,label])=><TouchableOpacity accessibilityRole="button" key={v} accessibilityState={{selected:view===v}} onPress={()=>setView(v)} style={[styles.segment,view===v&&styles.segmentActive]}><Text style={[styles.segmentText,view===v&&styles.segmentActiveText]}>{label}</Text></TouchableOpacity>)}</View>
 <Small style={{marginVertical:12}}>Record payments already received; this does not charge a customer.</Small>
 <Card style={{padding:0}}>{view==="due"?(due.length?due.map(d=><TouchableOpacity accessibilityRole="button" accessibilityLabel={"Record payment for "+d.number} key={d.id} style={styles.documentRow} onPress={()=>setModal({kind:"document",id:d.id})}><View style={{flex:1}}><Text style={styles.listClient}>{documentParty(state,d).name}</Text><Small>{d.number}{d.archived?" · Archived":""}</Small></View><View style={{alignItems:"flex-end"}}><Text style={styles.listAmount}>{money(documentTotals(d,state.settings).balance)}</Text><Small>Record payment ›</Small></View></TouchableOpacity>):<Small style={{padding:14}}>No open invoices.</Small>):(payments.length?payments.map(({doc,payment,name,key})=><TouchableOpacity accessibilityRole="button" accessibilityLabel={"View payment on "+doc.number} key={key} style={styles.documentRow} onPress={()=>setModal({kind:"document",id:doc.id})}><View style={{flex:1}}><Text style={styles.listClient}>{name}</Text><Small>{doc.number}{doc.archived?" · Archived":""}{doc.status==="void"?" · Void":""}</Small></View><View style={{alignItems:"flex-end"}}><Text style={[styles.listAmount,styles.paidStatus]}>{money(payment.amount)}</Text><Small>{displayDate(payment.date)||"Date not recorded"}</Small></View></TouchableOpacity>):<Small style={{padding:14}}>No payments recorded yet.</Small>)}</Card></>;
}

function Clients({state,setModal}){
 const [query,setQuery]=useState("");
 const customers=state.customers.filter(c=>[c.name,c.email,c.phone].join(" ").toLowerCase().includes(query.trim().toLowerCase())).slice().sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
 return <><View style={styles.compactHeading}><H1>Clients</H1><Button title="+ Client" small onPress={()=>setModal({kind:"customer"})}/></View>
 <Field label="Search clients" hideLabel placeholder="Search clients" value={query} onChangeText={setQuery}/>
 <View style={styles.listPanel}>{customers.length?customers.map(c=><TouchableOpacity key={c.id} accessibilityRole="button" accessibilityLabel={"Open client "+c.name} onPress={()=>setModal({kind:"clientDetails",id:c.id})} style={styles.clientRow}><Text numberOfLines={2} style={styles.clientName}>{c.name}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>):<Small style={{padding:12}}>{query?"No matching clients":"No clients yet"}</Small>}</View></>;
}
function ClientDetails({state,id,setModal}){
 const c=state.customers.find(x=>x.id===id);if(!c)return <Small>Client not found.</Small>;
 const jobs=new Set(state.jobs.filter(j=>j.customerId===c.id&&j.brandId===state.activeBrandId).map(j=>j.id));
 const docs=state.documents.filter(d=>jobs.has(d.jobId)).slice().sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
 return <><View style={styles.compactHeading}><H1>{c.name}</H1><Button title="Edit" kind="soft" small onPress={()=>setModal({kind:"customer",id:c.id,returnTo:"clientDetails"})}/></View>
 <Card>{[["Email",c.email],["Phone",c.phone],["Address",c.address],["Notes",c.notes]].filter(([,v])=>!!v).map(([label,value])=><View key={label} style={{paddingVertical:5}}><Small>{label}</Small><Text selectable style={styles.clientName}>{value}</Text></View>)}{![c.email,c.phone,c.address,c.notes].some(Boolean)&&<Small>No contact details added.</Small>}</Card>
 {[["Invoices",docs.filter(d=>d.type==="invoice")],["Estimates",docs.filter(d=>d.type==="estimate")],["Other documents",docs.filter(d=>!["invoice","estimate"].includes(d.type))]].filter(([label,list])=>label!=="Other documents"||list.length).map(([label,list])=><View key={label}><H2>{label}</H2><View style={styles.listPanel}>{list.length?list.map(d=>{const t=documentTotals(d,state.settings);return <TouchableOpacity key={d.id} accessibilityRole="button" onPress={()=>setModal({kind:"document",id:d.id,clientId:c.id})} style={styles.clientRow}><View style={{flex:1,minWidth:0}}><Text style={styles.clientName}>{d.number}{d.archived?" · Archived":""}</Text><Small>{d.title||displayDate(d.date)} · {documentStatus(d,t)}</Small></View><Text style={styles.listAmount}>{money(t.total)}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>}):<Small style={{padding:12}}>None recorded</Small>}</View></View>)}</>;
}

function DocumentCard({d,state,setState,setModal,close,invoiceLinks,startPayments=false}){
 const [paymentAmount,setPaymentAmount]=useState(""),[paymentDate,setPaymentDate]=useState(today()),[sharing,setSharing]=useState(false);
 const processing=useRef(false), latest=useRef(state);latest.current=state;
 useEffect(()=>{processing.current=false},[d.payments]);
 const duplicate=()=>{const id=String(Date.now());setState(current=>copyDocument(current,d.id,id,today()));setModal({kind:"doc",id,type:d.type})};
 const copyToEstimate=()=>{const id=String(Date.now());setState(current=>{const copied=copyDocument(current,d.id,id,today());return {...copied,documents:copied.documents.map(x=>x.id===id?{...x,type:"estimate",number:nextDocumentNumber(current,"estimate"),dueDate:"",lateFeeEnabled:false}:x)}});setModal({kind:"doc",id,type:"estimate"})};
 const archive=()=>{setState(current=>({...current,documents:current.documents.map(x=>x.id===d.id?{...x,archived:!x.archived}:x)}));close()};
 const recordPayment=(raw=paymentAmount)=>{
  if(processing.current)return;
  if(!validDate(paymentDate)||paymentDate>today())return Alert.alert("Check payment date","Enter a valid date no later than today.");
  const entryId=String(Date.now());
  try{recordPaymentFor(state,d.id,raw,paymentDate,entryId)}catch(error){return Alert.alert("Check payment",error.message)}
  const commit=()=>{
   if(processing.current)return;
   processing.current=true;
   try{recordPaymentFor(latest.current,d.id,raw,paymentDate,entryId);}catch(error){processing.current=false;return Alert.alert("Check payment",error.message)}
   setState(current=>{try{const prepared={...current,documents:current.documents.map(x=>x.id===d.id&&x.status==="draft"?{...x,paymentInstructions:paymentInstructionsForDocument(x,customerFacingBrand(current.brands.find(b=>b.id===x.brandId)))}:x)};return recordPaymentFor(prepared,d.id,raw,paymentDate,entryId)}catch{return current}});
   setPaymentAmount("");
  };
  if(d.status==="draft")Alert.alert("Record payment on this draft?","This records money already received and moves the invoice out of Draft.",[{text:"Cancel",style:"cancel"},{text:"Record",onPress:commit}]);else commit();
 };
 const {job,name}=documentParty(state,d),t=documentTotals(d,state.settings);
 const statusTone=d.status==="paid"?"good":d.status==="draft"?"warn":"neutral";
 if(d.draftIncomplete)return <Card><H2>{labelType(d.type)} {d.number}</H2><Small>{name} · {d.editorDraft?.jobName||job?.name||"Incomplete draft"}</Small><Small>Saved draft. Open to finish before sending or recording payment.</Small><Button title="Continue editing" onPress={()=>setModal({kind:"doc",type:d.type,id:d.id})}/><Button title="Discard draft" kind="danger" onPress={()=>Alert.alert("Delete draft?","This removes the saved draft permanently.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>{setState(current=>({...current,documents:current.documents.filter(x=>x.id!==d.id)}));close()}}])}/></Card>;
 const doShare=async()=>{if(sharing)return;setSharing(true);try{await shareDocument(state,d)}catch(e){Alert.alert("Could not create PDF",String(e.message||e))}finally{setSharing(false)}};
 const markSent=()=>Alert.alert("Confirm invoice was sent","Only mark this invoice issued if you have already delivered it to the customer. This does not send the invoice.",[{text:"Cancel",style:"cancel"},{text:"Mark issued",onPress:()=>setState(current=>({...current,documents:current.documents.map(x=>x.id===d.id&&x.status==="draft"?{...x,paymentInstructions:paymentInstructionsForDocument(x,customerFacingBrand(current.brands.find(b=>b.id===x.brandId))),status:"sent",sentAt:new Date().toISOString(),issueConfirmedManually:true}:x)}))}]);
 const accept=()=>setState(current=>({...current,documents:current.documents.map(x=>x.id===d.id&&x.status==="sent"?{...x,status:"accepted"}:x)}));
 const invoiceFromEstimate=()=>{
   const id=String(Date.now());
   try{copyDocument(state,d.id,id,today(),true)}catch(error){return Alert.alert("Cannot convert",error.message)}
   setState(current=>{try{return copyDocument(current,d.id,id,today(),true)}catch{return current}});
   setModal({kind:"doc",type:"invoice",id});
 };
 return <Card>
  <View style={styles.space}><View style={{flex:1}}><Text style={styles.cardTitle}>{labelType(d.type)} {d.number}</Text><Small>{name} · {job?.name}</Small></View><Pill text={documentStatus(d,t)} tone={statusTone}/></View>
  <Text style={styles.bigMoney}>{money(t.total)}</Text><Small>Subtotal {money(t.subtotal)} · GST {money(t.gst)} · PST {money(t.pst)}</Small>
  {d.type==="invoice"&&<Small>Paid {money(t.paid)} · Balance {money(t.balance)} · Next instalment {money(t.dueNow)}{t.lateFee>0?` · Late fee ${money(t.lateFee)}`:""}</Small>}
  <View style={[styles.two,{marginVertical:10}]}><View style={{flex:1}}><Button title="Edit" kind="soft" onPress={()=>setModal({kind:"doc",type:d.type,id:d.id})}/></View><View style={{flex:1}}><Button title="Preview" kind="soft" onPress={()=>setModal({kind:"documentPreview",id:d.id})}/></View><View style={{flex:1}}><Button title="History" kind="soft" onPress={()=>setModal({kind:"documentHistory",id:d.id})}/></View></View><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:10}}><TouchableOpacity accessibilityRole="button" accessibilityLabel="PDF / Share" disabled={sharing} onPress={doShare} style={{paddingVertical:10,paddingHorizontal:12,backgroundColor:C.soft,borderRadius:10}}><Text style={{fontWeight:"700",color:C.accent}}>PDF / Share</Text></TouchableOpacity>{d.type==="invoice"&&d.status==="draft"&&!d.draftIncomplete&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Mark invoice issued" onPress={markSent} style={{paddingVertical:10,paddingHorizontal:12}}><Text style={{fontWeight:"600",color:C.muted,fontSize:13}}>Mark issued</Text></TouchableOpacity>}</View>
  {d.type==="invoice"&&d.status!=="void"&&<><View style={{paddingTop:12,borderTopWidth:1,borderTopColor:C.line}}><H2>Payments</H2><Small>{money(t.balance)} remaining</Small></View><>{t.balance>0&&<Field label="Payment date (YYYY-MM-DD)" value={paymentDate} onChangeText={setPaymentDate}/>} {paymentProgress(d,t).map((stage,index)=><View key={index} style={styles.clientRow}><View style={{flex:1}}><Text style={styles.menuText}>{stage.label}</Text><Small>{money(stage.amount)} · {stage.remaining===0?"Paid":stage.paid>0?money(stage.paid)+" received":"Unpaid"}</Small></View>{stage.next&&<Button title="Mark paid" small kind="soft" onPress={()=>Alert.alert("Record received payment?",money(stage.remaining)+" received on "+paymentDate,[{text:"Cancel",style:"cancel"},{text:"Record",onPress:()=>recordPayment(String(stage.remaining))}])}/>}</View>)}{t.balance>0&&<><Field label="Custom payment received ($)" value={paymentAmount} onChangeText={setPaymentAmount} keyboardType="decimal-pad"/><Button title="Record payment" kind="soft" onPress={()=>recordPayment()}/><Button title="Mark full balance paid" onPress={()=>Alert.alert("Mark paid?", "Record "+money(t.balance)+" received on "+paymentDate+"?",[{text:"Cancel",style:"cancel"},{text:"Confirm",onPress:()=>recordPayment(String(t.balance))}])}/></>}</>}</>}
  {d.type==="invoice"&&!!d.payments?.length&&<><H2>Payment history</H2>{d.payments.map((p,index)=><Row key={p.id||index} label={displayDate(p.date)||"Date not recorded"} value={money(p.amount)}/>)}</>}
  {d.type==="invoice"&&<InvoiceLinkPanel state={state} doc={d} links={invoiceLinks}/>}
  <View style={styles.inlineButtons}><Button title="Duplicate" kind="soft" small onPress={duplicate}/><Button title={d.archived?"Restore":"Archive"} kind="soft" small onPress={archive}/>
   {d.type==="invoice"&&d.status!=="draft"&&<Button title="Copy to estimate" small kind="soft" onPress={copyToEstimate}/>}
   {d.type==="estimate"&&d.status==="sent"&&<Button title="Accept" small onPress={accept}/>}
   {d.type==="estimate"&&d.status==="accepted"&&!d.convertedTo&&<Button title="Make invoice" small onPress={invoiceFromEstimate}/>}</View>
 </Card>
}
function InvoiceLinkPanel({state,doc,links}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [expanded,setExpanded]=useState(false);
 const rows=links.rows.filter(link=>link.document_id===doc.id);
 const run=async fn=>{setBusy(true);setMessage("");try{await fn()}catch(error){setMessage(String(error.message||error))}finally{setBusy(false)}};
 const create=()=>run(async()=>{
  const link=await createInvoiceLink(state,doc,links.owner);
  await links.refresh();
  setMessage("Link created. Tap Share existing link to send or copy it.");
  if(Platform.OS!=="web")await shareInvoiceLink(doc,link);
 });
 return <View style={{marginTop:14,paddingTop:12,borderTopWidth:1,borderTopColor:C.line}}>
  <Button title={expanded?"Hide delivery & activity":"Delivery & activity"} kind="soft" small onPress={()=>setExpanded(v=>!v)}/>
  {expanded&&<H2>Invoice link tracking</H2>}
  {expanded&&(links.status==="signed-out"?<Small>Sign in to your cloud account under More to create and track invoice links.</Small>:<>
   {links.status==="checking"&&<Small>Checking link status…</Small>}
   {links.status==="unavailable"&&<Small>Link status unavailable. Refresh when connected.</Small>}
   {rows.length===0&&links.status==="ready"&&<Small>No tracked link created yet.</Small>}
   {rows.map((link)=>{const status=linkState(link),active=!link.revoked_at&&Date.parse(link.expires_at)>Date.now();return <View key={link.id} style={{padding:12,backgroundColor:C.soft,borderRadius:10,marginVertical:6,gap:6}}><Text style={[styles.cardTitle,status?.tone==="good"&&styles.paidStatus]}>{status?.label}</Text>{link.first_opened_at&&<Small>First opened: {openedDateTime(link)}</Small>}<Small>Created {displayDate(link.created_at)} · Expires {displayDate(link.expires_at)}</Small>{active&&<>{Platform.OS==="web"&&<Text selectable style={{fontSize:12,color:C.muted}}>{LINK_URL+"?token="+link.id}</Text>}<Button title="Share existing link" disabled={busy} kind="soft" onPress={()=>run(async()=>{await shareInvoiceLink(doc,link);if(Platform.OS==="web")setMessage("Link is ready to share. If copied, paste it into Mail or Messages.")})}/><Button title="Revoke link" disabled={busy} kind="soft" onPress={()=>Alert.alert("Revoke this invoice link?","Anyone using this link will lose access.",[{text:"Cancel",style:"cancel"},{text:"Revoke",style:"destructive",onPress:()=>run(async()=>{await revokeInvoiceLink(links.owner,link.id);await links.refresh()})}])}/></>}</View>})}
   {doc.status!=="void"&&<><Small style={{marginVertical:8}}>Anyone with the link can open this PDF for 90 days. After editing, revoke the old link and create a new one. An automated preview can count as an access.</Small><Button title={busy?"Please wait…":Platform.OS==="web"?"Create tracked link":"Create link & share"} disabled={busy} onPress={create}/></>}
   <View style={{marginTop:8}}><Button title="Refresh link status" disabled={busy} kind="soft" onPress={()=>run(links.refresh)}/></View>
  </>)}
  {message?<Small style={{marginTop:8}}>{message}</Small>:null}
 </View>
}
const labelType=t=>({invoice:"Invoice",estimate:"Estimate",change_order:"Change Order"}[t]||t);

function Expenses({state,setState,setModal}){
 const expenses=scopedRecords(state).expenses;
 const totals={net:0,gst:0,pst:0}; expenses.filter(e=>e.businessUse!==false&&!e.agencyDisbursement).forEach(e=>{totals.net+=Number(e.netAmount??e.amount??0);totals.gst+=Number(e.gst||0);totals.pst+=Number(e.pst||0)});
 return <><View style={styles.titleRow}><View><H1>Expenses</H1><Small>Attach every cost to a job when possible so profit stays real.</Small></View><Button title="+ Expense" small onPress={()=>setModal({kind:"expense"})}/></View>
 <Card><Row label="Net business expense" value={money(totals.net)}/><Row label="GST paid / potential ITC" value={money(totals.gst)}/><Row label="PST paid" value={money(totals.pst)}/></Card>
 <ConnectedSupplierInbox state={state} setState={setState}/><H2>Recorded expenses</H2>
  {expenses.slice().reverse().map(e=><Card key={e.id}><View style={styles.space}><View><Text style={styles.cardTitle}>{e.vendor}</Text><Small>{e.agencyDisbursement?"Client disbursement (not business expense)":e.category} · {e.date}</Small>{!!e.description&&<Small>{e.description}</Small>}</View><Text style={styles.cardTitle}>{money(Number(e.netAmount??e.amount??0)+Number(e.gst||0)+Number(e.pst||0))}</Text></View><Small>{state.jobs.find(j=>j.id===e.jobId)?.name||"General business"}</Small>{!!emailSourceUrl(e.supplierSource)&&<Button title="Open original supplier email" kind="soft" small onPress={()=>Linking.openURL(emailSourceUrl(e.supplierSource)).catch(()=>Alert.alert("Cannot open email"))}/>}</Card>)}</>;
}

function Mileage({state,setState,setModal}){
 const [tracking,setTracking]=useState(false), points=useRef([]), sub=useRef(null);
 const records=scopedRecords(state).mileage;
 const total=records.reduce((s,m)=>s+Number(m.km||0),0);
 useEffect(()=>()=>{sub.current?.remove();sub.current=null},[]);
 const start=async()=>{
  const p=await Location.requestForegroundPermissionsAsync(); if(p.status!=="granted")return Alert.alert("Location permission needed");
  points.current=[];
  try{sub.current=await Location.watchPositionAsync({accuracy:Location.Accuracy.High,distanceInterval:20,timeInterval:10000},x=>points.current.push(x.coords));setTracking(true)}catch(error){Alert.alert("Mileage tracking unavailable",String(error.message||error))}
 };
 const stop=()=>{
  sub.current?.remove(); sub.current=null; setTracking(false);
  let km=0; for(let i=1;i<points.current.length;i++) km+=hav(points.current[i-1],points.current[i]);
  if(km<=0)return Alert.alert("No trip distance recorded","You can add the trip manually.");
  setModal({kind:"mileage",prefill:round2(km)});
 };
 return <><H1>Mileage</H1><Small>Manual mileage works now. Keep this screen open while tracking. Stop the trip before leaving; background location tracking is not enabled.</Small>
 <Card><Text style={styles.bigMoney}>{round2(total)} km</Text><Small>Logged business mileage · value at your stored rate: {money(total*state.settings.mileageRate)}</Small><View style={{height:10}}/>{tracking?<Button title="Stop trip" kind="danger" onPress={stop}/>:<Button title="Start trip" onPress={start}/>}<View style={{height:8}}/><Button title="Add manual trip" kind="soft" onPress={()=>setModal({kind:"mileage"})}/></Card>
 {records.slice().reverse().map(m=><Card key={m.id}><View style={styles.space}><View><Text style={styles.cardTitle}>{m.purpose}</Text><Small>{m.date} · {state.jobs.find(j=>j.id===m.jobId)?.name||"General"}</Small></View><Text style={styles.cardTitle}>{m.km} km</Text></View></Card>)}</>;
}
function hav(a,b){const R=6371,rad=x=>x*Math.PI/180,dlat=rad(b.latitude-a.latitude),dlon=rad(b.longitude-a.longitude),x=Math.sin(dlat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dlon/2)**2;return 2*R*Math.asin(Math.sqrt(x));}

function Reports({state}){
 const company=scopedRecords(state),years=availableYears(company),[year,setYear]=useState(years[0]);
 const scoped=recordsInYear(company,year),expenses=scoped.expenses.filter(e=>e.businessUse!==false&&!e.agencyDisbursement);
 const y=yearSummary(scoped);
 const cats={};expenses.forEach(e=>cats[e.category]=(cats[e.category]||0)+Number(e.netAmount??e.amount??0));
 return <><H1>Reports</H1><Small>Issued invoice and expense totals by document date. Not a reconciled tax return.</Small><View style={[styles.wrap,{marginTop:12}]}>{years.map(v=><Chip key={v} text={v} active={year===v} onPress={()=>setYear(v)}/>)}</View>
 <H2>Profit & loss</H2><Card><Row label="Revenue" value={money(y.revenue)}/><Row label="Business expenses" value={money(y.expenses)}/><Row label="Net income before tax" value={money(y.net)} bold/>{y.agencyBilled>0&&<Row label="Client disbursements billed separately" value={money(y.agencyBilled)}/>} {y.agencyPurchases>0&&<Row label="Client disbursements paid to suppliers" value={money(y.agencyPurchases)}/>}</Card>
 <H2>Sales tax</H2><Card><Row label="GST invoiced" value={money(y.gstCollected)}/><Row label="GST paid / potential ITCs" value={money(y.gstITC)}/><Row label="GST net snapshot" value={money(y.gstNet)} bold/><Row label="PST invoiced" value={money(y.pstCollected)}/><Row label="PST paid on expenses" value={money(y.pstPaid)}/></Card>
 <H2>Expenses by category</H2><Card>{Object.keys(cats).length?Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=><Row key={k} label={k} value={money(v)}/>):<Small>No expenses entered yet.</Small>}</Card>
 <H2>Mileage & receivables</H2><Card><Row label="Business kilometres" value={`${y.km} km`}/><Row label="Year’s invoices still unpaid" value={money(y.ar)}/>{y.agencyBilled>0&&<><Row label="Client disbursements still to recover" value={money(y.agencyRemaining)}/><Small>Recorded payments are applied to client disbursements first for this report.</Small></>}</Card>
 <Card><Small>This is an operational tax summary. Before relying on the app as the only set of books, bank reconciliation, opening balances, asset/debt accounts, posting rules, and accountant-reviewed tax mappings need to be completed and tested.</Small></Card></>;
}

function More({state,setState,setModal,setTab,cloudStatus,cloudBusy}){
 return <><H1>More</H1><View style={[styles.listPanel,{marginTop:10}]}>{[["Clients",()=>setTab("Clients")],["Jobs",()=>setTab("Jobs")],["Payments",()=>setTab("Payments")],["Mileage",()=>setTab("Mileage")],["Tax & Reports",()=>setTab("Tax")],["Assistant",()=>setModal({kind:"assistant"})],["Backup & export",()=>setTab("Backup")]].map(([label,action])=><TouchableOpacity key={label} accessibilityRole="button" onPress={action} style={styles.clientRow}><Text style={styles.clientName}>{label}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}</View>
 <H2>Business profiles</H2>{state.brands.map(b=><Card key={b.id}><View style={styles.space}><View style={{flex:1}}><Text style={styles.cardTitle}>{b.displayName}</Text><Small>{b.legalName}</Small><Small>GST # {b.gstNumber||"—"} · PST {b.pstNumber||"not entered"}</Small></View><Button title="Edit" kind="soft" small onPress={()=>setModal({kind:"brandEdit",id:b.id})}/></View></Card>)}
 <PricingDefaults state={state} setState={setState}/>
 <H2>Catalog & vendors</H2><Card><Row label="Reusable products/services" value={String(state.catalog.length)}/><Row label="Vendors" value={String(state.vendors.length)}/><Small>Catalog stores selling price, internal cost, tax treatment and supplier separately so customer PDFs never expose your cost.</Small></Card>

 <CloudPanel state={state} setState={setState} cloudStatus={cloudStatus} cloudBusy={cloudBusy}/><BackupPanel state={state} setState={setState} cloudBusy={cloudBusy}/>
 </>;
}

function PricingDefaults({state,setState}){
 const [rates,setRates]=useState({...state.settings});
 const save=()=>{const next={...state.settings};for(const key of ["labourRate","helperRate","mileageRate","defaultMaterialMarkupPct"]){const n=Number(rates[key]);if(!Number.isFinite(n)||n<0)return Alert.alert("Check rates","Enter positive rates or zero.");next[key]=n}setState(current=>({...current,settings:{...current.settings,...next}}));Alert.alert("Rates saved","Existing document prices stay as entered.")};
 return <><H2>Edit default rates</H2><Card>{[["labourRate","Hourly rate"],["helperRate","Helper hourly rate"],["mileageRate","Price per km"],["defaultMaterialMarkupPct","Material markup %"]].map(([key,label])=><Field key={key} label={label} value={String(rates[key]??0)} keyboardType="decimal-pad" onChangeText={v=>setRates({...rates,[key]:v})}/>)}<Button title="Save default rates" onPress={save}/></Card></>;
}

function CloudPanel({state,setState,cloudStatus,cloudBusy}){
 const latestState=useRef(state);latestState.current=state;
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[user,setUser]=useState(null),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
 useEffect(()=>{let active=true;cloud.auth.getSession().then(({data})=>{if(active)setUser(data.session?.user||null)});const {data:{subscription}}=cloud.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));return()=>{active=false;subscription.unsubscribe()}},[]);
 const run=async(fn)=>{setBusy(true);try{await fn()}catch(error){setStatus(String(error.message||error));Alert.alert("Cloud action failed",String(error.message||error))}finally{setBusy(false)}};
 const login=()=>run(async()=>{const {error}=await cloud.auth.signInWithPassword({email:email.trim(),password});if(error)throw error;setPassword("");setStatus("Signed in. Assistant drafts will appear automatically in Invoices or Estimates.")});
 const signup=()=>run(async()=>{const {data,error}=await cloud.auth.signUp({email:email.trim(),password});if(error)throw error;setPassword("");setStatus(data.session?"Account created and signed in.":"Check your email to confirm your account, then sign in.")});
 const backup=()=>{if(cloudBusy)return;run(async()=>{await backupState(state);setStatus("Native app backup saved.")});};
 const restore=()=>{if(cloudBusy||state.cloudBackupUserId||cloudStatus==="Saving cloud backup…")return Alert.alert("Turn off automatic backup first","Wait until the save finishes before restoring.");Alert.alert("Restore cloud backup?","This replaces the records currently on this device. A recovery copy is kept on this device.",[{text:"Cancel",style:"cancel"},{text:"Restore",onPress:()=>run(async()=>{const restored=await restoreState();await preserveRecoveryCopy(latestState.current);await saveState(restored);setState(restored);setStatus("Native app backup restored.")})}]);};
 return <><H2>Cloud account</H2><Card>{user?<><Small>Signed in as {user.email}</Small><Small>{cloudStatus}</Small><View style={{height:10}}/><Button title={state.cloudBackupUserId===user.id?"Turn off automatic backup":"Turn on automatic backup"} kind="soft" disabled={busy} onPress={()=>{if(state.cloudBackupUserId===user.id)setState(current=>({...current,cloudBackupUserId:null}));else Alert.alert("Enable automatic backup?","The records on this device will replace this account’s native cloud backup. Restore an existing backup first if you need it.",[{text:"Cancel",style:"cancel"},{text:"Enable",onPress:()=>setState(current=>({...current,cloudBackupUserId:user.id}))}])}}/><View style={{height:12}}/><Button title="Back up to cloud" disabled={busy} onPress={()=>Alert.alert("Back up this device?","This replaces your current native cloud backup. If your records are still on another device, restore or import them here first.",[{text:"Cancel",style:"cancel"},{text:"Back up",onPress:backup}])}/><View style={{height:10}}/><Button title="Restore cloud backup" kind="soft" disabled={busy} onPress={restore}/><View style={{height:10}}/><Button title="Sign out" kind="soft" disabled={busy} onPress={()=>run(async()=>{setState(current=>({...current,cloudBackupUserId:null}));const {error}=await cloud.auth.signOut();if(error)throw error;setStatus("Signed out. Local app records remain on this device.")})}/></>:<><Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"/><Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"/><Button title="Sign in" disabled={busy} onPress={login}/><View style={{height:10}}/><Button title="Create account" kind="soft" disabled={busy} onPress={signup}/></>}{status?<Small style={{marginTop:12}}>{status}</Small>:null}<Small style={{marginTop:12}}>Assistant drafts download automatically while signed in. They remain drafts until you review them. Automatic backup is separate; restoring a full backup is manual.</Small></Card></>;
}

function ModalRouter({state,setState,modal,setModal,close,invoiceLinks}){
 const editorClose=useRef(null);
 const requestClose=()=>modal.kind==="doc"?editorClose.current?.():close();
 const swipeClose=useRef(requestClose);swipeClose.current=requestClose;
 const modalSwipe=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponder:(_,g)=>Platform.OS==="ios"&&((g.dy>20&&Math.abs(g.dy)>Math.abs(g.dx)*1.3)||(g.dx>25&&Math.abs(g.dx)>Math.abs(g.dy)*1.3)),
  onPanResponderRelease:(_,g)=>{if((g.dy>85&&Math.abs(g.dy)>Math.abs(g.dx))||(g.dx>85&&Math.abs(g.dx)>Math.abs(g.dy)))swipeClose.current()}
 }),[]);
 const title={customer:modal.id?"Edit client":"New client",clientDetails:"Client",brand:"Choose business",doc:`${modal.id?"Edit":"New"} ${labelType(modal.type)}`,document:"Document",documentPreview:"Preview",sendDocument:"Send document",documentHistory:"History",expense:"Add expense",mileage:"Log mileage",job:"New job",jobProgress:"Update job",jobOverview:"Job overview",assistant:"Assistant",brandEdit:"Business profile"}[modal.kind]||"";
 return <Modal transparent animationType="slide" onRequestClose={requestClose}><KeyboardAvoidingView behavior={Platform.OS==="ios"&&modal.kind!=="doc"?"padding":undefined} style={styles.back}><View style={styles.sheet}><View style={styles.sheetHead} {...modalSwipe.panHandlers}><Text style={styles.sheetTitle}>{title}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={modal.kind==="doc"?requestClose:modal.kind==="documentPreview"?()=>setModal({kind:"document",id:modal.id}):modal.returnTo==="clientDetails"?()=>setModal({kind:"clientDetails",id:modal.id}):modal.clientId?()=>setModal({kind:"clientDetails",id:modal.clientId}):close} style={styles.closeControl}><Text style={{fontWeight:"600",color:C.accent}}>Close</Text></TouchableOpacity></View>{modal.kind==="doc"?<DocForm key={modal.id||"new"} closeRef={editorClose} state={state} setState={setState} type={modal.type} existing={state.documents.find(d=>d.id===modal.id)} close={close} setModal={setModal}/>:<ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{paddingBottom:120}}>
  {modal.kind==="customer"&&<CustomerForm state={state} setState={setState} id={modal.id} close={modal.returnTo==="clientDetails"?()=>setModal({kind:"clientDetails",id:modal.id}):close}/>}
  {modal.kind==="clientDetails"&&<ClientDetails state={state} id={modal.id} setModal={setModal}/>}
  {modal.kind==="brand"&&<BrandPicker state={state} setState={setState} close={close}/>}
  {modal.kind==="document"&&state.documents.some(d=>d.id===modal.id)&&<DocumentCard startPayments={!!modal.paymentOpen} invoiceLinks={invoiceLinks} d={state.documents.find(d=>d.id===modal.id)} state={state} setState={setState} setModal={setModal} close={close}/>}
  {modal.kind==="sendDocument"&&state.documents.some(d=>d.id===modal.id)&&<SendDocument state={state} setState={setState} d={state.documents.find(d=>d.id===modal.id)} close={()=>setModal({kind:"document",id:modal.id})}/>}
  {modal.kind==="documentHistory"&&state.documents.some(d=>d.id===modal.id)&&<DocumentHistory d={state.documents.find(d=>d.id===modal.id)} links={invoiceLinks} close={()=>setModal({kind:"document",id:modal.id})}/>}
  {modal.kind==="documentPreview"&&state.documents.some(d=>d.id===modal.id)&&<DraftPreview state={state} draft={state.documents.find(d=>d.id===modal.id)} close={()=>setModal({kind:"document",id:modal.id})} saved/>}
  {modal.kind==="expense"&&<ExpenseForm state={state} setState={setState} close={close}/>}
  {modal.kind==="mileage"&&<MileageForm state={state} setState={setState} close={close} prefill={modal.prefill}/>}
  {modal.kind==="job"&&<JobForm state={state} setState={setState} close={close}/>}
  {modal.kind==="jobOverview"&&<><JobCard state={state} job={state.jobs.find(j=>j.id===modal.id)} detailed setModal={setModal}/><H2>Documents</H2>{state.documents.filter(d=>d.jobId===modal.id&&!d.archived).map(d=><Button key={d.id} title={labelType(d.type)+" "+d.number+" · "+money(documentTotals(d,state.settings).total)} kind="soft" onPress={()=>setModal({kind:"document",id:d.id})}/>)}</>}
  {modal.kind==="jobProgress"&&<JobProgressForm state={state} setState={setState} job={state.jobs.find(j=>j.id===modal.id)} close={close}/>}
  {modal.kind==="assistant"&&<AssistantForm state={state} setState={setState} close={close}/>}
  {modal.kind==="brandEdit"&&<BrandEdit state={state} setState={setState} id={modal.id} close={close}/>}
 </ScrollView>}{["document","documentPreview","documentHistory"].includes(modal.kind)&&!state.documents.find(d=>d.id===modal.id)?.draftIncomplete&&<View style={styles.savedSendFooter}><RoundAction action="send" label="Send document" onPress={()=>setModal({kind:"sendDocument",id:modal.id})}/></View>}</View></KeyboardAvoidingView></Modal>;
}
function BrandPicker({state,setState,close}){return <>{state.brands.map(b=><TouchableOpacity accessibilityRole="button" accessibilityLabel={b.displayName} key={b.id} style={styles.pickCard} onPress={()=>{setState(current=>({...current,activeBrandId:b.id}));close()}}><Image source={brandLogo(b)} style={styles.pickLogo} resizeMode="contain"/><View style={{flex:1}}><Text style={styles.cardTitle}>{b.displayName}</Text><Small>{b.division}</Small></View><Text style={styles.chevron}>›</Text></TouchableOpacity>)}</>}

function DocForm({state,setState,type:initialType,close,existing,setModal,closeRef}){
 const raw=existing?.editorDraft||{};
 const [taxIncludeExempt,setTaxIncludeExempt]=useState(false);
 const [type,setType]=useState(Object.prototype.hasOwnProperty.call(raw,"type")?raw.type:(initialType));
 const editingBrandId=existing?.brandId||state.jobs.find(j=>j.id===existing?.jobId)?.brandId||state.activeBrandId;
 const activeJobs=state.jobs.filter(j=>j.brandId===editingBrandId);
 const [jobId,setJobId]=useState(Object.prototype.hasOwnProperty.call(raw,"jobId")?raw.jobId:(existing?.jobId||"")),[title,setTitle]=useState(Object.prototype.hasOwnProperty.call(raw,"title")?raw.title:(existing?.title||"")),[notes,setNotes]=useState(Object.prototype.hasOwnProperty.call(raw,"notes")?raw.notes:(existing?.notes??state.brands.find(b=>b.id===state.activeBrandId)?.defaultMessage??"")),[secondaryEmail,setSecondaryEmail]=useState(Object.prototype.hasOwnProperty.call(raw,"secondaryEmail")?raw.secondaryEmail:((existing?.contacts||[]).find(c=>c.role==="Additional billing")?.email||"")),[contacts,setContacts]=useState(Object.prototype.hasOwnProperty.call(raw,"contacts")?raw.contacts:((existing?.contacts||[]).filter(c=>c.role!=="Additional billing").map(c=>[c.name,c.role,c.email].filter(Boolean).join(" — ")).join("\n")));
 const [items,setItems]=useState(Object.prototype.hasOwnProperty.call(raw,"items")?raw.items:(existing?.items?.map(i=>({...i,qty:String(i.qty),unitPrice:String(i.unitPrice),internalCost:String(i.internalCost||0)}))||[{id:"1",description:"",qty:"1",unit:"ea",unitPrice:"",internalCost:"0",taxCode:"GST",notes:""}]));
 const [details,setDetails]=useState({}),[jobPicker,setJobPicker]=useState(false),[jobQuery,setJobQuery]=useState(""),[previewOpen,setPreviewOpen]=useState(false),[historyOpen,setHistoryOpen]=useState(false),[showTitle,setShowTitle]=useState(raw.showTitle??(!!existing?.title&&existing.title!==labelType(type)));
 const [editorPage,setEditorPage]=useState(""),[lineId,setLineId]=useState(null),[markupPicker,setMarkupPicker]=useState(null),[expensePicker,setExpensePicker]=useState(null);
 const initialPlan=existing?.paymentPlan||[100];
 const presets=[[100],[50,50],[35,35,30],[50,40,10]];
 const [photos,setPhotos]=useState(Object.prototype.hasOwnProperty.call(raw,"photos")?raw.photos:(existing?.photos||[])),[plan,setPlan]=useState(Object.prototype.hasOwnProperty.call(raw,"plan")?raw.plan:(presets.some(p=>JSON.stringify(p)===JSON.stringify(initialPlan))?initialPlan:null)),[customPlan,setCustomPlan]=useState(Object.prototype.hasOwnProperty.call(raw,"customPlan")?raw.customPlan:(initialPlan.join("/"))),[deposit,setDeposit]=useState(Object.prototype.hasOwnProperty.call(raw,"deposit")?raw.deposit:(String(existing?.depositPct??(type==="estimate"?50:0))));
 const [depositMode,setDepositMode]=useState(Object.prototype.hasOwnProperty.call(raw,"depositMode")?raw.depositMode:(false)),[depositDollars,setDepositDollars]=useState(Object.prototype.hasOwnProperty.call(raw,"depositDollars")?raw.depositDollars:("")),[monthly,setMonthly]=useState(Object.prototype.hasOwnProperty.call(raw,"monthly")?raw.monthly:(!!existing?.monthlyPayment)),[monthlyAmount,setMonthlyAmount]=useState(Object.prototype.hasOwnProperty.call(raw,"monthlyAmount")?raw.monthlyAmount:(String(existing?.monthlyPayment?.amount||""))),[firstPayment,setFirstPayment]=useState(Object.prototype.hasOwnProperty.call(raw,"firstPayment")?raw.firstPayment:(existing?.monthlyPayment?.firstDate||""));
 const [paymentTerms,setPaymentTerms]=useState(Object.prototype.hasOwnProperty.call(raw,"paymentTerms")?raw.paymentTerms:(existing?.paymentTerms??"")),[footer,setFooter]=useState(Object.prototype.hasOwnProperty.call(raw,"footer")?raw.footer:(existing?.footer??(existing?"":state.brands.find(b=>b.id===editingBrandId)?.defaultFooter??"Thank you for your business. For questions or payment arrangements, please contact John Forsyth using the contact details above.")));
 const job=state.jobs.find(j=>j.id===jobId);
 const selectedCustomer=state.customers.find(c=>c.id===job?.customerId);
 const [jobName,setJobName]=useState(Object.prototype.hasOwnProperty.call(raw,"jobName")?raw.jobName:(job?.name||"")),[client,setClient]=useState(Object.prototype.hasOwnProperty.call(raw,"client")?raw.client:(existing?.billTo?.name||selectedCustomer?.name||"")),[email,setEmail]=useState(Object.prototype.hasOwnProperty.call(raw,"email")?raw.email:(existing?.billTo?.email||selectedCustomer?.email||"")),[phone,setPhone]=useState(Object.prototype.hasOwnProperty.call(raw,"phone")?raw.phone:(existing?.billTo?.phone||selectedCustomer?.phone||"")),[address,setAddress]=useState(Object.prototype.hasOwnProperty.call(raw,"address")?raw.address:(existing?.billTo?.address||selectedCustomer?.address||"")),[taxInclusive,setTaxInclusive]=useState(Object.prototype.hasOwnProperty.call(raw,"taxInclusive")?raw.taxInclusive:(existing?.taxInclusive||false)),[dueDate,setDueDate]=useState(Object.prototype.hasOwnProperty.call(raw,"dueDate")?raw.dueDate:(existing?.dueDate||"")),[lateFeeEnabled,setLateFeeEnabled]=useState(Object.prototype.hasOwnProperty.call(raw,"lateFeeEnabled")?raw.lateFeeEnabled:(existing?.lateFeeEnabled||false)),[lateFeeRate,setLateFeeRate]=useState(Object.prototype.hasOwnProperty.call(raw,"lateFeeRate")?raw.lateFeeRate:(String(existing?.lateFeeRate??2))),[taxExemptNumber,setTaxExemptNumber]=useState(Object.prototype.hasOwnProperty.call(raw,"taxExemptNumber")?raw.taxExemptNumber:(existing?.taxExemptNumber||""));
 const contactsNow=()=>({name:client,email,phone,address,secondaryEmail,contacts});
 const applyContact=(c,after=()=>{})=>{
  const use=()=>{const next=mergeClientDetails(contactsNow(),c);setClient(next.name);setEmail(next.email);setPhone(next.phone);setAddress(next.address);setSecondaryEmail(next.secondaryEmail);setContacts(next.contacts);after()};
  if(hasContactConflict(contactsNow(),c))Alert.alert("Change client?","Replace the current contact details with this client's saved details?",[{text:"Cancel",style:"cancel"},{text:"Change client",onPress:use}]);else use();
 };
 const importContact=async()=>{try{const c=await Contact.presentPicker();if(!c)return;const [name,emails,phones,addresses]=await Promise.all([c.getFullName(),c.getEmails(),c.getPhones(),c.getAddresses()]);const a=addresses[0];applyContact({name,email:emails[0]?.address||"",phone:phones[0]?.number||"",address:a?[a.street,a.city,a.state||a.region,a.postcode,a.country].filter(Boolean).join(", "):""},()=>{setJobId("");setJobName(jobName)})}catch(e){Alert.alert("Contact import",String(e.message||e))}};
 const update=(id,key,value)=>setItems(current=>current.map(i=>i.id===id?{...i,[key]:value,...(["unitPrice","internalCost"].includes(key)?{markupBase:undefined,markupPct:undefined}:{}),...(i.reimbursementMode&&["unitPrice","internalCost"].includes(key)?{unitPrice:value,internalCost:value}:{})}:i));
 const chooseJob=id=>{if(!id){setJobId("");setJobName("");return}const j=state.jobs.find(x=>x.id===id);const c=state.customers.find(x=>x.id===j?.customerId);if(!j||!c)return;applyContact(savedClientDetails(state,c,editingBrandId),()=>{setJobId(id);setJobName(j.name);if(!existing)setItems(current=>current.map(i=>i.reimbursementMode?i:{...i,taxCode:j.taxProfile||"GST"}))})};
 const paymentInstructions=paymentInstructionsForDocument({...existing,status:existing?.status||"draft"},customerFacingBrand(state.brands.find(b=>b.id===editingBrandId)));
 const draft={...existing,id:existing?.id||"preview",type,number:existing?.type===type?existing.number:nextDocumentNumber(state,type),jobId,brandId:existing?.brandId||state.jobs.find(j=>j.id===existing?.jobId)?.brandId||state.activeBrandId,billTo:{name:client.trim(),email:email.trim(),phone,address},photos,taxInclusive,dueDate,lateFeeEnabled,lateFeeRate:Number(lateFeeRate),paymentInstructions,paymentTerms:paymentTerms||undefined,taxExemptNumber,status:existing?.status||"draft",date:existing?.date||today(),depositPct:Number(deposit),paymentPlan:plan===null?customPlan.split(/[\s,\/]+/).filter(Boolean).map(Number):plan,title:title||labelType(type),notes,footer,contacts:[...(secondaryEmail.trim()?[{name:"",role:"Additional billing",email:secondaryEmail.trim()}]:[]),...contacts.split("\n").filter(x=>x.trim()).map((line,index)=>{const p=line.split(/\s+[—-]\s+/);return {...((existing?.contacts||[]).filter(c=>c.role!=="Additional billing")[index]||{}),name:p[0]||"",role:p.length>2?p[1]:"",email:p.length>1?p[p.length-1]:p[0]?.includes("@")?p[0]:""}})],items:items.map(i=>({...i,qty:Number(i.qty)||0,unitPrice:Number(i.unitPrice)||0,internalCost:Number(i.internalCost)||0})),payments:existing?.payments||[]};
 const baseTotal=documentTotals(draft,state.settings).total;
 if(depositMode&&baseTotal>0&&Number(depositDollars)>0&&Number(depositDollars)<baseTotal){
  const pct=100*Number(depositDollars)/baseTotal;draft.depositPct=pct;draft.paymentPlan=[pct,100-pct];
 }
 if(monthly){draft.depositPct=0;draft.monthlyPayment={amount:Number(monthlyAmount),firstDate:firstPayment};try{draft.paymentPlan=monthlyPlan(baseTotal,monthlyAmount)}catch{draft.paymentPlan=[100]}}else delete draft.monthlyPayment;
 const liveTotals=documentTotals(draft,state.settings);
 const snapshot={type,jobId,title,notes,secondaryEmail,contacts,items,photos,plan,customPlan,deposit,depositMode,depositDollars,monthly,monthlyAmount,firstPayment,paymentTerms,footer,jobName,client,email,phone,address,taxInclusive,dueDate,lateFeeEnabled,lateFeeRate,taxExemptNumber,showTitle};
 const initialSnapshot=useRef(null),closing=useRef(false);
 if(initialSnapshot.current===null)initialSnapshot.current=JSON.parse(JSON.stringify(snapshot));
 const discard=()=>Alert.alert("Discard unsaved changes?",existing?"The previously saved document will remain unchanged.":"This new document will not be saved.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:close}]);
 const closeDraft=()=>{
  Keyboard.dismiss();
  if(closing.current)return;
  if(!draftChanged(initialSnapshot.current,snapshot)&&(!existing||initialSnapshot.current.type===type)){close();return}
  if(existing&&existing.status!=="draft"){Alert.alert("Save changes?", "This document has already been issued.",[{text:"Keep editing",style:"cancel"},{text:"Discard edits",style:"destructive",onPress:close},{text:"Save changes",onPress:()=>save()}]);return}
  closing.current=true;
  const id=existing?.id||String(Date.now())+"-draft";
  setState(current=>saveEditorDraft(current,draft,snapshot,id));close();
 };
 closeRef.current=closeDraft;

 const save=(send=false,openPayments=false)=>{
  if(closing.current)return;
  if(secondaryEmail.trim()&&!/^\S+@\S+\.\S+$/.test(secondaryEmail.trim()))return Alert.alert("Check secondary email");
  if(job&&selectedCustomer&&selectedCustomer.name.trim().toLowerCase()!==client.trim().toLowerCase())return Alert.alert("Check client","Choose a new client / job or restore the selected job’s client.");
  if(!client.trim())return Alert.alert("Choose a client","Enter or select a client before saving.");
  if(existing?.items?.some(old=>old.reimbursementMode==="agency"&&state.expenses.some(e=>e.id===old.expenseId&&e.agencyDisbursement)&&!items.some(i=>i.expenseId===old.expenseId&&i.reimbursementMode==="agency")))return Alert.alert("Client disbursement","The recorded client disbursement cannot be removed without correcting its accounting record.");
  if(!items.length||items.some(i=>!i.description.trim()||!Number.isFinite(Number(i.qty))||Number(i.qty)<=0||!i.unitPrice.trim()||!Number.isFinite(Number(i.unitPrice))||Number(i.unitPrice)<0||!Number.isFinite(Number(i.internalCost))||Number(i.internalCost)<0))return Alert.alert("Check line items","Each line needs a description, positive quantity and a valid price.");
  if(depositMode&&(!Number.isFinite(Number(depositDollars))||Number(depositDollars)<=0||Number(depositDollars)>=baseTotal||round2(Number(depositDollars))!==Number(depositDollars)))return Alert.alert("Check deposit","Enter an exact dollar amount greater than zero and less than the total.");
  if(monthly){try{monthlyAmounts(baseTotal,monthlyAmount);if(!validDate(firstPayment))throw Error("Choose a valid first payment date.")}catch(error){return Alert.alert("Monthly payment plan",error.message)}}
  const paymentPlan=draft.paymentPlan;
  if(!paymentPlan?.length||paymentPlan.some(n=>!Number.isFinite(n)||n<=0)||Math.abs(paymentPlan.reduce((a,b)=>a+b,0)-100)>.001)return Alert.alert("Check payment plan","Percentages must be positive and add up to 100.");
  if(dueDate&&!validDate(dueDate))return Alert.alert("Check due date","Use YYYY-MM-DD.");
  if(!Number.isFinite(Number(lateFeeRate))||Number(lateFeeRate)<0)return Alert.alert("Check late fee rate");
  if(!depositMode&&(!Number.isFinite(Number(deposit))||Number(deposit)<0||Number(deposit)>100))return Alert.alert("Check deposit","Enter a percentage from 0 to 100.");
  if(existing&&liveTotals.total<liveTotals.paid)return Alert.alert("Check total","The invoice total cannot be lower than payments already recorded.");
  const documentId=existing?.id||String(Date.now());
  try{validateReimbursements(state,{...draft,id:documentId},items)}catch(error){return Alert.alert("Check reimbursement",error.message)}
  closing.current=true;
  setState(current=>{
  const customers=[...current.customers],jobs=[...current.jobs];
  let savedCustomer=job?customers.find(c=>c.id===job.customerId):customers.find(c=>c.name.trim().toLowerCase()===client.trim().toLowerCase());
  if(!savedCustomer){savedCustomer={id:String(Date.now())+"c",name:client.trim(),email,phone,address,notes:""};customers.push(savedCustomer)}else if(savedCustomer.name.trim().toLowerCase()===client.trim().toLowerCase()){const updated={...savedCustomer,email:email.trim()||savedCustomer.email,phone:phone||savedCustomer.phone,address:address||savedCustomer.address};customers[customers.findIndex(c=>c.id===savedCustomer.id)]=updated;savedCustomer=updated}
  let savedJob=job;if(!savedJob){savedJob={id:String(Date.now())+"j",customerId:savedCustomer.id,brandId:editingBrandId,name:jobName.trim()||"General work",status:"active",taxProfile:items[0].taxCode==="AGENCY"?"GST":items[0].taxCode,notes:"",site:"",budget:0};jobs.push(savedJob)}
  const billTo={name:client.trim(),email:email.trim(),phone,address};
  const currentDoc=existing&&current.documents.find(d=>d.id===existing.id);
  const document={...draft,id:documentId,number:existing?.type===type?existing.number:nextDocumentNumber(current,type),jobId:savedJob.id,brandId:editingBrandId,paymentPlan,billTo,gstRate:draft.gstRate??current.settings.gstRate,pstRate:draft.pstRate??current.settings.pstRate,payments:currentDoc?.payments||draft.payments,status:currentDoc?.status||draft.status};
  delete document.editorDraft;delete document.draftIncomplete;
  if(document.type==="invoice"&&!["draft","void"].includes(document.status)){const total=documentTotals(document,current.settings);document.status=total.balance<=0?"paid":total.paid>0?"partial":"sent";}
  return {...current,customers,jobs,expenses:classifyAgencyExpenses(current.expenses,document),documents:existing?current.documents.map(d=>d.id===existing.id?document:d):[...current.documents,document]};});if(send)setModal({kind:"sendDocument",id:documentId});else if(openPayments)setModal({kind:"document",id:documentId,paymentOpen:true});else close();
 };
 const pageIndex=historyOpen?2:previewOpen?1:0;
 const changeDocumentPage=index=>{Keyboard.dismiss();setPreviewOpen(index===1);setHistoryOpen(index===2)};
 const documentSwipe=PanResponder.create({onMoveShouldSetPanResponderCapture:(_,g)=>Math.abs(g.dx)>28&&Math.abs(g.dx)>Math.abs(g.dy)*2,onPanResponderRelease:(_,g)=>{if(Math.abs(g.dx)>65)changeDocumentPage(Math.max(0,Math.min(2,pageIndex+(g.dx<0?1:-1))))}});
 const pageTabs=<View style={[styles.segmentBar,{marginBottom:10}]}>{["Edit","Preview","History"].map((label,index)=><TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label+" page"} accessibilityState={{selected:pageIndex===index}} style={[styles.segment,pageIndex===index&&styles.segmentActive]} onPress={()=>changeDocumentPage(index)}><Text style={[styles.segmentText,pageIndex===index&&styles.segmentActiveText]}>{label}</Text></TouchableOpacity>)}</View>;
 if(historyOpen)return <View style={{flex:1}} {...documentSwipe.panHandlers}>{pageTabs}<ScrollView style={{flex:1}}><H2>Activity</H2>{(existing?.sendHistory||[]).length?existing.sendHistory.map((event,i)=><Card key={i}><Text>{event.channel==="email"?"Email":"Text"} · {new Date(event.sentAt).toLocaleString()}</Text><Small>{(event.recipients||[]).join(", ")}</Small></Card>):<Small>No sent messages recorded yet.</Small>}<H2>Payments</H2>{(existing?.payments||[]).map((p,i)=><Row key={i} label={displayDate(p.date)} value={money(p.amount)}/>)}</ScrollView><View style={styles.savedSendFooter}><RoundAction action="send" label="Send document" onPress={()=>save(true)}/></View></View>;
 if(previewOpen)return <View style={{flex:1}} {...documentSwipe.panHandlers}>{pageTabs}<ScrollView style={{flex:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:20}}><DraftPreview state={state} draft={draft} close={()=>setPreviewOpen(false)}/></ScrollView><View style={styles.savedSendFooter}><RoundAction action="send" label="Send document" onPress={()=>save(true)}/></View></View>;
 const openPage=(page,id=null)=>{Keyboard.dismiss();setLineId(id);setEditorPage(page)};
 const addLine=()=>{const blank=items.find(i=>!i.description.trim()&&!i.unitPrice.trim()&&!i.notes&&!i.receiptUri&&!i.expenseId&&!i.reimbursementMode&&i.qty==="1"&&i.unit==="ea"&&Number(i.internalCost)===0);if(blank){openPage("line",blank.id);return}const id=String(Date.now());setItems(current=>[...current,{id,description:"",qty:"1",unit:"ea",unitPrice:"",internalCost:"0",notes:"",taxCode:job?.taxProfile||"GST"}]);openPage("line",id)};
 const section=(label,value,page)=><TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={()=>openPage(page)} style={styles.clientRow}><View style={{flex:1,minWidth:0}}><Text style={styles.clientName}>{label}</Text>{!!value&&<Small>{value}</Small>}</View><Text style={styles.chevron}>›</Text></TouchableOpacity>;
 if(editorPage)return <View style={{flex:1}}><View style={styles.compactHeading}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to invoice editor" onPress={()=>setEditorPage("")} style={styles.backArrow}><Text style={styles.backArrowText}>‹</Text></TouchableOpacity><View style={{flex:1}}><H2>{{client:"Client details",line:"Line item",details:"Document details",payment:"Payment terms",photos:"Photos",notes:"Notes & footer",tax:"Invoice taxes"}[editorPage]}</H2></View>{editorPage!=="line"&&<Button title="Done" small onPress={()=>{Keyboard.dismiss();setEditorPage("")}}/>}</View><ScrollView style={{flex:1}} key={editorPage+":"+lineId} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{paddingBottom:140}}>
 {editorPage==="client"&&<><Card>
 <TouchableOpacity accessibilityRole="button" onPress={()=>setJobPicker(!jobPicker)} style={styles.menuRow}><Text style={styles.menuText}>{job?job.name:"Choose an existing job"}</Text><Text style={styles.chevron}>{jobPicker?"⌃":"⌄"}</Text></TouchableOpacity>
 {jobPicker&&<><Field label="Search jobs" value={jobQuery} onChangeText={setJobQuery}/><Chip text="New client / job" active={!jobId} onPress={()=>{chooseJob("");setJobPicker(false)}}/>{activeJobs.filter(j=>[j.name,state.customers.find(c=>c.id===j.customerId)?.name].join(" ").toLowerCase().includes(jobQuery.toLowerCase())).map(j=><TouchableOpacity key={j.id} onPress={()=>{chooseJob(j.id);setJobPicker(false)}} style={styles.menuRow}><Text style={styles.menuText}>{j.name}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}</>}
 {!job&&<Field label="Job name (optional)" value={jobName} onChangeText={setJobName} placeholder="e.g. Deck repair"/>}
 <Field label="Client" value={client} onChangeText={setClient}/>
 {!job&&!!client.trim()&&state.customers.filter(c=>c.name.toLowerCase().includes(client.trim().toLowerCase())).slice(0,5).map(c=><TouchableOpacity key={c.id} style={styles.menuRow} onPress={()=>applyContact(savedClientDetails(state,c,editingBrandId))}><View style={{flex:1}}><Text style={styles.menuText}>{c.name}</Text>{(c.email||c.phone)&&<Small>{c.email||c.phone}</Small>}</View><Text style={styles.chevron}>›</Text></TouchableOpacity>)}
 <Button title="Import from phone contacts" kind="soft" onPress={importContact}/>
 <View style={{height:10}}/><Field label="Primary email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"/><Field label="Secondary email (optional)" value={secondaryEmail} onChangeText={setSecondaryEmail} keyboardType="email-address" autoCapitalize="none"/><Field label="Client phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad"/><Field label="Client address" value={address} onChangeText={setAddress}/>
 <Field label="Additional billing contacts" value={contacts} multiline placeholder="One email per line" onChangeText={setContacts}/></Card>
 </>}
 {editorPage==="tax"&&<Card><H2>Apply tax to invoice</H2><Small>Choose the tax treatment for all regular items. Existing tax-exempt items and agency disbursements stay unchanged unless you explicitly choose to include exempt items.</Small><View style={styles.wrap}>{[["GST","GST only"],["GST_PST","GST + PST"],["PST","PST only"],["EXEMPT","Tax exempt"]].map(([code,label])=><Chip key={code} text={label} onPress={()=>{setItems(current=>current.map(x=>x.reimbursementMode==="agency"||x.taxCode==="EXEMPT"?x:{...x,taxCode:code}));setEditorPage("")}}/>)}</View><Button title="Include existing exempt items too" kind="soft" small onPress={()=>Alert.alert("Change exempt items?","This will change tax treatment for previously exempt items. Agency disbursements remain unchanged. Choose a tax option on the next screen only if this is correct.",[{text:"Cancel",style:"cancel"},{text:"Continue",onPress:()=>setTaxIncludeExempt(true)}])}/>{taxIncludeExempt&&<View style={styles.wrap}>{[["GST","GST only"],["GST_PST","GST + PST"],["PST","PST only"],["EXEMPT","Tax exempt"]].map(([code,label])=><Chip key={code} text={label} onPress={()=>{setItems(current=>current.map(x=>x.reimbursementMode==="agency"?x:{...x,taxCode:code}));setTaxIncludeExempt(false);setEditorPage("")}}/>)}</View>}</Card>}
 {editorPage==="line"&&<>{items.filter(i=>i.id===lineId).map((i,index)=><Card key={i.id}>
 <Field label="Description" value={i.description} onChangeText={v=>update(i.id,"description",v)}/>
 <View style={styles.two}><View style={{flex:1}}><Field label="Quantity" value={i.qty} keyboardType="decimal-pad" onChangeText={v=>update(i.id,"qty",v)}/></View><View style={{flex:1}}><Field label="Unit" value={i.unit} placeholder="ea, km, hours, days" onChangeText={v=>update(i.id,"unit",v)}/></View></View>
 <Field label="Price per unit" value={i.unitPrice} keyboardType="decimal-pad" onChangeText={v=>update(i.id,"unitPrice",v)}/>
 <Row label="Line total" value={money((Number(i.qty)||0)*(Number(i.unitPrice)||0))} bold/>
 {!i.reimbursementMode&&<View style={styles.wrap}><Chip text="Hourly default" onPress={()=>setItems(items.map(x=>x.id===i.id?{...x,description:x.description||"Contractor Labour",unit:"hours",unitPrice:String(state.settings.labourRate||100),markupBase:undefined,markupPct:undefined}:x))}/><Chip text="Mileage default" onPress={()=>setItems(items.map(x=>x.id===i.id?{...x,description:"Travel",unit:"km",unitPrice:String(state.settings.mileageRate||1),markupBase:undefined,markupPct:undefined}:x))}/></View>}
 <TouchableOpacity accessibilityRole="button" onPress={()=>setDetails(current=>({...current,[i.id]:!current[i.id]}))} style={styles.menuRow}><Text style={styles.menuText}>Cost & line notes</Text><Text style={styles.chevron}>{details[i.id]?"⌃":"⌄"}</Text></TouchableOpacity>
 {details[i.id]&&<><Field label="Internal cost per unit" value={i.internalCost} keyboardType="decimal-pad" onChangeText={v=>update(i.id,"internalCost",v)}/>
 {!i.reimbursementMode&&<><Button title={i.markupPct!=null?`Material markup · ${i.markupPct}%`:"Material markup"} small kind="soft" onPress={()=>setMarkupPicker(markupPicker===i.id?null:i.id)}/>{markupPicker===i.id&&<View style={styles.wrap}>{[5,10,15,20].map(rate=><Chip key={rate} text={rate+"%"} active={i.markupPct===rate} onPress={()=>{try{const next=applyMaterialMarkup(i,rate);setItems(current=>current.map(x=>x.id===i.id?next:x));setMarkupPicker(null)}catch(error){Alert.alert("Material markup",error.message)}}}/>)}</View>}</>}
 </>}<Field label="Line notes (optional)" value={i.notes||""} multiline onChangeText={v=>update(i.id,"notes",v)}/>
 <View style={styles.wrap}>{(i.reimbursementMode==="agency"?["AGENCY"]:["GST","GST_PST","PST","EXEMPT"]).map(t=><Chip key={t} text={t==="GST_PST"?"GST + PST":t==="AGENCY"?"Agency · no tax added":t} active={i.taxCode===t} onPress={()=>update(i.id,"taxCode",t)}/>)}</View>
 <Chip text={i.reimbursementMode?"Reimbursement on":"Reimbursement"} active={!!i.reimbursementMode} onPress={()=>{if(state.expenses.some(e=>e.id===i.expenseId&&e.agencyDisbursement)){Alert.alert("Client disbursement","This expense has been classified as a client disbursement. Correct its accounting classification before changing it.");return}setItems(current=>current.map(x=>x.id===i.id?setReimbursementMode(x,x.reimbursementMode?null:"billable"):x))}}/>
 {i.reimbursementMode&&<><Small>At cost · no markup. Select the correct tax treatment separately.</Small>{type==="invoice"&&<View style={styles.wrap}><Chip text="Billable expense" active={i.reimbursementMode==="billable"} onPress={()=>{if(state.expenses.some(e=>e.id===i.expenseId&&e.agencyDisbursement))return Alert.alert("Client disbursement","Correct the recorded accounting classification first.");setItems(current=>current.map(x=>x.id===i.id?setReimbursementMode(x,"billable"):x))}}/><Chip text="Client disbursement" active={i.reimbursementMode==="agency"} onPress={()=>Alert.alert("Client-owned purchase?", "Use this only when you paid the original supplier as the customer's authorized agent, the customer owns the purchase, you recover the exact receipt amount, and you will not claim an input tax credit. Confirm no additional GST/PST applies to your repayment.",[{text:"Cancel",style:"cancel"},{text:"Confirm",onPress:()=>setItems(current=>current.map(x=>x.id===i.id?setReimbursementMode(x,"agency"):x))}])}/></View>}
 <Button title={i.expenseId?"Change linked expense":"Link existing expense"} kind="soft" small onPress={()=>{if(state.expenses.some(e=>e.id===i.expenseId&&e.agencyDisbursement))return Alert.alert("Client disbursement","The existing expense classification must be corrected before changing this link.");setExpensePicker(expensePicker===i.id?null:i.id)}}/>
 {i.expenseId&&<Small>{state.expenses.find(e=>e.id===i.expenseId)?.vendor||"Linked expense"} · {money(expenseGross(state.expenses.find(e=>e.id===i.expenseId)||{}))}</Small>}
 {expensePicker===i.id&&state.expenses.filter(e=>expenseAvailable(state,e,editingBrandId,existing?.id,type,items,i.id)&&(!e.agencyDisbursement||i.reimbursementMode==="agency")).slice().reverse().map(e=><TouchableOpacity key={e.id} style={styles.menuRow} onPress={()=>{setItems(current=>current.map(x=>x.id===i.id?{...x,expenseId:e.id,receiptUri:undefined,description:x.description||[e.vendor,e.description].filter(Boolean).join(" · "),...(x.reimbursementMode==="agency"?{qty:"1",unit:"ea",unitPrice:String(expenseGross(e)),internalCost:String(expenseGross(e))}:{})}:x));setExpensePicker(null)}}><Text style={[styles.menuText,{flex:1}]}>{e.vendor} · {e.date} · {money(expenseGross(e))}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}
 {!!i.expenseId&&!!state.expenses.find(e=>e.id===i.expenseId)?.receiptUri&&<Button title="Include linked receipt in PDF" small kind="soft" onPress={()=>update(i.id,"receiptUri",state.expenses.find(e=>e.id===i.expenseId).receiptUri)}/>}
 <Button title={i.receiptUri?"Replace receipt photo":"Attach receipt photo"} small kind="soft" onPress={async()=>{try{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:.8});if(!r.canceled)update(i.id,"receiptUri",await keepPhoto(r.assets[0].uri))}catch(error){Alert.alert("Receipt photo",String(error.message||error))}}}/>
 {!!i.receiptUri&&<>{isPhotoAvailable(i.receiptUri)?<Image source={{uri:resolvePhotoUri(i.receiptUri)}} style={{height:160,width:"100%"}} resizeMode="contain"/>:<Small style={{color:C.red}}>Receipt missing — replace it before sending.</Small>}<Small>Receipt included in customer PDF. Review it before sending.</Small><Button title="Remove receipt" small kind="soft" onPress={()=>update(i.id,"receiptUri",undefined)}/></>}
 </>}
 {items.length>1&&<Button title="Remove line" kind="danger" onPress={()=>{setItems(items.filter(x=>x.id!==i.id));setEditorPage("")}}/>}</Card>)}
 </>}
 {editorPage==="details"&&<><Card><Chip text={showTitle?"Hide custom title":"Custom title (optional)"} onPress={()=>setShowTitle(v=>!v)}/>{showTitle&&<Field label="Document title" value={title} placeholder={labelType(type)} onChangeText={setTitle}/>}<Field label="Invoice due date (YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate}/><View style={styles.wrap}><Chip text="Tax added" active={!taxInclusive} onPress={()=>setTaxInclusive(false)}/><Chip text="Tax included in prices" active={taxInclusive} onPress={()=>setTaxInclusive(true)}/></View></Card>
 </>}
 {editorPage==="payment"&&<><Card><View style={styles.wrap}>{presets.map(p=><Chip key={p.join("/")} text={p.join("/")} active={!monthly&&!depositMode&&JSON.stringify(plan)===JSON.stringify(p)} onPress={()=>{setMonthly(false);setDepositMode(false);setPlan(p);setDeposit(String(p.length>1?p[0]:0))}}/>)}<Chip text="Custom %" active={!monthly&&!depositMode&&plan===null} onPress={()=>{setMonthly(false);setDepositMode(false);setCustomPlan((draft.paymentPlan||[100]).join("/"));setPlan(null)}}/><Chip text="Deposit amount" active={depositMode} onPress={()=>{setMonthly(false);setDepositDollars(String(round2(baseTotal*Number(deposit||0)/100)||""));setDepositMode(true)}}/><Chip text="Monthly amount" active={monthly} onPress={()=>{setDepositMode(false);setMonthly(true)}}/></View>
 {monthly?<><Field label="Monthly payment ($)" keyboardType="decimal-pad" value={monthlyAmount} onChangeText={setMonthlyAmount}/><Field label="First payment date (YYYY-MM-DD)" value={firstPayment} onChangeText={setFirstPayment}/></>:depositMode?<Field label="Deposit amount ($)" value={depositDollars} keyboardType="decimal-pad" onChangeText={setDepositDollars}/>:plan===null&&<Field label="Payment percentages" value={customPlan} placeholder="50/40/10" onChangeText={v=>{setCustomPlan(v);const first=Number(v.split(/[\s,\/]+/)[0]);if(Number.isFinite(first))setDeposit(String(first===100?0:first))}}/>}
 {depositMode&&baseTotal>0&&<Row label="Balance after deposit" value={money(Math.max(0,baseTotal-Number(depositDollars||0)))}/>}
 {type==="invoice"&&<><View style={styles.wrap}><Chip text={lateFeeEnabled?"Late fee on":"Late fee off"} active={lateFeeEnabled} onPress={()=>setLateFeeEnabled(!lateFeeEnabled)}/></View>{lateFeeEnabled&&<Field label="Late fee % per 30 days overdue" value={lateFeeRate} keyboardType="decimal-pad" onChangeText={setLateFeeRate}/>}</>}
 <Field label="Tax exemption reference (if applicable)" value={taxExemptNumber} onChangeText={setTaxExemptNumber}/>
 <Small>Payment instructions are managed in More → Business profiles.</Small>
 { !monthly&&!depositMode&&<Field label="Deposit included in schedule (%)" value={deposit} keyboardType="decimal-pad" onChangeText={setDeposit}/>}
 <Field label="Payment terms (optional override)" value={paymentTerms} multiline onChangeText={setPaymentTerms}/>
 </Card></>}
 {editorPage==="photos"&&<><Button title="Attach photo" kind="soft" onPress={async()=>{try{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:.8});if(!r.canceled)setPhotos([...photos,await keepPhoto(r.assets[0].uri)])}catch(e){Alert.alert("Photo",String(e.message||e))}}}/>{photos.map((uri,index)=><View key={uri} style={{marginTop:10}}>{isPhotoAvailable(uri)?<Image source={{uri:resolvePhotoUri(uri)}} style={{height:160,width:"100%"}} resizeMode="contain"/>:<Small style={{color:C.red}}>Photo {index+1} unavailable — replace or remove it.</Small>}<Button title="Replace photo" kind="soft" small onPress={async()=>{try{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:.8});if(!r.canceled){const replacement=await keepPhoto(r.assets[0].uri);setPhotos(current=>current.map((x,n)=>n===index?replacement:x))}}catch(e){Alert.alert("Photo",String(e.message||e))}}}/><Button title="Remove photo" kind="soft" small onPress={()=>setPhotos(photos.filter((_,i)=>i!==index))}/></View>)}
 </>}
 {editorPage==="notes"&&<><Field label="Document notes" value={notes} multiline onChangeText={setNotes}/><Field label="Footer message" value={footer} multiline onChangeText={setFooter}/>
 </>}
 </ScrollView>{editorPage==="line"&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Done editing line item" onPress={()=>{Keyboard.dismiss();setEditorPage("")}} style={{backgroundColor:"#22A06B",borderRadius:12,marginHorizontal:12,marginTop:8,marginBottom:12,paddingVertical:15,alignItems:"center",justifyContent:"center"}}><Text style={{color:"#FFFFFF",fontSize:18,fontWeight:"700"}}>Done</Text></TouchableOpacity>}</View>;
 return <View style={{flex:1}} {...documentSwipe.panHandlers}>{pageTabs}<ScrollView style={{flex:1}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{paddingBottom:10}}>
 <Small>{labelType(type)} {draft.number}</Small>{(!existing||(existing.status==="draft"&&!existing.payments?.length))&&<View style={styles.wrap}><Chip text="Invoice" active={type==="invoice"} onPress={()=>setType("invoice")}/><Chip text="Estimate" active={type==="estimate"} onPress={()=>setType("estimate")}/></View>}
 
 <View style={styles.listPanel}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Client" onPress={()=>openPage("client")} style={styles.clientRow}><View style={{flex:1,minWidth:0}}><Text style={[styles.clientName,{color:"#168BDB"}]}>Client</Text><Small>{client?client+(jobName?" · "+jobName:""):"Choose a client"}</Small></View><Text style={styles.chevron}>›</Text></TouchableOpacity></View>
 <H2>Line items</H2><View style={styles.listPanel}>{items.filter(i=>items.length>1||i.description.trim()||i.unitPrice.trim()).map(i=><TouchableOpacity key={i.id} accessibilityRole="button" onPress={()=>openPage("line",i.id)} style={styles.clientRow}><View style={{flex:1,minWidth:0}}><Text numberOfLines={2} style={styles.clientName}>{i.description||"Untitled item"}</Text><Small>{i.qty} {i.unit} × {money(Number(i.unitPrice)||0)}</Small></View><Text style={styles.listAmount}>{money((Number(i.qty)||0)*(Number(i.unitPrice)||0))}</Text><Text style={styles.chevron}>›</Text></TouchableOpacity>)}<TouchableOpacity accessibilityRole="button" onPress={addLine} style={styles.clientRow}><Text style={{fontSize:15,fontWeight:"600",color:"#168BDB"}}>+ Add item</Text><Text style={styles.chevron}>›</Text></TouchableOpacity></View>
 <Card><Row label="Subtotal" value={money(liveTotals.subtotal)}/><TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit invoice taxes" onPress={()=>openPage("tax")}><Row label="GST  ›" value={money(liveTotals.gst)}/><Row label="PST  ›" value={money(liveTotals.pst)}/><Small>Tap to change taxes for the whole invoice</Small></TouchableOpacity></Card>
 
 <View style={styles.listPanel}>{section("Document details",dueDate?"Due "+displayDate(dueDate):null,"details")}{section("Payment plan & terms",monthly?"Monthly payments":depositMode?"Deposit":plan?plan.join(" / ")+"%":"Custom schedule","payment")}{type==="invoice"&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Payments" style={styles.clientRow} onPress={()=>save(false,true)}><View style={{flex:1}}><Text style={styles.clientName}>Payments</Text><Small>{liveTotals.paid>0?money(liveTotals.paid)+" received":"Record a payment"}</Small></View><Text style={styles.chevron}>›</Text></TouchableOpacity>}{section("Notes & footer",notes?"Notes added":null,"notes")}{section("Photos",photos.length?photos.length+" attached":null,"photos")}</View>

 </ScrollView><View style={styles.editorFooter}><View style={[styles.space,{alignItems:"center"}]}><Small>Total</Small><Text style={styles.rowAmount}>{money(liveTotals.total)}</Text></View><View style={styles.editorActions}>{existing&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Delete document" style={styles.textAction} onPress={()=>Alert.alert(existing.status==="draft"?"Delete draft?":"Archive document?",existing.status==="draft"?"Permanently remove this draft?":"Preserve the issued document and its payment records by archiving it.",[{text:"Cancel",style:"cancel"},{text:existing.status==="draft"?"Delete":"Archive",style:"destructive",onPress:()=>{setState(current=>({...current,documents:current.documents.flatMap(d=>d.id!==existing.id?[d]:d.status==="draft"&&!d.payments?.length?[]:[{...d,archived:true}])}));close()}}])}><Text style={{color:"#B42318",fontWeight:"600"}}>{existing.status==="draft"?"Delete":"Archive"}</Text></TouchableOpacity>}<TouchableOpacity accessibilityRole="button" accessibilityLabel="Save document" onPress={()=>{Keyboard.dismiss();save()}} style={{flex:1,backgroundColor:"#22A06B",minHeight:54,borderRadius:12,alignItems:"center",justifyContent:"center",marginHorizontal:10}}><Text style={{color:"#FFFFFF",fontWeight:"700",fontSize:18}}>Save</Text></TouchableOpacity><RoundAction action="send" label="Send document" onPress={()=>save(true)}/></View></View></View>;
}

function SendDocument({state,setState,d,close}){
 const brand=customerFacingBrand(state.brands.find(b=>b.id===d.brandId)),job=state.jobs.find(j=>j.id===d.jobId),customer=d.billTo||state.customers.find(c=>c.id===job?.customerId)||{};
 const emails=[customer.email,...(d.contacts||[]).map(c=>c.email)].filter(Boolean);
 const [mode,setMode]=useState(""),[address,setAddress]=useState([...new Set(emails)].join(", ")),[phone,setPhone]=useState(customer.phone||""),[subject,setSubject]=useState(documentShareTitle(d,job,brand)),[body,setBody]=useState(brand.defaultSendMessage||("Hi "+(customer.name||"")+",\nPlease find attached "+labelType(d.type).toLowerCase()+" "+d.number+" for "+(job?.name||d.title)+".\nThank you,\nJohn")),[busy,setBusy]=useState(false);
 const send=async()=>{
  if(busy)return;
  if(d.draftIncomplete)return Alert.alert("Finish the draft before sending.");
  if(Platform.OS!=="ios")return Alert.alert("Use PDF / Share","Confirmed native send is currently supported on iPhone only.");
  const recipients=mode==="email"?[...new Set(address.split(/[;,\s]+/).filter(Boolean))]:[phone.trim()];
  if(mode==="email"&&(!brand.email||!recipients.length||recipients.some(e=>!/^\S+@\S+\.\S+$/.test(e))))return Alert.alert("Check emails","Enter valid recipients and configure this business email in its profile.");
  if(mode==="text"&&!phone.trim())return Alert.alert("Enter a phone number");
  setBusy(true);
  try{
   if(mode==="email"&&!await MailComposer.isAvailableAsync())throw Error("Set up Apple Mail on this iPhone or use PDF / Share.");
   if(mode==="text"&&!await SMS.isAvailableAsync())throw Error("Messages is unavailable. Use PDF / Share.");
   const file=await namedDocumentFile(state,d);
   const result=mode==="email"?await MailComposer.composeAsync({recipients,subject,body,attachments:[file.uri],preferredSendingEmailAddress:brand.email}):await SMS.sendSMSAsync(recipients,body,{attachments:{uri:file.uri,mimeType:"application/pdf",filename:file.name}});
   if((result.status||result.result)==="sent"){
    const sentAt=new Date().toISOString(),event={channel:mode,recipients,sentAt,subject:mode==="email"?subject:undefined,requestedSender:mode==="email"?brand.email:undefined};
    setState(current=>({...current,documents:current.documents.map(x=>x.id===d.id?{...x,paymentInstructions:paymentInstructionsForDocument(x,brand),status:x.status==="draft"?"sent":x.status,sentAt,sendHistory:[...(x.sendHistory||[]),event]}:x)}));
    close();
   }else if(!["cancelled","saved"].includes(result.status||result.result))Alert.alert("Send not confirmed","The document has not been marked sent.");
  }catch(error){Alert.alert("Could not send",String(error.message||error))}finally{setBusy(false)}
 };
 return <><H2>{labelType(d.type)} {d.number}</H2><Small>{brand.displayName} · {customer.name}</Small><View style={styles.wrap}><Chip text="Text" active={mode==="text"} onPress={()=>setMode("text")}/><Chip text="Email" active={mode==="email"} onPress={()=>setMode("email")}/></View>
 {mode==="text"&&<Field label="Phone number" value={phone} keyboardType="phone-pad" onChangeText={setPhone}/>}
 {mode==="email"&&<><Small>Required sender: {brand.email||"Not configured"}. Apple Mail will prefer this account when configured on the iPhone. Check the From address before sending; Mail can otherwise use its default account.</Small><Field label="To (separate emails with commas)" value={address} onChangeText={setAddress} keyboardType="email-address" autoCapitalize="none"/><Field label="Subject" value={subject} onChangeText={setSubject}/></>}
 {!!mode&&<><Field label="Message" value={body} onChangeText={setBody} multiline/><Small>PDF attached automatically. Confirm the recipient and sender before sending.</Small><Button title={mode==="email"?"Open email composer":"Open Messages"} onPress={send} disabled={busy}/></>}<Button title="Back to document" kind="soft" onPress={close}/></>;
}
function DocumentHistory({d,links,close}){
 const history=d.sendHistory||[],rows=links.rows.filter(l=>l.document_id===d.id);
 return <><H2>Activity</H2>{history.length?history.map((event,i)=><Card key={i}><Text>{event.channel==="email"?"Email":"Text"} · {new Date(event.sentAt).toLocaleString()}</Text><Small>Prepared recipients: {event.recipients.join(", ")}</Small>{!!event.requestedSender&&<Small>Requested sender: {event.requestedSender} (actual From not verified)</Small>}</Card>):<Small>No sent messages recorded yet.</Small>}<H2>Invoice link</H2>{rows.length?rows.map((link,i)=><Small key={i}>{link.first_opened_at?"Link accessed · "+openedDateTime(link):"Not accessed yet"}</Small>):<Small>No invoice link shared yet.</Small>}<Small>Link access can include automated previews. A recipient view is not confirmed.</Small><Button title="Back to document" kind="soft" onPress={close}/></>;
}

function DraftPreview({state,draft,close,saved=false}){
 const brand=customerFacingBrand(state.brands.find(b=>b.id===draft.brandId),{forDocument:true}),t=documentTotals(draft,state.settings);
 const job=state.jobs.find(j=>j.id===draft.jobId),customer=draft.billTo||state.customers.find(c=>c.id===job?.customerId)||{};
 const payment=paymentPresentation(draft,t,brand);
 const [busy,setBusy]=useState(false),[pdfUri,setPdfUri]=useState(""),[pdfError,setPdfError]=useState("");
 const {height}=useWindowDimensions();
 useEffect(()=>{if(Platform.OS!=="ios")return;let active=true;namedDocumentFile(state,draft).then(file=>{if(active)setPdfUri(file.uri)}).catch(error=>{if(active)setPdfError(String(error.message||error))});return()=>{active=false}},[]);
 const perform=async action=>{setBusy(true);try{await action(state,draft)}catch(error){Alert.alert("PDF",String(error.message||error))}finally{setBusy(false)}};
 return <>
  <Button title={saved?"Back to document":"Back to editor"} kind="soft" onPress={close}/>{!saved&&<Button title="Print preview" kind="soft" disabled={busy} onPress={()=>perform(printDocument)}/>}
  {saved&&<View style={[styles.two,{marginTop:10}]}><View style={{flex:1}}><Button title="PDF / Share" disabled={busy} onPress={()=>perform(shareDocument)}/></View><View style={{flex:1}}><Button title="Print preview" kind="soft" disabled={busy} onPress={()=>perform(printDocument)}/></View></View>}
  {!!pdfError&&<Card><Small style={{color:C.red}}>PDF preview unavailable: {pdfError}</Small><Small>The document details below are preserved. Fix missing attachments before sharing or printing.</Small></Card>}
  {Platform.OS==="ios"&&!pdfError?<View style={{height:Math.max(360,height-230),marginTop:12,backgroundColor:"#fff"}}>{pdfUri?<WebView source={{uri:pdfUri}} allowingReadAccessToURL={pdfUri} originWhitelist={["file://*","about:blank"]} onShouldStartLoadWithRequest={r=>r.url===pdfUri||r.url==="about:blank"} onError={()=>setPdfError("PDF viewer unavailable")} style={{flex:1}}/>:<Small>Preparing printable PDF…</Small>}</View>:<Card style={{marginTop:14,padding:18}}>
   <Image source={brandLogo(brand)} style={styles.previewLogo} resizeMode="contain"/>
   <Text style={styles.cardTitle}>{brand.displayName}</Text>
   {[brand.address,brand.email,brand.phone,brand.website,brand.gstNumber?"GST #: "+brand.gstNumber:"",brand.pstNumber?"PST: "+brand.pstNumber:""].filter(Boolean).map((line,index)=><Small key={index}>{line}</Small>)}
   <H1>{labelType(draft.type)}</H1><Small>{draft.number} · {draft.date}{draft.dueDate?" · "+payment.dueDateLabel+" "+draft.dueDate:""}</Small>
   <H2>Bill to</H2><Text style={styles.cardTitle}>{customer.name||"Client not entered"}</Text>{[customer.email,customer.phone,customer.address].filter(Boolean).map((line,index)=><Small key={index}>{line}</Small>)}{(draft.contacts||[]).map((contact,index)=><Small key={index}>{[contact.name,contact.role,contact.email].filter(Boolean).join(" · ")}</Small>)}
   <H2>{draft.title||"Items"}</H2>
   {!!draft.notes&&<Small>{draft.notes}</Small>}
   {(draft.items||[]).map((item,index)=><View key={item.id||index} style={styles.previewLine}><View style={{flex:1,minWidth:0}}><Text style={styles.cardTitle}>{item.description||"Item"}</Text><Small>{item.qty} {item.unit} × {money(item.unitPrice)} · {item.taxCode||"EXEMPT"}</Small>{!!item.notes&&<Small>{item.notes}</Small>}</View><Text style={styles.rowAmount}>{money(item.qty*item.unitPrice)}</Text></View>)}
   <Row label="Subtotal" value={money(t.subtotal)}/><Row label="GST" value={money(t.gst)}/><Row label="PST" value={money(t.pst)}/><Row label="Total" value={money(t.total)} bold/>
   {draft.type==="invoice"&&(t.paid>0||t.lateFee>0)&&<><Row label="Paid" value={money(t.paid)}/>{t.lateFee>0&&<Row label="Late fee" value={money(t.lateFee)}/>}<Row label="Balance remaining" value={money(t.balance)} bold/>{t.paid>0&&payment.multiple&&t.dueNow>0&&<Row label="Next payment remaining" value={money(t.dueNow)}/>}</>}
   {!!draft.taxExemptNumber&&<Small>Tax exemption reference: {draft.taxExemptNumber}</Small>}
   {!!payment.rows.length&&<><H2>Payment schedule</H2>{payment.rows.map((stage,index)=><Row key={index} label={stage.label} value={money(stage.amount)}/>)}</>}
   {!!payment.separateDeposit&&<Row label="Separate deposit requested" value={money(payment.separateDeposit)}/>}
   {!!payment.terms&&<Small style={{marginTop:10}}>{payment.terms}</Small>}
   {!!payment.instructions&&<><H2>Payment instructions</H2><Small>{payment.instructions}</Small></>}{!!draft.footer&&<Small style={{marginTop:15}}>{draft.footer}</Small>}
   {(draft.photos||[]).map((uri,index)=>isPhotoAvailable(uri)?<Image key={index} source={{uri:resolvePhotoUri(uri)}} style={{width:"100%",height:180,marginTop:12}} resizeMode="contain"/>:<Small key={index}>Photo {index+1} missing.</Small>)}
  </Card>}
 </>;
}

function ExpenseForm({state,setState,close}){
 const [vendor,setVendor]=useState(""),[description,setDescription]=useState(""),[jobId,setJobId]=useState(""),[cat,setCat]=useState(""),[amount,setAmount]=useState(""),[inclusive,setInclusive]=useState(true),[tax,setTax]=useState({gst:false,pst:false}),[receipt,setReceipt]=useState(null);
 const [chooseCategory,setChooseCategory]=useState(false),[chooseJob,setChooseJob]=useState(false),[manual,setManual]=useState(false),[actualGst,setActualGst]=useState(""),[actualPst,setActualPst]=useState(""),[savedNotice,setSavedNotice]=useState("");
 const categoryChosen=useRef(false),taxChosen=useRef(false),saving=useRef(false);
 const rates={gstRate:state.settings.gstRate??.05,pstRate:state.settings.pstRate??.07};
 useEffect(()=>{saving.current=false},[amount]);
 const changeCategory=value=>{setCat(value);setChooseCategory(false);setTax(suggestedExpenseTaxes(value));taxChosen.current=false;setManual(false);setActualGst("");setActualPst("")};
 const changeVendor=value=>{setVendor(value);setSavedNotice("");if(!categoryChosen.current){const suggested=suggestCategory(value);setCat(suggested);if(!taxChosen.current&&!manual)setTax(suggestedExpenseTaxes(suggested))}};
 const toggleTax=key=>{taxChosen.current=true;setManual(false);setTax(t=>({...t,[key]:!t[key]}))};
 const calc=()=>expenseAmounts({amount,inclusive,gstEnabled:tax.gst,pstEnabled:tax.pst,...rates,...(manual?{actualGst,actualPst}:{})});
 let breakdown=null;try{breakdown=calc()}catch{}
 const pick=async()=>{try{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:.8});if(!r.canceled)setReceipt(await keepPhoto(r.assets[0].uri))}catch(error){Alert.alert("Receipt photo",String(error.message||error))}};
 const save=(another=false)=>{
  if(saving.current)return;
  if(!vendor.trim()||!cat)return Alert.alert("Check expense","Enter a vendor and choose a category.");
  let values;try{values=calc()}catch(error){return Alert.alert("Check expense",error.message)}
  saving.current=true;
  const expense={id:String(Date.now())+"-"+Math.random().toString(36).slice(2,8),date:today(),brandId:state.activeBrandId,vendor:vendor.trim(),description:description.trim(),jobId,category:cat,netAmount:values.netAmount,gst:values.gst,pst:values.pst,receiptUri:receipt,businessUse:true};
  setState(current=>({...current,expenses:[...current.expenses,expense]}));
  if(!another){close();return}
  setSavedNotice("Expense saved · Add another");
  setVendor("");setDescription("");setCat("");setAmount("");setInclusive(true);setTax({gst:false,pst:false});setManual(false);setActualGst("");setActualPst("");setReceipt(null);setChooseCategory(false);setChooseJob(false);categoryChosen.current=false;taxChosen.current=false;
 };
 return <>
 {!!savedNotice&&<Small style={{color:C.green,marginBottom:8}}>{savedNotice}</Small>}
 <Field label="Vendor" value={vendor} onChangeText={changeVendor} placeholder="Supplier name"/>
 <Field label="Description (optional)" value={description} onChangeText={setDescription} placeholder="What did you buy?"/>
 <Text style={s.label}>Job</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose job" onPress={()=>setChooseJob(v=>!v)} style={styles.menuRow}><Text style={styles.menuText}>{state.jobs.find(j=>j.id===jobId)?.name||"General business"}</Text><Text style={styles.chevron}>{chooseJob?"⌃":"⌄"}</Text></TouchableOpacity>
 {chooseJob&&<View style={styles.wrap}><Chip text="General" active={!jobId} onPress={()=>{setJobId("");setChooseJob(false)}}/>{state.jobs.filter(j=>j.brandId===state.activeBrandId).map(j=><Chip key={j.id} text={j.name} active={jobId===j.id} onPress={()=>{setJobId(j.id);setChooseJob(false)}}/>)}</View>}
 <Text style={[s.label,{marginTop:12}]}>Category</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose category" onPress={()=>setChooseCategory(v=>!v)} style={styles.menuRow}><Text style={styles.menuText}>{cat||"Choose category"}</Text><Text style={styles.chevron}>{chooseCategory?"⌃":"⌄"}</Text></TouchableOpacity>
 {chooseCategory&&<View style={styles.wrap}>{EXPENSE_CATEGORIES.map(x=><Chip key={x} text={x} active={cat===x} onPress={()=>{categoryChosen.current=true;changeCategory(x)}}/>)}</View>}
 <View style={{height:14}}/><Field label={inclusive?"Total paid (including tax)":"Amount before tax"} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00"/>
 <View style={styles.wrap}><Chip text="Tax included" active={inclusive} onPress={()=>setInclusive(true)}/><Chip text="Tax added" active={!inclusive} onPress={()=>setInclusive(false)}/></View>
 <View style={styles.wrap}><Chip text={(tax.gst?"✓ ":"")+"GST ("+Number((rates.gstRate*100).toFixed(2))+"%)"} active={tax.gst} onPress={()=>toggleTax("gst")}/><Chip text={(tax.pst?"✓ ":"")+"PST ("+Number((rates.pstRate*100).toFixed(2))+"%)"} active={tax.pst} onPress={()=>toggleTax("pst")}/></View>
 <Small>Match the taxes shown on your receipt.</Small>
 {breakdown&&<Card style={{marginTop:10,padding:12}}><Small>Net {money(breakdown.netAmount)} · GST {money(breakdown.gst)} · PST {money(breakdown.pst)}</Small><Row label="Total paid" value={money(breakdown.total)} bold/></Card>}
 <TouchableOpacity accessibilityRole="button" onPress={()=>{if(!manual){setActualGst(String(breakdown?.gst??0));setActualPst(String(breakdown?.pst??0))}setManual(v=>!v)}} style={styles.menuRow}><Text style={styles.menuText}>{manual?"Use automatic taxes":"Adjust tax to match receipt (optional)"}</Text><Text style={styles.chevron}>{manual?"⌃":"⌄"}</Text></TouchableOpacity>
 {manual&&<View style={styles.two}><View style={{flex:1}}><Field label="Actual GST paid" value={actualGst} onChangeText={setActualGst} keyboardType="decimal-pad"/></View><View style={{flex:1}}><Field label="Actual PST paid" value={actualPst} onChangeText={setActualPst} keyboardType="decimal-pad"/></View></View>}
 <View style={{height:10}}/><Button title={receipt?"Receipt attached · replace":"Attach receipt photo"} kind="soft" onPress={pick}/><View style={{height:10}}/><Button title="Save expense" onPress={()=>save(false)}/><View style={{height:8}}/><Button title="Save & add another" kind="soft" onPress={()=>save(true)}/>
 </>;
}
function MileageForm({state,setState,close,prefill}){
 const [km,setKm]=useState(prefill?String(prefill):""),[jobId,setJobId]=useState(""),[purpose,setPurpose]=useState("Job travel");
 const save=()=>{if(!Number.isFinite(Number(km))||Number(km)<=0)return Alert.alert("Enter positive kilometres");setState(current=>({...current,mileage:[...current.mileage,{id:String(Date.now()),date:today(),brandId:state.activeBrandId,km:Number(km),jobId,purpose:purpose.trim()||"Job travel"}]}));close()};
 return <><Field label="Kilometres" value={km} onChangeText={setKm} keyboardType="decimal-pad"/><Field label="Purpose" value={purpose} onChangeText={setPurpose}/><Text style={s.label}>Job</Text><View style={styles.wrap}><Chip text="General business" active={!jobId} onPress={()=>setJobId("")}/>{scopedRecords(state).jobs.map(j=><Chip key={j.id} text={j.name} active={jobId===j.id} onPress={()=>setJobId(j.id)}/>)}</View><Button title="Save trip" onPress={save}/></>;
}
function JobForm({state,setState,close}){
 const [email,setEmail]=useState(""),[phone,setPhone]=useState(""),[address,setAddress]=useState(""),[sourceContactId,setSourceContactId]=useState(null);
 const importContact=async()=>{try{const c=await Contact.presentPicker();if(!c)return;const [name,emails,phones,addresses]=await Promise.all([c.getFullName(),c.getEmails(),c.getPhones(),c.getAddresses()]);setCustomer(name);setEmail(emails[0]?.address||"");setPhone(phones[0]?.number||"");const a=addresses[0];setAddress(a?[a.street,a.city,a.state||a.region,a.postcode,a.country].filter(Boolean).join(", "):"");setSourceContactId(c.id)}catch(error){Alert.alert("Contact import unavailable",String(error.message||error))}};
 const [name,setName]=useState(""),[customer,setCustomer]=useState(""),[brandId,setBrandId]=useState(state.activeBrandId),[taxProfile,setTaxProfile]=useState("GST");
 const save=()=>{if(!name.trim()||!customer.trim())return Alert.alert("Enter a job and customer");const cid=String(Date.now())+"c",jid=String(Date.now())+"j";setState(current=>({...current,customers:[...current.customers,{id:cid,name:customer.trim(),email,phone,address,sourceContactId,notes:""}],jobs:[...current.jobs,{id:jid,customerId:cid,brandId,name:name.trim(),status:"active",taxProfile,site:"",notes:"",budget:0,startDate:today()}]}));close()};
 return <><Field label="Job name" value={name} onChangeText={setName} placeholder="e.g. Smith deck"/><Button title="Import from phone contacts" kind="soft" onPress={importContact}/><Field label="Customer" value={customer} onChangeText={setCustomer}/><Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"/><Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad"/><Field label="Address" value={address} onChangeText={setAddress} multiline/><Text style={s.label}>Business</Text><View style={styles.wrap}>{state.brands.map(b=><Chip key={b.id} text={b.displayName} active={brandId===b.id} onPress={()=>setBrandId(b.id)}/>)}</View><Text style={s.label}>Tax profile</Text><View style={styles.wrap}>{["GST","GST_PST","EXEMPT"].map(x=><Chip key={x} text={x==="GST_PST"?"GST + PST":x} active={taxProfile===x} onPress={()=>setTaxProfile(x)}/>)}</View><Button title="Create job" onPress={save}/></>;
}
function JobProgressForm({state,setState,job,close}){
 const [fields,setFields]=useState({status:job?.status||"active",nextAction:job?.nextAction||"",nextActionDate:job?.nextActionDate||"",scheduledDate:job?.scheduledDate||""});
 const edit=(key,value)=>setFields(current=>({...current,[key]:value}));
 if(!job)return <Small>Job not found.</Small>;
 const save=()=>{try{validateJobProgress(job,fields);setState(current=>updateJobProgress(current,job.id,fields));close()}catch(error){Alert.alert("Check job details",String(error.message||error))}};
 return <><H2>{job.name}</H2><Small>{state.brands.find(b=>b.id===job.brandId)?.displayName}</Small><Text style={s.label}>Stage</Text><View style={styles.wrap}>{JOB_STAGES.map(([key,label])=><Chip key={key} text={label} active={fields.status===key} onPress={()=>edit("status",key)}/>)}</View><Field label="Next action" value={fields.nextAction} onChangeText={v=>edit("nextAction",v)} placeholder="e.g. Confirm purchase order" multiline/><Field label="Follow-up date (YYYY-MM-DD)" value={fields.nextActionDate} onChangeText={v=>edit("nextActionDate",v)}/><Field label="Scheduled job date (YYYY-MM-DD)" value={fields.scheduledDate} onChangeText={v=>edit("scheduledDate",v)}/><Button title="Save job progress" onPress={save}/></>;
}
function AssistantForm({state,setState,close}){
 const [cmd,setCmd]=useState(""),[preview,setPreview]=useState(null);
 const parse=()=>{
  const lc=cmd.toLowerCase();
  const matches=scopedRecords(state).jobs.filter(j=>[j.name,state.customers.find(c=>c.id===j.customerId)?.name].some(value=>value?.trim()&&lc.includes(value.toLowerCase().split("—")[0].trim())));
  const job=matches.length===1?matches[0]:null;
  const amt=(cmd.match(/\$?\s*([\d,]+(?:\.\d{1,2})?)/)||[])[1];
  if(lc.includes("invoice")&&job&&amt){setPreview({kind:"invoice",job,amount:Number(amt.replace(/,/g,""))});return}
  setPreview({kind:"note",text:"The local parser only handles a few safe actions. The production ChatGPT connection will use secured app actions and still require your review before anything is sent."});
 };
 const apply=()=>{if(preview?.kind!=="invoice")return;const n=state.documents.filter(d=>d.type==="invoice").length+1;const d={id:String(Date.now()),type:"invoice",number:`${state.settings.invoicePrefix}-${String(n).padStart(4,"0")}`,jobId:preview.job.id,brandId:preview.job.brandId,status:"draft",date:today(),title:"Progress invoice",notes:"Prepared from assistant command. Review before sending.",depositPct:0,items:[{id:"1",description:"Progress billing",qty:1,unit:"ea",unitPrice:preview.amount,internalCost:0,taxCode:preview.job.taxProfile==="EXEMPT"?"EXEMPT":"GST"}],payments:[]};setState(current=>({...current,documents:[...current.documents,{...d,number:nextDocumentNumber(current,"invoice")}]}));close()};
 return <><Field label="Tell the app what you need" multiline value={cmd} onChangeText={setCmd} placeholder='Example: "Make a customer an invoice for $500"'/><Button title="Prepare" kind="soft" onPress={parse}/>{preview&&<Card style={{marginTop:12}}>{preview.kind==="invoice"?<><Text style={styles.cardTitle}>Draft invoice</Text><Small>{preview.job.name}</Small><Text style={styles.bigMoney}>{money(preview.amount)}</Text><Small>Nothing is sent automatically.</Small><View style={{height:10}}/><Button title="Create draft for review" onPress={apply}/></>:<Small>{preview.text}</Small>}</Card>}</>;
}
function CustomerForm({state,setState,id,close}){
 const original=state.customers.find(c=>c.id===id)||{id:String(Date.now())+"c",name:"",email:"",phone:"",address:"",notes:""};
 const [customer,setCustomer]=useState({...original});
 const pick=async()=>{try{const c=await Contact.presentPicker();if(!c)return;const [name,emails,phones,addresses]=await Promise.all([c.getFullName(),c.getEmails(),c.getPhones(),c.getAddresses()]);const a=addresses[0];setCustomer({...customer,name,email:emails[0]?.address||"",phone:phones[0]?.number||"",address:a?[a.street,a.city,a.state||a.region,a.postcode,a.country].filter(Boolean).join(", "):"",sourceContactId:c.id})}catch(e){Alert.alert("Contact import",String(e.message||e))}};
 const save=()=>{if(!customer.name.trim())return Alert.alert("Enter a client name");setState(current=>({...current,customers:id?current.customers.map(c=>c.id===id?customer:c):[...current.customers,customer]}));close()};
 return <><Button title="Import from phone contacts" kind="soft" onPress={pick}/>{[["name","Name"],["email","Primary email"],["phone","Phone"],["address","Address"],["notes","Notes"]].map(([key,label])=><Field key={key} label={label} value={customer[key]||""} onChangeText={v=>setCustomer({...customer,[key]:v})} autoCapitalize={key==="email"?"none":"sentences"} keyboardType={key==="email"?"email-address":key==="phone"?"phone-pad":"default"}/>)}<Button title="Save client" onPress={save}/></>;
}

function BrandEdit({state,setState,id,close}){
 const orig=customerFacingBrand(state.brands.find(b=>b.id===id)),[b,setB]=useState({...orig});
 const pickLogo=async()=>{const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],quality:1});if(!r.canceled)setB({...b,logoUri:await keepPhoto(r.assets[0].uri)})};
 const save=()=>{setState(current=>({...current,brands:current.brands.map(x=>x.id===id?b:x)}));close()};
 return <><Field label="Customer-facing name" value={b.displayName} onChangeText={v=>setB({...b,displayName:v})}/><Field label="Legal name" value={b.legalName} onChangeText={v=>setB({...b,legalName:v})}/><Field label="Email" value={b.email} onChangeText={v=>setB({...b,email:v})}/><Field label="Phone" value={b.phone} onChangeText={v=>setB({...b,phone:v})}/><Field label="Business mailing address" value={b.address||""} multiline onChangeText={v=>setB({...b,address:v})}/><Field label="Website" value={b.website} onChangeText={v=>setB({...b,website:v})}/><Field label="GST number" value={b.gstNumber} onChangeText={v=>setB({...b,gstNumber:v})}/><Field label="PST registration" value={b.pstNumber} onChangeText={v=>setB({...b,pstNumber:v})}/><Field label="Default email / text message" value={b.defaultSendMessage||""} multiline onChangeText={v=>setB({...b,defaultSendMessage:v})}/><Field label="Default invoice footer" value={b.defaultFooter??"Thank you for your business. For questions or payment arrangements, please contact John Forsyth using the contact details above."} multiline onChangeText={v=>setB({...b,defaultFooter:v})}/><Field label="Default warranty / message" value={b.defaultMessage||""} multiline onChangeText={v=>setB({...b,defaultMessage:v})}/><Field label="Payment terms" multiline value={b.defaultPaymentTerms} onChangeText={v=>setB({...b,defaultPaymentTerms:v})}/><Field label="Default payment instructions" multiline value={b.defaultPaymentInstructions||managedPaymentInstructions(b)} onChangeText={v=>setB({...b,defaultPaymentInstructions:v})}/><Button title={b.logoUri?"Change exact logo":"Choose exact logo file"} kind="soft" onPress={pickLogo}/><View style={{height:10}}/><Button title="Save business profile" onPress={save}/></>;
}

const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg},center:{flex:1,alignItems:"center",justifyContent:"center"},
 startPage:{flex:1,justifyContent:"center",padding:24},startTitle:{fontSize:28,fontWeight:"600",color:C.ink,marginBottom:8},
 header:{backgroundColor:"#fff",borderBottomWidth:1,borderBottomColor:C.line,paddingHorizontal:12,paddingVertical:3,flexDirection:"row",alignItems:"center",gap:6},
 companyButton:{flex:1,minWidth:0,flexDirection:"row",alignItems:"center",gap:8,minHeight:44},headerLogo:{height:30,width:30,borderRadius:5},brandName:{fontSize:14,fontWeight:"600",color:C.ink},brandTag:{fontSize:11,color:C.muted},
 chevron:{fontSize:20,color:C.muted,fontWeight:"500"},backArrow:{width:44,height:44,alignItems:"center",justifyContent:"center"},backArrowText:{fontSize:30,color:C.accent,lineHeight:34},closeControl:{minHeight:44,minWidth:44,alignItems:"center",justifyContent:"center"},compactHeading:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:14},listPanel:{backgroundColor:C.card,borderColor:"#E5E8ED",borderWidth:1,borderRadius:16,overflow:"hidden",marginBottom:14},clientRow:{paddingHorizontal:17,paddingVertical:14,minHeight:60,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},clientName:{fontSize:17,fontWeight:"700",color:C.ink,flexShrink:1},disclosure:{backgroundColor:C.card,borderWidth:1,borderColor:C.line,borderRadius:9,marginBottom:8},disclosureHeader:{minHeight:46,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,paddingHorizontal:10,paddingVertical:8},
 owedCard:{marginTop:8,marginBottom:10,padding:12,borderRadius:10,backgroundColor:C.accent},owedLabel:{color:"#E0E7EF",fontSize:13,fontWeight:"600"},owedAmount:{color:"#fff",fontSize:28,fontWeight:"700",marginVertical:4},owedLink:{color:"#E7EDF5",fontSize:14,fontWeight:"700",paddingTop:7},
 quickActions:{flexDirection:"row",gap:8,marginBottom:10},primaryHomeAction:{flex:1,backgroundColor:C.accent,borderRadius:8,padding:8,minHeight:44,alignItems:"center",justifyContent:"center"},secondaryHomeAction:{flex:1,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:C.line,borderRadius:8,padding:8,minHeight:44,alignItems:"center",justifyContent:"center"},homeActionText:{color:"#fff",fontSize:14,fontWeight:"600",textAlign:"center"},homeSecondaryText:{color:C.accent,fontSize:14,fontWeight:"600",textAlign:"center"},
 menuRow:{minHeight:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:8,gap:12,borderBottomWidth:1,borderBottomColor:C.line},menuText:{fontSize:15,fontWeight:"600",color:C.ink,flex:1},
 salesToolbar:{backgroundColor:C.bg,paddingHorizontal:12,paddingTop:4,paddingBottom:4,borderBottomColor:C.line,borderBottomWidth:1},salesHeading:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:6},toolButton:{width:44,height:44,justifyContent:"center",alignItems:"center",borderRadius:7,backgroundColor:C.card},toolSelected:{borderWidth:1,borderColor:C.ink},toolText:{fontWeight:"700",fontSize:12,color:C.ink},segmentBar:{flexDirection:"row",gap:4,padding:2,borderRadius:8,backgroundColor:C.card},segment:{flex:1,paddingVertical:7,minHeight:44,minWidth:0,alignItems:"center",justifyContent:"center",borderRadius:6},segmentActive:{backgroundColor:C.soft},segmentText:{fontWeight:"600",fontSize:13,color:C.muted},segmentActiveText:{color:C.accent},salesContent:{paddingHorizontal:0,paddingTop:0,paddingBottom:76},yearGroup:{backgroundColor:C.card,overflow:"hidden",marginBottom:5},yearHeader:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:13,paddingVertical:6,backgroundColor:"#F2F4F7"},yearText:{fontSize:14,fontWeight:"600",color:C.muted},yearAmount:{fontSize:15,fontWeight:"600",color:C.ink},documentRow:{minHeight:54,paddingHorizontal:13,paddingVertical:8,gap:8,flexDirection:"row",alignItems:"center",borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},listClient:{fontSize:15,fontWeight:"600",color:C.ink},listNumber:{fontSize:12,color:C.muted,marginTop:2},listAmount:{fontSize:15,fontWeight:"600",color:C.ink},listStatus:{fontSize:12,color:C.muted,fontWeight:"500",textAlign:"right",marginTop:2},paidStatus:{color:"#187049"},partStatus:{color:"#8C621B"},draftStatus:{color:"#6C757B"},roundAction:{width:48,height:48,borderRadius:24,backgroundColor:C.accent,alignItems:"center",justifyContent:"center",shadowColor:C.ink,shadowOpacity:.16,shadowOffset:{width:0,height:2},shadowRadius:5,elevation:3},createFloating:{position:"absolute",bottom:14,right:16},plusIcon:{width:24,height:24,alignItems:"center",justifyContent:"center"},plusHorizontal:{position:"absolute",width:22,height:2,backgroundColor:"#fff",borderRadius:1},plusVertical:{position:"absolute",width:2,height:22,backgroundColor:"#fff",borderRadius:1},sendIcon:{color:"#fff",fontSize:24,lineHeight:28,fontWeight:"500"},savedSendFooter:{alignItems:"flex-end",paddingTop:8,paddingBottom:6,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,backgroundColor:C.card},editorActions:{flexDirection:"row",alignItems:"center",gap:8},textAction:{minHeight:44,minWidth:64,paddingHorizontal:8,justifyContent:"center",alignItems:"center"},textActionLabel:{fontSize:14,fontWeight:"600",color:C.accent},documentSubtitle:{fontSize:13,marginTop:3,marginBottom:3,color:C.ink},rowAmount:{fontSize:17,fontWeight:"700",color:C.ink,marginBottom:4},editorSummary:{flexDirection:"row",alignItems:"center",gap:10,backgroundColor:"#fff",borderRadius:12,borderColor:C.line,borderWidth:1,padding:14},previewLogo:{width:92,height:56,marginBottom:10},previewLine:{flexDirection:"row",alignItems:"flex-start",gap:10,paddingVertical:12,borderBottomWidth:1,borderBottomColor:C.line},
 editorFooter:{paddingTop:12,paddingBottom:12,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,backgroundColor:C.card,gap:4},
 content:{padding:12,paddingBottom:16},metricGrid:{flexDirection:"row",flexWrap:"wrap",gap:9,marginTop:15},metric:{width:"48%",marginBottom:0},metricVal:{fontSize:20,fontWeight:"700",marginTop:5},
 actions:{flexDirection:"row",flexWrap:"wrap",gap:8},action:{backgroundColor:C.ink,borderRadius:12,paddingHorizontal:13,paddingVertical:12},actionTxt:{color:"#fff",fontWeight:"700",fontSize:13},
 cardTitle:{fontSize:15,fontWeight:"600",color:C.ink},bigMoney:{fontSize:24,fontWeight:"700",marginTop:7,marginBottom:3},space:{flexDirection:"row",justifyContent:"space-between",alignItems:"flex-start",gap:10},three:{flexDirection:"row",gap:8,marginTop:14},
 titleRow:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"flex-start",gap:10},inlineButtons:{flexDirection:"row",flexWrap:"wrap",gap:7,marginTop:12},
 nav:{backgroundColor:"#fff",borderTopWidth:1,borderTopColor:C.line,flexDirection:"row",paddingTop:2,paddingBottom:2},
 navCell:{flex:1,alignItems:"center",justifyContent:"center",paddingVertical:3,minHeight:48,minWidth:0,borderTopWidth:2,borderTopColor:"transparent"},navActive:{borderTopColor:C.accent},navIcon:{fontSize:21,fontWeight:"700",color:C.muted,marginBottom:3},navText:{fontSize:11,fontWeight:"500",color:C.muted,maxWidth:"100%",textAlign:"center"},navOn:{color:C.accent,fontWeight:"600"},
 back:{flex:1,justifyContent:"flex-end",backgroundColor:"rgba(0,0,0,.3)"},sheet:{height:"96%",backgroundColor:C.bg,borderTopLeftRadius:22,borderTopRightRadius:22,padding:12},sheetHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:6,marginBottom:6},sheetTitle:{flex:1,minWidth:0,fontSize:18,fontWeight:"600",color:C.ink},
 pickCard:{backgroundColor:"#fff",borderWidth:1,borderColor:C.line,borderRadius:14,padding:13,marginBottom:9,flexDirection:"row",alignItems:"center",gap:12},pickLogo:{width:58,height:58,borderRadius:10,backgroundColor:"#fff"},
 wrap:{flexDirection:"row",flexWrap:"wrap",marginBottom:7},two:{flexDirection:"row",gap:10}
});


