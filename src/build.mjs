// 자료를 정적 화면으로 만듭니다. node src/build.mjs [--fixture | --real]
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, writeJson } from './genrank.mjs';
import { hiddenSet, toFilm, visibleResults } from './films.mjs';
import { discoveries, empties, evidence } from './found.mjs';
import { awards } from './awards.mjs';
import { pick } from './pick.mjs';
import { readKept } from './kept.mjs';
import { cleanPairs } from './dates.mjs';
import { shardOf } from './people.mjs';
import { nextOpen, shortDay } from './ko.mjs';
import { START, aboutPage, awardsPage, emptyPage, filmPage, filmPath, findPage, foundPage, listPage, lostPage, personPage, personPath } from './html.mjs';
import { printFonts, webFonts } from './fonts.mjs';
import { awardsCard, emptyCard, filmCard, foundCard, homeCard, painter, personCard } from './og.mjs';
import { paletteOrder, tone } from '../site/art.js';
import { sentencesOf } from './drawing.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// 받아 둔 주를 모두 읽습니다. 새 주가 앞에 옵니다.
export async function loadReal(data) {
  const names = await readdir(join(data, 'raw')).catch(() => []), weeks = [];
  for (const week of names.filter(n => /^\d{4}-\d\d-\d\d$/.test(n)).sort().reverse()) {
    const files = await readdir(join(data, 'raw', week, 'q')).catch(() => []), results = [];
    for (const f of files.sort()) { const r = await readJson(join(data, 'raw', week, 'q', f)); if (r?.responses) results.push(r); }
    if (results.length) weeks.push({ week, results });
  }
  return { weeks, names: await readJson(join(data, 'names.json'), {}), years: await readJson(join(data, 'years.json'), {}), pairs: await readJson(join(data, 'pairs.json'), []), categories: await readJson(join(data, 'categories.json'), {}) };
}
export async function loadFixture(root = ROOT) {
  const one = await readJson(join(root, 'fixture/plants.json')), extra = await readJson(join(root, 'fixture/extra.json'));
  return { weeks: [{ week: one.week_start, results: [one] }], names: extra.names, years: extra.years, pairs: [], categories: extra.categories, test: true };
}

// 자료 → 화면에 올릴 것. 파일을 쓰지 않습니다.
export function plan({ weeks, names, years, pairs, categories, test = false }, { hidden = [], max = 300, kept = {} } = {}) {
  const ctx = { names, years, pairs: Object.assign([...pairs], { clean: cleanPairs(pairs) }), hidden: hiddenSet(hidden), test };
  const seasons = weeks.map(({ week, results }) => ({ week, ...pick(results.map(r => toFilm(r, ctx)), { max }) })).filter(s => s.films.length);
  if (!seasons.length) throw new Error('이름을 올릴 대답이 하나도 없습니다');
  const prizes = seasons.map((s, i) => {
    const earlier = seasons.slice(i + 1);
    return awards(s.films, { all: s.all, week: s.week, before: earlier.length ? new Set(earlier.flatMap(e => e.films.flatMap(f => f.credits.flatMap(c => c.people.map(p => p.person)))).filter(Boolean)) : null });
  });

  // 첫 화면과 상은 고른 대답에서 정합니다. 빈자리와 근거에 실릴 질문은 받은 대답 전체에서 찾습니다.
  const [current] = seasons, { week, all } = current;
  const results = visibleResults(weeks.find(w => w.week === week).results, ctx);
  const found = discoveries({ results, films: all, awards: prizes[0] }), empty = empties(all);
  const linked = new Set([...empty, ...found.flatMap(evidence)].map(f => f.slug));
  // 고른 것이 바뀌어도 한 번 공개한 질문은 그 주의 자료로 계속 올립니다.
  for (const s of seasons) {
    const picked = new Set(s.films), more = new Set(kept[s.week] || []);
    s.shown = s.films.concat(s.all.filter(f => !picked.has(f) && (more.has(f.slug) || (s === current && linked.has(f.slug)))));
  }
  const published = current.shown, films = new Map(), people = new Map();
  for (const s of seasons) for (const film of s.shown) {
    if (!films.has(film.slug)) films.set(film.slug, film);
    for (const c of film.credits) for (const p of c.people) {
      if (!p.person) continue;
      const who = people.get(p.person) || { key: p.person, place: p.place, id: p.id, name: p.name, where: p.where, weeks: [] };
      if (who.weeks.at(-1)?.week !== s.week) who.weeks.push({ week: s.week, films: [] });
      who.weeks.at(-1).films.push({ film, person: p });
      people.set(p.person, who);
    }
  }
  const tones = paletteOrder([...films.keys()], seasons[0].films.length);
  let index = 0;
  for (const film of films.values()) film.tone = tones[index++];
  return { week, seasons, films, people, prizes, categories, test, found, empty, published };
}

