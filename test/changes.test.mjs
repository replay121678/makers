import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { loadFixture, plan } from '../src/build.mjs';
import { toyAnswers, toyCases, toyQuestions, readToyLists, toys, sameName } from '../src/toys.mjs';
import { csvRows } from '../src/loans.mjs';
import { piece, tally, toyPages, turns } from '../src/toy-pages.mjs';
import { borrowPages } from '../src/borrow-page.mjs';
import { borrowCases, borrowQuestions, saidAbout } from '../src/borrow.mjs';
import { readLoans } from '../src/loans.mjs';

const lists = await readToyLists(), week = '2027-01-03', past = '2026-12-27';
const json = async key => JSON.parse(await readFile('loans/'+key+'.json', 'utf8'));
const data = { libraries:await json('libraries'), fact:await json('fact'), near:await json('near') };
const site = { url:'https://example.test', version:'test', test:true };
const gpt = 'openai/gpt-test', gemini = 'google/gemini-test';
function reply(name, model_id = gpt, response_text = name) {
  return { model_id, status:'ok', response_text, entities:[{name,rank:1}] };
}
const results = replies => Object.entries(toyQuestions).map(([key, slug]) =>
  ({ question:{slug,text:'질문 '+key}, responses:replies[key] ?? [] }));
const answers = (replies, date = week) => toyAnswers(results(replies), date);
const cases = (...weeks) => toyCases(weeks, lists);
function draw(show) {
  const pages = new Map();
  toyPages(site, { ...data, week, ...show }, (path, html) => pages.set(path, html));
  return path => pages.get(path);
}
const main = html => html.match(/<main>(.*?)<\/main>/s)[1];
const scene = html => html.match(/class="one scene"(.*?)<\/figure>/s)?.[1] ?? '';

test('빈 질문은 답을 받지 못했다고 밝히고 없는 이름표를 안내하지 않습니다', () => {
  const page = draw(cases(answers({five:[reply('도블')]})))('/ask/school/');
  assert.match(main(page), /답을 받지 못했습니다/);
  assert.doesNotMatch(page, /여섯 AI|AI 0곳|노란 이름표|밑줄만/);
});

test('질문과 찾은 방법에 실제로 답한 AI 수만 적습니다', () => {
  const page = draw(cases(answers({school:[reply('도블'),reply('미등록',gemini)]})));
  assert.match(main(page('/ask/school/')), /AI 두 곳|AI 2곳/);
  assert.doesNotMatch(main(page('/ask/school/')), /밑줄만/);
  assert.doesNotMatch(main(page('/how/')), /여섯 AI/);
});

test('새 모델의 이름도 글자로 표시하고 널과 블록을 빠뜨리지 않습니다', () => {
  const model = '새 <모델> & "봄"', label = '새 &lt;모델&gt; &amp; &quot;봄&quot;';
  const page = draw(cases(answers({school:[reply('도블', model)]})));
  for (const path of ['/ask/school/', '/dobble/', '/seoul-gwanak/']) {
    assert.ok(page(path).includes('<b>'+label+'</b>'), path);
    assert.ok(!page(path).includes(model), path);
  }
  assert.ok(page('/seoul-gwanak/').includes('>'+label+'</i>'));
});

test('중복 답과 모델이 빠진 답은 세지 않고 잘못된 이름과 차례는 건너뜁니다', () => {
  const one = reply('도블');
  one.entities.push(null, {name:'젠가'});
  const show = cases(answers({school:[one, one, null, reply('젠가',''), {status:'ok',response_text:'답'}]}));
  assert.equal(show.asked[0].answers, 1);
  assert.deepEqual(show.names.map(n => n.name), ['도블','젠가']);
  assert.doesNotMatch(draw(show)('/jenga/'), /undefined|NaN/);
});

test('모든 이름이 목록 밖이어도 수집된 답과 질문 주소를 지킵니다', async () => {
  const source = await loadFixture();
  for (const row of source.weeks[0].results) row.responses = [reply('우주 탐험대')];
  const show = cases(...plan(source).toys);
  assert.equal(show.cases.length, 0);
  const page = draw(show);
  assert.ok(main(page('/ask/family/')).includes('우주 탐험대'));
  assert.doesNotMatch(main(page('/')), /0가지를|0가지 중|0가지<\/b>가|0가지가|class="card"/);
  assert.match(main(page('/')), /찾지 못했습니다/);
});

