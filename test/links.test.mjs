import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../src/serve.mjs';

test('점이 있는 아이디와 검색 주소도 끝 빗금으로 옮길 때 질의 문자열이 남습니다',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'slash-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const server=await serve(dir),base='http://127.0.0.1:'+server.address().port;
  t.after(()=>server.close());
  for(const path of ['/p/instagram/test.id','/find','/p/velog/한 글']) {
    await mkdir(join(dir,path),{recursive:true});
    await writeFile(join(dir,path,'index.html'),'본문');
    const url=new URL(path+'?q=hello%20there',base);
    const res=await fetch(url,{redirect:'manual'});
    assert.equal(res.status,308);
    assert.equal(res.headers.get('location'),url.pathname+'/'+url.search);
    assert.equal(await (await fetch(url)).text(),'본문');
  }
});
