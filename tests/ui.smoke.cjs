const fs=require('fs'),http=require('http'),path=require('path'),assert=require('assert');const {chromium}=require('playwright');
(async()=>{
 const root=path.resolve('dist-web');const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost');const file=path.join(root,url.pathname==='/'?'index.html':decodeURIComponent(url.pathname));try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.png')?'image/png':'text/html');res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(8766,'127.0.0.1',r));
 const b=await chromium.launch({...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],headless:true});
 try{
  const page=await b.newPage({viewport:{width:393,height:852},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8766');
  const selectBiz=async()=>{await page.getByText('Choose your business',{exact:true}).waitFor();await page.getByRole('button',{name:/Forsyth Enterprises/}).click()};
  await selectBiz();
  await page.getByRole('button',{name:'New Invoice',exact:true}).waitFor();
  await page.getByRole('button',{name:'New Invoice',exact:true}).click();
  await page.getByRole('button',{name:'Client',exact:true}).click();
  await page.getByLabel('Job name (optional)',{exact:true}).fill('Test fence');
  await page.getByLabel('Client',{exact:true}).fill('Test Client');
  await page.getByLabel('Primary email',{exact:true}).fill('test@example.invalid');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByText('+ Add item',{exact:true}).click();
  await page.getByLabel('Description',{exact:true}).waitFor({timeout:8000}).catch(async error=>{console.error('Line editor not opened after Add item. Visible buttons:',await page.getByRole('button').allTextContents());await page.screenshot({path:'dist-web/qa-line-editor-failure.png',fullPage:true});throw error});
  await page.getByLabel('Description',{exact:true}).fill('Fence labour');
  await page.getByLabel('Quantity',{exact:true}).fill('2');
  await page.getByRole('button',{name:'Unit',exact:true}).click();
  await page.getByRole('button',{name:'hours',exact:true}).click();
  await page.getByLabel('Price per unit',{exact:true}).fill('100');
  await page.getByRole('button',{name:'Done editing line item',exact:true}).click();
  await page.getByRole('button',{name:'Payment plan & terms'}).click();
  await page.getByText('50/50',{exact:true}).click();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('button',{name:'Preview document',exact:true}).click();
  await page.getByText('Back to editor',{exact:true}).waitFor();
  await page.getByText('Test Client',{exact:true}).waitFor();
  await page.getByText('$210.00',{exact:true}).first().waitFor();
  await page.screenshot({path:'dist-web/invoice-preview.png',fullPage:true});
  await page.getByRole('button',{name:'Back to editor',exact:true}).click();
  await page.getByRole('button',{name:'Save document',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('forsyth-business-v2')||'{}').documents?.length===1);
  await page.getByRole('tab',{name:'Invoices',exact:true}).click();
  await page.getByRole('button',{name:/Invoice INV-0001 Test Client/}).click();
  await page.getByText('Invoice link tracking',{exact:true}).waitFor();
  await page.getByText('Sign in to your cloud account under More to create and track invoice links.',{exact:true}).waitFor();
  const downloadPromise=page.waitForEvent('download',{timeout:20000});
  await page.getByRole('button',{name:'PDF / Share',exact:true}).click();
  const receipt=await downloadPromise;await receipt.saveAs('dist-web/test-invoice.pdf');
  const pdf=fs.readFileSync('dist-web/test-invoice.pdf');assert.equal(pdf.subarray(0,8).toString(),'%PDF-1.4');assert.ok(pdf.length>10000);assert.equal(receipt.suggestedFilename(),'INV-0001.pdf');fs.unlinkSync('dist-web/test-invoice.pdf');
  await page.getByLabel('Payment received',{exact:true}).fill('9999');
  const dialogPromise=page.waitForEvent('dialog');const click=page.getByRole('button',{name:'Record payment',exact:true}).click();const dialog=await dialogPromise;assert.match(dialog.message(),/Check payment/);await dialog.accept();await click;
  await page.getByLabel('Payment received',{exact:true}).fill('50');
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Record payment',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('forsyth-business-v2')||'{}').documents?.[0]?.payments?.[0]?.amount===50);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.screenshot({path:'dist-web/saved-invoice-review.png',fullPage:true});
  await page.getByRole('button',{name:'Outstanding',exact:true}).click();
  await page.getByRole('button',{name:/Invoice INV-0001 Test Client/}).waitFor();
  await page.getByRole('button',{name:'Paid',exact:true}).click();
  await page.getByText('No matching documents',{exact:true}).waitFor();
  await page.getByRole('button',{name:'All',exact:true}).click();
  await page.getByRole('button',{name:'Search documents',exact:true}).click();
  await page.getByLabel('Search',{exact:true}).fill('unmatched');
  await page.getByText('No matching documents',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Search documents',exact:true}).click();
  await page.getByRole('button',{name:/Invoice INV-0001 Test Client/}).waitFor();
  await page.getByRole('tab',{name:'Bookkeeping',exact:true}).click();
  await page.getByRole('button',{name:/^Payments/}).click();
  await page.getByRole('button',{name:'Recorded',exact:true}).click();
  await page.getByRole('button',{name:'View payment on INV-0001',exact:true}).waitFor();
  await page.getByRole('tab',{name:'Bookkeeping',exact:true}).click();
  await page.getByRole('button',{name:/^Expenses/}).waitFor();
  await page.getByRole('tab',{name:'Invoices',exact:true}).click();
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('forsyth-business-v2')));
  assert.equal(state.customers[0].name,'Test Client');assert.equal(state.documents[0].items[0].unit,'hours');assert.equal(state.documents[0].status,'partial');assert.deepEqual(state.documents[0].paymentPlan,[50,50]);
  await page.getByRole('button',{name:'Switch company',exact:true}).click();
  await page.getByRole('button',{name:'Custom Cedar Saunas',exact:true}).click();
  await page.getByText('No invoices yet',{exact:true}).waitFor();
  await page.reload();await selectBiz();
  const reloaded=await page.evaluate(()=>JSON.parse(localStorage.getItem('forsyth-business-v2')));
  assert.equal(reloaded.documents[0].payments[0].amount,50);assert.deepEqual(errors,[]);
  // Fictional preview records only in this isolated browser, never in the repo or user's account.
  await page.evaluate(()=>{
    const sample=JSON.parse(localStorage.getItem('forsyth-business-v2'));
    const base=sample.documents[0];
    const records=[['Maple Workshop', 2450,'sent','2026-12-19','2026-12-29',0],['Cedar Ridge Demo',1680,'paid','2026-12-16','2026-12-30',1680],['Pine View Sample',3200,'partial','2026-12-14','2026-12-21',800],['Harbour Demo',860,'paid','2026-12-11','2026-12-15',860],['Spruce Studio',1250,'draft','2026-12-09','2026-12-25',0],['Hilltop Sample',650,'sent','2026-12-03','2026-12-30',0],['Valley Demo',1140,'paid','2025-12-31','2026-01-10',1140]];
    sample.documents=records.map(([name,total,status,date,dueDate,paid],i)=>({...base,id:'preview-'+i,number:'INV-'+String(100+i).padStart(4,'0'),billTo:{name},date,dueDate,status,lateFeeEnabled:false,paymentPlan:[100],items:[{description:'Sample work',qty:1,unitPrice:total,taxCode:'EXEMPT'}],payments:paid?[{id:'demo-payment-'+i,amount:paid,date:'2026-12-19'}]:[]}));
    localStorage.setItem('forsyth-business-v2',JSON.stringify(sample));
  });
  await page.reload();await selectBiz();
  await page.getByRole('tab',{name:'Invoices',exact:true}).click();
  await page.getByRole('button',{name:/Invoice INV-0100 Maple Workshop/}).waitFor();
  await page.screenshot({path:'dist-web/home-review.png',fullPage:true});
  await page.getByRole('tab',{name:'Bookkeeping',exact:true}).click();
  await page.getByRole('button',{name:/^Payments/}).click();
  await page.screenshot({path:'dist-web/payments-review.png',fullPage:true});
  console.log('PASS: startup company selection, invoice creation, true draft preview, payment, company switch, and reload persistence.');
 }

 finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});


