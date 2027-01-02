import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answered, readJson, writeJson } from './genrank.mjs';
import { readLoans } from './loans.mjs';
import { questions, borrowQuestions, borrowCases, unsign } from './borrow.mjs';
import { borrowPages } from './borrow-page.mjs';
import { readToyLists, toyAnswers, toyCases, toyQuestions } from './toys.mjs';
import { tableOf, toyPages } from './toy-pages.mjs';
import { esc } from './html.mjs';
import { drawCards } from './og.mjs';
import { webFonts } from './fonts.mjs';
import { Output } from './output.mjs';
import { checkPlanned, eachFile, fileList, measureSite } from './size.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// 매주 받아야 하는 질문입니다. 공구와 캠핑 용품 여덟, 장난감 넷입니다.
export const asked = [...Object.values(questions), ...Object.values(toyQuestions)];

async function entries(dir) {
  try { return await readdir(dir); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}

export async function loadReal(data) {
  const names = await entries(join(data, 'raw')), weeks = [];
  const slugs = asked;
  let pending;
  for (const week of names.filter(n => /^\d{4}-\d\d-\d\d$/.test(n)).sort().reverse()) {
    const dir = join(data, 'raw', week);
    const selection = await readJson(join(dir, 'selection.json'), slugs);
    const selected = Array.isArray(selection) ? selection : selection?.slugs;
    const files = new Set(await entries(join(dir,'q')));
    const results = [], missing = [];
    for (const slug of slugs) {
      const r = files.has(slug+'.json') && await readJson(join(dir, 'q', slug + '.json'));
      if (answered(r, week, slug)) results.push(r);
      else missing.push(slug);
    }
    if (!Array.isArray(selected) || !slugs.every(s => selected.includes(s)) ||
        (missing.length && !(missing.length === 1 && selection.fallback === missing[0]))) {
      if (!weeks.length) pending ??= week;
      continue;
    }
    weeks.push({week, results});
  }
  // 대체할 지난 답도 실제 파일에서 다시 확인합니다.
  const available = new Set(weeks.flatMap(w => w.results.map(r => r.requested_slug ?? r.question.slug)));
  if (weeks.length && available.size !== slugs.length) pending ??= weeks[0].week;
  return {weeks, pending};
}

export async function loadFixture(root = ROOT) {
  const borrowFixture = await readJson(join(root, 'fixture/borrow.json'));
  return { weeks:[{week:'2026-12-20', results:await readJson(join(root, 'fixture/toys.json')), borrowFixture}], test:true };
}

export function plan({ weeks, pending, test = false }) {
  if (pending) throw Error(`${pending} 주의 자료가 미완성입니다`);
  const borrow = new Map();
  for (const {week, results, borrowFixture} of weeks) {
    for (const [kind, answer] of borrowQuestions(test && borrowFixture ? borrowFixture : results, week)) {
      if (!borrow.has(kind)) borrow.set(kind, answer);
    }
  }
  // 장난감은 주마다 읽습니다. 새 주에 못 받은 질문 하나는 그 앞 주의 답으로 채웁니다.
  const slugOf = r => r.requested_slug ?? r.question.slug;
  const dated = weeks.flatMap(w => w.results.map(r => ({week_start:w.week, ...r})));
  const toys = weeks.map(({week, results}, i) => toyAnswers(i ? results : Object.values(toyQuestions)
    .map(slug => dated.find(r => slugOf(r) === slug)).filter(Boolean), week, !i));
  if (!toys[0]?.names.length) throw Error('장난감의 자료가 미완성입니다');
  return {week:weeks[0].week, test, borrow, toys};
}

// 방문자에게 보내는 스크립트에서는 들여쓰기와 한 줄짜리 주석을 뺍니다.
export const lean = code => code.replace(/^[ \t]*(?:\/\/.*)?/gm, '').replace(/\n{2,}/g, '\n');

export async function build({ source, out = join(ROOT,'dist'), data = join(ROOT,'data'),
  url = process.env.SITE_URL || 'http://localhost:4173', faces = !source.test, localCards = !!source.test, cards = join(data,'og'), log = console.log } = {}) {
  const show = plan(source);
  const cases = borrowCases(show.borrow, await readLoans());
  if (cases.length !== Object.keys(questions).length) throw Error('여덟 물건의 자료가 미완성입니다');
  const json = async name => JSON.parse(await readFile(join(ROOT,'loans',name),'utf8'));
  const toys = { week:show.week, ...toyCases(show.toys, await readToyLists()),
    libraries:await json('libraries.json'), fact:await json('fact.json'), near:await json('near.json'),
    // 시연 영상은 저장소에 넣지 않고 data/film에 둡니다. 없으면 영상 쪽과 그리로 가는 링크도 만들지 않습니다.
    film:await readJson(join(data,'film/film.json')) };
  for (const { key, area, line } of toys.left) log(`쓰지 않은 목록 줄: ${key} ${area} ${line}`);
  const site = { url:url.replace(/\/$/, ''), test:show.test, cards:new Map(),
    csp:"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'; form-action 'self'" };
  const base = new URL(url).pathname.replace(/\/$/, '');
  const files = new Output();
  const put = (path, body) => {
    if (path.split('/').some(part => part === '.' || part === '..' || /[\\:\0]/.test(part))) throw Error('잘못된 화면 주소');
    files.put(path, body);
  };
  const text = name => readFile(join(ROOT,'site',name),'utf8');
  const style = await text('look.css'), script = lean(await text('look.js'));
  const toyStyle = await text('toy.css'), [toyScript, cartScript, matchScript] = await Promise.all(['toy.js', 'cart.js', 'match.js'].map(async f => lean(await text(f)))), reader = await text('read/reader.js');
  const names = JSON.stringify(tableOf(toys));
  const render = add => {
    toyPages(site, toys, (path, html) => add(path.endsWith('/') ? path+'index.html' : path, html));
    borrowPages(site, cases, (path, html) => add(path+'index.html', html));
  };
  let face = '';
  if (faces) {
    const texts = [];
    render((_, html) => texts.push(unsign(html.slice(html.indexOf('<body')).replace(/<[^>]+>/g,' '))));
    // 거리와 위치 상태는 단추를 누른 뒤에만 생깁니다.
    texts.push('0123456789.km', ...Array.from(script.matchAll(/textContent = '([^']+)'/g), m => m[1]));
    for (const code of [cartScript, matchScript]) texts.push(...Array.from(code.matchAll(/['`]([^'`\n]*[가-힣][^'`\n]*)['`]/g), m => m[1]));
    try {
      const fonts = await webFonts(texts, {dir:join(data,'fonts')});
      for (const [name, bytes] of fonts.files) put('/fonts/'+name, bytes);
      put('/fonts/OFL.txt', await readFile(join(ROOT,'design/fonts/licenses/gothica1-OFL.txt')));
      face = fonts.css + '\n';
    } catch (e) {
      log('시스템 글꼴을 씁니다. '+e.message);
    }
  }
  site.version = createHash('sha256').update(face + style + script + toyStyle + toyScript + cartScript + matchScript + reader + names).digest('hex').slice(0,8);
  put('/borrow.css', face+style);
  put('/js/borrow.js', script);
  put('/toy.css', face+toyStyle);
  put('/js/toy.js', toyScript);
  put('/js/cart.js', cartScript);
  put('/js/match.js', matchScript);
  put('/names.json', names);
  for (const dir of ['img', 'read']) for (const entry of await readdir(join(ROOT,'site',dir), {recursive:true, withFileTypes:true})) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath ?? entry.path, entry.name);
    put(`/${dir}/`+relative(join(ROOT,'site',dir), file).replaceAll('\\','/'), await readFile(file));
  }
  if (toys.film) for (const name of ['borrow.mp4','first.webp']) put('/film/'+name, await readFile(join(data,'film',name)));
  put('/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#15231c"/><path d="M4 11L9 6H28V26H9L4 21Z" fill="#ffd84a"/></svg>');
  render((path, html) => {
    put(path, base ? html.replace(/(\s(?:href|src|poster|data-src)=")\/(?!\/)/g, (_,attr) => attr+base+'/') : html);
  });
  const art = await drawCards(site, data, localCards, put, log, cards);
  put('/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);
  const urls = [...site.cards].map(([p, m]) => `<url><loc>${esc(site.url+p)}</loc><lastmod>${m.week}</lastmod></url>`);
  put('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
  put('/_headers', `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: ${site.csp}; frame-ancestors 'none'\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n`);

  checkPlanned(files.sizes);
  await mkdir(out,{recursive:true});
  const previous = new Set(await fileList(out));
  await eachFile(previous,async path=>{
    if (!files.has(path)) await rm(join(out,path));
  });
  let written = 0;
  await eachFile(files.keys(),async path=>{
    const body = files.get(path);
    const file = join(out,path);
    if (previous.has(path)) {
      if ((await readFile(file)).equals(Buffer.isBuffer(body) ? body : Buffer.from(body))) return;
    } else await mkdir(dirname(file),{recursive:true});
    await writeFile(file,body);
    written++;
  });
  const size = await measureSite(out);
  if (!show.test) await writeJson(join(data,'dist.json'),
    Object.fromEntries([...files.sizes].map(([path,size]) => [path.slice(1),size])));
  log(`${show.test ? '시험 자료' : show.week + ' 주'}: 장난감 ${toys.cases.length}개, 공구와 캠핑 용품 ${cases.length}개, 파일 ${size.files}개, 전체 ${size.bytes}바이트, ${written}개 기록, 공유 그림 ${art.rendered}장 제작, ${art.reused}장 재사용`);
  return { files, site, show, size, written, art };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = join(ROOT,'data'), at = process.argv.indexOf('--out');
  const out = at > 0 ? resolve(process.argv[at+1]) : join(ROOT,'dist');
  let source = process.argv.includes('--fixture') ? null : await loadReal(data);
  if (!source?.weeks.length && !source?.pending) {
    if (process.argv.includes('--real')) throw Error('data/raw에 받은 답이 없습니다. npm run week를 먼저 돌려 주십시오');
    source = await loadFixture();
  }
  await build({source, out});
}
