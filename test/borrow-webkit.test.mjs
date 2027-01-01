import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { build, loadFixture } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { questions } from '../src/borrow.mjs';
import { cards } from './cards.mjs';

const init = `window.asked = 0;
Object.defineProperty(navigator,'geolocation',{value:{
  getCurrentPosition(ok,fail) {
    window.asked++;
    if(window.blocked) fail({code:1});
    else ok({coords:{latitude:37.59105175,longitude:127.0032478}});
  }
}})`;
const ready = "document.readyState==='complete' && !!document.querySelector('#slip')";
const firstScreen = `(()=>{
  const rect = s => document.querySelector(s).getBoundingClientRect();
  const all = document.querySelector('#all');
  const call = rect('#slip .call'), hole = rect('#slip .hole');
  const cord = document.querySelector('#cord');
  const end = cord.getPointAtLength(cord.getTotalLength()).matrixTransform(cord.getScreenCTM());
  return [
    call.height>=44 && call.bottom<=innerHeight,
    !all || rect('#all').top-rect('#slip .ticket').bottom>=19.9,
    Math.hypot(end.x-hole.x-hole.width/2,end.y-hole.y-hole.height/2)<1
  ];
})()`;

// 실제 줄을 재므로 괄호 안에 띄어쓰기나 쉼표가 있어도 분리되면 실패합니다.
const splitNames = String.raw`(()=>{
  const errors = [], range = document.createRange();
  for (const dd of document.querySelectorAll('.ticket dl div:first-child dd')) {
    if (!dd.offsetWidth) continue;
    if (dd.scrollWidth>dd.clientWidth) errors.push(dd.textContent);
    const walk = document.createTreeWalker(dd,NodeFilter.SHOW_TEXT);
    for (let node; node=walk.nextNode();) {
      for (const m of node.data.matchAll(/\([^)]*\)|\[[^\]]*\]|[^\s(\[,]+/g)) {
        range.setStart(node,m.index);
        range.setEnd(node,m.index+m[0].length);
        const tops = new Set([...range.getClientRects()].map(r=>r.top));
        if (tops.size>1) errors.push(m[0]);
      }
    }
  }
  return errors;
})()`;

const audit = `(()=>{
  const errors = [];
  const lines = [...document.querySelectorAll('h1 span')];
  if(document.documentElement.scrollWidth>innerWidth) errors.push('가로 넘침');
  if(lines.length!==2 || lines[0].offsetTop+lines[0].offsetHeight>lines[1].offsetTop ||
     lines.some(el=>el.scrollWidth>el.offsetWidth || el.offsetHeight>Math.max(46,parseFloat(getComputedStyle(el).fontSize)*1.5)))
    errors.push('제목 줄바꿈');
  for(const e of document.querySelectorAll('a,button,select')) {
    const r=e.getBoundingClientRect();
    if(!r.width && !r.height) continue;
    if(r.width<43.99 || r.height<43.99 || r.left<-.1 || r.right>innerWidth+.1 ||
      !(e.getAttribute('aria-label') || e.innerText.trim())) errors.push(e.outerHTML.slice(0,80));
  }
  return errors;
})()`;

