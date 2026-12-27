// 만든 화면을 너비마다 열어 넘침, 겹침, 대비, 누를 곳의 크기를 재고 docs/shots에 한 장씩 모읍니다.
// Playwright가 있는 곳에서 node tools/look.mjs [dist] [--save]
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../src/serve.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), save = args.includes('--save');
const need = createRequire(import.meta.url);
let playwright;
for (const name of ['playwright','playwright-core']) {
  try { playwright = need(name); break; } catch (err) { if (err.code !== 'MODULE_NOT_FOUND') throw err; }
}
if (!playwright) {
  console.error('Playwright를 찾지 못해 WebKit에서 화면을 재지 못했습니다.');
  process.exit(1);
}
const browser = await playwright.webkit.launch();
const server = await serve(resolve(args.find(a=>!a.startsWith('--')) || join(root,'dist')));
const base = `http://localhost:${server.address().port}`;
const SIZES = [[320,640],[390,844],[430,932],[768,1024],[1440,900]];
const map = await (await fetch(base + '/sitemap.xml')).text();
const prefix = new URL(/<loc>([^<]+)/.exec(map)[1]).pathname.slice(0,-1);
const find = re => new URL(re.exec(map)[1]).pathname.slice(prefix.length);
const PAGES = [
  ['첫 화면','/'], ['질문',find(/<loc>([^<]*\/q\/[^<]+)</)], ['찾기','/find/?q=nobody'],
  ['사람',find(/<loc>([^<]*\/p\/[^<]+)</)], ['시상식','/awards/'], ['모든 대답','/q/'],
  ['카테고리',find(/<loc>([^<]*\/c\/[^<]+)</)], ['안내','/about/'], ['없는 사람','/p/naver/nobody/']
];

// 첫 화면도 빼지 않습니다. 의도적으로 감춘 낭독용 본문과 발밑의 이름만 건너뜁니다.
function measure() {
  const rgb = color => color.match(/[\d.]+/g).map(Number);
  const lum = ([r,g,b]) => {
    const f = v => { v /= 255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4; };
    return .2126*f(r)+.7152*f(g)+.0722*f(b);
  };
  const bg = rgb(getComputedStyle(document.body).backgroundColor);
  const wide = [], small = [], over = [], texts = [];
  let contrast = 99, faint = '';
  const shown = el => {
    const s = getComputedStyle(el);
    return !el.closest('.ready blockquote') && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity>0 && el.getClientRects().length;
  };
  const root = document.documentElement;
  if (root.scrollWidth > innerWidth) wide.push(`화면 ${root.scrollWidth}`);
  function checkColor(color,label) {
    const c = rgb(color), a = c[3] ?? 1;
    const l = lum(c.slice(0,3).map((v,i)=>v*a+bg[i]*(1-a)));
    const ratio = (Math.max(l,lum(bg))+.05)/(Math.min(l,lum(bg))+.05);
    if (ratio < contrast) { contrast=ratio; faint=label; }
  }
  const walk = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for (let n=walk.nextNode(); n; n=walk.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || /SCRIPT|STYLE|NOSCRIPT|TEMPLATE/.test(el.tagName) || !shown(el)) continue;
    const r = document.createRange(), label = n.data.trim().slice(0,20);
    r.selectNodeContents(n);
    for (const b of r.getClientRects()) {
      if (b.left<-.5 || b.right>innerWidth+.5) wide.push(label);
      // 줄임표로 맺은 이름과 굴려 보는 안내는 보이는 데까지만 잽니다.
      const clip = el.closest('.detail,.tag')?.getBoundingClientRect();
      if (clip && (b.top >= clip.bottom || b.bottom <= clip.top)) continue;
      if (clip) { b.height = Math.min(b.bottom,clip.bottom)-Math.max(b.top,clip.top); b.y = Math.max(b.y,clip.top); }
      if (b.width>1) texts.push([b,n]);
    }
    checkColor(getComputedStyle(el).color,label);
  }
  // 줄 높이와 실제 글자 높이의 차이를 전처럼 뺍니다.
  const box = b => ({l:b.left,r:b.right,t:b.top+b.height*.25,b:b.bottom-b.height*.25});
  // 사람을 빼면 글자끼리 기대며 내려앉습니다. 그때만 글자끼리 닿는 것을 세지 않고, 다른 글에 닿는 것은 그대로 셉니다.
  const fallen = document.querySelector('.man.out'), letter = n => n.parentElement.closest('.say');
  texts.sort((a,b)=>a[0].top-b[0].top);
  for (let i=0;i<texts.length;i++) for (let j=i+1;j<texts.length;j++) {
    if (texts[j][0].top>=texts[i][0].bottom) break;
    if (texts[i][1]===texts[j][1] || (fallen && letter(texts[i][1]) && letter(texts[j][1]))) continue;
    const p = box(texts[i][0]), q = box(texts[j][0]);
    if (Math.min(p.r,q.r)-Math.max(p.l,q.l)>1 && Math.min(p.b,q.b)-Math.max(p.t,q.t)>1)
      over.push(`${texts[i][1].data.trim().slice(0,14)} × ${texts[j][1].data.trim().slice(0,14)}`);
  }
  for (const el of document.querySelectorAll('a,button,input')) if (shown(el)) {
    const b = el.getBoundingClientRect();
    if (b.height<43.5 || b.width<43.5) small.push(`${el.textContent.trim().slice(0,16) || el.name} ${Math.round(b.width)}×${Math.round(b.height)}`);
    if (b.left<-.5 || b.right>innerWidth+.5) wide.push(el.textContent.slice(0,20));
    if (el.matches('input')) checkColor(getComputedStyle(el,'::placeholder').color,'주소 예시');
  }
  const footer = document.querySelector('.foot')?.getBoundingClientRect();
  const head = document.querySelector('.card,.alone .top')?.getBoundingClientRect();
  if (footer) {
    for (const el of document.querySelectorAll('.tag,.alone h1,.alone svg')) {
      if (el.getBoundingClientRect().bottom>footer.top+.5) over.push('이름이나 그림과 출처');
    }
    for (const el of document.querySelectorAll('.say span,.stack a')) {
      const rect = el.getBoundingClientRect();
      const top = el.closest('.say') ? rect.top-parseFloat(getComputedStyle(el).fontSize)*.55 : rect.top;
      if (top<head.bottom-.5) over.push('안내와 문장');
    }
  }
  return {wide:[...new Set(wide)],over,small,contrast:+contrast.toFixed(2),faint};
}

