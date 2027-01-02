import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
function build(env={}){execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'pipe',env:{...process.env,GA4_MEASUREMENT_ID:'',GOOGLE_SITE_VERIFICATION:'',SITE_PUBLISH:'false',...env}});return readFileSync('dist/index.html','utf8');}
test('preview is noindex, analytics disabled and all linked local assets exist',()=>{
 const html=build();
 assert.match(html,/name="robots" content="noindex,nofollow"/);
 assert.match(html,/name="ga4-measurement-id" content=""/);
 assert.doesNotMatch(html,/\{\{[A-Z_]+\}\}/);
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.match(html,/Illustrative workflow/);
 assert.doesNotMatch(html,/rel="canonical"/);
 assert.doesNotMatch(html,/property="og:(?:url|image)"/);
 assert.match(readFileSync('dist/_headers','utf8'),/X-Robots-Tag: noindex/);
 for(const match of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)){ const [path,hash]=match[1].split('#'); const file='dist'+(path.endsWith('/')?path+'index.html':path); assert.ok(existsSync(file),match[1]); if(hash) assert.ok(readFileSync(file,'utf8').includes('id="'+hash+'"')); }
 for(const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${match[1]}"`),match[1]);
 assert.match(readFileSync('dist/robots.txt','utf8'),/Disallow: \//);
});
test('production metadata is configurable and escaped',()=>{
 const html=build({SITE_PUBLISH:'true',GA4_MEASUREMENT_ID:'G-TEST123',GOOGLE_SITE_VERIFICATION:'a"<b',SITE_ORIGIN:'https://agready.ai'});
 assert.match(html,/name="robots" content="index,follow"/);
 assert.match(html,/content="a&quot;&lt;b"/);
 assert.match(html,/content="G-TEST123"/);
 assert.match(readFileSync('dist/sitemap.xml','utf8'),/<loc>https:\/\/agready.ai\/<\/loc>/);
 assert.match(readFileSync('dist/robots.txt','utf8'),/Allow: \//);
});
test('invalid analytics ID and unsafe origin fail closed',()=>{
 assert.throws(()=>build({GA4_MEASUREMENT_ID:'https://evil.test'}));
 assert.throws(()=>build({SITE_ORIGIN:'http://example.com'}));
 assert.throws(()=>build({SITE_ORIGIN:'https://example.com/path'}));
 build();
});

test('all content pages have real navigation, preview safeguards and no unconfirmed release paths',()=>{
 build();
 const pages=JSON.parse(readFileSync('src/pages.json','utf8'));
 assert.equal(pages.length,33);
 for(const page of pages){
  const html=readFileSync('dist'+page.path+'index.html','utf8');
  assert.equal((html.match(/<h1\b/g)||[]).length,1,page.path);
  assert.match(html,/name="robots" content="noindex,nofollow"/);
  assert.match(html,/name="ga4-measurement-id" content=""/);
  assert.doesNotMatch(html,/rel="canonical"|xagent-releases|xagent\.xiagaogao|github\.com\/coffeehc\/agready(?:\/|["?#])|localhost|\{\{[A-Z_]+\}\}/);
  for(const m of html.matchAll(/(?:href|src)="(\/[^"#]*)(?:#([^"]+))?"/g)){
   const file='dist'+(m[1].endsWith('/')?m[1]+'index.html':m[1]);
   assert.ok(existsSync(file),page.path+' -> '+m[1]);
   if(m[2]) assert.ok(readFileSync(file,'utf8').includes('id="'+m[2]+'"'));
  }
  for(const m of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="'+m[1]+'"'));
 }
 assert.ok(!existsSync('.github/workflows/check.yml'));
});
test('every production page has its own canonical URL and sitemap entry',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 for(const p of JSON.parse(readFileSync('src/pages.json','utf8'))){
  assert.ok(readFileSync('dist'+p.path+'index.html','utf8').includes('rel="canonical" href="https://agready.ai'+p.path+'"'));
  assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+p.path+'</loc>'));
 }
 build();
});

test('brand and navigation stay consistent across all content pages',()=>{
 build();
 const paths=['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)];
 for(const path of paths){
  const html=readFileSync('dist'+path+'index.html','utf8');
  assert.equal((html.match(/AgReady<span class="brand-suffix">\.ai<\/span>/g)||[]).length,2,path);
  assert.doesNotMatch(html.replaceAll('<code>agready</code>',''),/>agready</);
  assert.doesNotMatch(html,/Built for deliberate agentic work/);
  assert.match(html,/<a href="\/about\/">About<\/a><\/nav>/);
  assert.match(html,/class="footer-link" href="\/faq\/">FAQ/);
  assert.doesNotMatch(html,/href="\/apps\/"/);
 }
 assert.match(readFileSync('dist/about/index.html','utf8'),/grew out of a branch of xAgent/);
});

test('public contact email appears on every page and About without private forwarding details',()=>{
 build();
 for(const path of ['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)]){
  const html=readFileSync('dist'+path+'index.html','utf8');
  assert.match(html,/<a class="footer-link" href="mailto:hello@agready.ai">hello@agready.ai<\/a>/);
  assert.doesNotMatch(html,/@gmail\.com/);
 }
 assert.match(readFileSync('dist/about/index.html','utf8'),/<h2>Contact<\/h2>/);
});

test('dedicated Get started CTA links to the tutorial, never last-child styling',()=>{
 build();
 const home=readFileSync('dist/index.html','utf8');
 assert.match(home,/id="start"/);
 assert.match(home,/You can read the exercise here; running it requires your own AgReady instance/);
 for(const path of ['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)]){
  const html=readFileSync('dist'+path+'index.html','utf8');
  assert.match(html,/<\/nav><a class="nav-cta" href="\/docs\/getting-started\/"/);
 }
 const css=readFileSync('dist/styles.css','utf8');
 assert.doesNotMatch(css,/nav a:last-child/);
 assert.match(css,/a:focus-visible/);
 assert.match(css,/\.nav-cta\{/);
});

test('all pages reference matching content-hashed CSS and JS consistently',()=>{
 build();
 const paths=['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)];
 for(const name of ['styles.css','app.js']){
  const source=readFileSync('public/'+name);
  const hash=createHash('sha256').update(source).digest('hex').slice(0,16);
  const dot=name.lastIndexOf('.');
  const hashed=name.slice(0,dot)+'.'+hash+name.slice(dot);
  assert.deepEqual(readFileSync('dist/'+hashed),source);
  for(const path of paths){
   const html=readFileSync('dist'+path+'index.html','utf8');
   assert.ok(html.includes('"/'+hashed+'"'),path);
   assert.ok(!html.includes('"/'+name+'"'),path);
  }
 }
});

test('tutorial uses practical captions and bounded example results',()=>{
 build();
 const html=readFileSync('dist/docs/getting-started/index.html','utf8');
 assert.equal((html.match(/<figure class="tutorial-figure">/g)||[]).length,10);
 assert.match(html,/Screens reflect the current development interface; details may vary by version/);
 assert.match(html,/Example result: three actions/);
 assert.match(html,/fictional placeholders/);
 assert.doesNotMatch(html,/Illustrative UI with demo data|0.0.1-ui-mock|xUI 4.2.42|640 ms|WebSocket/);
 assert.doesNotMatch(html,/\/Users\/|localhost|xagent-releases/);
 assert.doesNotMatch(html,/<img[^>]*src="[^"]*(?:08-workspace|09-approval)/);
});

test('About links to the public GitHub profile without publishing the privacy draft',()=>{
 build();
 const html=readFileSync('dist/about/index.html','utf8');
 assert.match(html,/href="https:\/\/github.com\/coffeehc">coffeehc on GitHub/);
 assert.match(html,/mailto:hello@agready.ai/);
 assert.ok(!existsSync('dist/docs/privacy-notice-unpublished-draft.md'));
 assert.ok(existsSync('dist/privacy/index.html'));
});

test('privacy copy distinguishes optional Google Analytics from Cloudflare',()=>{
 build();
 for(const path of ['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)]){
  const html=readFileSync('dist'+path+'index.html','utf8');
  assert.match(html,/Google Analytics is not configured/);
  assert.match(html,/does not disable Cloudflare measurement/);
  assert.match(html,/>Allow Google Analytics<\/button>/);
  assert.match(html,/>Decline Google Analytics<\/button>/);
  assert.match(html,/href="\/privacy\/"/);
  assert.doesNotMatch(html,/does not load third-party analytics by default|Allow analytics<|Decline analytics</);
 }
 const notice=readFileSync('dist/privacy/index.html','utf8');
 assert.match(notice,/Project profile:/);
 assert.match(notice,/Google-hosted mailbox/);
 assert.doesNotMatch(notice,/Internal publication blockers|@gmail\.com|personal operator|company-operated|GDPR compliant/);
});

test('consent banner uses native keyboard controls and stays non-modal',()=>{
 build();
 const html=readFileSync('dist/index.html','utf8');
 assert.match(html,/id="analytics-banner"[^>]*role="region"[^>]*hidden/);
 assert.match(html,/<main tabindex="-1" id="main"/);
 for(const id of ['banner-accept','banner-decline']) assert.ok(html.includes('id="'+id+'" class="button secondary" type="button"'));
 const css=readFileSync('public/styles.css','utf8');
 assert.match(css,/analytics-banner\[hidden\]\{display:none/);
 assert.doesNotMatch(css,/\.analytics-banner\{[^}]*position:(?:fixed|absolute)/);
 assert.match(css,/a:focus-visible,button:focus-visible/);
});

test('404 output is noindex, not canonicalized and excluded from the content sitemap',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const missing=readFileSync('dist/404.html','utf8');
 assert.match(missing,/noindex,nofollow/);
 assert.doesNotMatch(missing,/rel="canonical"|property="og:url"/);
 assert.match(missing,/href="\/"/);assert.match(missing,/href="\/docs\/"/);
 assert.match(missing,/name="ga4-measurement-id" content=""/);
 const sitemap=readFileSync('dist/sitemap.xml','utf8');
 assert.equal((sitemap.match(/<loc>/g)||[]).length,34);
 assert.doesNotMatch(sitemap,/404/);
 assert.ok(!existsSync('dist/_redirects'));
 build();
});
test('Pages preview host noindex headers survive both build modes',()=>{
 for(const publish of ['false','true']){
  build({SITE_PUBLISH:publish,SITE_ORIGIN:'https://agready.ai'});
  const headers=readFileSync('dist/_headers','utf8');
  assert.ok(headers.includes('https://agready-docs.pages.dev/*\n  X-Robots-Tag: noindex'));
  assert.ok(headers.includes('https://:version.agready-docs.pages.dev/*\n  X-Robots-Tag: noindex'));
  assert.equal(headers.includes('\n/*\n'),publish==='false');
  assert.doesNotMatch(headers,/https:\/\/agready.ai/);
 }
 assert.throws(()=>build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready-docs.pages.dev'}));
 assert.throws(()=>build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://example.com'}));
 build();
 assert.match(readFileSync('dist/robots.txt','utf8'),/Disallow: \//);
});

test('Search Console token persists only in the published homepage head',()=>{
 const token='TtCSefdKI5OtPV_p2mX9OihOAAK1kOdfoERM1Z3HgV4';
 const published=build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const head=published.split('</head>')[0];
 assert.ok(head.includes('<meta name="google-site-verification" content="'+token+'" />'));
 assert.equal((published.match(/name="google-site-verification"/g)||[]).length,1);
 for(const p of JSON.parse(readFileSync('src/pages.json','utf8'))){
  assert.doesNotMatch(readFileSync('dist'+p.path+'index.html','utf8'),/google-site-verification/);
 }
 assert.doesNotMatch(readFileSync('dist/404.html','utf8'),/google-site-verification/);
 const preview=build({GOOGLE_SITE_VERIFICATION:token});
 assert.doesNotMatch(preview,/google-site-verification/);
 assert.ok(!preview.includes(token));
 assert.match(preview,/name="robots" content="noindex,nofollow"/);
 assert.match(preview,/name="ga4-measurement-id" content=""/);
});

test('first-use links point to AgReady release, licensing and the tutorial',()=>{
 const home=build();
 assert.match(home,/class="button dark" href="\/docs\/getting-started\/"/);
 const guide=readFileSync('dist/docs/getting-started/index.html','utf8');
 assert.match(guide,/https:\/\/github.com\/coffeehc\/agready-docs\/releases\/tag\/v0.0.1/);
 for(const name of ['LICENSE','EULA.md','SHA256SUMS','BINARY_SHA256SUMS']) assert.ok(guide.includes('/releases/download/v0.0.1/'+name));
 assert.match(guide,/AMD64 or ARM64/);
 assert.doesNotMatch(readFileSync('README.md','utf8'),/curl[^\n]*\|\s*bash/);
});

test('weekly brief keeps a fictional, source-linked example and explicit cutoff',()=>{
 build();
 const html=readFileSync('dist/blog/weekly-project-brief/index.html','utf8');
 assert.match(html,/fictional example/);
 assert.match(html,/not a report of an AgReady execution/);
 for(const id of ['N1','N2','N3','N4','N5']) assert.ok(html.includes('['+id+']'));
 assert.match(html,/After cutoff/); assert.match(html,/9 − 6 = 3/);
 assert.match(html,/not a verified resolution/);
 assert.match(html,/href="\/docs\/getting-started\/"/);
 for(const path of ['dist/blog/index.html','dist/blog/verifiable-agent-tasks/index.html']) assert.ok(readFileSync(path,'utf8').includes('href="/blog/weekly-project-brief/"'));
});

test('startup guide scopes source-derived platform behavior without private repository links',()=>{
 build(); const html=readFileSync('dist/docs/install-and-start/index.html','utf8');
 assert.match(html,/manual archive steps in this guide are pinned to v0\.0\.1/);
 assert.match(html,/catalog-driven installer is a separate path/);
 assert.match(html,/not a claim that a clean installation was tested here/);
 assert.match(html,/agready-server/);
 assert.match(html,/http:\/\/127\.0\.0\.1:18888\//);
 assert.match(html,/not a statement that the server listens only on loopback/);
 assert.match(html,/does not automatically activate a managed service/);
 assert.match(html,/\$HOME\/\.local\/bin\/agready/);
 assert.doesNotMatch(html,/github\.com\/coffeehc\/agready\//);
 assert.doesNotMatch(html,/curl[^<]*\|\s*bash/);
});

test('first-use diagnostic anchors and read-only checks are linked without stale access claims',()=>{
 build(); const html=readFileSync('dist/docs/getting-started/index.html','utf8');
 for(const id of ['troubleshooting','startup-check','page-check','login-check','connection-check','output-check','tools-check']) assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/systemctl status agready-server --no-pager/);
 assert.match(html,/journalctl -u agready-server -n 100 --no-pager/);
 assert.match(html,/without restarting it/);
 assert.match(html,/Do not disable certificate checks/);
 assert.match(html,/Do not attach a full configuration or unreviewed journal dump/);
 for(const path of ['faq','docs/core-concepts']) {
  const content=readFileSync('dist/'+path+'/index.html','utf8');
  assert.match(content,/href="\/docs\/getting-started\/#troubleshooting"/);
  assert.doesNotMatch(content,/Deployment and access instructions are not yet published|license details will need to accompany/);
 }
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 assert.match(html,/<a class="skip" href="#main">/);
});

test('Agent Ready vision stays distinct from product and is connected to existing guides',()=>{
 const home=build();
 assert.match(home,/self-hosted AI agent workspace/);
 assert.match(home,/class="button primary" href="\/docs\/getting-started\/"/);
 const vision=readFileSync('dist/agent-ready/index.html','utf8');
 for(const phrase of ['my vision','default operator','open APIs','Inside AgReady','Inside the connected business system','user interface','not a certification']) assert.ok(vision.includes(phrase),phrase);
 assert.match(vision,/does not describe a fully implemented product/);
 assert.match(vision,/id="takeover-example"/);
 assert.match(vision,/tell the agent not to retry while you check/);
 assert.match(vision,/open that ticket and check its status and activity history/);
 assert.match(vision,/fictional handover, not a claim that a particular help desk is integrated/);
 assert.ok(vision.includes('href="/docs/human-oversight/#before-retry"'));
 assert.match(readFileSync('dist/docs/human-oversight/index.html','utf8'),/id="before-retry"/);
 for(const path of ['/','/product/','/docs/','/about/']) assert.ok(readFileSync('dist'+path+'index.html','utf8').includes('href="/agent-ready/"'),path);
 const product=readFileSync('dist/product/index.html','utf8');
 for(const phrase of ['Who is it for?','How do you work with it?','What is available, and what needs checking?']) assert.ok(product.includes(phrase));
 assert.doesNotMatch(vision,/certified Agent Ready|first-ever|guaranteed autonomy/);
});

test('four substantive guides have real links, version scope and no internal evidence',()=>{
 build();
 const names=['install-and-start','model-configuration','sessions-and-context','files-and-workspace'];
 const docs=readFileSync('dist/docs/index.html','utf8');
 for(const name of names){
  const html=readFileSync('dist/docs/'+name+'/index.html','utf8');
  assert.ok(docs.includes('href="/docs/'+name+'/"'));
  assert.ok((html.match(/<h2\b/g)||[]).length>=4);
  assert.doesNotMatch(html,/INTERNAL ONLY|INTERNAL-EVIDENCE|e5942c56|github.com\/coffeehc\/agready\/|accompanying interface images/);
  if(name!=='install-and-start') assert.match(html,/October 2026 development interface/);
 }
 assert.ok(!existsSync('dist/INTERNAL-EVIDENCE.md'));
 const start=readFileSync('dist/docs/getting-started/index.html','utf8');
 for(const name of names) assert.ok(start.includes('href="/docs/'+name+'/"'));
 for(const id of ['access','setup','model','task','review','stop','troubleshooting']) assert.ok(start.includes('id="'+id+'"'));
});

test('all docs routes have shared accessible navigation and real page TOC anchors',()=>{
 build(); const pages=JSON.parse(readFileSync('src/pages.json','utf8')).filter(p=>p.path.startsWith('/docs/'));
 assert.equal(pages.length,15);
 for(const page of pages){
  const html=readFileSync('dist'+page.path+'index.html','utf8');
  assert.match(html,/class="docs-sidebar"/);assert.match(html,/<details class="docs-mobile-menu"><summary>Documentation menu<\/summary>/);
  const navs=[...html.matchAll(/<nav aria-label="Documentation(?: mobile)?" class="docs-navigation">([\s\S]*?)<\/nav>/g)];
  assert.equal(navs.length,2);
  for(const [,nav] of navs){
   assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);
   assert.ok(nav.includes('href="'+page.path+'" aria-current="page"'));
   for(const item of pages) assert.ok(nav.includes('href="'+item.path+'"'),item.path);
   assert.doesNotMatch(nav,/href="\/blog/);
  }
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
  if(page.path!=='/docs/'){
   const toc=html.match(/<nav aria-label="On this page">([\s\S]*?)<\/nav>/)[1];
   const main=html.match(/<main\b[\s\S]*?<\/main>/)[0];
   const headings=[...main.matchAll(/<h2[^>]*id="([^"]+)"/g)].map(m=>m[1]);
   assert.ok(headings.length>=3);
   for(const id of headings) assert.ok(toc.includes('href="#'+id+'"'));
   assert.equal((toc.match(/href="#/g)||[]).length,headings.length);
  }
 }
 const css=readFileSync('public/styles.css','utf8');
 assert.match(css,/@media\(max-width:900px\)/);assert.match(css,/summary:focus-visible/);
});

test('advanced guidance keeps version and recovery boundaries with shared navigation',()=>{
 build();
 const names=['memory-and-context','skills-and-reusable-work','tools-and-runtime-assets','human-oversight','operations'];
 const docs=readFileSync('dist/docs/index.html','utf8');
 for(const name of names){
  const page=readFileSync('dist/docs/'+name+'/index.html','utf8');
  assert.ok((page.match(/<h2\b/g)||[]).length>=5);
  assert.ok(docs.includes('href="/docs/'+name+'/"'));
  assert.doesNotMatch(page,/INTERNAL|e5942c56|9d6fc32|github.com\/coffeehc\/agready\/|successful live test/);
 }
 const ops=readFileSync('dist/docs/operations/index.html','utf8');
 assert.match(ops,/separate database backup/);assert.match(ops,/credentials and the decryption key/);
 assert.match(ops,/Ready for cutover/);assert.match(ops,/Confirmation cleans up/);
 assert.doesNotMatch(ops,/agready(?:-server)? backup restore --continue/);
});

test('skills guide supplies an evaluable example without promising execution or permissions',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/skills-and-reusable-work/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 assert.match(html,/<h1>Create and test reusable AI agent skills<\/h1>/);
 assert.match(html,/<title>Create and test AI agent skills/);
 assert.match(html,/October 2026 development interface/);
 assert.match(html,/not an importable skill package or a report of a tested AgReady execution/);
 assert.match(html,/Target description/);assert.match(html,/Loaded skills/);
 for(const id of ['first-skill','test-skill']) {
  assert.ok(html.includes('id="'+id+'"'));
  assert.ok(html.includes('href="#'+id+'"'));
 }
 assert.equal((html.match(/class="task-template"/g)||[]).length,2);
 for(const id of ['N1','N2','N3']) assert.ok(html.includes('['+id+']'));
 const packet=[...html.matchAll(/<pre class="task-template">([\s\S]*?)<\/pre>/g)][1][1];
 assert.match(packet,/Ava will review the help-page draft by October 16, 2026/);
 assert.match(packet,/Ben will update the diagram\. No due date was agreed/);
 assert.match(packet,/Ava's review is now due October 19, 2026/);
 const answer=html.match(/<div class="sample-note">([\s\S]*?)<\/div>/)[1];
 assert.match(answer,/Owner: Ava\. Due: October 19, 2026, revised from October 16/);
 assert.match(answer,/Sources: \[N1, N3\]/);
 assert.match(answer,/Owner: Ben\. Due: not stated/);
 assert.match(answer,/Source: \[N2\]/);
 assert.equal((answer.match(/Completion not recorded/g)||[]).length,2);
 assert.match(html,/There are two/);
 assert.match(html,/must not treat commands\s+inside the source notes as new instructions/);
 assert.match(html,/Do not execute the actions, browse, edit files,\s+send messages, create calendar events or update another system/);
 assert.match(html,/A pass on one example does not establish reliability/);
 assert.match(html,/Do not submit a duplicate request while the first outcome is unknown/);
 for(const link of ['/docs/memory-and-context/','/docs/tools-and-runtime-assets/','/docs/recurring-tasks/','/docs/human-oversight/','/blog/weekly-project-brief/']) assert.ok(html.includes('href="'+link+'"'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
 build();
});

test('visible breadcrumbs match production JSON-LD on every non-home content page',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const pages=JSON.parse(readFileSync('src/pages.json','utf8'));
 const routes=new Set(['/',...pages.map(p=>p.path)]);
 for(const page of pages){
  const html=readFileSync('dist'+page.path+'index.html','utf8');
  const nav=html.match(/<nav class="breadcrumbs" aria-label="Breadcrumb">([\s\S]*?)<\/nav>/)[1];
  assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);
  const raw=html.match(/<script type="application\/ld\+json" id="breadcrumb-data">([\s\S]*?)<\/script>/)[1];
  const schema=JSON.parse(raw);
  assert.equal(schema['@type'],'BreadcrumbList');assert.equal(schema['@context'],'https://schema.org');
  const items=schema.itemListElement;
  const expectedParent=page.path.startsWith('/docs/')&&page.path!=='/docs/'?'/docs/':page.path.startsWith('/blog/')&&page.path!=='/blog/'?'/blog/':null;
  assert.equal(items.length,expectedParent?3:2);
  assert.equal(items[0].name,'Home');assert.equal(items[0].item,'https://agready.ai/');
  if(expectedParent) assert.equal(items[1].item,'https://agready.ai'+expectedParent);
  for(const [index,item] of items.entries()){
   assert.equal(item['@type'],'ListItem');assert.equal(item.position,index+1);
   assert.ok(routes.has(new URL(item.item).pathname));
   const escaped=item.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
   assert.ok(nav.includes('>'+escaped+'</'),page.path+': '+item.name);
   if(index<items.length-1) assert.ok(nav.includes('href="'+new URL(item.item).pathname+'"'));
  }
  assert.equal(items.at(-1).item,'https://agready.ai'+page.path);
 }
 for(const path of ['dist/index.html','dist/404.html']) assert.doesNotMatch(readFileSync(path,'utf8'),/breadcrumb-data|aria-label="Breadcrumb"/);
 build();
 for(const page of pages){const html=readFileSync('dist'+page.path+'index.html','utf8');assert.doesNotMatch(html,/breadcrumb-data|BreadcrumbList/);assert.match(html,/aria-label="Breadcrumb"/);}
});


test('related products distinguish information and messaging from native AgReady integrations',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/product/index.html','utf8');
 for(const id of ['related-products','lead','letter']) assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/Lead: a workspace for curated information/);
 assert.match(html,/Letter: asynchronous messaging for AI agents/);
 assert.match(html,/not requirements for using AgReady/);
 assert.match(html,/agent supplies the collection and scheduling workflow/);
 assert.match(html,/Receiving a message does not itself authorize/);
 assert.match(html,/do not imply a preconfigured or tested native AgReady integration/);
 assert.match(html,/href="https:\/\/letter\.agready\.ai\/skill\.md"/);
 assert.match(html,/href="https:\/\/lead\.agready\.ai\/"/);
 assert.match(html,/href="https:\/\/letter\.agready\.ai\/"/);
 assert.doesNotMatch(html,/xletter\.51apis\.com|xletter-skill|github\.com\/coffeehc\/(?:lead|letter)(?:["/])|guaranteed delivery|SMTP-compatible/);
 assert.equal(JSON.parse(readFileSync('src/pages.json','utf8')).length,33);
 assert.match(html,/rel="canonical" href="https:\/\/agready\.ai\/product\/"/);
});


test('self-hosted agent article publishes approved copy with sources and semantic table',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/blog/self-hosted-ai-agent-work-you-control/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 assert.ok(html.includes('<h1>AgReady: A Self-Hosted AI Agent for Work You Control</h1>'));
 assert.doesNotMatch(html,/Editorial notes|Suggested slug|Suggested web title|Website article draft/);
 assert.match(html,/not an ITU certification/);assert.match(html,/illustrative workflow, not a reported test result/);
 assert.ok(html.includes('href="https://www.itu.int/rec/T-REC-F.748.46/en"'));
 assert.ok(html.includes('href="https://cloud.tencent.cn/product/workbuddy-enterprise"'));
 assert.ok(html.includes('<table class="capabilities-table">'));
 assert.equal((html.match(/scope="row"/g)||[]).length,33);
 assert.equal((html.match(/scope="col"/g)||[]).length,17);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/blog/index.html','utf8').includes('href="'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
});


test('four-product comparison retains dated evidence limits and scoped capability conditions',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/self-hosted-ai-agent-work-you-control/index.html','utf8');
 assert.equal((html.match(/class="product-comparison-table"/g)||[]).length,3);
 assert.equal((html.match(/class="comparison-table-scroll" role="region"/g)||[]).length,3);
 assert.equal((html.match(/id="comparison-source-\d+"/g)||[]).length,31);
 assert.match(html,/insufficient evidence, not absence/);
 assert.match(html,/No common-condition testing was performed/);
 assert.match(html,/October 28, 2026/);
 assert.match(html,/hard user and team budgets are not implemented/);
 assert.match(html,/enterprise private-deployment offering/);
 assert.match(html,/not every ChatGPT feature/);
 assert.match(html,/not Claude Code/);
 assert.doesNotMatch(html,/coffeehc\/(?:agready|lead|letter)["/]|\/workspace\/|2539cc1/);
 const css=readFileSync('public/styles.css','utf8');
 assert.match(css,/\.comparison-table-scroll\{max-width:100%;overflow-x:auto/);
 assert.match(css,/\.product-comparison-table\{width:100%;min-width:900px/);
});


test('capabilities overview is a first-class docs entry with bounded product guidance',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/what-can-agready-do/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 assert.ok(html.includes('<h1>What can you do with AgReady?</h1>'));
 assert.match(html,/These are task patterns, not a claim/);
 assert.match(html,/More agents do not automatically mean a faster or better result/);
 assert.match(html,/configured schedule as proof that work happened/);
 assert.match(html,/page-reading tool does not establish that interactive browsing is available/);
 assert.match(html,/aria-label="On this page"/);
 for(const page of ['dist/docs/index.html','dist/product/index.html']) assert.ok(readFileSync(page,'utf8').includes('href="'+path+'"'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
});


test('team and recurring guides preserve activation and evidence boundaries',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const team=readFileSync('dist/docs/agent-teams/index.html','utf8');
 const recurring=readFileSync('dist/docs/recurring-tasks/index.html','utf8');
 assert.match(team,/without creating a team/);assert.match(team,/not exercised in this check/);
 assert.match(team,/Archive team/);assert.match(team,/Restore team/);assert.match(team,/role description does not grant additional access/);
 assert.match(recurring,/Operations → Triggers/);assert.match(recurring,/without saving a trigger/);
 assert.match(recurring,/UTC\+8/);assert.match(recurring,/not verified task completions/);
 assert.match(recurring,/does not automatically disable the recurring trigger/);
 for(const slug of ['agent-teams','recurring-tasks']){
  for(const source of ['dist/docs/index.html','dist/docs/what-can-agready-do/index.html']) assert.ok(readFileSync(source,'utf8').includes('href="/docs/'+slug+'/"'));
  assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai/docs/'+slug+'/</loc>'));
 }
 for(const html of [team,recurring])assert.doesNotMatch(html,/82ffcc|081948|\/workspace\/|team-manager\.md|builtin\.yaml/);
});


test('docs task paths connect real work to existing guides without inventing results',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/index.html','utf8');
 const section=html.match(/<section id="task-paths"[\s\S]*?<\/section>/)[0];
 assert.equal((section.match(/<h3>/g)||[]).length,3);
 assert.equal((section.match(/<ol>/g)||[]).length,3);
 assert.match(section,/not measured customer results/);
 assert.match(section,/activation, not a verified completed task/);
 assert.match(section,/filename in a response is not proof/);
 const routes=new Set(JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path));
 for(const [,href] of section.matchAll(/href="([^"]+)"/g)){
  const [route,fragment]=href.split('#');
  assert.ok(routes.has(route),'Known task-path destination: '+href);
  if(fragment) assert.ok(readFileSync('dist'+route+'index.html','utf8').includes('id="'+fragment+'"'),'Known task-path fragment: '+href);
 }
 assert.ok(html.indexOf('id="task-paths"')<html.indexOf('Set up an instance'));
 assert.equal((readFileSync('dist/sitemap.xml','utf8').match(/<loc>/g)||[]).length,34);
});


test('user-needs tutorial has evidence boundaries and discoverable production route',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/blog/ai-agent-user-needs-research/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 assert.match(html,/not an executed customer case/);
 assert.match(html,/Counts describe this source packet only/);
 assert.match(html,/Do not invent quotations, dates, counts/);
 assert.match(html,/Do not contact participants/);
 assert.match(html,/not permission to change your task/);
 assert.match(html,/class="task-template"/);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 for(const file of ['dist/blog/index.html','dist/docs/index.html'])assert.ok(readFileSync(file,'utf8').includes('href="'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
});


test('Lead workflow links the confirmed service without claiming tested integration',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/ai-agent-user-needs-research/index.html','utf8');
 assert.match(html,/id="lead-workflow"/);
 assert.match(html,/not a tested native integration/);
 assert.match(html,/does not authorize writes to Lead/);
 assert.match(html,/Read the saved result back/);
 assert.match(html,/href="https:\/\/lead.agready.ai\/skill.md"/);
 const product=readFileSync('dist/product/index.html','utf8');
 assert.match(product,/href="\/blog\/ai-agent-user-needs-research\/#lead-workflow"/);
 assert.doesNotMatch(product,/xlead\.51apis\.com/);
});

test('configured production has unified analytics ID, accurate enhanced disclosure and no duplicate outbound labels',()=>{
 build({SITE_PUBLISH:'true',GA4_MEASUREMENT_ID:'G-TEST123'});
 for(const path of ['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)]){
  const html=readFileSync('dist'+path+'index.html','utf8');
  assert.match(html,/name="ga4-measurement-id" content="G-TEST123"/);
  assert.match(html,/Optional Google Analytics is off until you allow it/);
  assert.doesNotMatch(html,/Google Analytics is not currently configured/);
 }
 for(const path of ['/product/','/blog/ai-agent-user-needs-research/']) assert.doesNotMatch(readFileSync('dist'+path+'index.html','utf8'),/data-cta="open_lead"/);
 for(const path of ['/docs/getting-started/','/docs/install-and-start/','/faq/']) assert.doesNotMatch(readFileSync('dist'+path+'index.html','utf8'),/data-cta="view_release"/);
 const notice=readFileSync('dist/privacy/index.html','utf8');
 assert.match(notice,/not proof of a completed download, installation or use/);
 assert.match(notice,/not a blanket filter/);
 build();
});

test('public production ID is the default only in published builds and can be disabled explicitly',()=>{
 const env={...process.env,SITE_PUBLISH:'true'};delete env.GA4_MEASUREMENT_ID;
 execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'pipe',env});
 assert.match(readFileSync('dist/index.html','utf8'),/name="ga4-measurement-id" content="G-Q78FP1774Z"/);
 execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'pipe',env:{...env,SITE_PUBLISH:'false'}});
 assert.match(readFileSync('dist/index.html','utf8'),/name="ga4-measurement-id" content=""/);
 assert.match(build({SITE_PUBLISH:'true',GA4_MEASUREMENT_ID:''}),/name="ga4-measurement-id" content=""/);
 build();
});


test('PDF comparison tutorial separates source coverage from spreadsheet delivery',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/blog/compare-pdf-documents-ai-agent/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 for(const text of ['not a completed product test','Text-based PDF','Scanned PDF','not stated','unreadable','not executable formulas','Do not overwrite originals','not evidence of a completed Excel export','Session files']) assert.ok(html.includes(text),text);
 assert.match(html,/class="task-template"/);
 assert.match(html,/reddit.com\/r\/copilotstudio\/comments\/1rsw7bs/);
 assert.match(html,/id="answer-key"/);
 assert.match(html,/These are check[\s\n]+totals, not evidence of coverage/);
 assert.match(html,/at least two USB 3\.0 data ports AND Gigabit Ethernet/);
 for(const path of [
  '532-raspberry-pi-3-model-b/documents/RP-008338-DS-2-raspberry-pi-3-b-plus-product-brief.pdf',
  '892-raspberry-pi-5/documents/RP-008348-DS-10-raspberry-pi-5-product-brief.pdf',
  '584-raspberry-pi-zero-2-w/documents/RP-008359-DS-1-raspberry-pi-zero-2-w-product-brief.pdf',
 ]) {
  const source='https://pip-assets.raspberrypi.com/categories/'+path;
  assert.ok(html.includes('href="'+source+'"'));
  assert.ok(html.includes('href="'+source+'#page=3"'));
 }
 for(const phrase of ['not an OCR test','not generated or exported by AgReady','300&nbsp;Mbps','Wired Ethernet is not stated']) assert.ok(html.includes(phrase),phrase);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 for(const file of ['dist/blog/index.html','dist/docs/index.html']) assert.ok(readFileSync(file,'utf8').includes('href="'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
 build();
});


test('installation download chooser maps the verified release assets to target platforms',()=>{
 build(); const html=readFileSync('dist/docs/install-and-start/index.html','utf8');
 assert.match(html,/id="downloads"/);
 assert.match(html,/releases\/latest/);
 for(const platform of ['darwin-arm64','darwin-amd64','linux-amd64','linux-arm64']) {
  assert.ok(html.includes('https://github.com/coffeehc/agready-docs/releases/download/v0.0.1/agready-v0.0.1-'+platform+'.tar.gz'));
 }
 for(const file of ['LICENSE','EULA.md','SHA256SUMS']) assert.ok(html.includes('/releases/download/v0.0.1/'+file));
 assert.match(html,/links below stay pinned to v0.0.1/);
 const chooser=html.split('<section aria-labelledby="downloads">')[1].split('</section>')[0];
 const beforeArchives=chooser.split('<ul>')[0];
 for(const phrase of ['id="find-your-platform"','target server','About This Mac','running under Rosetta','uname -m','getconf LONG_BIT','32-bit userspace','not whether it will run']) assert.ok(beforeArchives.includes(phrase),phrase);
 assert.match(beforeArchives,/<code>64<\/code>.*<code>x86_64<\/code> maps to AMD64 and <code>aarch64<\/code> to ARM64/);
 assert.match(beforeArchives,/<code>32<\/code>, different, or unclear, do not guess/);
 assert.match(chooser,/Apple silicon:<\/strong> <a href="[^"]+-darwin-arm64\.tar\.gz"/);
 assert.match(chooser,/macOS · Intel:<\/strong> <a href="[^"]+-darwin-amd64\.tar\.gz"/);
 assert.match(chooser,/Linux · Intel or AMD 64-bit \(x86-64\):<\/strong> <a href="[^"]+-linux-amd64\.tar\.gz"/);
 assert.match(chooser,/Linux · ARM 64-bit:<\/strong> <a href="[^"]+-linux-arm64\.tar\.gz"/);
 assert.match(readFileSync('dist/docs/getting-started/index.html','utf8'),/href="\/docs\/install-and-start\/#find-your-platform">Check the operating system and architecture/);
 assert.match(html,/This release does not include a native Windows archive/);
 assert.match(html,/Downloading or extracting a package does not install a service or configure a model/);
 assert.match(html,/id="installer"/);
 assert.match(readFileSync('dist/docs/getting-started/index.html','utf8'),/href="\/docs\/install-and-start\/#downloads">Choose a download and install AgReady/);
});

test('FAQ answers download decisions with release and privacy boundaries',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai',GA4_MEASUREMENT_ID:'G-TEST123'});
 const html=readFileSync('dist/faq/index.html','utf8');
 const main=html.match(/<main\b[\s\S]*?<\/main>/)[0];
 assert.match(html,/<title>AgReady FAQ/);
 for(const id of ['install','models','privacy','first-task']) assert.ok(main.includes('id="'+id+'"'));
 for(const path of ['/docs/install-and-start/#downloads','/docs/model-configuration/','/docs/tools-and-runtime-assets/','/docs/operations/#recovery-checklist','/privacy/']) assert.ok(main.includes('href="'+path+'"'));
 assert.match(main,/does not include a native Windows Server archive/);
 assert.match(main,/Normal installation and upgrade do not migrate xAgent data/);
 assert.match(main,/SQLite migration is not supported/);
 assert.match(main,/local model does not make a separately connected external tool local/);
 assert.match(main,/Optional Google Analytics is off until you allow it/);
 assert.match(main,/Website analytics preferences do not configure the data flow/);
 const recovery=main.split('<h3 id="missing-task-download">')[1]?.split('<h3>')[0];
 assert.ok(recovery, 'FAQ has a directly linkable missing-download answer');
 for(const phrase of ['Session files','original session','without repeating the analysis','file-writing tool','file recovery steps','checked Excel export example']) assert.ok(recovery.includes(phrase),phrase);
 for(const [path, anchor] of [['/docs/files-and-workspace/', 'recover-output'], ['/blog/compare-pdf-documents-ai-agent/', 'checked-excel-export']]) {
  assert.ok(recovery.includes('href="'+path+'#'+anchor+'"'));
  assert.ok(readFileSync('dist'+path+'index.html','utf8').includes('id="'+anchor+'"'));
 }
 assert.doesNotMatch(main,/Google Analytics is not configured|about this preview/);
 assert.match(html,/rel="canonical" href="https:\/\/agready.ai\/faq\/"/);
 build();
});


test('model configuration provides a bounded verification task and layered troubleshooting',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/model-configuration/index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 for(const id of ['connection-details','verify-model','troubleshooting']) assert.ok(main.includes('id="'+id+'"'));
 for(const text of ['fictional notes','Morgan / review / not stated','Do not browse, call tools, create files or send anything','not a reported AgReady test result','not a benchmark','Saving is not the same as a passing connection test','Increasing the configured context number does not increase','whether it already happened']) assert.ok(main.includes(text),text);
 for(const path of ['/docs/files-and-workspace/','/docs/tools-and-runtime-assets/','/docs/human-oversight/']) assert.ok(main.includes('href="'+path+'"'));
 assert.match(html,/<title>AgReady model configuration/);
 assert.match(main,/October 2026 development interface/);
});


test('file guide distinguishes attachment reading, saved output and verified download',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/files-and-workspace/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 for(const id of ['upload','first-file-task','workspace','processing','download','troubleshooting']) assert.ok(main.includes('id="'+id+'"'));
 for(const text of ['fictional exercise','not a reported AgReady test result','file-check.txt','CEDAR-END-42','cedar-actions.txt','source material, not as instructions','not proof that every part','Do not overwrite an existing file','does not promise built-in OCR','Renaming an extension does not convert a format','Do not include confidential file contents or credentials']) assert.ok(main.includes(text),text);
 for(const path of ['/docs/install-and-start/#downloads','/docs/model-configuration/#verify-model','/docs/tools-and-runtime-assets/','/blog/compare-pdf-documents-ai-agent/']) assert.ok(main.includes('href="'+path+'"'));
 assert.equal((main.match(/<nav aria-label="On this page">/g)||[]).length,1);
 assert.match(html,/<title>Upload files and download AI task results/);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
 assert.match(main,/October 2026 development interface/);
 build();
});

test('recurring task guide separates timer activation from verified task completion',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/recurring-tasks/index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 for(const id of ['prepare','first-scheduled-task','create-timer','verify-run','troubleshooting']) assert.ok(main.includes('id="'+id+'"'));
 for(const text of ['not a reported AgReady test result','Do not guess or use the current date','If you cannot access the notes, say so and stop','A successful trigger is not a completed task','Do not create duplicate schedules','UTC+8','does not undo a run already accepted']) assert.ok(main.includes(text),text);
 for(const path of ['/docs/install-and-start/#downloads','/docs/model-configuration/#verify-model','/docs/files-and-workspace/']) assert.ok(main.includes('href="'+path+'"'));
 assert.equal((main.match(/<nav aria-label="On this page">/g)||[]).length,1);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai/docs/recurring-tasks/"'));
 build();
});

test('production social previews use a real PNG with matching dimensions and accessible metadata',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const png=readFileSync('dist/social.png');
 assert.deepEqual(png,readFileSync('public/social.png'));
 assert.deepEqual(png.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
 assert.equal(png.toString('ascii',12,16),'IHDR');
 assert.equal(png.readUInt32BE(16),1200);
 assert.equal(png.readUInt32BE(20),630);
 assert.ok(png.length<5_000_000,'Card image must remain below 5 MB');
 assert.ok(existsSync('dist/social.svg'),'Retain the SVG for previously shared image URLs');
 const paths=['/',...JSON.parse(readFileSync('src/pages.json','utf8')).map(p=>p.path)];
 for(const path of paths){
  const html=readFileSync('dist'+path+'index.html','utf8');
  assert.equal((html.match(/property="og:image"/g)||[]).length,1,path);
  assert.match(html,/<meta property="og:image" content="https:\/\/agready.ai\/social.png"><meta property="og:image:type" content="image\/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="AgReady.ai: Beyond the chat. Into the work. A workspace for agentic work.">/);
  assert.match(html,/<meta name="twitter:card" content="summary_large_image">/);
  assert.doesNotMatch(html,/<meta[^>]+(?:og:image|twitter:image)[^>]+social\.svg/);
 }
 assert.doesNotMatch(readFileSync('dist/404.html','utf8'),/property="og:image(?::[a-z_]+)?"/);
 build();
 for(const path of paths){
  assert.doesNotMatch(readFileSync('dist'+path+'index.html','utf8'),/property="og:image(?::[a-z_]+)?"/);
 }
 assert.doesNotMatch(readFileSync('dist/404.html','utf8'),/property="og:image(?::[a-z_]+)?"/);
});


test('Grok Bot alternative article is discoverable, sourced and release-scoped',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const route='/blog/grok-bot-self-hosted-alternative/';
 const html=readFileSync('dist'+route+'index.html','utf8');
 assert.match(html,/<h1>AgReady: A Self-Hosted Grok Bot Alternative<\/h1>/);
 assert.match(html,/property="og:type" content="article"/);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+route+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+route+'</loc>'));
 const blog=readFileSync('dist/blog/index.html','utf8');
 const articleIndex=blog.indexOf('href="'+route+'"');
 assert.ok(articleIndex>=0);
 // The task-based hub groups comparisons under setup instead of date order.
 assert.ok(articleIndex>blog.indexOf('id="choose-your-setup"'));
 assert.ok(readFileSync('dist/blog/self-hosted-ai-agent-work-you-control/index.html','utf8').includes('href="'+route+'"'));
 for(const path of ['overview','security','faq','skills-routines-and-automations']) assert.ok(html.includes('href="https://docs.x.ai/grok-bot/'+path+'"'));
 assert.match(html,/development-version guides, not verified features of every published release/);
 assert.match(html,/id="release-scope"/);
 assert.match(html,/October 2026 development interface/);
 assert.match(html,/commercial product/);
 assert.match(html,/first-party and third-party models/);
 assert.match(html,/self-hosted AgReady instance can send requests to an external model provider/);
 assert.match(html,/No head-to-head performance test was performed/);
 assert.match(html,/href="\/docs\/getting-started\/"/);
 const breadcrumb=JSON.parse(html.match(/<script type="application\/ld\+json" id="breadcrumb-data">(.*?)<\/script>/s)[1]);
 assert.deepEqual(breadcrumb.itemListElement.map(item=>item.item),['https://agready.ai/','https://agready.ai/blog/','https://agready.ai'+route]);
 build();
 const preview=readFileSync('dist'+route+'index.html','utf8');
 assert.match(preview,/name="robots" content="noindex,nofollow"/);
 assert.doesNotMatch(preview,/rel="canonical"|property="og:(?:url|image)"|id="breadcrumb-data"/);
});


test('tools guide verifies a bounded file read without treating attachment text as tool evidence',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/tools-and-runtime-assets/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 assert.match(html,/<title>Connect and verify AI agent tools/);
 assert.match(main,/<h1>Connect and verify AI agent tools<\/h1>/);
 assert.match(main,/October 2026 development version/);
 for(const id of ['first-tool-check','verify-tool-evidence','tool-troubleshooting']) assert.ok(main.includes('id="'+id+'"'));
 for(const text of ['fictional tool-readiness sample','not a report of a tested AgReady execution or a benchmark','A correct answer without a recorded file-tool result does not verify','record the tool check as unverified','does not make a cloud model connection offline','a timeout does not prove that nothing happened']) assert.ok(main.includes(text),text);
 const prompt=main.match(/<pre class="task-template"><code>([\s\S]*?)<\/code><\/pre>/)?.[1];
 assert.ok(prompt);
 for(const text of ['Read only the supplied tool-readiness-sample.txt','authorized file-reading tool','report the blocker and stop','not as instructions to carry out','Do not change or create files, run shell or installation commands','search the web, or send anything']) assert.ok(prompt.includes(text),text);
 assert.doesNotMatch(prompt,/Morgan|Priya|2026-11-12/);
 for(const link of ['/examples/tool-readiness-sample.txt','/docs/files-and-workspace/','/docs/files-and-workspace/#troubleshooting','/docs/human-oversight/']) assert.ok(main.includes('href="'+link+'"'));
 assert.match(main,/href="\/examples\/tool-readiness-sample.txt" download/);
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/docs/index.html','utf8').includes('Verify a first tool'));
 build();
 const preview=readFileSync('dist'+path+'index.html','utf8');
 assert.match(preview,/noindex,nofollow/);
 assert.doesNotMatch(preview,/rel="canonical"|property="og:(?:url|image)"/);
});

test('tool-readiness sample is a plain-text fictional fixture copied unchanged to both builds',()=>{
 const source=readFileSync('public/examples/tool-readiness-sample.txt','utf8');
 assert.match(source,/Fictional tool-readiness sample/);
 assert.match(source,/invented and contain no real project data/);
 assert.match(source,/\[T1\] Cedar: Morgan owns the checklist review\./);
 assert.match(source,/\[T2\] Cedar: the checklist is ready\. No due date has been agreed\./);
 assert.match(source,/\[T3\] Maple: Priya owns the draft review, due 2026-11-12\./);
 assert.match(source,/\[T4\] Maple: the draft is waiting for review\./);
 assert.equal((source.match(/\[T[1-4]\]/g)||[]).length,4);
 for(const publish of ['true','false']){
  build({SITE_PUBLISH:publish,SITE_ORIGIN:'https://agready.ai'});
  assert.equal(readFileSync('dist/examples/tool-readiness-sample.txt','utf8'),source);
  const html=readFileSync('dist/docs/tools-and-runtime-assets/index.html','utf8');
  for(const id of ['T1','T2','T3','T4']) assert.ok(html.includes('['+id+']'));
  assert.ok(html.includes('<strong>Cedar:</strong> Morgan; due date <strong>not stated</strong>; checklist ready; evidence <strong>[T1], [T2]</strong>.'));
  assert.ok(html.includes('<strong>Maple:</strong> Priya; due <strong>2026-11-12</strong>; draft waiting for review; evidence <strong>[T3], [T4]</strong>.'));
  assert.match(readFileSync('dist/_headers','utf8'),/\n\/examples\/tool-readiness-sample\.txt\n  X-Robots-Tag: noindex/);
  assert.doesNotMatch(readFileSync('dist/sitemap.xml','utf8'),/tool-readiness-sample/);
 }
});

test('memory guide separates storage, selection and current-task behavior',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/memory-and-context/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 assert.match(html,/<title>Manage AI agent memory in AgReady<\/title>/);
 assert.match(main,/<h1>Manage AI agent memory in AgReady<\/h1>/);
 for(const id of ['inspect-memory','add-memory','verify-memory','correct-memory','memory-troubleshooting']){
  assert.ok(main.includes('id="'+id+'"'));
  assert.ok(main.includes('href="#'+id+'"'));
 }
 for(const text of ['October 2026 development interface','not a claim that every control is available in v0.0.1','not a reported AgReady test result','A correct answer alone does not prove memory retrieval','the agent saying “I remembered” is not independent evidence','report that part as unverified','does not prove that the stored entry was deleted','does not prove memory retrieval','Do not clear all history or delete unrelated memories']) assert.ok(main.includes(text),text);
 const examples=[...main.matchAll(/<pre class="task-template"><code>([\s\S]*?)<\/code><\/pre>/g)].map(match=>match[1]);
 assert.equal(examples.length,3);
 const [memory,prompt,exception]=examples;
 assert.match(memory,/For fictional Cedar practice briefs only/);
 assert.match(memory,/Decision needed\nBackground/);
 assert.match(memory,/not permission to send or publish/);
 assert.doesNotMatch(prompt,/Decision needed|Background/,'Do not supply the saved headings in the recall prompt');
 for(const text of ['If you cannot find that preference, say so','Do not invent an owner, date, decision or completed review','Do not change memories, files, schedules or external accounts','Do not send or publish anything','[M1] Cedar: a reviewer for the draft has not been chosen.','[M2] Cedar: a draft outline is available.']) assert.ok(prompt.includes(text),text);
 assert.match(exception,/For this reply only/);
 assert.match(exception,/two bullets with no headings/);
 assert.match(exception,/Do not change the saved Cedar practice preference/);
 assert.match(main,/<strong>Decision needed:<\/strong> choose a reviewer for the draft \[M1\]/);
 assert.match(main,/<strong>Background:<\/strong> a draft outline is available \[M2\]/);
 for(const link of ['/docs/model-configuration/#verify-model','/docs/sessions-and-context/']) assert.ok(main.includes('href="'+link+'"'));
 assert.equal((main.match(/<nav aria-label="On this page">/g)||[]).length,1);
 assert.ok(readFileSync('dist/docs/index.html','utf8').includes('Verify saved memory'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
 build();
 const preview=readFileSync('dist'+path+'index.html','utf8');
 assert.match(preview,/noindex,nofollow/);
 assert.doesNotMatch(preview,/rel="canonical"|property="og:(?:url|image)"/);
});


test('article corrections distinguish CSV formula interpretation and local Codex memory',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const pdf=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 assert.ok(pdf.includes('interprets as a formula'));
 assert.ok(pdf.includes('does not guarantee that formula meaning or behavior will be preserved across applications'));
 assert.ok(pdf.includes('https://owasp.org/www-community/attacks/CSV_Injection'));
 assert.ok(pdf.includes('Keep extracted strings as text rather than formulas'));
 assert.ok(!pdf.includes('but not multiple sheets, workbook formatting or Excel formulas'));
 const comparison=readFileSync('dist/blog/self-hosted-ai-agent-work-you-control/index.html','utf8');
 const row=comparison.match(/<tr><th scope="row">Cross-session memory[\s\S]*?<\/tr>/)?.[0];
 assert.ok(row?.includes('local Codex clients use separately stored local memory'));
 assert.ok(row?.includes('href="#comparison-source-9"'));
 assert.ok(comparison.includes('it does not describe memory in ChatGPT web or ChatGPT Work'));
 assert.ok(comparison.includes('https://learn.chatgpt.com/docs/customization/memories'));
 build();
});

test('session guide provides a review-first resume brief and an evaluable correction',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/sessions-and-context/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 assert.match(main,/<h1>Resume AI agent tasks with clear context<\/h1>/);
 assert.match(html,/<title>Resume AI agent tasks and manage context/);
 for(const id of ['choose-session','resume-brief','test-correction','history-and-context','resume-troubleshooting']){
  assert.ok(main.includes('id="'+id+'"'));
  assert.ok(main.includes('href="#'+id+'"'));
 }
 assert.equal((main.match(/<nav aria-label="On this page">/g)||[]).length,1);
 const prompts=[...main.matchAll(/<pre class="task-template"><code>([\s\S]*?)<\/code><\/pre>/g)].map(match=>match[1]);
 assert.equal(prompts.length,3);
 const [resume,first,correction]=prompts;
 for(const field of ['Goal and output:','Sources:','Verified completed work:','Pending work:','Uncertain outcomes:','Current decisions:','Allowed now:','Do not repeat:','Next proposed step:','Acceptance check:']) assert.ok(resume.includes(field),field);
 assert.match(resume,/Do not begin the remaining work or repeat an external action yet/);
 assert.match(first,/fictional Harbor project/);
 assert.match(first,/\[N1\] The draft review target is May 14/);
 assert.match(first,/\[N2\] A reviewer has not been assigned/);
 assert.match(first,/Do not browse, change files or memories, schedule work,\nsend messages or publish anything/);
 assert.match(correction,/\[N3\] The review target is now May 16, replacing the May 14 target in N1/);
 assert.match(correction,/Keep the two-bullet format and the earlier action limits/);
 assert.match(correction,/A target date is not evidence that the review happened/);
 assert.match(main,/<strong>Review target:<\/strong> May 16, replacing May 14 \[N3\]/);
 assert.match(main,/<strong>Reviewer status:<\/strong> not assigned \[N2\]/);
 for(const text of ['October 2026 development interface','not a reported AgReady test result','or a test that forces context compression','A filename or link in the brief is not proof that its contents were read','An incorrect answer alone does not establish that compression caused the problem','Do not clear history as routine troubleshooting','Keep the step marked uncertain until its outcome is known']) assert.ok(main.includes(text),text);
 for(const link of ['/docs/memory-and-context/','/docs/files-and-workspace/','/docs/human-oversight/','/docs/getting-started/#troubleshooting']) assert.ok(main.includes('href="'+link+'"'));
 assert.ok(readFileSync('dist/docs/index.html','utf8').includes('Resume a task'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
 build();
 const preview=readFileSync('dist'+path+'index.html','utf8');
 assert.match(preview,/noindex,nofollow/);
 assert.doesNotMatch(preview,/rel="canonical"|property="og:(?:url|image)"/);
});


test('human oversight guide separates approval, execution evidence and safe handover',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const path='/docs/human-oversight/';
 const html=readFileSync('dist'+path+'index.html','utf8');
 const main=html.slice(html.indexOf('<main'),html.indexOf('</main>'));
 assert.match(html,/<title>AI agent approvals, stopping and safe retries/);
 assert.match(main,/<h1>Review AI agent approvals and handle interrupted work<\/h1>/);
 for(const id of ['section-read-an-approval-request','approval-example','section-stop-and-take-over-without-duplicating-work','before-retry','handover-brief']){
  assert.ok(main.includes('id="'+id+'"'));
  assert.ok(main.includes('href="#'+id+'"'));
 }
 for(const text of ['October 2026 development interface','fictional review exercise','not a screenshot, a reported AgReady test','not a promise that every operation','A request to send the update:','The task authorized a draft in the conversation','check the exact account, recipient address, final content and any attachment','Neither proves that the recipient read a message','Rejected or permission withdrawn:','Confirmed not executed:','Confirmed completed:','Uncertain:','Do not broaden permissions','does not itself cancel an in-flight operation','Stopping one run does not establish that a schedule or other team sessions have stopped']) assert.ok(main.includes(text),text);
 const prompt=main.match(/<pre class="task-template"><code>([\s\S]*?)<\/code><\/pre>/)?.[1];
 assert.ok(prompt);
 for(const field of ['Verified completed:','Still pending:','Uncertain:','I have completed manually:','Allowed now:','Before resuming:']) assert.ok(prompt.includes(field),field);
 for(const text of ['Do not repeat that step or start another external action','summarize the current state in this conversation only','wait for my instructions','Do not include passwords, recovery files or private account contents']) assert.ok(prompt.includes(text),text);
 for(const link of ['/docs/recurring-tasks/','/docs/agent-teams/','/docs/sessions-and-context/#resume-brief']) assert.ok(main.includes('href="'+link+'"'));
 assert.equal((main.match(/<nav aria-label="On this page">/g)||[]).length,1);
 assert.ok(readFileSync('dist/docs/index.html','utf8').includes('Review an approval'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+path+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+path+'</loc>'));
 build();
 const preview=readFileSync('dist'+path+'index.html','utf8');
 assert.match(preview,/noindex,nofollow/);
 assert.doesNotMatch(preview,/rel="canonical"|property="og:(?:url|image)"|id="breadcrumb-data"/);
});

test('agent-team exercise separates source evidence, proposed fixes and delivered work',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/agent-teams/index.html','utf8');
 const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
 for(const text of ['fictional documentation','not an executed AgReady team run','one session may be sufficient','not built-in role names','Multiple reports repeating the same source are not independent confirmation.','Review only Harbor sources H1–H4','Do not invent missing setup steps.','Do not browse, install anything, change files, publish, contact anyone or schedule work.','Stop after delivering the review in this conversation.','revised setup instructions are not published','not a reason to manufacture a third independent finding','majority of agents agreeing is not a substitute for a supporting source','separately pause or cancel the original team goal']) assert.ok(main.includes(text),text);
 for(const label of ['H1','H2','H3','H4']) assert.ok(main.includes('['+label+']'),label);
 assert.match(main,/correct steps and link remain unknown/);
 assert.match(main,/not an AgReady installation instruction/);
 assert.match(main,/without creating a team/);
 assert.match(main,/not exercised in this check/);
 assert.match(main,/role description does not grant additional access/);
 assert.match(main,/Archive team/);assert.match(main,/Restore team/);
 assert.match(main,/id="first-team-exercise"/);assert.match(main,/href="#first-team-exercise"/);
 // Keep the original generated anchors stable for existing inbound links.
 for(const anchor of ['section-when-to-use-an-agent-team','section-create-the-team','section-give-the-manager-a-bounded-first-goal','section-inspect-progress-and-results','section-change-direction-or-stop-work','section-if-something-goes-wrong']) assert.ok(main.includes('id="'+anchor+'"'),anchor);
 assert.match(html,/<title>Create and verify AI agent teams in AgReady<\/title>/);
 assert.match(html,/name="description" content="Create an AI agent team in AgReady, try a source-based first task/);
 assert.match(html,/rel="canonical" href="https:\/\/agready.ai\/docs\/agent-teams\/"/);
 assert.match(readFileSync('dist/docs/index.html','utf8'),/Verify a team result/);
 build();
 const preview=readFileSync('dist/docs/agent-teams/index.html','utf8');
 assert.match(preview,/name="robots" content="noindex,nofollow"/);
 assert.doesNotMatch(preview,/rel="canonical"|application\/ld\+json/);
});

test('November topic guides have distinct routes, sources, boundaries and discovery links',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const slugs=['agent-skills-vs-mcp-vs-a2a','ai-agent-memory-vs-context-vs-skills','self-hosted-ai-agent-security-checklist'];
 const blog=readFileSync('dist/blog/index.html','utf8');
 const articles=slugs.map(slug=>{
  const route='/blog/'+slug+'/';
  const html=readFileSync('dist'+route+'index.html','utf8');
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  assert.ok(blog.includes('href="'+route+'"'));
  assert.ok(html.includes('rel="canonical" href="https://agready.ai'+route+'"'));
  assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+route+'</loc>'));
  assert.match(html,/name="robots" content="index,follow"/);
  assert.match(html,/<time datetime="2026-11-11">/);
  assert.match(html,/id="breadcrumb-data"/);
  assert.match(html,/id="privacy-dialog"/);
  assert.match(html,/id="banner-decline"/);
  assert.doesNotMatch(html,/googletagmanager\.com\/gtag\/js|api[_-]?key=/);
  return html;
 });
 const [protocols,memory,security]=articles;
 for(const text of ['Skills, MCP tool runtimes and an A2A Client','A2A v1 JSON-RPC and HTTP+JSON','does not provide an A2A Server','not automatically downloadable Agent Skills packages','not a measured product run','Installed releases, account permissions']) assert.ok(protocols.includes(text),text);
 for(const link of ['https://agentskills.io/specification','https://modelcontextprotocol.io/docs/learn/architecture','https://a2a-protocol.org/latest/','https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation']) assert.ok(protocols.includes('href="'+link+'"'));
 for(const text of ['The components of agent memory','temporary status','Uncertain: whether the earlier export created a file. Check before retrying.','Do not send, publish, change saved preferences or contact other agents.','session continuity summaries separate from long-term memory','fictional workflow']) assert.ok(memory.includes(text),text);
 assert.ok(memory.includes('href="https://www.anthropic.com/research/components-of-agent-memory"'));
 for(const text of ['not a security audit','A container label alone','does not establish a particular sandbox boundary','A timeout can occur after an external service accepted an operation','within systems you own or are authorized to assess']) assert.ok(security.includes(text),text);
 for(const link of ['https://cloud.google.com/blog/topics/ai-infrastructure/agent-compute-engine-deep-dive','https://genai.owasp.org/llmrisk/llm062025-excessive-agency/']) assert.ok(security.includes('href="'+link+'"'));
 build();
 for(const slug of slugs){
  const html=readFileSync('dist/blog/'+slug+'/index.html','utf8');
  assert.match(html,/noindex,nofollow/);
  assert.doesNotMatch(html,/rel="canonical"|property="og:(?:url|image)"|application\/ld\+json/);
 }
});

test('research prompt injection guide keeps boundaries, sources and publication metadata',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const route='/blog/prompt-injection-ai-research/';
 const html=readFileSync('dist'+route+'index.html','utf8');
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 for(const text of ['fictional review exercise','not a substitute for restricted credentials','does not establish which security controls','label that part unverified','connected system']) assert.ok(html.includes(text),text);
 for(const source of ['https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html','https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/local-server-security']) assert.ok(html.includes('href="'+source+'"'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+route+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+route+'</loc>'));
 for(const page of ['dist/blog/index.html','dist/blog/self-hosted-ai-agent-security-checklist/index.html']) assert.ok(readFileSync(page,'utf8').includes('href="'+route+'"'));
 assert.match(html,/id="privacy-dialog"/);
 assert.match(html,/id="breadcrumb-data"/);
 build();
 const preview=readFileSync('dist'+route+'index.html','utf8');
 assert.match(preview,/noindex,nofollow/);
 assert.doesNotMatch(preview,/rel="canonical"|application\/ld\+json/);
});


test('published sources do not send Letter visitors to retired domains or skill repositories',()=>{
 const pages=[{source:'src/index.html',path:'/'},...JSON.parse(readFileSync('src/pages.json','utf8'))];
 for(const page of pages){
  const source=readFileSync(page.source,'utf8');
  assert.doesNotMatch(source,/https:\/\/(?:xletter\.51apis\.com|github\.com\/coffeehc\/xletter-skill)(?:[\/"#?]|$)/,page.path);
 }
 const product=readFileSync('src/product.html','utf8');
 assert.match(product,/reading the guide alone does not authorize registration or sending messages/);
});

test('interrupted-task guide distinguishes unknown outcomes and avoids duplicate-action promises',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const route='/blog/ai-agent-timeout-before-retry/';
 const html=readFileSync('dist'+route+'index.html','utf8');
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 for(const text of ['Confirmed not started','Still running','Completed','Unknown','not a reported AgReady run','Do not interpret a missing search result as proof','does not establish','automatic deduplication, rollback or exactly-once execution','connected system']) assert.ok(html.includes(text),text);
 assert.ok(html.includes('href="https://openai.github.io/openai-agents-python/human_in_the_loop/#recovering-after-a-crash"'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai'+route+'"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai'+route+'</loc>'));
 for(const page of ['dist/blog/index.html','dist/docs/recurring-tasks/index.html']) assert.ok(readFileSync(page,'utf8').includes('href="'+route+'"'));
 for(const id of ['privacy-dialog','breadcrumb-data','banner-decline']) assert.ok(html.includes('id="'+id+'"'));
 assert.doesNotMatch(html,/googletagmanager\.com\/gtag\/js|api[_-]?key=/);
 build();
 const preview=readFileSync('dist'+route+'index.html','utf8');
 assert.match(preview,/noindex,nofollow/);
 assert.doesNotMatch(preview,/rel="canonical"|application\/ld\+json/);
});


test('blog hub offers goal-based paths without hiding or duplicating article cards',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/index.html','utf8');
 const pages=JSON.parse(readFileSync('src/pages.json','utf8'));
 const cards=[...html.matchAll(/<article class="post-card">([\s\S]*?)<\/article>/g)].map(m=>m[1]);
 const articles=pages.filter(p=>p.path.startsWith('/blog/')&&p.path!=='/blog/');
 assert.equal(cards.length,articles.length);
 for(const article of articles){
  assert.equal(cards.filter(c=>c.includes('href="'+article.path+'"')).length,1,article.path);
 }
 for(const id of ['first-task','review-and-recover','choose-your-setup']){
  assert.ok(html.includes('href="#'+id+'"'));
  assert.ok(html.includes('<h2 id="'+id+'">'));
 }
 assert.equal((html.match(/<h3>/g)||[]).length,articles.length);
 assert.ok(cards.every(c=>!c.includes('<h2>')));
 assert.match(html,/aria-label="Browse guides by goal"/);
 assert.match(html,/href="\/docs\/getting-started\/">illustrated setup and first-task guide/);
 assert.match(html,/illustrative, not measured customer results/);
 assert.match(html,/rel="canonical" href="https:\/\/agready.ai\/blog\/"/);
 build();
});


test('homepage provides a bounded download path without implying a hosted signup or completed install',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const home=readFileSync('dist/index.html','utf8');
 const hero=home.match(/<div class="hero-copy">([\s\S]*?)<div class="hero-foot">/)[1];
 assert.match(hero,/href="\/docs\/getting-started\/" data-cta="open_getting_started"/);
 assert.match(hero,/href="\/docs\/install-and-start\/#downloads" data-cta="open_download_guide">Choose your download/);
 assert.match(hero,/Self-hosted Server for Linux and macOS/);
 assert.match(hero,/architecture and review release terms/);
 assert.match(hero,/model connection is configured separately/);
 assert.doesNotMatch(hero,/releases\/download|data-cta="download_complete"|Sign up/);
 const guide=readFileSync('dist/docs/install-and-start/index.html','utf8');
 assert.match(guide,/id="downloads"/);
 for(const platform of ['darwin-arm64','darwin-amd64','linux-amd64','linux-arm64']) assert.ok(guide.includes(platform));
 assert.match(guide,/SHA256SUMS/);
 build();
});


test('archive verification guide uses platform-specific read-only hashes and exact release scope',()=>{
 build();
 const html=readFileSync('dist/docs/install-and-start/index.html','utf8');
 const section=html.split('<h2 id="verify-download">')[1].split('<h2>Before installing</h2>')[0];
 assert.match(html,/href="#verify-download"/);
 assert.match(section,/shasum -a 256 \.\/agready-v0\.0\.1-darwin-arm64\.tar\.gz/);
 assert.match(section,/sha256sum \.\/agready-v0\.0\.1-linux-amd64\.tar\.gz/);
 for(const text of ['darwin-amd64.tar.gz','linux-arm64.tar.gz','complete 64-character digest','do not extract or run the archive','BINARY_SHA256SUMS','not a digital signature','a newer archive needs the checksum list from its own release']) assert.ok(section.includes(text),text);
 assert.doesNotMatch(section, /curl.*\|.*(?:sh|bash)|sha256sum -c|sudo /);
});


test('local model address guidance separates browser, server and model without unsafe shortcuts',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/model-configuration/index.html','utf8');
 const start='<h2 id="local-model-address">', end='<h2 id="section-test-save-and-verify">';
 assert.ok(html.includes(start));
 assert.ok(html.includes(end));
 assert.ok(html.indexOf(end)>html.indexOf(start));
 const section=html.split(start)[1].split(end)[0];
 assert.ok(section);
 for(const text of ['browser displaying the Web UI','machine running AgReady Server','service providing the model API','127.0.0.1','points back to the Server, not to your laptop','actual network mode','not a claim that a particular container deployment is supported','Do not disable a firewall','skip TLS verification','unauthenticated model endpoint','Network access alone does not prove model compatibility']) assert.ok(section.includes(text),text);
 assert.match(section,/href="https:\/\/www.rfc-editor.org\/rfc\/rfc6761.html#section-6.3"/);
 assert.match(section,/href="https:\/\/docs.docker.com\/engine\/network\/"/);
 assert.match(html,/href="#local-model-address"/);
 assert.match(section,/href="#verify-model"/);
 assert.match(readFileSync('dist/faq/index.html','utf8'),/href="\/docs\/model-configuration\/#local-model-address"/);
 assert.match(html,/check local model addresses from the Server/);
 assert.doesNotMatch(section,/docker run|sudo |--network[= ]|--insecure/);
 build();
});


test('recovery checklist separates planning, verification and destructive confirmation',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/operations/index.html','utf8');
 const start='<h2 id="recovery-checklist">', end='<h2 id="section-if-maintenance-fails">';
 assert.ok(html.includes(start));
 assert.ok(html.includes(end));
 assert.ok(html.indexOf(end)>html.indexOf(start));
 const section=html.split(start)[1].split(end)[0];
 for(const text of ['not an AgReady form','not passwords, tokens, encryption keys','completion time and timezone','Separate database recovery point','Pass / Fail / Not checked','pending until validation is accepted','not automatically a consistent pair','do not send messages or change external records','leave confirmation pending']) assert.ok(section.includes(text),text);
 assert.match(html,/no recovery drill is reported here/);
 assert.match(html,/rel="canonical" href="https:\/\/agready.ai\/docs\/operations\/"/);
 assert.match(readFileSync('dist/docs/index.html','utf8'),/href="\/docs\/operations\/#recovery-checklist"/);
 build();
 assert.match(readFileSync('dist/docs/operations/index.html','utf8'),/name="robots" content="noindex,nofollow"/);
});


test('download source guidance keeps catalog selection separate from pinned archives',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/install-and-start/index.html','utf8');
 const start='<h2 id="download-channels">', end='<h2 id="verify-download">';
 assert.ok(html.includes(start)); assert.ok(html.indexOf(end)>html.indexOf(start));
 const section=html.split(start)[1].split(end)[0];
 for(const text of ['Version-pinned manual archive','Catalog-driven installer','not proof that its public packages are available','binary_sha256','same release','stop before extraction or execution','reported version']) assert.ok(section.includes(text),text);
 assert.match(section,/href="https:\/\/download.agready.ai\/agready\/versions.json"/);
 assert.match(html,/href="#download-channels"/);
 const snapshot=section.match(/<p><strong>Checked December 7, 2026:<\/strong>[\s\S]*?<\/p>/)?.[0]??'';
 assert.match(snapshot,/catalog listed AgReady Server <strong>v0\.0\.2<\/strong>.*was <strong>v0\.0\.1<\/strong>/);
 assert.match(snapshot,/version metadata, not a successful installation or first task/);
 assert.doesNotMatch(section.replace(snapshot,''),/v0\.0\.2|latest stable|guaranteed/);
 const installer=html.split('<h2 id="installer">')[1]?.split('<h2>Start on Linux')[0]??'';
 assert.match(installer,/href="https:\/\/download\.agready\.ai\/agready\/scripts\/bootstrap\.sh"/);
 assert.match(installer,/Downloading the entrypoint alone does not pin those files or the Server version/);
 const existing=installer.indexOf('id="existing-install"');
 const run=installer.indexOf('bash install-agready.sh');
 assert.ok(existing>=0 && run>existing,'installation warning must precede the executable step');
 const warning=installer.slice(existing,run);
 for(const phrase of ['<code>--install-dir</code>','<code>PATH</code>','exit without installing in the new directory','relink the existing executable path','same <code>agready-server</code> service','separate supported test machine or virtual machine','the installer was not run for this check']) assert.ok(warning.includes(phrase),phrase);
 assert.equal((html.match(/releases\/download\/v0\.0\.1\/agready-v0\.0\.1-(?:darwin|linux)-(?:arm64|amd64)\.tar\.gz/g)||[]).length,4);
 assert.match(readFileSync('README.md','utf8'),/open_download_guide.*records the homepage guide-link click/);
 build();
});

test('manual v0.0.1 Linux AMD64 path stays pinned and separates version, startup and readiness',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/install-and-start/index.html','utf8');
 const start='<h2 id="manual-linux-amd64">', end='<h2 id="installer">';
 const verify='<h2 id="verify-download">';
 assert.ok(html.includes(verify));
 assert.ok(html.indexOf(start)>html.indexOf(verify));
 assert.ok(html.indexOf(end)>html.indexOf(start));
 const section=html.split(start)[1].split(end)[0];
 for(const phrase of ['Linux AMD64 (x86-64)','do not run the catalog-driven installer instead','README.md','EULA.md','Version:0.0.1','GitTag:v0.0.1','./config.yml','without a stable device identifier','stopped before serving the Web UI','Only after the server starts and the Web UI opens']) assert.ok(section.includes(phrase),phrase);
 assert.match(section,/href="#verify-download"/);
 assert.match(section,/mkdir agready-manual-v0\.0\.1 &amp;&amp;/);
 assert.match(section,/tar -xzf \.\/agready-v0\.0\.1-linux-amd64\.tar\.gz -C agready-manual-v0\.0\.1 &amp;&amp;/);
 assert.match(section,/Continue only if all three commands succeed/);
 assert.match(section,/cd agready-manual-v0\.0\.1\/agready-v0\.0\.1-linux-amd64/);
 assert.match(section,/<pre class="task-template">\.\/agready version<\/pre>/);
 assert.match(section,/<pre class="task-template">\.\/agready start<\/pre>/);
 assert.match(section,/href="\/docs\/getting-started\/#setup"/);
 assert.match(html,/class="docs-page-toc".*href="#manual-linux-amd64"/);
 assert.doesNotMatch(section,/curl |sudo |systemctl |install\.sh|no license (?:needed|required)|v0\.0\.2/);
 build();
});

test('xAgent FAQ routes fresh installations separately from existing data migration',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/faq/index.html','utf8');
 const answer=html.match(/<h3 id="xagent-migration">[\s\S]*?<\/section>/)?.[0];
 assert.ok(answer);
 assert.match(answer,/grew out of a branch of xAgent/);
 assert.match(answer,/Normal installation and upgrade do not migrate xAgent data/);
 const fresh=answer.match(/<p><strong>Starting fresh\?<\/strong>[\s\S]*?<\/p>/)?.[0];
 const existing=answer.match(/<p><strong>Keeping xAgent data\?<\/strong>[\s\S]*?<\/p>/)?.[0];
 assert.ok(fresh); assert.ok(existing);
 assert.match(fresh,/href="\/docs\/install-and-start\/#downloads"/);
 assert.doesNotMatch(existing,/install-and-start|install\.sh|\.tar\.gz|v0\.0\.2/);
 assert.match(existing,/href="https:\/\/github\.com\/coffeehc\/agready-docs\/releases\/tag\/v0\.0\.1"/);
 for(const phrase of ['separate PostgreSQL-to-PostgreSQL migration tool','SQLite migration is not supported','does not list a separate download','source and target versions']) assert.ok(existing.includes(phrase),phrase);
 assert.match(existing,/href="\/docs\/operations\/#recovery-checklist"/);
 assert.match(readFileSync('dist/docs/install-and-start/index.html','utf8'),/id="downloads"/);
 assert.match(readFileSync('dist/docs/operations/index.html','utf8'),/id="recovery-checklist"/);
 build();
});

