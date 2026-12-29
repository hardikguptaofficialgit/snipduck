import { parsePublicUrl } from './http.ts';
import { isDemoUrl } from './demo.ts';
export function validateSourceUrl(value: unknown): string {
  if(typeof value!=='string' || value.length>2048) throw new Error('Enter a source URL of at most 2048 characters.');
  let url: URL;
  try {url=new URL(value);} catch {throw new Error('Use a valid http or https URL.');}
  if(isDemoUrl(url) && ['http:','https:'].includes(url.protocol)) return url.href;
  return parsePublicUrl(value).href;
}
export function errorResponse(error: unknown, status=400) {
  const message=error instanceof Error ? error.message : 'Request failed. Please try again.';
  return Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
}
export function evidenceResponse(data: {results: unknown[]}) {
  // Do not cache provider failures: an empty pack should be retried.
  return Response.json(data,{headers:{'Cache-Control':data.results.length ? 'private, max-age=60, stale-while-revalidate=240' : 'no-store'}});
}
export class RequestTimeoutError extends Error {
  constructor() {super('This request took too long. Please try again in a moment.');}
}
export async function withTimeout<T>(work: Promise<T>, milliseconds=30000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {return await Promise.race([work,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new RequestTimeoutError()),milliseconds);})]);}
  finally {clearTimeout(timer);}
}
export async function readJsonBody(request: Request): Promise<unknown> {
  if(Number(request.headers.get('content-length'))>10000) throw new RangeError('Request body exceeds 10 KB.');
  const reader=request.body?.getReader();
  if(!reader) throw new Error('Send a JSON object with a claim and optional URL.');
  const chunks: Uint8Array[]=[];let bytes=0;const deadline=Date.now()+5000;
  try {
    while(true) {
      const {done,value}=await withTimeout(reader.read(),Math.max(1,deadline-Date.now()));
      if(done) break;
      bytes+=value.byteLength;
      if(bytes>10000) throw new RangeError('Request body exceeds 10 KB.');
      chunks.push(value);
    }
    try {return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
    catch {throw new Error('That JSON could not be read. Send an object with a claim and optional URL.');}
  } finally {void reader.cancel().catch(()=>{});reader.releaseLock();}
}