test('전화 예시는 추천이 없거나 하나일 때도 온전한 질문입니다', () => {
  for (const name of ['우주 탐험대','스플렌더']) {
    const html = main(draw(cases(answers({school:[reply(name)]})))('/else/'));
    const words = html.match(/class="words">([^<]*)/)[1];
    assert.match(words, /^[^,]+(, [^,]+)* 가운데 지금 .+ 어떻게 하나요\?$|^[^,]+ 지금 .+ 어떻게 하나요\?$|^지금 빌릴 수 있는 장난감이/);
    assert.doesNotMatch(html, /여러 동네의 목록에 있던|undefined|NaN/);
    assert.equal(/다른 동네의 목록에 있던/.test(html), name === '스플렌더');
  }
});

test('지난 추천이 많아도 첫 장면과 함께 나온 추천은 이번 주 답에서 고릅니다', () => {
  const now = answers({family:[reply('도블')]}), before = answers({family:[reply('할리갈리'),reply('할리갈리',gemini)]}, past);
  const page = draw(cases(now, before)), town = page('/seoul-gwanak/');
  assert.ok(scene(town).includes('/dobble/seoul-gwanak/'));
  assert.doesNotMatch(main(page('/dobble/seoul-gwanak/')), /함께 나온/);
  assert.doesNotMatch(town, /1월 3일에 AI가 말한 이름[^<]*2가지를/);
  assert.match(page('/halli/'), /2026년 12월 27일에/);
  assert.ok(!scene(page('/muan/')).includes('/ask/family/'));
});

test('한 질문만 지난 답이면 그 장난감의 출처와 날짜도 지난 측정일입니다', async () => {
  const source = await loadFixture();
  const old = results({five:[reply('도블')]}).map(r => ({...r,week_start:past}));
  const now = results({family:[reply('할리갈리')]}).filter(r => r.question.slug !== toyQuestions.five);
  source.weeks = [{week, results:now}, {week:past, results:old}];
  const show = cases(...plan(source).toys);
  assert.equal(show.cases.find(c => c.key === 'dobble').week, past);
  const page = draw(show);
  for (const path of ['/dobble/', '/ask/five/']) {
    assert.ok(page(path).includes('"dateModified":"'+past+'"'));
    assert.ok(page(path).includes('2026년 12월 27일 측정'));
    assert.ok(!page(path).includes('2027년 1월 3일 측정'));
  }
});

test('지난 답과 새 답에 같은 물건이 나오면 새 질문을 출처로 씁니다', () => {
  const rows = results({school:[reply('도블')], family:[reply('도블')]});
  rows[0].week_start = past;
  const page = draw(cases(toyAnswers(rows,week)));
  assert.ok(main(page('/dobble/')).includes('q/'+toyQuestions.family+'" target="_blank" rel="noopener">2027년 1월 3일 측정'));
  assert.ok(scene(page('/seoul-gwanak/')).includes('href="/ask/family/"'));
});

test('한 AI의 인용만으로 추천한 곳 수를 늘리지 않습니다', () => {
  const show = cases(answers({school:[reply('도블'),reply('도블',gemini,'다른 곳의 랭킹 1위는 도블입니다.')]}));
  assert.deepEqual(show.cases[0].by, ['챗GPT']);
  const page = draw(show);
  assert.match(scene(page('/seoul-gwanak/')), /챗GPT가/);
  assert.doesNotMatch(page('/dobble/'), /AI 2곳이 추천|다른 판이나 비슷한 것을 추천/);
});

test('추출한 이름에서 빠진 판을 질문과 찾은 방법에도 반영합니다', () => {
  const show = cases(answers({school:[reply('스플렌더',gpt,'스플렌더 주니어를 추천합니다.')],family:[reply('스플렌더')]}));
  const page = draw(show);
  assert.match(main(page('/ask/school/')), /class="edition" href="\/splendor\/">스플렌더 주니어/);
  assert.match(main(page('/ask/family/')), /class="same" href="\/splendor\/">스플렌더</);
  assert.deepEqual(show.names.map(n => n.how), ['edition','same']);
});