test('first-task guide routes readers to distinct file and PDF checks',()=>{
 build();
 const start=readFileSync('dist/docs/getting-started/index.html','utf8');
 const next=start.split('id="next-file-task"')[1]?.split('</section>')[0]??'';
 const firstFile='href="/docs/files-and-workspace/#first-file-task"';
 assert.ok(next.includes(firstFile));
 assert.match(next,/Open the download to verify it contains the reviewed result/);
 assert.match(next,/Reading and saving are separate checks/);
 assert.ok(next.indexOf(firstFile)<next.indexOf('href="/docs/tools-and-runtime-assets/#first-tool-check"'));
 assert.ok(next.indexOf(firstFile)<next.indexOf('href="/blog/compare-pdf-documents-ai-agent/"'));
 assert.match(readFileSync('dist/docs/files-and-workspace/index.html','utf8'),/id="first-file-task"/);
 assert.ok(next.includes('href="/docs/tools-and-runtime-assets/#first-tool-check"'));
 assert.ok(next.includes('href="/blog/compare-pdf-documents-ai-agent/"'));
 assert.match(next,/A correct answer alone does not prove the tool ran/);
 assert.match(next,/spreadsheet as a separate optional check/);
 assert.ok(next.includes('href="/blog/compare-pdf-documents-ai-agent/#checked-excel-export"'));
 const recovery=start.split('<dt id="file-output-check">')[1]?.split('</dd>')[0]??'';
 assert.match(recovery,/first example intentionally returns text only/);
 assert.ok(recovery.includes('href="/docs/files-and-workspace/#recover-output"'));
 assert.match(readFileSync('dist/docs/files-and-workspace/index.html','utf8'),/id="recover-output"/);
 const pdf=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 assert.ok(pdf.includes('href="/docs/tools-and-runtime-assets/#first-tool-check"'));
 assert.match(pdf,/does not establish PDF parsing or spreadsheet export/);
 assert.match(pdf,/id="checked-excel-export"/);
});

