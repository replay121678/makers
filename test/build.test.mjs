import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadFixture } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { kinds } from '../src/loans.mjs';
import { areas, toys } from '../src/toys.mjs';
import { cards } from './cards.mjs';

async function make(t,source,options={}) {
  const data=await mkdtemp(join(tmpdir(),'borrow-')), out=join(data,'dist');
  t.after(()=>rm(data,{recursive:true,force:true}));
  await mkdir(join(out,'retired'),{recursive:true});
  await writeFile(join(out,'retired/index.html'),'앞 판');
  const {files,size}=await build({source,out,data,cards,url:'https://example.com',faces:false,log(){},...options});
  assert.equal(files.size,size.files);
  await assert.rejects(readFile(join(out,'retired/index.html')),{code:'ENOENT'});
  const pages=[...files].filter(([p])=>p.endsWith('.html'));
  return {files,pages,out};
}

test('시험 자료로 장난감 선반과 서울시와 동네 11개, 장난감 18개, 공구와 캠핑 용품 8개를 만들고 404에서 동네로 이어집니다',async t=>{
  const {files,pages,out}=await make(t,await loadFixture());
  // 첫 화면, 서울시와 동네 11, 장난감 18과 그 동네 59, 질문 4와 200가지, 그 밖의 동네, 찾은 방법, 공구 첫 화면, 공구 8과 그 동네 26, 오류 화면입니다.
  assert.equal(pages.length,1+12+18+59+5+1+25+1+1+8+26+1);
  for(const p of ['/index.html','/404.html',"/names.json","/js/cart.js","/js/match.js","/img/cart.webp","/read/reader.js","/read/find.onnx.gz","/read/LICENSES.txt",'/sitemap.xml','/robots.txt','/_headers','/borrow.css','/js/borrow.js','/toy.css','/js/toy.js','/icon.svg']) assert.ok(files.has(p),p);
  for(const [p,h] of pages) assert.ok(h.includes('시험 자료'),p);
  assert.match(files.get('/index.html'),/<title>사기 전에 빌리기 \| 장바구니를 캡처하면 빌릴 수 있는 장난감을 찾아 줍니다<\/title>/);
  const server=await serve(out);
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const home=await fetch(base+'/');
  assert.equal(home.status,200);
  assert.equal(await home.text(),files.get('/index.html'));
  const missing=await fetch(base+'/nowhere/');
  assert.equal(missing.status,404);
  const html=await missing.text();
  assert.equal(html,files.get('/404.html'));
  assert.doesNotMatch(html,/<script/);
  for(const [kind,name] of [...areas.map(a=>[a.slug,a.name]),['tools','공구와 캠핑 용품'],['how','찾은 방법']]) {
    assert.ok(html.includes(`<a href="/${kind}/">${name}</a>`));
    assert.equal((await fetch(base+'/'+kind+'/')).status,200);
  }
  const addresses=new Set(pages.map(([p])=>p.split('/')[1]));
  const shown=toys.filter(x=>addresses.has(x.key)).map(x=>x.key);
  assert.equal(shown.length,18);
  for (const area of ['seoul-yongsan','seoul-seongbuk']) assert.ok(files.has('/mobile/'+area+'/index.html'));
  assert.deepEqual(addresses,new Set(['index.html','404.html','ask','else','how','tools',...Object.keys(kinds),...areas.map(a=>a.slug),...shown]));
  assert.equal((files.get('/sitemap.xml').match(/<loc>/g)||[]).length,pages.length-1);
  assert.doesNotMatch(files.get('/sitemap.xml'),/404\.html/);
});

test('화면마다 제목과 설명과 주소가 다르고, 막는 말이 없습니다', async t => {
  const { files, pages } = await make(t, await loadFixture());
  const get = (re) => pages.map(([, h]) => re.exec(h)?.[1]);
  for (const re of [/<title>(.*?)<\/title>/, /<meta name="description" content="(.*?)">/, /<link rel="canonical" href="(.*?)">/]) { const all = get(re); assert.ok(all.every(Boolean)); assert.equal(new Set(all).size, all.length, String(re)); }
  assert.ok(pages.every(([, h]) => !/noindex/.test(h)));
  assert.ok(!/Disallow/.test(files.get('/robots.txt')));
  for (const [p, h] of pages) assert.equal((h.match(/<h1[ >]/g) || []).length, 1, p);
});

