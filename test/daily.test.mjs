import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadReal, plan } from '../src/build.mjs';
import { createClient, Meter, writeJson } from '../src/genrank.mjs';
import { readWeek } from '../src/week.mjs';
import { questions } from '../src/borrow.mjs';
import { toyQuestions } from '../src/toys.mjs';
import { cards } from './cards.mjs';

const slugs = [...Object.values(questions),...Object.values(toyQuestions)], previous='2026-12-27';
const games = new Set(Object.values(toyQuestions));
// 한 번에 열 개까지 묻습니다.
const batches = [slugs.slice(0,10),slugs.slice(10)];
const week = '2027-01-03';
async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'daily-'));
  t.after(() => rm(dir, {recursive:true,force:true}));
  return dir;
}

function answer(slug, date = week) {
  return {week_start:date, question:{slug,text:'질문 '+slug},
    responses:[{model_id:'m0',status:'ok',response_text:'답 '+date,entities:[{name:games.has(slug) ? '할리갈리' : '제품 '+date,rank:1}]}]};
}

async function seed(data, date = previous) {
  for (const slug of slugs) await writeJson(join(data,'raw',date,'q',slug+'.json'),answer(slug,date));
}

test('전원이 꺼져 남은 미완성 파일은 읽지 않고 끝난 질문만 한 번씩 읽습니다', async t => {
  const data = await folder(t), file = join(data,'raw',week,'q',slugs[0]+'.json');
  await seed(data,week);
  await writeFile(file+'.part',JSON.stringify(answer(slugs[0])));
  assert.equal((await loadReal(data)).weeks[0].results.length,12);
  await writeFile(file+'.part','{');
  assert.equal((await loadReal(data)).weeks[0].results.length,12);
  await writeFile(file,'{');
  await assert.rejects(loadReal(data),SyntaxError);
});

test('디렉터리를 못 읽으면 앞 주를 생략하지 않고 중단합니다', async t => {
  const data = await folder(t);
  await mkdir(join(data,'raw',week),{recursive:true});
  await writeFile(join(data,'raw',week,'q'),'');
  await assert.rejects(loadReal(data));
});

function schedule(data) {
  const asked = [];
  const day = async (limit=20, respond=list=>list) => {
    const fetch = async url => {
      const api = url.pathname.split('/').at(-1);
      if (api === 'runs') return Response.json({runs:[{status:'completed',week_start:week}]});
      assert.equal(api,'results');
      const ids = url.searchParams.get('slugs').split(',');
      asked.push(ids);
      const results=respond(ids.map(id=>answer(id)));
      return results instanceof Response ? results : Response.json({results});
    };
    let now = Date.parse('2027-01-02T21:00:00Z');
    const meter = new Meter({perDay:limit,now:()=>now,sleep:async ms=>{now+=ms}});
    const client = createClient({key:'test',dir:data,fetch,meter,sleep:async()=>{}});
    return readWeek({data,client,log(){}});
  };
  return {day,asked};
}

test('1월 3일 하루 몫이 끊기면 새 주는 강제 빌드에도 쓰지 않고, 다 받은 뒤 한 번만 발행합니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  await seed(data);
  const first=await day(12);
  assert.equal(first.left,1);
  const firstSource=await loadReal(data);
  assert.throws(()=>plan(firstSource),/미완성/);
  assert.equal(first.ready,false);
  await assert.rejects(build({source:firstSource,data,out:join(data,'dist'),faces:false}),/미완성/);
  const done=await day(4);
  assert.equal(done.ready,true);
  assert.deepEqual([done.saved,done.left],[1,0]);
  const source=await loadReal(data);
  assert.deepEqual(source.weeks.map(w=>w.results.length),[12,12]);
  assert.equal(plan(source).week,week);
  assert.equal((await day(4)).changed,false);
  assert.deepEqual(asked,[slugs.slice(0,10),slugs.slice(10,11),slugs.slice(11)]);
  await rm(join(data,'raw',week,'q',slugs[1]+'.json'));
  const torn=await loadReal(data);
  assert.throws(()=>plan(torn),/미완성/);
});