test('다른 판만 추천했을 때는 바로 그 판이 있는 동네를 표시합니다', () => {
  const page = draw(cases(answers({family:[reply('치킨차차 딜럭스')]})));
  assert.ok(!page('/chicken/seoul-yongsan/').includes('판이 다를 수 있습니다'));
  assert.ok(page('/chicken/muan/').includes('판이 다를 수 있습니다'));
  assert.ok(scene(page('/muan/')).includes('치킨차차 딜럭스'));
  assert.ok(page('/muan/').includes('다른 판이 있음'));
});

test('대괄호 속 디럭스는 한글판 설명과 달리 기본판과 구별합니다', () => {
  const halli = toys.find(t => t.key === 'halli');
  assert.equal(sameName(halli, '할리갈리[디럭스]'), 'edition');
  assert.equal(sameName(halli, '할리갈리(한글판)'), 'same');
  assert.equal(sameName(halli, '할리갈리(주니어)'), '');
  const show = cases(answers({five:[reply('할리갈리[디럭스]')]}));
  assert.equal(show.names[0].how, 'same');
  assert.ok(draw(show)('/halli/seoul-gwanak/').includes('판이 다를 수 있습니다'));
});

test('관악구의 부루마블 두 개는 기본판과 같은 이름입니다', () => {
  const p = lists.found.get('marble').find(p => p.line === '부루마블');
  assert.deepEqual([p.area,p.count,p.how], ['seoul-gwanak',2,'same']);
  assert.equal(cases(answers({family:[reply('부루마블')]})).names[0].how, 'same');
});

test('모빌이 포함된 대구 세트는 세고 익산의 거치대만 있는 줄은 뺍니다', () => {
  const rows = lists.found.get('mobile');
  assert.equal(rows.find(p => p.area === 'daegu-dong' && p.line.includes('모빌홀더1개'))?.count, 2);
  assert.ok(!rows.some(p => p.area === 'iksan' && /모빌\s*홀더/.test(p.line)));
});

test('제조사 칸의 타이니러브도 읽되 다른 회사 모빌과 사라진 것은 빼야 합니다', () => {
  const rows = lists.found.get('mobile');
  assert.equal(rows.filter(p => p.area === 'seoul-yongsan').length, 7);
  assert.equal(rows.find(p => p.line === '스드앤그루브모빌')?.count, 2);
  assert.ok(rows.some(p => p.line.startsWith('수더메도우 모빌')));
  assert.ok(!rows.some(p => /하베브릭스|스위트 아일랜드|매지컬나이트/.test(p.line)));
});

test('마이크와 노트북, 모빌 홀더, 다른 게임을 이름 일부만 보고 연결하지 않습니다', () => {
  const names = ['핑크퐁 상어가족 마이크','터치터치 시크릿 노트북','타이니러브 모빌홀더','딩딩링 스피드슬라이딩','부루마블 탐험대','립프로그 100 플레이스북','크롱 치카치카 멜로디 양치놀이'];
  const show = cases(answers({sound:names.map((name,i) => reply(name,'m'+i))}));
  assert.deepEqual(show.names.map(n => n.how), names.map(() => ''));
  assert.equal(show.cases.length, 0);
});

test('영문 이름과 상표 표시는 같은 물건을 다른 판으로 만들지 않습니다', () => {
  const aliases = ['Spot It!', 'Dobble', '도블™', 'Catan', '류미큐브'];
  const show = cases(answers({school:aliases.map((name,i) => reply(name,'m'+i))}));
  assert.deepEqual(show.names.map(n => [n.toy,n.how]), ['dobble','dobble','dobble','catan','rummi'].map(k => [k,'same']));
});

test('공백 없는 긴 설명도 유한한 길이로 잘라 냅니다', () => {
  const r = spawnSync(process.execPath, ['--input-type=module','-e',
    "import {piece} from './src/toy-pages.mjs';console.log(piece('도블'+'가'.repeat(80),['도블']))"],
    {timeout:3000,encoding:'utf8',windowsHide:true});
  assert.equal(r.status, 0, String(r.error));
  assert.match(r.stdout.trim(), /^도블가{1,33}…$/);
});

test('하위 경로에 발행해도 선반과 널의 배경이 같은 누리집에 있습니다', async () => {
  const css = await readFile('site/toy.css','utf8');
  for (const [,url] of css.matchAll(/url\(([^)]*\.webp)\)/g))
    assert.ok(new URL(url, 'https://example.test/sub/toy.css').pathname.startsWith('/sub/img/'), url);
});

