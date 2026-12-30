/* Production audit. PLAYWRIGHT_MODULE and CHROME_PATH may override local browser paths. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs');const assert=require('node:assert/strict');
const base=process.env.AUDIT_URL || 'http://localhost:3002';
(async()=>{
 const args=['--no-sandbox'];
 if(process.env.CHROME_PATH==='/opt/meta-chromium/chrome'){
  const path='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
  args.push(`--hatch-webgl-allowed-domains-file=${path}`,`--hatch-webgl-allowed-domains-sha256=${require('node:crypto').createHash('sha256').update(fs.readFileSync(path)).digest('hex')}`);
 }
 const browser=await chromium.launch({headless:true,args,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const report={recordedAt:new Date().toISOString(),server:'next start (production)',checks:[],screenshots:[],errors,searchEvidence:'Browser-only replay of the preserved real response in evidence/snipduck-browser.json; synthetic fixtures exercise exact order, repeated sources, low/zero scores, metadata and empty states. APIs and production retrieval are unchanged.'};
 const prior=JSON.parse(fs.readFileSync('evidence/snipduck-browser.json')).liveSearch.pack;
 let response=prior;const requests=[];
 await page.route('**/api/search?**',route=>{requests.push(new URL(route.request().url()).searchParams.toString());return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)});});
 async function audit(label){
  const result=await page.evaluate(()=>{
   const violations=[];
   for(const el of document.querySelectorAll('*'))for(const pseudo of [null,'::before','::after']){
    const c=getComputedStyle(el,pseudo);
    if(c.boxShadow!=='none'||c.textShadow!=='none'||/gradient/i.test(c.backgroundImage)||/drop-shadow/i.test(c.filter)||c.transform!=='none'||[c.borderTopWidth,c.borderBottomWidth,c.borderLeftWidth,c.borderRightWidth].some(n=>parseFloat(n)>0))violations.push({class:String(el.className),pseudo});
   }
   const main=document.querySelector('.results-main')?.getBoundingClientRect();
   return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,violations,main:main?{width:main.width,left:main.left,right:main.right}:null};
  });
  assert.deepEqual(result.violations,[],label);assert.ok(result.scrollWidth<=result.width,label+' overflow');
  if(result.main){assert.ok(result.main.width<=760.1);assert.ok(Math.abs(result.main.left-(result.width-result.main.right))<1);}
  report.checks.push({label,...result});
 }
 async function shot(name){await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(0,0);await page.screenshot({path:`evidence/${name}`,fullPage:true});report.screenshots.push(name);}
 try{
  for(const [device,width,height] of [['desktop',1440,1000],['mobile',390,844]]){
   await page.setViewportSize({width,height});await page.goto(base);await page.evaluate(()=>localStorage.clear());await page.reload();await page.locator('.home-logo').evaluate(el=>el.decode());await page.waitForTimeout(600);
   await audit('landing-'+device);await shot(`simple-landing-${device}.png`);
   await page.getByRole('button',{name:'Urban tree cooling',exact:true}).click();await page.locator('.token-summary').waitFor();
   assert.equal(await page.locator('.search-result').count(),prior.results.length);
   assert.deepEqual(await page.locator('.search-result blockquote').allTextContents(),prior.results.map(r=>r.quote));
   const order=await page.locator('.results').evaluate(el=>[...el.children].map(n=>n.className));assert.equal(order[0],'token-summary');
   assert.equal(await page.locator('.snip-summary,mark,.source-quotes,.show-evidence,.sources-checked').count(),0);
   await audit('results-'+device);await shot(`simple-results-${device}.png`);
   await page.locator('.pack-tools summary').click();await page.getByRole('button',{name:'Copy as Markdown',exact:true}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/^# SnipDuck/);
   const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download JSON',exact:true}).click();assert.match((await download).suggestedFilename(),/json$/);
   await page.getByRole('button',{name:'Copy share link',exact:true}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/q=/);await page.locator('.pack-tools summary').click();
   await page.locator('.search-options summary').click();await page.locator('#budget').fill('1200');await page.locator('#fresh').selectOption('recent');await page.locator('#site').fill('example.com');await page.locator('.search-options summary').click();
   await page.locator('#query').fill('urban trees cooling');await page.locator('#query').press('Enter');await page.locator('.token-summary').waitFor();assert.match(requests.at(-1),/budget=1200/);assert.match(requests.at(-1),/fresh=recent/);assert.match(requests.at(-1),/site=example.com/);
   await page.locator('.results-bar .primary-button').hover();await audit('hover-results-'+device);
   await page.goto(base);await page.getByRole('button',{name:'urban trees cooling',exact:true}).click();await page.locator('.token-summary').waitFor();assert.match(requests.at(-1),/budget=1200/);
   report.checks.push({label:'exports-filters-history-'+device,passed:true});
  }
  const rows=Array.from({length:8},(_,i)=>({title:`Research ${i+1}`,url:i<7?'https://source.example/article':'https://weak.example/article',quote:`Exact passage ${i+1}: heat pumps transfer energy into buildings.`,tokens:25,relevanceScore:i===7?0:10-i,publishedAt:i===6?'invalid':'2025-04-12',freshness:'older',injectionFlags:i===0?[{reason:'test'}]:[]}));
  response={query:'What are heat pumps?',budgetTokens:800,usedTokens:200,savedTokens:2000,results:rows,warnings:['One provider timed out.']};
  await page.goto(base+'/?q=What+are+heat+pumps');await page.locator('.token-summary').waitFor();
  assert.equal(await page.locator('.search-result').count(),8);assert.deepEqual(await page.locator('.search-result blockquote').allTextContents(),rows.map(r=>r.quote));
  assert.deepEqual(await page.locator('.search-result h2').allTextContents(),rows.map(r=>r.title));
  assert.equal(await page.locator('.injection-badge').count(),1);assert.equal(await page.getByText('Date unknown',{exact:true}).count(),1);assert.equal(await page.getByText('25 tokens',{exact:true}).count(),8);
  assert.equal(await page.locator('mark,.snip-summary,.show-evidence,.source-quotes,.sources-checked').count(),0);
  await page.locator('.retrieval-notes summary').click();assert.match(await page.locator('.retrieval-notes').innerText(),/One provider timed out/);
  report.checks.push({label:'eight-passages-same-source-zero-score-order-metadata-no-highlights',passed:true});
  for(const width of [320,360,390,768,1024,1440]){await page.setViewportSize({width,height:900});await audit('results-width-'+width);}
  response={...response,results:[],usedTokens:0};await page.goto(base+'/?q=empty');await page.getByText('No evidence found.',{exact:true}).waitFor();assert.equal(await page.locator('.search-result').count(),0);await audit('empty-evidence');
  await page.route('**/api/search?**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Temporary test outage.'})}));await page.goto(base+'/?q=error');await page.locator('.notice[role=alert]').waitFor();await audit('error-evidence');
  await page.goto(base+'/claim-check');await page.getByRole('button',{name:'Check claim',exact:true}).click();await page.locator('.verdict-supported').waitFor();await audit('verify');
  await page.goto(base+'/injection-lab');await page.getByRole('button',{name:'Run safety demo',exact:true}).click();await page.locator('.lab-comparison').waitFor();await audit('injection-lab');
  await page.goto(base+'/for-agents');await page.locator('.playground').waitFor();await audit('playground');
  await page.goto(base+'/benchmarks');await page.locator('.benchmark-table').waitFor();await audit('benchmarks');
  const checked=await page.request.post(base+'/api/verify',{data:{claim:'Urban trees cool streets by providing shade.',url:base+'/demo/poisoned'}});assert.equal(checked.status(),200);assert.equal((await checked.json()).verdict,'supported');
  const lab=await page.request.get(base+'/api/fetch?url='+encodeURIComponent(base+'/demo/poisoned')+'&q=urban+trees&budget=800');assert.equal(lab.status(),200);assert.ok((await lab.json()).results.length);report.checks.push({label:'real-local-verification-and-extraction',passed:true});
  assert.deepEqual(errors,[]);fs.writeFileSync('evidence/simple-browser.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checks:report.checks.length,screenshots:report.screenshots.length,errors}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
