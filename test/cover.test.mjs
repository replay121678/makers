import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { build, plan } from '../src/build.mjs';
import { coverNotes, dated, editionSeed, eligible, plain, types } from '../src/notes.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { many } from './many.mjs';

const MODELS = ['ChatGPT', 'Claude', 'Gemini', '구글 AI 개요', '네이버 AI 브리핑', '네이버 AI탭']
  .map((name, i) => ({ model_id: 'm' + i, name }));

const makeSource = (entries, { week = '2026-12-27', models = MODELS.slice(0, 2), questions } = {}) => {
  const qs = questions || [{
    slug: 'q-0',
    text: '거실 식물 추천해 줘',
    categories: ['houseplants'],
    responses: [{
      model_id: models[0].model_id,
      status: 'ok',
      response_text: entries.filter(e => e.called).map(e => e.id + '의 글이 도움이 됐습니다.').join(' ') || '거실에는 몬스테라가 가장 무난합니다.',
      entities: [{ name: '몬스테라', rank: 1 }],
      citations: entries.map((e, i) => ({
        url: `https://blog.naver.com/${e.id}/${222000000000 + i}`,
        title: e.title ?? '',
      })),
    }],
  }];
  return {
    weeks: [{ week, results: qs.map(q => ({ question: { slug: q.slug, text: q.text, categories: q.categories || ['life'] }, week_start: week, models, responses: q.responses })) }],
    names: {},
    years: {},
    pairs: [],
    categories: { houseplants: '실내 식물', life: '생활' },
    test: true,
  };
};

async function buildSite(t, source, { hidden, url = 'https://example.test', faces = false } = {}) {
  const data = await mkdtemp(join(tmpdir(), 'cover-'));
  t.after(() => rm(data, { recursive: true, force: true }));
  if (hidden) await writeFile(join(data, 'hidden.json'), JSON.stringify(hidden));
  const out = join(data, 'site');
  const res = await build({ source, data, out, url, og: false, faces, max: Infinity, log() {} });
  return { ...res, data, out };
}

test('eligible, dated, plain, editionSeed 규칙이 뜻 그대로 동작합니다', () => {
  assert.equal(eligible('새로 만난 고전 영화'), true);
  assert.equal(eligible('나를 위한 바다낚시'), true);
  // 금지어, 연락처, 손상 문자, 이모지, 한글 없음은 거릅니다.
  for (const bad of [
    '고혈압 낮추는 식단', '임신 초기 증상 정리', '우울할 때 읽는 책', '주식 투자 입문',
    '비트코인 시세 분석', '소주와 맥주 궁합', '대통령 선거 일정', '이재명 관련 기사',
    '블로그 https://example.com 안내', '문의 test@example.com 주세요', '전화 010-1234-5678 안내',
    '강남구 테헤란로 123번길 안내', '깨진 글자 \uFFFD 포함', '봄 소풍 🌸 후기', 'Only English Title',
    '숫자 1234567 연속',
  ]) assert.equal(eligible(bad), false, bad);

  // 날짜·생략·번호가 붙은 제목을 구별합니다.
  for (const d of ['2026년 추천 책', '12월 여행 기록', '올해의 영화', '크리스마스 선물', '말줄임…', '1. 첫 번째 기록', '끝이 잘린 제목...'])
    assert.equal(dated(d), true, d);
  assert.equal(dated('새로 만난 고전 영화'), false);

  assert.equal(plain('거실 화분 추천 - 네이버 블로그'), '거실 화분 추천');
  assert.equal(plain('봄날의 산책 | 티스토리'), '봄날의 산책');
  assert.equal(plain('책상 정리 : 브런치스토리'), '책상 정리');
  assert.equal(plain('개발 일지 · velog'), '개발 일지');
  assert.equal(editionSeed('2026-12-27'), 20261227);
  assert.throws(() => editionSeed('2026-02-30'));
});