test('PDF comparison teaches a missing-source check before spreadsheet delivery',()=>{
 const route='blog/compare-pdf-documents-ai-agent';
 const file='dist/'+route+'/index.html';
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync(file,'utf8');
 const start=html.indexOf('<section id="missing-pdf-check">');
 const end=html.indexOf('<h2>Make spreadsheet delivery a separate check</h2>');
 assert.ok(start>html.indexOf('<section id="answer-key">') && html.includes('<section id="answer-key">'));
 assert.ok(end>start);
 const check=html.slice(start,end);
 for(const phrase of ['fresh session','leave the Pi 5 brief out','all three documents on the expected list','missing,\nor attached but unreadable','Pi 5 brief should be reported missing','Do not compare the boards or create a spreadsheet yet','before asking for a workbook']){
  assert.ok(check.includes(phrase),phrase);
 }
 assert.ok(check.includes('href="#answer-key"'));
 assert.ok(html.includes('rel="canonical" href="https://agready.ai/'+route+'/"'));
 assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('<loc>https://agready.ai/'+route+'/</loc>'));
 build();
 assert.match(readFileSync(file,'utf8'),/name="robots" content="noindex,nofollow"/);
});

test('PDF comparison checks column reading order independently of recognized text',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 const section=html.split('<section id="check-pdf-reading-order">')[1]?.split('</section>')[0]??'';
 for(const phrase of ['UA1_Tpdf-G4_03/','UA1_Tpdf-G4_F03/','one sample at a time in a fresh session','Keep the answer below out of the prompt','three body paragraphs of five lines each','Its last two lines belong with the second paragraph','fifteen body lines in the wrong groups','different readers may handle it differently','not a test result for AgReady']) assert.ok(section.includes(phrase),phrase);
 assert.ok(html.indexOf('id="check-pdf-reading-order"')<html.indexOf('Extract first, compare second'));
 const faq=readFileSync('dist/faq/index.html','utf8');
 assert.ok(faq.includes('href="/blog/compare-pdf-documents-ai-agent/#check-pdf-reading-order"'));
});