test('누락·다른 주·빈 응답·목록 밖 답을 완료로 기록하지 않고 빠진 것만 다시 받습니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  await seed(data);
  const got=await day(20,([one,two,three,four,five,six,seven])=>!seven ? [] : [one,one,{...two,week_start:previous},
    {...three,responses:[]},{...four,responses:[{status:'ok',response_text:'   ',model_id:'m'}]},
    {...five,responses:[{status:'ok',response_text:'모델 없음'}]}, {...six,retry:true},
    {...seven,question:{slug:seven.question.slug,text:''}}, answer('extra')]);
  assert.deepEqual([got.saved,got.left],[1,11]);
  assert.equal(got.ready,false);
  const partial=await loadReal(data);
  assert.throws(()=>plan(partial),/미완성/);
  const done=await day();
  assert.deepEqual(asked.slice(2).flat(),slugs.slice(1));
  assert.equal(done.ready,true);
  assert.equal(plan(await loadReal(data)).borrow.size,8);
});

test('빈 응답 목록은 게시하지 않으며 다음 실행에 다시 확인합니다',async t=>{
  const data=await folder(t), {day}=schedule(data);
  assert.equal((await day(20,()=>[])).ready,false);
  assert.equal((await day()).ready,true);
  assert.equal((await day()).changed,false);
});

test('한 물건만 실패하면 그 물건의 이전 측정일과 답을 쓰고 나중에 새 답으로 바꿉니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  await seed(data);
  const missing=rows=>rows.filter(r=>r.question.slug!==questions.drill);
  const got=await day(20,missing);
  assert.deepEqual([got.saved,got.left,got.ready],[11,1,true]);
  const make=async()=>build({source:await loadReal(data),out:join(data,'dist'),url:'https://example.test',data,cards,faces:false,localCards:true,log(){}});
  const {files,show}=await make();
  assert.equal(show.week,week);
  assert.equal(show.borrow.size,8);
  const tool=new RegExp('^/(tools|'+Object.keys(questions).join('|')+')/');
  for (const [path,html] of files) if(path.endsWith('/index.html')) {
    const old=path==='/tools/index.html' || path.startsWith('/drill/');
    const date=old ? previous : week;
    assert.ok(html.includes(old?'2026년 12월 27일 측정':'2027년 1월 3일 측정'),path);
    assert.ok(html.includes(tool.test(path) ? '제품 '+date : /^\/ask\/(?!all)/.test(path) ? '곳이 말한 이름' : path === '/ask/all/index.html' ? '1,200개 가운데 14개' : '할리갈리'),path);
    assert.ok(!html.includes('제품 '+(old?week:previous)),path);
    const meta=JSON.parse(html.match(/ld\+json">([^<]+)/)[1]);
    assert.equal(meta.dateModified,date);
    assert.ok(files.get('/sitemap.xml').includes('<loc>'+meta.url+'</loc><lastmod>'+date+'</lastmod>'));
    assert.ok(files.get(new URL(meta.image).pathname).includes(old?'2026년 12월 27일 측정':'2027년 1월 3일 측정'));
  }
  assert.equal((await day(20,missing)).changed,false);
  const done=await day();
  assert.deepEqual([done.saved,done.left,done.ready],[1,0,true]);
  assert.deepEqual(asked,[...batches,[questions.drill],[questions.drill]]);
  const later=await make();
  assert.equal(later.art.rendered,0,'측정일만 바뀌면 그림을 다시 그리지 않습니다');
  assert.ok(later.files.get('/og/tools.png').includes('2027년 1월 3일 측정'));
  assert.ok(!later.files.get('/og/tools.png').includes('2026년 12월 27일 측정'));
  assert.deepEqual([...later.files.keys()].sort(),[...files.keys()].sort());
  assert.match(later.files.get('/tools/index.html'),/2027년 1월 3일 측정/);
  assert.equal((await day()).changed,false);
});

test('장난감 질문 하나만 지난주 답이면 그 답을 받은 날을 따로 밝히고, 새로 받으면 지웁니다',async t=>{
  const data=await folder(t), {day}=schedule(data);
  await seed(data);
  assert.equal((await day(20,rows=>rows.filter(r=>r.question.slug!==toyQuestions.five))).ready,true);
  const make=async()=>build({source:await loadReal(data),out:join(data,'dist'),url:'https://example.test',data,cards,faces:false,localCards:true,log(){}});
  const note='「질문 '+toyQuestions.five+'」의 답은 2026년 12월 27일에 받은 것입니다.';
  const {files}=await make();
  for(const path of ['/index.html','/halli/index.html','/halli/muan/index.html','/how/index.html']) {
    assert.ok(files.get(path).includes(note),path);
    assert.ok(files.get(path).indexOf(note)<files.get(path).indexOf('<main'),path+': 알림은 제목보다 앞에 있습니다');
    assert.ok(files.get(path).includes('2027년 1월 3일 측정'),path);
    assert.equal(files.get(path).split('의 답은 2026년').length,2,path);
  }
  assert.equal((await day()).ready,true);
  const later=await make();
  assert.ok(![...later.files.values()].some(body=>String(body).includes('에 받은 것입니다')));
});

test('첫 주에 이전 답이 없거나 대체 자료가 사라지면 발행하지 않습니다',async t=>{
  const data=await folder(t), {day}=schedule(data);
  const missing=rows=>rows.filter(r=>r.question.slug!==questions.guitar);
  assert.equal((await day(20,missing)).ready,false);
  await seed(data);
  assert.equal((await day(20,missing)).ready,true);
  await rm(join(data,'raw',previous,'q',questions.guitar+'.json'));
  const source=await loadReal(data);
  assert.throws(()=>plan(source),/미완성/);
});

test('교체를 연달아 따라가고 물건은 원래 주소에, 출처와 문구는 마지막 질문에 맞춥니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  const got=await day(20,rows=>rows.map(r=>{
    if(r.question.slug===questions.beam) return {question:{slug:questions.beam,replaced_by:'next'}};
    if(r.question.slug==='next') return {...r,replaced_by:{slug:'last'}};
    return r;
  }));
  assert.deepEqual(asked,[batches[0],[...batches[1],'next'],['last']]);
  assert.deepEqual([got.saved,got.left,got.ready],[12,0,true]);
  const source=await loadReal(data);
  const beam=plan(source).borrow.get('beam');
  assert.deepEqual([beam.slug,beam.q,beam.week],['last','질문 last',week]);
  const {files}=await build({source,out:join(data,'dist'),data,cards,faces:false,localCards:true,log(){}});
  assert.ok(files.get('/beam/index.html').includes('https://www.genrank.com/ko-kr/q/last'));
  assert.equal((await day()).changed,false);
  assert.equal(asked.length,3);
});

