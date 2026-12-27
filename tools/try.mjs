// 만든 화면을 사람처럼 써 봅니다: 빼기, 돌려놓기, 자판, 너비, 다음 대답, 찾기, 끊긴 연결, 꺼진 자바스크립트, 영상.
// Playwright가 있는 곳에서 node tools/try.mjs. 여러 편이 필요해 test/many.mjs의 지어낸 자료로 따로 만들어 씁니다.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { many } from '../test/many.mjs';

const need = createRequire(import.meta.url), { chromium, webkit } = (() => { try { return need('playwright'); } catch { return need('playwright-core'); } })();
const out = await mkdtemp(join(tmpdir(), 'credits-')), { show } = await build({ source: many(), out, og: false, faces: false, log() {} });
const server = await serve(out), base = `http://localhost:${server.address().port}`, browser = await (process.env.BROWSER === 'chromium' ? chromium.launch({ args: ['--mute-audio'] }) : webkit.launch());
const person = [...show.people.values()].find(p => p.place === 'tistory'), errors = [];
const open = async (path = '/', more = {}) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...more }), page = await ctx.newPage(); page.setDefaultTimeout(9000); page.on('pageerror', e => errors.push(e.message)); await page.goto(base + path); return page; };
const sag = page => page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('.say span'), g => new DOMMatrix(getComputedStyle(g).transform).f)));
const gone = page => page.locator('.man.out').count();
const steps = {
  '처음 온 사람에게는 한 사람이 빠졌다가 돌아오는 모습을 한 번만 보입니다': async () => {
    const page = await open(); await page.waitForSelector('.man.out', { timeout: 5000 }); assert.equal(await gone(page), 1);
    await page.waitForFunction(() => !document.querySelector('.man.out'), null, { timeout: 3000 });
    await page.reload(); await page.waitForSelector('.ready'); await page.waitForTimeout(3500); assert.equal(await gone(page), 0);
  },
  '사람을 누르면 빠지고 글자가 내려앉으며, 원글과 되돌리기가 나옵니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce' }), man = page.locator('.man').nth(2); await page.waitForSelector('.ready');
    assert.equal(await sag(page), 0); assert.ok(await page.isVisible('.hint'));
    await man.click(); assert.equal(await gone(page), 1); assert.ok(await sag(page) > 5); assert.equal(await man.getAttribute('aria-pressed'), 'true');
    assert.match(await page.textContent('.detail'), /의 글을 뺐습니다/); assert.match(await page.getAttribute('.original', 'href'), /^https?:\/\//); assert.equal(await page.getAttribute('.original', 'target'), '_blank');
    await man.click(); assert.equal(await gone(page), 0); assert.equal(await sag(page), 0);
    for (const i of [0, 3, 5]) await page.locator('.man').nth(i).click();
    assert.match(await page.textContent('.detail'), /3명이 빠졌습니다/); await page.click('.back'); assert.equal(await gone(page), 0); assert.equal(await sag(page), 0);
  },
  '모두 빼도 멈추지 않고, 자판으로도 빼고 돌려놓습니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce' }); await page.waitForSelector('.ready'); const n = await page.locator('.man').count();
    for (let i = 0; i < n; i++) { await page.locator('.man').nth(i).focus(); await page.keyboard.press(i % 2 ? 'Enter' : 'Space'); }
    assert.equal(await gone(page), n); assert.ok(Number.isFinite(await sag(page)));
    await page.locator('.back').focus(); await page.keyboard.press('Enter'); assert.equal(await gone(page), 0); assert.ok(await page.evaluate(() => document.activeElement.classList.contains('man')));
  },
  '창의 너비를 바꾸면 다시 서고, 빼 둔 사람은 그대로입니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } }); await page.waitForSelector('.ready'); const n = await page.locator('.man').count();
    await page.locator('.man').first().click(); const who = await page.textContent('.detail b'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForFunction(n => document.querySelectorAll('.man').length < n || n < 8, n);
    assert.equal(await gone(page), 1); assert.equal(await page.textContent('.detail b'), who); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  },
  '아래 목록에는 받치고 선 사람이 모두 있고, 이름을 누르면 원글이 새 창에서 열립니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce' }); await page.waitForSelector('.ready'); const names = await page.locator('#names .name b').allTextContents();
    for (const tag of await page.locator('.man .tag').allTextContents()) assert.ok(names.includes(tag), tag);
    const a = page.locator('#names a.name').first(); assert.equal(await a.getAttribute('target'), '_blank'); assert.match(await a.getAttribute('href'), /^https:\/\//);
    await page.click('.foot nav a[href="#names"]'); await page.waitForFunction(() => scrollY > 300);
  },
  '다음 대답은 화면을 갈아 끼우고, 뒤로 가면 돌아옵니다': async () => {
    const page = await open(); await page.waitForSelector('.ready'); const ask = await page.textContent('.q'); await page.evaluate(() => { window.same = 1; }); await page.click('#next'); await page.waitForURL(/\/q\//); await page.waitForSelector('.ready');
    assert.equal(await page.evaluate(() => window.same), 1); assert.notEqual(await page.textContent('.q'), ask); assert.match(await page.title(), /만든 사람들$/);
    await page.goBack(); await page.waitForURL(base + '/'); await page.waitForFunction(q => document.querySelector('.q').textContent === q, ask);
  },
  '연결이 끊기거나 느리면 알리고, 다시 해 볼 수 있습니다': async () => {
    const page = await open(); await page.waitForSelector('.ready'); const next = await page.evaluate(() => document.querySelector('#next').pathname), path = u => u.pathname === next;
    await page.route(path, r => r.abort()); await page.reload(); await page.waitForSelector('.ready'); await page.waitForTimeout(300);
    await page.click('#next'); await page.waitForSelector('.note button'); assert.match(await page.textContent('.note'), /가져오지 못했습니다/);
    await page.unroute(path); await page.click('.note button'); await page.waitForURL(path);
    const slow = await open('/find/'); await slow.route('**/find/*.json', async r => { await new Promise(ok => setTimeout(ok, 5000)); await r.continue(); });
    await slow.fill('#who', `${person.id}.tistory.com`); await slow.press('#who', 'Enter'); await slow.waitForFunction(() => /4초/.test(document.querySelector('.answer').textContent), null, { timeout: 4900 }); await slow.waitForURL(/\/p\//);
  },
  '찾기: 주소로 찾고, 없으면 다음 날짜와 달력을, 여럿이면 고르게 합니다': async () => {
    const page = await open('/find/'); await page.fill('#who', `https://${person.id}.tistory.com/m/3?x=1`); await page.click('.find button'); await page.waitForURL(u => u.pathname === `/p/tistory/${person.id}/`);
    await page.goto(base + '/find/?q=zzzz'); await page.waitForSelector('.answer .lead'); assert.match(await page.textContent('.answer'), /12월 20일 명단에는 없습니다/); assert.match(await page.textContent('.answer'), /1월 3일 일요일/); assert.equal(await page.getAttribute('.answer .line', 'href'), '/next.ics');
    await page.goto(base + '/find/?q=ourhome'); await page.waitForSelector('.answer li'); assert.ok(await page.locator('.answer li').count() > 1);
    await page.goto(base + '/find/?q=cafe.naver.com/a/1'); await page.waitForSelector('.answer .lead'); assert.match(await page.textContent('.answer'), /여러 사람이 함께/);
  },
  '없는 화면마다 다른 말로 알립니다': async () => {
    const page = await open('/p/naver/nobody/'); const a = await page.textContent('h1'); await page.goto(base + '/q/nothing/'); const b = await page.textContent('h1'); await page.goto(base + '/awards/1999-01-03/'); const c = await page.textContent('h1');
    assert.equal(new Set([a, b, c]).size, 3);
  },
  '자바스크립트가 꺼져 있어도 문장과 이름이 모두 보입니다': async () => {
    const page = await open('/', { javaScriptEnabled: false }); assert.ok(await page.isVisible('blockquote')); const all = await page.locator('#names .name').count(); assert.ok(all > 5);
    for (const i of [0, all - 1]) assert.ok(await page.locator('#names .name').nth(i).isVisible());
    const one = await open(`/p/tistory/${person.id}/`, { javaScriptEnabled: false }); assert.equal(await one.textContent('h1'), person.name); assert.ok(await one.locator('.stack a').first().isVisible());
  },
  '새로 잰 것이 없으면 마지막 장에서 알립니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce' }); assert.equal(await page.locator('.stale').isVisible(), new Date() > new Date('2027-01-06T00:00:00+09:00'));
    const late = await browser.newPage(); await late.clock.setFixedTime(new Date('2027-02-01T00:00:00Z')); await late.emulateMedia({ reducedMotion: 'reduce' }); await late.goto(base + '/'); assert.ok(await late.isVisible('.stale'));
    await late.goto(base + '/find/?q=zzzz'); await late.waitForSelector('.answer .lead'); assert.match(await late.textContent('.answer'), /새로 잰 것이 없습니다/);
  },
  '영상 한 편을 만들고, 안 되는 기기에는 그림을 줍니다': async () => {
    const path = `/p/tistory/${person.id}/`, page = await open(path), done = p => p.waitForFunction(() => /다 됐습니다|준비했습니다/.test(document.querySelector('.status').textContent), null, { timeout: 25000 });
    const poor = await open(path); await poor.evaluate(() => 0); const still = await poor.context().newPage(); await still.addInitScript(() => { delete window.MediaRecorder; }); await still.goto(base + path); await still.click('#make'); await done(still); assert.match(await still.getAttribute('.status a', 'download'), /\.png$/); await poor.context().close();
    await page.bringToFront(); await page.click('#make'); await page.waitForFunction(() => /초 남았습니다/.test(document.querySelector('.status').textContent)); await done(page); assert.match(await page.getAttribute('.status a', 'download'), /\.(mp4|webm)$/);
    const seconds = await page.evaluate(async () => { const v = document.createElement('video'); v.src = document.querySelector('.status a').href; await new Promise(ok => { v.onloadedmetadata = ok; }); return [v.videoWidth, v.videoHeight, v.duration]; });
    assert.deepEqual(seconds.slice(0, 2), [1080, 1920]); assert.ok(seconds[2] > 9 || seconds[2] === Infinity, String(seconds));
  },
};
// 서로 기대지 않으므로 넷씩 한꺼번에 돌립니다. 영상은 녹화가 느려지지 않게 따로 돌립니다. node tools/try.mjs 찾기 처럼 고를 수도 있습니다.
// 윈도의 WebKit에는 녹화가 없습니다. 영상은 BROWSER=chromium으로 봅니다.
let failed = 0; const only = process.argv[2] || '', names = Object.keys(steps).filter(n => n.includes(only)), all = names.length, alone = names.at(-1)?.startsWith('영상') ? names.pop() : null;
const run = async name => { try { await steps[name](); console.log('됨  ' + name); } catch (e) { failed++; console.log(`안 됨  ${name}\n      ${e.message.split('\n').slice(0, 4).join(' ')}`); } };
await Promise.all([0, 1, 2, 3].map(async () => { while (names.length) await run(names.shift()); }));
if (alone) await run(alone);
await browser.close(); server.close(); await rm(out, { recursive: true });
if (errors.length) console.log('화면 오류: ' + [...new Set(errors)].join(' / '));
console.log(`${all - failed}/${all}`);
process.exitCode = failed || errors.length ? 1 : 0;
