import test from 'node:test';
import assert from 'node:assert/strict';
import { answerSpan, questionType, relevantOnly, similarQuote } from '../lib/smart.ts';
import { betterQueries, groupEvidence, snipSummary, weakEvidence } from '../lib/results.ts';
import { packEvidence, rankPassages } from '../lib/rank.ts';
const row=(id,score=1,quote=`Urban trees cool city streets by providing shade in district ${id}.`)=>({title:`Research ${id}`,url:`https://source${id}.org/article`,quote,relevanceScore:score,tokens:30,publishedAt:null,freshness:'unknown',injectionFlags:[]});
const source=(text,id=1)=>({...row(id),text,fullTokens:10000});

test('relative cutoff rejects weak, zero and nonfinite scores even with unused budget',()=>{
 const rows=[10,3.5,3.49,0,-1,NaN,Infinity].map(relevanceScore=>({relevanceScore}));
 assert.deepEqual(relevantOnly(rows,r=>r.relevanceScore).map(r=>r.relevanceScore),[10,3.5]);
 assert.deepEqual(relevantOnly([],r=>r.score),[]);
});
test('packing applies cutoff before source balancing and never pads with weak topical quotes',()=>{
 const good='Urban trees provide cooling through shade and evaporation, reducing temperatures along city streets in summer.';
 const weak='Urban trees appear in a catalogue of building materials and construction permits filed by the municipal office.';
 const sources=[source(good),source(weak,2)];
 const ranked=rankPassages('urban trees cooling temperatures',sources);
 assert.ok(ranked.length>=2);
 assert.ok(ranked.at(-1).score < ranked[0].score*.35);
 const pack=packEvidence('urban trees cooling temperatures',2000,sources);
 assert.ok(pack.results.length);assert.ok(pack.usedTokens<2000);
 assert.ok(pack.results.every(r=>r.quote===good));
});
test('source grouping retains best quote and puts other distinct quotes in that source only',()=>{
 const a=row(1,4),b={...row(1,3,'Urban trees improve biodiversity and shelter wildlife across the neighborhoods.'),url:'https://www.source1.org/article#section'};
 const c=row(2,2,'Urban forests absorb rainfall and reduce runoff when heavy storms affect streets.');
 const original=[c,b,a];const groups=groupEvidence(original);
 assert.equal(groups.length,2);assert.equal(groups[0].source,a);assert.deepEqual(groups[0].more,[b]);assert.equal(original[0],c);
});
test('cross-source near duplicates disappear without erasing changed numbers or negation',()=>{
 const quote='Urban trees provide cooling through shade and evaporation during the hottest months of the summer.';
 assert.equal(groupEvidence([row(1,2,quote),row(2,1,quote.replace('hottest','warmest'))]).length,1);
 assert.equal(similarQuote(quote,quote.replace('provide','do not provide')),false);
 assert.equal(similarQuote('Trees cool by 2 degrees.','Trees cool by 3 degrees.'),false);
});
test('question detection separates quantity, procedure, definition, person and comparison',()=>{
 for(const [q,type] of [['How many trees?','when'],['When was it built?','when'],['How do trees cool?','how'],['What is RAG?','what'],['Who invented it?','who'],['Compare heat pumps versus boilers','compare'],['Heat pumps','topic']])assert.equal(questionType(q),type);
});
test('definition span highlights the predicate rather than all matched query terms',()=>{
 const text='Heat pumps are devices that transfer heat from one place to another.';
 const span=answerSpan(text,'What are heat pumps?');assert.ok(span);
 assert.equal(text.slice(span.start,span.end),'devices that transfer heat from one place to another');
});
test('date and quantity spans are exact values, including decimal quantities',()=>{
 for(const [q,text,answer] of [['When was the bridge opened?','The bridge opened in 1937.','1937'],['How many degrees do trees cool streets?','Trees cool streets by 2.5 degrees during summer.','2.5 degrees'],['When did the bridge open?','The bridge opened on May 27, 1937.','May 27, 1937']]){
 const span=answerSpan(text,q);assert.ok(span,q);assert.equal(text.slice(span.start,span.end),answer);
 }
});
test('steps, person and comparison use source offsets without changing punctuation or Unicode',()=>{
 for(const [q,text,answer] of [['How do heat pumps work?','Heat pumps work by moving heat into a building.','by moving heat into a building'],['Who invented the telephone?','The telephone was invented by Alexander Graham Bell.','Alexander Graham Bell'],['Compare heat pumps and boilers','Heat pumps move heat, whereas boilers burn fuel.','whereas boilers burn fuel']]){
 const span=answerSpan(text,q);assert.ok(span,q);assert.equal(text.slice(span.start,span.end),answer);
 }
 assert.equal(answerSpan('Unrelated text from a source.','What is a heat pump?'),null);
 assert.equal(answerSpan('<script>plain text</script>','topic'),null);
});
test('question-aware ranking boosts definition, steps, dates, people and comparisons after topical match',()=>{
 for(const [q,direct,indirect] of [
 ['What is a heat pump?','A heat pump is a device that moves heat between locations using electrical power.','A heat pump attracted considerable public attention during the regional energy conference.'],
 ['How do heat pumps work?','Heat pumps work by moving heat from outdoor air into buildings using a compressor.','Heat pumps work across a wide range of buildings throughout the entire country today.'],
 ['When did the bridge open?','The bridge opened in 1937 after several years of construction across the bay.','The bridge opened after a celebration attended by people from across the city.'],
 ['Who invented the telephone?','The telephone was invented by Alexander Graham Bell during experiments with electricity.','The telephone was invented during extensive experiments conducted with electricity.'],
 ['Compare heat pumps and boilers','Heat pumps move heat, whereas boilers burn fuel to generate warmth in the house.','Heat pumps and boilers receive attention from researchers studying household energy use.']
 ])assert.equal(rankPassages(q,[source(indirect,2),source(direct,1)])[0].quote,direct,q);
});
test('summary picks answer sentence and distinct-source citations independent of input order',()=>{
 const a=row(1,4,'Heat pumps attract attention from many people. Heat pumps are devices that transfer heat between locations.');
 const b=row(2,3,'Heat pumps use electricity to move energy into buildings during the winter.');
 const summary=snipSummary([b,a,a],'What are heat pumps?');
 assert.equal(summary.length,2);assert.equal(summary[0].text,'Heat pumps are devices that transfer heat between locations.');
 assert.ok(summary[0].answer);assert.deepEqual(summary.map(r=>r.citation),[1,2]);
 for(const line of summary)assert.ok([a,b].some(r=>r.quote.includes(line.text)&&r.url===line.url));
});
test('weak evidence is honest for partial topical matches and query chips are actionable',()=>{
 assert.equal(weakEvidence([],'urban trees'),true);
 assert.equal(weakEvidence([row(1)],'When were urban trees planted?'),true);
 assert.equal(weakEvidence([row(1)],'urban trees'),false);
 assert.equal(weakEvidence([row(1,1,'The bridge opened in 1937 after several years of construction.')],'When did the bridge open?'),false);
 assert.equal(weakEvidence([row(1)],'urban trees carbon sequestration emissions measurements'),true);
 assert.equal(betterQueries('What is RAG?').length,3);
 assert.ok(betterQueries('').every(q=>q.length>10));
});