test('이번 주 사람만 한 사람에 한 편씩 고르고, 같은 날짜면 언제나 같은 차례이며 붉은 줄 규칙을 따릅니다', () => {
  const s = makeSource([
    { id: 'alpha', title: '새로 만난 고전 영화 - 네이버 블로그' },
    { id: 'beta', title: '나를 위한 바다낚시' },
    { id: 'gamma', title: '캠핑 화로대 완벽 비교 분석', called: true },
    { id: 'delta', title: '여름 바다 산책 기록', called: true },
    { id: 'omega', title: '주식 투자 정리' },
  ]);
  // 지난주에만 있던 사람은 표지 각주에 넣지 않습니다.
  s.weeks.push({
    week: '2026-12-20',
    results: [{
      question: { slug: 'old-q', text: '지난주 질문', categories: ['life'] },
      week_start: '2026-12-20',
      models: MODELS.slice(0, 1),
      responses: [{ model_id: 'm0', status: 'ok', response_text: '답입니다.', entities: [], citations: [{ url: 'https://blog.naver.com/pastonly/123456', title: '지난주만의 글 제목' }] }],
    }],
  });
  // 한 사람의 글이 두 편이면 한 편만 씁니다.
  s.weeks[0].results[0].responses[0].citations.push({ url: 'https://blog.naver.com/alpha/222000000999', title: '알파의 두 번째 글' });

  const show = plan(s);
  const a = coverNotes(show, {});
  const b = coverNotes(show, {});
  assert.deepEqual(a, b);
  assert.equal(a.total, show.facts.people);
  assert.equal(a.total, 5);
  assert.equal(a.top.length + a.lens.length, 5);
  assert.equal(a.red.key, 'naver/gamma', '여럿이면 calledWho 첫 번째를 붉은 줄로 고릅니다');
  assert.ok(!a.top.some(p => p.key === 'naver/gamma'));
  assert.ok(!JSON.stringify(a).includes('pastonly'));
  assert.ok(!JSON.stringify(a.json).includes('주식 투자 정리'), '제목을 싣지 않은 사람은 /notes.json에도 없습니다');

  // 날짜가 다르면 셔플 시드가 달라집니다.
  const rows = Array.from({ length: 30 }, (_, i) => ({ row: i, id: 'naver/u' + i, who: 'u' + i, title: `우리 동네 작은 책방 이야기 ${i}`, called: false }));
  const r1 = types({ measured: '2026-12-20', story: {} }, rows).order.map(p => p.id);
  const r2 = types({ measured: '2026-12-27', story: {} }, rows).order.map(p => p.id);
  assert.notDeepEqual(r1, r2);

  // ref의 quote.id 우선순위도 그대로 지킵니다.
  const r3 = types({
    measured: '2026-12-27',
    story: { quote: { id: 'second' }, calledWho: ['naver/first', 'naver/second'] },
  }, [
    { row: 0, id: 'naver/first', who: 'first', title: '첫 번째 글', called: true },
    { row: 1, id: 'naver/second', who: 'second', title: '두 번째 글', called: true },
  ]);
  assert.equal(r3.red.id, 'naver/second');
});

