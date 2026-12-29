#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { search, validateBudget, validateQuery, validateFilters } from '../lib/search.ts';
import { verify } from '../lib/verify.ts';
import { validateSourceUrl } from '../lib/api.ts';
const tools = [
  { name:'snipduck_search', description:'Search the web for exact, injection-filtered quotes within a token budget. Returns provenance, dates, savings and warnings.', inputSchema:{type:'object',properties:{q:{type:'string',minLength:1,maxLength:500},budget:{type:'integer',minimum:1,maximum:4000,default:800},fresh:{type:'string',enum:['any','recent'],default:'any'},site:{type:'string',description:'Include this domain and its subdomains.'}},required:['q'],additionalProperties:false} },
  { name:'snipduck_verify', description:'Check a claim using a URL or web search. Deterministic lexical heuristic; returns a deciding quote and limitations.', inputSchema:{type:'object',properties:{claim:{type:'string',minLength:1,maxLength:500},url:{type:'string'}},required:['claim'],additionalProperties:false} }
];
const send = value => process.stdout.write(JSON.stringify(value)+'\n');
async function handle(message) {
  if(!message || message.jsonrpc!=='2.0' || typeof message.method!=='string') {send({jsonrpc:'2.0',id:message?.id??null,error:{code:-32600,message:'Invalid Request'}});return;}
  if(message.id===undefined) return;
  const reply=result=>send({jsonrpc:'2.0',id:message.id,result});
  try {
    if(message.method==='initialize') return reply({protocolVersion:'2024-11-05',capabilities:{tools:{listChanged:false}},serverInfo:{name:'snipduck',version:'1.0.0'}});
    if(message.method==='ping') return reply({});
    if(message.method==='tools/list') return reply({tools});
    if(message.method==='tools/call') {
      const {name,arguments:args={}}=message.params ?? {};
      try {
        let result;
        if(name==='snipduck_search') result=await search(validateQuery(args.q),validateBudget(args.budget ?? 800),undefined,validateFilters(args.fresh,args.site));
        else if(name==='snipduck_verify') result=await verify(validateQuery(args.claim),args.url ? validateSourceUrl(args.url) : undefined);
        else {send({jsonrpc:'2.0',id:message.id,error:{code:-32602,message:'Unknown tool'}});return;}
        return reply({content:[{type:'text',text:JSON.stringify(result)}]});
      } catch(error) {return reply({isError:true,content:[{type:'text',text:error instanceof Error?error.message:'Tool failed.'}]});}
    }
    send({jsonrpc:'2.0',id:message.id,error:{code:-32601,message:'Method not found'}});
  } catch {send({jsonrpc:'2.0',id:message.id,error:{code:-32603,message:'Internal error'}});}
}
const input=createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of input) {
  if(Buffer.byteLength(line)>10000) {send({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Message too large'}});continue;}
  try {await handle(JSON.parse(line));} catch {send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});}
}
