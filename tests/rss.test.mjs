import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdir, mkdtemp, rm, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
await mkdir('node_modules/.cache', { recursive: true });
const dir = await mkdtemp(resolve('node_modules/.cache/rss-'));
after(() => rm(dir, { recursive: true, force: true }));
await build({entryPoints:['src/lib/rss.ts','src/lib/rss-redirects.ts','src/middleware.ts'],outdir:dir,
  bundle:true,format:'esm',platform:'node',packages:'external',outExtension:{'.js':'.mjs'},
  plugins:[{name:'offline-rss',setup(b){
    b.onResolve({filter:/\/sanity(?:\.js)?$/},()=>({path:'sanity',namespace:'mock'}));
    b.onResolve({filter:/^astro:middleware$/},()=>({path:'middleware',namespace:'mock'}));
    b.onResolve({filter:/\/supabase\/auth$/},()=>({path:'auth',namespace:'mock'}));
    b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='sanity'
      ? 'export const client={fetch:(...args)=>globalThis.__rssFetch(...args)}'
      :args.path==='middleware'?'export const defineMiddleware=x=>x'
      :'export const getUserSessionFromCookies=()=>{throw Error("RSS attempted auth")}' }));
  }}]});
const rss = await import(pathToFileURL(join(dir,'lib/rss.mjs')));
const {getLegacyRssDestination: alias} = await import(pathToFileURL(join(dir,'lib/rss-redirects.mjs')));
const {onRequest} = await import(pathToFileURL(join(dir,'middleware.mjs')));
const parse=xml=>new XMLParser({ignoreAttributes:false}).parse(xml).rss;
const doc=(id,extra={})=>({_id:id,title:'Title & <test>',slug:id,type:'news',language:'it',publishedAt:'2026-01-01T12:00:00Z',excerpt:'A <b>summary</b> & detail',...extra});
const req=(path='/rss.xml',headers={})=>new Request('https://www.retro-gamers.it'+path,{headers});

test('RSS 2.0: real serializer, valid XML, IT/EN separation, stable IDs and dates, safe summaries',async()=>{
  for(const language of ['it','en']){
    const post=doc('stable',{language,excerpt:'Safe <script>alert(1)</script><b>text</b> & detail\u0001'});
    globalThis.__rssFetch=async(query,params)=>{
      assert.equal(params.language,language);assert.equal(params.limit,50);
      assert.match(query,/coalesce\(isPublic, true\) == true/);assert.match(query,/dateTime\(now\(\)\)/);
      assert.match(query,/drafts\.\*\*/);return [post];
    };
    const response=await rss.rssResponse(req(),language),xml=await response.text();
    assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/application\/rss\+xml/);
    assert.equal(XMLValidator.validate(xml),true);
    const feed=parse(xml);assert.equal(feed['@_version'],'2.0');assert.equal(feed.channel.language,language);
    assert.equal(feed.channel.item.title,post.title);assert.equal(feed.channel.item.description,'Safe text & detail');
    assert.equal(feed.channel.item.link,`https://www.retro-gamers.it/${language==='en'?'en/':''}news/stable/`);
    assert.equal(feed.channel.item.guid['@_isPermaLink'],'false');
    assert.equal(Date.parse(feed.channel.item.pubDate),Date.parse(post.publishedAt));
    const old=rss.toRssItems([post],language)[0];post.slug='changed';post.lastUpdated='2026-11-28';post.promoteOnUpdate=true;
    const edited=rss.toRssItems([post],language)[0];assert.equal(edited.customData,old.customData);assert.deepEqual(edited.pubDate,old.pubDate);
  }
});

test('all editorial types, publicness, dates, ordering, duplicates and configurable limit',()=>{
  const types=['news','review','feature','special','guide','interview','memories','hardware','article'];
  const posts=types.map((type,i)=>doc(type,{type,publishedAt:`2026-01-${String(i+1).padStart(2,'0')}T00:00:00Z`}));
  const forbidden=[doc('private',{isPublic:false}),doc('drafts.hidden'),doc('versions.release.hidden'),doc('future',{publishedAt:'2999-01-01'}),doc('undated',{publishedAt:undefined}),doc('invalid',{publishedAt:'bad'}),doc('en',{language:'en'}),doc('no-slug',{slug:''})];
  const items=rss.toRssItems([...posts,posts[0],doc('duplicate-url',{slug:'news'}),...forbidden],'it');
  assert.equal(items.length,9);assert.equal(new Set(items.map(i=>i.link)).size,9);
  assert.ok(items.some(i=>i.link.includes('/memories/')));assert.ok(items.some(i=>i.link.includes('/speciali/')));
  assert.deepEqual(items.map(i=>+i.pubDate),items.map(i=>+i.pubDate).sort((a,b)=>b-a));
  assert.equal(rss.toRssItems(posts,'it',Date.now(),3).length,3);
  assert.equal(rss.toRssItems([doc('legacy',{language:undefined})],'it').length,1);
  assert.equal(rss.toRssItems(Array.from({length:60},(_,i)=>doc('item-'+i)),'it').length,50);
});

