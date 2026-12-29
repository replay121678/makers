import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { build, loadFixture } from '../src/build.mjs';
import { sample } from '../tools/sample.mjs';
import { routes } from '../tools/look.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { portrait } from '../site/print.js';

const ready = `!!document.querySelector('main') && document.readyState==='complete' && document.fonts.status==='loaded'`;
const audit = `(()=>{
  const bad=[];
  if (document.documentElement.scrollWidth>innerWidth) bad.push("overflow");
  for (const e of document.querySelectorAll('body,body *')) {
    const r=e.getBoundingClientRect();
    if (!r.width || !r.height || e.closest('svg,script,style')) continue;
    if (e.matches('a,input,button,textarea,select') && (r.width<43.99||r.height<43.99)) bad.push('hit '+e.outerHTML.slice(0,65)+' '+r.width+'x'+r.height);
    if ([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize)<16) bad.push('type '+e.outerHTML.slice(0,65));
    if (e.matches('canvas') && r.top<innerHeight && r.bottom>0 && !e.dataset.ready) bad.push('blank canvas');
  }
  return bad;
})()`;
const select = (field, value) => `document.querySelector('${field}').value=${JSON.stringify(value)};document.querySelector('#find').requestSubmit();true`;

test('로컬 WebKit으로 화면, 찾기, 고장, 저장, 스크립트 끄기를 확인합니다',async t=>{
  const data = await mkdtemp(join(tmpdir(),'makers-web-')), out = join(data,'site');
  t.after(()=>rm(data,{recursive:true,force:true}));
  const source = await sample();
  const {site} = await build({source,data,out,og:'svg',url:'http://localhost:4173',contact:'',max:Infinity,log(){}});
  const drawing = (key,big)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(portrait({...site.people.get(key),big}));
  const server = await serve(out), base = 'http://127.0.0.1:'+server.address().port;
  t.after(()=>server.close());
  const b = await pipeWebKit(1), run=b.evaluate;
  t.after(()=>b.close());
  const open = async (path,width=390,extra={})=>b.open(base+path,{width,height:width===390?780:800,ready,...extra});
  async function until(expr) {
    for(let i=0;i<160;i++) {
      if (await run(`!!(${expr})`).catch(()=>false)) return;
      await wait(50);
    }
    assert.fail(expr+' '+await run('document.body?.innerText?.slice(0,500)'));
  }
  const message = async (text,sel='body')=>{
    const expr=`document.querySelector('${sel}')?.innerText`;
    await until(expr+`?.includes(${JSON.stringify(text)})`);
    const actual=await run(expr);
    const check=v=>assert.ok(v.includes(text),text);
    check(actual);
    assert.throws(()=>check(actual.replaceAll(text,'')));
  };
  for (const width of [360,390,768,1280,1920]) await t.test(width+'px에서 모든 화면을 확인합니다',async()=>{
    const errors=[];
    for(const [name,path] of Object.entries(routes)) {
      await open(path,width);
      const issues=await run(audit);
      for(const issue of issues) errors.push(name+' '+issue);
      if(name==='field') assert.ok(await run("document.querySelector('.field canvas[data-ready]')?.offsetWidth>0"));
      if(name==='home') {
        assert.ok(await run("document.querySelector('.cover-find').getBoundingClientRect().bottom<=innerHeight"));
        assert.equal(await run(`getComputedStyle(document.querySelector('.toc')).display==='none'`),width<=768);
        await run(`document.body.insertAdjacentHTML('beforeend','<button style="min-height:0;height:18px;font-size:12px;width:2500px;max-width:none">x</button>');true`);
        const bad = await run(audit);
        for (const key of ['type','hit','overflow']) assert.ok(bad.some(v=>v.startsWith(key)),key);
      }
    }
    assert.deepEqual(errors,[]);
  });
  await t.test('화면에서 그린 글자 지문이 사람, 질문, 주간 명단과 큰 글자 안에 그대로 보입니다',async()=>{
    for (const [path,selector,n] of [[routes.person,'#portrait',1],[routes.plants,'.stamp',3],[routes.answer,'.letter',3],[routes.awards,'.stamp',1]]) {
      await open(path);
      await until(`document.querySelectorAll('${selector}[data-ready]').length>=${n}`);
      const rows = await run(`Array.from(document.querySelectorAll('${selector}[data-ready]'),node=>{
        const r=node.getBoundingClientRect();
        const url=node.src || node.style.getPropertyValue('--plate').slice(5,-2);
        // WebKit의 SVG naturalWidth는 표시 크기에 따라 바뀝니다. 원본 크기는 SVG에서 읽습니다.
        const svg=new DOMParser().parseFromString(decodeURIComponent(url.split(',')[1]),'image/svg+xml').documentElement;
        const full=svg.getAttribute('width')==='1260' && svg.getAttribute('height')==='1560';
        const filled=node.src ? node.complete && node.naturalWidth>0 && node.naturalHeight>0 :
          getComputedStyle(node,'::after').backgroundImage.includes('data:image/svg+xml');
        const key=decodeURIComponent((node.closest('a')?.pathname||location.pathname).slice(3,-1));
        return [key,url,r.width>40 && r.height>40,full && filled];
      })`);
      for(const [key,url,size,filled] of rows) {
        assert.ok(size && filled,key);
        assert.ok(url===drawing(key,path===routes.person),key);
      }
      if (path===routes.person) {
        const colors=await run(`(()=>{
          const c=document.createElement('canvas'),g=c.getContext('2d');
          c.width=210;c.height=260;
          g.drawImage(document.querySelector('#portrait'),0,0,210,260);
          const data=g.getImageData(0,0,210,260).data;
          let ink=0;for(let i=3;i<data.length;i+=4)if(data[i]>10) ink++;
          return ink;
        })()`);
        assert.ok(colors>5000,colors);
      }
    }
  });
  await t.test('지문을 읽기 전에도 같은 자리가 잡혀 있습니다',async()=>{
    const init=`const original=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
      window.release=[];
      Object.defineProperty(HTMLImageElement.prototype,'src',{...original,set(value){
        if (this.hasAttribute('data-portrait')) release.push(()=>original.set.call(this,value));
        else original.set.call(this,value);
      }})`;
    for (const width of [390,1280]) for (const path of [routes.person,routes.plants]) {
      await open(path,width,{init});
      const boxes=`[...document.querySelectorAll('img[data-portrait],.identity h1,.signatures b')].map(node=>{
        const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height];
      })`;
      const before=await run(boxes);
      assert.ok(before.length>=2 && before.every(([, ,w,h])=>w>0 && h>0));
      assert.ok(await run('release.length>0 && document.querySelector("img[data-portrait]").naturalWidth===0'));
      await run('release.forEach(fn=>fn());true');
      await until('[...document.querySelectorAll("img[data-portrait]")].every(n=>n.complete && n.naturalWidth>0)');
      assert.deepEqual(await run(boxes),before);
    }
  });
  await t.test('스크립트를 꺼도 대답과 이름, 글 제목, 출처, 원글이 있고 빈 그림은 숨깁니다',async()=>{
    for(const path of [routes.plants,'/p/naver/soungwoo7377/']) {
      await open(path,390,{noJS:true});
      const content = await run(`[document.body.innerText,...Array.from(document.links,a=>a.href)].join(' ')`);
      for(const expected of ['거실에 두기 좋은 큰 식물 뭐 있어?','거실에는 몬스테라가 가장 무난합니다.','거실 인테리어 화분 추천','soungwoo7377','https://blog.naver.com/soungwoo7377/222137800253','https://www.genrank.com/ko-kr/q/plants-best-general-3','출처: GenRank.com']) {
        assert.ok(content.includes(expected),expected);
        assert.ok(!content.replaceAll(expected,'').includes(expected));
      }
      assert.equal(await run('document.querySelectorAll("[data-ready]").length'),0);
      assert.ok(await run(`[...document.querySelectorAll('.stamp,.impression,#save')].every(e=>!e.offsetHeight)`));
      if(path.startsWith('/p/')) assert.ok(await run(`document.querySelector('#save').hidden && !document.querySelector('#portrait').currentSrc`));
    }
    await open(routes.answer,390,{noJS:true});
    assert.equal(await run(`[...document.querySelectorAll('.letter')].map(e=>e.innerText).join('')`),'바람집');
    assert.ok(await run(`[...document.querySelectorAll('.signatures b')].every(e=>e.innerText && e.offsetWidth>0)`));
    await open(routes.field,390,{noJS:true});
    assert.ok(await run("document.querySelector('.field').hidden && document.querySelectorAll('#questions .name').length===88"));
    await open('/find/',390,{noJS:true});
    assert.equal(await run('!!document.querySelector("noscript p")'),true);
  });
  await t.test('아이디, @, 글 주소, 명단 지연·끊김·거절·재시도, 동명과 빈 결과, 분야 선택',async()=>{
    await open('/find/');
    await run(select('#who',''));
    await message('블로그나 채널의 주소를 넣어 주십시오');
    await until('document.querySelector("#sample path")');
    const path=await run('document.querySelector("#sample path").getAttribute("d")');
    await run('who.value="tester";who.dispatchEvent(new Event("input"));true');
    await until('document.querySelector("#sample path").getAttribute("d")!=='+JSON.stringify(path));
    await run('window.real=fetch;window.fetch=()=>new Promise(resolve=>window.finish=resolve);'+select('#who','nobody'));
    await message('찾고 있습니다','.answer');
    await message('4초가 지났습니다. 연결이 느려 아직 찾고 있습니다','.answer');
    await run('finish(new Response("",{status:500}));true');
    await message('이름을 담은 파일을 가져오지 못했습니다');
    await run(`Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.fetch=()=>Promise.reject(Error());document.querySelector('.answer button').click();true`);
    await message('인터넷이 끊겨 찾지 못했습니다');
    await run(`delete navigator.onLine;window.fetch=real;document.querySelector('.answer button').click();true`);
    await message('12월 27일 명단에는 없었다');
    assert.deepEqual(await run(audit),[]);
    assert.equal(await run(`document.querySelectorAll('[data-field]:not([hidden]) .copy').length`),3);
    await run(`const sel=document.querySelector('.choices');sel.value='society';sel.dispatchEvent(new Event('change',{bubbles:true}));true`);
    assert.equal(await run(`document.querySelector('[data-field]:not([hidden])').dataset.field`),'society');
    await run(`Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(Error())}});document.querySelector('[data-field]:not([hidden]) button').click();true`);
    await message('복사할 글을 선택했습니다');
    assert.ok(await run(`document.querySelector('textarea').value.includes('\\n'+location.origin+'/q/')`));
    assert.deepEqual(await run(audit),[]);
    await run(select('#who','same-id'));
    await message('같은 이름이 여럿 있습니다');
    assert.equal(await run('document.querySelectorAll(".answer a").length'),2);
    for(const route of ['/','/find/']) for(const input of ['soungwoo7377','@SoungWoo7377','https://m.blog.naver.com/SoungWoo7377/222137800253']) {
      await open(route);
      await run(select('#who',input));
      await until(`location.pathname==='/p/naver/soungwoo7377/' && document.querySelector('#save')?.hidden===false`);
      assert.ok(await run('document.querySelector(".actions a").href.includes("soungwoo7377")'));
    }
  });
  await t.test('다음 대답의 대기, 파일 없음, 단절, 사라짐과 다시 열기',async()=>{
    await open(routes.answer);
    await run('window.real=fetch;window.fetch=()=>new Promise(resolve=>window.finish=resolve);next.click();true');
    await message('대답을 가져오는 데 시간이 걸리고 있습니다');
    await run('finish(new Response("",{status:503}));true');
    await message('다시 해 보기','.note');
    await run(`Object.defineProperty(navigator,'onLine',{configurable:true,value:false});window.fetch=()=>Promise.reject(Error());document.querySelector('.note button').click();true`);
    await message('인터넷이 끊겨 다음 대답을 가져오지 못했습니다');
    await run(`delete navigator.onLine;window.fetch=async()=>new Response('',{status:404});next.click();true`);
    await message('그 대답은 이제 없습니다');
    const url=await run('next.href');
    await run('window.fetch=real;next.click();true');
    await until('location.href==='+JSON.stringify(url));
  });
  await t.test('없는 주소, 출처 없음과 늦은 측정',async()=>{
    for(const [url,txt] of [['/p/naver/unknown/','명단에 없는 이름이다'],['/q/absent/','그런 대답은 없다'],[routes.plants,'누구의 글을 읽었는지 밝히지 않았다']]) {
      await open(url); await message(txt);
    }
    await open('/',390,{init:`Date.now=()=>Date.parse('2028-02-01T00:00:00Z')`});
    await message('새 측정이 아직 오지 않아');
  });
  await t.test('근거가 부족하거나 지문이 없는 질문이 하나도 없을 때도 이유가 보입니다',async()=>{
    const short = await loadFixture(), item = short.weeks[0].results[0];
    item.responses = [{model_id:'one',status:'ok',entities:[],citations:[{url:'https://blog.naver.com/only/222123456789'}]}];
    await build({source:short,data,out:join(out,'case'),url:base+'/case',faces:false,og:false,log(){}});
    await open('/case/found/');
    await message('더 적어 둘 만한 일을 찾지 못했다');
    await open('/case/empty/');
    await message('모든 질문에 지문이 하나씩은 찍혔다');
  });
  await t.test('그림 공유, 취소, 거절과 저장, 화면 이탈, 이미지 실패 및 같은 지문',async()=>{
    await open(routes.person);
    await run(`window.draw=CanvasRenderingContext2D.prototype.drawImage;
      window.fill=CanvasRenderingContext2D.prototype.fillText;
      window.stamps=[];window.lines=[];
      CanvasRenderingContext2D.prototype.drawImage=function(...args){stamps.push(args[0].src);return draw.apply(this,args)};
      CanvasRenderingContext2D.prototype.fillText=function(...args){lines.push(args[0]);return fill.apply(this,args)};
      HTMLAnchorElement.prototype.click=function(){window.downloaded=this.download};
      Object.defineProperty(navigator,'share',{configurable:true,value:async ({files})=>{
        const bytes=new DataView(await files[0].arrayBuffer());window.dim=[bytes.getUint32(16),bytes.getUint32(20)]}});
      save.click();true`);
    await message('그림을 보냈습니다');
    const check = result=>{
      assert.deepEqual(result.dim,[1080,1920]);
      assert.deepEqual(result.lines,['만든 사람들','쓸모없는 지식 창고','AI가 이 사람의 글 2편을 인용했다.','2026년 12월 27일 측정 · 시험 자료','출처: GenRank.com']);
      assert.ok(result.stamps.length===1 && result.stamps[0]===drawing('tistory/same-id'));
    };
    const result = await run('({dim,lines,stamps})');
    check(result);
    assert.throws(()=>check({...result,dim:[1080,1919]}));
    assert.throws(()=>check({...result,lines:result.lines.slice(0,-1)}));
    assert.throws(()=>check({...result,stamps:[drawing('naver/same-id')]}));
    await run(`Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('','AbortError')}});save.click();true`);
    await message('보내기를 취소했습니다');
    assert.equal(await run('!!window.downloaded'),false);
    await run(`Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw Error()}});save.click();true`);
    await message('지문 그림을 저장합니다');
    assert.match(await run('downloaded'),/\.png$/);
    await run(`delete navigator.share;window.downloaded='';save.click();true`);
    await until('!!window.downloaded');
    await run(`save.click();Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));true`);
    await message('다른 화면을 보는 동안 멈췄습니다');
    await run('delete document.hidden;HTMLCanvasElement.prototype.toBlob=cb=>cb(null);save.click();true');
    await message('그림을 만들지 못했습니다. 다시 눌러 주십시오');
    assert.equal(await run('save.disabled'),false);
  });
});