test('공구에 답이 하나이고 첫 번째 제품이 없으면 복수 표현과 빈 제목을 쓰지 않습니다', async () => {
  const source = await loadFixture(), row = source.weeks[0].borrowFixture[0];
  row.responses = [{...reply('물건'), entities:[]}];
  const items = borrowCases(borrowQuestions([row], week), await readLoans());
  borrowPages(site, items, (_, html) => {
    assert.doesNotMatch(main(html), /1개 모두|1개 중|1위로 추천한 제품/);
    assert.match(main(html), /챗GPT/);
  });
});

test('괄호 안의 주니어까지 읽어 별도로 있는 주니어 쪽을 엽니다', () => {
  const show = cases(answers({five:[reply('할리갈리',gpt,'할리갈리(주니어)를 추천합니다.')]}));
  assert.deepEqual(show.names.map(n => [n.toy,n.how]), [['hallijr','same']]);
});

test('한 질문에 이름을 남긴 AI가 일곱 곳이어도 수와 널이 같습니다', () => {
  const show = cases(answers({school:Array.from({length:7},(_,i) => reply('도블','ai'+i))}));
  const first = scene(draw(show)('/seoul-gwanak/'));
  assert.equal((first.match(/<li /g) ?? []).length, 7);
  assert.match(first, /AI (일곱 |7)곳이/);
});

test('이름이나 질문에 든 기호가 다른 동네 안내와 링크 속성에 섞이지 않습니다', () => {
  const special = '<봄> & "여름"', show = cases(answers({five:[reply('도블')]}));
  show.cases[0].name = special;
  const pages = new Map();
  toyPages(site, {...data, week, ...show,
    libraries:data.libraries.map(l => ({...l,name:special})),
    near:{...data.near,places:data.near.places.map(p => ({...p, area:special}))},
    looked:show.looked.map(l => ({...l,label:special,read:special}))},
    (path,html) => pages.set(path,html));
  for (const [path,html] of pages) assert.ok(!html.includes('<봄>'), path);
});

test('이름이 없는 답과 목록에 없는 이름을 구분합니다', () => {
  const page = draw(cases(answers({five:[{...reply('답변'),entities:[]}],family:[reply('우주 탐험대')]})));
  assert.doesNotMatch(main(page('/ask/five/')), /0가지를|노란 이름표|밑줄만/);
  assert.match(main(page('/ask/five/')), /이름을 말하지 않았습니다/);
  assert.doesNotMatch(main(page('/ask/family/')), /노란 이름표|밑줄만/);
});

test('지난 기록만 남은 주에도 첫 화면의 알림 자리가 남습니다', () => {
  const page = draw(cases(answers({family:[reply('없는 제품')]})));
  assert.ok(page('/').includes('class="shelf room"'));
});

test('장난감이 다른 질문으로 옮겨도 추천한 적 없는 옛 질문과 연결하지 않습니다', () => {
  const show = cases(answers({family:[reply('도블')]}),answers({school:[reply('도블')]},past));
  const html = draw(show)('/dobble/');
  assert.ok(html.includes('q/'+toyQuestions.family));
  assert.ok(!html.includes('q/'+toyQuestions.school));
  assert.ok(!show.cases[0].fresh);
});

test('첫 장면은 실제 추천과 같은 판이 있는 쪽을 우선합니다', () => {
  const show = cases(answers({family:[reply('할리갈리'), reply('할리갈리',gemini),reply('치킨차차','anthropic/claude-test')]}));
  const page = draw(show);
  assert.ok(scene(page('/muan/')).includes('class="card" href="/chicken/muan/"'));
  assert.match(scene(page('/uljin/')), /할리갈리/);
});

test('동네에 다른 판만 있을 때 첫 문장에서 같은 판을 빌려준다고 하지 않습니다', () => {
  const html = draw(cases(answers({family:[reply('할리갈리')]})))('/muan/');
  assert.match(scene(html), /다른 판/);
  assert.doesNotMatch(scene(html), /무안군<\/a>에서 빌려줍니다/);
});

test('같은 AI가 서로 다른 질문에서 다른 판을 말하면 첫 장면과 널은 같은 판에만 붙습니다', () => {
  const show = cases(answers({school:[reply('루미큐브 클래식')],family:[reply('루미큐브 주니어')]}));
  const first = scene(draw(show)('/seoul/'));
  assert.ok(first.includes('/ask/school/'));
  assert.ok(!first.includes('/ask/family/'));
});

