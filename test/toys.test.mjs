import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build, loadFixture } from '../src/build.mjs';
import { esc } from '../src/html.mjs';
import { areas, ownName, plain, readToyLists, sameName, toyAnswers, toyCases, toyQuestions, toys } from '../src/toys.mjs';
import { blocks, headline, openDays, piece, tableOf, toyPages } from '../src/toy-pages.mjs';

const toy = key => toys.find(t => t.key === key);
const libraries = JSON.parse(await readFile('loans/libraries.json','utf8')), fact = JSON.parse(await readFile('loans/fact.json','utf8')), near = JSON.parse(await readFile('loans/near.json','utf8'));
const lists = await readToyLists();
const answer = (slug, week, names) => ({ week_start:week, question:{slug,text:'질문 '+slug},
  responses:[{model_id:'openai/gpt-6-luna',status:'ok',response_text:names.join('\n'),entities:names.map((name,i)=>({name,rank:i+1}))}] });
const week = (day, games, sounds = ['튤립 사운드북']) => toyAnswers(Object.values(toyQuestions).map(slug => answer(slug, day, slug === toyQuestions.sound ? sounds : games)), day);
const draw = cases => { const pages = new Map(); toyPages({url:'https://example.test',version:'x',csp:'',cards:new Map()}, {...cases,libraries,fact,near,week:cases.week ?? '2027-01-03'}, (p,h)=>pages.set(p,h)); return pages; };

test('빈칸, 괄호, 「보드게임」만 다르면 같은 이름이고, 판이 다르거나 이름이 이어지면 같다고 하지 않습니다', () => {
  for (const [key, name, how] of [['halli','할리갈리(한글판)','same'],['halli','[보드게임] 할리 갈리','same'],['halli','할리갈리 주니어',''],['halli','할리갈리 컵스',''],
    ['chicken','치킨차차 딜럭스','edition'],['rush','러시아워','edition'],['splendor','스플렌더','same'],['splendor','스플렌더 마블',''],
    ['tulip','튤립사운드북 영어동요','same'],['leap','립프로그 100 플레이스북',''],['marble','부루마블 탐험대','']])
    assert.equal(sameName(toy(key), name), how, name);
  assert.equal(plain('할리 갈리 (한글판) 6세 이상'), '할리갈리');
  // 이름이 괄호 안에만 있거나 표기가 다른 목록도 놓치지 않습니다. 리틀램의 「동물농장 사운드북」은 어스본의 책이 아닙니다.
  for (const [key, name, how] of [['rummi','보드게임(루미큐브)','same'],['davinci','보드게임(다비치코드)','same'],['bunny','코리아보드게임즈 퍼니바니','same'],
    ['usborne','동물농장 사운드북','same'],['usborne','리틀램 동물농장 사운드북',''],['dingding','보드게임 딩딩링 스피드 고리끼우기','edition'],['dingding','딩딩링 스피드슬라이딩','']])
    assert.equal(sameName(toy(key), name), how, name);
  assert.ok(ownName(toy('dobble'), '스팟 잇!'));
  assert.ok(!ownName(toy('splendor'), '스플렌더 주니어'));
});

test('공개 목록 열두 개를 모두 읽고, 표가 걸린 줄은 그 동네 원본에 실제로 있습니다', async () => {
  assert.equal(lists.totals.length, 12);
  assert.deepEqual(new Set([...lists.totals, ...lists.looked].map(l => l.area)), new Set(areas.map(a => a.slug)));
  assert.equal(lists.totals.reduce((n, l) => n + l.rows, 0), 18948);
  const raw = new Map();
  for (const l of lists.totals) raw.set(l.src, await readFile(new URL(`../loans/toys/${l.dir ? l.dir+'/' : ''}${l.src}.csv`, import.meta.url), 'utf8'));
  let seen = 0;
  for (const [key, places] of lists.found) for (const p of places.filter(p => p.src)) {
    assert.ok(raw.get(p.src).includes(p.line.replaceAll('"','""')), key+' '+p.line);
    assert.ok(['same','edition'].includes(p.how) && p.count > 0);
    seen++;
  }
  assert.ok(seen > 80);
  // 용산의 두 목록에 같은 물건이 있어도 수를 두 번 더하지 않습니다.
  for (const [key, places] of lists.found) {
    const names = places.filter(p => p.area === 'seoul-yongsan').map(p => p.line.replace(/\s/g,''));
    assert.equal(new Set(names).size, names.length, key);
  }
  // 먼저 나온 목록에서는 빌려 간 횟수와 산 값만 가져옵니다.
  const cups = lists.found.get('hallicups').find(p => p.area === 'seoul-yongsan');
  assert.deepEqual([cups.src, cups.count, cups.loans, cups.price], [3077909, 1, 230, '22,500원']);
});