// 출연 정보와 영상에 얹을 문장. 화면에는 이웃의 이름을 전송하지 않습니다.
export function reelOf(person, test) {
  const { film, person: me } = person.weeks[0].films.find(f => f.film.line) || person.weeks[0].films[0];
  const rows = film.credits.flatMap(c => c.people.map((p, i) => ({ job: i ? '' : c.job, at: c.job, name: p.name, sub: p.where || '', ...(p.key === me.key && { me: true, role: c.job }) }))), at = rows.findIndex(r => r.me);
  const near = rows.slice(Math.max(0, at - 5), at + 6);
  if (near[0] && !near[0].job) near[0].job = near[0].at;
  return { name: person.name, question: film.question, lines: sentencesOf(person).map(s => s.text), tone: tone(person.name), rows: near.map(({ at, ...r }) => r), week: film.week, test };
}

export function findIndex(people, names) {
  const entries = [];
  const videos = new Map();
  for (const [work, n] of Object.entries(names)) if (work.startsWith('youtube:') && n.id) videos.set(`youtube/${n.id}`, [...(videos.get(`youtube/${n.id}`) || []), work]);
  for (const p of people.values()) {
    const keys = new Set([p.id, p.id.replace(/^@/, ''), p.name, p.name.replace(/\s/g, ''), ...(videos.get(p.key) || [])].map(k => k.toLowerCase()));
    entries.push({ keys: [...keys], row: [p.key, p.name, p.where, p.weeks[0].week] });
  }
  const shards = Math.min(256, Math.max(4, 2 ** Math.ceil(Math.log2(entries.length / 30 || 1)))), files = new Map(Array.from({ length: shards }, (_, i) => [i.toString(16).padStart(2, '0'), {}]));
  for (const { keys, row } of entries) for (const k of keys) (files.get(shardOf(k, shards))[k] ??= []).push(row);
  return { shards, files };
}