test('공구와 캠핑 용품 모든 주소의 두 너비, 스크립트 켜기와 끄기, 동네와 위치 선택',async t=>{
  const data = await mkdtemp(join(tmpdir(),'borrow-web-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const {files} = await build({source:await loadFixture(),out:join(data,'sub'),url:'https://example.test/sub',
    data,cards,faces:false,log(){}});
  const server = await serve(data), requests = [];
  t.after(()=>server.close());
  server.on('request',req=>requests.push(req.url));
  const b = await pipeWebKit(1), run = b.evaluate;
  t.after(()=>b.close());
  const base = 'http://127.0.0.1:'+server.address().port+'/sub';
  const open = (path,width=390,noJS=false) => b.open(base+path,{width,height:width===390?844:800,noJS,init,
    ready:noJS ? ready : ready+' && !!document.querySelector("#cord[d]")'});
  const tool = new RegExp('^/(tools|'+Object.keys(questions).join('|')+')/');
  const pages = [...files.keys()].filter(p=>p.endsWith('/index.html') && tool.test(p)).map(p=>p.slice(0,-10));
  assert.equal(pages.length,35);
  const pictures = [...files.get('/tools/index.html').matchAll(/<img src="\/sub([^"]+)"/g)].map(m=>m[1]);
  const bytes = ['/tools/index.html','/borrow.css','/js/borrow.js','/icon.svg',...pictures]
    .reduce((n,key)=>n+Buffer.byteLength(files.get(key)),0);
  const times = [];
  for (let i=0;i<3;i++) {
    await b.open(base+'/tools/?trial='+i,{width:390,height:780,init:init+`;
      addEventListener('load',()=>requestAnimationFrame(()=>requestAnimationFrame(()=>window.drawn=performance.now())))`,
      ready:'window.drawn>0 && !!document.querySelector("h1 select")'});
    times.push(await run('window.drawn'));
  }
  const ms = times.sort((a,b)=>a-b)[1];
  console.log('첫 화면',bytes,'바이트, 390px 로딩 중앙값',ms,'ms');
  assert.ok(bytes<150000);
  assert.ok(ms*4<1000);
  await b.open(base+'/og/home.png',{width:400,height:210,ready:'document.readyState==="complete" && !!document.images[0]?.complete'});
  assert.deepEqual(await run('[document.images[0].naturalWidth,document.images[0].naturalHeight]'),[1200,630]);
  for (const width of [390,1280]) for (const noJS of [false,true]) {
    for (const path of pages) {
      await open(path,width,noJS);
      const note = path+' '+width+' '+(noJS?'끄기':'켜기');
      assert.deepEqual(await run(audit),[],note);
      if (!noJS) assert.deepEqual(await run(firstScreen),[true,true,true],note+' 전화, 간격, 구멍');
      if (width===390) assert.deepEqual(await run(splitNames),[],note+' 낱말과 괄호');
      const items = files.get(path+'index.html').match(/<article /g).length;
      assert.deepEqual(await run(`[document.querySelectorAll('h1 select[aria-label]').length,
        [...document.querySelectorAll('.ticket .call')].filter(a=>a.offsetWidth).length,
        !!document.querySelector('#choices a').offsetHeight,!!document.querySelector('#said li').offsetHeight,
        !!document.querySelector('footer .source').offsetHeight,window.asked||0]`),
        [noJS?0:2,noJS?items:1,noJS,true,true,0],note);
    }
  }
  await t.test('선반 한 줄에 현재 물건을 뺀 일곱 그림과 이름, 링크한 화면의 대여처 수를 표시합니다',async()=>{
    for (const path of pages.filter(p=>p.split('/').length<=3)) {
      await open(path,1280);
      const links = await run(`[...document.querySelectorAll('#shelf a')].map(a=>{
        const box = a.getBoundingClientRect(), img = a.querySelector('img');
        return [a.pathname,a.querySelector('b').innerText,a.querySelector('span').innerText,box.top,
          box.bottom<=innerHeight && img.naturalWidth>0 && img.offsetHeight>0];
      })`);
      const choices = await run(`[...document.querySelectorAll('#kinds a:not([aria-current])')].map(a=>[a.pathname,a.textContent])`);
      assert.equal(links.length,7,path);
      assert.deepEqual(links,choices.map(([url,name])=>{
        const count = files.get(url.slice('/sub'.length)+'index.html').match(/<article /g).length;
        return [url,name,count+'곳',links[0][3],true];
      }),path);
    }
  });
  await t.test('390px에서 칸보다 긴 이름은 괄호를 다음 줄로 통째로 옮깁니다',async()=>{
    await open('/grill/');
    const wrapped = await run(`(()=>{
      const dd = document.querySelector('#slip dd'), item = dd.children[2];
      dd.style.width='12em';
      const height = parseFloat(getComputedStyle(item).lineHeight);
      return item.textContent.includes('(트윙클 미니스토브 레몬)') && Math.round(item.offsetHeight/height)===2;
    })()`);
    assert.ok(wrapped);
    assert.deepEqual(await run(splitNames),[]);
  });
  await open('/tools/',390,true);
  assert.deepEqual(await run(`[document.querySelectorAll('#kinds a').length,document.querySelectorAll('#areas a').length,
    document.querySelectorAll('#more li a').length,document.querySelectorAll('.call[href^="tel:"]').length,
    document.body.innerText.includes('1,000원~2,000원'),document.body.innerText.includes('주민센터에서 전동 드릴을 빌려 보세요.')]`),
    [8,9,117,79,true,true]);

  await open('/tools/');
  const before = requests.length;
  assert.deepEqual(await run(`[asked,document.querySelectorAll('small').length,k.value,a.value]`),[0,0,'drill','']);
  await run('window.blocked=true;nearest.click();true');
  assert.deepEqual(await run(`[asked,nearest.disabled,nearest.nextElementSibling.textContent,k.value,a.value,
    document.querySelector('#slip h2').textContent]`),[1,false,'위치를 확인하지 못했습니다.','drill','','목1동주민센터']);
  await run("document.querySelector('#more li:nth-child(2) a').click();true");
  assert.deepEqual(await run(`[document.querySelector('#slip h2').textContent,document.querySelector('#slip a').getAttribute('href'),
    document.activeElement.id]`),['목2동주민센터','tel:02-2620-3964','place-1']);
  await run('blocked=false;nearest.click();true');
  assert.deepEqual(await run(`[asked,document.querySelector('#slip h2').textContent,document.querySelector('#more small').textContent,
    document.querySelectorAll('#more small').length,document.querySelectorAll('#more li:not([data-lat]) small').length,
    [...document.querySelectorAll('#more li')].slice(46).every(row=>!row.hasAttribute('data-lat')),
    document.querySelector('#more li:nth-child(47) b').textContent,location.search,location.hash]`),
    [2,'성북동주민센터','0m',46,0,true,'목1동주민센터','','']);
  assert.ok(await run(`(()=>{const d=[...document.querySelectorAll('#more small')].map(s=>parseFloat(s.innerText)*(s.innerText.endsWith('km')?1000:1));
    return d.every((v,i)=>!i || v>=d[i-1]);})()`));
  assert.deepEqual(await run(audit),[]);
  await run("document.querySelector('#more li:nth-child(47) a').click();true");
  assert.equal(await run('nearest.nextElementSibling.textContent'),'');
  assert.deepEqual(requests.slice(before),[]);
  const change = async (key,value,dest) => {
    await run(`document.getElementById('${key}').value='${value}';document.getElementById('${key}').dispatchEvent(new Event('change'));true`);
    for(let i=0;i<100;i++) {
      if (await run(`location.pathname==='/sub/${dest}' && document.readyState==='complete' && !!document.querySelector('h1 select')`).catch(()=>false)) return;
      await wait(50);
    }
    assert.fail(dest);
  };
  await change('a','gwangju-seo','drill/gwangju-seo/');
  assert.match(await run("document.querySelector('#own').innerText"),/DCD7781P2/);
  await run("document.querySelector('#more li:nth-child(2) a').click();true");
  assert.equal(await run("document.querySelector('#own').innerText"),'');
  await change('k','tent','tent/gwangju-seo/');
  assert.deepEqual(await run('[k.value,a.value,asked]'),['tent','gwangju-seo',0]);
  await change('a','gwangju-gwangsan','tent/gwangju-gwangsan/');
  assert.equal(await run("document.querySelector('#slip a').textContent"),'전화번호 찾기');
  await change('k','drill','drill/');
  assert.deepEqual(await run('[k.value,a.value,asked]'),['drill','',0]);
});
