import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { find, findInLines, said, slip, spot, sum } from '../site/match.js';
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
  const y = spot(h, [name, price], [], 780, 400, 100);
  assert.ok(y >= 180 || y+100 <= 150, '값을 가리지 않습니다 '+y);
  const next = spot(h, [name, price], [y], 780, 400, 100);
  assert.ok(Math.abs(next-y) > 60, '앞의 표와 겹치지 않습니다 '+next);
  assert.ok(Math.abs(spot({ line:at('할리갈리', 20, 100, 200) }, [at('할리갈리', 20, 100, 200)], [], 780, 400, 100)-136) < 10, '비어 있으면 이름 바로 아래입니다');
});
test('이 동네 목록에 있는 이름에만 표를 붙이고, 판이 다르면 그렇게 적습니다', () => {
  const hit = key => ({ key, how:'same', index:0 });
  assert.deepEqual(slip(hit('halli'), names, 'muan'), { lib:1, name:'무안군 장난감도서관', note:'목록에 2개', href:'/halli/muan/', sure:true });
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
test('보기 장바구니의 줄마다 글자의 자리가 있고 값이 다섯 넘게 있습니다', async () => {
  const { lines, w, h } = JSON.parse(await readFile('site/cart-sample.json', 'utf8'));
  assert.ok(w && h && lines.every(l => l.at.length === [...l.text].length && l.box[2] <= w && l.box[3] <= h), '줄마다 글자의 자리가 있습니다');
  assert.ok(lines.filter(l => /\d,\d{3}원/.test(l.text)).length > 4);
});

test('링크를 보낼 때 보이는 그림에도 그 동네의 표가 붙고, 한 해 내는 돈이 사는 값보다 적을 때만 값을 적습니다', () => {
  assert.deepEqual(['연회비 2만 원', '연회비 1만 5천 원', '가입비 1만 원, 장난감 하나에 500원', '무료', '물건값의 1~3%'].map(wonOf), [20000, 15000, 10000, 0, 0]);
});
