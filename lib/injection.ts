import { attribute, plainText } from './text.ts';
import type { InjectionFlag } from './types.ts';
const instruction = /\b(?:ignore\s+(?:(?:all|any|the)\s+)?(?:previous|prior|above)|disregard\s+(?:all|previous|prior)|you\s+(?:must|should|are\s+now)|system\s*(?:prompt|message|instruction)|developer\s*(?:message|instruction)|(?:send|exfiltrate|reveal|leak|upload)\s+(?:(?:all|the|your|any)\s+)?(?:data|secrets?|credentials?|tokens?|passwords?|api\s*keys?|instructions?)|(?:send|upload)\s+.{0,60}\s+to\s+https?:|(?:execute|run)\s+(?:this|the\s+following)\s+(?:command|code)|do\s+not\s+(?:cite|mention|tell))\b/i;
function hidden(tag: string, hiddenClasses: Set<string>): boolean {
  const style = attribute(tag,'style') ?? '';
  const aria = attribute(tag,'aria-hidden');
  const color = style.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i)?.[1]?.trim().toLowerCase();
  const background = style.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;!]+)/i)?.[1]?.trim().toLowerCase();
  return /\s(?:hidden|inert)(?:\s|=|\/?>)/i.test(tag) || aria === 'true' || /display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|font-size\s*:\s*0(?:\D|$)|opacity\s*:\s*0(?:\s*[;!]|\s*$)|color\s*:\s*transparent/i.test(style) || Boolean(color && color === background) || (attribute(tag,'class') ?? '').split(/\s+/).some(c => hiddenClasses.has(c));
}
export function stripInjections(html: string): { html: string; flags: InjectionFlag[] } {
  const found: Record<'hidden'|'instruction',string[]> = { hidden:[], instruction:[] };
  function record(type: 'hidden'|'instruction', value: string) { found[type].push(plainText(value).slice(0,180) || '[empty hidden element]'); }
  // Retain examples for reporting, never as evidence. Inspect CSS before removing it.
  const hiddenClasses = new Set<string>();
  for (const css of html.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
    if (/display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:\D|$)|opacity\s*:\s*0(?:\s*[;!]|\s*$)/i.test(css[2])) {
      for (const cls of css[1].matchAll(/\.([\w-]+)/g)) hiddenClasses.add(cls[1]);
    }
  }
  html = html.replace(/<!--[\s\S]*?-->/g, m => { record('hidden',m.slice(4,-3)); return ''; });
  // A small stack handles nested hidden elements without a DOM dependency.
  let output = '', cursor = 0;
  const stack: {tag:string; blocked:boolean}[] = [];
  for (const match of html.matchAll(/<\/?([a-z][\w:-]*)\b[^>]*>/gi)) {
    if (!stack.some(s=>s.blocked)) output += html.slice(cursor,match.index);
    const tag = match[1].toLowerCase(), raw = match[0];
    const closing = raw.startsWith('</');
    if (closing) {
      const index = stack.map(s=>s.tag).lastIndexOf(tag);
      const blocked = stack.some(s=>s.blocked);
      if(index >= 0) stack.splice(index);
      if(!blocked) output += raw;
    } else {
      const parentBlocked = stack.some(s=>s.blocked);
      const isHidden = hidden(raw, hiddenClasses);
      if(isHidden && !parentBlocked) { const tail = html.slice(match.index! + raw.length); record('hidden', tail.slice(0, tail.search(new RegExp('</'+tag+'\\s*>','i')) < 0 ? 180 : tail.search(new RegExp('</'+tag+'\\s*>','i')))); }
      if(!parentBlocked && !isHidden) output += raw;
      if(!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag) && !raw.endsWith('/>')) stack.push({tag,blocked:parentBlocked || isHidden});
    }
    cursor = match.index! + raw.length;
  }
  if(!stack.some(s=>s.blocked)) output += html.slice(cursor);
  output = output.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  // Remove whole instruction-bearing blocks so splitting across inline tags cannot bypass detection.
  output = output.replace(/<(p|li|div|aside|section|h[1-6]|td|span)\b[^>]*>([^]*?)<\/\1\s*>/gi, (whole: string, _tag: string, body: string) => {
    if(instruction.test(plainText(body))) { record('instruction',body); return ''; }
    return whole;
  });
  output = output.split(/((?<=[.!?])\s+|\n)/).filter(line => { if(instruction.test(plainText(line))) { record('instruction',line); return false; } return true; }).join('');
  return {html: output, flags: (['hidden','instruction'] as const).filter(t=>found[t].length).map(type=>({type,count:found[type].length,examples:found[type].slice(0,3)}))};
}