test('bounded shared cache; authenticated requests remain private; no identity/cookies; failures recover',async()=>{
  globalThis.__rssFetch=async()=>[doc('a')];
  for(const headers of [{},{Cookie:'dummy=secret'},{Authorization:'Bearer dummy'}]){
    const response=await rss.rssResponse(req('/rss.xml',headers),'it');
    assert.equal(response.headers.get('cache-control'),Object.keys(headers).length?'private, no-store, max-age=0':'public, max-age=0, s-maxage=300, must-revalidate');
    assert.equal(response.headers.has('set-cookie'),false);
  }
  globalThis.__rssFetch=async()=>{throw Error('private upstream token')};
  const fail=await rss.rssResponse(req(),'it');assert.equal(fail.status,503);assert.match(fail.headers.get('cache-control'),/no-store/);assert.doesNotMatch(await fail.text(),/token/);
  globalThis.__rssFetch=async()=>[];const empty=await rss.rssResponse(req(),'it');assert.equal(empty.status,200);assert.equal(XMLValidator.validate(await empty.text()),true);
});

test('publication/update/withdrawal on next origin request, without deploy (isolated simulation)',async()=>{
  let posts=[doc('old')];globalThis.__rssFetch=async()=>posts;
  const first=await (await rss.rssResponse(req(),'it')).text();
  posts.push(doc('new',{publishedAt:'2026-02-01'}));
  const second=await (await rss.rssResponse(req(),'it')).text();assert.notEqual(first,second);assert.match(second,/news\/new/);
  posts[0].isPublic=false;const third=await (await rss.rssResponse(req(),'it')).text();assert.doesNotMatch(third,/news\/old/);
});

test('historical aliases: permanent direct localized redirect before legacy routing and no auth',async()=>{
  for(const path of ['/feed/','/feed','/feed.xml','/comments/feed/','/news/example/feed/','/recensione/example/feed/','/category/amiga/feed/','/?feed=rss2','/en/feed/','/en/feed.xml','/en/news/example/feed/','/en/?feed=atom']){
    const request=req(path),url=new URL(request.url),expected=url.pathname.startsWith('/en/')?'/en/rss.xml':'/rss.xml';
    assert.equal(alias(url),expected);
    const response=await onRequest({request,url},()=>{throw Error('Alias reached rendering')});
    assert.equal(response.status,301);assert.equal(response.headers.get('location'),'https://www.retro-gamers.it'+expected);
    assert.equal(alias(new URL(response.headers.get('location'))),null);
  }
  for(const path of ['/rss.xml','/en/rss.xml']){
    const request=req(path,{Accept:'text/html',Cookie:'rg_access_token=dummy'});
    assert.equal(await onRequest({request,url:new URL(request.url),routePattern:path},()=> 'RSS handler'),'RSS handler');
  }
  for(const path of ['/','/news/foo/','/api/feed/submit'])assert.equal(alias(new URL(req(path).url)),null);
});

test('Vercel aliases precede broad legacy redirects; autodiscovery/footer use matching language',async()=>{
  const config=JSON.parse(await readFile('vercel.json','utf8'));
  const feeds=config.redirects.filter(r=>r.source.includes('feed'));
  for (const source of ['/en/:path*/feed/', '/en/:path*/feed', '/:path*/feed/', '/:path*/feed']) {
    assert.ok(feeds.some(r=>r.source===source), 'Edge redirect required even when Astro resolves an unknown URL to 404: '+source);
  }
  assert.ok(feeds.length>=6);assert.ok(feeds.every(r=>r.permanent&&r.destination.endsWith('/rss.xml')));
  assert.ok(config.redirects.indexOf(feeds[0])<config.redirects.findIndex(r=>r.source.startsWith('/category/')));
  const layout=await readFile('src/layouts/BaseLayout.astro','utf8');
  assert.equal((layout.match(/type="application\/rss\+xml"/g)||[]).length,1);
  assert.match(layout,/lang === 'en' \? '\/en\/rss.xml' : '\/rss.xml'/);
  const footer=await readFile('src/components/Footer.astro','utf8');assert.match(footer,/isEnglish \? '\/en\/rss.xml' : '\/rss.xml'/);assert.match(footer,/'RSS Feed' : 'Feed RSS'/);
  const sanity=await readFile('src/lib/sanity.js','utf8');assert.match(sanity,/export const client = publicClient/);
  assert.match(sanity,/publicClient = createClient\(\{[\s\S]*?useCdn: true,[\s\S]*?perspective: 'published'/);
});
