// node test/growth.mjs — 작은 표본으로 네 주의 파일 크기를 재고 주당 5천 명으로 환산합니다.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../src/build.mjs';
import { checkSize } from '../src/size.mjs';
import { growing } from './many.mjs';

const data=await mkdtemp(join(tmpdir(),'growth-')), out=join(data,'site');
const step=25;
const original=growing(4);
assert.equal(original.weeks.length,4);
let previous, first;
try {
  for(const n of [1,1,2,3,4]) {
    const source={...original,weeks:original.weeks.slice(-n).map(w=>({
      ...w,results:w.results.filter((_,i)=>i%step===0)
    }))};
    const start=performance.now();
    const {files,size,show,written,art}=await build({source,out,data,og:true,url:'https://example.test/makers',log(){}});
    const seconds=(performance.now()-start)/1000;
    assert.deepEqual([show.people.size,show.films.size],[13000*n/step,1100/step]);
    const measured=Object.values(size.folders).reduce((sum,n)=>sum+n,0);
    assert.equal(measured,size.bytes);
    if(previous) for(const p of previous)assert.ok(files.has(p),p);
    previous=[...files.keys()].filter(k=>k.endsWith('/index.html'));
    if(first && n===1)assert.deepEqual([size.bytes,written,art.rendered],[first,0,0]);
    first??=size.bytes;
    // 이름·질문별 페이지와 그림, 찾기 조각 및 사이트맵의 비례분만 늘립니다.
    let variable=0;
    for(const [p,bytes] of files.sizes) {
      if(/^\/(?:og\/)?(?:p|q)\/.+/.test(p) && p!=='/q/index.html' || /^\/find\/.+\.json$/.test(p) || p==='/sitemap.xml')variable+=bytes;
    }
    const projected=size.bytes+(step-1)*variable;
    const warning=[], check=()=>checkSize(new Map([['/',projected]]),m=>warning.push(m));
    if(n===4) {assert.ok(projected>1e9);assert.throws(check,/900 MB/);}
    else {assert.equal(check(),projected);assert.equal(warning.length,n===3?1:0);}
    console.log(JSON.stringify({weeks:n,seconds,bytes:size.bytes,files:size.files,variable,projected,written,...art}));
  }
} finally {await rm(data,{recursive:true,force:true});}
