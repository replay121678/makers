import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { beside, find, findInLines, said, slip, spot, sum } from '../site/match.js';
import { wonOf } from '../src/toy-pages.mjs';

// 이름표의 모양은 누리집의 names.json과 같습니다.
const names = {
  areas:{ seoul:'서울시', muan:'무안군' }, week:'2027-01-03',
  libs:[{ area:'seoul', name:'서울장난감도서관', fee:'연회비 1만 원', rule:'https://a.test/', find:'https://a.test/?q={word}' }, { area:'muan', name:'무안군 장난감도서관', fee:'연회비 2만 원', rule:'https://b.test/' }],
  toys:{ halli:{ name:'할리갈리', at:[[1, 2, 'same']], ai:[5, 0, 0] }, monkey:{ name:'텀블링 몽키', at:[[0, 1, 'same'], [1, 3, 'same']], ai:[1, 1, 1] }, jenga:{ name:'젠가', at:[[0, 1, 'edition']] } },
  asks:[['five-games', '5세 보드게임 추천해 줘', '2027-01-03'], ['family', '가족 보드게임은?', '2026-12-27']],
  seek:[['halli', '할리갈리', 'same'], ['monkey', '텀블링몽키', 'same'], ['jenga', '젠가', 'same']],
  more:{ 뽀로로코딩컴퓨터:[1] }
};
const row = (text, y, more) => ({ text, box:[100, y, 100+text.length*20, y+30], ...more });
const keys = (text, read) => find(text, names, read).map(h => h.key ?? h.name);

