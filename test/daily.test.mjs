import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadReal, plan } from '../src/build.mjs';
import { createClient, Meter, writeJson } from '../src/genrank.mjs';
import { readWeek } from '../src/week.mjs';
import { many } from './many.mjs';

const week = '2027-01-03';
async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'daily-'));
  t.after(() => rm(dir, {recursive:true,force:true}));
  return dir;
}

test('전원이 꺼져 남은 미완성 파일은 읽지 않고 끝난 질문만 한 번씩 읽습니다', async t => {
  const data = await folder(t), q = join(data,'raw',week,'q');
  const r = many([week],1).weeks[0].results[0];
  await writeJson(join(q,'ask-0.json'),r);
  await writeFile(join(q,'ask-0.json.part'),JSON.stringify(r));
  assert.equal((await loadReal(data)).weeks[0].results.length,1);
  await writeFile(join(q,'ask-0.json.part'),'{');
  assert.equal((await loadReal(data)).weeks[0].results.length,1);
  await writeFile(join(q,'ask-0.json'),'{');
  await assert.rejects(loadReal(data),SyntaxError);
});

test('디렉터리를 못 읽으면 앞 주를 생략하지 않고 중단합니다', async t => {
  const data = await folder(t);
  await mkdir(join(data,'raw',week),{recursive:true});
  await writeFile(join(data,'raw',week,'q'),'');
  await assert.rejects(loadReal(data));
});

function schedule(data, results, names) {
  const asked = [];
  const day = async (limit, respond = list => list) => {
    const fetch = async url => {
      const api = url.pathname.split('/').at(-1);
      if (api === 'runs') return Response.json({runs:[{status:'completed',week_start:week}]});
      if (api === 'categories') return Response.json({categories:[{key:'test',name_ko:'시험',questions:results.length}]});
      if (api === 'questions') return Response.json({questions:results.map(r=>({status:'active',slug:r.question.slug}))});
      assert.equal(api,'results');
      const ids = url.searchParams.get('slugs').split(',');
      asked.push(ids);
      return Response.json({results:respond(results.filter(r=>ids.includes(r.question.slug)))});
    };
    const meter = new Meter({perDay:limit,now:()=>Date.parse('2027-01-02T21:00:00Z')});
    const client = createClient({key:'test',dir:data,fetch,meter});
    return readWeek({data,client,names,lookups:names ? 1 : 0,log(){}});
  };
  return {day,asked};
}

test('1월 3일 하루 몫이 끊기면 새 주는 강제 빌드에도 쓰지 않고, 다 받은 뒤 한 번만 발행합니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data,many([week],3).weeks[0].results);
  const old=many(['2026-12-27'],1).weeks[0];
  await writeJson(join(data,'raw',old.week,'q/ask-0.json'),old.results[0]);
  const first=await day(4);
  assert.equal(first.left,2);
  const firstSource=await loadReal(data);
  assert.throws(()=>plan(firstSource),/미완성/);
  assert.equal(first.ready,false);
  const done=await day(4);
  assert.equal(done.ready,true);
  assert.deepEqual([done.saved,done.left],[2,0]);
  const source=await loadReal(data);
  assert.deepEqual(source.weeks.map(w=>w.results.length),[3,1]);
  assert.equal(plan(source).week,week);
  assert.equal((await day(4)).changed,false);
  assert.deepEqual(asked,[['ask-0'],['ask-1','ask-2']]);
  await rm(join(data,'raw',week,'q/ask-1.json'));
  const torn=await loadReal(data);
  assert.throws(()=>plan(torn),/미완성/);
});

test('누락·다른 주·빈 응답·목록 밖 답을 완료로 기록하지 않고 빠진 것만 다시 받습니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data,many([week],4).weeks[0].results);
  const got=await day(20,([one,two,three])=>[one,one,{...two,week_start:'2026-12-27'},
    {...three,responses:[]},{...one,question:{...one.question,slug:'extra'}}]);
  assert.deepEqual([got.saved,got.left],[1,3]);
  assert.equal(got.ready,false);
  const done=await day(20);
  assert.deepEqual(asked[1],['ask-1','ask-2','ask-3']);
  assert.equal(done.ready,true);
  assert.equal(plan(await loadReal(data)).facts.questions,4);
});

test('빈 질문 명단은 게시하지 않으며 다음 실행에 다시 확인합니다',async t=>{
  const data=await folder(t);
  assert.equal((await schedule(data,[]).day(20)).ready,false);
  assert.equal((await schedule(data,many([week],1).weeks[0].results).day(20)).ready,true);
});

test('네이버 열쇠 없이 같은 날 두 번 실행해도 이름이 안 바뀌면 두 번째는 그대로 둡니다',async t=>{
  const data=await folder(t);
  const results=many([week],1).weeks[0].results;
  results[0].responses=[{model_id:'m0',status:'ok',response_text:'이름',citations:[{url:'https://blog.naver.com/writer/123456'}]}];
  const {createNames}=await import('../src/names.mjs');
  const names=createNames({naver:{}, fetch:async()=>assert.fail('밖에 묻지 않습니다')});
  const run=()=>schedule(data,results,names).day(20);
  assert.equal((await run()).changed,true);
  assert.equal((await run()).changed,false);
  assert.equal(names.asked,0);
});


test('새 주의 인용이 전부 비었을 때는 앞 주를 새 판으로 다시 올리지 않습니다',async t=>{
  const data=await folder(t), old=many(['2026-12-27'],1).weeks[0];
  await writeJson(join(data,'raw',old.week,'q/ask-0.json'),old.results[0]);
  const results=many([week],1).weeks[0].results;
  for(const r of results[0].responses)r.citations=[];
  const got=await schedule(data,results).day(20);
  const source=await loadReal(data);
  assert.throws(()=>plan(source),/하나도 없습니다|미완성/);
  assert.equal(got.ready,false);
  const good=many([week],1).weeks[0].results;
  assert.equal((await schedule(data,good).day(20)).ready,true);
});
