import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import http from 'node:http';
import https from 'node:https';
const ACCEPT='text/html,application/xhtml+xml,application/json,application/rss+xml,application/xml,text/xml,text/plain;q=0.8';
const TEXT_CONTENT_TYPE=/^(?:text\/(?:html|plain|xml)|application\/(?:xhtml\+xml|rss\+xml|xml|json))(?:\s*;|$)/i;
export const USER_AGENT='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SnipDuck/1.0';
export function isPublicAddress(ip: string): boolean {
  const normalized=ip.toLowerCase();
  if(isIP(normalized)===4) {
    const [a,b]=normalized.split('.').map(Number);
    return !(a===0 || a===10 || a===127 || a>=224 || (a===100 && b>=64 && b<=127) || (a===169 && b===254) || (a===172 && b>=16 && b<=31) || (a===192 && (b===168 || b===0 || b===2)) || (a===198 && (b===18 || b===19 || b===51)) || (a===203 && b===0));
  }
  // Public global-unicast IPv6 only; mapped IPv4 and local/reserved ranges are excluded.
  return isIP(normalized)===6 && /^[23]/.test(normalized) && !normalized.startsWith('2001:db8:') && !normalized.startsWith('2001:0:') && !normalized.startsWith('2002:');
}
export function parsePublicUrl(value: string): URL {
  let url: URL;
  try { url=new URL(value); } catch { throw new Error('Use a valid http or https URL.'); }
  if(!['http:','https:'].includes(url.protocol) || url.username || url.password || (url.port && !['80','443'].includes(url.port))) throw new Error('Only public HTTP(S) URLs on standard ports are allowed.');
  const host=url.hostname.replace(/^\[|\]$/g,'').replace(/\.+$/,'');
  if(host==='localhost' || host.endsWith('.localhost') || host.endsWith('.local') || (isIP(host) && !isPublicAddress(host))) throw new Error('Private and reserved network addresses are not allowed.');
  return url;
}
export function useProxyFetch(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.http_proxy?.trim() || env.HTTP_PROXY?.trim() || env.https_proxy?.trim() || env.HTTPS_PROXY?.trim());
}
const directHttpAgent=new http.Agent({keepAlive:true,proxyEnv:{NODE_ENV:process.env.NODE_ENV}});
const directHttpsAgent=new https.Agent({keepAlive:true,proxyEnv:{NODE_ENV:process.env.NODE_ENV}});
let proxyConfigured=false;
async function fetchViaProxy(url: URL, redirects: number, deadline: number): Promise<{html:string;url:string}> {
  if(!proxyConfigured) {
    // Explicitly enable Node's proxy dispatcher even without NODE_USE_ENV_PROXY.
    // Never bypass the trusted egress proxy via NO_PROXY: it owns DNS/IP policy.
    const httpProxy=process.env.http_proxy?.trim() || process.env.HTTP_PROXY?.trim();
    const httpsProxy=process.env.https_proxy?.trim() || process.env.HTTPS_PROXY?.trim();
    // A single configured proxy covers both schemes, including redirect changes.
    http.setGlobalProxyFromEnv({NODE_ENV:process.env.NODE_ENV,http_proxy:httpProxy || httpsProxy,https_proxy:httpsProxy || httpProxy,NO_PROXY:'',no_proxy:''});
    proxyConfigured=true;
  }
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(new Error('Source request timed out.')),Math.max(1,deadline-Date.now()));
  try {
    const response=await fetch(url,{redirect:'manual',signal:controller.signal,headers:{'User-Agent':USER_AGENT,'Accept':ACCEPT,'Accept-Encoding':'identity'}});
    const location=response.headers.get('location');
    if(response.status>=300 && response.status<400 && location) {
      await response.body?.cancel();
      return fetchHtml(new URL(location,url).href,redirects+1,deadline);
    }
    if(!response.ok) {await response.body?.cancel();throw new Error(`Source returned HTTP ${response.status}.`);}
    if(!TEXT_CONTENT_TYPE.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel();throw new Error('Source is not an HTML, XML, JSON or text page.');
    }
    const chunks: Uint8Array[]=[];let length=0;
    const reader=response.body?.getReader();
    try {
      if(reader) while(true) {
        const {done,value}=await reader.read();if(done) break;
        length+=value.length;
        if(length>2_000_000) {controller.abort();throw new Error('Source exceeds the 2 MB page limit.');}
        chunks.push(value);
      }
    } finally {reader?.releaseLock();}
    return {html:Buffer.concat(chunks).toString('utf8'),url:url.href};
  } finally {clearTimeout(timeout);}
}
export async function fetchHtml(value: string, redirects=0, deadline=Date.now()+10000): Promise<{html:string;url:string}> {
  if(redirects>4) throw new Error('Too many redirects.');
  const url=parsePublicUrl(value);
  const host=url.hostname.replace(/^\[|\]$/g,'');
  const remaining=()=>Math.max(1,deadline-Date.now());
  if(Date.now()>=deadline) throw new Error('Source request timed out.');
  // Only operator-configured proxies may resolve public hostnames on our behalf.
  // Direct production connections retain validated, pinned DNS below.
  if(useProxyFetch()) return fetchViaProxy(url,redirects,deadline);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const addresses = await Promise.race([lookup(host,{all:true}),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('DNS lookup timed out.')),remaining());})]).finally(()=>clearTimeout(timer));
  if(!addresses.length || addresses.some(a=>!isPublicAddress(a.address))) throw new Error('Source resolves to a private or reserved network address.');
  const pinned=addresses[0];
  const response=await new Promise<{html:string;location?:string;status:number}>((resolve,reject)=>{
    const request=(url.protocol==='https:' ? https : http).get(url,{
      agent:url.protocol==='https:' ? directHttpsAgent : directHttpAgent,
      headers:{'User-Agent':USER_AGENT,'Accept':ACCEPT,'Accept-Encoding':'identity'},
      // Pin the validated address, preventing DNS rebinding between validation and connection.
      lookup:((_hostname: string,_options: unknown,callback: (error: Error|null,address: unknown,family?: number)=>void)=>callback(null,[{address:pinned.address,family:pinned.family}])) as http.RequestOptions['lookup']
    },res=>{
      const status=res.statusCode ?? 0;
      if(status>=300 && status<400 && res.headers.location) {res.resume(); resolve({html:'',location:res.headers.location,status}); return;}
      if(status<200 || status>=300) {res.resume(); reject(new Error(`Source returned HTTP ${status}.`));return;}
      if(!TEXT_CONTENT_TYPE.test(res.headers['content-type'] ?? '')) {res.resume();reject(new Error('Source is not an HTML, XML, JSON or text page.'));return;}
      const chunks: Buffer[]=[]; let length=0;
      res.on('data',(chunk: Buffer)=>{length+=chunk.length; if(length>2_000_000) request.destroy(new Error('Source exceeds the 2 MB page limit.')); else chunks.push(chunk);});
      res.on('end',()=>resolve({html:Buffer.concat(chunks).toString('utf8'),status}));
      res.on('error',reject);
    });
    const timeout=setTimeout(()=>request.destroy(new Error('Source request timed out.')),remaining());
    request.on('error',reject); request.on('close',()=>clearTimeout(timeout));
  });
  if(response.location) return fetchHtml(new URL(response.location,url).href,redirects+1,deadline);
  return {html:response.html,url:url.href};
}
