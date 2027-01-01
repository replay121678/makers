import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readWeek } from '../src/week.mjs';
import { build, loadReal } from '../src/build.mjs';
import { Meter, createClient } from '../src/genrank.mjs';
import { questions } from '../src/borrow.mjs';
import { toyQuestions } from '../src/toys.mjs';
import { cards } from './cards.mjs';

test('오늘 몫을 다 썼으면 아무것도 바꾸지 않고 조용히 마칩니다', async t => {
  const data = await mkdtemp(join(tmpdir(), 'borrow-')); t.after(() => rm(data, { recursive: true }));
  const fetch = async () => assert.fail('몫이 없는데 물었습니다'), meter = new Meter({ file: join(data, 'quota.json'), perDay: 0 });
  const got = await readWeek({ client: createClient({ key: 'k', dir: data, fetch, meter }), data, log() {} });
  assert.equal(got.changed, false);
});

test('새 주를 이틀에 나눠 받고, 그 자료로 화면을 만듭니다', async t => {
  const data = await mkdtemp(join(tmpdir(), 'borrow-')); t.after(() => rm(data, { recursive: true }));
  const week = '2026-12-20', asked = [];
  const rows = [...JSON.parse(await readFile('fixture/borrow.json','utf8')), ...JSON.parse(await readFile('fixture/toys.json','utf8'))];
  const results = rows.map(r=>({...r,week_start:week}));
  const expected = {
    case:'budget-friendly-suitcases-ko', beam:'budget-projectors-ko',
    dry:'home-air-best-humidity', brazier:'home-grills-best-charcoal-grill-2', grill:'home-grills-best-gas-grill',
    drill:'home-tools-best-cordless-drill', guitar:'music-best-general-4', tent:'sports-camping-best-general'
  };
  const toyExpected = { school:'baby-boardgames-best-general', five:'baby-boardgames-best-toddler-boardgames-2',
    family:'board-games-families-kids-ko', sound:'baby-toys-best-sensory-toys-2' };
  assert.deepEqual([questions,toyQuestions],[expected,toyExpected]);
  const all = [...Object.values(questions),...Object.values(toyQuestions)];
  const fetch = async (url,{headers}) => {
    assert.equal(headers.authorization,'Bearer k');
    assert.equal(url.searchParams.get('language'),'ko');
    assert.equal(url.origin,'https://www.genrank.com');
    if (url.pathname === '/api/v2/runs') return Response.json({runs:[
      {status:'completed',scope:'regional',week_start:'2026-12-27'},
      {status:'running',week_start:'2026-12-28'},
      {status:'completed',week_start:week}
    ]});
    assert.equal(url.pathname,'/api/v2/questions/results');
    const ids = url.searchParams.get('slugs').split(',');
    asked.push(...ids);
    return Response.json({results:results.filter(r=>ids.includes(r.question.slug))});
  };
  let now = Date.parse('2026-12-24T03:00:00Z');
  const day = () => readWeek({client:createClient({key:'k',dir:data,fetch,
    meter:new Meter({file:join(data,'quota.json'),perDay:7,now:()=>now})}),data,log(){}});
  const one = await day();
  assert.deepEqual([one.saved,one.left,one.ready,one.changed],[6,6,false,true]);
  now += 86400e3;
  const two = await day();
  assert.deepEqual([two.saved,two.left,two.ready],[6,0,true]);
  assert.deepEqual(asked,all);
  now += 86400e3;
  assert.equal((await day()).changed,false);
  assert.deepEqual(asked,all,'받은 것은 다시 받지 않습니다');
  const { files } = await build({ source:await loadReal(data), out:join(data,'dist'), data, cards, url:'https://example.com', faces:false,localCards:true,log(){} });
  for (const [kind,slug] of Object.entries(expected)) {
    const html = files.get('/'+kind+'/index.html');
    assert.ok(html.includes('https://www.genrank.com/ko-kr/q/'+slug));
    assert.doesNotMatch(html,/시험 자료/);
  }
  for (const slug of Object.values(toyExpected)) assert.ok(files.get('/how/index.html').includes('https://www.genrank.com/ko-kr/q/'+slug));
  assert.equal(JSON.parse(await readFile(join(data,'dist.json'),'utf8'))['index.html'],Buffer.byteLength(files.get('/index.html')));
});
