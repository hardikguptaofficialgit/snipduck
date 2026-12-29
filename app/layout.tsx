import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata={title:'CiteDuck — A little less internet. A lot more evidence.',description:'A search engine for agents. Exact quotes, clear sources, and evidence that fits your token budget. No API keys required.',icons:{icon:'/icon.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>;}