test('장난감 표에서 같은 지점의 여러 목록 줄에 적힌 대여 횟수를 더합니다', () => {
  const x = lists.found.get('table').filter(p => p.area === 'seoul-yongsan');
  assert.deepEqual(x.map(p => p.loans), [420,16]);
  assert.ok(x.every(p => p.loans > 0));
  const html = draw(cases(answers({sound:[reply('코니스 에듀테이블')]})))('/table/seoul-yongsan/');
  assert.ok(html.includes(x.reduce((sum,p) => sum+p.loans,0).toLocaleString('ko-KR')+'번'));
});

test('한글 받침에 따라 장난감과 AI 이름의 조사를 맞춥니다', () => {
  const page = draw(cases(answers({school:[reply('루미큐브 클래식','serpapi/naver-ai-overview')]})));
  assert.match(main(page('/rummi/seoul/')), /루미큐브 클래식<\/a>을 사기 전에/);
  assert.match(page('/rummi/seoul/'), /루미큐브 클래식은 서울시/);
  assert.match(scene(page('/')), /네이버 AI 브리핑이/);
});

test('AI도 목록과 같이 모빌과 홀더가 함께 든 이름을 알아봅니다', () => {
  const show = cases(answers({sound:[reply('타이니러브 한글판 모빌&홀더'),reply('타이니러브 한글판 테일즈모빌+홀더(1)',gemini)]}));
  assert.deepEqual(show.names.map(n => [n.toy,n.how]), [['mobile','same'],['mobile','same']]);
});

test('주별 시험 자료에서 빠진 질문을 채울 때 이전 폴더의 날짜를 쓰고 다시 추천으로 세지 않습니다', async () => {
  const source = await loadFixture();
  source.weeks = [{week,results:results({school:[reply('도블')]}).filter(r=>r.question.slug!==toyQuestions.five)},
    {week:past,results:results({five:[reply('할리갈리')]})}];
  const show = cases(...plan(source).toys), toy = show.cases.find(x => x.key === 'halli');
  assert.deepEqual([show.asked[1].week,toy.week,toy.old,toy.fresh], [past,past,true,false]);
});

test('첫 번째 추천이 목록 밖이어도 다음 추천의 차례와 질문을 유지합니다', () => {
  const one = reply('우주 탐험대',gpt,'우주 탐험대와 도블을 권합니다.');
  one.entities.push({name:'도블',rank:2});
  const page = draw(cases(answers({five:[one]})));
  assert.match(scene(page('/seoul-gwanak/')), /두 번째로 추천했습니다/);
  assert.match(main(page('/ask/five/')), /우주 탐험대.*class="same".*도블/);
});

test('장난감이 하나도 없을 때 빌려준다는 공유 문구가 없습니다', () => {
  const page = draw(cases(answers({school:[reply('없는 물건')]})));
  for (const path of ['/','/seoul/','/ask/school/','/ask/five/','/how/'])
    assert.doesNotMatch(page(path).match(/property="og:image:alt" content="([^"]+)/)[1],/빌려요/);
});

test('굵게 쓴 번호 목록의 기호는 인용에 남지 않고, 소수로 시작하는 줄은 그대로 둔다', () => {
  const said = (text, word) => saidAbout(text, l => l.includes(word));
  assert.equal(said('추천입니다.\n\n**4. 고래야 놀자! 사운드북 (휴대용)**\n- 손바닥 크기라 들고 다니기 좋습니다.', '고래야'), '고래야 놀자! 사운드북 (휴대용) 손바닥 크기라 들고 다니기 좋습니다.');
  assert.equal(said('- **2) 도블**: 같은 그림을 먼저 찾는 게임이라 누구나 바로 합니다.', '도블'), '도블: 같은 그림을 먼저 찾는 게임이라 누구나 바로 합니다.');
  assert.equal(said('1. 젠가는 블록을 하나씩 빼서 위에 쌓는 게임이라 설명이 짧습니다.', '젠가'), '젠가는 블록을 하나씩 빼서 위에 쌓는 게임이라 설명이 짧습니다.');
  assert.equal(said('1.5세 아기에게는 튤립 사운드북이 가볍고 소리가 커서 쓰기 좋습니다.', '튤립'), '1.5세 아기에게는 튤립 사운드북이 가볍고 소리가 커서 쓰기 좋습니다.');
});

