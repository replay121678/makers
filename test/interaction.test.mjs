import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { build } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { many } from './many.mjs';

async function browser(t) {
  const data=await mkdtemp(join(tmpdir(),'keys-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const source=many(['2027-01-03'],4), results=source.weeks[0].results;
  for (const [i,r] of results.entries()) {
    const ids=['first','second'];
    const urls=i===1||i===2?['danawa.com/1']:ids.map(id=>'blog.naver.com/'+id+'/123456');
    for(const id of ids) source.names['naver/'+id]={name:'같은 이름'};
    r.question.categories=i===0?['food','book']:[i===1?'food':'book'];
    r.responses=[{status:'ok',model_id:'m0',response_text:'본문',citations:urls.map(url=>({url}))}];
  }
  await build({source,data,out:join(data,'makers'),url:'https://example.test/makers',faces:false,og:false,log(){}});
  const server=await serve(data);
  t.after(()=>server.close());
  const b=await pipeWebKit(1);
  t.after(()=>b.close());
  const open=(path,options={})=>b.open('http://127.0.0.1:'+server.address().port+'/makers/'+path,{
    width:390,height:780,ready:"document.readyState==='complete' && !!document.querySelector('main')",...options});
  return {b,open,run:b.evaluate};
}

test('같은 곳의 동명 검색 결과 두 개를 링크 이름으로 구별할 수 있습니다',async t=>{
  const {open,run}=await browser(t);
  await open('find/?q='+encodeURIComponent('같은 이름'),{ready:"document.querySelectorAll('.answer a').length===2"});
  const links=await run("[...document.querySelectorAll('.answer a')].map(a=>a.ariaLabel||a.innerText)");
  assert.equal(new Set(links).size,2);
  assert.ok(links.every(s=>s.includes('같은 이름')));
});

test('스크립트를 끈 화면에는 작동하지 않는 찾기와 선택 칸 없이 모든 분야를 읽을 수 있습니다',async t=>{
  const {open,run}=await browser(t);
  for(const path of ['','find/','p/naver/first/']) {
    await open(path,{noJS:true});
    assert.equal(await run("[...document.querySelectorAll('form#find,select.choices')].filter(e=>e.offsetHeight>0).length"),0,path);
    if(path.startsWith('p/')) assert.equal(await run("[...document.querySelectorAll('[data-field]')].filter(e=>e.offsetHeight>0).length"),2);
    else assert.ok(await run("document.body.innerText.includes('자바스크립트가 꺼져 있습니다')"));
  }
});

test('390픽셀에서 글쇠와 동작 줄이기를 확인하고 질문 복사 단추의 이름을 구별합니다',async t=>{
  const {b,open,run}=await browser(t);
  await open('empty/');
  assert.equal(await run('document.documentElement.scrollWidth'),390);
  await run("document.querySelector('.suggestions a').focus();true");
  for(const type of ['keyDown','keyUp'])await b.proxy('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:0});
  assert.ok(await run("document.activeElement.matches('button.copy')"));
  const labels=await run("[...document.querySelectorAll('.copy')].map(n=>n.ariaLabel||n.innerText)");
  assert.equal(new Set(labels).size,2);
  await open('q/');
  // 이 WebKit은 운영체제의 동작 설정을 바꿀 수 없어, 같은 미디어 규칙을 시험 문서에서만 활성화합니다.
  assert.equal(await run(`(()=>{
    const mq=[...document.styleSheets[0].cssRules].find(r=>r.conditionText?.includes('prefers-reduced-motion'));
    if(!mq?.conditionText.includes('reduce'))return false;
    mq.media.mediaText='all';
    return getComputedStyle(document.querySelector('.field a')).transitionDuration;
  })()`),'0s');
});