test('0명, 1명(불림·안 불림), 여러 명(0명·1명·여럿 불림)의 문장과 링크와 줄 수 합이 모두 맞습니다', async t => {
  // 0명: 옛 coverArt 0명 문장, 각주와 물결 없음
  const zeroSrc = makeSource([], {
    questions: [{
      slug: 'only-org', text: '신문사만 있는 질문', categories: ['life'],
      responses: [{ model_id: 'm0', status: 'ok', response_text: '답입니다.', entities: [], citations: [{ url: 'https://www.hani.co.kr/arti/2024/01/01/1.html', title: '기사' }] }],
    }],
  });
  const zero = (await buildSite(t, zeroSrc)).files;
  const zeroHtml = zero.get('/index.html');
  assert.ok(zeroHtml.includes('이번 측정에서 AI의 대답에'));
  assert.ok(zeroHtml.includes('한 명도 없었습니다.'));
  assert.ok(zeroHtml.includes('href="/find/"'));
  assert.ok(zeroHtml.includes('출처: GenRank.com'));
  assert.ok(!zeroHtml.includes('<ol id="notes"'));
  assert.ok(!zeroHtml.includes('<canvas id="ink"'));
  assert.ok(!zeroHtml.includes('id="one"'));
  assert.ok(!zeroHtml.includes('id="lead"'));
  assert.ok(!zero.has('/wall.png') && !zero.has('/wall.svg'));

  // 1명 (안 불림, 제목 있음): 1 readable + 0 tide = 1, 붉은 글 없음
  const onePlain = (await buildSite(t, makeSource([{ id: 'solo1', title: '오래된 동네 서점 산책' }]))).files.get('/index.html');
  assert.ok(onePlain.includes('각주는 1명이 썼습니다.'));
  assert.ok(onePlain.includes('쓴 사람입니다.'));
  assert.ok(onePlain.includes('<sup>1</sup>') && !onePlain.includes('<sup>2</sup>'));
  assert.ok(!onePlain.includes('id="one"') && !onePlain.includes('id="lead"'));
  const onePlainData = JSON.parse(onePlain.match(/id="tide-data"[^>]*>([^<]+)/)[1]);
  assert.equal((onePlain.match(/class="note"/g) || []).length + onePlainData.lens.length, 1);

  // 1명 (불림, 제목 있음): 0 readable + 1 tide = 1, 붉은 제목 -> 사람 화면, 한 명 -> 질문 화면
  const oneCalled = (await buildSite(t, makeSource([{ id: 'solo2', title: '캠핑 화로대 완벽 비교 분석', called: true }]))).files.get('/index.html');
  assert.ok(oneCalled.includes('각주는 1명이 썼습니다.'));
  assert.ok(oneCalled.includes('id="one"') && oneCalled.includes('id="lead"'));
  assert.ok(oneCalled.includes('<b><a href="/p/naver/solo2/">캠핑 화로대 완벽 비교 분석</a></b>'));
  assert.ok(oneCalled.includes('대답에 아이디가 적힌 사람은 <a class="cover-credit" href="/q/q-0/">한 명</a>입니다.'));
  const oneCalledData = JSON.parse(oneCalled.match(/id="tide-data"[^>]*>([^<]+)/)[1]);
  assert.equal((oneCalled.match(/class="note"/g) || []).length + oneCalledData.lens.length, 1);
  assert.equal(oneCalledData.red, 0);

  // 여러 명, 0명 불림: 붉은 글/줄/선 없음
  const multiNone = (await buildSite(t, makeSource([
    { id: 'w1', title: '봄날의 한강 공원 산책' },
    { id: 'w2', title: '가을 숲속의 작은 찻집' },
    { id: 'w3', title: '겨울 바다를 걷는 시간' },
    { id: 'w4', title: '주식 투자 입문' },
  ]))).files;
  const multiNoneHtml = multiNone.get('/index.html');
  assert.ok(multiNoneHtml.includes('각주는 4명이 썼습니다.'));
  assert.ok(!multiNoneHtml.includes('id="one"') && !multiNoneHtml.includes('id="lead"'));
  const multiNoneData = JSON.parse(multiNoneHtml.match(/id="tide-data"[^>]*>([^<]+)/)[1]);
  assert.equal((multiNoneHtml.match(/class="note"/g) || []).length + multiNoneData.lens.length, 4);
  assert.equal(multiNoneData.red, -1);
  assert.ok(!multiNone.get('/notes.json').includes('주식 투자 입문'));

  // 여러 명, 1명 불림 (두 번째 질문에서 불림): 한 명 링크가 그 질문 화면으로 갑니다.
  const multiOne = (await buildSite(t, makeSource([], {
    questions: [
      {
        slug: 'first-q', text: '첫 질문', categories: ['life'],
        responses: [{
          model_id: 'm0', status: 'ok', response_text: '일반 대답입니다.', entities: [],
          citations: [
            { url: 'https://blog.naver.com/p1/100001', title: '봄날의 한강 공원 산책' },
            { url: 'https://blog.naver.com/p2/100002', title: '가을 숲속의 작은 찻집' },
          ],
        }],
      },
      {
        slug: 'called-q', text: '캠핑 화로대 추천해 줘', categories: ['life'],
        responses: [{
          model_id: 'm0', status: 'ok', response_text: '캠핑은 campable의 분석이 꼼꼼합니다.', entities: [],
          citations: [{ url: 'https://brunch.co.kr/@campable/1', title: '캠핑 화로대 완벽 비교 분석' }],
        }],
      },
    ],
  }))).files.get('/index.html');
  assert.ok(multiOne.includes('<b><a href="/p/brunch/campable/">캠핑 화로대 완벽 비교 분석</a></b>'));
  assert.ok(multiOne.includes('대답에 아이디가 적힌 사람은 <a class="cover-credit" href="/q/called-q/">한 명</a>입니다.'));
  assert.ok(multiOne.replace(/<[^>]+>/g, '').includes('질문 2개에 AI 한 종이 내놓은 대답 2편을 읽고 셌습니다. 출처: GenRank.com'));

  // 여러 명, 3명 불림: 링크가 /found/로 갑니다.
  const multiMany = (await buildSite(t, makeSource([
    { id: 'c1', title: '봄날의 한강 공원 산책', called: true },
    { id: 'c2', title: '가을 숲속의 작은 찻집', called: true },
    { id: 'c3', title: '겨울 바다를 걷는 시간', called: true },
    { id: 'n1', title: '주말에 찾아간 동네 서점' },
    { id: 'n2', title: '비 오는 날의 작은 박물관' },
  ]))).files.get('/index.html');
  assert.ok(multiMany.includes('대답에 아이디가 적힌 <a class="cover-credit" href="/found/">세 명</a> 가운데 한 명입니다.'));
  assert.ok(multiMany.includes('<b><a href="/p/naver/c1/">봄날의 한강 공원 산책</a></b>'));
});

