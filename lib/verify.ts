import { keywords } from './text.ts';
import { search, fetchEvidence, validateQuery } from './search.ts';
import type { EvidencePack, Verification } from './types.ts';
const numberWords: Record<string,string>={zero:'0',one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',ten:'10',twelve:'12'};
function canonical(text: string): string[] { return keywords(text).map(t=>numberWords[t] ?? (t.length>3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0,-1) : t)); }
function numbers(text: string): string[] { return (text.toLowerCase().replace(/\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/g,m=>numberWords[m]).match(/\b\d+(?:[,.]\d+)*(?:%|\b)/g) ?? []).map(n=>n.replace(/,/g,'')); }
function negated(text: string): boolean { return /\b(?:not|no|never|neither|cannot|without|isn't|aren't|wasn't|weren't|doesn't|don't|didn't|can't|won't)\b/i.test(text); }
export function verifyEvidence(claim: string, evidence: EvidencePack): Verification {
  const claimTerms=[...new Set(canonical(claim).filter(t=>!['not','no','never','doesn','isn','cannot'].includes(t)))];
  const claimNumbers=numbers(claim);
  const candidates=evidence.results.flatMap(result=>result.quote.split(/(?<=[.!?])\s+(?=[A-Z])/).map(quote=>{
    const words=new Set(canonical(quote));
    const contentTerms=claimTerms.filter(t=>!/^\d/.test(t));
    const overlap=contentTerms.filter(t=>words.has(t)).length / Math.max(1,contentTerms.length);
    const quoteNumbers=numbers(quote);
    const numberMismatch=claimNumbers.length>0 && quoteNumbers.length>0 && claimNumbers.some(n=>!quoteNumbers.includes(n));
    const numberMissing=claimNumbers.some(n=>!quoteNumbers.includes(n));
    const negationMismatch=negated(claim)!==negated(quote);
    return {result,quote,overlap,numberMismatch,numberMissing,negationMismatch,matched:contentTerms.filter(t=>words.has(t)).length};
  })).sort((a,b)=>b.overlap-a.overlap || b.matched-a.matched);
  const best=candidates[0];
  let verdict: Verification['verdict']='unsupported';
  let explanation='The retrieved evidence does not contain a sufficiently close statement of this claim. Absence of support does not establish that a claim is false.';
  let confidence=0;
  if(best && best.matched>=2 && best.overlap>=0.72) {
    confidence=Math.round(best.overlap*100)/100;
    if(best.numberMismatch || best.negationMismatch) {
      verdict='contradicted';explanation=best.numberMismatch ? 'The closest statement matches the subject but reports a different number or date.' : 'The closest statement matches the subject but uses the opposite negation.';
    } else if(!best.numberMissing) {
      verdict='supported';explanation='The quote closely matches the claim’s content words, with matching numbers or dates and no negation conflict.';
    }
  }
  // A conflicting close statement makes a confident verdict unsafe.
  if(verdict!=='unsupported' && candidates.some(c=>c!==best && c.overlap>=0.72 && c.matched>=2 && (c.numberMismatch || c.negationMismatch)!==(best!.numberMismatch || best!.negationMismatch))) {
    verdict='unsupported';explanation='The retrieved statements conflict. This deterministic checker cannot resolve them.';
  }
  return {claim,verdict,quote:best?.quote ?? null,source:best ? {title:best.result.title,url:best.result.url} : null,explanation,confidence,method:'deterministic-lexical',warnings:[...evidence.warnings,'Heuristic verdict: lexical matching cannot establish truth or resolve paraphrases, attribution, or complex reasoning.'],evidence};
}
export async function verify(claim: string, url?: string): Promise<Verification> {
  claim=validateQuery(claim);
  return verifyEvidence(claim,url ? await fetchEvidence(url,claim,1600) : await search(claim,1600));
}