let bad = 0;
const report = [], errors = [];
const anchor = () => Array.from(document.querySelectorAll('.say span'),el=>[el.offsetLeft,el.offsetTop]);
async function check(width,height) {
  const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  const page = await ctx.newPage(), shots = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>errors.push(e.message));
  let variation;
  await page.route('**/*',async route=>{
    const url = new URL(route.request().url());
    if (url.origin !== base) { errors.push('바깥 요청 '+url); return route.abort(); }
    const local = base+url.pathname.slice(prefix.length)+url.search;
    if (variation && url.pathname===prefix+'/') return route.fulfill({contentType:'text/html',body:variation});
    return route.continue({url:local});
  });
  async function inspect(name,shot=false) {
    const m = await page.evaluate(measure);
    const wrong = m.wide.length + m.over.length + m.small.length + (m.contrast<4.5);
    bad += wrong;
    report.push(`${width} ${name}: 넘침 ${m.wide.length}, 겹침 ${m.over.length}, 44보다 작은 곳 ${m.small.length}, 가장 낮은 대비 ${m.contrast}:1${wrong?' '+JSON.stringify(m):''}`);
    if (save && shot) shots.push(await page.screenshot());
  }
  async function visit(name,path,shot) {
    await page.goto(base+prefix+path);
    await page.evaluate(()=>document.fonts.ready);
    if (await page.locator('.carry,.alone').count()) await page.waitForSelector('.ready');
    if (name==='찾기') await page.waitForSelector('.answer .lead');
    await page.waitForTimeout(100);
    await inspect(name,shot);
    const people = page.locator('.man'), n = await people.count();
    if (!n) return;
    const person = people.nth(Math.floor(n/2)), before = JSON.stringify(await page.evaluate(anchor));
    await person.click();
    const moved = () => page.evaluate(()=>Array.from(document.querySelectorAll('.say span')).some(g=>new DOMMatrix(getComputedStyle(g).transform).m42>0));
    if (await person.getAttribute('aria-pressed')!=='true' || !await page.isVisible('.card .original') || !await moved()) errors.push(name+'에서 빠지지 않았습니다');
    if (JSON.stringify(await page.evaluate(anchor))!==before) errors.push(name+'에서 문장의 위치가 바뀌었습니다');
    await inspect(name+' 한 사람 빼기',shot);
    await person.press('Space');
    if (await person.getAttribute('aria-pressed')!=='false' || await page.isVisible('.card .original') || await moved()) errors.push(name+'에서 돌아오지 않았습니다');
    await inspect(name+' 돌려놓기');
    if (save && shot) { await page.locator('#names').scrollIntoViewIfNeeded(); shots.push(await page.screenshot()); }
  }
  for (const [name,path] of PAGES) await visit(name,path,['첫 화면','찾기','사람','시상식'].includes(name));
  const html = await (await fetch(base+'/')).text(), json = /<script type="application\/json" id="film">([^<]*)<\/script>/;
  const works = JSON.parse(json.exec(html)[1]);
  for (const chars of [8,30,70]) for (const count of [3,16,60]) {
    const line = '거실에는 몬스테라가 가장 무난합니다. '.repeat(4).slice(0,chars);
    const row = Array.from({length:count},(_,i)=>({...works[i%works.length],name:i%2 ? 'a_very_long_blog_id_2024' : works[i%works.length].name}));
    variation = html.replace(json,(m,s)=>m.replace(s,()=>JSON.stringify(row).replaceAll('<','\\u003c')))
      .replace(/<blockquote>.*?<\/blockquote>/,`<blockquote>${line}</blockquote>`);
    await visit(`${chars}글자 ${count}명`,'/');
  }
  if (save) {
    const data = await page.evaluate(async ([urls,scale])=>{
      const pics = await Promise.all(urls.map(src=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.src=src;})));
      const w = Math.round(pics[0].width*scale), h = Math.round(pics[0].height*scale), c = document.createElement('canvas');
      c.width=pics.length*(w+10)-10; c.height=h;
      const x=c.getContext('2d');
      x.imageSmoothingQuality='high';
      pics.forEach((p,i)=>x.drawImage(p,i*(w+10),0,w,h));
      return c.toDataURL('image/webp',.8).split(',')[1];
    },[shots.map(s=>'data:image/png;base64,'+s.toString('base64')),width===390?.75:width>1000?.32:width>700?.4:.45]);
    await mkdir(join(root,'docs/shots'),{recursive:true});
    await writeFile(join(root,`docs/shots/${width}.webp`),Buffer.from(data,'base64'));
  }
  await ctx.close();
}
try {
  for (const [width,height] of SIZES) await check(width,height);
} finally { await browser.close(); server.close(); }
console.log([...report,...errors.map(e=>'오류: '+e),`화면 ${report.length}개, 고칠 곳 ${bad+errors.length}개`].join('\n'));
process.exitCode = bad || errors.length ? 1 : 0;