test('글쓴이 9,000명에서도 첫 화면 HTML이 250KB를 넘지 않고, 읽히는 각주와 물결 줄의 합이 9,000입니다', async t => {
  const entries = Array.from({ length: 9000 }, (_, i) => ({
    id: 'writer' + i,
    title: i % 5 === 0 ? '' : `오래 걸어 찾아간 우리 동네 작은 서점과 골목길의 기록을 담은 글 ${i}`.slice(0, 50),
    called: i === 42,
  }));
  // 9,000명이 한 질문에 들어가도록 구성해 빌드 비용은 줄이고 표지 HTML 크기를 그대로 잽니다.
  const source = makeSource(entries);
  const { files } = await buildSite(t, source);
  const home = files.get('/index.html');
  const htmlBytes = Buffer.byteLength(home);
  assert.ok(htmlBytes <= 250000, '첫 화면 HTML ' + htmlBytes + '바이트');
  const data = JSON.parse(home.match(/id="tide-data"[^>]*>([^<]+)/)[1]);
  assert.equal((home.match(/class="note"/g) || []).length + data.lens.length, 9000);
});

test('외부 제목의 악성 문자를 막고, 숨긴 사람은 첫 화면과 /notes.json 어디에도 없습니다', async t => {
  const badTitle = '가나다 </script><script>alert(1)</script>" onclick="x';
  const source = makeSource([
    { id: 'evil', title: badTitle, called: true },
    { id: 'secretuser', title: '숨겨야 하는 비밀 제목입니다' },
    { id: 'ok1', title: '주말마다 찾아가는 동네 책방' },
    { id: 'ok2', title: '봄날의 한강 소풍 기록' },
    { id: 'ok3', title: '여름밤에 듣는 오래된 음반' },
  ]);
  const { files } = await buildSite(t, source, { hidden: ['naver/secretuser'] });
  const home = files.get('/index.html'), notesJson = files.get('/notes.json');
  assert.ok(!home.includes('<script>alert'));
  assert.ok(!notesJson.includes('<script>alert'));
  assert.ok(!home.includes('onclick="x'));
  assert.ok(home.includes('&lt;/script&gt;&lt;script&gt;'));
  assert.ok(!home.includes('secretuser') && !home.includes('숨겨야 하는 비밀'));
  assert.ok(!notesJson.includes('secretuser') && !notesJson.includes('숨겨야 하는 비밀'));
  const parsed = JSON.parse(notesJson);
  assert.ok(parsed.notes.some(([, title]) => title === badTitle));
});

