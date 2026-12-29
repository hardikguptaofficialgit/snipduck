import { AppUtilities } from '../components/AppUtilities';
import { SnowBackground } from '../components/SnowBackground';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { siteUrl } from '../lib/site';
export const viewport: Viewport = { themeColor: '#faf6ed', colorScheme: 'light' };
export const metadata: Metadata={title:'SnipDuck — Search that snips the proof.',description:'Search that snips the proof. Exact quotes, clear sources, and evidence that fits your token budget. No API keys required.',metadataBase:new URL(siteUrl),openGraph:{type:'website',siteName:'SnipDuck',title:'SnipDuck — Search that snips the proof.',description:'A little less noise. A lot more proof. Exact quotes and clear sources for your token budget.',images:[{url:'/logo.webp',width:1600,height:1600,alt:'SnipDuck duck logo'}]},twitter:{card:'summary',title:'SnipDuck — Search that snips the proof.',description:'Exact quotes, clear sources, less noise.',images:['/logo.webp']},appleWebApp:{capable:true,title:'SnipDuck',statusBarStyle:'default'},icons:{icon:'/logo.webp',apple:'/icons/apple-touch-icon.png'}};
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="en"><body><SnowBackground/><a href="#main" className="skip-link">Skip to content</a><AppUtilities/>{children}</body></html>;}
