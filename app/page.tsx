import { Workspace } from '../components/Workspace';
export default async function Home({ searchParams }: { searchParams: Promise<{q?: string | string[]}> }) {
  const { q } = await searchParams;
  return <Workspace initialSubmitted={Boolean(q)}/>;
}