test('누리집에서 찾은 장난감에는 그 물건의 공식 주소가 있고, 표에서 지금 빌릴 수 있는지 볼 수 있습니다', () => {
  const [seoul] = lists.looked, places = [...lists.found].flatMap(([key, l]) => l.filter(p => p.area === 'seoul').map(p => [key, p]));
  assert.equal(new Set(places.map(([key]) => key)).size, 20);
  for (const [key, p] of places) {
    assert.match(p.one, /^https:\/\/seoultoy\.or\.kr\/renew\/search\/toy_view\.php\?prd_id=[A-Z]\d+$/, key);
    assert.match(p.find, /^https:\/\/seoultoy\.or\.kr\/renew\/search\/(toy|book)\.php\?searchString=%[\dA-F%]+$/, key);
    assert.equal(p.date, seoul.date);
  }
  const show = toyCases([week('2027-01-03', ['할리갈리 주니어','할리갈리','Blokus','루미큐브 클래식'], ['예쁜 아기 동요','베베핀 사운드북'])], lists), pages = draw(show);
  for (const n of ['Blokus','루미큐브 클래식','예쁜 아기 동요','베베핀 사운드북']) assert.equal(show.names.find(x => x.name === n).how, 'same', n);
  const page = pages.get('/hallijr/seoul/');
  assert.match(page, /<h2>서울장난감도서관<\/h2>[^]*toy_view\.php\?prd_id=A02332"[^>]*>할리갈리주니어보드게임[^]*<dt>받는 곳<\/dt>[^]*지금 빌릴 수 있는지 보기[^]*2027년 1월 1일에 도서관 누리집에서 찾음/);
  assert.match(pages.get('/tulip/seoul/'), /그 밖에 5가지<\/span><\/dd>/);
  // 구의 목록에 없어도 서울장난감도서관에 있으면 그 길을 알립니다. 거기에도 없는 것은 있다고 하지 않습니다.
  assert.match(pages.get('/hallijr/'), /id="seoul-guro"><p><b>[^<]+<\/b> <a href="\/hallijr\/seoul\/">서울장난감도서관에는 있습니다\.<\/a>/);
  assert.match(pages.get('/hallijr/'), /id="iksan"><p><b>[^<]+<\/b> (?!<a href="\/hallijr\/seoul)/);
  assert.doesNotMatch(pages.get('/halli/'), /서울장난감도서관에는 있습니다/);
});

// 만들지 않은 작업자가 화면의 문장을 원본과 맞춰 보고 찾아낸 잘못입니다(2027년 1월 1일).
test('목록의 회사 칸을 읽고, 모빌을 거는 대와 지금 누리집에 없는 것은 넣지 않습니다', () => {
  for (const [key, name, how] of [['mobile','타이니러브 모빌 홀더(거치대)',''],['mobile','타이니러브 한글판 테일즈모빌+홀더(1)','same'],['jenga','원목젠가','edition'],['jenga','탑탑젠가',''],['jenga','수놀이스탠드(아이젠가)','']])
    assert.equal(sameName(toy(key), name), how, name);
  const at = (key, area) => lists.found.get(key).filter(p => p.area === area).map(p => p.line+' '+p.how);
  assert.deepEqual(at('table', 'seoul-yongsan'), ['에듀테이블 same', '에듀테이블 워커 edition']);
  assert.deepEqual(at('table', 'seoul-guro').slice(0, 1), ['에듀테이블( 11 ) same']);
  assert.deepEqual(at('table', 'seoul-seongbuk'), []);
  assert.deepEqual(at('table', 'muan'), [], '회사가 적히지 않은 에듀테이블은 코니스의 것이라고 하지 않습니다');
  assert.doesNotMatch(at('mobile', 'iksan').join(), /스위트|네이쳐팔스|매지컬/);
  const pages = draw(toyCases([week('2027-01-03', ['젠가','루핑루이'])], lists));
  assert.match(pages.get('/seoul-gwanak/'), /<b>젠가<\/b> <small>다른 판이 있음<\/small>/);
  for (const [path, word] of [['/louie/iksan/','루핑 루이 보드게임'],['/jenga/gwangju-seo/','젠가']])
    assert.ok(pages.get(path).match(/href="([^"]+)"[^>]*>지금 빌릴 수 있는지 보기/)[1].endsWith('='+encodeURIComponent(word)), path);
});

test('다른 판이나 남의 랭킹을 말한 답을 그 물건의 추천이라고 하지 않습니다', () => {
  const says = (slug, text, names) => ({ ...answer(slug, '2027-01-03', names), responses:[{ model_id:'openai/gpt-6-luna', status:'ok', response_text:text, entities:names.map((name, i) => ({ name, rank:i+1 })) }] });
  const all = toyAnswers([says(toyQuestions.school, '스플렌더 주니어: 보석을 모으고 전략을 세우는 재미가 있어 저학년도 즐깁니다.', ['스플렌더']), says(toyQuestions.five, '할리갈리 컵스도 있습니다.\n할리갈리: 종을 먼저 치는 규칙이라 다섯 살도 금방 배웁니다.', ['할리갈리']),
    says(toyQuestions.family, '도블', ['도블']), says(toyQuestions.sound, '맘맘 랭킹에서는 1등 타이니러브 모빌, 2등 코니스 에듀테이블, 3등 튤립사운드북으로 정리되어 있습니다.\n튤립 사운드북을 추천합니다. 노래가 짧아 돌 전후의 아기가 좋아합니다.', ['튤립 사운드북', '타이니 러브 모빌'])], '2027-01-03');
  assert.deepEqual(all.said.get('splendor').map(s => [s.own, s.name]), [[false, '스플렌더 주니어']]);
  assert.match(all.said.get('halli')[0].line, /^할리갈리: 종을/);
  const show = toyCases([all], lists), pages = draw(show);
  assert.deepEqual(show.cases.filter(x => x.quoted).map(x => x.key), ['mobile']);
  assert.match(pages.get('/mobile/'), /답에서 두 번째로 말했습니다[^]*<h2>챗GPT가 다른 곳의 랭킹을 옮겨 말했습니다<\/h2>/);
  assert.doesNotMatch(pages.get('/mobile/'), /(두 번째로|챗GPT가|곳이) 추천/);
});

test('같은 판이 있는 곳의 표가 앞에 오고, 다른 판만 있는 동네는 목록에서도 알려 줍니다', () => {
  const pages = draw(toyCases([week('2027-01-03', ['할리갈리'])], lists));
  assert.match(pages.get('/halli/gwangju-seo/').match(/class="ticket">[\s\S]*?<h2>([^<]+)/)[1], /화정4동/);
  const row = town => pages.get('/halli/').match(new RegExp(`/halli/${town}/"><b>[^<]+</b><span>(.*?)</span>`))[1];
  assert.match(row('muan'), /익스트림 <em>다른 판<\/em>/);
  assert.doesNotMatch(row('uljin'), /다른 판/);
});

test('장난감을 물은 답에 빌린다는 말이 있으면, 빌려 보라는 말이 없었다고 적지 않습니다', () => {
  const games = ['할리갈리'], none = /빌려 보라는 말은 없었습니다|빌려 보라고 한 AI는 하나도/;
  assert.match(draw(toyCases([week('2027-01-03', games)], lists)).get('/'), none);
  const now = week('2027-01-03', games);
  assert.deepEqual(now.asked.map(q => q.lends), [[], [], [], []]);
  const told = toyAnswers(Object.values(toyQuestions).map(slug => answer(slug, '2027-01-03', slug === toyQuestions.sound ? ['튤립 사운드북'] : ['할리갈리', '사기 전에 장난감도서관에서 빌려 보세요'])), '2027-01-03');
  const pages = draw(toyCases([told], lists));
  for (const path of ['/uljin/', '/halli/', '/halli/muan/']) assert.doesNotMatch(pages.get(path), none, path);
  assert.match(pages.get('/tulip/'), none, '그 질문의 답에는 빌린다는 말이 없습니다');
});

// 만들지 않은 작업자가 공개 목록을 따로 읽고 정한 판정입니다(2027년 1월 1일). 같은 이름, 다른 판, 찾지 못함으로 갈렸습니다.
// looked에 든 것은 그 뒤에 서울장난감도서관의 누리집에서 같은 물건을 찾아 판정이 바뀐 이름입니다.
test('AI가 말한 이름의 판정이 따로 읽고 정한 것과 같습니다', () => {
  const judge = {
    same:['할리갈리 딜럭스','루미큐브','퍼니 버니','행복한바오밥 코잉스','Zingo!','스팟 잇!','상어가족(아기상어)','자동차 동요','오감 놀이 동요 (노란 튤립)','아기 똑똑 동요 (주황 튤립)','어스본 동물농장 사운드북','어스본 코리아 - 사운드북 시리즈','훈민출판사 터치터치','시끌벅적 정글 사운드북'],
    looked:['류미큐브 클래식','예쁜 아기 동요','고래야 놀자! 사운드북'],
    edition:['스플렌더 주니어','부루마블 클래식','Dobble Kids','Halli Galli Cups','스피디컵스','딩딩링 스피드 반지','모두의 마블 메가 디럭스','코랄이 세트','하늘이 4종 세트','블루래빗 사운드북','우리 아기 오감발달 사운드북'],
    '':['우봉고','푸시푸시','도토리산','블루래빗 아기 사운드북 2종 세트','요미몬 사운드북'],
  };
  const { names } = toyCases([week('2027-01-03', Object.values(judge).flat())], lists);
  for (const [how, list] of Object.entries(judge)) for (const name of list) assert.equal(names.find(n => n.set === 'game' && n.name === name).how, how === 'looked' ? 'same' : how, name);
  const lists11 = { ...lists, found:new Map([...lists.found].map(([key, l]) => [key, l.filter(p => p.src)])) };
  const before = toyCases([week('2027-01-03', judge.looked)], lists11).names.filter(n => n.set === 'game');
  for (const n of before) assert.notEqual(n.how, 'same', n.name);
});

test('빌리는 조건이 동네마다 있고, 목록의 지점 이름과 하나씩 맞습니다', () => {
  const branches = new Set([...lists.found.values()].flat().map(p => p.area+'|'+p.at));
  const known = libraries.map(l => l.area+'|'+l.at);
  assert.equal(new Set(known).size, known.length);
  for (const b of branches) assert.ok(known.includes(b), b+'의 조건이 없습니다');
  for (const l of libraries) {
    assert.ok(l.name && /^https?:\/\//.test(l.rule) && /^\d{4}-\d\d-\d\d$/.test(l.seen), l.name);
    if (l.tel) assert.match(l.tel, /^0\d{1,2}-\d{3,4}-\d{4}$/);
    assert.ok(l.tel || l.addr, l.name+'에 연락할 길이 없습니다');
    assert.ok(l.who && l.short && l.kid && l.fee && l.limit, l.name+'의 조건이 비었습니다');
  }
  // 대여 상태가 나오는 화면이 있으면 그리로 보냅니다. 이름을 넣은 주소를 만들 수 없는 곳은 지금 상태를 바로 보인다고 하지 않습니다.
  assert.deepEqual(libraries.filter(l => !l.live && !l.search && l.area !== 'seoul').map(l => l.area), ['jinan']);
  const pages = draw(toyCases([week('2027-01-03', ['할리갈리', '젠가', '루핑루이', '부루마블'], ['핑크퐁 사운드북'])], lists));
  assert.match(pages.get('/halli/seoul-yongsan/'), /href="https:\/\/yongsan-toy[^"]+"[^>]*>도서관 누리집에서 찾아보기<[^]*?<p class="hint">누리집에서 이름을 찾으면 장난감마다 대여 상태가 나옵니다<\/p><a class="tel"/);
  assert.match(pages.get('/louie/iksan/'), />지금 빌릴 수 있는지 보기<[^]*?<p class="hint">누리집의 대여 상태는 그날 문을 닫은 뒤에 바뀝니다/);
  assert.match(pages.get('/pinkfong/seoul-seongbuk/'), /한 번 더 누르면 남은 수가 나옵니다<\/p>/);
  assert.match([...pages].find(([path]) => path.endsWith('/jinan/') && path !== '/jinan/')[1], /class="call" href="tel:063-432-3400"/);
});

test('추천한 이름이 다른 판뿐이면 다른 판이라고 밝히고, 이름마다 센 결과를 모두 보입니다', () => {
  const show = toyCases([week('2027-01-03', ['루미큐브 주니어','치킨차차','할리갈리','없는 게임 하나'])], lists);
  assert.deepEqual(show.cases.map(c => c.key).sort(), ['chicken','halli','rummi','tulip']);
  const pages = draw(show);
  // 치킨차차는 무안에 같은 이름으로 있고 용산에는 딜럭스만 있습니다.
  assert.match(pages.get('/chicken/seoul-yongsan/'), /치킨차차 딜럭스[^]*AI가 말한 것과 판이 다를 수 있습니다/);
  assert.doesNotMatch(pages.get('/chicken/muan/'), /판이 다를 수 있습니다/);
  assert.match(pages.get('/rummi/iksan/'), /루미큐브 더블 엑스엘[^]*AI가 말한 것과 판이 다를 수 있습니다/);
  assert.doesNotMatch(pages.get('/halli/seoul-gwanak/'), /판이 다를 수 있습니다/);
  const how = pages.get('/how/');
  assert.match(how, /<h2 class="group"><b>1가지<\/b> 목록에서 찾지 못했습니다<\/h2>\n<ul class="names none"><li><span>없는 게임 하나<\/span><\/li><\/ul>/);
  assert.match(how, /<ul class="names edition"><li><a href="\/rummi\/">루미큐브 주니어<\/a><\/li><\/ul>/);
  assert.match(how, /<th>보드게임<\/th><td>4<\/td><td><b>2<\/b><\/td><td>1<\/td><td>1<\/td>/);
});

test('동네에 없는 물건을 고르면 못 찾았다고 말하고 같은 질문의 다른 추천을 보입니다', () => {
  const show = toyCases([week('2027-01-03', ['할리갈리','루핑루이'])], lists), pages = draw(show);
  const gone = areas.filter(a => !show.cases.find(c => c.key === 'louie').towns.includes(a));
  assert.ok(gone.some(a => a.slug === 'muan'));
  const page = pages.get('/louie/');
  for (const a of gone) assert.ok(page.includes(`<div class="miss" id="${a.slug}"><p><b>${a.name} 목록에서 루핑루이를 찾지 못했습니다.</b>`), a.name);
  assert.match(page, /id="muan">[^]*?다른 1가지가 무안군에 있습니다[^]*?href="\/halli\/muan\/"/);
  assert.match(pages.get('/muan/'), /<li class="off[^"]*"[^>]*><a href="\/louie\/#muan">/);
  for (const a of gone) assert.ok(!pages.has(`/louie/${a.slug}/`));
});

test('추천이 하나도 없는 동네도 쪽이 남고, 없는 물건을 있다고 하지 않습니다', () => {
  const pages = draw(toyCases([week('2027-01-03', ['달무티'], ['없는 책'])], lists));
  assert.equal([...pages.keys()].filter(p => areas.some(a => p === `/${a.slug}/`)).length, areas.length);
  assert.match(pages.get('/seoul-guro/'), /서울 구로구<\/a>에서는 찾지 못했습니다<\/span><\/h2>/);
  assert.match(pages.get('/seoul-guro/'), /<b>0가지<\/b>가 서울 구로구에 있습니다/);
  assert.doesNotMatch(pages.get('/seoul-guro/'), /class="on|class="card"/);
});

test('새 주에 빠진 물건은 마지막으로 추천된 날을 적어 주소를 지키고, 새로 들어온 물건을 알립니다', () => {
  const now = week('2027-01-03', ['할리갈리','꼬치의 달인']), before = week('2026-12-27', ['할리갈리','루핑루이']);
  const show = toyCases([now, before], lists), by = Object.fromEntries(show.cases.map(c => [c.key, c]));
  assert.deepEqual([by.louie.old, by.louie.week, by.halli.old, by.halli.fresh, by.skewer.fresh], [true, '2026-12-27', false, false, true]);
  assert.equal(show.cases.at(-1).key, 'louie', '지난 추천은 뒤에 놓습니다');
  const pages = draw(show);
  assert.match(pages.get('/louie/seoul-gwanak/'), /2026년 12월 27일에 [^<]*추천했습니다/);
  assert.match(pages.get('/seoul-gwanak/'), /루핑루이<\/b> <small>12월 27일에 추천/);
  assert.match(pages.get('/seoul-gwanak/'), /꼬치의 달인<\/b> <small>이번 주에 새로 추천/);
  assert.match(pages.get('/halli/'), /챗GPT가 추천했습니다/);
  assert.equal(show.names.filter(n => n.set === 'game').length, 2, '지난주에만 나온 이름은 이번 주 셈에 넣지 않습니다');
});

test('직접 읽어 센 사실은 센 날과 함께만 적습니다', () => {
  for (const page of [draw(toyCases([week('2027-02-07', ['할리갈리'])], lists)).get('/')]) {
    assert.equal(fact.said.length, 14);
    assert.match(page, /1,200개 가운데 14개였습니다<\/h2>/);
    assert.match(page, /<p>2026년 12월 27일, GenRank의 제품 질문 1,346개 가운데 앞의 200개에 여섯 AI가 한 답입니다/);
    // 그림의 표 하나가 답 하나다. 노란 표와 초록 표의 수가 글의 수와 같고, 서로 겹치지 않는다
    const spots = kind => [...page.matchAll(new RegExp(`<path class="${kind}" transform="([^"]+)"`, 'g'))].map(m => m[1]);
    assert.equal(new Set(spots('yes')).size, 14);
    assert.equal(new Set(spots('toy')).size, 24);
    assert.equal(new Set([...spots('yes'), ...spots('toy')]).size, 38, '장난감을 물은 답에는 빌려 보라는 말이 없었습니다');
    assert.ok([...fact.toys, ...fact.said.map(s => s.at)].every(i => i >= 0 && i < fact.answers));
    assert.doesNotMatch(page, /이번 주 여섯/);
  }
});

const planks = html => [...html.matchAll(/<li class="([a-z]+)"><a href="([^"]+)"[^>]*><b>[^<]+<\/b> (?:<q>([^<]+)<\/q>|<span>[^<]+<\/span>)<\/a><\/li>/g)].map(([, ai, href, quote]) => ({ ai, href, quote }));

test('첫 장면은 한 질문의 답에서 가장 많은 AI가 추천한 것이고, 취학 전 아이에게만 빌려주는 동네에서는 초등학생을 물은 답을 내세우지 않습니다', () => {
  const ais = Object.keys(blocks), asked = ['school','family'].map(key => ({ key }));
  const toy = (key, ...told) => ({ key, asked, by:ais, said:told.flatMap(([q, n, own = true]) => ais.slice(0, n).map(ai => ({ ai, q, own }))) });
  const a = toy('a', ['school', 5], ['family', 2]), b = toy('b', ['school', 1], ['family', 3], ['family', 6, false]), c = toy('c', ['school', 2]);
  const best = (list, kid) => { const { x, q, many } = headline(list, [{ kid }]); return [x.key, q.key, many]; };
  assert.deepEqual(best([a, b], 'school'), ['a', 'school', 5]);
  assert.deepEqual(best([a, b], 'pre'), ['b', 'family', 3], '여러 질문의 답을 합치거나 다른 판을 말한 AI를 세지 않습니다');
  assert.deepEqual(best([c], 'pre'), ['c', 'school', 2], '그것밖에 없으면 그대로 보여 줍니다');
});

test('목록이 없는 동네에는 전화번호를 모두 싣고, 이미 선반이 있는 동네나 장난감을 빌려주지 않는 곳은 넣지 않습니다', () => {
  const pages = draw(toyCases([week('2027-01-03', ['할리갈리'])], lists)), html = pages.get('/else/');
  assert.equal(new Set(Object.values(near.towns)).size, new Set(near.places.map(p => p.area)).size, '동네마다 주소가 하나씩 있습니다');
  assert.ok(near.places.length > 50);
  for (const p of near.places) {
    assert.match(p.tel, /^0\d{1,2}-\d{3,4}-\d{4}$/, p.name);
    assert.ok(html.includes(`<a href="tel:${p.tel}" aria-label="${esc(p.name)} ${p.tel}">${p.tel}</a>`), p.name);
    const own = pages.get(`/else/${near.towns[p.area]}/`);
    assert.ok(own.includes(`<a href="tel:${p.tel}" aria-label="${esc(p.name)} ${p.tel}">${p.tel}</a>`) && own.includes(p.area), p.area);
    assert.ok(!areas.some(a => a.name.replace('서울 ', '') === p.area.split(' ').at(-1)), p.area);
    assert.doesNotMatch(p.name, /출산|공사/);
    assert.equal(html.split(p.find ? esc(p.find) : 'https://www.data.go.kr/data/'+p.src+'/').length > (p.find ? 2 : 1), true, p.name);
  }
  assert.equal(fact.asked.length*6, fact.answers);
  for (const s of fact.said) assert.equal(fact.asked[Math.floor(s.at/6)][0], s.slug, '노란 표의 자리와 질문');
});

test('여는 시간에서 문을 여는 요일을 뽑습니다', () => {
  for (const [time, days] of [['화~토 9:30~17:30, 12시부터 1시까지 쉼', '23456'], ['평일 9:00~18:00, 12시부터 2시까지 쉼', '12345'],
    ['화~금 9:00~21:00, 토요일과 일요일 9:00~17:00', '023456'], ['월~토 10:00~17:00', '123456'], [undefined, '']]) assert.equal(openDays(time), days);
});

test('널에 새길 말은 이름표를 지난 자리부터 문장이나 낱말의 끝까지 자릅니다', () => {
  for (const [line, cut, names = ['할리갈리']] of [
    ['할리갈리: 과일 그림을 보고 빠르게 반응하는 게임이에요. 초등학생과 어른이 함께 해도 신나게 즐길 수 있어요.', '과일 그림을 보고 빠르게 반응하는 게임이에요.'],
    ['도블 (보드게임) 핵심 특징: 두 카드에서 똑같은 그림 하나를 남들보다 빠르게 찾아내는 게임입니다.', '두 카드에서 똑같은 그림 하나를 남들보다 빠르게 찾아내는 게임입니다.'],
    ['초등학생과 함께하기에는 상어 아일랜드, 할리갈리, 오델로를 추천해요. 상어 아일랜드와 할리갈리는 쉽습니다. [1, 2, 3]', '초등학생과 함께하기에는 상어 아일랜드, 할리갈리, 오델로를 추천해요.'],
    ['아이와 가족이 함께 즐기기엔 도블, 할리갈리 처럼 규칙이 직관적이면서도 세대 간 실력 차가 크게 벌어지지 않는 보드게임이 가장 무난합니다.', '…세대 간 실력 차가 크게 벌어지지 않는 보드게임이 가장 무난합니다.'],
    ['꼬치의 달인 만 6세 이상, 순발력 및 관찰력 향상 그림을 보고 재료를 빠르게 꼬치에 꿰는 파티 게임', '…순발력 및 관찰력 향상 그림을 보고 재료를 빠르게 꼬치에 꿰는 파티 게임'],
    ['스피디 컵스 (Speed Cups) 특징: 제시된 카드 그림(예: 빨강-노랑-파랑 순서)에 맞춰 컵을 먼저 쌓거나 나열한 뒤 종을 치는 게임.', '…맞춰 컵을 먼저 쌓거나 나열한 뒤 종을 치는 게임.'],
    // 여러 물건을 함께 말한 문장에서는 그 이름이 든 자리를 남깁니다.
    ['아기 연령과 놀이 목적에 따라 가장 인기가 높은 스마트베어 튤립 사운드북 시리즈, 핑크퐁 아기상어 인기 동요 사운드북, 요미몬 사운드북 시리즈 를 추천합니다.', '…가장 인기가 높은 스마트베어 튤립 사운드북 시리즈, 핑크퐁 아기상어 인기…', ['튤립 사운드북']],
    ['스틱스택, 젠가, 러시아워 주니어 등은 커뮤니티에서 5살 아이가 실제로 잘 했다는 후기가 있었어요.', '…커뮤니티에서 5살 아이가 실제로 잘 했다는 후기가 있었어요.', ['러시아워 주니어']],
    ['도블, 할리갈리 / 단순한 규칙, 순발력 / 규칙이 복잡하지 않고 짧게 즐길 수 있어 집중력 유지에 도움을 줍니다.[7]', '규칙이 복잡하지 않고 짧게 즐길 수 있어 집중력 유지에 도움을 줍니다.'],
    ['다빈치 코드 (Da Vinci Code) 추천 연령: 7세 이상', '추천 연령: 7세 이상'],
    ['펭귄 얼음 깨기 (Ice Cool/Don\'t Break the Ice 계열)', '펭귄 얼음 깨기 (Ice Cool/Don\'t Break the Ice 계열)'],
    ['루미큐브: 좋음', '루미큐브: 좋음'],
    // 좋다는 앞말을 빼고 아쉽다는 뒷말만 실으면 뜻이 달라집니다.
    ['펭귄 얼음깨기는 재미있지만, 아이가 이기려고 반칙을 쓰는 경우가 있다는 경험담도 있었어요.', '…재미있지만, 아이가 이기려고 반칙을 쓰는 경우가 있다는 경험담도 있었어요.', ['펭귄 얼음깨기']],
    ['도블, 할리갈리, 우봉고 주니어 단순한 규칙, 순발력 및 관찰력 발달 규칙이 복잡하지 않고 짧게 즐길 수 있어', '…순발력 및 관찰력 발달 규칙이 복잡하지 않고 짧게 즐길 수 있어'],
  ]) assert.equal(piece(line, names), cut);
});

test('불이 켜진 장난감 수가 글의 수와 같고, 장난감을 누르면 그 동네의 쪽이 있습니다', async t => {
  const { mkdtemp, rm } = await import('node:fs/promises'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const data = await mkdtemp(join(tmpdir(),'toys-')); t.after(() => rm(data,{recursive:true,force:true}));
  const { cards } = await import('./cards.mjs');
  const { files } = await build({source:await loadFixture(),data,cards,out:join(data,'dist'),url:'https://example.test',faces:false,log(){}});
  for (const slug of Object.values(toyQuestions)) assert.ok(files.get('/index.html').includes('https://www.genrank.com/ko-kr/q/'+slug), '첫 화면에서 네 질문으로 갑니다');
  let home;
  const libraries = JSON.parse(await readFile('loans/libraries.json','utf8'));
  for (const l of libraries) assert.equal(!!l.short, !!l.who, l.name+'의 짧은 조건');
  // 질문 한 쪽에는 그 질문에 답한 AI마다 널이 하나씩 있고, 노란 이름표의 수가 글의 수와 같습니다.
  for (const key of Object.keys(toyQuestions)) {
    const html = files.get(`/ask/${key}/index.html`), names = new Set([...html.matchAll(/<a class="same" href="\/([a-z]+)\/">(.*?)<\/a>/g)].map(m => m[2]));
    assert.equal(Number(html.match(/<b class="yes">(\d+)가지가<\/b>/)[1]), names.size, key);
    assert.equal([...html.matchAll(/<li class="[a-z]+"><b>[^<]+<\/b> <p>/g)].length, Number(html.match(/AI (\d)곳이 말한/)[1]), key);
  }
  for (const a of areas) {
    const html = files.get(`/${a.slug}/index.html`), on = [...html.matchAll(/<li class="on[^"]*"[^>]*><a href="([^"]+)"/g)];
    assert.equal(Number(html.match(/<h2 class="all">.*?<b>(\d+)가지<\/b>/)[1]), on.length, a.name);
    const all = [...html.matchAll(/<li class="(on|off)" style="[^"]*--b:(\d);--i:(\d+)"><a href="\/([a-z]+)\/.*?<\/li>/gs)].map(([text, light, b, i, key]) => ({ text, light, b:Number(b), i:Number(i), key }));
    assert.equal(all.length, home?.length ?? all.length);
    assert.ok(all.every((x, i) => x.light === (i < on.length ? 'on' : 'off')), a.name+'에 있는 것이 먼저 나옵니다');
    // 자리는 동네를 바꿔도 같고, 첫 줄에서 불이 하나는 켜집니다.
    const place = all.map(x => [x.i, x.key]).sort((p, q) => p[0] - q[0]);
    assert.deepEqual(place.map(p => p[0]), place.map((_, i) => i));
    assert.deepEqual(place, home ??= place, a.name);
    if (on.length) {
      assert.ok(all.some(x => x.light === 'on' && x.i < 8), a.name+'의 첫 줄');
      // 첫 장면의 널은 곁에 적은 한 질문의 답이고, 표를 누르면 그 동네에서 빌리는 방법으로 갑니다.
      const [, scene] = html.match(/<div class="one scene">(.*?)<\/figure><\/div>/s), told = planks(scene), cited = scene.match(/<p class="cite">.*?href="(https:[^"]+)"/s)[1];
      assert.ok(told.length && told.every(p => p.href === cited), a.name);
      assert.ok(told.length === 1 || scene.includes(`AI ${['','','두','세','네','다섯','여섯'][told.length]} 곳이${told.length === 6 ? ' 모두' : ''}</span>`), a.name);
      const lend = scene.match(/<a class="card" href="([^"]+)"/)[1];
      assert.ok(files.has(lend+'index.html') && on.some(([, href]) => href === lend), a.name);
      const lib = libraries.find(l => l.area === a.slug);
      assert.ok(scene.includes(`<small>${lib.short ?? '조건은 전화로 확인'}</small>`), a.name);
    }
    for (const x of all) {
      // 블록의 수는 추천한 AI의 수이고, 어느 탑에서나 같은 차례입니다.
      const stack = [...x.text.matchAll(/<i class="([a-z]+)">/g)].map(m => m[1]);
      assert.equal(stack.length, x.b, x.key);
      assert.deepEqual(stack, Object.values(blocks).reverse().filter(b => stack.includes(b)), x.key);
      const page = files.get(`/${x.key}/index.html`), said = page.match(/<section class="said"><h2>.*?<\/h2>\n<ul>(.*?)<\/ul>/s)[1];
      assert.deepEqual([...said.matchAll(/<li><b>([^<]+)</g)].map(m => blocks[m[1]]).sort(), [...stack].sort(), x.key+'의 블록과 답');
      // 널에 새긴 말은 아래에 그대로 실은 답의 한 토막이고, 글자를 고치지 않습니다.
      assert.deepEqual(planks(page).map(p => p.ai), stack);
      for (const p of planks(page)) assert.ok(said.includes(`href="${p.href}"`), x.key+'의 널에서 가는 질문');
      for (const p of planks(page)) if (p.quote) assert.ok(page.split('<section class="said">')[1].includes(p.quote.replace(/^…|…$/g, '')), p.quote);
    }
    for (const [, href] of on) { assert.ok(href.endsWith(`/${a.slug}/`)); assert.ok(files.has(href+'index.html'), href); }
  }
});

test('장난감마다 그림과 그 높이가 있습니다', async () => {
  const sizes = JSON.parse(await readFile('site/toy-sizes.json','utf8'));
  for (const t of toys) {
    const webp = await readFile(`site/img/toy/${t.key}.webp`);
    assert.ok(webp.length > 5000 && sizes[t.key] >= 100 && sizes[t.key] <= 720, t.key);
  }
  assert.deepEqual(Object.keys(sizes).sort(), toys.map(t => t.key).sort(), '쓰지 않는 그림이 남지 않습니다');
});

test('두 질문에서 같은 수가 추천한 장난감에는 초등학생을 물은 질문을 나중에 잇습니다', () => {
  const show = toyCases([toyAnswers([
    answer(toyQuestions.school, '2027-01-03', ['상어 아일랜드', '텀블링 몽키']),
    answer(toyQuestions.five, '2027-01-03', ['징고']),
    answer(toyQuestions.family, '2027-01-03', ['상어 아일랜드']),
    answer(toyQuestions.sound, '2027-01-03', ['튤립 사운드북']),
  ], '2027-01-03')], lists), names = tableOf({...show, libraries, near, week:'2027-01-03'}), slug = key => names.asks[names.toys[key].ai[1]][0];
  assert.equal(names.toys.shark.ai[0], 1);
  assert.equal(slug('shark'), toyQuestions.family);
  assert.equal(slug('monkey'), toyQuestions.school);
});

test('첫 화면과 동네 쪽은 캡처, 첫 장면, 사실, 용산구 칠판, 선반 차례이고 물은 말이 겹치지 않습니다', () => {
  const show = toyCases([toyAnswers([
    answer(toyQuestions.school, '2027-01-03', ['할리갈리 컵스', '치킨차차']),
    answer(toyQuestions.five, '2027-01-03', ['징고']),
    answer(toyQuestions.family, '2027-01-03', ['할리갈리']),
    answer(toyQuestions.sound, '2027-01-03', ['타이니 러브 모빌', '립프로그 100 워드북']),
  ], '2027-01-03')], lists);
  const pages = draw(show);
  for (const path of ['/', '/muan/', '/seoul-gwanak/']) {
    const html = pages.get(path), main = html.match(/<main>(.*?)<\/main>/s)[1], foot = html.match(/<footer[^>]*>(.*?)<\/footer>/s)[1];
    const order = ['class="cart"', 'class="one scene"', 'class="fact"', 'class="turns"', 'class="shelf room"'].map(s => main.indexOf(s));
    assert.ok(order.every(i => i >= 0), path + '의 다섯 구역이 모두 있어야 합니다');
    assert.ok(order.every((i, k) => !k || i > order[k - 1]), path + '의 차례: ' + order.join(','));
    // 용산구 칠판에는 칠판의 장난감들을 추천받은 질문만 한 번씩 링크합니다(할리갈리의 family 질문은 빠집니다).
    const turnsHtml = main.match(/<section class="turns">.*?<\/section>/s)[0];
    assert.match(turnsHtml, /href="https:\/\/www\.genrank\.com\/ko-kr"[^>]*>2027년 1월 3일 측정, 출처: GenRank\.com<\/a>/);
    const qLinks = [...turnsHtml.matchAll(/href="https:\/\/www\.genrank\.com\/ko-kr\/q\/([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(qLinks, [toyQuestions.school, toyQuestions.five, toyQuestions.sound], path + ' 칠판 출처 질문');
    // 선반 칸 안에는 GenRank 링크를 두지 않고, 선반 바로 아래에 측정일과 출처, 네 질문 링크를 둡니다.
    const roomHtml = main.match(/<ul class="shelf room">.*?<\/ul>/s)[0];
    assert.doesNotMatch(roomHtml, /genrank\.com/);
    const afterRoom = main.slice(main.indexOf('</ul>', main.indexOf('class="shelf room"')) + 5);
    assert.match(afterRoom, /2027년 1월 3일 측정, 출처: GenRank\.com/);
    for (const slug of Object.values(toyQuestions)) {
      assert.ok(afterRoom.includes('https://www.genrank.com/ko-kr/q/' + slug), path + ' 선반 아래 ' + slug);
      assert.ok(!foot.includes('https://www.genrank.com/ko-kr/q/' + slug), path + ' 바닥글에 질문을 두 번 적지 않습니다');
    }
  }
});
