import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import { FOLK } from '../site/folk.js';
import { cast, arrange, colors, paletteOrder } from '../site/art.js';
import { drop, positions, stage, stack, wrap } from '../site/layout.js';
import { timing } from '../site/reel.js';
import { loadFixture, plan, reelOf } from '../src/build.mjs';
import { awardsPage, filmBody, findPage, listPage, personPage } from '../src/html.mjs';
import { awards } from '../src/awards.mjs';
import { worksOf, sentencesOf } from '../src/drawing.mjs';
import { filmCard, personCard } from '../src/og.mjs';
import { many } from './many.mjs';

test('같은 이름은 같은 그림부터 고르고 한 줄 안에서 가까이 되풀이하지 않습니다', () => {
  for (let i=0; i<100; i++) {
    const name = '필자'+i, names = Array(FOLK.length*4).fill(name);
    const row = cast(names);
    assert.equal(row[0], cast([name,'다른 이름'])[0]);
    for (let j=0; j<row.length; j++)
      assert.ok(!row.slice(Math.max(0,j-FOLK.length+2),j).includes(row[j]));
    const [one] = cast([name]);
    assert.equal(one,cast([name])[0]);
    assert.ok(!one.crowd);
    if (!row[0].crowd) assert.equal(one,row[0]);
  }
  assert.ok(FOLK.some(k=>k.crowd));
});

test('서 있는 사람 수는 글 수를 넘지 않고 혼자 쓴 글과 다른 글이 섞입니다', async () => {
  const [film] = plan(await loadFixture()).films.values(), works = worksOf(film);
  for (const n of [1,3,8,60]) {
    const row = arrange(works,n);
    assert.equal(new Set(row.map(p=>p.work)).size, Math.min(n,film.works));
    assert.ok(row.some(p=>p.work.solo));
    if (n>1) assert.ok(row.some(p=>!p.work.solo));
    if (n===1) assert.ok(!row[0].person.crowd);
  }
});

test('빈자리가 없으면 0이고 빠진 사람 위에서 가장 많이 처지며 모두 빠지면 끝까지 내려갑니다', () => {
  const gap = 50, deep = 145, full = [25,75,125,175,225];
  for (let x=0; x<=250; x++) {
    assert.equal(drop(x,full,gap,deep)[0],0);
    assert.equal(drop(x,[],gap,deep)[0],deep);
  }
  for (const missing of full) {
    const standing = full.filter(x=>x!==missing), d = x=>drop(x,standing,gap,deep)[0];
    assert.ok(d(missing)>0 && d(missing)<deep);
    for (let x=25; x<=225; x++) if (x!==missing) assert.ok(d(x)<d(missing));
  }
});

const sizes = [[320,640],[390,844],[430,932],[768,1024],[1440,900]];
const measure = text => [...text].reduce((a,c)=>a+(c===' ' ? .25 : 1),0);
const sample = '처음이라면 물을 자주 주지 않아도 되는 몬스테라부터 들여 보시는 게 가장 마음 편해요. ';
test('다섯 너비에서 8, 30, 70글자와 3, 16, 60명을 조합해도 문장과 단추가 자리를 지킵니다', () => {
  for (const [w,h] of sizes) for (const chars of [8,30,70]) for (const count of [3,16,60]) {
    for (const line of [sample.repeat(2).slice(0,chars),'가'.repeat(chars)]) {
      const top = w<700 ? 230 : 180, foot = h-(w<700 ? 96 : 60);
      const a = stage(line,count,w,h,top,foot,measure);
      assert.equal(a.lines.join('').replaceAll(' ',''),line.replaceAll(' ',''));
      assert.ok(a.size>0 && a.lines.every(l=>measure(l)*a.size<=w-(w<700 ? 40 : 144)+.001));
      assert.ok(a.palm-a.size*1.12*a.lines.length >= top-.001);
      assert.ok(a.ground+44<foot && a.tall>44);
      assert.ok(a.n<=count && a.n>=1 && a.gap>=44 && a.gap*a.n<=w);
      const xs = Array.from({length:a.n},(_,i)=>w/2+(i+.5-a.n/2)*a.gap);
      assert.ok(positions(a,xs).every(([d])=>d===0));
      assert.ok(positions(a,[]).every(([d])=>d===a.deep));
      xs.splice(Math.floor(xs.length/2),1);
      const fall = positions(a,xs);
      assert.ok(fall.some(([d])=>d>0));
      a.glyphs.forEach(({left,ch,bottom},i)=>{
        assert.ok(left>=0 && left+a.size*measure(ch)<=w);
        assert.ok(bottom+fall[i][0]<=a.ground);
      });
    }
  }
});

