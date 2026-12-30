/* Run against next start with PLAYWRIGHT_MODULE, CHROME_PATH and optional AUDIT_URL. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const base=process.env.AUDIT_URL || 'http://localhost:3002';
(async()=>{
 const args=['--no-sandbox'];
 if(process.env.CHROME_PATH==='/opt/meta-chromium/chrome'){
  const path='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
  args.push(`--hatch-webgl-allowed-domains-file=${path}`,`--hatch-webgl-allowed-domains-sha256=${require('node:crypto').createHash('sha256').update(fs.readFileSync(path)).digest('hex')}`);
 }
 const browser=await chromium.launch({headless:true,args,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const report={recordedAt:new Date().toISOString(),server:'next start (production)',checks:[],screenshots:[],errors:[],artworkRequests:[],resultsEvidence:'Browser-only replay of preserved live response from evidence/snipduck-browser.json. Production retrieval is unchanged.'};
 try{
  const context=await browser.newContext();
  const pack=JSON.parse(fs.readFileSync('evidence/snipduck-browser.json')).liveSearch.pack;
  await context.route('**/api/search?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(pack)}));
  context.on('request',r=>{if(new URL(r.url()).pathname==='/bg.webp')report.artworkRequests.push(r.url());});
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  async function audit(label,landing=false){
   const info=await page.evaluate(()=>{
    const forbidden=[];
    for(const el of document.querySelectorAll('*'))for(const pseudo of [null,'::before','::after']){
     const c=getComputedStyle(el,pseudo);
     if(c.boxShadow!=='none'||c.textShadow!=='none'||c.backgroundImage!=='none'||/drop-shadow/i.test(c.filter)||c.transform!=='none'||[c.borderTopWidth,c.borderBottomWidth,c.borderLeftWidth,c.borderRightWidth].some(w=>parseFloat(w)>0))forbidden.push({tag:el.tagName,class:String(el.className),pseudo});
    }
    const snow=document.querySelector('.snowfall');const flake=snow.firstElementChild;const c=getComputedStyle(flake);
    const home=document.querySelector('.home-shell');
    const mounds=home?['::before','::after'].map(p=>{const s=getComputedStyle(home,p);return {content:s.content,bottom:s.bottom,background:s.backgroundColor,height:s.height}}):[];
    const glass=document.querySelector('.search-pill,.lab-panel,.code-panel,.benchmark-table');
    return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,base:getComputedStyle(document.body).backgroundColor,forbidden,snow:{count:snow.children.length,hidden:snow.getAttribute('aria-hidden'),pointerEvents:getComputedStyle(snow).pointerEvents,animation:c.animationName,duration:c.animationDuration},mounds,glass:glass?getComputedStyle(glass).backdropFilter:null};
   });
   assert.deepEqual(info.forbidden,[],label);assert.ok(info.scrollWidth<=info.width,label+' overflow');assert.equal(info.base,'rgb(250, 246, 237)');
   assert.equal(info.snow.count,36);assert.equal(info.snow.hidden,'true');assert.equal(info.snow.pointerEvents,'none');assert.equal(info.snow.animation,'snow-fall');assert.ok(parseFloat(info.snow.duration)>=28);
   assert.equal(info.mounds.length,landing?2:0);for(const mound of info.mounds){assert.equal(mound.content,'""');assert.equal(mound.bottom,'0px');}
   if(info.glass)assert.match(info.glass,/blur\(24px\) saturate\(1.55\)/);
   report.checks.push({label,...info});
  }
  for(const [device,width,height] of [['desktop',1440,1000],['mobile',390,844]]){
   await page.setViewportSize({width,height});await page.goto(base);await page.locator('.home-logo').evaluate(el=>el.decode());await page.waitForTimeout(600);
   await audit('landing-'+device,true);
   const logo=await page.locator('.home-logo').boundingBox();assert.ok(Math.abs(logo.x+logo.width/2-width/2)<1);
   for(const [name,url] of [['landing','/'],['results','/?q=urban+trees']]){
    if(name==='results'){await page.goto(base+url);await page.locator('.token-summary').waitFor();await audit('results-'+device);}
    await page.locator('.search-pill .primary-button').hover();assert.equal(await page.locator('.search-pill .primary-button').evaluate(el=>getComputedStyle(el).transform),'none');
    await page.mouse.move(0,0);await page.screenshot({path:`evidence/simple-snow-${name}-${device}.png`,fullPage:true});report.screenshots.push(`simple-snow-${name}-${device}.png`);
   }
  }
  for(const width of [320,360,768,1024,1440]){
   await page.setViewportSize({width,height:900});
   for(const route of ['/','/?q=urban+trees','/claim-check','/injection-lab','/for-agents','/benchmarks','/offline.html','/missing-snow-page']){
    await page.goto(base+route);if(route.includes('?q='))await page.locator('.token-summary').waitFor();await audit(route+'-'+width,route==='/');
   }
  }
  await page.goto(base);const flake=page.locator('.snowfall span').first();const before=await flake.evaluate(el=>getComputedStyle(el).top);await page.waitForTimeout(250);assert.notEqual(await flake.evaluate(el=>getComputedStyle(el).top),before);report.checks.push({label:'snow-falls-slowly',passed:true});
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const route of ['/','/?q=urban+trees','/claim-check','/offline.html']){
   await page.goto(base+route);assert.equal(await flake.evaluate(el=>getComputedStyle(el).animationName),'none');const top=await flake.evaluate(el=>getComputedStyle(el).top);await page.waitForTimeout(200);assert.equal(await flake.evaluate(el=>getComputedStyle(el).top),top);report.checks.push({label:'reduced-motion-static-snow-'+route,passed:true});
  }
  await page.goto(base);await page.keyboard.press('Tab');assert.equal(await page.locator('.skip-link').evaluate(el=>document.activeElement===el),true);await page.keyboard.press('Enter');assert.equal(await page.locator('main').evaluate(el=>document.activeElement===el),true);await page.locator('#query').focus();assert.equal(await page.locator('.search-pill').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');report.checks.push({label:'keyboard-skip-and-search-focus',passed:true});
  assert.deepEqual(report.artworkRequests,[]);assert.deepEqual(report.errors,[]);
  fs.writeFileSync('evidence/simple-snow-browser.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checks:report.checks.length,screenshots:report.screenshots.length,errors:report.errors,artworkRequests:report.artworkRequests}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