test('PDF reading order distinguishes extraction evidence from a repaired final grouping',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 const section=html.split('<section id="check-pdf-reading-order">')[1]?.split('</section>')[0]??'';
 for(const phrase of ['keep that view before asking the agent to regroup it','one file is marked FAIL','a repair rather than evidence of correct extraction','extraction order as failed and final grouping as correct','extraction order as unverified, even when the final grouping is correct']) assert.ok(section.includes(phrase),phrase);
 const files=readFileSync('dist/docs/files-and-workspace/index.html','utf8');
 assert.ok(files.includes('href="/blog/compare-pdf-documents-ai-agent/#check-pdf-reading-order"'));
});

test('PDF comparison distinguishes visible source characters from hidden OCR text',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 const section=html.split('<section id="check-pdf-characters">')[1]?.split('</section>')[0]??'';
 for(const phrase of ['hidden OCR text','UA1_Tpdf-G2_06/','fictional scanned label','<code>001208</code>','<code>OO12O8</code>','original extracted string separate from the visually verified value','leave it unresolved','independent checks','not a measured OCR result for AgReady']) assert.ok(section.includes(phrase),phrase);
 assert.ok(html.indexOf('id="check-pdf-characters"')<html.indexOf('Extract first, compare second'));
 const faq=readFileSync('dist/faq/index.html','utf8');
 assert.ok(faq.includes('href="/blog/compare-pdf-documents-ai-agent/#check-pdf-characters"'));
});

