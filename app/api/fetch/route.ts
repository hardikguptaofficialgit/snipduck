import { fetchEvidence, validateBudget, validateQuery } from '../../../lib/search.ts';
import { errorResponse, validateSourceUrl } from '../../../lib/api.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request: Request) {
  const params=new URL(request.url).searchParams;
  let query: string, url: string, budget: number;
  try {query=validateQuery(params.get('q'));url=validateSourceUrl(params.get('url'));budget=validateBudget(params.get('budget') ?? 800);} catch(error) {return errorResponse(error);}
  try {return Response.json(await fetchEvidence(url,query,budget));} catch(error) {return errorResponse(error,502);}
}
