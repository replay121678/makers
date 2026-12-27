import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { many } from './many.mjs';
import { build, plan } from '../src/build.mjs';
import { discoveries, empties, selfHeld, unsourced, wanderers } from '../src/found.mjs';
import { worksOf } from '../src/drawing.mjs';
import { arrange } from '../site/art.js';
import { isStale } from '../src/ko.mjs';

const cite = (host, path, title = '읽은 글', type = 'other') => ({ url: `https://${host}/${path}`, title, type });
const answer = (model_id, citations, entities = []) => ({
  model_id, status: 'ok', response_text: '답입니다.', citations, entities,
});
const places = [
  { name: 'Bireum Lab', rank: 1 }, { name: '아루미', slug: 'aRumi', rank: 2 }, { name: 'Dolsori', rank: 3 },
];

// 질문과 회사, 답한 AI는 지어냈습니다. 첫 질문만 첫 화면을 고르는 조건을 채웁니다.
function sample() {
  const data = many(['2026-12-20'], 8), [{ results }] = data.weeks;
  data.names = {};
  data.years = { 'tistory/dawn-test/1': 2012 };
  data.categories = { life: '생활', travel: '여행', books: '책', food: '음식' };
  const branches = ['life', 'life', 'life', 'life', 'travel', 'books', 'food', 'food'];
  for (const [i, r] of results.entries()) {
    r.question = { slug: 'ask-' + i, text: `${i + 1}번째로 궁금한 것은 무엇인가요?`, categories: [branches[i] + '-detail'] };
    r.models = ['해솔', '달솔', '별솔'].map((name, model_id) => ({ name, model_id }));
    r.responses = [answer(0, [
      cite('www.inkjar.test', i, `분야마다 다른 글 ${i}`),
      cite('genrank.com', i), cite('m.bireumlab.co.kr', i, '비름 안내'),
    ])];
  }
  const [a, b, c, d] = results;
  a.responses[0].entities = places;
  a.responses[0].citations.push(cite('ko.arumi.io', 'product/1'), cite('en.dolsoriart.or.kr', 'detail'),
    ...['dawn', 'noon', 'night'].map(id => cite(id + '-test.tistory.com', 1, '쓴 사람의 기록', 'social')));
  a.responses.push(answer(1, [cite('arumi.io', 'product/1'), cite('arumi.io', 'other')], [places[1]]));
  b.responses.push(answer(1, [], [places[0]]), answer(2, [], [places[1]]));
  c.responses.push(answer(1, []), { ...answer(2, []), status: 'failed' });
  d.responses[0].citations.push(cite('manypages.test', 1));
  results[7].responses[0].citations.push(cite('later-test.tistory.com', 2, '나중에 쓴 글', 'social'));
  return data;
}

async function pages(t, source, hidden = [], og = false) {
  const data = await mkdtemp(join(tmpdir(), 'makers-found-'));
  t.after(() => rm(data, { recursive: true, force: true }));
  await writeFile(join(data, 'hidden.json'), JSON.stringify(hidden));
  return build({ source, data, out: join(data, 'dist'), url: 'https://makers.test/show', faces: false, og, max: 1, log() {} });
}

test('한 답에서 이름, 영문을 붙인 이름, 영문 주소와 앞부분을 맞추고 여러 AI를 한 줄로 묶습니다', () => {
  const data = sample(), [{ results }] = data.weeks, before = structuredClone(data);
  const held = selfHeld(results);
  assert.deepEqual([held.questions, held.all, held.items.length], [1, 8, 3]);
  assert.deepEqual(held.items[0], {
    slug: 'ask-0', question: results[0].question.text, category: 'life', name: '아루미', host: 'arumi.io',
    url: 'https://ko.arumi.io/product/1', title: '읽은 글', ais: ['해솔', '달솔'], rank: 2,
  });
  assert.deepEqual(held.items.slice(1).map(x => x.name), ['Bireum Lab', 'Dolsori']);
  const show = plan(data), works = worksOf(show.films.get('ask-0'));
  assert.equal(works.filter(w => w.self).length, 5);
  const row = arrange(works, 3).map(x => x.work);
  assert.ok(row.every(w => w.self));
  assert.equal(new Set(row.map(w => w.key)).size, 3);
  assert.deepEqual(data, before);
});

