export type InjectionFlag = { type: 'hidden' | 'instruction'; count: number; examples: string[] };
export type Source = { title: string; url: string; text: string; publishedAt: string | null; freshness: string; injectionFlags: InjectionFlag[]; fullTokens: number };
export type Evidence = Omit<Source, 'text' | 'fullTokens'> & { quote: string; tokens: number; relevanceScore: number };
export type EvidencePack = { query: string; budgetTokens: number; usedTokens: number; savedTokens: number; results: Evidence[]; warnings: string[] };
export type Verification = { claim: string; verdict: 'supported' | 'unsupported' | 'contradicted'; quote: string | null; source: { title: string; url: string } | null; explanation: string; confidence: number; method: 'deterministic-lexical'; warnings: string[]; evidence: EvidencePack };