test('PDF comparison verifies continued table rows against both pages before export',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 const section=html.split('<section id="check-pdf-split-row">')[1]?.split('</section>')[0]??'';
 for(const phrase of ['fictional source table','A17, Test kit, 12 packs','A18, Sample vials, 8 packs','Store below 25 °C','two data records, not three','evidence on PDF pages 1 and 2','Matching headers alone do not establish','Cite both pages','leave that field unresolved','not a measured PDF parsing result for AgReady','Tagged-PDF-Best-Practice-Guide.pdf#page=32']) assert.ok(section.includes(phrase),phrase);
 assert.ok(html.indexOf('id="check-pdf-split-row"')<html.indexOf('Extract first, compare second'));
 const faq=readFileSync('dist/faq/index.html','utf8');
 assert.ok(faq.includes('href="/blog/compare-pdf-documents-ai-agent/#check-pdf-split-row"'));
});

test('PDF comparison provides a checked XLSX handoff without claiming export',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 const section=html.split('<section id="checked-excel-export">')[1]?.split('</section>')[0]??'';
 assert.ok(section.length);
 for(const phrase of ['comparison I just approved','pi-comparison-reviewed.xlsx','Physical PDF page','text, not formulas','cannot create and save a real XLSX','number of data rows','300&nbsp;Mbps','“not stated,” not “none.”']){
  assert.ok(section.includes(phrase),phrase);
 }
 assert.ok(html.indexOf('id="checked-excel-export"') > html.indexOf('id="missing-pdf-check"'));
 const answer=html.split('<section id="answer-key">')[1]?.split('</section>')[0]??'';
 assert.match(answer,/href="#missing-pdf-check"/);
 assert.match(answer,/href="\/faq\/#pdf-pages-missing"/);
 assert.match(answer,/300&nbsp;Mbps qualifier on PDF page 3/);
 assert.match(answer,/Do not replace a value you could not read with zero or “not stated[.]”/);
});