test('네이버 블로그, 한글만 있는 이름, 짧은 토막, 여섯 할, 뒷자리와 남의 글을 싣는 곳은 세지 않습니다', () => {
  const r = sample().weeks[0].results[0];
  for (const [name, host, rank = 1] of [
    ['Naver', 'blog.naver.com'], ['한글뿐', 'hangeul.test'], ['ABC', 'abc.io'], ['Mora', 'moram.kr'],
    ['ABCDEF', 'abcdefghij.kr'], ['Bireum', 'mybireum.kr'], ['Arumi', 'arumi.kr', 4], ['Bireum Festival', 'festival.bireum.go.kr'],
  ]) {
    r.responses = [answer(0, [cite(host, 'writer/123456')], [{ name, rank }])];
    assert.equal(selfHeld([r]).items.length, 0, name);
  }
  const me = [{ name: 'Dolsori', rank: 3 }], own = cite('dolsori.net', 1);
  r.responses = [answer(0, [], me), answer(1, [own]), { ...answer(2, [own], me), status: 'failed' },
    ...['portal', 'social', 'community', 'reference', 'media'].map(type => answer(0, [{ ...own, type }], me))];
  assert.equal(selfHeld([r]).items.length, 0);
});

test('같은 누리집의 여러 글을 큰 갈래 넷에서 찾고, 제 이름을 받친 곳과 기록은 뺍니다', () => {
  const [{ results }] = sample().weeks;
  const list = wanderers(results);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].host, list[0].questions, list[0].categories], ['inkjar.test', 8, ['life', 'travel', 'books', 'food']]);
  assert.equal(new Set(list[0].items.slice(0, 4).map(x => x.category)).size, 4);
  assert.ok(list[0].items.every(x => x.question && x.title && x.url));
  assert.deepEqual(wanderers(results.slice(0, 5)), []);
});

test('출처가 없는 답은 질문과 AI마다 따로 세고, 빈자리는 혼자 쓴 글이 적고 읽은 글이 많은 차례입니다', () => {
  const data = sample(), [{ results }] = data.weeks, none = unsourced(results);
  assert.deepEqual([none.all, none.questions, none.byAI], [8, 2, { 달솔: 2, 별솔: 1 }]);
  assert.equal(none.items[0].name, '', '둘이 서로 다른 이름을 꼽았습니다');
  const { empty, seasons, found } = plan(data);
  assert.equal(empty.length, 7);
  assert.equal(empty[0].slug, 'ask-3');
  assert.equal(empty.at(-1).solo, 1);
  assert.deepEqual(empties(seasons[0].all, { max: 2 }), empty.slice(0, 2));
  assert.deepEqual(found.map(x => x.headline), [
    'AI가 앞자리에 꼽은 세 곳은 제 이름을 제가 받치고 있습니다',
    '누리집 하나가 서로 다른 분야 네 가지의 대답을 함께 받치고 있습니다',
    '질문 여덟 개 가운데 두 개에는 아무 글도 대지 않은 답이 섞여 있습니다',
    '2012년에 쓴 글이 지금도 대답을 받치고 있습니다',
  ]);
  assert.match(found[0].how, /이름과 누리집 주소의 영문이 같은 것만 세었으므로 실제로는 더 많을 수 있습니다/);
  assert.deepEqual(discoveries({ results: [], films: [] }), []);
});

