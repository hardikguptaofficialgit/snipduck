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
 const report={recordedAt:new Date().toISOString(),server:'next start (production)',checks:[],screenshots:[],errors,searchEvidence:'Browser-only replay of the preserved real response in evidence/snipduck-browser.json; synthetic fixtures exercise pagination, spans and weak/empty states. Production retrieval is unchanged except smart ranking.'};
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
   await audit('landing-'+device);await shot(`smart-landing-${device}.png`);
   await page.getByRole('button',{name:'Urban tree cooling',exact:true}).click();await page.locator('.snip-summary').waitFor();
   assert.equal(await page.getByRole('heading',{name:'Best evidence',exact:true}).count(),1);
   assert.equal(await page.locator('.search-result').count(),1,'preserved response must group same-source passages');
   assert.equal(await page.locator('.source-quotes').count(),1);
   assert.equal(await page.locator('.source-quotes').getAttribute('open'),null);
   assert.ok(await page.locator('.summary-answer a').count()<=3);
   const mainOrder=await page.locator('.results').evaluate(el=>[...el.children].map(n=>n.className));
   assert.deepEqual(mainOrder.slice(0,3),['snip-summary','token-summary','best-evidence']);
   await audit('results-'+device);await shot(`smart-results-${device}.png`);
   await page.locator('.source-quotes summary').click();assert.notEqual(await page.locator('.source-quotes').getAttribute('open'),null);
   await page.locator('.source-quotes summary').click();
   await page.locator('.sources-checked summary').click();assert.match(await page.locator('.sources-checked').innerText(),/35%/);await page.locator('.sources-checked summary').click();
   await page.locator('.pack-tools summary').click();await page.getByRole('button',{name:'Copy as Markdown',exact:true}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/^# SnipDuck/);await page.locator('.pack-tools summary').click();
   await page.locator('.search-options summary').click();await page.locator('#budget').fill('1200');await page.locator('#fresh').selectOption('recent');await page.locator('#site').fill('example.com');await page.locator('.search-options summary').click();
   await page.locator('#query').fill('urban trees cooling');await page.locator('#query').press('Enter');await page.locator('.snip-summary').waitFor();assert.match(requests.at(-1),/budget=1200/);assert.match(requests.at(-1),/site=example.com/);
   await page.evaluate(()=>window.scrollTo(0,400));const rect=await page.locator('.results-bar').boundingBox();assert.ok(Math.abs(rect.y)<1);assert.ok(rect.height<90);
   await page.locator('.results-bar .primary-button').hover();await audit('hover-results-'+device);
  }
  // Six sources plus a same-source quote and a weak passage exercise progressive disclosure.
  const quotes=[
   'Heat pumps are devices that transfer heat from one place to another using electricity.',
   'Heat pumps are heating systems that move thermal energy between an outdoor source and indoor rooms.',
   'Heat pumps are machines that exchange energy with the ground to warm a house in winter.',
   'Heat pumps are appliances that capture warmth from outside air and transfer it into buildings.',
   'Heat pumps are electrical equipment that carry thermal energy through a refrigerant circuit.',
   'Heat pumps are efficient systems that can provide both heating and cooling for homes.'
  ];
  const rows=quotes.map((quote,i)=>({title:`Research ${i+1}`,url:`https://source${i+1}.example/article`,quote,tokens:25,relevanceScore:10-i*.5,publishedAt:'2025-04-12',freshness:'older',injectionFlags:[]}));
  rows.push({...rows[0],quote:'Heat pumps consume less electricity when buildings have effective insulation and well maintained controls.',relevanceScore:7});
  rows.push({...rows[1],url:'https://weak.example',quote:'Heat pumps appeared in an archived directory listing of unrelated municipal services.',relevanceScore:.1});
  response={query:'What are heat pumps?',budgetTokens:800,usedTokens:200,savedTokens:2000,results:rows,warnings:['One provider timed out.']};
  await page.goto(base+'/?q=What+are+heat+pumps');await page.locator('.summary-answer mark').first().waitFor();
  assert.equal(await page.locator('.search-result').count(),5);assert.equal(await page.locator('.source-quotes').count(),1);assert.equal(await page.locator('.source-heading a').filter({hasText:'weak.example'}).count(),0);
  assert.equal(await page.locator('.summary-answer a').count(),3);assert.equal(await page.locator('.summary-answer mark').first().innerText(),'devices that transfer heat from one place to another using electricity');
  await page.getByRole('button',{name:'Show more evidence (1)',exact:true}).click();assert.equal(await page.locator('.search-result').count(),6);await page.getByRole('button',{name:'Show less evidence',exact:true}).click();assert.equal(await page.locator('.search-result').count(),5);
  await page.locator('.source-quotes summary').click();assert.equal(await page.locator('.source-quotes blockquote').count(),1);await page.locator('.source-quotes summary').click();await audit('grouping-cutoff-answer-span');await shot('smart-answer-span-mobile.png');
  report.checks.push({label:'five-default-six-expanded-source-grouping-cutoff-citations-exact-span',passed:true});
  for(const width of [320,360,390,768,1024,1440]){await page.setViewportSize({width,height:900});await audit('results-width-'+width);}
  response={...response,query:'When were urban trees planted?',results:[{...rows[0],quote:'Urban trees provide cooling through shade in streets around the city.'}]};
  await page.goto(base+'/?q=When+were+urban+trees+planted');await page.getByText('The evidence is limited.',{exact:true}).waitFor();assert.equal(await page.locator('.summary-answer').count(),0);assert.equal(await page.locator('.query-refinements button').count(),3);await audit('weak-evidence');
  response={...response,results:[],usedTokens:0};await page.goto(base+'/?q=empty');await page.getByText('No strong evidence found.',{exact:true}).waitFor();assert.equal(await page.locator('.best-evidence').count(),0);await audit('empty-evidence');
  await page.locator('.query-refinements button').first().click();await page.waitForTimeout(200);assert.ok(requests.at(-1).includes('q=What'));report.checks.push({label:'query-suggestion-chip-submits',passed:true});
  const loadingPage=await context.newPage();await loadingPage.route('**/api/search?**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Temporary test outage.'})}));await loadingPage.goto(base+'/?q=error');await loadingPage.locator('[role=alert]').waitFor();await loadingPage.close();
  const artPage=await context.newPage();const artwork=[];artPage.on('request',r=>{if(r.url().includes('/bg.webp'))artwork.push(r.url());});await artPage.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(prior)}));
  await artPage.goto(base+'/?q=urban+trees');await artPage.locator('.snip-summary').waitFor();assert.deepEqual(artwork,[]);assert.equal(await artPage.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(250, 246, 237)');await artPage.close();report.checks.push({label:'direct-results-no-landing-artwork',artworkRequests:0});
  // Local verification and injection APIs still run without a search replay.
  const checked=await page.request.post(base+'/api/verify',{data:{claim:'Urban trees cool streets by providing shade.',url:base+'/demo/poisoned'}});assert.equal(checked.status(),200);assert.equal((await checked.json()).verdict,'supported');
  const lab=await page.request.get(base+'/api/fetch?url='+encodeURIComponent(base+'/demo/poisoned')+'&q=urban+trees&budget=800');assert.equal(lab.status(),200);assert.ok((await lab.json()).results.length);report.checks.push({label:'real-local-verification-and-extraction',passed:true});
  assert.deepEqual(errors,[]);fs.writeFileSync('evidence/smart-browser.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checks:report.checks.length,screenshots:report.screenshots.length,errors}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