test('느낌표가 든 이름에서 인용을 끊지 않는다', () => {
  const line = '고래야 놀자! 사운드북 (휴대용) 손바닥 크기의 휴대하기 좋은 사이즈라 외출할 때 들고 다니기 좋다는 점이 특징입니다.';
  for (const names of [['고래야 놀자! 사운드북', '고래야 놀자 사운드북'], ['고래야 놀자!']]) assert.match(piece(line, names), /^….{12,}특징입니다\.$/);
  assert.equal(piece('가족 모두에게 권하는 게임은 도블. 규칙이 짧아서 처음 하는 사람도 금세 익히고 함께 웃게 됩니다.', ['도블']), '가족 모두에게 권하는 게임은 도블.');
});

test('찾은 방법의 첫 문단에 출처가 있고, 진열장의 한 줄에 놓을 수가 적힌다', () => {
  const html = draw(cases(answers({school:[reply('도블'),reply('젠가',gemini)]})))('/how/');
  assert.match(html.match(/<p class="lead">.*?<\/p>/s)[0], /출처: GenRank\.com<\/a>/);
  assert.match(html, /<ul class="names same" style="--c:[1-9]\d?">/);
});

test('영상이 있을 때만 영상 쪽을 만들고 찍은 주를 따로 적습니다', () => {
  const show = cases(answers({school:[reply('도블')]}));
  assert.equal(draw(show)('/film/'), undefined);
  assert.doesNotMatch(draw(show)('/'), /\/film\//);
  const page = draw({...show, film:{week:past, scenes:[['0초', '질문 <하나>', '/ask/school/']]}});
  assert.match(page('/'), /<a href="\/film\/">1분 영상으로 보기<\/a>/);
  assert.match(main(page('/film/')), /2026년 12월 27일의 답으로 찍었습니다.*<video class="film" src="\/film\/borrow\.mp4" poster="\/film\/first\.webp"[^>]* controls.*<a href="\/ask\/school\/">질문 &lt;하나&gt;<\/a><small>0초<\/small>/s);
});

test('대여 횟수는 다섯 번마다 바를 정 자 하나로 적고 남은 획까지 맞습니다', () => {
  for (const [n, whole, rest] of [[1, 0, 1], [5, 1, 0], [57, 11, 2], [230, 46, 0]]) {
    const html = tally(n), marks = html.match(/<i class="v[0-3]( s\d)?"><\/i>/g);
    assert.equal(marks.filter(m => !/ s\d/.test(m)).length, whole);
    assert.deepEqual(marks.filter(m => / s\d/.test(m)).map(m => +/ s(\d)/.exec(m)[1]), rest ? [rest] : []);
  }
});

test('돌려 쓴 횟수는 용산구 목록의 줄을 그대로 더한 값이고, 그 목록의 날짜를 적습니다', async () => {
  const show = cases(answers({school:[reply('루핑루이'), reply('치킨차차', gemini)], five:[reply('징고')]})), { rows, lent, loans } = turns(show.cases);
  const raw = csvRows(await readFile('loans/toys/15138611.csv', 'utf8'));
  const sum = name => raw.filter(r => r.상품명.replace(/\s/g,'') === name && Number(r.대여횟수) > 0).map(r => Number(r.대여횟수));
  const want = { 루핑루이:sum('루핑루이'), 치킨차차:sum('치킨차차딜럭스'), 징고:sum('보드게임징고') };
  assert.deepEqual(Object.fromEntries(rows.map(r => [r.x.name, [r.lent, r.loans]])), Object.fromEntries(Object.entries(want).map(([k, l]) => [k, [l.length, l.reduce((a, b) => a + b, 0)]])));
  assert.equal(loans, Object.values(want).flat().reduce((a, b) => a + b, 0));
  const html = main(draw(show)('/'));
  assert.ok(html.includes(`장난감 ${lent}개를</span> <span class="keep"><b>${loans}번</b> 빌려 갔습니다`));
  assert.match(html, /2025년 12월 23일에 나온 <a[^>]*data\/15138611\//);
  // 횟수를 공개한 동네의 장난감이 답에 없으면 이 자리를 비웁니다.
  assert.doesNotMatch(main(draw(cases(answers({school:[reply('도블')]})))('/')), /빌려 갔습니다/);
});
