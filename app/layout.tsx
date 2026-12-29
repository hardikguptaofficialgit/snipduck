import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata={title:'SnipDuck — Search that snips the proof.',description:'Search that snips the proof. Exact quotes, clear sources, and evidence that fits your token budget. No API keys required.',icons:{icon:'/logo.webp'}};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="en"><body><a href="#main" className="skip-link">Skip to content</a>{children}</body></html>;}