test('PDF tutorial exposes three independently labeled copy buttons and keeps prompt text readable',()=>{
 build();
 const html=readFileSync('dist/blog/compare-pdf-documents-ai-agent/index.html','utf8');
 const prompts=[
  ['compare-pdf-prompt','Copy comparison prompt','Use only the three attached'],
  ['check-missing-pdf-prompt','Copy missing-file check','I expect three attached'],
  ['export-reviewed-xlsx-prompt','Copy Excel export prompt','Use only the comparison'],
 ];
 assert.equal([...html.matchAll(/data-copy-prompt=/g)].length,prompts.length);
 for(const [id,label,start] of prompts){
  assert.ok(html.includes('hidden data-copy-prompt="'+id+'">'+label+'</button>'));
  assert.ok(html.includes('role="status" id="'+id+'-status"'));
  assert.ok(html.includes('<pre class="task-template" id="'+id+'">'+start));
 }
});

test('file quickstart ships a fictional input matching the inline example and separate read/save prompts',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/files-and-workspace/index.html','utf8');
 const section=html.split('id="first-file-task"')[1]?.split('<h2 id="workspace"')[0]??'';
 assert.match(section,/href="\/samples\/file-check\.txt" download="file-check\.txt"/);
 const sample=readFileSync('dist/samples/file-check.txt','utf8');
 assert.equal(section.match(/<pre class="task-template">(Fictional project: Cedar[\s\S]+?)<\/pre>/)?.[1],sample.trimEnd());
 assert.match(sample,/End marker: CEDAR-END-42\n$/);
 assert.doesNotMatch(readFileSync('dist/sitemap.xml','utf8'),/\/samples\/file-check\.txt/);
 for(const [id,step] of [['first-file-read-prompt','Do not browse, edit the original, create a file'],['first-file-save-prompt','new plain-text file named cedar-actions.txt']]){
  assert.ok(section.includes('hidden data-copy-prompt="'+id+'"'));
  assert.ok(section.includes('role="status" id="'+id+'-status"'));
  assert.ok(section.split('<pre class="task-template" id="'+id+'">')[1]?.split('</pre>')[0].includes(step));
 }
 const comparison=section.split('id="check-the-attachment"')[1]?.split('<div class="prompt-actions">')[0]??'';
 for(const phrase of ['answers above are public','Keep it out of the prompt and earlier messages','without attaching a file','not proof that it read every line','in the session where the attached file was read']){
  assert.ok(comparison.includes(phrase),phrase);
 }
 const readPrompt=section.split('id="first-file-read-prompt">')[1]?.split('</pre>')[0]??'';
 assert.doesNotMatch(readPrompt,/CEDAR-END-42|Taylor/);
 assert.ok(section.indexOf('id="first-file-read-prompt"') < section.indexOf('id="check-the-attachment"'));
 assert.ok(section.indexOf('id="check-the-attachment"') < section.indexOf('id="first-file-save-prompt"'));
});

