const entities: Record<string,string> = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', ndash:'–', mdash:'—', rsquo:'’', lsquo:'‘', rdquo:'”', ldquo:'“', hellip:'…', copy:'©' };
export function decodeHtml(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') { const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2),16) : parseInt(code.slice(1),10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; }
    return entities[code.toLowerCase()] ?? whole;
  });
}
export function plainText(html: string): string { return decodeHtml(html.replace(/<[^>]*>/g, ' ')).replace(/[\t \r]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim(); }
export function attribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i'));
  return match ? decodeHtml(match[1] ?? match[2] ?? match[3]) : null;
}
export function terms(text: string): string[] { return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []; }
const stop = new Set('a an the is are was were be been being to of in on for and or with by from at as it its this that these those does do did has have had what when where which how who can could would should about'.split(' '));
export function keywords(text: string): string[] { return terms(text).filter(t => !stop.has(t)); }
export function tokens(text: string): number { return Math.ceil(text.length / 4); }