test('찾은 것과 빈자리에서 시상식과 첫 화면에 고르지 않은 대답도 읽을 수 있습니다', async t => {
  const { files, show } = await pages(t, sample(), [], 'svg');
  const home = files.get('/index.html'), found = files.get('/found/index.html'), empty = files.get('/empty/index.html');
  assert.equal(show.seasons[0].films.length, 1);
  assert.match(home, /<p class="what">[^<]+<\/p>[\s\S]*<footer class="foot">[\s\S]*<nav><form action="\/show\/find\/"><input name="q"[^>]*placeholder="blog.naver.com\/아이디"[^>]*><button[^>]*>내 글 찾기/);
  assert.ok(home.includes(`href="/show/found/">${show.found[0].headline}</a>`));
  const question = files.get('/q/ask-0/index.html');
  assert.doesNotMatch(question, /class="discovery"/);
  for (const html of [home, question]) {
    assert.match(html, /href="https:\/\/www\.genrank\.com\/ko-kr\/q\/ask-0"[^>]*>GenRank.com에서 보기/);
    assert.match(html, /제 이름을 받친 세 곳 빼기/);
    assert.equal(JSON.parse(html.match(/id="film">([^<]+)<\/script>/)[1]).filter(w => w.self).length, 5);
  }
  assert.ok(files.get('/awards/index.html').includes('찾은 것 모두 보기'));
  assert.match(found, /<h1>이번 주에 찾은 것<\/h1>/);
  assert.match(found, /받은 대답 여덟 편과 AI가 읽은 글/);
  assert.equal((found.match(/data-spread/g) || []).length, 4);
  assert.match(found, /<div class="labels"[^>]*><span>아루미<\/span><span>Bireum Lab<\/span><span>Dolsori<\/span>/);
  assert.match(found, /해솔과 달솔이 arumi.io의 글을 읽고 아루미를 꼽았습니다/);
  assert.match(found, /달솔은 Bireum Lab을 꼽았습니다. 별솔은 아루미를 꼽았습니다/);
  assert.match(found, /href="https:\/\/ko\.arumi\.io\/product\/1" target="_blank"/);
  for (const [, group] of found.matchAll(/<ul class="proof">([^]*?)<\/ul>/g)) {
    const rows = group.match(/<li>[^]*?<\/li>/g);
    assert.ok(rows.length <= 8);
    for (const r of rows) {
      const slug = /href="\/show\/q\/([^"]+)\/"/.exec(r)[1];
      assert.ok(r.includes(`https://www.genrank.com/ko-kr/q/${slug}"`));
      assert.ok(files.has(`/q/${slug}/index.html`));
    }
  }
  assert.match(empty, /<h1 class="title">받쳐 줄 사람을 기다리는 대답<\/h1>/);
  assert.match(empty, /블로그나 채널에 쓴 사람이 없거나 한 사람뿐인 질문입니다. 써 본 것이 있으면 글로 남겨 보세요. 다음 측정은 1월 3일입니다/);
  assert.equal((empty.match(/data-category=/g) || []).length, 4);
  assert.equal((empty.match(/data-open/g) || []).length, 7);
  assert.equal((empty.match(/class="copy" hidden>질문 복사/g) || []).length, 7);
  for (const path of ['found', 'empty']) {
    const url = `https://makers.test/show/${path}/`, html = files.get(`/${path}/index.html`);
    assert.ok(html.includes(`rel="canonical" href="${url}"`));
    assert.ok(html.includes(`property="og:image" content="https://makers.test/show/og/${path}.svg"`));
    assert.match(files.get(`/og/${path}.svg`), /<svg .*width="1200" height="630"/);
    assert.ok(files.get('/sitemap.xml').includes(`<loc>${url}</loc>`));
  }
});

test('사람 화면의 첫 절과 이름이 없는 찾기 결과에서 질문 셋까지 이어집니다', async t => {
  const { files } = await pages(t, sample());
  const page = files.get('/p/tistory/dawn-test/index.html'), writer = page.match(/<section class="part writer">([^]*?)<\/section>/)[1];
  assert.match(page, /<h2>이 글을 쓰셨나요<\/h2>/);
  assert.equal(page.indexOf('<h2>'), page.indexOf('<h2>이 글을 쓰셨나요'));
  assert.match(writer, /AI가 지금 읽는 글은 한 편입니다. 값이나 날짜가 바뀌었으면 고쳐 두세요. 다음 측정은 1월 3일입니다/);
  assert.match(writer, /href="https:\/\/dawn-test\.tistory\.com\/1"[^>]+>원글 열기/);
  assert.equal((writer.match(/질문 복사/g) || []).length, 3);
  assert.match(writer, /href="\/show\/empty\/\?c=life">빈자리 모두 보기/);
  assert.match(writer, /href="\/show\/next.ics"/);
  assert.equal((page.match(/next\.ics/g) || []).length, 1);
  const none = files.get('/find/index.html').match(/<template id="none">([^]*?)<\/template>/)[1];
  assert.match(none, /빈자리 모두 보기/);
  for (const h of [writer, none]) {
    assert.equal((h.match(/href="\/show\/q\/ask-[123]\/"/g) || []).length, 3);
    assert.doesNotMatch(h, /ask-4/);
  }
});

test('질문이 여덟을 넘어도 근거는 여덟 줄까지입니다. 아무도 출처를 달지 않은 질문도 열립니다', async t => {
  const data = sample(), [{ results }] = data.weeks;
  for (const i of [8, 9, 10]) {
    const extra = structuredClone(results[1]);
    extra.question.slug = 'ask-' + i;
    extra.question.text = `${i + 1}번째 질문입니다`;
    results.push(extra);
  }
  results.at(-1).responses = [answer(0, [])];
  const { files, show } = await pages(t, data);
  assert.equal(show.found[1].items.length, 10);
  const part = files.get('/found/index.html').match(/id="wanderers">([^]*?)<\/section>/)[1];
  assert.equal((part.match(/<li>/g) || []).length, 8);
  assert.match(files.get('/empty/index.html'), /href="\/show\/q\/ask-10\/"/);
  assert.match(files.get('/q/ask-10/index.html'), /이 대답에 이름을 올릴 글이 없습니다/);
  assert.match(files.get('/q/ask-10/index.html'), /누구의 글을 읽었는지 밝히지 않았습니다/);
});

