import {File,Paths,Directory} from "expo-file-system";
import {documentFilename} from "./invoiceWorkflow";
import {Platform} from "react-native";
import {browserPdfBase64,downloadBrowserPdf} from "./browserPdf";
import {Asset} from "expo-asset";
import {photoData,isPhotoAvailable} from "./photos";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import {documentTotals, money} from "./calc";
import {customerFacingBrand,paymentPresentation} from "./documentPresentation";

const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const typeLabel=t=>({invoice:"INVOICE",estimate:"ESTIMATE",change_order:"CHANGE ORDER"}[t]||t.toUpperCase());

export function documentHtml(state, doc){
  const brand=customerFacingBrand(state.brands.find(b=>b.id===doc.brandId),{forDocument:true});
  const job=state.jobs.find(j=>j.id===doc.jobId);
  const customer=doc.billTo||state.customers.find(c=>c.id===job?.customerId);
  const t=documentTotals(doc,state.settings), payment=paymentPresentation(doc,t,brand);
  const rows=(doc.items||[]).map(i=>`<tr><td>${esc(i.description)}${i.reimbursementMode?`<div class="muted">${i.reimbursementMode==="agency"?"Client disbursement":"At-cost reimbursement"}</div>`:""}${i.notes?`<div class="muted">${esc(i.notes)}</div>`:""}</td><td>${esc(i.qty)} ${esc(i.unit||"")}</td><td>${money(i.unitPrice)}</td><td>${money(Number(i.qty)*Number(i.unitPrice))}</td><td>${esc(i.taxCode==="AGENCY"?"No tax added":i.taxCode||"EXEMPT")}</td></tr>`).join("");
  const logo=brand.logoUri ? `<img class="logo" src="${esc(brand.logoUri)}"/>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#17202a;padding:34px;font-size:12px}
  h1{font-size:30px;margin:0}.top{display:flex;justify-content:space-between;gap:30px}.muted{color:#65717d}
  .logo{max-width:180px;max-height:90px;object-fit:contain}.brand{font-size:20px;font-weight:800}.box{margin-top:26px}
  table{width:100%;border-collapse:collapse;margin-top:22px}th,td{padding:9px;border-bottom:1px solid #dfe4e8;text-align:left}th{font-size:10px;color:#65717d}
  .totals{width:290px;margin-left:auto;margin-top:22px}.totals div{display:flex;justify-content:space-between;padding:5px 0}.grand{font-size:18px;font-weight:800;border-top:2px solid #17202a;margin-top:6px;padding-top:9px!important}
  .schedule div{display:flex;justify-content:space-between;gap:10px;padding:5px 0}.footer{margin-top:32px;padding-top:14px;border-top:1px solid #dfe4e8;white-space:pre-line}.small{font-size:10px}
  </style></head><body>
  <div class="top"><div>${logo}<div class="brand">${esc(brand.displayName)}</div>${[...String(brand.address||'').split('\n'),brand.email,brand.phone,brand.website].filter(Boolean).map(v=>`<div>${esc(v)}</div>`).join("")}${brand.gstNumber||brand.pstNumber?`<div class="small">${[brand.gstNumber?"GST #: "+brand.gstNumber:"",brand.pstNumber?"PST: "+brand.pstNumber:""].filter(Boolean).map(esc).join(" · ")}</div>`:""}</div>
  <div><h1>${typeLabel(doc.type)}</h1><div><strong>${esc(doc.number)}</strong></div><div class="muted">${esc(doc.date)}</div>${doc.dueDate?`<div>${esc(payment.dueDateLabel)}: ${esc(doc.dueDate)}</div>`:""}</div></div>
  <div class="box"><strong>Bill to</strong><div>${esc(customer?.name||"")}</div><div>${esc(customer?.email||"")}</div><div>${esc(customer?.phone||"")}</div><div>${esc(customer?.address||"")}</div>${(doc.contacts||[]).map(c=>`<div>${esc(c.name)}${c.role?` · ${esc(c.role)}`:""}${c.email?` · ${esc(c.email)}`:""}</div>`).join("")}</div>
  <div class="box"><strong>${esc(doc.title||"")}</strong>${doc.notes?`<div class="muted">${esc(doc.notes)}</div>`:""}</div>
  <table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th><th>Tax</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="totals"><div><span>Subtotal</span><strong>${money(t.subtotal)}</strong></div><div><span>GST</span><span>${money(t.gst)}</span></div><div><span>PST</span><span>${money(t.pst)}</span></div><div class="grand"><span>Total</span><span>${money(t.total)}</span></div>${doc.type==="invoice"?(t.paid>0||t.lateFee>0?`<div><span>Paid</span><span>${money(t.paid)}</span></div>${t.lateFee?`<div><span>Late fee</span><span>${money(t.lateFee)}</span></div>`:""}<div><span>Balance remaining</span><strong>${money(t.balance)}</strong></div>`:"")+(t.paid>0&&payment.multiple&&t.dueNow>0?`<div><span>Next payment remaining</span><strong>${money(t.dueNow)}</strong></div>`:""):""}</div>
  ${doc.taxExemptNumber?`<div class="box">Tax exemption reference: ${esc(doc.taxExemptNumber)}</div>`:""}${payment.rows.length||payment.terms||payment.instructions||payment.separateDeposit?`<div class="footer">${payment.rows.length?`<strong>Payment schedule</strong><div class="schedule">${payment.rows.map(row=>`<div><span>${esc(row.label)}</span><strong>${money(row.amount)}</strong></div>`).join("")}</div>`:""}${payment.separateDeposit?`<div>Separate deposit requested: ${money(payment.separateDeposit)}</div>`:""}${payment.terms?`<div>${esc(payment.terms)}</div>`:""}${payment.instructions?`<br><strong>Payment instructions</strong><br>${esc(payment.instructions)}`:""}</div>`:""}
  ${(doc.photos||[]).map(uri=>`<div style="page-break-inside:avoid;margin-top:20px"><img src="${esc(uri)}" style="max-width:100%;max-height:500px;object-fit:contain"/></div>`).join("")}
  ${(doc.items||[]).filter(i=>i.reimbursementMode&&i.receiptUri).map(i=>`<div style="page-break-inside:avoid;margin-top:20px"><strong>Receipt — ${esc(i.description)}</strong><br><img src="${esc(i.receiptUri)}" style="max-width:100%;max-height:500px;object-fit:contain"/></div>`).join("")}
  ${doc.footer?`<div class="footer">${esc(doc.footer)}</div>`:""}
  </body></html>`;
}
async function preparePrintable(state,doc){
 const brand=state.brands.find(b=>b.id===doc.brandId);let logoUri=brand.logoUri;
 if(!logoUri||!isPhotoAvailable(logoUri)){const asset=Asset.fromModule(brand.id==="sauna"?require("../../assets/sauna.png"):require("../../assets/jfe.png"));await asset.downloadAsync();logoUri=asset.localUri||asset.uri;}
 const prepared={...state,brands:state.brands.map(b=>b.id===brand.id?{...b,logoUri:null}:b)};
 prepared.brands.find(b=>b.id===brand.id).logoUri=await photoData(logoUri);
 const photos=await Promise.all((doc.photos||[]).map(async(uri,index)=>{try{return await photoData(uri)}catch{throw Error("Photo "+(index+1)+" is unavailable. Edit the document → Photos to replace or remove it.")}}));
 const items=await Promise.all((doc.items||[]).map(async i=>{try{return {...i,receiptUri:i.reimbursementMode&&i.receiptUri?await photoData(i.receiptUri):undefined}}catch{throw Error("Receipt for "+(i.description||"a line item")+" is unavailable. Edit that line to replace or remove the receipt.")}}));return {state:prepared,doc:{...doc,photos,items}};
}
async function printHtml(state,doc){const prepared=await preparePrintable(state,doc);return documentHtml(prepared.state,prepared.doc)}
export async function namedDocumentFile(state,doc){
 if(Platform.OS==="web")throw Error("Use PDF / Share on the web.");
 const {uri}=await Print.printToFileAsync({html:await printHtml(state,doc)});
 const job=state.jobs.find(j=>j.id===doc.jobId),brand=state.brands.find(b=>b.id===doc.brandId);
 const folder=new Directory(Paths.cache,"invoice-"+Date.now());folder.create();
 const named=new File(folder,documentFilename(doc,job,brand));new File(uri).copy(named);
 return named;
}
export async function shareDocument(state,doc){
 if(Platform.OS==="web"){const p=await preparePrintable(state,doc);return downloadBrowserPdf(p.state,p.doc)}
 const named=await namedDocumentFile(state,doc);
 if(!await Sharing.isAvailableAsync())throw new Error("PDF sharing is unavailable on this device.");
 await Sharing.shareAsync(named.uri,{mimeType:"application/pdf",dialogTitle:`Share ${doc.number}`});
 return named.uri;
}
export async function printDocument(state,doc){if(Platform.OS==="web"){const p=await preparePrintable(state,doc);return downloadBrowserPdf(p.state,p.doc)}await Print.printAsync({html:await printHtml(state,doc)});}


export async function invoicePDFBase64(state,doc){
 if(Platform.OS==="web"){const p=await preparePrintable(state,doc);const pdf=await browserPdfBase64(p.state,p.doc);if(pdf.length>4*1024*1024)throw new Error("PDF exceeds the 3 MB limit. Reduce attached photos.");return pdf}
 const result=await Print.printToFileAsync({html:await printHtml(state,doc),base64:true});
 if(!result.base64)throw new Error("Unable to generate PDF on this device.");
 if(result.base64.length>4*1024*1024)throw new Error("PDF exceeds the 3 MB limit. Reduce the size of attached photos.");
 return result.base64;
}