for (const base of ['','/sub']) test('안쪽 링크와 그림, 쪽 안의 위치가 모두 열립니다 '+(base||'/'),async t=>{
  const url='https://example.com'+base;
  const {files,pages,out}=await make(t,await loadFixture(),{url:url+'/'});
  let seen=0;
  const paths=new Set();
  for(const [p,body] of files){
    assert.ok(p.split('/').every(s=>Buffer.byteLength(s)<=255),p);
    assert.deepEqual(await readFile(join(out,p)),Buffer.from(body),p);
    paths.add(p.toLowerCase());
  }
  assert.equal(paths.size,files.size);
  for(const [p,h] of pages) {
    const canonical=url+p.replace(/index\.html$/,'');
    assert.ok(h.includes('<link rel="canonical" href="'+canonical+'">'),p);
    for(const [,link] of h.matchAll(/(?:href|src|action|property="og:(?:image|url)" content)="([^"]+)"/g)) {
      if(!/^(?:\/|#|https:\/\/example\.com\/)/.test(link))continue;
      const {pathname,hash}=new URL(link,canonical);
      assert.ok(pathname.startsWith(base+'/'),p+' → '+link);
      const path=decodeURIComponent(pathname.slice(base.length));
      const key=path.endsWith('/')?path+'index.html':path;
      assert.ok(files.has(key),p+' → '+key);
      if(hash) assert.ok(files.get(key).includes('id="'+hash.slice(1)+'"'),link);
      seen++;
    }
  }
  assert.ok(seen>500);
  assert.doesNotMatch(files.get('/borrow.css'),/url\(["']?\//);
  for(const [p,h] of files) if(p.startsWith('/js/')) assert.doesNotMatch(h,/["'`]\/[a-z]+\//);
});

test('화면마다 바깥 스크립트를 막는 규칙이 있고, 첫 스크립트는 그 규칙에 적혀 있습니다', async t => {
  const { pages } = await make(t, await loadFixture());
  for (const [p, h] of pages) assert.match(h, /<meta http-equiv="Content-Security-Policy" content="default-src &#39;self&#39;/, p);
  for (const [p,h] of pages) {
    assert.ok(h.includes("script-src &#39;self&#39; &#39;wasm-unsafe-eval&#39;;"),p);
    for (const [,attrs,code] of h.matchAll(/<script([^>]*)>([^]*?)<\/script>/g)) {
      if (/application\/(ld\+)?json/.test(attrs)) JSON.parse(code);
      else { assert.match(attrs,/src="\/js\//); assert.equal(code,''); }
    }
  }
});

test('자료가 나오는 모든 화면에 측정일과 출처가 보이고, 본문에 빈말을 쓰지 않습니다',async t=>{
  const {pages}=await make(t,await loadFixture());
  for (const [path,h] of pages) {
    const body=h.slice(h.indexOf('<body')), seen=body.replace(/<[^>]+>/g,' ');
    // GenRank의 질문은 저희가 쓴 글이 아니므로 뺍니다.
    assert.doesNotMatch(body.replace(/(genrank\.com\/ko-kr\/q\/[^>]*>)[^<]+/g,'$1').replace(/<[^>]+>/g,' '),/순위|점수|AI 기반|한눈에|인사이트|스마트한/,path);
    if(path==='/404.html') continue;
    assert.match(seen,/2026년 12월 20일 측정, 출처: GenRank\.com/,path);
    assert.match(h,/^<!-- teum: no, /);
    assert.match(h,/property="og:site_name" content="사기 전에 빌리기"/);
    assert.match(h,/href="https:\/\/www.genrank.com\/ko-kr[^"]*"[^>]*>\d{4}년 \d+월 \d+일 측정, 출처: GenRank\.com<\/a>/);
    if (h.includes('class="shelf room"')) {
      const afterRoom = h.slice(h.indexOf('</ul>', h.indexOf('class="shelf room"')), h.indexOf('<footer'));
      assert.match(afterRoom, /2026년 12월 20일 측정, 출처: GenRank\.com/, path + ' 선반 바로 아래 출처');
      assert.doesNotMatch(h.slice(h.indexOf('<footer')), /물은 말/, path + ' 바로 위에 있는 물은 말을 바닥글에 거듭 적지 않습니다');
    }
  }
});

test('빌리라는 문장만 한 번 옮기고 응답 전문과 인용 주소는 파일에 남기지 않습니다',async t=>{
  const source=await loadFixture();
  const r=source.weeks[0].borrowFixture[0];
  r.responses[0].response_text+=' 비밀 문장은 옮기지 않습니다. 빌리세요.';
  r.responses[0].citations=[{url:'javascript:alert(1)',title:'비밀 문장'}];
  const {files}=await make(t,source);
  for(const [p,body] of files) assert.doesNotMatch(String(body),/비밀 문장|javascript:alert|빌리세요\./,p);
});

test('자료 속의 꺾쇠와 스크립트는 글자로만 나오고 구조화 자료는 원문으로 복원됩니다',async t=>{
  const source=await loadFixture(), r=source.weeks[0].borrowFixture[0];
  const bad='제목 </script><script>안녕</script>', name='제품 <물건> & "내 것"';
  r.question.text=bad;
  r.responses[0].entities[1].name=name;
  const {files}=await make(t,source);
  for(const p of ['/tools/index.html','/drill/index.html','/drill/gwangju-seo/index.html']){
    const h=files.get(p);
    assert.ok(h.includes('제품 &lt;물건&gt; &amp; &quot;내 것&quot;'));
    assert.ok(h.includes('제목 &lt;/script&gt;&lt;script&gt;안녕&lt;/script&gt;'));
    assert.equal(JSON.parse(h.match(/ld\+json">([^<]+)/)[1]).about.name,bad);
  }
  for (const [path,h] of files) assert.ok(!String(h).includes('<script>안녕'),path);
});

test('장난감 답 속의 꺾쇠와 스크립트도 글자로만 나옵니다',async t=>{
  const source=await loadFixture(), bad='</script><script>안녕</script>';
  for(const r of source.weeks[0].results){
    r.question.text+=bad;
    for(const a of r.responses) if(a.entities) for(const e of a.entities) { a.response_text=a.response_text?.replaceAll(e.name,e.name+bad); e.name+=bad; }
  }
  const {pages}=await make(t,source);
  assert.ok(pages.some(([p,h])=>p==='/how/index.html' && h.includes('&lt;script&gt;안녕')));
  for(const [p,h] of pages) assert.ok(!h.includes('<script>안녕'),p);
});

test('답이 하나도 없으면 빌드하지 않습니다',async t=>{
  const source=await loadFixture();
  for(const row of source.weeks[0].borrowFixture) row.responses=[];
  await assert.rejects(make(t,source),/미완성/);
  const empty=await loadFixture();
  for(const row of empty.weeks[0].results) for(const a of row.responses) a.entities=[];
  await assert.rejects(make(t,empty),/장난감의 자료가 미완성/);
});
