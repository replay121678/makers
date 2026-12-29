import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filmPage } from '../src/html.mjs';
import { hiddenSet, lastLine, peopleOf, sentences, toFilm, topName } from '../src/films.mjs';
import { frequent } from '../src/awards.mjs';
import { silence } from '../src/lists.mjs';
import { fits, jobCount, pick } from '../src/pick.mjs';
import { splitTitle } from '../src/people.mjs';
import { closed, count, nextOpen, pieces, readBy, toward, weekday } from '../src/ko.mjs';

const plants = JSON.parse(readFileSync(new URL('../fixture/plants.json', import.meta.url)));
const MODELS = [['a', 'ChatGPT'], ['b', 'Gemini'], ['c', '구글 AI 개요'], ['d', 'Claude']];
// 짧게 적은 답 묶음. cites는 AI마다 인용한 주소입니다.
const result = (slug, cites, more = {}) => ({
  question: { slug, text: slug + '?', categories: more.categories || ['products-a'] }, week_start: more.week || '2026-12-20', models: MODELS.map(([model_id, name]) => ({ model_id, name })),
  responses: MODELS.filter(([id]) => cites[id]).map(([model_id]) => ({ model_id, status: 'ok', response_text: more.text?.[model_id] || '답입니다.', entities: more.entities || [], citations: cites[model_id].map(url => ({ url, title: '' })) })),
});
const N = (id, no = 222137800253) => `https://blog.naver.com/${id}/${no}`;

test('시험 자료 한 편: 이름이 오른 글 열여섯 편, 혼자 쓴 글 일곱 편', () => {
  const film = toFilm(plants);
  assert.equal(film.works, 16);
  assert.equal(film.solo, 7);
  assert.equal(film.credits[0].job, '각본');
  assert.equal(film.voices.at(-1).ai, 'Claude');
  assert.equal(film.voices.at(-1).silent, true);
  assert.equal(film.voices.filter(v => v.silent).length, 1);
  assert.ok(film.credits.some(c => c.job === '풍수' && c.people[0].name === '시나브로랩스'));
});

test('마지막 대사는 답 원문에 그대로 있는 문장입니다', () => {
  const line = toFilm(plants).line;
  assert.equal(line.text, '거실에는 몬스테라가 가장 무난합니다.');
  assert.ok(plants.responses.some(r => r.response_text.includes(line.text)));
});

test('마지막 대사: 길이, 이름, 끝맺음, 순위 말을 가립니다', () => {
  const pickLine = text => lastLine(result('q', { a: [] }, { text: { a: text }, entities: [{ name: '몬스테라', rank: 1 }] }))?.text ?? null;
  assert.equal(pickLine('몬스테라는 좋습니다.'), null, '18자보다 짧습니다');
  assert.equal(pickLine('몬스테라는 ' + '정말 '.repeat(20) + '좋습니다.'), null, '60자보다 깁니다');
  assert.equal(pickLine('스투키는 햇빛이 적어도 잘 자라서 거실에 좋습니다.'), null, '이름이 없습니다');
  assert.equal(pickLine('햇빛이 적은 거실에서도 잘 자라는 식물 몬스테라'), null, '다나 요로 끝나지 않습니다');
  assert.equal(pickLine('몬스테라는 이번 조사에서 1위를 차지한 식물입니다.'), null, '순위를 말합니다');
  assert.equal(pickLine('- **몬스테라**는 햇빛이 적은 거실에서도 잘 자랍니다.'), '몬스테라는 햇빛이 적은 거실에서도 잘 자랍니다.');
  assert.equal(pickLine('높이가 1.5m쯤 되는 몬스테라를 창가에 두면 좋아요!\n다음'), '높이가 1.5m쯤 되는 몬스테라를 창가에 두면 좋아요!');
  assert.equal(pickLine('또한 몬스테라는 햇빛이 적은 거실에서도 아주 잘 자랍니다. 거실이 넓다면 몬스테라부터 놓아 보시는 게 좋아요.'), '거실이 넓다면 몬스테라부터 놓아 보시는 게 좋아요.');
  assert.deepEqual(sentences('하나입니다. 둘입니다.'), ['하나입니다.', '둘입니다.']);
});

