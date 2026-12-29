import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadFixture, plan } from '../src/build.mjs';
import { readInput, shardOf } from '../src/people.mjs';
import { many } from './many.mjs';
import { impression } from '../src/parts.mjs';
import { describePerson } from '../src/html.mjs';

const make = async (t, source, { hidden, ...more } = {}) => {
  const dir = await mkdtemp(join(tmpdir(), 'credits-')); t.after(() => rm(dir, { recursive: true }));
  if (hidden) { await mkdir(join(dir, 'data')); await writeFile(join(dir, 'data/hidden.json'), JSON.stringify(hidden)); }
  const { files, show } = await build({ source, out: join(dir, 'dist'), data: join(dir, 'data'), url: 'https://example.com', og: false, faces: false, log() {}, ...more });
  const pages = [...files].filter(([p]) => p.endsWith('.html')).map(([p, h]) => [p, String(h)]);
  return { files, pages, show, dir };
};

test('시험 자료 한 편으로 모든 화면이 만들어집니다', async t => {
  const { files, pages } = await make(t, await loadFixture());
  for (const p of ['/index.html', '/q/plants-best-general-3/index.html', '/find/index.html', '/p/naver/soungwoo7377/index.html', '/awards/2026-12-20/index.html', '/awards/index.html', '/about/index.html', '/q/index.html', '/c/houseplants/index.html', '/404.html', '/sitemap.xml', '/robots.txt', '/next.ics']) assert.ok(files.has(p), p);
  for (const [p, h] of pages) assert.ok(h.includes('시험 자료'), `${p}: 시험 자료라고 적습니다`);
  const home = files.get('/q/plants-best-general-3/index.html');
  for (const word of ['거실에는 몬스테라가 가장 무난합니다.', '2020년에 쓴 글', '시나브로랩스', '누구의 글을 읽었는지 밝히지 않았다', '덜어 내니 16편이 남았다', '그 가운데 개인이 쓴 글은 7편', 'https://www.genrank.com/ko-kr/q/plants-best-general-3', '2026년 12월 20일']) assert.ok(home.includes(word), word);
  assert.match(files.get('/next.ics'), /DTSTART:20270103T120000Z/);
});

test('화면마다 제목과 설명과 주소가 다르고, 막는 말이 없습니다', async t => {
  const { files, pages } = await make(t, many());
  const get = (re) => pages.filter(([p]) => p !== '/awards/index.html').map(([, h]) => re.exec(h)?.[1]);
  for (const re of [/<title>(.*?)<\/title>/, /<meta name="description" content="(.*?)">/, /<link rel="canonical" href="(.*?)">/]) { const all = get(re); assert.ok(all.every(Boolean)); assert.equal(new Set(all).size, all.length, String(re)); }
  assert.ok(pages.every(([, h]) => !/noindex/.test(h)));
  assert.ok(!/Disallow/.test(files.get('/robots.txt')));
  for (const [p, h] of pages) assert.equal((h.match(/<h1[ >]/g) || []).length, 1, p);
});

