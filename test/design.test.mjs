import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, lean, loadFixture } from '../src/build.mjs';
import { groups } from '../src/fonts.mjs';
import { cards } from './cards.mjs';

test('작은 글자와 큰 글자 모두 배경과의 명암비가 4.5 대 1을 넘습니다', async ()=>{
  const css = await readFile('site/look.css','utf8');
  const l = hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
    .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],.05);
  const check = (a,b)=>Math.max(l(a)/l(b),l(b)/l(a))>4.5;
  for(const [ink,ground] of [['#f6f2e4','#274635'],['#15231c','#ffd84a'],['#ffd84a','#274635'],
    ['#b3c3b7','#274635'],['#ffffff','#15231c']]) {
    assert.ok(css.includes(ink==='#ffffff'?'#fff':ink) && css.includes(ground));
    assert.ok(check(ink,ground),ink+' '+ground);
  }
  assert.ok(!check('#dddddd','#ffffff'));
  const toy = await readFile('site/toy.css','utf8'), named = name => toy.match(new RegExp(`--${name}:(#[0-9a-f]{6})`))[1];
  // 나무 널 그림의 가운데를 평균한 빛깔입니다. 널에 새긴 글도 같은 기준을 지킵니다.
  for (const [ai, wood] of Object.entries({ gemini:'#406d9a', claude:'#cb7a4b', google:'#b34033', brief:'#407852', gpt:'#e6e0ce', mode:'#b0cab0' })) {
    const ink = toy.match(new RegExp(`\\.by \\.${ai}\\{[^}]*color:var\\(--ink\\)`)) ? named('ink') : '#fffaf0';
    assert.ok(check(ink, wood), ai+' 널의 글');
  }
  assert.ok(toy.includes('.by>*{color:#fffaf0}'));
  for (const ink of ['text','soft','tag']) assert.ok(check(named(ink), named('wall')), ink);
  assert.ok(check(named('ink'), named('tag')));
  const plain = [...toy.matchAll(/(?:^|[;{\s])color:(#[0-9a-f]{6})/g)];
  assert.ok(plain.length);
  for (const [,ink] of plain) assert.ok(check(ink, named('wall')),ink);
});

test('보내는 자바스크립트가 압축 전 40KB 이내입니다',async()=>{
  let bytes=0;
  for (const f of await readdir('site')) if(f.endsWith('.js')) bytes+=Buffer.byteLength(lean(await readFile('site/'+f,'utf8')));
  assert.ok(bytes<=40000);
});

test('Gothic A1 세 굵기에 쓰인 글자만 요청하고, 캐시와 로컬 주소를 씁니다',async t=>{
  const data=await mkdtemp(join(tmpdir(),'fonts-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const source=await loadFixture(), out=join(data,'dist'), calls=[];
  const make=()=>build({source,data,out,cards,url:'https://example.test/sub',faces:true,log(){}});
  const r=source.weeks[0].borrowFixture[0];
  r.question.text+=' 蕩 &';
  r.responses[0].response_text+=' 龜';
  assert.deepEqual(groups(['가갑b가','가a'],2),['가a','b갑']);
  const sheets=new Map();
  t.mock.method(globalThis,'fetch',async address=>{
    const url=new URL(address);
    calls.push(url);
    if(url.host==='fonts.gstatic.com')return new Response('wOF2');
    const face=url.searchParams.get('family'), letters=url.searchParams.get('text');
    if(!sheets.has(face)) sheets.set(face,[]);
    sheets.get(face).push(letters);
    return new Response(`@font-face{src:url(https://fonts.gstatic.com/${calls.length}.woff2) format('woff2')}`);
  });
  const {files}=await make(), css=files.get('/borrow.css');
  assert.deepEqual([...sheets.keys()],[400,700,800].map(n=>'Gothic A1:wght@'+n));
  for(const [face,parts] of sheets) {
    const chars=parts.join('');
    assert.equal([...chars].length,new Set(chars).size);
    assert.ok(parts.every(p=>[...p].length<=420));
    assert.ok(chars.includes('蕩') && chars.includes('&') && chars.includes('못') && !chars.includes('龜'));
    assert.match(css,new RegExp("font-family:'Gothic A1';font-weight:"+face.split('@')[1]+";font-display:swap"));
  }
  const requested=calls.length;
  const local=[...css.matchAll(/url\((fonts\/[^)]+\.woff2)\)/g)];
  assert.ok(local.length>=3);
  assert.equal(local.length*2,requested);
  for(const [,path] of local) assert.equal(String(files.get('/'+path)),'wOF2');
  assert.ok(files.has('/fonts/OFL.txt'));
  assert.ok(![...files.keys()].some(p=>p.endsWith('.ttf')));
  assert.doesNotMatch(css,/googleapis|gstatic/);
  assert.match(css,/Gothic A1",system-ui/);
  assert.equal((await make()).written,0);
  assert.equal(calls.length,requested);
});

test('시험판은 접속하지 않고 실제 판은 글꼴을 못 받아도 시스템 글꼴로 열립니다',async t=>{
  const data=await mkdtemp(join(tmpdir(),'fallback-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const source=await loadFixture(), out=join(data,'dist'), logs=[];
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('연결 없음')});
  const make=()=>build({source,data,out,cards,localCards:true,log:line=>logs.push(line)});
  await make();
  assert.equal(fetch.mock.callCount(),0);
  source.test=false;
  source.weeks[0].results.push(...source.weeks[0].borrowFixture);
  const {files}=await make();
  assert.equal(fetch.mock.callCount(),1);
  assert.ok(logs.some(line=>line.includes('시스템 글꼴')));
  assert.doesNotMatch(files.get('/borrow.css'),/@font-face/);
  assert.match(files.get('/borrow.css'),/"Gothic A1",system-ui/);
  assert.ok(![...files.keys()].some(p=>p.startsWith('/fonts/')));
  assert.doesNotMatch(files.get('/index.html'),/· 시험 자료/);
  assert.ok(files.get('/og/home.png').includes('출처: GenRank.com'));
});