test('마지막 대사: 화면 안내는 버리고, 하나를 고르는 말을 앞세우고, 없으면 다음 이름에서 찾습니다', () => {
  const say = (text, names = ['발리', '제주']) => lastLine(result('q', { a: [] }, { text: { a: text }, entities: names.map((name, i) => ({ name, rank: i + 1 })) }))?.text ?? null;
  assert.equal(say('DJI 발리 에디션이 제품의 상세 페이지로 이동합니다.'), null, '누르는 자리의 글입니다');
  assert.equal(say('발리는 해변과 숲을 함께 볼 수 있어 오래 머물기 좋아요.\n딱 하나만 고르라면 발리라고 할게요.'), '딱 하나만 고르라면 발리라고 할게요.');
  assert.equal(say('발리의 2026년 방문객은 약 612만 명으로 집계됐습니다.\n발리는 해변과 숲을 함께 볼 수 있어 오래 머물기 좋아요.'), '발리는 해변과 숲을 함께 볼 수 있어 오래 머물기 좋아요.', '해마다 바뀌는 숫자보다 앞섭니다');
  assert.equal(say('발리: 해변\n제주는 겨울에도 걷기 좋은 길이 많아 추천해요.'), '제주는 겨울에도 걷기 좋은 길이 많아 추천해요.');
});

test('첫 화면은 하나를 골라 말한 대답이 먼저입니다', () => {
  const film = (slug, line, name = '발리') => toFilm(result(slug, { a: [N(slug + 'x'), N(slug + 'y'), N(slug + 'z'), 'https://namu.wiki/w/' + slug, 'https://cafe.naver.com/a/' + slug] }, { categories: ['places-' + slug], text: { a: line }, entities: [{ name, rank: 1 }] }));
  const got = pick([film('a', '발리는 해변과 숲을 함께 볼 수 있어 오래 머물기 좋아요.'), film('b', '딱 하나만 고르라면 발리라고 할게요.')]);
  assert.equal(got.first.slug, 'b'); assert.match(got.first.why, /하나를 골라/);
  const cinema = pick([film('b', '딱 하나만 고르라면 발리라고 할게요.'), { ...film('c', '한 편만 고르라면 《대부》(1972)요.', '대부'), question: '역대 최고의 영화는?' }]);
  assert.equal(cinema.first.slug, 'c', '영화를 물은 대답이 있으면 그것이 가장 먼저입니다'); assert.match(cinema.first.why, /영화/);
  assert.equal(pick([film('b', '딱 하나만 고르라면 발리라고 할게요.'), { ...film('c', '대부는 여러 평론가가 좋아하는 작품이에요.', '대부'), question: '역대 최고의 영화는?' }]).first.slug, 'b', '하나를 고르지 않았으면 앞세우지 않습니다');
});

test('가장 많은 AI가 말한 이름을 고릅니다', () => {
  const e = (...names) => names.map((name, i) => ({ name, rank: i + 1 }));
  const r = [e('가', '나'), e('나'), e('다', '나')].map((entities, i) => ({ model_id: String(i), status: 'ok', response_text: 'x', entities }));
  assert.equal(topName(r), '나');
});

test('같은 글은 하나로, 한 사람의 여러 글은 한 이름으로 묶고, 함께 읽은 이름을 크게 씁니다', () => {
  const film = toFilm(result('q', { a: [N('kim', 222000000001), N('kim', 222000000002), N('lee')], b: ['https://m.blog.naver.com/kim/222000000001?x=1', 'https://cafe.naver.com/a/1'], c: ['https://cafe.naver.com/b/2'], d: [] }));
  const [kim, lee] = film.credits[0].people;
  assert.deepEqual([kim.id, kim.works.length, kim.big, kim.ais.length], ['kim', 2, true, 2]);
  assert.equal(lee.big, false);
  const cafe = film.credits.find(c => c.job === '대사').people;
  assert.equal(cafe.length, 1); assert.equal(cafe[0].works.length, 2); assert.equal(cafe[0].big, false, '서로 다른 글을 읽었으면 크게 쓰지 않습니다');
  assert.equal(film.works, 5); assert.equal(film.solo, 3);
});

test('답하지 못한 AI는 목소리에 넣지 않습니다', () => {
  const r = result('q', { a: [N('kim')], b: [] });
  r.responses[1].status = 'failed';
  assert.deepEqual(toFilm(r).voices.map(v => v.ai), ['ChatGPT']);
});

test('숨긴 사람은 명단에도 셈에도 없습니다', () => {
  for (const hide of ['naver/kim', 'https://m.blog.naver.com/Kim/1', 'blog.naver.com/kim']) {
    const film = toFilm(result('q', { a: [N('kim'), N('lee')] }), { hidden: hiddenSet([hide]) });
    assert.deepEqual(peopleOf(film).map(p => p.id), ['lee'], hide);
    assert.equal(film.works, 1);
  }
});

test('알아낸 이름과 해를 씁니다', () => {
  const film = toFilm(result('q', { a: ['https://youtu.be/Zr3jJkJkHRA', N('kim')] }), { names: { 'youtube:Zr3jJkJkHRA': { name: '식물 채널', id: '@plant' }, 'naver/kim': { name: '김 씨의 방' } }, years: { 'naver/kim/222137800253': 2020 } });
  assert.deepEqual(peopleOf(film).map(p => [p.name, p.person, p.works[0].year]), [['김 씨의 방', 'naver/kim', 2020], ['식물 채널', 'youtube/@plant', null]]);
});