test('좁은 화면에서 윗줄의 글자가 아래 글자 위에 포개지지 않습니다', () => {
  const a = stage(sample,20,320,640,241,544,measure);
  for (let out=0;out<a.n;out++) {
    const xs = Array.from({length:a.n},(_,i)=>160+(i+.5-a.n/2)*a.gap);
    xs.splice(out,1);
    const moves = positions(a,xs);
    for (const [i,top] of a.glyphs.entries()) for (const [j,bottom] of a.glyphs.entries()) {
      if (top.bottom>=bottom.bottom || Math.abs(top.x-bottom.x)>=a.size*.85) continue;
      assert.ok(top.bottom+moves[i][0]+a.size<=bottom.bottom+moves[j][0]+.001);
    }
  }
});

test('띄어쓰기가 없는 긴 제목도 자르지 않고 여섯 문장을 쌓습니다', () => {
  const title = '긴제목'.repeat(22);
  const lines = wrap(title,9,measure);
  assert.equal(lines.join(''),title);
  assert.ok(lines.every(s=>measure(s)<=9));
  const {size,blocks} = stack([sample,title,...Array(4).fill(sample)],280,290,measure,44,44);
  assert.equal(blocks.length,6);
  assert.ok(blocks.reduce((n,b)=>n+b.height,0)<=290);
  assert.ok(blocks.every(b=>b.width*size<=280 && b.height>=44));
});

test('slug가 정한 색이 다음 대답과 한 바퀴 돌아 처음 만나는 대답에서 달라집니다', () => {
  const {films,seasons} = plan(many()), row = seasons[0].films;
  for (const f of films.values()) {
    const next = row[(row.indexOf(f)+1)%row.length];
    assert.notEqual(f.tone,next.tone);
    assert.ok(colors[f.tone]);
  }
  const same = Array(300).fill('한 가지');
  const a = paletteOrder(same);
  assert.deepEqual(a,paletteOrder(same));
  assert.ok(a.every((n,i)=>n!==a.at(i-1)));
});

