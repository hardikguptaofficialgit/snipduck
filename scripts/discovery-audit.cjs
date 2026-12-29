/* Optional: PLAYWRIGHT_MODULE=/path/to/playwright CHROME_PATH=/path/to/chrome node scripts/browser-audit.cjs */
// This Playwright version requires worker network instrumentation for offline emulation.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS ??= '1';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs');const assert=require('node:assert/strict');
const base=process.env.AUDIT_URL || 'http://localhost:3002';
(async()=>{
 const browserArgs=['--no-sandbox'];
 if(process.env.CHROME_PATH === '/opt/meta-chromium/chrome') { const policyPath='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';const policy=fs.readFileSync(policyPath);browserArgs.push(`--hatch-webgl-allowed-domains-file=${policyPath}`,`--hatch-webgl-allowed-domains-sha256=${require('node:crypto').createHash('sha256').update(policy).digest('hex')}`); }
 const profile=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'snipduck-discovery-audit-'));
 const context=await chromium.launchPersistentContext(profile,{headless:true,...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH}:{}),args:browserArgs,permissions:['clipboard-read','clipboard-write']});
 try {
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const sourceFiles=[]; for(const dir of ['app','components','public']) { for(const file of fs.readdirSync(dir,{recursive:true})) { const full=dir+'/'+file; if(/\.(css|tsx|svg)$/.test(file)) sourceFiles.push(full); } }
 const sourceViolations=sourceFiles.filter(file=>/(?<![\w-])(?:box-shadow|text-shadow|transform)\s*:|(?:gradient|drop-shadow)\s*\(/i.test(fs.readFileSync(file,'utf8')));assert.deepEqual(sourceViolations,[]);
 const report={sourceStyleAudit:{files:sourceFiles.length,violations:sourceViolations},recordedAt:new Date().toISOString(),server:'next start (production)',checks:[],screenshots:[],errors};
 async function audit(label){const info=await page.evaluate(()=>{const forbidden=[];for(const el of document.querySelectorAll('*'))for(const pseudo of [null,'::before','::after']){const c=getComputedStyle(el,pseudo);if(c.boxShadow!=='none'||c.textShadow!=='none'||/gradient/i.test(c.backgroundImage)||/drop-shadow/i.test(c.filter))forbidden.push({tag:el.tagName,class:String(el.className),pseudo,boxShadow:c.boxShadow,textShadow:c.textShadow,backgroundImage:c.backgroundImage,filter:c.filter});if((parseFloat(c.borderTopWidth)||parseFloat(c.borderRightWidth)||parseFloat(c.borderBottomWidth)||parseFloat(c.borderLeftWidth))>0)forbidden.push({tag:el.tagName,class:String(el.className),pseudo,border:c.border});if(c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0&&!el.matches(':focus-within'))forbidden.push({tag:el.tagName,class:String(el.className),pseudo,outline:c.outline});if(c.transform!=='none')forbidden.push({tag:el.tagName,class:String(el.className),pseudo,transform:c.transform});}return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,forbidden}});assert.equal(info.forbidden.length,0,JSON.stringify(info.forbidden));assert.ok(info.scrollWidth<=info.width,`${label} horizontal overflow: ${JSON.stringify(info)}`);report.checks.push({label,...info});}
 async function verifyGlass(){
  const styles=await page.evaluate(()=>{const bg=getComputedStyle(document.querySelector('.home-shell'),'::before');const logo=getComputedStyle(document.querySelector('.home-logo'));const glass=getComputedStyle(document.querySelector('.search-pill'));return {background:bg.backgroundImage,size:bg.backgroundSize,position:bg.position,logoRadius:logo.borderRadius,logoFill:logo.backgroundColor,glass:glass.backdropFilter,font:getComputedStyle(document.body).fontFamily}});
  assert.match(styles.background,/bg\.webp/);assert.equal(styles.size,'cover');assert.equal(styles.position,'fixed');assert.equal(styles.logoRadius,'50%');assert.equal(styles.logoFill,'rgba(0, 0, 0, 0)');assert.match(styles.glass,/blur\(24px\) saturate\(1.55\)/);report.glassStyles=styles;
 }
 async function interactions(label){
  for(const selector of ['.primary-button','.example-chips button','.search-result','.site-links a','.brand']){
   const el=page.locator(selector+':visible').first();if(!await el.count())continue;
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
  await page.locator('.home-logo').evaluate(el=>el.decode());await page.waitForTimeout(600);await verifyGlass();await interactions('home-'+name);await audit('home-'+name);await shot('discovery-home-'+name+'.png');
  await page.getByRole('button',{name:'Urban tree cooling',exact:true}).first().click();await page.locator('.search-result').first().waitFor();await page.waitForTimeout(1000);
  assert.equal(await page.locator('.search-result').count(),pack.results.length);await interactions('results-'+name);await audit('results-'+name);await shot('discovery-results-'+name+'.png');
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
 await page.goto(base+'/injection-lab');await page.getByRole('button',{name:'Run safety demo',exact:true}).click();await page.locator('.lab-comparison').waitFor();assert.match(await page.locator('.lab-before').innerText(),/5 suspicious blocks removed/);await page.locator('.flag-details summary').first().click();await audit('injection-before-after-mobile');await shot('discovery-injection-mobile.png');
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
 await page.goto(base);await page.getByRole('button',{name:'shared controls',exact:true}).waitFor();await shot('discovery-history-desktop.png');await page.getByRole('button',{name:'Clear history',exact:true}).click();assert.equal(await page.getByRole('button',{name:'shared controls',exact:true}).count(),0);
 await page.goto(base+'/for-agents');await page.locator('#agent-query').fill('agent playground query');await page.getByRole('button',{name:'Run',exact:true}).click();await page.locator('pre[aria-label="API response"]').waitFor();assert.equal(searchParams.get('q'),'agent playground query');await page.getByRole('button',{name:'Copy response',exact:true}).click();assert.deepEqual(JSON.parse(await page.evaluate(()=>navigator.clipboard.readText())),pack);await audit('playground-desktop');await shot('discovery-agents-desktop.png');
 await page.goto(base+'/benchmarks');assert.equal(await page.locator('tbody tr').count(),3);await page.getByRole('button',{name:'Live run',exact:true}).first().click();await page.getByRole('heading',{name:/Live ·/}).waitFor();await audit('benchmarks-desktop');await shot('discovery-benchmarks-desktop.png');
 await page.unroute('**/api/search?**');
 await page.goto(base+'/claim-check');await page.getByRole('button',{name:'Check claim',exact:true}).click();await page.locator('.verdict').waitFor();assert.equal(await page.getByRole('meter',{name:'Verdict confidence',exact:true}).getAttribute('value'),'1');await page.getByRole('button',{name:'Copy share link',exact:true}).click();const claimShare=await page.evaluate(()=>navigator.clipboard.readText());
 await page.goto(base);await page.goto(claimShare);await page.locator('.verdict-supported').waitFor();await audit('claim-shared-desktop');await shot('discovery-claim-desktop.png');
 await page.goto(base+'/claim-check');await page.getByRole('button',{name:'Urban trees cool streets by providing shade.',exact:true}).first().click();await page.locator('.verdict-supported').waitFor();await page.getByRole('button',{name:'Clear checks',exact:true}).click();
 for (const route of ['/benchmarks','/for-agents','/claim-check']) {await page.setViewportSize({width:390,height:844});await page.goto(base+route);await audit('discovery-'+route+'-mobile');await shot('discovery-'+route.slice(1)+'-mobile.png');}
 report.productChecks='Controls propagated; share query auto-ran with filters; Markdown clipboard, JSON download, search history replay/clear, playground response copy, recorded/live benchmarks, exact claim snapshot and confidence meter, claim history replay/clear.';
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto(base);assert.equal(await page.locator('.home-logo').evaluate(el=>getComputedStyle(el).animationName),'none');await page.keyboard.press('Tab');assert.equal(await page.locator('.skip-link').evaluate(el=>document.activeElement===el),true);await page.keyboard.press('Enter');assert.equal(await page.locator('main').evaluate(el=>document.activeElement===el),true);await page.locator('#query').focus();assert.equal(await page.locator('#query').evaluate(el=>getComputedStyle(el.closest('form')).outlineStyle),'solid');assert.equal(await page.locator('#query').evaluate(el=>getComputedStyle(el.closest('form')).outlineColor),'rgba(172, 91, 65, 0.58)');await audit('reduced-motion-keyboard-focus');
 // Discovery features and landing-only artwork, including direct results navigation.
 await page.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));
 for(const route of ['/claim-check','/injection-lab','/for-agents','/benchmarks','/missing-discovery-page','/?q=urban+trees']) {
  const requestedArtwork=[];
  const freshPage=await context.newPage();await freshPage.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));freshPage.on('request',request=>{if(request.url().includes('/bg.webp'))requestedArtwork.push(request.url());});
  await freshPage.goto(base+route);if(route.includes('?q='))await freshPage.locator('.search-result').first().waitFor();
  assert.equal(await freshPage.locator('.home-shell').count(),0);
  assert.equal(await freshPage.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(250, 246, 237)');
  assert.deepEqual(requestedArtwork,[],route+' must not request landing artwork');
  const art=await freshPage.evaluate(()=>Array.from(document.querySelectorAll('*')).flatMap(el=>[null,'::before','::after'].map(p=>getComputedStyle(el,p).backgroundImage)).filter(bg=>bg.includes('bg.webp')));
  assert.deepEqual(art,[]);report.checks.push({label:'landing-only-background-'+route,artworkRequests:0});await freshPage.close();
 }
 await page.setViewportSize({width:1440,height:1000});await page.goto(base+'/?q=urban+trees');await page.locator('.snip-summary').waitFor();
 const ordered=[...pack.results].sort((a,b)=>b.relevanceScore-a.relevanceScore);
 const summaryLinks=page.locator('.snip-summary a');assert.equal(await summaryLinks.count(),Math.min(3,pack.results.length));
 for(let i=0;i<await summaryLinks.count();i++) {assert.equal(await summaryLinks.nth(i).getAttribute('href'),ordered[i].url);assert.equal(await summaryLinks.nth(i).innerText(),`[${i+1}]`);assert.ok((await page.locator('.snip-summary').innerText()).includes(ordered[i].quote.split(/\r?\n/).find(line=>line.trim())));}
 const summaryText=await page.locator('.snip-summary').innerText();
 for(const mode of ['freshest','sources','relevance']) {await page.locator('#result-sort').selectOption(mode);assert.equal(await page.locator('.search-result').count(),pack.results.length);assert.equal(await page.locator('.snip-summary').innerText(),summaryText);await audit('sort-'+mode);}
 await page.locator('.why-quote summary').first().click();assert.ok(await page.locator('.why-quote mark').count());
 assert.equal(await page.locator('.why-quote blockquote').first().innerText(),ordered[0].quote);
 await audit('highlight-explanation');await shot('discovery-why-quote-desktop.png');
 await page.goto(base);await page.locator('#query').fill('heat');await page.locator('#query-suggestions').waitFor();
 await page.locator('#query').press('ArrowDown');assert.equal(await page.locator('#query').getAttribute('aria-activedescendant'),'suggestion-0');
 await page.locator('#query').press('Enter');await page.locator('.search-result').first().waitFor();assert.equal(await page.locator('#query').inputValue(),'Heat pump efficiency');
 await page.goto(base);await page.locator('#query').fill('heat');assert.equal(await page.getByRole('option').first().innerText(),'Heat pump efficiency\nRecent');
 await page.locator('#query').press('Escape');assert.equal(await page.locator('#query-suggestions').count(),0);
 await page.locator('#query').fill('typing?');await page.locator('#query').press('?');assert.equal(await page.locator('dialog[open]').count(),0);
 await page.locator('#query').blur();await page.keyboard.press('?');await page.getByRole('dialog').waitFor();await audit('shortcuts-dialog');await shot('discovery-shortcuts-desktop.png');await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);
 await page.keyboard.press('/');assert.equal(await page.locator('#query').evaluate(el=>el===document.activeElement),true);
 report.checks.push({label:'summary-citations-sort-highlight-autocomplete-shortcuts',passed:true});
 const manifestResponse=await context.request.get(base+'/manifest.webmanifest');assert.equal(manifestResponse.status(),200);const manifest=await manifestResponse.json();assert.equal(manifest.display,'standalone');assert.equal(manifest.theme_color,'#faf6ed');
 for(const icon of manifest.icons){const response=await context.request.get(base+icon.src);assert.equal(response.status(),200);assert.match(response.headers()['content-type'],/image\/png/);}
 assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#faf6ed');
 await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Service worker not ready')),10000))]));
 const cdp=await context.newCDPSession(page);const installability=await cdp.send('Page.getInstallabilityErrors');assert.deepEqual(installability.installabilityErrors,[]);report.pwa={manifest,installability};
 await context.setOffline(true);await page.goto(base+'/offline-check');await page.getByText('You’re offline.').waitFor();await audit('pwa-offline');await context.setOffline(false);await page.goto(base);
 report.checks.push({label:'pwa-manifest-icons-theme-installability-offline',passed:true});
 const health=await context.request.get(base+'/api/health');assert.equal(health.status(),200);assert.equal((await health.json()).status,'ok');assert.equal(health.headers()['cache-control'],'no-store');
 const robots=await context.request.get(base+'/robots.txt');assert.match(await robots.text(),/Disallow: \/api\//);const sitemap=await context.request.get(base+'/sitemap.xml');assert.match(await sitemap.text(),/claim-check/);
 for(const property of ['og:title','og:image','twitter:card','twitter:image'])assert.ok(await page.locator(`meta[property="${property}"],meta[name="${property}"]`).getAttribute('content'));
 assert.equal(errors.length,0);report.endpointAndMetadataChecks='Health, no-store, robots, sitemap, OG/Twitter logo metadata and styled 404 passed.';
 fs.writeFileSync('evidence/discovery-browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks.length,errors,screenshots:report.screenshots},null,2));
 } finally {await context.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
