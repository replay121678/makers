import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seedOf, ridges, portrait } from '../site/print.js';
import { build, loadFixture, plan } from '../src/build.mjs';
import { listPage } from '../src/lists.mjs';
import { writers } from '../src/films.mjs';
import { jobOf } from '../src/people.mjs';
import { impression } from '../src/parts.mjs';
import { many } from './many.mjs';

const make = async (t,source,options={})=>{
  const data = await mkdtemp(join(tmpdir(),'ink-'));
  t.after(()=>rm(data,{recursive:true,force:true}));
  return build({source,data,out:join(data,'site'),url:'https://test.invalid/makers',og:'svg',faces:false,log(){},...options});
};

test('같은 주소만 같은 뼈대를 갖고, 새 글은 기존 결을 움직이지 않습니다',()=>{
  const shape = (key,count)=>ridges(seedOf(key),count).map(r=>r.d);
  const first = shape('naver/kim',1), more = shape('naver/kim',5);
  assert.equal(more.length,first.length+4);
  assert.deepEqual(more.slice(0,first.length),first);
  assert.notDeepEqual(first,shape('brunch/kim',1));
  const renamed = portrait({name:'바꾼 이름',key:'naver/kim',title:'새 글',count:1});
  for (const path of first) assert.ok(renamed.includes(path));
});

test('공유 그림의 획은 질문과 글쓴이 화면의 글줄을 한 결도 빠짐없이 따릅니다',async t=>{
  const {files,show,site}=await make(t,await loadFixture());
  const q = '/q/plants-best-general-3';
  const first = site.cards.get(q+'/').featured;
  assert.ok(files.get(q+'/index.html').includes(impression(site.people.get(first))));
  function compare(person,card) {
    const art = portrait(person);
    assert.match(art,/width="1260" height="1560"/);
    assert.match(art,/<textPath/);
    assert.match(card,/stroke-linecap="round"/);
    assert.doesNotMatch(card,/<textPath/);
    const curves = svg=>[...svg.matchAll(/<path [^>]* d="([^"]+)"/g)].map(m=>m[1]);
    const paths = curves(art);
    assert.ok(paths.length>10);
    assert.deepEqual(curves(card),paths);
    assert.notDeepEqual(curves(card.replace(' d="M',' d="M1 ')),paths);
  }
  compare(site.people.get(first),String(files.get('/og'+q+'.svg')));
  for (const p of show.people.values()) {
    const person = site.people.get(p.key);
    assert.ok(files.get('/p/'+p.key+'/index.html').includes(impression(person)));
    const art = portrait(person);
    assert.ok(art.includes('<textPath') && art.includes('fill="#fff4da"'));
    const individual = '/og/p/'+p.key+'.svg';
    if (jobOf(p.job).solo) compare(person,String(files.get(individual)));
    else {
      assert.ok(!files.has(individual));
      const shared = String(files.get('/og/role/'+p.job+'.svg'));
      assert.ok(shared.includes('>'+p.job+'</text>'));
      assert.ok(!shared.includes('>'+p.name+'</text>'));
    }
  }
});

test('쓰는 배색마다 작은 글자 4.5 대 1, 큰 글자 3 대 1을 지킵니다',async ()=>{
  const css = await readFile('site/app.css','utf8');
  const color = key=>css.match(new RegExp('--'+key+':(#[0-9a-f]{6})'))[1];
  const l = hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
    .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],.05);
  const check = (a,b)=>Math.max(l(a)/l(b),l(b)/l(a))>4.5;
  for (const ground of [color('paper'),'#f8f4e9','#f9f5e8','#fffaf0']) {
    for (const ink of [color('ink'),color('red'),color('rust'),'#665a4f']) assert.ok(check(ink,ground));
  }
  for (const c of [color('paper'),'#ff8864']) assert.ok(check(c,'#151513'));
  assert.ok(!check('#dddddd','#ffffff'));
});

test('질문 300개마다 주소 열쇠별로 하나씩 지문을 찍고 경로를 반복하지 않습니다',async()=>{
  const show = plan(await loadFixture()), [film]=show.films.values();
  const films=Array.from({length:300},(_,i)=>({...film,slug:'f'+i}));
  const h=listPage({...show,url:'https://test.invalid',preload:[]},{films});
  const rows = [...h.matchAll(/data-row="([^"]+)"/g)];
  assert.equal(rows.length,300);
  const expected = writers(film).map(p=>seedOf(p.person));
  for(const [,ids] of rows) assert.deepEqual(ids.split(',').map(v=>parseInt(v,36)),expected);
  assert.doesNotMatch(h,/<canvas[^>]*><path/);
});

