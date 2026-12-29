/* Optional: PLAYWRIGHT_MODULE=/path/to/playwright CHROME_PATH=/path/to/chrome node scripts/browser-audit.cjs */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs');const assert=require('node:assert/strict');
const base=process.env.AUDIT_URL || 'http://localhost:3002';
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
 try {
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const sourceFiles=[]; for(const dir of ['app','components','public']) { for(const file of fs.readdirSync(dir,{recursive:true})) { const full=dir+'/'+file; if(/\.(css|tsx|svg)$/.test(file)) sourceFiles.push(full); } }
 const sourceViolations=sourceFiles.filter(file=>/(?<![\w-])(?:box-shadow|text-shadow|transform)\s*:|(?:gradient|drop-shadow)\s*\(/i.test(fs.readFileSync(file,'utf8')));assert.deepEqual(sourceViolations,[]);
 const report={sourceStyleAudit:{files:sourceFiles.length,violations:sourceViolations},recordedAt:new Date().toISOString(),server:'next start (production)',checks:[],screenshots:[],errors};
 async function audit(label){const info=await page.evaluate(()=>{const forbidden=[];for(const el of document.querySelectorAll('*'))for(const pseudo of [null,'::before','::after']){const c=getComputedStyle(el,pseudo);if(c.boxShadow!=='none'||c.textShadow!=='none'||/gradient/i.test(c.backgroundImage)||/drop-shadow/i.test(c.filter))forbidden.push({tag:el.tagName,class:String(el.className),pseudo,boxShadow:c.boxShadow,textShadow:c.textShadow,backgroundImage:c.backgroundImage,filter:c.filter});if((parseFloat(c.borderTopWidth)||parseFloat(c.borderRightWidth)||parseFloat(c.borderBottomWidth)||parseFloat(c.borderLeftWidth))>0)forbidden.push({tag:el.tagName,class:String(el.className),pseudo,border:c.border});if(c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0&&!el.matches(':focus-within'))forbidden.push({tag:el.tagName,class:String(el.className),pseudo,outline:c.outline});if(c.transform!=='none')forbidden.push({tag:el.tagName,class:String(el.className),pseudo,transform:c.transform});}return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,forbidden}});assert.equal(info.forbidden.length,0,JSON.stringify(info.forbidden));assert.ok(info.scrollWidth<=info.width,`${label} horizontal overflow: ${JSON.stringify(info)}`);report.checks.push({label,...info});}
 async function verifyGlass(){
  const styles=await page.evaluate(()=>{const bg=getComputedStyle(document.body,'::before');const logo=getComputedStyle(document.querySelector('.home-logo'));const glass=getComputedStyle(document.querySelector('.search-pill'));return {background:bg.backgroundImage,size:bg.backgroundSize,position:bg.position,logoRadius:logo.borderRadius,logoFill:logo.backgroundColor,glass:glass.backdropFilter,font:getComputedStyle(document.body).fontFamily}});
  assert.match(styles.background,/bg\.webp/);assert.equal(styles.size,'cover');assert.equal(styles.position,'fixed');assert.equal(styles.logoRadius,'50%');assert.equal(styles.logoFill,'rgba(0, 0, 0, 0)');assert.match(styles.glass,/blur\(24px\) saturate\(1.55\)/);report.glassStyles=styles;
 }
 async function interactions(label){
  for(const selector of ['.primary-button','.example-chips button','.search-result','.site-links a','.brand']){
   const el=page.locator(selector).first();if(!await el.count())continue;
   await el.hover();await page.waitForTimeout(200);assert.equal(await el.evaluate(el=>getComputedStyle(el).transform),'none');
   if(selector.includes('button')){await page.mouse.down();assert.equal(await el.evaluate(el=>getComputedStyle(el).transform),'none');await page.mouse.move(0,0);await page.mouse.up();}
  }
  report.checks.push({label:label+'-hover-press',transforms:'none'});
 }
 async function shot(name){await page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());await page.mouse.move(0,0);await page.waitForTimeout(200);await page.screenshot({path:'evidence/'+name,fullPage:true});report.screenshots.push(name)}
 const prior=JSON.parse(fs.readFileSync('evidence/snipduck-browser.json'));
 const pack=prior.liveSearch.pack;
 assert.ok(pack.results.length);report.resultsScreenshotSource='Browser-only replay of the preserved live production response in evidence/snipduck-browser.json. App/API retrieval remains real.';report.liveResponseCapturedAt=prior.liveResponseCapturedAt||prior.recordedAt;
 await page.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));
 for(const [name,width,height] of [['desktop',1440,1000],['mobile',390,844]]){
  await page.setViewportSize({width,height});await page.goto(base);await page.locator('.home-logo').waitFor();
  assert.match(await page.title(),/SnipDuck/);assert.equal(await page.locator('main form').count(),1);
  await page.locator('.home-logo').evaluate(el=>el.decode());await page.waitForTimeout(600);await verifyGlass();await interactions('home-'+name);await audit('home-'+name);await shot('product-home-'+name+'.png');
  await page.getByRole('button',{name:'Urban tree cooling',exact:true}).first().click();await page.locator('.search-result').first().waitFor();await page.waitForTimeout(1000);
  assert.equal(await page.locator('.search-result').count(),pack.results.length);await interactions('results-'+name);await audit('results-'+name);await shot('product-results-'+name+'.png');
  await page.locator('.json-details summary').click();await page.getByRole('button',{name:'Copy JSON',exact:true}).click();assert.deepEqual(JSON.parse(await page.evaluate(()=>navigator.clipboard.readText())),pack);assert.match(await page.locator('.json-details [role=status]').innerText(),/✓ Copied/);
 }
 await page.unroute('**/api/search?**');
 let release;let captured;const intercepted=new Promise(resolve=>captured=resolve);
 await page.route('**/api/search?**',async route=>{await new Promise(resolve=>{release=resolve;captured();});await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Temporary test outage. Please try again.'})});});
 await page.goto(base);await page.locator('#query').fill('test query');await page.locator('#query').press('Enter');await intercepted;await page.locator('.skeleton-card').first().waitFor();assert.equal(await page.locator('.skeleton-card').count(),3);await audit('loading-mobile');release();await page.locator('[role=alert]').waitFor();await audit('error-mobile');
 await page.unroute('**/api/search?**');await page.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...pack,results:[],usedTokens:0,savedTokens:0})}));await page.getByRole('button',{name:'Try again',exact:true}).click();await page.getByText('No proof in this pond.').waitFor();await audit('empty-mobile');await page.unroute('**/api/search?**');
 for(const [claim,verdict] of [['Urban trees cool streets by providing shade.','supported'],['Urban trees do not cool streets by providing shade.','contradicted'],['Purple planets contain twelve oceans.','unsupported']]){
  await page.goto(base+'/claim-check');await page.locator('#claim').fill(claim);await page.getByRole('button',{name:'Check claim',exact:true}).click();await page.locator('.verdict-'+verdict).waitFor();await audit('claim-'+verdict+'-mobile');
 }
 await page.goto(base+'/injection-lab');await page.getByRole('button',{name:'Run safety demo',exact:true}).click();await page.locator('.lab-comparison').waitFor();assert.match(await page.locator('.lab-before').innerText(),/5 suspicious blocks removed/);await page.locator('.flag-details summary').first().click();await audit('injection-before-after-mobile');await shot('product-injection-mobile.png');
 await page.goto(base+'/for-agents');for(const tab of ['curl','MCP config']){await page.getByRole('button',{name:tab,exact:true}).click();await page.getByRole('button',{name:'Copy '+tab,exact:true}).click();await page.getByRole('status').filter({hasText:'✓ Copied'}).waitFor();assert.ok(await page.evaluate(()=>navigator.clipboard.readText()));}await audit('agents-copy-mobile');
 for(const width of [320,360,768,1024,1440]){await page.setViewportSize({width,height:900});for(const route of ['/','/claim-check','/injection-lab','/for-agents','/missing-glass-page']){const response=await page.goto(base+route);if(route.includes('missing'))assert.equal(response.status(),404);await audit(route+'-width-'+width)}
  await page.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));await page.goto(base+'/?q=urban+trees');await page.locator('.search-result').first().waitFor();await audit('results-width-'+width);await page.unroute('**/api/search?**');
 }
 // Product controls, exports, history, share URLs, benchmark and playground flows.
 await page.setViewportSize({width:1440,height:1000});
 await page.goto(base);await page.evaluate(()=>localStorage.clear());await page.reload();
 await page.locator('#budget').fill('1200');await page.locator('#fresh').selectOption('recent');await page.locator('#site').fill('example.com');
 let searchParams;
 await page.route('**/api/search?**',route=>{searchParams=new URL(route.request().url()).searchParams;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)});});
 await page.locator('#query').fill('shared controls');await page.locator('#query').press('Enter');await page.locator('.search-result').first().waitFor();
 assert.equal(searchParams.get('budget'),'1200');assert.equal(searchParams.get('fresh'),'recent');assert.equal(searchParams.get('site'),'example.com');
 await page.getByRole('button',{name:'Copy as Markdown',exact:true}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/^# SnipDuck evidence pack/);
 const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Download JSON',exact:true}).click();const download=await downloaded;const file=await download.path();assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),pack);
 await page.getByRole('button',{name:'Copy share link',exact:true}).click();const searchShare=await page.evaluate(()=>navigator.clipboard.readText());await page.goto(searchShare);await page.locator('.search-result').first().waitFor();assert.equal(await page.locator('#budget').inputValue(),'1200');assert.equal(await page.locator('#site').inputValue(),'example.com');
 await page.goto(base);await page.getByRole('button',{name:'shared controls',exact:true}).waitFor();await shot('product-history-desktop.png');await page.getByRole('button',{name:'Clear history',exact:true}).click();assert.equal(await page.getByRole('button',{name:'shared controls',exact:true}).count(),0);
 await page.goto(base+'/for-agents');await page.locator('#agent-query').fill('agent playground query');await page.getByRole('button',{name:'Run',exact:true}).click();await page.locator('pre[aria-label="API response"]').waitFor();assert.equal(searchParams.get('q'),'agent playground query');await page.getByRole('button',{name:'Copy response',exact:true}).click();assert.deepEqual(JSON.parse(await page.evaluate(()=>navigator.clipboard.readText())),pack);await audit('playground-desktop');await shot('product-agents-desktop.png');
 await page.goto(base+'/benchmarks');assert.equal(await page.locator('tbody tr').count(),3);await page.getByRole('button',{name:'Live run',exact:true}).first().click();await page.getByRole('heading',{name:/Live ·/}).waitFor();await audit('benchmarks-desktop');await shot('product-benchmarks-desktop.png');
 await page.unroute('**/api/search?**');
 await page.goto(base+'/claim-check');await page.getByRole('button',{name:'Check claim',exact:true}).click();await page.locator('.verdict').waitFor();assert.equal(await page.getByRole('meter',{name:'Verdict confidence',exact:true}).getAttribute('value'),'1');await page.getByRole('button',{name:'Copy share link',exact:true}).click();const claimShare=await page.evaluate(()=>navigator.clipboard.readText());
 await page.goto(base);await page.goto(claimShare);await page.locator('.verdict-supported').waitFor();await audit('claim-shared-desktop');await shot('product-claim-desktop.png');
 await page.goto(base+'/claim-check');await page.getByRole('button',{name:'Urban trees cool streets by providing shade.',exact:true}).first().click();await page.locator('.verdict-supported').waitFor();await page.getByRole('button',{name:'Clear checks',exact:true}).click();
 for (const route of ['/benchmarks','/for-agents','/claim-check']) {await page.setViewportSize({width:390,height:844});await page.goto(base+route);await audit('product-'+route+'-mobile');await shot('product-'+route.slice(1)+'-mobile.png');}
 report.productChecks='Controls propagated; share query auto-ran with filters; Markdown clipboard, JSON download, search history replay/clear, playground response copy, recorded/live benchmarks, exact claim snapshot and confidence meter, claim history replay/clear.';
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(base);assert.equal(await page.locator('.home-logo').evaluate(el=>getComputedStyle(el).animationName),'none');await page.keyboard.press('Tab');assert.equal(await page.locator('.skip-link').evaluate(el=>document.activeElement===el),true);await page.keyboard.press('Enter');assert.equal(await page.locator('main').evaluate(el=>document.activeElement===el),true);await page.locator('#query').focus();assert.equal(await page.locator('#query').evaluate(el=>getComputedStyle(el.closest('form')).outlineStyle),'solid');assert.equal(await page.locator('#query').evaluate(el=>getComputedStyle(el.closest('form')).outlineColor),'rgba(172, 91, 65, 0.58)');await audit('reduced-motion-keyboard-focus');
 const health=await context.request.get(base+'/api/health');assert.equal(health.status(),200);assert.equal((await health.json()).status,'ok');assert.equal(health.headers()['cache-control'],'no-store');
 const robots=await context.request.get(base+'/robots.txt');assert.match(await robots.text(),/Disallow: \/api\//);const sitemap=await context.request.get(base+'/sitemap.xml');assert.match(await sitemap.text(),/claim-check/);
 for(const property of ['og:title','og:image','twitter:card','twitter:image'])assert.ok(await page.locator(`meta[property="${property}"],meta[name="${property}"]`).getAttribute('content'));
 assert.equal(errors.length,0);report.endpointAndMetadataChecks='Health, no-store, robots, sitemap, OG/Twitter logo metadata and styled 404 passed.';
 fs.writeFileSync('evidence/product-browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks.length,errors,screenshots:report.screenshots},null,2));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