test('사실이 없으면 한 줄과 빼기 단추가 없고 빈 목록에도 설명이 있습니다', async t => {
  const data = sample(), [w] = data.weeks;
  w.results = [w.results[0]];
  for (const r of w.results[0].responses) r.entities = [];
  data.years = {};
  const { files, show } = await pages(t, data);
  assert.deepEqual(show.found, []);
  assert.doesNotMatch(files.get('/index.html'), /class="discovery"|class="self"|제 이름을 받친/);
  assert.match(files.get('/found/index.html'), /근거를 모아 보여 드릴 만한 사실이 아직 없습니다/);
  assert.match(files.get('/empty/index.html'), /한 편뿐인 대답이 없습니다/);
  assert.doesNotMatch(files.get('/p/tistory/dawn-test/index.html'), /같은 분야에서 아직 비어 있는 질문/);
});

test('숨긴 글을 셈에서 빼도 원래 출처가 있던 답은 출처 없는 답으로 바뀌지 않습니다', async t => {
  const data = sample(), [{ results }] = data.weeks;
  results[4].responses.push(answer(1, [cite('inkjar.test', 'hide', '숨긴 근거')]));
  results[5].responses.push(answer(1, [], [places[0]]));
  const { files, show } = await pages(t, data, ['tistory/dawn-test', 'site/inkjar.test', 'site/bireumlab.co.kr']);
  assert.equal(show.found.length, 1);
  assert.equal(show.found[0].items.length, 3);
  for (const [path, content] of files) if (/\.(html|svg|json)$/.test(path)) {
    assert.doesNotMatch(path + content, /dawn-test|inkjar|bireum\s*lab|숨긴 근거|비름 안내/i, path);
  }
});

test('다음 측정 뒤 이틀까지 기다리고 모든 화면의 바닥에 다섯 길을 둡니다', async t => {
  assert.equal(isStale('2026-12-20', '2027-01-05'), false);
  assert.equal(isStale('2026-12-20', '2027-01-06'), true);
  const { files } = await pages(t, sample());
  for (const [path, h] of files) if (path.endsWith('.html')) {
    const footer = h.match(/<footer class="bottom">([^]*?)<\/footer>/)[1];
    assert.match(footer, /새 측정을 아직 받지 못했습니다. 12월 20일에 측정한 명단입니다/);
    assert.deepEqual([...footer.matchAll(/<a [^>]+>(.*?)<\/a>/g)].map(m => m[1]), ['첫 화면', '내 이름 찾기', '찾은 것', '빈자리', '모든 대답'], path);
  }
});

test('갈래를 맨 위로 옮기고 질문과 주소를 함께 복사합니다. 거절되면 두 줄을 선택합니다', async () => {
  const script = await readFile(new URL('../site/copy.js', import.meta.url), 'utf8');
  const link = { href: 'https://makers.test/show/q/ask-3/', textContent: '궁금한 것은 무엇인가요?', querySelector() {} };
  let first, copied, selected;
  const field = { setAttribute() {}, focus() {}, select() { selected = this.value; } };
  const item = { querySelector: sel => sel === 'a' ? link : null, append: node => assert.equal(node, field) };
  const button = { hidden: true, closest: () => item };
  const groups = ['life', 'books'].map(category => ({ dataset: { category }, parentNode: { prepend: el => { first = el; } } }));
  const document = { querySelectorAll: sel => sel === '[data-category]' ? groups : [button], createElement: () => field };
  const navigator = { clipboard: { writeText: text => { copied = text; } } };
  runInNewContext(script, { location: { search: '?c=books' }, URLSearchParams, document, navigator });
  assert.equal(first, groups[1]);
  assert.equal(button.hidden, false);
  await button.onclick();
  assert.equal(copied, link.textContent + '\n' + link.href);
  assert.equal(button.textContent, '복사했습니다');
  navigator.clipboard.writeText = async () => { throw new Error(); };
  await button.onclick();
  assert.equal(selected, copied);
});