test('하위 폴더 주소(site.url)와 로컬 WebKit(지연 로딩, 호버·클릭·실패, 크기 변경, 동작 줄이기, 스크립트 끄기, 4,648명 50자 붉은 글)을 확인합니다', async t => {
  const fiftyRed = '캠핑장 저녁마다 불을 피워 비교해 본 스테인리스 화로대 열두 가지의 튼튼함과 무게 총정리판';
  assert.equal(fiftyRed.length, 50);
  assert.equal(eligible(fiftyRed), true);

  // 1) 하위 폴더 + 소규모 자료: 호버(#peek), 미게재 줄 무반응, 클릭 이동, fetch 실패, no-JS, reduced-motion
  const smallSrc = makeSource([
    { id: 'top1', title: '봄날의 한강 공원 산책' },
    { id: 'top2', title: '가을 숲속의 작은 찻집' },
    { id: 'red1', title: fiftyRed, called: true },
    { id: 'bar1', title: '겨울 바다를 걷는 시간' },
    { id: 'bar2', title: '주말마다 찾아가는 동네 책방' },
    { id: 'bar3', title: '주식 투자 입문' },
  ]);
  const data = await mkdtemp(join(tmpdir(), 'cover-web-'));
  t.after(() => rm(data, { recursive: true, force: true }));
  const sub = join(data, 'makers');
  const { files } = await build({ source: smallSrc, data, out: sub, url: 'https://example.test/makers', og: false, faces: false, max: Infinity, log() {} });
  const home = files.get('/index.html');
  assert.ok(home.includes('href="/makers/find/"'));
  assert.ok(home.includes('href="/makers/p/naver/red1/"'));
  assert.ok(home.includes('href="/makers/q/q-0/"'));
  const notesData = JSON.parse(files.get('/notes.json'));
  assert.ok(notesData.notes.every(([href]) => href.startsWith('/makers/p/')));
  assert.ok(!files.get('/notes.json').includes('주식 투자 입문'));

  let notesHits = 0, failNotes = false;
  const server = await serve(data);
  const [orig] = server.listeners('request');
  server.off('request', orig);
  server.on('request', (req, res) => {
    if (req.url.split('?')[0] === '/makers/notes.json') {
      notesHits++;
      if (failNotes) { res.writeHead(500); res.end('error'); return; }
    }
    orig(req, res);
  });
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/makers/';
  const b = await pipeWebKit(1), run = b.evaluate;
  t.after(() => b.close());

  // 스크립트 끄기: 각주와 붉은 글이 읽히고 눌러집니다.
  await b.open(base, { width: 1280, height: 800, noJS: true, ready: "document.readyState==='complete'" });
  const noJs = await run(`({
    notes: [...document.querySelectorAll('#notes a')].map(a => [a.textContent, a.getAttribute('href'), a.offsetHeight > 0]),
    red: [document.querySelector('#one b a')?.textContent, document.querySelector('#one b a')?.getAttribute('href'), document.querySelector('#one .cover-credit')?.getAttribute('href')],
    canvasHidden: document.querySelector('#ink').offsetHeight === 0,
    leadHidden: document.querySelector('#lead').offsetHeight === 0,
  })`);
  assert.equal(noJs.notes.length, 2);
  assert.ok(noJs.notes.every(([, href, vis]) => href.startsWith('/makers/p/') && vis));
  assert.deepEqual(noJs.red, [fiftyRed, '/makers/p/naver/red1/', '/makers/q/q-0/']);
  assert.equal(noJs.canvasHidden, true);
  assert.equal(noJs.leadHidden, true);

  // 초기 진입 시 /notes.json을 받지 않습니다.
  notesHits = 0;
  await b.open(base, { width: 1280, height: 800, ready: "document.querySelector('#ink')?.dataset.ready==='1'" });
  assert.equal(notesHits, 0, '처음에는 /notes.json을 받지 않습니다');

  // 물결에 마우스를 올리면 /notes.json을 받고 #peek이 뜹니다. 클릭하면 글쓴이 화면으로 갑니다.
  const redPos = await run(`(()=>{
    const c = document.querySelector('#ink'), r = c.getBoundingClientRect();
    const lead = document.querySelector('#lead').getBoundingClientRect();
    return { x: lead.left + lead.width / 2, y: lead.bottom + 4, left: r.left, top: r.top };
  })()`);
  await run(`document.querySelector('#ink').dispatchEvent(new PointerEvent('pointermove', { clientX: ${redPos.x}, clientY: ${redPos.y}, bubbles: true })); true`);
  for (let i = 0; i < 40; i++) {
    if (await run("!document.querySelector('#peek').hidden")) break;
    await wait(50);
  }
  assert.equal(notesHits, 1, '호버할 때 /notes.json을 한 번만 받습니다');
  assert.ok((await run("document.querySelector('#peek').textContent")).includes(fiftyRed));
  await run(`document.querySelector('#ink').dispatchEvent(new MouseEvent('click', { clientX: ${redPos.x}, clientY: ${redPos.y}, bubbles: true })); true`);
  for (let i = 0; i < 40; i++) {
    if (await run("location.pathname === '/makers/p/naver/red1/'")) break;
    await wait(50);
  }
  assert.equal(await run('location.pathname'), '/makers/p/naver/red1/');

  // 제목을 싣지 않은 줄에 마우스를 올리면 #peek이 뜨지 않고 클릭해도 이동하지 않습니다.
  const unnamedOut = join(data, 'unnamed');
  const unnamedSrc = makeSource([
    { id: 'u1', title: '주식 투자 정리' },
    { id: 'u2', title: '비트코인 시세 분석' },
    { id: 'u3', title: '고혈압 식단 관리' },
  ]);
  const unnamedBuilt = await build({ source: unnamedSrc, data: join(data, 'udata'), out: unnamedOut, url: 'https://example.test/unnamed', og: false, faces: false, max: Infinity, log() {} });
  assert.deepEqual(JSON.parse(unnamedBuilt.files.get('/notes.json')), { notes: [] });
  await b.open('http://127.0.0.1:' + server.address().port + '/unnamed/', { width: 1280, height: 800, ready: "document.querySelector('#ink')?.dataset.ready==='1'" });
  await run(`(()=>{
    const r = document.querySelector('#ink').getBoundingClientRect();
    for (const x of [r.left + 80, r.left + 160, r.left + 260]) {
      document.querySelector('#ink').dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: r.top + 8, bubbles: true }));
      document.querySelector('#ink').dispatchEvent(new MouseEvent('click', { clientX: x, clientY: r.top + 8, bubbles: true }));
    }
    return true;
  })()`);
  await wait(150);
  assert.equal(await run("document.querySelector('#peek').hidden && location.pathname==='/unnamed/'"), true);

  // /notes.json 받기에 실패해도 화면은 멀쩡합니다.
  failNotes = true;
  await b.open(base, { width: 1280, height: 800, ready: "document.querySelector('#ink')?.dataset.ready==='1'" });
  await run(`document.querySelector('#ink').dispatchEvent(new PointerEvent('pointermove', { clientX: ${redPos.x}, clientY: ${redPos.y}, bubbles: true })); true`);
  await wait(150);
  assert.equal(await run("document.querySelector('#peek').hidden && document.querySelector('#ink').dataset.ready==='1'"), true);
  failNotes = false;

  // 움직임 줄이기 설정에서는 나타나는 애니메이션을 실행하지 않습니다.
  await b.open(base, {
    width: 1280, height: 800,
    init: `window.__animCalls = 0;
      const origMM = window.matchMedia;
      window.matchMedia = q => q.includes('prefers-reduced-motion') ? { matches: true, media: q, addEventListener(){}, removeEventListener(){} } : origMM(q);
      const origAnim = Element.prototype.animate;
      Element.prototype.animate = function(...a){ window.__animCalls++; return origAnim.apply(this, a); };`,
    ready: "document.querySelector('#ink')?.dataset.ready==='1'",
  });
  assert.equal(await run('window.__animCalls'), 0);

  // 2) 4,648명 + 50자 붉은 글: 1초 이내 그리기, 390/768/1280/1920 넘침·겹침 없음, 리사이즈 재그리기
  const bigEntries = Array.from({ length: 4648 }, (_, i) => ({
    id: 'w' + i,
    title: i === 93 ? fiftyRed : i % 7 === 0 ? '주식 투자 정리' : `주말마다 찾아가는 작은 도서관과 공원 산책 ${i}`,
    called: i === 93,
  }));
  const bigOut = join(data, 'big');
  await build({ source: makeSource(bigEntries), data: join(data, 'bigdata'), out: bigOut, url: 'http://localhost:4173/big', og: false, faces: true, localFonts: true, max: Infinity, log() {} });
  const bigBase = 'http://127.0.0.1:' + server.address().port + '/big/';
  const overlapCheck = `(()=>{
    const overflow = document.documentElement.scrollWidth > innerWidth;
    const rects = sel => [...document.querySelectorAll(sel)].map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
    const items = [
      ...rects('.front .bar a'),
      ...rects('#copy h1'),
      ...rects('#intro'),
      ...rects('#notes .note-t'),
      ...rects('#one b a'),
      ...rects('#one .cover-credit'),
      ...rects('#ink'),
      ...rects('.cover-foot'),
    ];
    const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const clashes = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (hit(items[i], items[j])) clashes.push([i, j, items[i].toJSON(), items[j].toJSON()]);
      }
    }
    const readable = document.querySelectorAll('#notes a').length;
    const bars = Number(document.querySelector('#ink').dataset.bars);
    return { overflow, clashes, readable, bars, total: readable + bars, canvasW: document.querySelector('#ink').width };
  })()`;

  for (const [w, h] of [[390, 844], [768, 800], [1280, 800], [1920, 1080]]) {
    await b.open(bigBase, {
      width: w, height: h,
      init: `window.__t0 = performance.now();`,
      ready: "document.querySelector('#ink')?.dataset.ready==='1' && document.fonts.status==='loaded'",
    });
    const elapsed = await run('performance.now() - window.__t0');
    assert.ok(elapsed < 1000, `${w}px 그리기 시간 ${elapsed}ms`);
    const info = await run(overlapCheck);
    assert.equal(info.overflow, false, `${w}px 가로 넘침`);
    assert.deepEqual(info.clashes, [], `${w}px 겹침: ` + JSON.stringify(info.clashes));
    assert.equal(info.total, 4648, `${w}px 각주+물결 수`);
    assert.equal(info.readable, 2, `${w}px 읽히는 각주는 2편만`);
  }

  // 창 크기가 바뀌면 캔버스를 다시 그립니다.
  const beforeW = await run("document.querySelector('#ink').width");
  await b.proxy('Emulation.setDeviceMetricsOverride', { width: 1024, height: 800, fixedLayout: false, deviceScaleFactor: 1 });
  await run("window.dispatchEvent(new Event('resize')); true");
  for (let i = 0; i < 30; i++) {
    if (await run(`document.querySelector('#ink').width !== ${beforeW}`)) break;
    await wait(50);
  }
  assert.notEqual(await run("document.querySelector('#ink').width"), beforeW);
});
