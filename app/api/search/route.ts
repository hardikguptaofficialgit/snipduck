import { search, validateBudget, validateQuery } from '../../../lib/search.ts';
import { errorResponse, evidenceResponse, RequestTimeoutError, withTimeout } from '../../../lib/api.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request: Request) {
  const params=new URL(request.url).searchParams;
  let query: string, budget: number;
  try {query=validateQuery(params.get('q'));budget=validateBudget(params.get('budget') ?? 800);}
  catch(error) {return errorResponse(error);}
  try {return evidenceResponse(await withTimeout(search(query,budget)));}
  catch(error) {return errorResponse(error,error instanceof RequestTimeoutError ? 504 : 502);}
}
