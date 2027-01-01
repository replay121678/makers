import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Meter, QuotaSpent, createClient } from '../src/genrank.mjs';

const reply = (body, { status = 200, headers = {} } = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const folder = async t => { const dir = await mkdtemp(join(tmpdir(), 'borrow-')); t.after(() => rm(dir, { recursive: true })); return dir; };

test('하루 몫과 1분 몫을 스스로 셉니다', async t => {
  const dir = await folder(t), file = join(dir, 'quota.json');
  let now = Date.parse('2026-12-24T01:00:00Z');
  const waits = [], sleep = async ms => { waits.push(ms); now += ms; };
  const meter = new Meter({ file, perMinute: 3, perDay: 5, now: () => now, sleep });
  for (let i = 0; i < 3; i++) await meter.take();
  assert.equal(waits.length, 0);
  await meter.take(2);
  assert.equal(waits.length, 1); assert.ok(waits[0] >= 60e3);
  await assert.rejects(meter.take(), QuotaSpent);
  assert.equal(await new Meter({ file, perDay: 5, now: () => now }).left(), 0, '다시 켜도 센 것을 잊지 않습니다');
  now = Date.parse('2026-12-24T15:00:01Z');
  assert.equal(await meter.left(), 5, '한국 시간 자정이 지나면 새 몫입니다');
  assert.deepEqual(new Meter({ now: () => Date.parse('2026-12-27T03:00:00Z') }).limits(), { minute: 10, day: 95, month: 9500 }, '일요일은 보통 키의 몫만 씁니다');
  await meter.heed(new Headers({ 'x-quota-remaining': '1' }));
  assert.equal(await meter.left(), 1);
});

test('API: 끝난 주만 읽고, 받은 답은 다시 받지 않고, 429와 5xx와 느림을 넘깁니다', async t => {
  const dir = await folder(t), asked = [], slept = [];
  let trouble = [reply({ code: 'RATE_LIMITED' }, { status: 429, headers: { 'retry-after': '7' } }), reply({ code: 'UNAVAILABLE' }, { status: 503 }), Object.assign(new Error('slow'), { name: 'TimeoutError' })];
  const fetch = async (url, { headers }) => {
    asked.push(url); assert.equal(headers.authorization, 'Bearer grk_test');
    const next = trouble.shift(); if (next instanceof Error) throw next; if (next) return next;
    if (url.pathname.endsWith('/runs')) return reply({ runs: [{ week_start: '2026-12-27', status: 'running' }, { week_start: '2026-12-20', status: 'completed', scope: 'national' }] });
    return reply({ results: url.searchParams.get('slugs').split(',').filter(s => s !== 'gone').map(slug => ({ question: { slug, text:slug }, week_start: '2026-12-20', responses: [{model_id:'ok',status:'ok',response_text:'답'}] })) });
  };
  const client = createClient({ key: 'grk_test', dir, fetch, sleep: async ms => { slept.push(ms); } });
  assert.deepEqual(await client.weeks(), ['2026-12-20']);
  assert.deepEqual(slept, [7000, 2000, 4000]);
  assert.deepEqual(await client.results('2026-12-20', ['a', 'b', 'gone']), { saved: 2, left: 1, failed:['gone'] });
  const before = asked.length;
  assert.deepEqual(await client.results('2026-12-20', ['a', 'b']), { saved: 0, left: 0 });
  assert.equal(asked.length, before);
  assert.deepEqual((await readdir(join(dir, 'raw/2026-12-20/q'))).sort(), ['a.json', 'b.json']);
  for (const f of ['quota.json', 'raw/2026-12-20/q/a.json']) assert.ok(!(await readFile(join(dir, f), 'utf8')).includes('grk_'), '키를 적지 않습니다');
});

test('API: 하루 몫이 다하면 받은 데까지만 두고, 틀린 키는 바로 알립니다', async t => {
  const dir = await folder(t);
  const fetch = async url => reply({ results: url.searchParams.get('slugs').split(',').map(slug => ({ question: { slug, text:slug }, week_start: 'w', responses: [{model_id:'ok',status:'ok',response_text:'답'}] })) });
  const client = createClient({ key: 'k', dir, fetch, meter: new Meter({ perDay: 15, now: () => Date.parse('2026-12-24T01:00:00Z') }) });
  assert.deepEqual(await client.results('w', Array.from({ length: 20 }, (_, i) => 'q' + i)), { saved: 15, left: 5 });
  let calls = 0;
  const wrong = createClient({ key: 'k', dir, fetch: async () => { calls++; return reply({ error: '모르는 키', code: 'UNAUTHORIZED' }, { status: 401 }); }, meter: new Meter() });
  await assert.rejects(wrong.get('/runs'), { code: 'UNAUTHORIZED' });
  assert.equal(calls, 1);
  const spent = createClient({ key: 'k', dir, fetch: async () => reply({ code: 'QUOTA_EXCEEDED' }, { status: 429 }), meter: new Meter() });
  await assert.rejects(spent.get('/runs'), QuotaSpent);
  assert.throws(() => createClient({ key: '' }), /GENRANK_API_KEY/);
});

test('평일에는 100개를 넘지 않고 서버가 더 줄인 몫도 다시 실행할 때 지킵니다',async t=>{
  const file=join(await folder(t),'quota.json'), now=()=>Date.parse('2026-12-24T01:00:00Z');
  const meter=new Meter({file,now});
  assert.equal(await meter.left(),100);
  assert.equal(await new Meter({perDay:999,now}).left(),100);
  for(let i=0;i<10;i++) await meter.take(10);
  await assert.rejects(meter.take(),QuotaSpent);
  assert.equal(await new Meter({file,now}).left(),0);
  const tomorrow=()=>now()+86400e3;
  await new Meter({file,now:tomorrow}).heed(new Headers({'x-quota-remaining':'2'}));
  assert.equal(await new Meter({file,now:tomorrow}).left(),2);
});