const week = [
  result('q1', { a: [N('kim', 222000000001), 'https://namu.wiki/w/a'], b: [N('kim', 222000000001)], c: [N('kim', 222000000001)], d: [] }),
  result('q2', { a: [N('kim', 222000000001), N('lee', 221000000009)], d: [] }),
  result('q3', { a: [N('kim', 222000000005), 'https://park.tistory.com/1'], b: ['https://park.tistory.com/1'], d: ['https://namu.wiki/w/b'] }),
  result('q4', { a: ['https://park.tistory.com/2'], d: [] }),
];

test('이번 주의 지문은 글쓴이별로 서로 다른 질문을 세고 AI마다 출처 없는 답을 셉니다', () => {
  const films = week.map(r=>toFilm(r));
  const a = frequent(films, films[0].week);
  assert.equal(a.total,3);
  assert.equal(a.leaders.length,1);
  assert.equal(a.leaders[0].person,'naver/kim');
  assert.equal(a.leaders[0].films.length,3);
  assert.equal(a.leaders[0].articles.size,2);
  assert.deepEqual(a.silent.find(s=>s.ai==='Claude'),{ai:'Claude',answers:4,silent:3});
});
test('공동 최다는 모두 싣고 여럿이 쓰는 곳은 개인으로 세지 않습니다',()=>{
  const a = frequent([toFilm(plants)]);
  assert.equal(a.leaders.length,7);
  const none = frequent([toFilm(result('q',{a:['https://namu.wiki/w/a']}))]);
  assert.deepEqual(none.leaders,[]);
});
test('고르기: 혼자 쓴 글 셋, 맡은 일 셋, 카테고리를 돌아가며', () => {
  const good = (slug, cat, extra = []) => toFilm(result(slug, { a: [N(slug + 'x'), N(slug + 'y'), N(slug + 'z'), 'https://namu.wiki/w/' + slug, 'https://cafe.naver.com/a/' + slug, ...extra], d: [] }, { categories: [cat] }));
  const thin = toFilm(result('thin', { a: [N('one')] }));
  const films = [good('p1', 'products-a'), good('p2', 'products-b'), good('p3', 'products-c'), good('s1', 'services-a', ['https://x.kr/풍수']), thin];
  assert.equal(fits(thin), false); assert.equal(jobCount(films[0]), 3);
  const got = pick(films, { max: 2 });
  assert.equal(got.first.slug, 's1'); assert.match(got.first.why, /「풍수」/);
  assert.deepEqual(new Set(got.films.map(f => f.categories[0].split('-')[0])), new Set(['products', 'services']));
  assert.equal(pick(films).films.length, 4);
  assert.equal(pick([thin]).loose, true);
});

test('글 제목의 웹 기호를 글자로 풉니다', () => {
  assert.equal(splitTitle('&quot;아무도 아닌 존재&quot; &#39;국립공원&#39; A &amp; B &#x27;끝&#x27;').title, '"아무도 아닌 존재" \'국립공원\' A & B \'끝\'');
  assert.equal(splitTitle('&lt;기생충&gt; &amp;quot;후기&amp;quot;').title, '<기생충> "후기"');
  assert.equal(splitTitle('R&D 예산과 AT&T; 이야기').title, 'R&D 예산과 AT&T; 이야기');
});

test('글 제목의 그림 글자는 옮기지 않습니다', () => {
  assert.equal(splitTitle('💼 중장년 대상 국비지원 자격증 BEST 5').title, '중장년 대상 국비지원 자격증 BEST 5');
  assert.equal(splitTitle('제주 3일🌊👨‍👩‍👧 가족 여행 1️⃣ 첫날 🇰🇷').title, '제주 3일 가족 여행 1 첫날');
  assert.equal(splitTitle('# Culture & Tourism').title, 'Culture & Tourism');
  assert.equal(splitTitle('#제주 #여행 후기').title, '#제주 #여행 후기');
  assert.equal(splitTitle('ABC® 7가지 ™ # 정리').title, 'ABC® 7가지 ™ # 정리');
});