test('교체가 순환하면 멈추고, 다시 받을 때 실패한 질문만 물어봅니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  const got=await day(20,rows=>rows.map(r=>{
    const slug=r.question.slug;
    return slug===toyQuestions.school || slug==='next' ? {question:{slug,replaced_by:slug==='next'?toyQuestions.school:'next'}} : r;
  }));
  assert.deepEqual([got.saved,got.left,got.ready],[11,1,false]);
  assert.equal((await day()).ready,true);
  assert.deepEqual(asked,[batches[0],[...batches[1],'next'],[toyQuestions.school]]);
});

test('마지막 질문에서 서버 한도가 소진되면 지난 답으로 발행하지 않습니다',async t=>{
  const data=await folder(t), {day}=schedule(data);
  await seed(data);
  await day(12);
  const got=await day(20,()=>Response.json({code:'QUOTA_EXCEEDED'},{status:429}));
  assert.deepEqual([got.saved,got.left,got.ready],[0,1,false]);
  const source=await loadReal(data);
  assert.throws(()=>plan(source),/미완성/);
});

test('질문 하나가 사라져 묶음 전체가 거절돼도 나머지 답은 새 주로 올립니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  await seed(data);
  const result=await day(40,rows=>rows.some(r=>r.question.slug===questions.case)
    ? Response.json({code:'NOT_FOUND'},{status:404}) : rows);
  assert.deepEqual([result.ready,result.saved,result.left],[true,11,1]);
  assert.deepEqual(asked,[batches[0],...slugs.map(s=>[s])]);
  const {borrow}=plan(await loadReal(data));
  for(const [kind,row] of borrow) assert.equal(row.week,kind==='case'?previous:week);
});

test('열쇠가 거절되면 이전 자료가 있어도 발행하지 않습니다',async t=>{
  const data=await folder(t), {day,asked}=schedule(data);
  await seed(data);
  await day(12);
  await assert.rejects(day(20,()=>Response.json({code:'UNAUTHORIZED'},{status:401})),{status:401});
  assert.equal(asked.length,3);
  const source=await loadReal(data);
  assert.throws(()=>plan(source),/미완성/);
});
