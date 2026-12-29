import Image from 'next/image';
export default function NotFound() {
  return <main tabIndex={-1} id="main" className="not-found"><Image className="home-logo" src="/logo.webp" width={112} height={112} alt="SnipDuck duck"/><p className="eyebrow">404 · A wrong turn at the pond</p><h1>This page flew away.</h1><p className="intro">Let’s find you a little proof instead.</p><a className="primary-button" href="/">Back to search</a></main>;
}
