// No user invoice is uploaded until the owner explicitly asks to create a share link.
// Only public GET/HEAD requests with an unguessable link token can retrieve the PDF.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUCKET='invoice-view-pdfs',MAX_PDF=3*1024*1024;
const fields='id,user_id,document_id,brand_id,created_at,expires_at,first_opened_at,revoked_at';
const headers={'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'GET, HEAD, POST, OPTIONS'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}});
const unavailable=()=>new Response('This invoice link is unavailable or has expired.',{status:404,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
const objectPath=row=>row.user_id+'/'+row.id+'.pdf';
const active=(row,now)=>row&&!row.revoked_at&&Date.parse(row.expires_at)>Date.parse(now);
const validID=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max;
const safeRow=({user_id,...row})=>row;
export function createHandler(admin,now=()=>new Date().toISOString(),random=()=>crypto.randomUUID()){
 return async function(req){
  try{
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(req.method==='GET'||req.method==='HEAD'){
    const token=new URL(req.url).searchParams.get('token');
    if(!token||!UUID.test(token))return unavailable();
    const {data:row,error}=await admin.from('invoice_view_links').select(fields).eq('id',token).maybeSingle();
    if(error)return json({error:'Invoice service temporarily unavailable.'},503);
    if(!active(row,now()))return unavailable();
    // HEAD, explicit prefetch and preview requests never count as customer opens.
    const purpose=[req.headers.get('purpose'),req.headers.get('sec-purpose'),req.headers.get('x-purpose')].join(' ').toLowerCase();
    const pdfHeaders={...headers,'Content-Type':'application/pdf','Content-Disposition':'inline; filename="invoice.pdf"','Content-Security-Policy':"default-src 'none'; sandbox"};
    if(req.method==='HEAD')return new Response(null,{status:200,headers:pdfHeaders});
    const {data:pdf,error:downloadError}=await admin.storage.from(BUCKET).download(objectPath(row));
    if(downloadError||!pdf)return unavailable();
    if(!/prefetch|preview|prerender/.test(purpose)){
     // Only the first successful non-prefetch PDF request sets this timestamp.
     const stamp=now();
     const {error:markError}=await admin.from('invoice_view_links').update({first_opened_at:stamp}).eq('id',token).is('first_opened_at',null).is('revoked_at',null).gt('expires_at',stamp);
     if(markError)return json({error:'Invoice service temporarily unavailable.'},503);
    }
    // Recheck in case the owner revoked the link while the PDF was loading.
    const {data:latest,error:checkError}=await admin.from('invoice_view_links').select('revoked_at,expires_at').eq('id',token).maybeSingle();
    if(checkError||!active(latest,now()))return unavailable();
    return new Response(pdf,{status:200,headers:pdfHeaders});
   }
   if(req.method!=='POST')return json({error:'Method not allowed.'},405);
   const auth=req.headers.get('authorization')||'';
   if(!auth.startsWith('Bearer '))return json({error:'Sign in first.'},401);
   const {data:{user},error:authError}=await admin.auth.getUser(auth.slice(7));
   if(authError||!user||user.is_anonymous)return json({error:'Sign in first.'},401);
   const length=Number(req.headers.get('content-length')||0);
   if(length>MAX_PDF*4/3+4096)return json({error:'PDF exceeds the 3 MB limit.'},413);
   const bodyText=await req.text();
   if(bodyText.length>MAX_PDF*4/3+4096)return json({error:'PDF exceeds the 3 MB limit.'},413);
   let body;try{body=JSON.parse(bodyText)}catch{return json({error:'Invalid request.'},400)}
   if(body?.action==='revoke'){
    if(!UUID.test(body.id||''))return json({error:'Invalid link.'},400);
    const {data:row,error}=await admin.from('invoice_view_links').update({revoked_at:now()}).eq('id',body.id).eq('user_id',user.id).is('revoked_at',null).select(fields).maybeSingle();
    if(error)return json({error:'Could not revoke the link.'},503);
    if(!row)return json({error:'Link not found or already revoked.'},404);
    // Access is revoked even if deletion temporarily fails; no link can serve it.
    await admin.storage.from(BUCKET).remove([objectPath(row)]);
    return json({link:safeRow(row)});
   }
   if(body?.action!=='create'||!validID(body.documentId,200)||!validID(body.brandId,100)||typeof body.pdf!=='string')return json({error:'Invalid request.'},400);
   if(body.pdf.length>MAX_PDF*4/3+4)return json({error:'PDF exceeds the 3 MB limit.'},413);
   let pdf;try{pdf=Uint8Array.from(atob(body.pdf),c=>c.charCodeAt(0))}catch{return json({error:'Invalid PDF.'},400)}
   if(pdf.length>MAX_PDF||String.fromCharCode(...pdf.slice(0,5))!=='%PDF-')return json({error:'Invalid PDF or PDF exceeds the 3 MB limit.'},400);
   const created=now();
   const since=new Date(Date.parse(created)-3600000).toISOString();
   const {count,error:countError}=await admin.from('invoice_view_links').select('id',{count:'exact',head:true}).eq('user_id',user.id).gte('created_at',since);
   if(countError)return json({error:'Invoice service temporarily unavailable.'},503);
   if(count>=30)return json({error:'Too many new links. Try again later.'},429);
   const row={id:random(),user_id:user.id,document_id:body.documentId,brand_id:body.brandId,created_at:created,expires_at:new Date(Date.parse(created)+90*86400000).toISOString()};
   const {error:uploadError}=await admin.storage.from(BUCKET).upload(objectPath(row),pdf,{contentType:'application/pdf',upsert:false,cacheControl:'0'});
   if(uploadError)return json({error:'Could not store PDF.'},503);
   const {data:stored,error:insertError}=await admin.from('invoice_view_links').insert(row).select(fields).single();
   if(insertError||!stored){await admin.storage.from(BUCKET).remove([objectPath(row)]);return json({error:'Could not create invoice link.'},503)}
   return json({link:safeRow(stored)},201);
  }catch{return json({error:'Invoice service temporarily unavailable.'},503)}
 };
}