test('안쪽 링크는 모두 있는 화면으로 갑니다', async t => {
  const { files, pages } = await make(t, many());
  for (const [p, h] of pages) for (const [, href] of h.matchAll(/href="(\/[^"#?]*)/g)) {
    const path = decodeURIComponent(href);
    assert.ok(files.has(path.endsWith('/') ? path + 'index.html' : path) || path.startsWith('/og'), `${p} → ${path}`);
  }
});

test('폴더 아래의 주소에 올려도 안쪽 주소가 모두 그 폴더로 갑니다', async t => {
  const { files, pages } = await make(t, many(), { url: 'https://example.com/makers/' });
  let seen = 0;
  for (const [p, h] of pages) for (const [, href] of h.matchAll(/(?:href|src|action)="(\/[^"#?]*)/g)) {
    assert.ok(href.startsWith('/makers/'), `${p} → ${href}`);
    const path = decodeURIComponent(href.slice('/makers'.length)); seen++;
    assert.ok(files.has(path.endsWith('/') ? path + 'index.html' : path) || path.startsWith('/og'), `${p} → ${path}`);
  }
  assert.ok(seen > 50);
  assert.match(files.get('/index.html'), /<link rel="canonical" href="https:\/\/example\.com\/makers\/">/);
  assert.ok(!/url\(["']?\/(?!makers\/)/.test(files.get('/app.css')));
  for (const [p, body] of files) if (p.startsWith('/js/')) assert.ok(!/["'`]\/(p|q|find|awards|about|c)\//.test(String(body).replace(/\/\/.*$/gm, '')), `${p}: 맨 위에서 시작하는 주소가 있습니다`);
});

// 주최 측의 조건(2026-12-27): 링크만으로는 인정하지 않으니 사람이 보는 화면에 「출처: GenRank.com」이라고 적습니다
test('화면마다 바깥 스크립트를 막는 규칙이 있고, 첫 스크립트는 그 규칙에 적혀 있습니다', async t => {
  const { pages, files } = await make(t, await loadFixture());
  for (const [p, h] of pages) assert.match(h, /<meta http-equiv="Content-Security-Policy" content="default-src &#39;self&#39;/, p);
  for (const [p,h] of pages) {
    assert.ok(h.includes("script-src &#39;self&#39;;"),p);
    for (const [,attrs,code] of h.matchAll(/<script([^>]*)>([^]*?)<\/script>/g)) {
      if (/application\/(ld\+)?json/.test(attrs)) JSON.parse(code);
      else { assert.match(attrs,/src="\/js\//); assert.equal(code,''); }
    }
  }
});

test('자료가 나오는 모든 화면에 출처가 보이는 글로 있습니다', async t => {
  const { files } = await make(t, many());
  const seen = html => html.slice(html.indexOf('<body')).replace(/<(script|style|template)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ');
  const pages = [...files].filter(([p]) => p.endsWith('.html'));
  assert.ok(pages.length > 8);
  assert.deepEqual(pages.filter(([, html]) => !seen(String(html)).includes('출처: GenRank.com')).map(([p]) => p), []);
  const scene = String(files.get('/index.html')).match(/<section class="cover"[\s\S]*?<\/section>/)[0];
  assert.match(seen('<body' + scene), /출처: GenRank\.com/, '대답을 옮긴 첫 화면에도 있어야 합니다');
});

test('순위나 빈말을 쓰지 않습니다', async t => {
  const { pages } = await make(t, many());
  for (const [p, h] of pages) assert.doesNotMatch(h.replace(/<[^>]+>/g, ' '), /순위|점수|\d위|AI 기반|한눈에|인사이트|스마트한/, p);
});

test('대답 원문은 마지막 대사 한 문장만 옮깁니다', async t => {
  const source = await loadFixture();
  source.weeks[0].results[0].responses[0].response_text += ' 비밀 문장은 옮기지 않습니다.';
  const { files } = await make(t, source);
  for (const [p, body] of files) assert.ok(!String(body).includes('비밀 문장'), p);
});

test('숨긴 사람은 어느 파일에도 없습니다', async t => {
  const { files } = await make(t, await loadFixture(), { hidden: ['https://blog.naver.com/soungwoo7377', 'site/sinabrolabs.kr'] });
  for (const [p, body] of files) { assert.ok(!/soungwoo7377|sinabrolabs/.test(p), p); if (!p.startsWith('/js/')) assert.ok(!/soungwoo7377|시나브로랩스|sinabrolabs/.test(String(body)), p); }
  assert.ok(files.get('/q/plants-best-general-3/index.html').includes('덜어 내니 14편이 남았다'));
});

test('지난 주의 출연작이 이어지고, 다음 대답은 한 바퀴 돕니다', async t => {
  const { files, show } = await make(t, many());
  assert.ok([...show.people.values()].some(p => p.weeks.length === 2));
  assert.ok(files.has('/awards/2026-12-13/index.html'));
  let path = '/', seen = new Set();
  for (let i = 0; i <= show.seasons[0].films.length; i++) { const next = /href="([^"]+)" id="next"/.exec(files.get(path + 'index.html'))[1]; if (seen.has(next)) break; seen.add(next); path = next; }
  assert.equal(seen.size, show.seasons[0].films.length);
});

test('찾기 자료는 아이디로도, 이름으로도, 영상 주소로도 찾습니다', async t => {
  const { files, show } = await make(t, await loadFixture());
  const shards = Number(/data-shards="(\d+)"/.exec(files.get('/find/index.html'))[1]);
  const find = text => { const { id } = readInput(text); return JSON.parse(files.get(`/find/${shardOf(id, shards)}.json`))[id]?.map(r => r[0]); };
  assert.deepEqual(find('soungwoo7377'), ['naver/soungwoo7377']);
  assert.deepEqual(find('https://greeny-days.tistory.com/8'), ['tistory/greeny-days']);
  assert.deepEqual(find('식물지식마스터'), ['youtube/@knowledgemastertips']);
  assert.deepEqual(find('youtu.be/Zr3jJkJkHRA'), ['youtube/@knowledgemastertips']);
  assert.equal(find('nobody'), undefined);
  assert.ok(![...files.keys()].some(k=>k.startsWith('/print/')));
  for (const p of show.people.values()) {
    const page = files.get('/p/'+p.key+'/index.html');
    assert.ok(page.includes(impression(describePerson(p,show))),p.key);
    assert.match(page,/src="\/js\/portraits\.js\?/);
  }
});

test('자료 속의 꺾쇠와 스크립트는 글자로만 나옵니다', async t => {
  const source = await loadFixture(), r = source.weeks[0].results[0], bad = '"><script>alert(1)</script>';
  r.question.text += bad; r.responses[1].citations[1].title = bad; r.responses[3].citations.push({ url: 'javascript:alert(1)', title: 'x' }); source.names['naver/dms8714'] = { name: bad };
  const { pages } = await make(t, source);
  for (const [p, h] of pages) { assert.ok(!h.includes('<script>alert'), p); assert.ok(!h.includes('javascript:'), p); }
});

test('진짜 자료는 연락할 곳이 있어야 만들어집니다', async t => {
  const source = { ...await loadFixture(), test: false };
  await assert.rejects(make(t, source, { contact: '' }), /CONTACT/);
  const { pages, files } = await make(t, source, { contact: 'remove@example.com' });
  assert.ok(pages.every(([, h]) => !h.includes('시험 자료')));
  assert.ok(files.get('/about/index.html').includes('mailto:remove@example.com'));
});

test('이름을 올릴 대답이 없으면 알립니다', async () => {
  const source = await loadFixture();
  source.weeks[0].results[0].responses.forEach(r => { r.citations = []; });
  assert.throws(() => plan(source), /하나도 없습니다/);
});
