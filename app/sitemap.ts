import type { MetadataRoute } from 'next';
import { siteUrl } from '../lib/site';
export default function sitemap(): MetadataRoute.Sitemap {
  return ['','/claim-check','/injection-lab','/for-agents','/benchmarks'].map(path=>({url:`${siteUrl}${path}`,changeFrequency:'monthly',priority:path ? 0.7 : 1}));
}
