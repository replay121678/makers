import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createClient } from '../src/genrank.mjs';

const week='2027-01-03';
const ids=['한 글.이름','dot.name','..','끝.','a/b','con','가'.repeat(280),'문자 & 따옴표"','Title','title'];
async function folder(t) {
  const dir=await mkdtemp(join(tmpdir(),'routes-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}
test('원자료 저장 시에도 같은 글자의 대소문자, 긴 이름과 빗금을 구별합니다',async t=>{
  const dir=await folder(t), results=ids.map(slug=>({week_start:week,question:{slug,text:'질문'},
    responses:[{model_id:'m',status:'ok',response_text:'답'}]}));
  const client=createClient({key:'test',dir,fetch:async()=>Response.json({results})});
  await client.results(week,ids);
  const folderName=join(dir,'raw',week,'q');
  const files=await readdir(folderName);
  const saved=await Promise.all(files.map(async path=>JSON.parse(await readFile(join(folderName,path),'utf8'))));
  assert.equal(files.length,ids.length);
  assert.deepEqual(new Set(saved.map(r=>r.question.slug)),new Set(ids));
});
