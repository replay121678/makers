import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanPairs, yearInUrl, yearOf } from '../src/dates.mjs';
import { allows, politeFetch } from '../src/robots.mjs';
import { Meter, QuotaSpent, createClient } from '../src/genrank.mjs';
import { createNames, readRss } from '../src/names.mjs';

const reply = (body, { status = 200, headers = {} } = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const folder = async t => { const dir = await mkdtemp(join(tmpdir(), 'credits-')); t.after(() => rm(dir, { recursive: true })); return dir; };

// 2020년 1월부터 달마다 하나씩, 번호는 달마다 1,000씩 커집니다.
const pairs = Array.from({ length: 36 }, (_, i) => [String(221000000000 + i * 1000), `${2020 + Math.floor(i / 12)}${String(i % 12 + 1).padStart(2, '0')}15`]);

test('날짜 어림: 두 짝 사이에 있고 해가 분명할 때만 적습니다', () => {
  assert.equal(yearOf(221000005500, pairs), 2020);
  assert.equal(yearOf(221000014000, pairs), 2021);
  assert.equal(yearOf(221000011500, pairs), null, '해가 바뀌는 때와 가깝습니다');
  assert.equal(yearOf(220000000000, pairs), null, '가장 이른 짝보다 앞입니다');
  assert.equal(yearOf(229000000000, pairs), null, '가장 늦은 짝보다 뒤입니다');
  assert.equal(yearOf(221000005500, pairs.slice(0, 7)), null, '짝이 모자랍니다');
  assert.equal(yearOf('글', pairs), null);
});
test('순서가 어긋난 짝은 버립니다', () => {
  const dirty = [...pairs, ['221000003500', '20291231'], ['1', '20200101'], ['221000004500', '날짜']];
  assert.equal(cleanPairs(dirty).length, pairs.length);
  assert.equal(yearOf(221000003600, dirty), 2020);
});
test('신문 주소의 날짜', () => {
  assert.equal(yearInUrl('https://a.com/news/2021/05/12/x'), 2021);
  assert.equal(yearInUrl('https://a.com/news/202105/12'), null);
});

test('robots.txt를 읽는 규칙', () => {
  const text = 'User-agent: badbot\nUser-agent: worse\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/open$\nDisallow: /*.rss\n';
  assert.equal(allows(text, 'badbot/1.0', '/'), false);
  assert.equal(allows(text, 'worse', '/a'), false);
  assert.equal(allows(text, 'credits-reader/1.0', '/a'), true);
  assert.equal(allows(text, 'credits-reader/1.0', '/private/x'), false);
  assert.equal(allows(text, 'credits-reader/1.0', '/private/open'), true);
  assert.equal(allows(text, 'credits-reader/1.0', '/b/x.rss'), false);
  assert.equal(allows('', 'credits-reader', '/x'), true);
});

test('막힌 사이트는 열지 않습니다', async () => {
  const opened = [];
  const fetch = async url => { opened.push(String(url)); const u = new URL(url); if (u.pathname !== '/robots.txt') return reply('본문'); return u.host === 'shut.com' ? reply('User-agent: *\nDisallow: /rss') : u.host === 'down.com' ? reply('', { status: 503 }) : reply('', { status: 404 }); };
  const polite = politeFetch({ fetch, wait: 0 });
  assert.equal(await polite('https://shut.com/rss'), null);
  assert.equal(await polite('https://down.com/rss'), null, 'robots.txt를 못 읽으면 막힌 것으로 봅니다');
  assert.equal(await (await polite('https://open.com/rss')).text(), '본문');
  await polite('https://open.com/two');
  assert.equal(await polite('https://blog.naver.com/kim/1'), null);
  assert.equal(await polite('https://m.blog.naver.com/kim/1'), null);
  assert.equal(await polite('https://rss.blog.naver.com/kim.xml'), null);
  assert.deepEqual(opened, ['https://shut.com/robots.txt', 'https://down.com/robots.txt', 'https://open.com/robots.txt', 'https://open.com/rss', 'https://open.com/two']);
});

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
    return reply({ results: url.searchParams.get('slugs').split(',').filter(s => s !== 'gone').map(slug => ({ question: { slug }, week_start: '2026-12-20', responses: [] })) });
  };
  const client = createClient({ key: 'grk_test', dir, fetch, sleep: async ms => { slept.push(ms); } });
  assert.deepEqual(await client.weeks(), ['2026-12-20']);
  assert.deepEqual(slept, [7000, 2000, 4000]);
  assert.deepEqual(await client.results('2026-12-20', ['a', 'b', 'gone']), { saved: 2, left: 0 });
  const before = asked.length;
  assert.deepEqual(await client.results('2026-12-20', ['a', 'b', 'gone']), { saved: 0, left: 0 });
  assert.equal(asked.length, before);
  assert.deepEqual((await readdir(join(dir, 'raw/2026-12-20/q'))).sort(), ['a.json', 'b.json', 'gone.json']);
  for (const f of ['quota.json', 'raw/2026-12-20/q/a.json']) assert.ok(!(await readFile(join(dir, f), 'utf8')).includes('grk_'), '키를 적지 않습니다');
});