test('모든 화면에 측정일, 해당 GenRank 주소, 구조화 자료와 공유 그림이 있고 같은 비개인 역할만 그림을 함께 씁니다',async t=>{
  const {files,show}=await make(t,many()), urls = new Set();
  for(const [path,h] of files) if(path.endsWith('.html')) {
    assert.match(h,/^<!-- teum: no, /);
    const data = JSON.parse(h.match(/ld\+json">([^<]+)<\/script>/)[1]);
    const picture = h.match(/property="og:image" content="([^"]+)"/)[1];
    assert.equal(data.image,picture);
    const art=String(files.get(decodeURIComponent(picture.split('/makers')[1])));
    assert.match(art,/<svg .*width="1200" height="630"/);
    assert.ok(art.includes('출처: GenRank.com'));
    const who = path.startsWith('/p/') && show.people.get(path.slice(3,-11));
    if (who && !jobOf(who.job).solo) {
      assert.equal(picture,'https://test.invalid/makers/og/role/'+encodeURIComponent(who.job)+'.svg');
    } else {
      assert.ok(!picture.includes('/og/role/') && !urls.has(picture));
      urls.add(picture);
    }
    assert.match(h,/href="https:\/\/www.genrank.com\/ko-kr[^"]*"[^>]*>\d{4}년 \d+월 \d+일 측정, 출처: GenRank\.com<\/a>/);
    if (path!=='/404.html') assert.ok(files.get('/sitemap.xml').includes('<loc>'+data.url+'</loc>'));
    if (path.startsWith('/p/')) assert.ok(h.slice(0,h.indexOf('id="works"')).includes('출처: GenRank.com'));
  }
  for (const f of show.films.values()) {
    for (const c of f.categories) assert.ok(files.get('/q/index.html').includes('https://www.genrank.com/ko-kr/c/'+encodeURIComponent(c)));
    assert.ok(files.get('/q/'+f.slug+'/index.html').includes('https://www.genrank.com/ko-kr/q/'+f.slug));
  }
});

test('긴 이름과 제목 및 악의적인 이름도 글자 그대로 남고 JSON은 원래 글로 복원됩니다',async t=>{
  const data=await loadFixture(), name='쓴 <사람> & "나"', title='제목 </script><script>안녕</script>';
  data.names['naver/soungwoo7377']={name};
  for(const r of data.weeks[0].results[0].responses) for(const c of r.citations) if(c.url.includes('soungwoo7377')) c.title=title;
  const {files}=await make(t,data);
  const p=files.get('/p/naver/soungwoo7377/index.html');
  for(const h of [p,files.get('/q/plants-best-general-3/index.html')]) {
    assert.ok(h.includes('쓴 &lt;사람&gt; &amp; &quot;나&quot;'));
    assert.ok(h.includes('제목 &lt;/script&gt;&lt;script&gt;안녕&lt;/script&gt;'));
    assert.ok(h.includes('https://blog.naver.com/soungwoo7377/222137800253'));
  }
  assert.equal(JSON.parse(p.match(/id="card">([^<]+)/)[1]).name,name);
  assert.match(String(files.get('/og/p/naver/soungwoo7377.svg')),/쓴 &lt;사람&gt;/);
  for(const [path,h] of files) assert.ok(!String(h).includes('<script>안녕'),path);
});

test('옮길 문장이 없으면 질문이 본문과 공유 그림에 있고 사람 화면에서 링크가 열립니다',async t=>{
  const data=await loadFixture(), r=data.weeks[0].results[0];
  for(const a of r.responses) a.response_text='짧습니다.';
  const {files}=await make(t,data), {slug,text}=r.question;
  assert.ok(files.get('/q/'+slug+'/index.html').includes('<blockquote>'+text+'</blockquote>'));
  assert.ok(String(files.get('/og/q/'+slug+'.svg')).replace(/<[^>]+>/g,'').includes(text));
  assert.ok(files.get('/p/naver/soungwoo7377/index.html').includes('href="/makers/q/'+slug+'/"'));
});

test('지난주 글이 줄거나 바뀌었을 때와 전주 기록이 없을 때를 구별합니다',async t=>{
  const data=await loadFixture(), previous=structuredClone(data.weeks[0]);
  previous.week='2026-12-13';
  previous.results[0].week_start=previous.week;
  for(const r of previous.results[0].responses) r.citations.push({url:'https://blog.naver.com/soungwoo7377/222135600111'});
  data.weeks.push(previous);
  const {files}=await make(t,data);
  const less=files.get('/p/naver/soungwoo7377/index.html');
  assert.match(less,/지난주에 인용된 글 1편은 이번에 빠졌다/);
  assert.doesNotMatch(less,/[^\d]0편/);
  assert.doesNotMatch(files.get('/p/naver/dms8714/index.html'),/지난주/);
});

test('같은 답의 본문 호명만 셉니다. 주소와 중복, 다른 답의 아이디는 제외합니다',async()=>{
  const data=await loadFixture(), r=data.weeks[0].results[0];
  r.responses=[{status:'ok',model_id:'a',citations:[{url:'blog.naver.com/tester/1234567'},{url:'m.blog.naver.com/tester/1234567'},{url:'https://www.danawa.com/a'},{url:'https://www.danawa.com/b'},{url:'https://time.com/a'},{url:'https://www.oliveyoung.co.kr/a'}],response_text:'다나와에서 보니 다나와가 쌉니다. The time is up. [글](https://blog.naver.com/tester/1234567) oliveyoung.co.kr'}, {status:'ok',model_id:'b',citations:[],response_text:'tester 올리브영'}];
  const a=plan(data).facts;
  assert.deepEqual([a.called,a.named,a.orgsNamed,a.citations,a.orgs[0].name],[0,0,1,1,'다나와']);
  r.responses[0].response_text+=' tester의 기록';
  assert.equal(plan(data).facts.called,1);
});

test('실제 발행은 시험용 글꼴 경로를 거절합니다',async t=>{
  await assert.rejects(make(t,{...await loadFixture(),test:false},{contact:'a@test.invalid',localFonts:true}),/통글꼴/);
});
test('site의 자바스크립트가 압축 전 40KB 이내입니다',async()=>{
  let bytes=0;
  for (const f of await readdir('site')) if(f.endsWith('.js')) bytes+=(await stat('site/'+f)).size;
  assert.ok(bytes<=40000);
});

test('지문 속 낱말은 잘리지 않고, 다른 결의 글자와 겹치지 않으며, 풀린 자모를 새기지 않습니다', async () => {
  const { clean, setWords } = await import('../site/print.js');
  assert.equal(clean('좋은 식물 ㅣ 플랜테리어'), '좋은 식물 플랜테리어');
  assert.equal(clean('웹진'.normalize('NFD')), '웹진');
  const words = ['campable', '·', '캠핑', '화로대', '완벽', '비교', '분석'];
  for (let seed = 1; seed <= 12; seed++) {
    const rows = setWords(ridges(seed * 7919), words), spots = rows.flatMap((row, i) => row.flatMap(w => w.spots.map(p => [p.x, p.y, i])));
    assert.ok(spots.length > 300);
    assert.ok(rows.flat().every(w => words.includes(w.word) && w.spots.length === [...w.word].length));
    for (let a = 0; a < spots.length; a++) for (let b = a + 1; b < spots.length; b++)
      if (spots[a][2] !== spots[b][2]) assert.ok((spots[a][0] - spots[b][0]) ** 2 + (spots[a][1] - spots[b][1]) ** 2 >= 49, '겹친 글자');
  }
});

test('띄어쓰기 없는 긴 제목은 한 글자만 남지 않게 나눕니다', async () => {
  const { even } = await import('../site/print.js');
  for (let n = 15; n < 80; n++) {
    const cut = even(Array(n).fill('가')), sizes = cut.map(w => w.length);
    assert.equal(cut.join('').length, n);
    assert.ok(Math.max(...sizes) <= 12 && Math.min(...sizes) >= 4, n + '글자: ' + sizes);
  }
});

test('사람 화면의 큰 이름 밑에는 낱말을 새기지 않고, 저장할 지문에는 빈자리가 없습니다', async () => {
  const { setWords, underName, portrait: draw } = await import('../site/print.js');
  for (const name of ['campable', '김', '뚝딱뚝딱 이것저것 만드는 사람', 'a']) {
    const covered = underName(name), words = ['캠핑', '화로대', '완벽', '비교'], lines = ridges(7919);
    const bare = setWords(lines, words, covered).flat(), full = setWords(lines, words).flat();
    assert.ok(bare.every(w => w.spots.every(p => !covered(p.x, p.y))));
    assert.ok(full.some(w => w.spots.some(p => covered(p.x, p.y))));
    assert.ok(bare.length > full.length * .5, name + ': ' + bare.length + '/' + full.length);
    // 그려지는 길(왼쪽 위가 0)에서 잰 이름의 한가운데와 그림 아래쪽입니다.
    const [, x, y] = lines[0].d.match(/^M(\S+) ([\d.]+)Q/).map(Number), dx = x - lines[0].line[0].x, dy = y - lines[0].line[0].y;
    assert.ok(covered(175 - dx, 177 - dy) && !covered(210 - dx, 400 - dy));
    const p = { key: 'naver/x', count: 3, name, title: '캠핑 화로대' };
    assert.notEqual(draw(p), draw({ ...p, big: true }));
  }
});
