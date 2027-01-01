import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadFixture } from '../src/build.mjs';
import { cards } from './cards.mjs';

test('시험판에 발행 환경의 키, 작업 경로가 따라가지 않습니다',async t=>{
  const data=await mkdtemp(join(tmpdir(),'public-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  const source=await loadFixture();
  const original=process.env;
  process.env={...original,PRIVATE_EMAIL:'test-contact@example.invalid',GENRANK_API_KEY:'mock_only_for_output'};
  t.after(()=>{process.env=original});
  const {files}=await build({source,data,cards,out:join(data,'dist'),url:'https://example.test',faces:false,log(){}});
  for(const [p,body] of files){
    const text=p+String(body);
    for(const value of [process.env.PRIVATE_EMAIL,process.env.GENRANK_API_KEY,process.cwd(),data])assert.ok(!text.includes(value),p);
    if(p.endsWith('.json')) JSON.parse(body);
  }
});
