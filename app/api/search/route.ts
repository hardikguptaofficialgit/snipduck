import { search, validateBudget, validateQuery } from '../../../lib/search.ts';
import { errorResponse } from '../../../lib/api.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request: Request) {
  const params=new URL(request.url).searchParams;
  try {const query=validateQuery(params.get('q')); const budget=validateBudget(params.get('budget') ?? 800);return Response.json(await search(query,budget));}
  catch(error) {return errorResponse(error);}
}