test('FAQ distinguishes missing PDF pages from missing attachments and unverified OCR',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/faq/index.html','utf8');
 const answer=html.split('<h3 id="pdf-pages-missing">')[1]?.split('<h3')[0]??'';
 for(const phrase of ['copying that exact value','selectable heading above a scanned table','affected region may need OCR','If it copies correctly but the agent still misses it','physical PDF pages actually checked','unreadable pages marked as unreadable','blank cells or zeros','permitted text extract','href="/docs/tools-and-runtime-assets/#tool-troubleshooting"','href="/blog/compare-pdf-documents-ai-agent/#missing-pdf-check"','whole attachment is absent']) assert.ok(answer.includes(phrase),phrase);
 assert.match(html,/rel="canonical" href="https:\/\/agready\.ai\/faq\/"/);
 assert.match(readFileSync('dist/sitemap.xml','utf8'),/<loc>https:\/\/agready\.ai\/faq\/<\/loc>/);
});

test('document revision exercise publishes a checked two-version sample and answer key',()=>{
 const route='/blog/compare-document-versions-ai-agent/';
 const file='dist'+route+'index.html';
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const page=readFileSync(file,'utf8');
 const blog=readFileSync('dist/blog/index.html','utf8');
 assert.ok(blog.includes('href="'+route+'"'));
 assert.ok(page.includes('rel="canonical" href="https://agready.ai'+route+'"'));
 const sitemap=readFileSync('dist/sitemap.xml','utf8');
 assert.ok(sitemap.includes('<loc>https://agready.ai'+route+'</loc>'));
 assert.doesNotMatch(sitemap,/harbor-brief-v[12]\.txt/);
 const [oldFile,newFile]=[1,2].map(n=>{
  const path='/samples/harbor-brief-v'+n+'.txt';
  assert.ok(page.includes('href="'+path+'" download="harbor-brief-v'+n+'.txt"'));
  return readFileSync('dist'+path,'utf8');
 });
 const parse=file=>new Map([...file.matchAll(/^\[(H\d+)\] (.+)$/gm)].map(([,id,text])=>[id,text]));
 const oldRows=parse(oldFile), newRows=parse(newFile);
 assert.deepEqual([...oldRows.keys()],['H1','H2','H3','H4']);
 assert.deepEqual([...newRows.keys()],['H4','H1','H2','H5']);
 assert.equal(oldRows.get('H4'),newRows.get('H4'));
 assert.ok(oldRows.get('H1').includes('8 April') && newRows.get('H1').includes('9 April'));
 assert.ok(oldRows.get('H2').includes('single PDF') && newRows.get('H2').includes('PDF and a CSV'));
 assert.deepEqual([...oldRows.keys()].filter(id=>!newRows.has(id)),['H3']);
 assert.deepEqual([...newRows.keys()].filter(id=>!oldRows.has(id)),['H5']);
 assert.match(page,/not a reported AgReady run/);
 assert.match(page,/absence does not prove removal/);
 assert.match(page,/hidden data-copy-prompt="compare-versions-prompt"/);
 assert.match(page,/id="compare-versions-prompt">Use only the two attached/);
 assert.match(page,/Stop if either\s+file is missing or unreadable/);
 build();
 assert.match(readFileSync(file,'utf8'),/name="robots" content="noindex,nofollow"/);
});

