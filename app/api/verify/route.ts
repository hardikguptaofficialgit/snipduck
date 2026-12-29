import { verify } from '../../../lib/verify.ts';
import { validateQuery } from '../../../lib/search.ts';
import { errorResponse, readJsonBody, RequestTimeoutError, validateSourceUrl, withTimeout } from '../../../lib/api.ts';
export const runtime='nodejs';
export async function POST(request: Request) {
  let claim: string, url: string | undefined;
  try {
    const body: unknown=await readJsonBody(request);
    if(!body || typeof body!=='object' || Array.isArray(body)) throw new Error('Send a JSON object with a claim and optional URL.');
    const input=body as Record<string,unknown>;
    claim=validateQuery(input.claim);url=input.url===undefined || input.url==='' ? undefined : validateSourceUrl(input.url);
  } catch(error) {return errorResponse(error,error instanceof RangeError ? 413 : error instanceof RequestTimeoutError ? 408 : 400);}
  try {return Response.json(await withTimeout(verify(claim,url)),{headers:{'Cache-Control':'no-store'}});} catch(error) {return errorResponse(error,error instanceof RequestTimeoutError ? 504 : 502);}
}
