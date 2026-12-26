// 만든 화면을 너비마다 열어 넘침, 겹침, 대비, 누를 곳의 크기를 재고 docs/shots에 한 장씩 모읍니다.
// Playwright가 있는 곳에서 node tools/look.mjs [dist] [--save]
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../src/serve.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), save = args.includes('--save');
const need = createRequire(import.meta.url), { webkit } = (() => { try { return need('playwright'); } catch { return need('playwright-core'); } })();
const server = await serve(resolve(args.find(a => !a.startsWith('--')) || join(root, 'dist'))), base = `http://localhost:${server.address().port}`;
const browser = await webkit.launch(), SIZES = [[320, 640], [390, 844], [430, 932], [768, 1024], [1440, 900]];
const PAGES = [['크레딧', '/'], ['질문', null], ['찾기', '/find/?q=nobody'], ['사람', null], ['시상식', '/awards/'], ['모든 대답', '/q/'], ['안내', '/about/'], ['없는 사람', '/p/naver/nobody/']];
const map = await (await fetch(base + '/sitemap.xml')).text(), find = re => new URL(re.exec(map)[1]).pathname;
PAGES[1][1] = find(/<loc>([^<]*\/q\/[^<]+)</); PAGES[3][1] = find(/<loc>([^<]*\/p\/(?:naver|tistory)\/[^<]+)</);

// 화면 안에서 돕니다.
const measure = () => {
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const wide = [], small = [], over = [], texts = []; let contrast = 99, faint = '';
  const shown = el => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && el.getClientRects().length; };
  if (document.documentElement.scrollWidth > innerWidth) wide.push(`화면 ${document.documentElement.scrollWidth}`);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement; if (!n.data.trim() || /SCRIPT|STYLE|NOSCRIPT|TEMPLATE/.test(el.tagName) || !shown(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const fixed = !!el.closest('.top,.foot,.note');
    for (const b of r.getClientRects()) { if (b.left < -.5 || b.right > innerWidth + .5) wide.push(n.data.trim().slice(0, 20)); if (!fixed && b.width > 1) texts.push([b, n]); }
    const c = getComputedStyle(el).color.match(/[\d.]+/g).map(Number), a = c[3] ?? 1, l = lum(c.slice(0, 3).map(v => v * a + 5 * (1 - a))), ratio = (l + .05) / (lum([5, 5, 5]) + .05);
    if (ratio < contrast) { contrast = ratio; faint = n.data.trim().slice(0, 20); }
  }
  // 줄 높이가 겹치는 것은 글자가 겹치는 것이 아니므로 위아래 4분의 1은 뺍니다.
  const box = b => ({ l: b.left, r: b.right, t: b.top + b.height * .25, b: b.bottom - b.height * .25 });
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < Math.min(texts.length, i + 40); j++) {
    if (texts[i][1] === texts[j][1]) continue;
    const p = box(texts[i][0]), q = box(texts[j][0]);
    if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > 1 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 1) over.push(`${texts[i][1].data.trim().slice(0, 14)} × ${texts[j][1].data.trim().slice(0, 14)}`);
  }
  for (const el of document.querySelectorAll('a,button,input')) if (shown(el)) { const b = el.getBoundingClientRect(); if (b.height < 43.5 || (b.width < 43.5 && !el.closest('p'))) small.push(`${el.textContent.trim().slice(0, 16) || el.name} ${Math.round(b.width)}×${Math.round(b.height)}`); }
  return { wide: [...new Set(wide)], over, small, contrast: +contrast.toFixed(2), faint };
};

let bad = 0; const report = new Map(SIZES.map(([w]) => [w, []])), errors = [];
// 너비마다 따로 열어 한꺼번에 잽니다.
await Promise.all(SIZES.map(async ([width, height]) => {
  const lines = report.get(width);
  const shots = [], still = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), page = await still.newPage();
  page.on('pageerror', e => errors.push(e.message));
  for (const [name, path] of PAGES) {
    await page.goto(base + path); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
    const m = await page.evaluate(measure), wrong = m.wide.length + m.over.length + m.small.length + (m.contrast < 4.5);
    bad += wrong; lines.push(`${width} ${name}: 넘침 ${m.wide.length}, 겹침 ${m.over.length}, 44보다 작은 곳 ${m.small.length}, 가장 낮은 대비 ${m.contrast}:1${wrong ? ' ' + JSON.stringify(m) : ''}`);
    if (['찾기', '사람', '시상식'].includes(name)) shots.push(await page.screenshot());
  }
  await still.close();
  const live = await browser.newContext({ viewport: { width, height } }), film = await live.newPage();
  await film.goto(base + '/'); const moments = [];
  for (const at of ['line', 'title', 'roll']) { await film.waitForFunction(a => { const all = ['line', 'black', 'title', 'roll']; return all.indexOf(document.documentElement.dataset.at) >= all.indexOf(a); }, at); await film.waitForTimeout(at === 'line' ? 600 : at === 'title' ? 1300 : 6500); moments.push(await film.screenshot()); }
  await film.keyboard.press('End'); await film.waitForTimeout(600); moments.push(await film.screenshot());
  if (save) {
    // 한 너비에 한 장. 회색으로 줄여 저장소를 가볍게 둡니다.
    const all = [...moments, ...shots].map(b => 'data:image/png;base64,' + b.toString('base64'));
    const data = await film.evaluate(async ([all, scale, quality]) => {
      const pics = await Promise.all(all.map(src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = src; })));
      const w = Math.round(pics[0].width * scale), h = Math.round(pics[0].height * scale), c = document.createElement('canvas'); c.width = pics.length * (w + 10) - 10; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, c.width, h); x.imageSmoothingQuality = 'high'; x.filter = 'grayscale(1)'; pics.forEach((p, i) => x.drawImage(p, i * (w + 10), 0, w, h));
      return c.toDataURL('image/webp', quality).split(',')[1];
    }, [all, width === 390 ? .75 : width > 1000 ? .32 : width > 700 ? .4 : .45, width === 390 ? .36 : .22]);
    await mkdir(join(root, 'docs/shots'), { recursive: true }); await writeFile(join(root, `docs/shots/${width}.webp`), Buffer.from(data, 'base64'));
  }
  await live.close();
}));
const lines = [...report.values()].flat();
await browser.close(); server.close();
console.log([...lines, ...errors.map(e => '오류: ' + e), bad || errors.length ? `고칠 곳 ${bad + errors.length}` : `화면 ${lines.length}개 모두 지켰습니다`].join('\n'));
process.exitCode = bad || errors.length ? 1 : 0;