test('여덟 배색 모두 작은 글씨는 4.5 대 1, 큰 이름은 3 대 1을 넘습니다', () => {
  function luminance(hex) {
    const [r,g,b] = hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
      .map(x=>x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  assert.equal(colors.length,8);
  for (const {ground,ink,one} of colors) {
    const ratio = c => (luminance(c)+.05)/(luminance(ground)+.05);
    const contrast = c => Math.max(ratio(c),1/ratio(c));
    assert.ok(contrast(ink)>4.5,ground);
    assert.ok(contrast(one)>3,ground);
    assert.ok(contrast(one)>4.5,'발밑의 작은 이름도 읽을 수 있어야 합니다');
  }
});

const site = {week:'2026-12-20',url:'https://example.com',preload:[],categories:{},test:true};
test('대답 300편의 목록에는 글 수와 색을 담고 그림 경로를 중복하지 않습니다', async () => {
  const [f] = plan(await loadFixture()).films.values();
  const films = Array.from({length:300},(_,i)=>({...f,slug:'f'+i}));
  const page = listPage(site,{films});
  const rows = [...page.matchAll(/<canvas [^>]*data-row="([^"]+)"/g)];
  assert.equal(rows.length,300);
  for (const [,ids] of rows) {
    const row = ids.split(',').map(Number);
    assert.equal(row.length,f.works);
    assert.equal(row.filter(id=>id>0).length,f.solo);
  }
  assert.doesNotMatch(page,/<path /);
});

test('첫 화면에 무엇을 하는 곳인지와 측정한 날과 출처가 있습니다', async () => {
  const { films, people } = plan(await loadFixture());
  for (const film of films.values()) {
    const [, month, day] = film.week.split('-').map(Number), first = filmBody(site, film).split('class="roll sheet"')[0];
    assert.match(first, /<p class="what">[^<]{12,}<\/p>/);
    assert.ok(first.includes(`${month}월 ${day}일 측정, <i>출처: GenRank.com</i>`));
  }
  for (const person of people.values()) {
    const [, month, day] = person.weeks[0].week.split('-').map(Number);
    assert.ok(personPage(site, person, reelOf(person, true)).split('class="sheet"')[0].includes(`${month}월 ${day}일 측정, <i>출처: GenRank.com</i>`));
  }
});

test('사람 화면은 같은 주에 읽은 서로 다른 문장을 여섯 편까지 링크로 둡니다', async () => {
  const source = many();
  const p = plan(source).people.get('naver/moonlight_92');
  const first = p.weeks[0].films[0];
  p.weeks[0].films = Array.from({length:9},(_,i)=>({...first,film:{...first.film,slug:'s'+i,line:{text:'여섯 편 중 하나입니다 '+i}}}));
  const data = reelOf(p,true), page = personPage(site,p,data);
  const links = page.match(/<div class="stack">([^]*?)<\/div>/)[1];
  assert.equal(data.lines.length,6);
  assert.equal((links.match(/<a /g)||[]).length,6);
  for (const [i,line] of data.lines.entries()) assert.ok(links.includes(`href="/q/s${i}/">${line}</a>`));
  assert.ok(page.includes(`<h1>${p.name}</h1>`));
});

test('이름과 글 제목의 꺾쇠가 본문과 그림에서 이스케이프되고 JSON에서는 원래 글로 복원됩니다', async () => {
  const {films,people} = plan(await loadFixture());
  const [film] = films.values(), p = film.credits[0].people[0], who = people.get(p.person);
  const name = '쓴 <사람> & "나"', title = '제목 </script><script>안녕</script>';
  p.name = who.name = name;
  p.works[0].title = title;
  const body = filmBody(site,film), page = personPage(site,who,reelOf(who,true));
  for (const h of [body,page]) {
    assert.ok(h.includes('쓴 &lt;사람&gt; &amp; &quot;나&quot;'));
    assert.ok(h.includes('제목 &lt;/script&gt;&lt;script&gt;안녕&lt;/script&gt;'));
    assert.ok(!h.includes('<script>안녕'));
    assert.ok(h.includes('href="'+p.works[0].url+'"'));
  }
  const data = JSON.parse(body.match(/id="film">([^<]+)<\/script>/)[1]);
  assert.equal(data[0].name,name);
  assert.equal(data[0].title,title);
  assert.match(personCard(who,true),/쓴 &lt;사람&gt;/);
});

test('옮긴 문장이 없으면 질문을 화면, 공유 그림, 영상에서 받칩니다', async () => {
  const source = await loadFixture();
  for (const r of source.weeks[0].results[0].responses) r.response_text = '짧습니다.';
  const {films,people} = plan(source), [film] = films.values(), [person] = people.values();
  assert.equal(film.line,null);
  assert.ok(filmBody(site,film).includes(`<blockquote>${film.question}</blockquote>`));
  assert.equal(sentencesOf(person)[0].text,film.question);
  assert.deepEqual(reelOf(person,true).lines,[film.question]);
  for (const svg of [filmCard(film),personCard(person,true)])
    assert.ok([...svg.matchAll(/font-weight="900"[^>]*>([^<]*)</g)].map(m=>m[1]).join(' ').includes(film.question));
});

test('영상의 등장, 착지와 눌림, 이름, 마지막 2.5초가 제때 시작합니다', () => {
  for (let count=1; count<=6; count++) {
    assert.equal(timing(0,count).rise,0);
    assert.equal(timing(.9,count).rise,1);
    assert.ok(timing(1,count).drops.every(d=>d===0));
    assert.ok(timing(6.5,count).drops.every(d=>d===1));
    let hits = 0;
    for (let i=100;i<=680;i++) {
      const t = i/100;
      if (timing(t,count).squash>1 && timing(t-.01,count).squash<=1) hits++;
    }
    assert.equal(hits,count);
    assert.ok(!timing(6.69,count).name && timing(6.7,count).name);
    assert.ok(!timing(8.49,count).credit && timing(8.5,count).credit);
  }
});

test('사람 경로를 제외한 site의 자바스크립트가 압축 전 40KB 이내입니다', async () => {
  const files = (await readdir('site')).filter(s=>s.endsWith('.js') && s!=='folk.js');
  let bytes = 0;
  for (const file of files) bytes += (await stat('site/'+file)).size;
  assert.ok(bytes<=40000,bytes+' bytes');
});

test('자료가 나오는 모든 화면에 측정한 날과 GenRank의 그 페이지로 가는 링크가 있습니다', async () => {
  const { films } = plan(await loadFixture()), list = [...films.values()], [, month, day] = site.week.split('-').map(Number), when = `${month}월 ${day}일 측정, 출처: GenRank.com`;
  const all = listPage(site, { films: list }), c = list[0].categories[0], one = listPage(site, { films: list.filter(f => f.categories[0] === c), category: c });
  const prizes = awardsPage(site, awards(list), { weeks: [site.week], hasPerson: () => false, og: '/og/x.png' });
  for (const h of [all, one, prizes, findPage(site)]) assert.match(h, new RegExp(`<a [^>]*href="https://www\\.genrank\\.com[^"]*"[^>]*>${when}</a>`));
  for (const x of new Set(list.map(f => f.categories[0]))) assert.ok(all.includes(`href="https://www.genrank.com/ko-kr/c/${encodeURIComponent(x)}"`), x);
});