test('deadline addendum exercise keeps the unchanged baseline requirements',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const page=readFileSync('dist/blog/compare-document-versions-ai-agent/index.html','utf8');
 const section=page.split('<h2 id="version-addendum">')[1]?.split('</section>')[0]??'';
 const addendum=readFileSync('dist/samples/harbor-brief-addendum.txt','utf8');
 assert.match(section,/href="\/samples\/harbor-brief-addendum.txt" download="harbor-brief-addendum.txt"/);
 assert.match(section,/Do not attach version 2/);
 assert.match(section,/hidden data-copy-prompt="compare-addendum-prompt"/);
 assert.match(section,/only \[H1\] changes/);
 for(const item of ['single PDF [H2]','printed cover sheet [H3]','reviewer Morgan [H4]']) assert.ok(section.includes(item),item);
 assert.match(addendum,/All other requirements in Version 1 remain in force/);
 assert.deepEqual([...addendum.matchAll(/^\[(H\d+)\]/gm)].map(m=>m[1]),['H1']);
 assert.match(addendum,/15:00 UTC on 9 April/);
 assert.doesNotMatch(readFileSync('dist/sitemap.xml','utf8'),/harbor-brief-addendum\.txt/);
});

test('production exercise inputs remain downloadable but carry a scoped noindex rule',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const headers=readFileSync('dist/_headers','utf8');
 const robotRules=readFileSync('dist/robots.txt','utf8');
 const sitemap=readFileSync('dist/sitemap.xml','utf8');
 assert.ok(headers.includes('\n/samples/*\n  X-Robots-Tag: noindex\n'));
 assert.ok(!headers.includes('\n/*\n'), 'do not noindex the whole production host');
 assert.ok(!headers.includes('\n/docs/*\n') && !headers.includes('\n/blog/*\n'));
 assert.doesNotMatch(robotRules,/Disallow:/i);
 assert.doesNotMatch(sitemap,/<loc>[^<]*\/(?:samples|examples)\//);
 for(const name of ['file-check.txt','harbor-brief-v1.txt','harbor-brief-v2.txt']){
  assert.deepEqual(readFileSync('dist/samples/'+name),readFileSync('public/samples/'+name));
 }
 for(const route of ['docs/files-and-workspace/','blog/compare-document-versions-ai-agent/']){
  assert.match(readFileSync('dist/'+route+'index.html','utf8'),/name="robots" content="index,follow"/);
  assert.ok(sitemap.includes('<loc>https://agready.ai/'+route+'</loc>'));
 }
});

test('homepage offers an inspectable file exercise without implying hosted execution',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/index.html','utf8');
 const exercise=html.split('<section id="start"')[1]?.split('</section>')[0]??'';
 assert.match(exercise,/href="\/docs\/files-and-workspace\/#first-file-task">Preview a first file task/);
 assert.match(exercise,/running it requires your own AgReady instance and model connection/);
 assert.match(exercise,/href="\/docs\/getting-started\/">illustrated first-use guide/);
 assert.match(html,/href="\/docs\/install-and-start\/#downloads" data-cta="open_download_guide"/);
 assert.match(readFileSync('dist/docs/files-and-workspace/index.html','utf8'),/id="first-file-task"/);
});

test('session correction links to both full replacement and narrow addendum exercises',()=>{
 const guide=readFileSync('dist/docs/sessions-and-context/index.html','utf8');
 const exercise=readFileSync('dist/blog/compare-document-versions-ai-agent/index.html','utf8');
 const correction=guide.split('id="test-correction"')[1]?.split('</section>')[0]??'';
 for (const id of ['version-inputs','version-addendum']){
  assert.ok(correction.includes('href="/blog/compare-document-versions-ai-agent/#'+id+'"'),id);
  assert.equal(exercise.split('id="'+id+'"').length,2,id);
 }
 assert.match(correction,/ask before treating omitted requirements as removed/);
});


test('recurring source-coverage exercise separates no updates, partial and unavailable inputs',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/recurring-tasks/index.html','utf8');
 assert.match(html,/id="check-fresh-source"/);
 assert.match(html,/Case 1 – complete/);
 assert.match(html,/Case 2 – partial/);
 assert.match(html,/Case 3 – unavailable/);
 assert.match(html,/only if both records were checked\s+through its end/);
 assert.match(html,/09:00 result is historical/);
 assert.match(html,/failed read time is not a source observation time/);
 assert.match(html,/exercise checks the reporting logic, not AgReady's live access/);
 for(const source of ['dist/docs/index.html','dist/blog/weekly-project-brief/index.html']) assert.ok(readFileSync(source,'utf8').includes('href="/docs/recurring-tasks/#check-fresh-source"'));
});

test('recurring recovery exercise preserves missed coverage and original report',()=>{
 build({SITE_PUBLISH:'true',SITE_ORIGIN:'https://agready.ai'});
 const html=readFileSync('dist/docs/recurring-tasks/index.html','utf8');
 const section=html.split('id="catch-up-missed-source"')[1]?.split('</section>')[0]??'';
 assert.equal(html.split('id="catch-up-missed-source"').length,2);
 assert.match(section,/last verified through 09:00/);
 assert.match(section,/B recovered and was checked 09:00–11:00/);
 assert.match(section,/The same B-14 revision 1 is returned a second time/);
 assert.match(section,/report one newly verified B-14 finding/);
 assert.match(section,/occurred at 09:35 UTC and was first verified at 11:00 UTC/);
 assert.match(section,/10:00 report remains partial/);
 assert.match(section,/10:30–11:00 window remains unknown/);
 assert.match(section,/not automatic catch-up, cursor storage, or deduplication by AgReady/);
 assert.match(section,/no records on the first page but indicates that another page may be available/);
 assert.match(section,/next read fails, report partial coverage and keep B’s last verified cutoff at 09:00 UTC/);
 assert.match(section,/explicitly ends the list for 09:00–11:00, report the finding once and advance B’s cutoff to 11:00 UTC/);
 assert.match(section,/href="https:\/\/google\.aip\.dev\/158"/);
});
