import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, loadReal } from '../src/build.mjs';
import { lostPages } from '../src/kept.mjs';
import { many } from './many.mjs';
import { createClient } from '../src/genrank.mjs';

const week='2027-01-03';
const ids=['한 글.이름','dot.name','..','끝.','a/b','con','가'.repeat(280),'문자 & 따옴표"','Title','title'];
async function folder(t) {
  const dir=await mkdtemp(join(tmpdir(),'routes-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}
function sample(keys) {
  const source=many([week],keys.length);
  for(const [i,r] of source.weeks[0].results.entries()) {
    const id=keys[i];
    r.question={slug:id,text:'질문 '+i,categories:[id]};
    r.responses=[{model_id:'m0',status:'ok',response_text:'답입니다.',
      citations:[{url:'https://youtube.com/channel/'+encodeURIComponent(id).replace(/^\.\.$/,'prefix')},
        {url:'https://brunch.co.kr/@'+encodeURIComponent(id)+'/1'}]}];
  }
  return source;
}
function make(data,source,og=false) {
  return build({source,data,out:join(data,'dist'),url:'https://example.test/makers',og,faces:false,log(){}});
}
test('특수한 질문·분야·아이디마다 윈도에서 다른 파일에 기록하고 링크와 그림이 모두 열립니다',async t=>{
  const data=await folder(t);
  const {files,show}=await make(data,sample(ids),'svg');
  assert.equal(show.films.size,ids.length);
  assert.equal(new Set([...files.keys()].map(k=>k.toLowerCase())).size,files.size);
  for(const [p,body] of files) {
    assert.ok(p.split('/').every(s=>Buffer.byteLength(s)<=255),p);
    assert.deepEqual(await readFile(join(data,'dist',p)),Buffer.from(body),p);
    if(!p.endsWith('.html'))continue;
    for(const [,href] of body.matchAll(/(?:href|content)="(?:https:\/\/example.test)?\/makers(\/[^"?#]*)/g)){
      const path=decodeURIComponent(new URL('https://example.test'+href).pathname);
      assert.ok(files.has(path.endsWith('/') ? path+'index.html' : path),p+' → '+path);
    }
  }
});
test('대소문자만 다른 이름을 더한 뒤에도 먼저 나온 화면은 그대로입니다',async t=>{
  const data=await folder(t);
  const first=await make(data,sample(['Title']));
  const after=await make(data,sample(['Title','title']));
  assert.deepEqual(lostPages([...first.files.keys()],[...after.files.keys()]),[]);
  assert.equal(new Set([...after.files.keys()].map(k=>k.toLowerCase())).size,after.files.size);
  for(const [p,h] of after.files) if(p.endsWith('.html')) assert.equal(await readFile(join(data,'dist',p),'utf8'),h);
});
test('원자료 저장 시에도 같은 글자의 대소문자, 긴 이름과 빗금을 구별합니다',async t=>{
  const dir=await folder(t), results=sample(ids).weeks[0].results;
  const client=createClient({key:'test',dir,fetch:async()=>Response.json({results})});
  await client.results(week,ids);
  assert.deepEqual(new Set((await loadReal(dir)).weeks[0].results.map(r=>r.question.slug)),new Set(ids));
});
test('질문이 새 분야로 옮겨도 전주의 분야 주소와 측정일이 남습니다',async t=>{
  const data=await folder(t), source=many([week,'2026-12-27'],1);
  source.weeks[0].results[0].question.categories=['next'];
  const {files}=await make(data,source);
  assert.ok(files.get('/c/houseplants/index.html')?.includes('2026년 12월 27일 측정'));
});
