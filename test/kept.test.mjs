// 한 번 공개한 주소가 사라지지 않는지 봅니다. 2026년 12월 28일에 같은 주의 대답이 더 오면서 화면 322개가 사라졌습니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../src/build.mjs';
import { keepShown, lostPages } from '../src/kept.mjs';
import { many } from './many.mjs';

const folder = async t => { const dir = await mkdtemp(join(tmpdir(), 'credits-')); t.after(() => rm(dir, { recursive: true })); return dir; };
const real = source => ({ ...source, test: false });
const make = (dir, source, more = {}) => build({ source: real(source), out: join(dir, 'dist'), data: join(dir, 'data'), url: 'https://example.com', contact: 'a@example.com', og: false, faces: false, log() {}, ...more });
const pagesOf = files => [...files.keys()].filter(p => p.endsWith('/index.html')).map(p => p.slice(1));
const few = (weeks, n) => ({ ...many(weeks), weeks: many(weeks).weeks.map((w, i) => i ? w : { ...w, results: w.results.slice(0, n) }) });

test('같은 주의 대답이 더 와도 앞서 공개한 주소가 모두 남습니다', async t => {
  const dir = await folder(t), data = join(dir, 'data');
  const before = pagesOf((await make(dir, few(['2026-12-20'], 4), { max: 3 })).files);
  await keepShown(data);
  const { files, show } = await make(dir, many(['2026-12-20']), { max: 3 });
  assert.equal(show.seasons[0].films.length, 3, '첫 화면을 도는 대답은 그대로 고른 만큼입니다');
  assert.deepEqual(lostPages(before, pagesOf(files)), []);
  // 적어 둔 것이 없으면 사라지는 자료인지 확인합니다. 그렇지 않으면 이 시험은 아무것도 보지 않습니다.
  await rm(join(data, 'published.json'));
  assert.ok(lostPages(before, pagesOf((await make(dir, many(['2026-12-20']), { max: 3 })).files)).length > 0);
});

test('새 주의 대답이 몇 편뿐이어도 지난 주에 공개한 주소가 남고, 그 화면에는 그 주의 측정일이 적힙니다', async t => {
  const dir = await folder(t), data = join(dir, 'data');
  const before = pagesOf((await make(dir, many(['2026-12-13']), { max: 3 })).files);
  await keepShown(data);
  const { files, show } = await make(dir, few(['2026-12-20', '2026-12-13'], 2), { max: 3 });
  assert.equal(show.week, '2026-12-20');
  assert.deepEqual(lostPages(before, pagesOf(files)), []);
  const old = [...files].filter(([p]) => /^\/c\/.+\/index\.html$/.test(p) && !['houseplants', 'products-office-chair'].some(c => p.includes(c)));
  assert.ok(old.length > 0);
  for (const [p, h] of old) { assert.match(String(h), /2026년 12월 13일 측정/, p); assert.doesNotMatch(String(h).replace(/<footer class="bottom">[\s\S]*/, ''), /12월 20일/, p); }
});

test('한 분야에 두 주의 대답이 섞이면 지난 주의 것에 측정일을 따로 적습니다', async t => {
  const dir = await folder(t), source = few(['2026-12-20', '2026-12-13'], 1);
  for (const w of source.weeks) for (const r of w.results) r.question.categories = ['houseplants'];
  const { files } = await make(dir, source), html = String(files.get('/c/houseplants/index.html'));
  assert.match(html, /<header><p>2026년 12월 20일 측정<\/p>/);
  const items = html.match(/<li><a class="name"[\s\S]*?<\/li>/g);
  assert.ok(items.length > 1);
  assert.deepEqual(items.map(i => i.includes('12월 13일 측정')), items.map((_, i) => i > 0));
});

test('적어 둔 것은 주마다 쌓이고 줄지 않습니다', async t => {
  const dir = await folder(t), data = join(dir, 'data');
  await make(dir, few(['2026-12-20'], 4), { max: 3 }); await keepShown(data);
  const read = async () => JSON.parse(await readFile(join(data, 'published.json'), 'utf8')), one = await read();
  await make(dir, many(['2026-12-20']), { max: 2 }); await keepShown(data);
  const two = await read();
  assert.ok(one['2026-12-20'].length > 0);
  assert.ok(one['2026-12-20'].every(s => two['2026-12-20'].includes(s)));
});

test('사라진 주소를 찾아내고, 빼 달라고 한 사람의 화면만 빠져도 된다고 봅니다', () => {
  const before = ['index.html', 'c/pets/index.html', 'p/naver/kim/index.html', 'og/p/naver/kim.png', 'app.css'];
  assert.deepEqual(lostPages(before, before), []);
  assert.deepEqual(lostPages(before, ['index.html', 'p/naver/kim/index.html']), ['c/pets/index.html']);
  assert.deepEqual(lostPages(before, ['index.html', 'c/pets/index.html'], new Set(['naver/kim'])), []);
  assert.deepEqual(lostPages(before, ['index.html', 'c/pets/index.html'], new Set(['naver/lee'])), ['p/naver/kim/index.html']);
});
