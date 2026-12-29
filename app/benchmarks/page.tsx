import { Benchmarks } from '../../components/Benchmarks';
import { Brand, SiteNav } from '../../components/SiteNav';
export const metadata = {title:'Benchmarks · SnipDuck'};
export default function BenchmarkPage() { return <div className="app-shell"><header className="topbar"><Brand/><SiteNav/></header><main id="main" tabIndex={-1} className="tool-page benchmark-page"><h1>Less context. Same source text.</h1><p className="intro">Compare compact evidence packs with the full readable pages retrieved for each query. Run a query again to see today’s evidence.</p><Benchmarks/></main></div>; }
