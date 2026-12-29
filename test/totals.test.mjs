import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, plan } from '../src/build.mjs';
import { many } from './many.mjs';

const week='2027-01-03';
const answer=(text,...urls)=>({status:'ok',model_id:'m0',response_text:text,citations:urls.map(url=>({url}))});
const blog=id=>'https://blog.naver.com/'+id+'/12345678';
async function make(t,source,more={}) {
  const data=await mkdtemp(join(tmpdir(),'totals-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  if(more.hidden)await writeFile(join(data,'hidden.json'),JSON.stringify(more.hidden));
  return build({data,out:join(data,'out'),source,url:'https://example.test',og:false,faces:false,log(){},...more});
}

test('글쓴이를 구별하지 못하는 브런치·미디엄 글은 개인 글 수에 포함하지 않습니다',async t=>{
  const source=many([week],1),r=source.weeks[0].results[0];
  r.responses=[answer('본문','https://brunch.co.kr/magazine/book','https://medium.com/book/story')];
  const {files,show}=await make(t,source);
  assert.equal(show.facts.citations,0);
  assert.equal(show.empty.length,1);
  assert.equal(show.films.get('ask-0').solo,0);
  assert.doesNotMatch(files.get('/q/ask-0/index.html'),/개인 글은 [1-9]/);
});

test('발행을 제한해도 화면에 실은 질문, 사람, 정상 답, 인용 횟수와 찾기 자료가 서로 맞습니다',async t=>{
  const source=many([week],5);
  for (const [i,r] of source.weeks[0].results.entries()) {
    r.responses=[answer('다나와와 다나와, writer_'+i+'의 글', blog('writer_'+i),
      blog('writer_'+i).replace('blog.','m.blog.'),'https://danawa.com/1','https://danawa.com/2'),
      {...answer('실패',blog('failed')),status:'failed'}];
  }
  const {files,show}=await make(t,source,{max:1});
  // 화면의 실제 질문 링크를 출발점으로 원자료에서 따로 셉니다.
  const list=files.get('/q/index.html');
  const slugs=[...list.matchAll(/class="name" href="\/q\/([^/]+)\//g)].map(m=>m[1]);
  const answers=source.weeks[0].results.filter(r=>slugs.includes(r.question.slug)).flatMap(r=>r.responses.filter(a=>a.status==='ok'));
  const works=answers.map(a=>new Set(a.citations.map(c=>new URL(c.url)).filter(u=>u.hostname.endsWith('blog.naver.com')).map(u=>u.pathname)));
  const people=new Set(works.flatMap(s=>[...s].map(path=>path.split('/')[1])));
  const n=slugs.length;
  const json=[...files].filter(([p])=>p.endsWith('.json')).flatMap(([,s])=>Object.values(JSON.parse(s)).flat());
  assert.deepEqual(new Set(json.map(row=>row[0]).filter(k=>k.startsWith('naver/'))),new Set([...people].map(id=>'naver/'+id)));
  assert.deepEqual([show.facts.questions,show.facts.answers,show.facts.citations,show.facts.people,show.facts.orgsNamed],
    [n,answers.length,works.reduce((sum,s)=>sum+s.size,0),people.size,answers.length]);
  for (const id of people) assert.ok(files.get('/p/naver/'+id+'/index.html').includes('AI가 인용한 당신의 글은 1편'));
  assert.ok(files.get('/found/index.html').includes('다나와 · '+answers.length+'편'));
  assert.ok(files.get('/awards/index.html').includes('질문 '+n+'개에서 글쓴이 '+people.size+'명'));
  assert.ok(files.get('/index.html').replace(/<[^>]+>/g,'').includes('질문 '+n+'개에 AI 한 종이 내놓은 대답 '+answers.length+'편을 읽고 셌다.'));
});

test('주소에만 있는 아이디는 세지 않고 조사가 붙은 아이디를 문장 끝에서도 셉니다',()=>{
  const source=many([week],1),r=source.weeks[0].results[0];
  const n=text=>{r.responses=[answer(text,blog('writer'))];return plan(source).facts.called};
  assert.equal(n('blog.naver.com/writer/12345678'),0);
  assert.equal(n('https://blog.naver.com/writer/12345678'),0);
  assert.equal(n('쓴 사람은 writer님.'),1);
  assert.equal(n('writer2 다른writer'),0);
});

test('모두 가린 답은 질문과 주간 명단의 대답 수에서도 빼고 섞인 답의 비공개 이름은 옮기지 않습니다',async t=>{
  const source=many([week],1),r=source.weeks[0].results[0];
  const mixed=answer('몬스테라는 writerhide님이 키우기 좋다고 했습니다.',blog('writerhide'),blog('reader'));
  mixed.entities=[{rank:1,name:'몬스테라'}];
  r.responses=[mixed,{...answer('본문',blog('writerhide')),model_id:'m1'}];
  const {files,show}=await make(t,source,{hidden:['naver/writerhide']});
  assert.equal(show.facts.answers,1);
  assert.equal(show.films.get('ask-0').voices.length,1);
  assert.equal(show.prizes[0].silent.length,1);
  for(const [p,h] of files)assert.ok(!(p+String(h)).includes('writerhide'),p);
});

test('글쓴이가 없거나 한 명일 때와 출처가 없는 답이 한 편일 때의 문장',async t=>{
  const source=many([week],2),[a,b]=source.weeks[0].results;
  a.responses=[answer('본문','https://danawa.com/page')];
  b.responses=[{...answer('답입니다.'),model_id:'m1'}];
  const {files}=await make(t,source);
  for(const p of ['/index.html','/q/index.html','/awards/index.html','/q/ask-0/index.html']) {
    assert.doesNotMatch(files.get(p),/0명 가운데|(?<!\d)0명이 쓴|(?<!\d)1편 가운데 1편|쓴 글은 0편/,p);
  }
  assert.ok(files.get('/awards/index.html').includes('출처를 달지 않았다'));
  a.responses=[answer('writer의 기록',blog('writer'))];
  const one=(await make(t,source)).files;
  assert.ok(one.get('/index.html').includes('각주는 1명이 썼다.'));
  assert.ok(one.get('/q/ask-0/index.html').includes('1명이 쓴 글을 출처로'));
  assert.ok(one.get('/found/index.html').includes('대답은 한 편뿐이었다.'));
});
