import { verify } from '../../../lib/verify.ts';
import { validateQuery } from '../../../lib/search.ts';
import { errorResponse, validateSourceUrl } from '../../../lib/api.ts';
export const runtime='nodejs';
export async function POST(request: Request) {
  let claim: string, url: string | undefined;
  try {
    const text=await request.text(); if(text.length>10000) return Response.json({error:'Request body exceeds 10 KB.'},{status:413});
    const body: unknown=JSON.parse(text);
    if(!body || typeof body!=='object' || Array.isArray(body)) throw new Error('Send a JSON object with a claim and optional URL.');
    const input=body as Record<string,unknown>;
    claim=validateQuery(input.claim);url=input.url===undefined || input.url==='' ? undefined : validateSourceUrl(input.url);
  } catch(error) {return errorResponse(error);}
  try {return Response.json(await verify(claim,url));} catch(error) {return errorResponse(error,502);}
}
