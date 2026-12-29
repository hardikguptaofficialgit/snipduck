import { parsePublicUrl } from './http.ts';
import { isDemoUrl } from './demo.ts';
export function validateSourceUrl(value: unknown): string {
  if(typeof value!=='string' || value.length>2048) throw new Error('Enter a source URL of at most 2048 characters.');
  let url: URL;
  try {url=new URL(value);} catch {throw new Error('Use a valid http or https URL.');}
  if(isDemoUrl(url) && ['http:','https:'].includes(url.protocol)) return url.href;
  return parsePublicUrl(value).href;
}
export function errorResponse(error: unknown, status=400) {return Response.json({error:error instanceof Error ? error.message : 'Request failed.'},{status});}
