import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deal, readWeek } from '../src/week.mjs';
import { build, loadReal } from '../src/build.mjs';
import { Meter, createClient } from '../src/genrank.mjs';
import { createNames } from '../src/names.mjs';
import { politeFetch } from '../src/robots.mjs';
import { many } from './many.mjs';

test('카테고리를 돌아가며 늘어놓습니다', () => assert.deepEqual(deal([['a', 'b', 'c'], ['d'], ['e', 'a']]), ['a', 'd', 'e', 'b', 'c']));

test('오늘 몫을 다 썼으면 아무것도 바꾸지 않고 조용히 마칩니다', async t => {
  const data = await mkdtemp(join(tmpdir(), 'credits-')); t.after(() => rm(data, { recursive: true }));
  const fetch = async () => assert.fail('몫이 없는데 물었습니다'), meter = new Meter({ file: join(data, 'quota.json'), perDay: 0 });
  const got = await readWeek({ client: createClient({ key: 'k', dir: data, fetch, meter }), data, log() {} });
  assert.equal(got.changed, false);
});

test('새 주를 이틀에 나눠 받고, 그 자료로 화면을 만듭니다', async t => {
  const data = await mkdtemp(join(tmpdir(), 'credits-')); t.after(() => rm(data, { recursive: true }));
  const results = many(['2026-12-20']).weeks[0].results, tops = ['products', 'services', 'places', 'houseplants'], opened = [];
  const json = body => new Response(JSON.stringify(body));
  const fetch = async url => {
    const u = new URL(url); opened.push(u.host + u.pathname);
    if (u.pathname.endsWith('/runs')) return json({ runs: [{ week_start: '2026-12-20', status: 'completed' }] });
    if (u.pathname.endsWith('/categories')) return json({ categories: [...tops.map(key => ({ key, name_ko: '이름 ' + key, parent_key: null, questions: 3 })), { key: 'products-camera', name_ko: '카메라', parent_key: 'products', questions: 1 }] });
    if (u.pathname.endsWith('/questions/results')) return json({ results: results.filter(r => u.searchParams.get('slugs').split(',').includes(r.question.slug)) });
    const key = /categories\/([^/]+)\/questions/.exec(u.pathname)?.[1];
    if (key) return json({ questions: results.filter(r => r.question.categories[0].startsWith(key)).map(r => ({ slug: r.question.slug, status: 'active' })) });
    if (u.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /admin');
    if (u.pathname === '/oembed') return json({ author_name: '채널', author_url: 'https://www.youtube.com/@ch' });
    return new Response('<rss><channel><title>방 이름</title></channel></rss>');
  };
  let now = Date.parse('2026-12-24T03:00:00Z');
  const day = () => readWeek({ client: createClient({ key: 'k', dir: data, fetch, meter: new Meter({ file: join(data, 'quota.json'), perDay: 12, now: () => now }) }), data, names: createNames({ fetch, polite: politeFetch({ fetch, wait: 0 }), naver: {} }), log() {} });
  const one = await day();
  assert.equal(one.saved, 6, '하루 몫 12에서 목록 여섯 번을 뺀 만큼 받습니다'); assert.equal(one.left, 6); assert.equal(one.changed, true);
  now += 86400e3;
  const two = await day();
  assert.deepEqual([two.saved, two.left], [6, 0]);
  now += 86400e3; opened.length = 0;
  await day();
  assert.ok(opened.every(o => o.endsWith('/runs') || !o.includes('genrank.com')), '받은 것은 다시 받지 않습니다');
  assert.ok(opened.every(o => !/blog\.naver\.com/.test(o)));

  await writeFile(join(data, 'hidden.json'), '["tistory/haneul"]');
  const { files } = await build({ source: await loadReal(data), out: join(data, 'dist'), data, url: 'https://example.com', contact: 'a@example.com', og: false, faces: false, log() {} });
  assert.ok(![...files.values()].some(f => String(f).includes('haneul.tistory.com')));
  assert.ok(!String(files.get('/index.html')).includes('시험 자료')); assert.ok([...files].some(([p,h])=>p.startsWith('/p/tistory/') && String(h).includes('방 이름')));
  assert.ok(files.has('/c/products-camera/index.html')); assert.match(String(files.get('/c/products-camera/index.html')), /카메라/);
});
