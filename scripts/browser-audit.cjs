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
 const sourceViolations=sourceFiles.filter(file=>/(?:box-shadow|text-shadow)\s*:|(?:gradient|drop-shadow)\s*\(/i.test(fs.readFileSync(file,'utf8')));assert.deepEqual(sourceViolations,[]);
 const report={sourceStyleAudit:{files:sourceFiles.length,violations:sourceViolations},recordedAt:new Date().toISOString(),server:'next start (production)',checks:[],screenshots:[],errors};
 async function audit(label){const info=await page.evaluate(()=>{const forbidden=[];for(const el of document.querySelectorAll('*'))for(const pseudo of [null,'::before','::after']){const c=getComputedStyle(el,pseudo);if(c.boxShadow!=='none'||c.textShadow!=='none'||/gradient/i.test(c.backgroundImage)||/drop-shadow/i.test(c.filter))forbidden.push({tag:el.tagName,class:String(el.className),pseudo,boxShadow:c.boxShadow,textShadow:c.textShadow,backgroundImage:c.backgroundImage,filter:c.filter});}return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,forbidden}});assert.equal(info.forbidden.length,0,JSON.stringify(info.forbidden));assert.ok(info.scrollWidth<=info.width,`${label} horizontal overflow: ${JSON.stringify(info)}`);report.checks.push({label,...info});}
 async function shot(name){await page.screenshot({path:'evidence/'+name,fullPage:true});report.screenshots.push(name)}
 const prior=JSON.parse(fs.readFileSync('evidence/snipduck-browser.json'));
 const pack=prior.liveSearch.pack;
 assert.ok(pack.results.length);report.resultsScreenshotSource='Browser-only replay of the preserved live production response in evidence/snipduck-browser.json. App/API retrieval remains real.';report.liveResponseCapturedAt=prior.liveResponseCapturedAt||prior.recordedAt;
 await page.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));
 for(const [name,width,height] of [['desktop',1440,1000],['mobile',390,844]]){
  await page.setViewportSize({width,height});await page.goto(base);await page.locator('.home-logo').waitFor();
  assert.match(await page.title(),/SnipDuck/);assert.equal(await page.locator('main form').count(),1);
  await audit('home-'+name);await shot('premium-home-'+name+'.png');
  await page.getByRole('button',{name:'Urban tree cooling',exact:true}).click();await page.locator('.search-result').first().waitFor();await page.waitForTimeout(1000);
  assert.equal(await page.locator('.search-result').count(),pack.results.length);await audit('results-'+name);await shot('premium-results-'+name+'.png');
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
 await page.goto(base+'/injection-lab');await page.getByRole('button',{name:'Run safety demo',exact:true}).click();await page.locator('.lab-comparison').waitFor();assert.match(await page.locator('.lab-before').innerText(),/5 suspicious blocks removed/);await page.locator('.flag-details summary').first().click();await audit('injection-before-after-mobile');await shot('premium-injection-mobile.png');
 await page.goto(base+'/for-agents');for(const tab of ['curl','MCP config']){await page.getByRole('button',{name:tab,exact:true}).click();await page.getByRole('button',{name:'Copy '+tab,exact:true}).click();await page.getByRole('status').filter({hasText:'✓ Copied'}).waitFor();assert.ok(await page.evaluate(()=>navigator.clipboard.readText()));}await audit('agents-copy-mobile');
 for(const width of [320,360,768,1024,1440]){await page.setViewportSize({width,height:900});for(const route of ['/','/claim-check','/injection-lab','/for-agents','/missing-premium-page']){const response=await page.goto(base+route);if(route.includes('missing'))assert.equal(response.status(),404);await audit(route+'-width-'+width)}
  await page.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));await page.goto(base+'/?q=urban+trees');await page.locator('.search-result').first().waitFor();await audit('results-width-'+width);await page.unroute('**/api/search?**');
 }
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(base);assert.equal(await page.locator('.home-logo').evaluate(el=>getComputedStyle(el).animationName),'none');await page.keyboard.press('Tab');assert.equal(await page.locator('.skip-link').evaluate(el=>document.activeElement===el),true);await page.keyboard.press('Enter');assert.equal(await page.locator('main').evaluate(el=>document.activeElement===el),true);await page.locator('#query').focus();assert.equal(await page.locator('#query').evaluate(el=>getComputedStyle(el.closest('form')).borderLeftColor),'rgb(185, 114, 86)');await audit('reduced-motion-keyboard-focus');
 const health=await context.request.get(base+'/api/health');assert.equal(health.status(),200);assert.equal((await health.json()).status,'ok');assert.equal(health.headers()['cache-control'],'no-store');
 const robots=await context.request.get(base+'/robots.txt');assert.match(await robots.text(),/Disallow: \/api\//);const sitemap=await context.request.get(base+'/sitemap.xml');assert.match(await sitemap.text(),/claim-check/);
 for(const property of ['og:title','og:image','twitter:card','twitter:image'])assert.ok(await page.locator(`meta[property="${property}"],meta[name="${property}"]`).getAttribute('content'));
 assert.equal(errors.length,0);report.endpointAndMetadataChecks='Health, no-store, robots, sitemap, OG/Twitter logo metadata and styled 404 passed.';
 fs.writeFileSync('evidence/premium-browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks.length,errors,screenshots:report.screenshots},null,2));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