test('우리말 수와 조사', () => {
  assert.deepEqual([1, 9, 17, 20, 21, 99].map(count), ['한', '아홉', '열일곱', '스무', '스물한', '아흔아홉']);
  assert.equal(pieces(120), '120편');
  assert.equal(readBy(['구글 AI 개요', 'Gemini']), '구글 AI 개요와 Gemini가 읽었습니다');
  assert.equal(readBy(['네이버 AI 브리핑']), '네이버 AI 브리핑이 읽었습니다');
  assert.equal(readBy(['ChatGPT', 'Claude', '네이버 AI탭']), 'ChatGPT, Claude와 네이버 AI탭이 읽었습니다');
  assert.deepEqual([toward('티스토리'), toward('네이버 카페의 글'), toward('유튜브 영상')], ['티스토리로', '네이버 카페의 글로', '유튜브 영상으로']);
  assert.equal(closed('Microsoft Copilot'), true);
  assert.equal(readBy(['Naver AI Briefing']), 'Naver AI Briefing이 읽었습니다');
  assert.equal(readBy(['Google']), 'Google이 읽었습니다');
  assert.equal(toward('Google'), 'Google로');
  assert.equal(closed('Naver Blog'), false);
  assert.equal(closed('YouTube'), false);
  // 캠프, 블루호스트, 깃허브처럼 끝소리에 모음이 붙는 이름과 괄호가 딸린 이름입니다.
  for (const name of ['DataCamp', 'Bluehost', 'Microsoft', 'GitHub', 'Spreadsheet', '엔데버(NDEAVOR) (기업 행사 대행사)', '캔바 (Canva)']) assert.equal(closed(name), false, name);
  for (const name of ['TickTick', 'Slack', 'WhatsApp', 'Python', 'Reddit', '파이썬 (Python)', '랙돌(Ragdoll)']) assert.equal(closed(name), true, name);
  assert.equal(nextOpen('2026-12-20'), '2027-01-03'); assert.equal(weekday('2027-01-03'), '일요일');
});

test('출처를 모두 단 AI에게는 0편이라고 쓰지 않고, 천이 넘는 수에는 쉼표를 넣는다', () => {
  assert.equal(silence({ ai: 'Naver AI Briefing', answers: 1114, silent: 0 }), 'Naver AI Briefing은 대답 1,114편에 모두 출처를 달았습니다.');
  assert.equal(silence({ ai: 'Claude Haiku 5.5', answers: 1115, silent: 130 }), 'Claude Haiku 5.5는 대답 1,115편 가운데 130편에 출처를 달지 않았습니다.');
});

test('마지막 대사는 개인 글쓴이를 셋 이상 인용한 대답에서 먼저 고르고, 거기에 쓸 문장이 없을 때만 다른 대답으로 갑니다', () => {
  const entities = [{ name: '몬스테라', rank: 1 }], good = '거실에는 몬스테라가 가장 무난합니다.', other = '몬스테라는 초보자가 기르기에 참 좋습니다.';
  const cites = { a: [], b: [N('kim'), N('lee', 222137800254), N('park', 222137800255)], d: [N('choi', 222137800256)] };
  const from = text => toFilm(result('q', cites, { entities, text })).line;
  assert.equal(from({ a: good, b: other, d: good }).ai, 'Gemini');
  assert.equal(from({ a: good, b: '네.', d: other }).ai, 'Claude');
  assert.equal(from({ a: good, b: '네.', d: '네.' }).ai, 'ChatGPT');
});

test('질문 화면은 다른 AI의 문장을 지문 위에 얹지 않습니다', () => {
  const entities = [{ name: '몬스테라 화분', rank: 1 }], good = '거실에는 몬스테라 화분이 가장 무난합니다.';
  const cites = { a: [], b: [N('kim'), N('lee', 222137800254), N('park', 222137800255)] };
  const show = text => {
    const film = toFilm(result('q', cites, { entities, text }));
    const people = new Map(peopleOf(film).map(p => [p.person, { key: p.person, weeks: [] }]));
    return filmPage({ week: '2026-12-20', people, categories: {}, preload: [], css: '', base: '', url: 'http://localhost' }, film);
  };
  const apart = show({ a: good, b: '네.' }), same = show({ a: '네.', b: good });
  assert.ok(!apart.includes(good));
  assert.match(apart, /아래는 Gemini의 대답이 인용한 글쓴이의 지문입니다/);
  assert.ok(same.includes(good));
  assert.match(same, /Gemini의 대답에서 한 문장을 옮겼습니다\. 아래는 이 대답이 인용한/);
});

test('웹 기호와 풀린 한글, 문서 파일 이름이 화면에 그대로 나오지 않습니다', () => {
  assert.deepEqual(sentences('무속 신앙을 좋아한다면 &lt;파묘&gt;가 좋습니다.'), ['무속 신앙을 좋아한다면 <파묘>가 좋습니다.']);
  assert.deepEqual(sentences('가을 웹진입니다.'.normalize('NFD')), ['가을 웹진입니다.']);
  assert.equal(splitTitle('좋은데이 웹진'.normalize('NFD')).title, '좋은데이 웹진');
  assert.equal(splitTitle('@@내지최종.indd').title, '');
});