test('글에서 이름을 찾되 다른 말에 묻힌 두 글자 이름과 잘린 이름은 찾지 않습니다', () => {
  assert.deepEqual(keys('1. 할리갈리는 재미있고 젠가도 좋아요'), ['halli', 'jenga']);
  assert.deepEqual(keys('언젠가 꼭 읽어야 할 책'), []);
  assert.deepEqual(keys('뽀로로 코딩 컴퓨터를 추천합니다'), ['뽀로로코딩컴퓨터']);
  assert.deepEqual(keys('뽀로로 컴퓨터'), []);
  const text = '아이가 「할리 갈리」를 좋아해요', [h] = find(text, names);
  assert.equal(text.slice(h.start, h.end), '할리 갈리');
});
test('그림에서 한 글자를 비슷하게 잘못 읽은 이름은 찾고, 글을 붙여 넣은 때와 두 글자가 다른 때는 찾지 않습니다', () => {
  assert.deepEqual(keys('팀블링 몽키 원숭이 게임', true), ['monkey']);
  assert.deepEqual(keys('팀블링 몽키 원숭이 게임'), []);
  assert.deepEqual(keys('팀블링 몽카 원숭이 게임', true), []);
  assert.deepEqual(keys('할리우드 게임', true), []);
  assert.deepEqual(keys('새팀블링 몽키', true), [], '낱말의 가운데에서 시작하는 것은 찾지 않습니다');
});
test('캡처의 줄에서 나뉜 이름을 잇고, 그 물건의 파는 값만 더합니다', () => {
  const lines = [row('코리아보드게임즈 할리', 0), row('갈리 보드게임, 1개', 34), row('무료배송 30,000원 이상', 80), row('25,000원', 120), row('19,800원', 155),
    row('텀블링 몽키', 400), row('12,000원', 450), row('젠가 원목', 700), row('적립 1,000원', 750)];
  const hits = findInLines(lines, names);
  assert.deepEqual(hits.map(h => [h.key, h.price]), [['halli', 19800], ['monkey', 12000], ['jenga', undefined]]);
  assert.deepEqual([hits[0].index, hits[1].index], [0, 5], '표는 이름이 시작한 줄에 붙습니다');
  const muan = sum(hits, names, 'muan'), seoul = sum(hits, names, 'seoul');
  assert.deepEqual([muan.head, muan.yes, muan.priced], ['새로 사면 31,800원, 빌리면 연회비 2만 원', 2, 2]);
  assert.deepEqual([seoul.head, seoul.yes], ['새로 사면 12,000원, 빌리면 연회비 1만 원', 2], '값을 읽지 못한 것은 더하지 않습니다');
  assert.equal(sum([], names, 'muan').head, '무안군에서 빌릴 수 있는 이름을 찾지 못했습니다');
});
test('가게의 찾기 화면에서 찾기 칸과 상자 그림의 이름을 빼고, 두 줄로 놓인 상품의 값을 섞지 않으며, 같은 물건은 한 번만 셉니다', () => {
  const at = (text, x, y) => ({ text, box:[x, y, x+text.length*20, y+30] });
  const list = [at('할리갈리', 100, 10), at('할리갈리 보드게임', 400, 300), at('25,000원', 400, 345), at('18,000원', 400, 380), at('할리갈리', 120, 395), at('할리갈리 포켓몬', 400, 700), at('20,000원 로켓배송', 400, 745), at('할리갈리의 새 그림', 100, 800)];
  const hits = findInLines(list, names);
  assert.deepEqual(hits.map(h => [h.index, h.price]), [[1, 18000], [5, 20000]]);
  assert.equal(sum(hits, names, 'muan').total, 18000, '가장 싼 값 하나만 더합니다');
  const grid = [at('할리갈리', 20, 0), at('텀블링 몽키', 400, 2), at('15,000원', 20, 50), at('12,000원', 400, 52)];
  assert.deepEqual(findInLines(grid, names).map(h => [h.key, h.price]), [['halli', 15000], ['monkey', 12000]]);
});
test('표는 값과 다른 표를 가리지 않는 높이에 놓습니다', () => {
  const at = (text, x0, y0, x1) => ({ text, box:[x0, y0, x1, y0+30] }), name = at('할리갈리 보드게임', 300, 100, 700), price = at('18,000원', 300, 150, 600), h = { line:name };
  const taken = [], y = spot(h, [name, price], taken, 780, 400, 100);
  assert.ok(y >= 180 || y+100 <= 150, '값을 가리지 않습니다 '+y);
  const next = spot(h, [name, price], taken, 780, 400, 100);
  assert.ok(Math.abs(next-y) > 60, '앞의 표와 겹치지 않습니다 '+next);
  assert.ok(Math.abs(spot({ line:at('할리갈리', 20, 100, 200) }, [at('할리갈리', 20, 100, 200)], [], 780, 400, 100)-136) < 10, '비어 있으면 이름 바로 아래입니다');
});
test('오른쪽 끝에 적힌 값을 잇고, 나란히 놓인 상품은 저마다의 칸에 표를 붙입니다', () => {
  const at = (text, x, y, tall = 40) => ({ text, box:[x, y, x+text.length*20, y+tall] });
  const list = [at('할리갈리', 220, 190), at('9,900원', 620, 310), at('텀블링 몽키', 220, 430), at('28,500원', 620, 550), at('유아 식판', 220, 670), at('13,500원', 620, 790)];
  assert.deepEqual(findInLines(list, names).map(h => h.price), [9900, 28500]);
  const row = [at('상품정보', 230, 170), at('상품금액', 1030, 170), at('할리갈리', 310, 240), at('17,000원', 1020, 242), at('3,000원', 1200, 242), at('텀블링 몽키', 310, 560), at('19,500원', 1020, 562), at('총 주문금액 36,500원', 620, 670)];
  assert.deepEqual(findInLines(row, names).map(h => h.price), [17000, 19500], '가까운 칸의 값을 쓰고 모두 더한 값은 쓰지 않습니다');
  const grid = [at('할리갈리', 20, 400), at('텀블링 몽키', 400, 402), at('15,000원', 20, 450), at('12,000원', 400, 452)], [a, b] = findInLines(grid, names), taken = [];
  const [ya, yb] = [a, b].map(h => spot(h, grid, taken, 780, 330, 100));
  assert.ok(ya+100 <= 410 && yb+100 <= 412, '이름 위의 그림에 붙습니다 '+[ya, yb]);
  assert.ok(taken[0][2] < 400 && taken[1][0] >= 400, '칸을 넘지 않습니다');
  const taken2 = []; spot(beside(findInLines(row, names)[0], 200), row, taken2, 1440, 200, 30);
  assert.ok(taken2[0][0] > 390 && taken2[0][2] < 700, '넓은 화면에서는 이름 바로 오른쪽입니다');
});
test('배송비, 할인액, 달마다 내는 돈, 하나의 값은 쓰지 않고 만 원과 ₩로 적은 값은 읽습니다', () => {
  const price = (...texts) => findInLines([row('할리갈리', 0), ...texts.map((t, i) => row(t, 40+i*32))], names)[0].price;
  for (const [texts, n] of [[['28,000원', '즉시할인 8,200원', '29%19,800원'], 19800], [['33,000원', '무이자10개월 월3,300원'], 33000], [['29,800원', '개당 약 14,900원'], 29800], [['16,500원', '일반배송 +3,000원'], 16500], [['34,000원', '카드 혜택가30,600원'], 34000],
    [['29,500원 (쿠폰 적용 시 26,500원)'], 29500], [['2만 5,000원'], 25000], [['약 1만 5천 원'], 15000], [['#19,800'], 19800], [['20,000원 로켓배송'], 20000]]) assert.equal(price(...texts), n, texts.join(' / '));
});
test('괄호와 영문이 끼거나 붙여 쓴 이름은 찾고, 딸린 물건과 다음 상품의 값은 잇지 않습니다', () => {
  const jr = { ...names, toys:{ ...names.toys, jr:{ name:'할리갈리 주니어', at:[] } }, seek:[...names.seek, ['jr', '할리갈리주니어', 'same']] };
  assert.deepEqual(find('할리갈리(Halli Galli) 주니어 보드게임', jr, true).map(h => [h.key, h.start, h.end]), [['jr', 0, 21]]);
  assert.deepEqual(keys('하스브로원목젠가클래식', true), ['jenga']);
  assert.deepEqual(keys('우리집젠가', true), []);
  const at = texts => findInLines(texts.map(([t, y]) => row(t, y)), names).map(h => [h.key, h.price]);
  assert.deepEqual(at([['할리갈리 호환 교체용 종', 0], ['4,500원', 50]]), []);
  assert.deepEqual(at([['할리갈리', 0], ['일시품절', 40], ['유아 식판 흡착', 180], ['13,500원', 225]]), [['halli', undefined]], '다음 상품의 값을 가져오지 않습니다');
  const more = { ...names, more:{ 걸음마학습기:[1], 브이텍걸음마학습기한영버전:[0] } };
  assert.deepEqual(['muan', 'seoul'].map(a => find('브이텍 걸음마 학습기 한영버전', more, true, a).map(h => h.name)), [['걸음마학습기'], ['브이텍걸음마학습기한영버전']], '이 동네에 있는 이름을 먼저 씁니다');
});
test('이 동네 목록에 있는 이름에만 표를 붙이고, 판이 다르면 그렇게 적습니다', () => {
  const hit = key => ({ key, how:'same', index:0 });
  assert.deepEqual(slip(hit('halli'), names, 'muan'), { lib:1, name:'무안군 장난감도서관', note:'목록에 2개, AI 5곳 추천', href:'/halli/muan/', sure:true });
  assert.equal(slip(hit('monkey'), names, 'muan').note, '목록에 3개, AI 1곳 말함', '이름만 나온 답은 추천이라고 적지 않습니다');
  assert.equal(slip(hit('halli'), names, 'seoul'), undefined);
  assert.equal(slip(hit('jenga'), names, 'seoul').note, '다른 판일 수 있음');
  assert.equal(slip({ name:'뽀로로코딩컴퓨터', index:0 }, names, 'muan').href, 'https://b.test/');
  assert.equal(slip({ name:'뽀로로코딩컴퓨터', index:0 }, names, 'seoul').sure, false, '목록을 내려받지 못한 곳은 찾아보게만 합니다');
});
test('찾은 이름마다 추천한 AI의 수와 GenRank.com의 그 질문을 잇고, 이 동네에 없으면 있는 동네를 적습니다', () => {
  const rows = said([{ key:'halli' }, { key:'monkey' }, { key:'halli' }, { key:'jenga' }, { name:'뽀로로코딩컴퓨터' }], names, 'seoul');
  assert.deepEqual(rows.map(r => [r.name, r.told, r.href, r.ask]), [
    ['텀블링 몽키', '12월 27일에 AI 1곳이 말함', '/monkey/seoul/', 'https://www.genrank.com/ko-kr/q/family'],
    ['할리갈리', 'AI 5곳이 추천, 무안군에 있음', '/halli/', 'https://www.genrank.com/ko-kr/q/five-games']]);
});
// 이 프로그램은 쓰는 양과 상관없이 잡을 수 있는 가장 큰 메모리를 먼저 잡습니다. 4GB이면 메모리가 적은 전화기에서 켜지지 않습니다.
test('글자 읽는 프로그램이 메모리를 1GB까지만 잡습니다', async () => {
  const sizes = [...(await readFile('site/read/ort-wasm-simd-threaded.mjs', 'utf8')).matchAll(/new WebAssembly\.Memory\(\{initial:\d+,maximum:(\d+)/g)].map(m => m[1]*65536);
  assert.equal(Math.max(...sizes), 2**30);
});
test('보기 장바구니의 줄마다 글자의 자리가 있고 값이 다섯 넘게 있습니다', async () => {
  const { lines, w, h } = JSON.parse(await readFile('site/cart-sample.json', 'utf8'));
  assert.ok(w && h && lines.every(l => l.at.length === [...l.text].length && l.box[2] <= w && l.box[3] <= h), '줄마다 글자의 자리가 있습니다');
  assert.ok(lines.filter(l => /\d,\d{3}원/.test(l.text)).length > 4);
});

test('링크를 보낼 때 보이는 그림에도 그 동네의 표가 붙고, 한 해 내는 돈이 사는 값보다 적을 때만 값을 적습니다', () => {
  assert.deepEqual(['연회비 2만 원', '연회비 1만 5천 원', '가입비 1만 원, 장난감 하나에 500원', '무료', '물건값의 1~3%'].map(wonOf), [20000, 15000, 10000, 0, 0]);
});

// 30초 무응답 받기 제한의 경계 조건을 확인합니다.
test('읽는 프로그램 받기는 30초 동안 한 바이트도 오지 않으면 멈추고, 조금씩 오고 있으면 기다립니다', async t => {
  const { IDLE, watch } = await import('../site/read/reader.js');
  assert.equal(IDLE, 30000);
  t.mock.timers.enable({ apis:['setTimeout'] });
  const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  // 응답 자체가 30초 동안 오지 않으면 요청을 끊고 실패합니다.
  let aborted = false;
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => new Promise((_ok, no) => {
    signal.addEventListener('abort', () => { aborted = true; no(Error('aborted')); });
  }));
  const w1 = watch();
  const p1 = w1.get('https://example.test/a').catch(e => e);
  t.mock.timers.tick(29999); await flush();
  assert.equal(aborted, false);
  t.mock.timers.tick(1); await flush();
  assert.equal(aborted, true);
  assert.ok((await p1) instanceof Error);
  w1.clear();

  // 빈 조각만 오고 바이트가 늘지 않아도 30초 뒤에 멈춥니다.
  let ctrl, aborted2 = false;
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => {
    signal.addEventListener('abort', () => { aborted2 = true; });
    return Promise.resolve(new Response(new ReadableStream({ start(c) { ctrl = c; } })));
  });
  const w2 = watch();
  const p2 = w2.get('https://example.test/b').catch(e => e);
  await flush();
  ctrl.enqueue(new Uint8Array(0));
  t.mock.timers.tick(15000); await flush();
  ctrl.enqueue(new Uint8Array(0));
  t.mock.timers.tick(15000); await flush();
  assert.equal(aborted2, true);
  assert.ok((await p2) instanceof Error);
  w2.clear();

  // 20초마다 한 바이트씩 60초 동안 와도 끝까지 기다립니다.
  let ctrl3;
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(new ReadableStream({ start(c) { ctrl3 = c; } }))));
  const w3 = watch(), got = [];
  const p3 = w3.get('https://example.test/c', n => got.push(n));
  await flush();
  for (const byte of [65, 66, 67]) {
    t.mock.timers.tick(20000); await flush();
    ctrl3.enqueue(new Uint8Array([byte])); await flush();
  }
  ctrl3.close();
  const blob = await p3;
  w3.clear();
  assert.equal(await blob.text(), 'ABC');
  assert.deepEqual(got, [1, 1, 1]);
});

