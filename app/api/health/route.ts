export const runtime='nodejs';
export const dynamic='force-dynamic';
// Liveness only: never spends provider requests or exposes environment details.
export function GET() {
  return Response.json({status:'ok',service:'snipduck',version:'1.0.0'},{headers:{'Cache-Control':'no-store'}});
}
