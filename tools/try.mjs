// 만든 화면을 사람처럼 써 봅니다: 밀기, 휠, 멈춤, 다음 대답, 찾기, 끊긴 연결, 꺼진 자바스크립트, 영상.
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
const state = (page, want) => page.waitForFunction(w => document.documentElement.dataset.at === w, want);
const y = page => page.evaluate(() => -document.querySelector('.roll').getBoundingClientRect().top);

const steps = {
  '첫 대사는 2.4초 뒤 넘어가고, 처음 온 사람에게는 이름을, 다음부터는 질문을 보입니다': async () => {
    const page = await open(), from = Date.now(); await state(page, 'black'); const took = Date.now() - from;
    assert.ok(took > 2000 && took < 3700, `${took}ms`);
    await state(page, 'title'); assert.ok(await page.isVisible('.brand .title')); assert.ok(!await page.isVisible('.card .ask'));
    await page.reload(); await state(page, 'title'); assert.ok(await page.isVisible('.card .ask .title'));
  },
  '스스로 올라가다가 휠을 돌리면 따라오고, 잠시 뒤 다시 올라갑니다': async () => {
    const page = await open(); await state(page, 'roll'); await page.waitForTimeout(1800);
    const a = await y(page); assert.ok(a > 20, `${a}`);
    await page.mouse.move(60, 300); await page.mouse.wheel(0, 400); await page.waitForTimeout(500);
    const b = await y(page); assert.ok(b > a + 300, `${a} → ${b}`); await page.waitForTimeout(400); assert.ok(Math.abs(await y(page) - b) < 3, '손을 뗀 뒤 잠시 멈춥니다');
    await page.waitForTimeout(2600); assert.ok(await y(page) > b + 20, '다시 올라갑니다');
    await page.click('#hold'); const c = await y(page); await page.waitForTimeout(1500); assert.ok(Math.abs(await y(page) - c) < 2, '멈춤');
    assert.equal(await page.textContent('#hold'), '다시 올리기');
  },
  '이름을 누르면 원글이 새 창에서 열립니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce' }), a = page.locator('.roll .name').first();
    assert.equal(await a.getAttribute('target'), '_blank'); assert.match(await a.getAttribute('href'), /^https:\/\//);
  },
  '다음 대답은 화면을 갈아 끼우고, 뒤로 가면 돌아옵니다': async () => {
    const page = await open(); await page.evaluate(() => { window.same = 1; }); await page.click('#next'); await page.waitForURL(/\/q\//); await state(page, 'title');
    assert.equal(await page.evaluate(() => window.same), 1); assert.match(await page.title(), /만든 사람들$/); assert.ok(await page.isVisible('.card .ask .title'));
    await page.goBack(); await page.waitForURL(base + '/'); await state(page, 'line');
  },
  '연결이 끊기거나 느리면 알리고, 다시 해 볼 수 있습니다': async () => {
    const page = await open(); await page.context().setOffline(true); await page.click('#next'); await page.waitForSelector('.note button'); assert.match(await page.textContent('.note'), /인터넷이 끊겨/);
    await page.context().setOffline(false); await page.click('.note button'); await page.waitForURL(/\/q\//);
    const slow = await open('/find/'); await slow.route('**/find/*.json', async r => { await new Promise(ok => setTimeout(ok, 5000)); await r.continue(); });
    await slow.fill('#who', `${person.id}.tistory.com`); await slow.press('#who', 'Enter'); await slow.waitForFunction(() => /4초/.test(document.querySelector('.answer').textContent), null, { timeout: 4900 }); await slow.waitForURL(/\/p\//);
  },
  '찾기: 주소로 찾고, 없으면 다음 날짜와 달력을, 여럿이면 고르게 합니다': async () => {
    const page = await open('/find/'); await page.fill('#who', `https://${person.id}.tistory.com/m/3?x=1`); await page.click('.find button'); await page.waitForURL(u => u.pathname === `/p/tistory/${person.id}/`);
    await page.goto(base + '/find/?q=zzzz'); await page.waitForSelector('.answer .lead'); assert.match(await page.textContent('.answer'), /12월 20일 크레딧에는 없습니다/); assert.match(await page.textContent('.answer'), /1월 3일 일요일/); assert.equal(await page.getAttribute('.answer .line', 'href'), '/next.ics');
    await page.goto(base + '/find/?q=ourhome'); await page.waitForSelector('.answer li'); assert.ok(await page.locator('.answer li').count() > 1);
    await page.goto(base + '/find/?q=cafe.naver.com/a/1'); await page.waitForSelector('.answer .lead'); assert.match(await page.textContent('.answer'), /여러 사람이 함께/);
  },
  '없는 화면마다 다른 말로 알립니다': async () => {
    const page = await open('/p/naver/nobody/'); const a = await page.textContent('h1'); await page.goto(base + '/q/nothing/'); const b = await page.textContent('h1'); await page.goto(base + '/awards/1999-01-03/'); const c = await page.textContent('h1');
    assert.equal(new Set([a, b, c]).size, 3);
  },
  '자바스크립트가 꺼져 있거나 움직임을 줄였으면 멈춘 목록이 보입니다': async () => {
    for (const more of [{ javaScriptEnabled: false }, { reducedMotion: 'reduce' }]) {
      const page = await open('/', more); await page.waitForTimeout(300);
      const all = await page.locator('.roll .name').count(); assert.ok(all > 5); for (const i of [0, all - 1]) assert.ok(await page.locator('.roll .name').nth(i).isVisible());
      const a = await page.locator('.roll').boundingBox(); await page.waitForTimeout(700); assert.deepEqual(await page.locator('.roll').boundingBox(), a);
    }
  },
  '새로 잰 것이 없으면 마지막 장에서 알립니다': async () => {
    const page = await open('/', { reducedMotion: 'reduce' }); assert.equal(await page.locator('.stale').isVisible(), new Date() > new Date('2027-01-06T00:00:00+09:00'));
    const late = await browser.newPage(); await late.clock.setFixedTime(new Date('2027-02-01T00:00:00Z')); await late.emulateMedia({ reducedMotion: 'reduce' }); await late.goto(base + '/'); assert.ok(await late.isVisible('.stale'));
    await late.goto(base + '/find/?q=zzzz'); await late.waitForSelector('.answer .lead'); assert.match(await late.textContent('.answer'), /새로 잰 것이 없습니다/);
  },
  '소리는 꺼져 있다가 누르면 납니다': async () => {
    const page = await open(); assert.equal(await page.textContent('#sound'), '소리'); await page.click('#sound'); await page.waitForTimeout(300); assert.equal(await page.textContent('#sound'), '소리 끄기'); await page.click('#sound'); assert.equal(await page.textContent('#sound'), '소리');
  },
  '영상 한 편을 만들고, 안 되는 기기에는 그림을 줍니다': async () => {
    const path = `/p/tistory/${person.id}/`, page = await open(path), done = p => p.waitForFunction(() => /다 됐습니다/.test(document.querySelector('.say').textContent), null, { timeout: 25000 });
    const poor = await open(path); await poor.evaluate(() => 0); const still = await poor.context().newPage(); await still.addInitScript(() => { delete window.MediaRecorder; }); await still.goto(base + path); await still.click('#make'); await done(still); assert.match(await still.getAttribute('.say a', 'download'), /\.png$/); await poor.context().close();
    await page.bringToFront(); await page.click('#make'); await page.waitForFunction(() => /초 남았습니다/.test(document.querySelector('.say').textContent)); await done(page); assert.match(await page.getAttribute('.say a', 'download'), /\.(mp4|webm)$/);
    const seconds = await page.evaluate(async () => { const v = document.createElement('video'); v.src = document.querySelector('.say a').href; await new Promise(ok => { v.onloadedmetadata = ok; }); return [v.videoWidth, v.videoHeight, v.duration]; });
    assert.deepEqual(seconds.slice(0, 2), [1080, 1920]); assert.ok(seconds[2] > 9 || seconds[2] === Infinity, String(seconds));
  },
};
// 서로 기대지 않으므로 넷씩 한꺼번에 돌립니다. 영상은 녹화가 느려지지 않게 따로 돌립니다. node tools/try.mjs 찾기 처럼 고를 수도 있습니다.
// 윈도의 WebKit에는 소리와 녹화가 없습니다. 그 둘은 BROWSER=chromium으로 봅니다.
let failed = 0; const only = process.argv[2] || '', names = Object.keys(steps).filter(n => n.includes(only)), all = names.length, alone = names.at(-1)?.startsWith('영상') ? names.pop() : null;
const run = async name => { try { await steps[name](); console.log('됨  ' + name); } catch (e) { failed++; console.log(`안 됨  ${name}\n      ${e.message.split('\n').slice(0, 4).join(' ')}`); } };
await Promise.all([0, 1, 2, 3].map(async () => { while (names.length) await run(names.shift()); }));
if (alone) await run(alone);
await browser.close(); server.close(); await rm(out, { recursive: true });
if (errors.length) console.log('화면 오류: ' + [...new Set(errors)].join(' / '));
console.log(`${all - failed}/${all}`);
process.exitCode = failed || errors.length ? 1 : 0;