// /else/에서 sessionStorage에 담긴 이름으로 물어볼 말과 복사 단추를 바꾸고 한 번 쓴 뒤 지웁니다.
test('그 밖의 동네 쪽은 담은 이름으로 물어볼 말과 복사 단추를 바꾸고, 한 번 쓴 뒤 지웁니다', async () => {
  const toy = await readFile('site/toy.js', 'utf8');
  const openElse = stored => {
    const words = { textContent:'원래 물어볼 말' }, copy = { dataset:{ copy:'원래 물어볼 말' }, hidden:true, addEventListener() {} };
    words.nextElementSibling = copy;
    const bag = new Map(stored === undefined ? [] : [['ask', stored]]);
    const sessionStorage = { getItem:k => bag.has(k) ? bag.get(k) : null, removeItem:k => bag.delete(k) };
    const document = {
      querySelectorAll:s => s === '[data-copy]' ? [copy] : [],
      querySelector:s => s === 'header a' ? { href:'https://example.test/' } : s === '.ringing .words' ? words : s === '.ringing [data-copy]' ? copy : null,
      createElement:() => ({})
    };
    runInNewContext(toy, { document, location:{ origin:'https://example.test', pathname:'/else/', href:'https://example.test/else/' },
      localStorage:{ getItem:() => null, setItem() {} }, sessionStorage, addEventListener() {}, dispatchEvent:() => true });
    return { text:words.textContent, copy:copy.dataset.copy, left:bag.has('ask') };
  };
  const one = '할리갈리 있나요? 회원 가입은 어떻게 하나요?', two = '할리갈리, 도블 가운데 지금 빌릴 수 있는 것이 있나요? 회원 가입은 어떻게 하나요?';
  assert.deepEqual(openElse('["할리갈리"]'), { text:one, copy:one, left:false });
  assert.deepEqual(openElse('["할리갈리","도블"]'), { text:two, copy:two, left:false });
  assert.deepEqual(openElse(JSON.stringify([])), { text:'원래 물어볼 말', copy:'원래 물어볼 말', left:false }, '찾은 것이 없으면 원래 글을 둡니다');
  assert.deepEqual(openElse('{broken'), { text:'원래 물어볼 말', copy:'원래 물어볼 말', left:false }, '깨진 값도 지우고 원래 글을 둡니다');
  assert.deepEqual(openElse(undefined), { text:'원래 물어볼 말', copy:'원래 물어볼 말', left:false });
});
