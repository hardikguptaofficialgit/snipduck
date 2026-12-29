import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { fetchHtml, useProxyFetch } from '../lib/http.ts';

const proxyKeys=['HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy','ALL_PROXY','all_proxy','NO_PROXY','no_proxy'];
function proxyEnv(t, values={}) {
 const saved=Object.fromEntries(proxyKeys.map(key=>[key,process.env[key]]));
 for(const key of proxyKeys) delete process.env[key];
 Object.assign(process.env,values);
 t.after(()=>{for(const key of proxyKeys) {if(saved[key]===undefined) delete process.env[key];else process.env[key]=saved[key];}});
}
function stubFetch(t, handler) {
 t.mock.method(http,'setGlobalProxyFromEnv',env=>{assert.equal(env.NO_PROXY,'');assert.equal(env.no_proxy,'');assert.equal(env.http_proxy,'http://proxy:3128');assert.equal(env.https_proxy,'http://proxy:3128');return ()=>{};});
 return t.mock.method(globalThis,'fetch',handler);
}

test('proxy decision uses HTTP(S) proxy variables only, including lowercase',()=>{
 for(const key of ['HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy']) assert.equal(useProxyFetch({[key]:'http://proxy:3128'}),true,key);
 for(const env of [{},{HTTP_PROXY:''},{HTTPS_PROXY:'  '},{ALL_PROXY:'http://proxy:3128'},{NODE_USE_ENV_PROXY:'1'}]) assert.equal(useProxyFetch(env),false);
});
test('proxy path fetches a validated hostname without local DNS and configures the proxy',async t=>{
 proxyEnv(t,{HTTPS_PROXY:'http://proxy:3128',NO_PROXY:'*'});
 const mocked=stubFetch(t,async (url,options)=>{
  assert.equal(url.hostname,'public-name.invalid');assert.equal(options.redirect,'manual');assert.ok(options.signal);
  return new Response('<p>Live text</p>',{headers:{'content-type':'text/html'}});
 });
 assert.deepEqual(await fetchHtml('https://public-name.invalid/page'),{html:'<p>Live text</p>',url:'https://public-name.invalid/page'});
 assert.equal(mocked.mock.callCount(),1);
});
test('proxy path accepts RSS/XML/JSON response types and advertises them in Accept',async t=>{
 proxyEnv(t,{HTTPS_PROXY:'http://proxy:3128'});
 const xml='<rss><channel /></rss>';
 const mocked=stubFetch(t,async()=>new Response(xml));
 for(const type of ['application/rss+xml; charset=utf-8','application/xml','text/xml; charset=UTF-8','application/json; charset=utf-8']) {
  mocked.mock.mockImplementation(async(_url,options)=>{
   assert.match(options.headers.Accept,/application\/rss\+xml/);assert.match(options.headers.Accept,/application\/json/);
   return new Response(xml,{headers:{'content-type':type}});
  });
  assert.equal((await fetchHtml('https://www.bing.com/search?q=trees&format=rss')).html,xml);
 }
});
test('direct pinned connections accept RSS/XML/JSON response types',async t=>{
 proxyEnv(t);
 t.mock.method(dns,'lookup',async()=>[{address:'93.184.216.34',family:4}]);
 syncBuiltinESMExports();
 t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 let contentType='';
 t.mock.method(https,'get',(_url,options,callback)=>{
  assert.match(options.headers.Accept,/application\/rss\+xml/);assert.match(options.headers.Accept,/application\/json/);
  const request=new EventEmitter();
  queueMicrotask(()=>{
   const response=new EventEmitter();response.statusCode=200;response.headers={'content-type':contentType};
   callback(response);response.emit('data',Buffer.from('<rss><channel /></rss>'));response.emit('end');request.emit('close');
  });
  return request;
 });
 for(const type of ['application/rss+xml; charset=utf-8','application/xml','text/xml; charset=UTF-8','application/json; charset=utf-8']) {
  contentType=type;assert.equal((await fetchHtml('https://www.bing.com/search?q=trees&format=rss')).html,'<rss><channel /></rss>');
 }
});
test('proxy path rejects local names, private/reserved literals and unsafe URLs before fetch',async t=>{
 proxyEnv(t,{HTTP_PROXY:'http://proxy:3128'});
 const mocked=stubFetch(t,()=>{throw new Error('Unexpected network call');});
 for(const url of ['http://localhost','http://localhost.','http://foo.local','http://foo.local.','http://x.localhost','http://10.0.0.1','http://[::1]','http://[::ffff:127.0.0.1]','http://198.19.0.1','http://0x7f000001','file:///etc/passwd','ftp://example.com','https://a:b@example.com','https://example.com:8080']) await assert.rejects(fetchHtml(url),undefined,url);
 assert.equal(mocked.mock.callCount(),0);
});
test('proxy redirects are manual and revalidate every destination',async t=>{
 proxyEnv(t,{HTTPS_PROXY:'http://proxy:3128'});
 const mocked=stubFetch(t,async url=>new Response(null,{status:302,headers:{location:url.pathname==='/start'?'/next':'http://169.254.169.254/latest/meta-data/'}}));
 await assert.rejects(fetchHtml('https://public-name.invalid/start'),/Private and reserved/);
 assert.equal(mocked.mock.callCount(),2);
});
test('proxy path enforces status, content type, size, redirect count and deadline',async t=>{
 proxyEnv(t,{HTTPS_PROXY:'http://proxy:3128'});
 const mocked=stubFetch(t,async()=>new Response('Unavailable',{status:503}));
 await assert.rejects(fetchHtml('https://public-name.invalid'),/HTTP 503/);
 mocked.mock.mockImplementation(async()=>new Response('pdf',{headers:{'content-type':'application/pdf'}}));
 await assert.rejects(fetchHtml('https://public-name.invalid'),/not an HTML/);
 mocked.mock.mockImplementation(async()=>new Response('x'.repeat(2_000_001),{headers:{'content-type':'text/plain'}}));
 await assert.rejects(fetchHtml('https://public-name.invalid'),/2 MB/);
 mocked.mock.mockImplementation(async()=>new Response(null,{status:302,headers:{location:'/loop'}}));
 await assert.rejects(fetchHtml('https://public-name.invalid'),/Too many redirects/);
 await assert.rejects(fetchHtml('https://public-name.invalid',0,Date.now()-1),/timed out/);
 mocked.mock.mockImplementation(async(_url,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true})));
 await assert.rejects(fetchHtml('https://public-name.invalid',0,Date.now()+20),/timed out/);
});
test('without a proxy, DNS containing reserved addresses is rejected before global fetch',async t=>{
 proxyEnv(t);
 t.mock.method(dns,'lookup',async()=>[{address:'93.184.216.34',family:4},{address:'198.19.0.2',family:4}]);
 syncBuiltinESMExports();
 t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 const mocked=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected global fetch');});
 await assert.rejects(fetchHtml('https://public-name.invalid'),/resolves to a private or reserved/);
 assert.equal(mocked.mock.callCount(),0);
});
test('without a proxy, public DNS is pinned on the direct connection',async t=>{
 proxyEnv(t);
 const lookup=t.mock.method(dns,'lookup',async()=>[{address:'93.184.216.34',family:4}]);
 syncBuiltinESMExports();
 t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports();});
 const mocked=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected global fetch');});
 t.mock.method(https,'get',(url,options,callback)=>{
  assert.equal(url.hostname,'public-name.invalid');
  assert.equal(options.agent.options.proxyEnv.HTTPS_PROXY,undefined);
  options.lookup('public-name.invalid',{all:true},(error,addresses)=>{
   assert.equal(error,null);assert.deepEqual(addresses,[{address:'93.184.216.34',family:4}]);
  });
  const request=new EventEmitter();
  queueMicrotask(()=>{
   const response=new EventEmitter();response.statusCode=200;response.headers={'content-type':'text/html'};
   callback(response);response.emit('data',Buffer.from('<p>Pinned text</p>'));response.emit('end');request.emit('close');
  });
  return request;
 });
 assert.equal((await fetchHtml('https://public-name.invalid')).html,'<p>Pinned text</p>');
 assert.equal(lookup.mock.callCount(),1);assert.equal(mocked.mock.callCount(),0);
});