const calendar = (site, week) => {
  const day = nextOpen(week).replaceAll('-', '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mandeun-saramdeul//KO', 'BEGIN:VEVENT', `UID:credits-${day}@mandeun-saramdeul`, `DTSTAMP:${week.replaceAll('-', '')}T000000Z`, `DTSTART:${day}T120000Z`, `DTEND:${day}T121500Z`, 'SUMMARY:새 명단에 내 이름이 있는지 보기', `DESCRIPTION:${shortDay(nextOpen(week))} 명단이 올라옵니다. ${site.url}/find/`, `URL:${site.url}/find/`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
};

export async function build({ source, out = join(ROOT, 'dist'), data = join(ROOT, 'data'), url = process.env.SITE_URL || 'http://localhost:4173', contact = process.env.CONTACT || '', max = Number(process.env.MAX_FILMS) || 300, og = true, faces: wantFaces = true, log = console.log } = {}) {
  const hidden = await readJson(join(data, 'hidden.json'), []), show = plan(source, { hidden, max, kept: await readKept(data) }), { week, films, people, prizes, seasons } = show;
  if (!show.test && !contact) throw new Error('진짜 자료로 만들 때는 이름을 빼 달라는 말을 받을 곳(메일이나 주소)을 CONTACT에 적어 주십시오');
  // 꾸러미를 설치하지 않은 곳에서도 시험 자료는 외부 접속 없이 SVG 원본으로 둘러봅니다.
  if (show.test && og === true && !existsSync(join(ROOT, 'node_modules/@resvg/resvg-wasm/index_bg.wasm'))) {
    og = 'svg';
    wantFaces = false;
    log('시험 자료에 쓸 PNG 변환기가 없어 공유 그림은 SVG로 두고 기기의 글꼴을 씁니다');
  }
  const files = new Map(), put = (path, body) => files.set(path, body), pages = [];
  const add = (path, html) => { put(path.endsWith('/') ? decodeURIComponent(path) + 'index.html' : path, html); if (path.endsWith('/')) pages.push(path); };
  const { shards, files: index } = findIndex(people, source.names);
  const css = await readFile(join(ROOT, 'site/app.css'), 'utf8');
  const code = new Map([['people.js', join(ROOT, 'src/people.mjs')], ['ko.js', join(ROOT, 'src/ko.mjs')], ...(await readdir(join(ROOT, 'site'))).filter(f => f.endsWith('.js')).map(f => [f, join(ROOT, 'site', f)])]);
  for (const [name, path] of code) put(`/js/${name}`, await readFile(path));
  const site = { url: url.replace(/\/$/, ''), test: show.test, week, categories: { digital: '디지털 자산', orgs: '조직', ...show.categories }, contact, shards, og, csp: `default-src 'self'; script-src 'self' 'sha256-${createHash('sha256').update(START).digest('base64')}'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; base-uri 'none'; form-action 'self'`, preload: [], version: createHash('sha256').update(css + [...code.keys()].map(k => files.get(`/js/${k}`)).join('')).digest('hex').slice(0, 8) };

  // 첫 화면의 다음은 고른 순서대로, 지난 주에만 있던 대답의 다음은 첫 대답입니다.
  const order = seasons[0].films, others = new Map([...people].map(([k, p]) => [k, p.weeks[0].week === week ? p.weeks[0].films.length : 0]));
  const render = () => {
    pages.length = 0;
    add('/', filmPage(site, order[0], { home: true, next: order[1], others, fact: show.found[0] }));
    for (const film of films.values()) { const i = order.indexOf(film); add(filmPath(film), filmPage(site, film, { next: i < 0 ? order[0] : order.length > 1 ? order[(i + 1) % order.length] : null, others })); }
    add('/found/', foundPage(site, show.found, seasons[0].all.length, prizes[0].read));
    add('/empty/', emptyPage(site, show.empty));
    add('/find/', findPage(site, show.empty));
    add('/q/', listPage(site, { films: show.published }));
    const cats = new Map();
    for (const f of films.values()) for (const c of f.categories) cats.set(c, [...(cats.get(c) || []), f]);
    for (const [c, list] of cats) add(`/c/${encodeURIComponent(c)}/`, listPage(site, { films: list, category: c }));
    for (const p of people.values()) add(personPath(p.key), personPage(site, { ...p, og: pictured.has(p.key) ? `/og${personPath(p.key).slice(0, -1)}.png` : '/og/home.png' }, reelOf(p, show.test), show.empty));
    const weeks = seasons.map(s => s.week);
    prizes.forEach((a, i) => {
      const html = awardsPage(site, a, { weeks, hasPerson: k => people.has(k), og: `/og/awards/${a.week}.png` });
      add(`/awards/${a.week}/`, html);
      if (!i) put('/awards/index.html', html);
    });
    add('/about/', aboutPage(site));
    add('/404.html', lostPage(site));
  };
  // 깃허브 페이지에는 1GB까지 올립니다. 사람 그림은 한 장이 65KB쯤이라 새 주의 사람부터 7,500명까지 그립니다.
  const pictured = new Set([...people.keys()].slice(0, 7500));
  render();

  // 화면에 나온 글자로 글꼴을 만들고, 그 주소를 넣어 한 번 더 그립니다.
  let faces = '';
  if (wantFaces) try {
    const texts = [...files].filter(([p]) => p.endsWith('.html')).map(([, h]) => String(h).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' '));
    const fonts = await webFonts([...texts, [...code.keys()].map(k => String(files.get(`/js/${k}`)).replace(/\/\/.*$/gm, '')).join('')], { dir: join(data, 'fonts') });
    for (const [name, body] of fonts.files) put(`/fonts/${name}`, body);
    faces = fonts.css; site.preload = fonts.preload.slice(0, 4);
    render();
  } catch (e) { log(`글꼴을 담지 못해 기기의 글꼴로 보입니다: ${e.message}`); }
  put('/app.css', faces + '\n' + css);

  if (og) {
    const paint = og === 'svg' ? svg => svg : await painter({ fonts: await printFonts({ dir: join(data, 'fonts') }), dir: join(data, 'og') });
    const image = async (name, svg) => put(`/og/${name}.${og === 'svg' ? 'svg' : 'png'}`, await paint(svg));
    await image('home', homeCard(order[0]));
    await image('found', foundCard(site, show.found[0]));
    await image('empty', emptyCard(site));
    for (const film of films.values()) await image(`q/${film.slug}`, filmCard(film));
    for (const a of prizes) await image(`awards/${a.week}`, awardsCard(a, show.test));
    for (const p of people.values()) if (pictured.has(p.key)) await image(`p/${p.key}`, personCard(p, show.test));
  }

  for (const [name, body] of index) put(`/find/${name}.json`, JSON.stringify(body));
  put('/next.ics', calendar(site, week));
  put('/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#050505"/><path d="M6 9h7M16 9h10M6 16h7M16 16h7M6 23h7M16 23h9" stroke="#e8e4da" stroke-width="2"/></svg>');
  put('/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);
  put('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `<url><loc>${site.url}${p}</loc><lastmod>${week}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  put('/_headers', `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: ${site.csp}; frame-ancestors 'none'\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/next.ics\n  Content-Type: text/calendar; charset=utf-8\n`);

  // 폴더 아래에 올릴 때(예: github.io/makers)는 화면 속의 주소 앞에 그 폴더를 붙입니다
  const base = new URL(site.url).pathname.replace(/\/$/, '');
  if (base) for (const [path, body] of files) if (path.endsWith('.html')) files.set(path, body.replace(/(\s(?:href|src|action)=")\/(?!\/)/g, `$1${base}/`));

  await rm(out, { recursive: true, force: true });
  for (const [path, body] of files) { const file = join(out, path); await mkdir(dirname(file), { recursive: true }); await writeFile(file, body); }
  if (!show.test) for (const s of seasons) await writeJson(join(data, 'picked', s.week + '.json'), { week: s.week, seen: s.seen, fit: s.fit, first: s.first, films: s.films.map(f => f.slug), shown: s.shown.map(f => f.slug) });
  log(`${show.test ? '시험 자료' : week + ' 주'}: 명단 ${films.size}편, 사람 ${people.size}명, 파일 ${files.size}개\n첫 화면: ${order[0].question} (${seasons[0].first.why})`);
  return { files, site, show };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = join(ROOT, 'data'), at = process.argv.indexOf('--out'), out = at > 0 ? resolve(process.argv[at + 1]) : join(ROOT, 'dist'), real = process.argv.includes('--fixture') ? null : await loadReal(data);
  if (process.argv.includes('--real') && !real?.weeks.length) throw new Error('data/raw에 받은 답이 없습니다. GENRANK_API_KEY를 넣고 npm run week를 먼저 돌려 주십시오');
  if (!real?.weeks.length) console.log('시험 자료(fixture/plants.json)로 만듭니다');
  await build({ source: real?.weeks.length ? real : await loadFixture(), out });
}