test('API: 하루 몫이 다하면 받은 데까지만 두고, 틀린 키는 바로 알립니다', async t => {
  const dir = await folder(t);
  const fetch = async url => reply({ results: url.searchParams.get('slugs').split(',').map(slug => ({ question: { slug }, week_start: 'w' })) });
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

test('이름: 유튜브 oEmbed, 티스토리 RSS, 네이버 검색', async () => {
  const asked = [];
  const fetch = async url => {
    const u = new URL(url); asked.push(u.host + u.pathname);
    if (u.pathname === '/robots.txt') return reply('User-agent: *\nDisallow: /admin');
    if (u.pathname === '/oembed') return reply({ author_name: '초록 &amp; 거실', author_url: 'https://www.youtube.com/@Green', title: '큰 식물' });
    if (u.pathname === '/rss') return reply('<rss><channel><title><![CDATA[토카노의 방]]></title><item><title>식물</title><link>https://tokano.tistory.com/14</link><pubDate>Thu, 31 Dec 2020 20:00:00 +0000</pubDate></item></channel></rss>');
    return reply({ items: [{ title: '<b>거실</b> 화분', link: 'https://blog.naver.com/kim/222000000001', bloggername: '김 씨의 방', postdate: '20200601' }, { title: 'x', link: 'https://blog.naver.com/lee/223000000001', bloggername: 'y', postdate: '20230101' }] });
  };
  const names = createNames({ fetch, polite: politeFetch({ fetch, wait: 0 }), naver: { id: 'i', secret: 's' } });
  const video = { place: 'youtube', video: 'abcdefg', work: 'youtube:abcdefg' }, blog = { place: 'tistory', id: 'tokano', person: 'tistory/tokano', work: 'tistory/tokano/14' }, naver = { place: 'naver', id: 'kim', person: 'naver/kim', work: 'naver/kim/222000000001' };
  assert.equal((await names.find(video)).name, '초록 & 거실'); assert.equal((await names.find(video)).id, '@green');
  assert.equal((await names.find(blog)).name, '토카노의 방'); assert.equal(names.years['tistory/tokano/14'], 2021, '한국 시간으로 셉니다');
  assert.equal((await names.find(naver)).name, '김 씨의 방'); assert.equal(names.store['title:naver/kim/222000000001'].name, '거실 화분');
  assert.equal(names.pairs.length, 2);
  const n = asked.length; await names.find(video); await names.find(blog); assert.equal(asked.length, n, '한 번 알아낸 이름은 다시 묻지 않습니다');
  assert.ok(!asked.some(a => a.startsWith('blog.naver.com')));
  const shy = createNames({ fetch, naver: {} }), m = asked.length;
  assert.equal(await shy.find(naver), null); assert.equal(asked.length, m, '열쇠가 없으면 네이버에 묻지 않습니다');
  assert.equal(readRss('<rss></rss>').name, '');
});
