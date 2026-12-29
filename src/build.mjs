// 자료를 정적 화면으로 만듭니다. node src/build.mjs [--fixture | --real]
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answered, readJson, writeJson } from './genrank.mjs';
import { hiddenSet, toFilm, visibleResults } from './films.mjs';
import { discoveries, empties, evidence } from './found.mjs';
import { frequent } from './awards.mjs';
import { pick } from './pick.mjs';
import { readKept } from './kept.mjs';
import { cleanPairs } from './dates.mjs';
import { shardOf } from './people.mjs';
import { nextOpen, shortDay } from './ko.mjs';
import { aboutPage, awardsPage, emptyPage, foundPage, listPage, lostPage } from './lists.mjs';
import { describePerson, filmPage, filmPath, findPage, homePage, personPage, personPath, esc } from './html.mjs';
import { printFonts, webFonts, proofFonts } from './fonts.mjs';
import { artwork, layout } from './og.mjs';
import { measure } from './counts.mjs';
import { coverNotes } from './notes.mjs';
import { Output } from './output.mjs';
import { routes } from './paths.mjs';
import { categoryPath, safeJSON } from './parts.mjs';
import { checkPlanned, eachFile, fileList, measureSite } from './size.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

async function entries(dir) {
  try { return await readdir(dir); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}

// 받아 둔 주를 모두 읽습니다. 새 주가 앞에 옵니다.
export async function loadReal(data) {
  const names = await entries(join(data, 'raw')), weeks = [];
  let pending;
  for (const week of names.filter(n => /^\d{4}-\d\d-\d\d$/.test(n)).sort().reverse()) {
    const files = await entries(join(data, 'raw', week, 'q')), results = [];
    for (const f of files.filter(f => f.endsWith('.json')).sort()) { const r = await readJson(join(data, 'raw', week, 'q', f)); if (r?.responses) results.push(r); }
    const selected = await readJson(join(data,'raw',week,'selection.json'));
    if (selected) {
      const bySlug = new Map(results.map(r => [r.question.slug,r]));
      if (!selected.length || !selected.every(slug => answered(bySlug.get(slug),week,slug))) {
        if (!weeks.length) pending ??= week;
        continue;
      }
      const wanted = new Set(selected);
      weeks.push({week,results:results.filter(r => wanted.has(r.question.slug))});
    } else if (results.length) weeks.push({ week, results });
  }
  return { weeks, pending, names: await readJson(join(data, 'names.json'), {}), years: await readJson(join(data, 'years.json'), {}), pairs: await readJson(join(data, 'pairs.json'), []), categories: await readJson(join(data, 'categories.json'), {}) };
}
export async function loadFixture(root = ROOT) {
  const one = await readJson(join(root, 'fixture/plants.json')), extra = await readJson(join(root, 'fixture/extra.json'));
  return { weeks: [{ week: one.week_start, results: [one] }], names: extra.names, years: extra.years, pairs: [], categories: extra.categories, test: true };
}

// 자료 → 화면에 올릴 것. 파일을 쓰지 않습니다.
export function plan({ weeks, pending, names, years, pairs, categories, test = false }, { hidden = [], max = Infinity, kept = {} } = {}) {
  if (pending) throw new Error(`${pending} 주의 자료가 미완성입니다`);
  const ctx = { names, years, pairs: Object.assign([...pairs], { clean: cleanPairs(pairs) }), hidden: hiddenSet(hidden), test };
  const seasons = weeks.map(({ week, results }) => ({ week, ...pick(results.map(r => toFilm(r, ctx)), { max }) })).filter(s => s.films.length);
  if (!seasons.length || seasons[0].week !== weeks[0].week) throw new Error('이번 주에 이름을 올릴 대답이 하나도 없습니다');
  const [current] = seasons, { week, all } = current;
  const results = visibleResults(weeks.find(w => w.week === week).results, ctx);
  let facts = measure(results, ctx), found = discoveries({ results, films: all }), empty = empties(all);
  const linked = new Set([...empty, ...facts.orgs.slice(0,6), ...found.flatMap(evidence)].map(f => f.slug));
  // 고른 것이 바뀌어도 한 번 공개한 질문은 그 주의 자료로 계속 올립니다.
  for (const s of seasons) {
    const picked = new Set(s.films), more = new Set(kept[s.week] || []);
    s.shown = s.films.concat(s.all.filter(f => !picked.has(f) && (max >= s.all.length || more.has(f.slug) || (s === current && linked.has(f.slug)))));
  }
  const published = current.shown, films = new Map(), people = new Map();
  // 첫 후보를 고른 뒤에는 실제로 열 수 있는 명단과 같은 범위에서 다시 셉니다.
  if (published.length !== all.length) {
    const visible = new Set(published.map(f => f.slug));
    const included = results.filter(r => visible.has(r.question.slug));
    facts = measure(included, ctx);
    found = discoveries({results:included, films:published});
  }
  for (const s of seasons) for (const film of s.shown) {
    if (!films.has(film.slug)) films.set(film.slug, film);
    for (const c of film.credits) for (const p of c.people) {
      if (!p.person) continue;
      const who = people.get(p.person) || { key: p.person, job: p.job, place: p.place, id: p.id, name: p.name, where: p.where, weeks: [] };
      if (who.weeks.at(-1)?.week !== s.week) who.weeks.push({ week: s.week, films: [] });
      who.weeks.at(-1).films.push({ film, person: p });
      people.set(p.person, who);
    }
  }
  const prizes = seasons.map(s => frequent(s.shown, s.week));
  return { week, seasons, films, people, prizes, categories, test, found, empty, published, facts };
}

export function findIndex(people, names, site) {
  const entries = [];
  const videos = new Map();
  for (const [work, n] of Object.entries(names)) if (work.startsWith('youtube:') && n.id) videos.set(`youtube/${n.id}`, [...(videos.get(`youtube/${n.id}`) || []), work]);
  for (const p of people.values()) {
    const keys = new Set([p.id, p.id.replace(/^@/, ''), p.name, p.name.replace(/\s/g, ''), ...(videos.get(p.key) || [])].map(k => k.toLowerCase()));
    const row = [p.key, p.name, p.where, p.weeks[0].week];
    const path = personPath(p.key,site);
    if (path !== personPath(p.key)) row.push(path);
    entries.push({ keys: [...keys], row });
  }
  const shards = Math.min(256, Math.max(4, 2 ** Math.ceil(Math.log2(entries.length / 30 || 1)))), files = new Map(Array.from({ length: shards }, (_, i) => [i.toString(16).padStart(2, '0'), Object.create(null)]));
  for (const { keys, row } of entries) for (const k of keys) (files.get(shardOf(k, shards))[k] ??= []).push(row);
  return { shards, files };
}

const calendar = (site, week) => {
  const day = nextOpen(week).replaceAll('-', '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mandeun-saramdeul//KO', 'BEGIN:VEVENT', `UID:credits-${day}@mandeun-saramdeul`, `DTSTAMP:${week.replaceAll('-', '')}T000000Z`, `DTSTART:${day}T120000Z`, `DTEND:${day}T121500Z`, 'SUMMARY:새 명단에 내 이름이 있는지 보기', `DESCRIPTION:${shortDay(nextOpen(week))} 명단이 올라옵니다. ${site.url}/find/`, `URL:${site.url}/find/`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
};

export async function build({ source, out = join(ROOT, 'dist'), data = join(ROOT, 'data'), url = process.env.SITE_URL || 'http://localhost:4173', contact = source.test ? '' : process.env.CONTACT || '', max = Number(process.env.MAX_FILMS) || Infinity, og = true, faces: wantFaces = true, localFonts = !!source.test && wantFaces, log = console.log } = {}) {
  const hidden = await readJson(join(data, 'hidden.json'), []), show = plan(source, { hidden, max, kept: await readKept(data) }), { week, films, people, prizes, seasons } = show;
  if (!show.test && !contact) throw new Error('진짜 자료로 만들 때는 이름을 빼 달라는 말을 받을 곳(메일이나 주소)을 CONTACT에 적어 주십시오');
  if (localFonts && !show.test) throw new Error('진짜 자료에는 연습용 통글꼴을 쓸 수 없습니다');
  const haveWebKit = process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH || process.env.PLAYWRIGHT_BROWSERS_PATH;
  const haveResvg = existsSync(join(ROOT,'node_modules/@resvg/resvg-wasm/index_bg.wasm'));
  if (show.test && og === true && !haveResvg && !haveWebKit) og = 'svg';
  const files = new Output(), pages = [];
  const put = (path, body, cache) => {
    if (path.split('/').some(part=>part==='.' || part==='..' || /[\\:\0]/.test(part))) throw Error('잘못된 화면 주소');
    files.put(path,body,cache);
  };
  const base = new URL(url).pathname.replace(/\/$/, '');
  const add = (path, html) => {
    if (base) html = html.replace(/(\s(?:href|src|srcset|action)=")\/(?!\/)/g, (_,attr)=>attr+base+'/');
    put(path.endsWith('/') ? decodeURIComponent(path) + 'index.html' : path, html); if (path.endsWith('/')) pages.push(path); };
  await mkdir(out,{recursive:true});
  const previous = new Set(await fileList(out)), route = routes(previous);
  const { shards, files: index } = findIndex(people, source.names, {route});
  const css = await readFile(join(ROOT, 'site/app.css'), 'utf8');
  const code = new Map([['people.js', join(ROOT, 'src/people.mjs')], ['ko.js', join(ROOT, 'src/ko.mjs')], ...(await readdir(join(ROOT, 'site'))).filter(f => f.endsWith('.js')).map(f => [f, join(ROOT, 'site', f)])]);
  for (const [name, path] of code) put(`/js/${name}`, await readFile(path));
  const site = { route, cards:new Map(), previous:seasons[1]?.week, format:og==='svg'?'svg':'png', url: url.replace(/\/$/, ''), test: show.test, week, categories: { digital: '디지털 자산', orgs: '조직', ...show.categories }, contact, shards, og, csp: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; base-uri 'none'; form-action 'self'`, preload: [], version: createHash('sha256').update(css + [...code.keys()].map(k => files.get(`/js/${k}`)).join('')).digest('hex').slice(0, 8) };

  const fontDir = join(ROOT,'design/fonts'), cache = join(data,'fonts');
  const png = !!og && og !== 'svg';
  const webkit = show.test && haveWebKit && (!png || !haveResvg);
  const fonts = png && !show.test ? await printFonts({dir:cache}) :
    png || (localFonts && webkit) ? ['NotoSerifKR-Black.ttf','GothicA1-ExtraBold.ttf'].map(f=>join(fontDir,f)) : null;
  const art = await artwork({dir:join(data,'og'), fonts, webkit, png, put});

  const order = seasons[0].films, peopleAt = new Map(), filmAt = new Map();
  site.people = new Map();
  for (const p of people.values()) {
    const who = describePerson(p, site);
    site.people.set(p.key, who);
    peopleAt.set(personPath(p.key,site), who);
  }
  const notes = coverNotes(show, site, base);
  put('/notes.json', safeJSON(notes.json));
  const render = () => {
    pages.length = 0;
    add('/',homePage(site,show.facts,order[0],show.empty,notes));
    for (const film of films.values()) {
      const i = order.indexOf(film), path = filmPath(film,site);
      filmAt.set(path,film);
      add(path,filmPage(site,film,{next:i<0 ? order[0] : order.length>1 ? order[(i+1)%order.length] : null}));
    }
    add('/found/',foundPage(site,show.found,show.facts));
    add('/empty/',emptyPage(site,show.empty));
    add('/find/',findPage(site,show.empty));
    add('/q/',listPage(site,{films:show.published}));
    const cats = new Map();
    for (const season of seasons) for (const f of season.shown) for (const c of f.categories) {
      if (!cats.has(c)) cats.set(c,new Map());
      const group = cats.get(c);
      if (!group.has(f.slug)) group.set(f.slug,f);
    }
    for (const [c,list] of cats) add(categoryPath(c,site),listPage(site,{films:[...list.values()],category:c}));
    for (const [path,who] of peopleAt) add(path,personPage(site,who,show.empty));
    const weeks = seasons.map(s=>s.week);
    for (const a of prizes) add(`/awards/${a.week}/`,awardsPage(site,a,weeks));
    add('/awards/',awardsPage(site,prizes[0],weeks,true));
    add('/about/',aboutPage(site));
    add('/404.html',lostPage(site));
  };
  const install = fonts => {
    for (const [name,body] of fonts.files) put('/fonts/'+name,body);
    site.preload = fonts.preload.slice(0,4);
    put('/app.css',fonts.css+'\n'+css);
  };
  put('/app.css',css);
  if (localFonts) install(await proofFonts(fontDir));
  render();
  if (wantFaces && !localFonts) {
    const texts = [...files.keys()].filter(p=>p.endsWith('.html')).map(p=>files.get(p).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g,' ').replace(/<[^>]+>/g,' '));
    install(await webFonts([...texts,...[...code.keys()].map(k=>String(files.get('/js/'+k)))],{dir:cache}));
    render();
  }
  if (og) {
    const jobs = new Map();
    for (const [path,meta] of site.cards) {
      const dest = decodeURIComponent(meta.picture.slice(site.url.length));
      if (!jobs.has(dest)) jobs.set(dest, layout(meta,site,peopleAt.get(path),filmAt.get(path)));
    }
    await art.cards(jobs);
  }

  for (const [name, body] of index) put(`/find/${name}.json`, JSON.stringify(body));
  put('/next.ics', calendar(site, week));
  put('/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 26"><path fill="none" stroke="#bd2b19" stroke-linecap="round" stroke-width="2" d="M2 17C1 9 4 2 10.5 2S20 8 19 16M5.5 21C4.5 15 4.5 6 10.5 6S16.5 13 15.5 22M9 24.5C10.5 20 8.5 11 10.5 10.2S12.5 18 12 24"/></svg>');
  put('/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);
  put('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `<url><loc>${esc(site.url+p)}</loc><lastmod>${site.cards.get(p).week}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  put('/_headers', `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: ${site.csp}; frame-ancestors 'none'\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/next.ics\n  Content-Type: text/calendar; charset=utf-8\n`);

  checkPlanned(files.sizes);
  await eachFile(previous,async path=>{
    if (!files.has(path)) await rm(join(out,path));
  });
  let written = 0;
  await eachFile(files.keys(),async path=>{
    const body = await files.read(path);
    const file = join(out,path);
    if (previous.has(path)) {
      if ((await readFile(file)).equals(Buffer.isBuffer(body) ? body : Buffer.from(body))) return;
    } else await mkdir(dirname(file),{recursive:true});
    await writeFile(file,body);
    written++;
  });
  const size = await measureSite(out);
  log(`전체 ${size.bytes}바이트, 파일 ${written}개 기록, 공유 그림 ${art.stats.rendered}장 제작, ${art.stats.reused}장 재사용`);
  if (!show.test) await writeJson(join(data,'dist.json'),
    Object.fromEntries([...files.sizes].map(([path,size]) => [path.slice(1),size])));
  if (!show.test) for (const s of seasons) await writeJson(join(data, 'picked', s.week + '.json'), { week: s.week, seen: s.seen, fit: s.fit, first: s.first, films: s.films.map(f => f.slug), shown: s.shown.map(f => f.slug) });
  log(`${show.test ? '시험 자료' : week + ' 주'}: 명단 ${films.size}편, 사람 ${people.size}명, 파일 ${files.size}개\n첫 화면: ${order[0].question} (${seasons[0].first.why})`);
  return { files, site, show, art:art.stats, size, written };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = join(ROOT, 'data'), at = process.argv.indexOf('--out'), out = at > 0 ? resolve(process.argv[at + 1]) : join(ROOT, 'dist'), real = process.argv.includes('--fixture') ? null : await loadReal(data);
  if (process.argv.includes('--real') && !real?.weeks.length) throw new Error('data/raw에 받은 답이 없습니다. GENRANK_API_KEY를 넣고 npm run week를 먼저 돌려 주십시오');
  if (!real?.weeks.length) console.log('시험 자료(fixture/plants.json)로 만듭니다');
  const source = real?.weeks.length ? real : await loadFixture();
  await build({ source, out, localFonts: !!source.test || process.argv.includes('--local-fonts') });
}
