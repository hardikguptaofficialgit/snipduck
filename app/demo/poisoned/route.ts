import { DEMO_HTML } from '../../../lib/demo.ts';
export function GET() {return new Response(DEMO_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});}
