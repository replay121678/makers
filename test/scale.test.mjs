import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { large } from './many.mjs';

const limit = (bytes,ms) => {
  assert.ok(bytes < 150000, '표지 전송량 '+bytes);
  assert.ok(ms*4 < 1000,'표지 시간 '+ms);
};
test('큰 자료 전체 발행과 표지의 전송량 및 390px WebKit 시간',async t=>{
  const source = large(), data = await mkdtemp(join(tmpdir(),'makers-large-')), out = join(data,'dist');
  t.after(()=>rm(data,{recursive:true,force:true}));
  const start = performance.now();
  const {files,show} = await build({source,data,out,og:'svg',url:'http://localhost:4173',contact:'',max:1100,log(){}});
  const buildMs = performance.now()-start;
  assert.deepEqual([show.films.size,show.people.size,show.facts.answers,show.facts.wall.size],[1100,4600,6700,4600]);
  const bytes = list=>list.reduce((sum,[,value])=>sum+Buffer.byteLength(value),0);
  const all = [...files], home = files.get('/index.html');
  assert.equal((home.match(/author_/g)||[]).length,2);
  assert.ok(files.has('/notes.json'));
  assert.ok(!files.has('/wall.png') && !files.has('/wall-small.png') && !files.has('/wall.svg'));
  assert.equal(all.filter(([k])=>k.startsWith('/print/')).length,0);
  assert.equal(all.filter(([k,h])=>k.startsWith('/p/') && /id="portrait"[^>]+data-portrait=/.test(h) && h.includes('/js/portraits.js?')).length,4600);
  assert.equal(all.filter(([k])=>k.startsWith('/og/p/')).length,4600);
  assert.equal((files.get('/q/index.html').match(/class="name"/g)||[]).length,1100);
  const shards = all.filter(([path])=>path.startsWith('/find/')&&path.endsWith('.json'));
  assert.ok(shards.length>100 && shards.every(([,v])=>Buffer.byteLength(v)<32000));
  assert.throws(()=>limit(150001,0));
  assert.throws(()=>limit(1,251));
  const server = await serve(out), requests = new Set(), times = [];
  const [send] = server.listeners('request');
  let release;
  server.off('request',send);
  server.on('request',(req,res)=>{
    if (req.url.startsWith('/js/notes.js?delay')) {
      release = ()=>send(req,res);
      return;
    }
    requests.add(req.url.split('?')[0]);
    send(req,res);
  });
  const b = await pipeWebKit(1);
  try {
    for (let i=0;i<3;i++) {
      await b.open('http://127.0.0.1:'+server.address().port+'/?trial='+i,{width:390,height:780,init:`addEventListener('DOMContentLoaded',()=>{
        const check=()=>{
          const c=document.querySelector('#ink');
          if(c?.dataset.ready)requestAnimationFrame(()=>requestAnimationFrame(()=>window.drawn=performance.now()));
          else requestAnimationFrame(check);
        };
        check();
      })`,ready:"window.drawn>0"});
      times.push(await b.evaluate('window.drawn'));
    }
    // 서버에서 표지 스크립트를 아직 보내지 않았을 때도 문장, 각주 링크와 입력, 제출이 모두 동작해야 합니다.
    await writeFile(join(out,'slow.html'),home.replace(/\/js\/notes\.js\?[^"]+/,'/js/notes.js?delay'));
    await b.open('http://127.0.0.1:'+server.address().port+'/slow.html',{
      width:390,height:780,ready:"document.querySelector('#find')?.dataset.ready==='1' && document.querySelectorAll('#notes a').length===2"
    });
    assert.ok(release);
    const acts = await b.evaluate(`(()=>{
      const input = document.querySelector('#who');
      input.form.requestSubmit();
      input.focus();
      input.value='author_10';
      return [document.querySelector('h1').innerText.includes('4,600'),document.querySelectorAll('#notes a').length===2,
        document.activeElement===input,document.querySelector('.answer').innerText.includes('주소를 넣어 주십시오'),!document.querySelector('#ink').dataset.ready]
    })()`);
    assert.deepEqual(acts,[true,true,true,true,true]);
  } finally { await release?.(); await b.close();server.close(); }
  assert.ok(requests.has('/js/notes.js'));
  assert.ok(![...requests].some(url=>url.endsWith('.json')));
  const first = all.filter(([path])=>path==='/index.html' || (requests.has(path) && /\.(css|js)$/.test(path)));
  const size = bytes(first);
  console.log({buildMs,files:files.size,total:bytes(all),shards:shards.length,subset:bytes(all.filter(([k])=>!k.startsWith("/fonts/") && !k.endsWith(".png"))),html:Buffer.byteLength(home),size,notesJson:Buffer.byteLength(files.get('/notes.json')),fonts:[...requests].filter(p=>p.includes('fonts/')).length,times});
  limit(size,times.sort((a,b)=>a-b)[1]);
});
