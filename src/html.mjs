// 화면의 HTML을 만듭니다. 자료는 모두 esc를 거칩니다.
import { colors, portrait, portraits, arrange, cast, PAPER, AWARDS, FACTS, SEARCH, OPEN } from '../site/art.js';
import { FOLK } from '../site/folk.js';
import { sentence, sentencesOf, worksOf, winnerOf } from './drawing.mjs';
import { JOBS, jobOf } from './people.mjs';
import { categoryPage, questionPage } from './films.mjs';
import { branch, evidence } from './found.mjs';
import { isStale, josa, longDay, nextOpen, pieces, readBy, several, shortDay, together, weekday } from './ko.mjs';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const json = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
const out = (href, inner, cls = '') => `<a${cls && ` class="${cls}"`} href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>`;

// 주최 측은 링크만으로는 출처로 치지 않습니다. 사람이 보는 글로 이 말을 그대로 적습니다(2026-12-27 메일)
const SOURCE = '출처: GenRank.com', HOME = 'https://www.genrank.com/ko-kr';
const measured = week => `${shortDay(week)} 측정, ${SOURCE}`;

export const TAGLINE = 'AI의 대답 한 문장을, AI가 읽은 글을 쓴 사람들이 받치고 있습니다';
export const filmPath = film => `/q/${encodeURIComponent(film.slug)}/`;
export const personPath = key => `/p/${key.split('/').map(encodeURIComponent).join('/')}/`;
export const START = `for(const type of ['pointerdown','keydown','wheel','touchstart','scroll'])addEventListener(type,()=>document.documentElement.dataset.touched='1',{once:true,passive:true})`;

const links = [['', '첫 화면'], ['find', '내 이름 찾기'], ['found', '찾은 것'], ['empty', '빈자리'], ['q', '모든 대답']];
const foot = (week, here) => `<footer class="bottom">
<p class="stale" data-week="${week}"${isStale(week) ? '' : ' hidden'}>새 측정을 아직 받지 못했습니다. ${shortDay(week)}에 측정한 명단입니다</p>
<nav class="links" aria-label="이어서 볼 곳">${links.map(([key, label]) => `<a href="${key ? '/' + key + '/' : '/'}"${here === key ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav></footer>`;

export function page(site, { title, desc, path, og = '/og/home.png', cls = '', body, palette = PAPER, scripts = [], here = null, first = false }) {
  const paint = colors[palette], vars = Object.entries(paint).map(([name, value]) => `--${name}:${value}`).join(';');
  const url = site.url + path, picture = site.og ? site.url + (site.og === 'svg' ? og.replace(/\.png$/, '.svg') : og) : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${esc(site.csp)}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="만든 사람들"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">
${picture ? `<meta property="og:image" content="${esc(picture)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="${paint.ground}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
${site.preload.map(f => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="/app.css?${site.version}">
${first ? `<script>${START}</script>` : ''}
${['foot', ...scripts].map(s => `<script type="module" src="/js/${s}.js?${site.version}"></script>`).join('\n')}
</head>
<body class="${cls}" style="${vars}">
${body}
${foot(site.week, here)}
</body>
</html>
`;
}

const test = site => site.test ? '<span class="test">시험 자료</span>' : '';
const top = site => `<header class="mast">${test(site)}<a class="brand" href="/">만든 사람들</a></header>`;
const old = (year, week) => year && Number(week.slice(0, 4)) - year >= 4;
const aboutWork = (w, week) => w.year ? (old(w.year, week) ? `${w.year}년에 쓴 글` : `${w.year}년`) : '';
// 한 사람이 화면 가득 하나를 들어 올립니다. 든 글의 폭을 어림해 글자 크기를 정합니다.
const span = text => [...text].reduce((n, ch) => n + (/[가-힣]/.test(ch) ? .96 : /\s/.test(ch) ? .3 : /[A-Zmw]/.test(ch) ? .9 : .6), 0).toFixed(2);
const giant = (held, seed, words, text = '', gone = false) => `<section class="giant"${text ? ` style="--n:${span(text)}"` : ''}><div class="held">${held}</div>${portrait(seed, gone)}<div class="words">${words}</div></section>`;
const quoted = t => t ? `「${esc(t)}」` : '';

function who(p, week, more) {
  const w = p.works[0], one = p.works.length === 1, year = one ? aboutWork(w, week) : '';
  const where = [p.where && esc(p.where), year && (old(w.year, week) ? `<strong>${year}</strong>` : year)].filter(Boolean).join(', ');
  const head = `<b>${esc(p.name)}</b>${where ? `<span>${where}</span>` : ''}${one && w.title ? `<span class="t">${quoted(w.title)}</span>` : ''}`;
  const works = one ? '' : `<ul class="works">${p.works.map(w => `<li>${out(w.url, `${quoted(w.title) || '원글 열기'}${w.year ? `, ${aboutWork(w, week)}` : ''}`)}</li>`).join('')}</ul>`;
  return `<li class="who${jobOf(p.job).solo ? ' solo' : ''}${p.big ? ' big' : ''}">${out(w.url, head, 'name')}${works}<p>${esc(readBy(p.ais))}</p>${p.person ? `<a class="more" href="${personPath(p.person)}">${more ? `다른 대답 ${pieces(more)}에도 나옵니다` : '이 사람 보기'}</a>` : ''}</li>`;
}

export function filmBody(site, film, { next, others = new Map(), home = false, fact } = {}) {
  const day = longDay(film.week), H = home ? ['p', 'h1'] : ['h1', 'p'];
  const ask = `<${H[0]} class="q">${esc(film.question)}</${H[0]}>`;
  const brand = `<${H[1]} class="brand"><a href="/">만든 사람들</a></${H[1]}>`;
  const by = film.line?.ai || 'AI';
  const works = worksOf(film), held = new Set(works.filter(w => w.self).map(w => w.key || w.name));
  const voices = `<section class="job"><h2>목소리</h2><ul>${film.voices.map(v => `<li class="who${v.silent ? ' none' : ''}"><b>${esc(v.ai)}</b><p>${v.silent ? '누구의 글을 읽었는지 밝히지 않았습니다' : v.works ? `읽은 글 ${josa(pieces(v.works), '을', '를')} 밝혔습니다` : '밝힌 글 가운데 이름을 옮길 것이 없습니다'}</p></li>`).join('')}</ul></section>`;
  const cats = film.categories.slice(0, 1).map(c => `<a href="/c/${encodeURIComponent(c)}/">${esc(site.categories[c] || c)}</a>`).join('');
  return `<main class="film" data-week="${film.week}" data-works="${film.works}">
<section class="carry">
<header class="top"><div class="ask">${ask}${out(questionPage(film), 'GenRank.com에서 보기', 'src')}</div>${brand}</header>
<div class="controls">
<div class="guide"><div class="intro">
<p class="what">AI가 읽고 대답한 글을 누가 썼는지 보여 줍니다</p>
${home && fact ? `<a class="discovery" href="/found/">${esc(fact.headline)}</a>` : ''}
</div><div class="hint">한 사람을 눌러 빼 보세요${held.size ? `<button type="button" class="self">제 이름을 받친 ${pieces(held.size, '곳')} 빼기</button>` : ''}</div></div>
<div class="card" aria-hidden="true"><button class="back" hidden>모두 돌려놓기</button><div class="detail" role="status"><b></b>의 글을 뺐습니다<span class="count"></span><span class="article"></span></div>
<div class="links"><a class="original" target="_blank" rel="noopener">원글 열기</a><a class="other">이 사람의 다른 대답</a></div></div></div>
<blockquote>${esc(sentence(film))}</blockquote>
<div class="stage"></div>
<footer class="foot">${out(questionPage(film), `<span>${esc(by)}의 대답, ${shortDay(film.week)} 측정, <i>${SOURCE}</i></span>`)}<nav><form action="/find/"><input name="q" aria-label="블로그나 채널의 주소" placeholder="blog.naver.com/아이디" inputmode="url" autocapitalize="off" spellcheck="false"><button type="submit">내 글 찾기</button></form><a href="#names">이름 모두 보기</a><a href="${filmPath(next || film)}" id="next">다음 대답</a></nav></footer>
<script type="application/json" id="film">${json(works)}</script>
</section>
<div class="roll sheet" id="names" tabindex="-1">
<header>${test(site)}<p>${TAGLINE}</p><p class="title">${esc(film.question)}</p>
${out(questionPage(film), `GenRank.com이 AI ${several(film.voices.length)}에게 물었습니다<br>${day}`)}</header>
${film.credits.map(c => `<section class="job"><h2>${esc(c.job)}</h2><ul>${c.people.map(p => who(p, film.week, Math.max(0, (others.get(p.person) || 1) - 1))).join('')}</ul></section>`).join('\n')}
${voices}
<section class="end"><p class="title">${film.works ? `이 대답은 글 ${josa(pieces(film.works),'을','를')} 읽고 나왔습니다<br>${film.solo ? `그중 ${pieces(film.solo)}은 혼자 쓴 글입니다` : '혼자 쓴 글은 없습니다'}` : '이 대답에 이름을 올릴 글이 없습니다'}</p>
<p>${day}에 측정한 답입니다</p>
<p>${out(questionPage(film), SOURCE, 'line')}</p>
${next ? `<p class="then">다음 대답<a href="${filmPath(next)}">${esc(next.question)}</a></p>` : `<p class="then">${site.test ? '시험 자료에는 대답이 하나뿐입니다<br>다음 대답을 누르면 이 문장이 다시 나옵니다' : '이번 주의 대답은 여기까지입니다'}</p>`}
<p class="links">${cats}<a href="/awards/">시상식</a><a href="/q/">모든 대답</a><a href="/about/">안내</a></p></section>
</div>
</main>
<p class="note" role="status"></p>`;
}

export function filmPage(site, film, opt) {
  const names = film.credits.flatMap(c => c.people).filter(p => p.person).slice(0, 4).map(p => p.name).join(', ');
  const desc = film.works ? `「${film.question}」에 AI ${josa(several(film.voices.length), '이', '가')} 답하며 읽은 글 ${pieces(film.works)}. ${names}${film.works > 4 ? '까지' : ''} 이름과 원글을 올립니다. ${longDay(film.week)} 측정, 출처 GenRank.com`
    : `「${film.question}」에 답한 AI와 출처를 밝혔는지 살펴봅니다. ${longDay(film.week)} 측정, 출처 GenRank.com`;
  return page(site, opt.home
    ? { title: '만든 사람들: AI의 대답을 먼저 쓴 사람들의 이름', desc: `${TAGLINE}. 이번 첫 대답은 「${film.question}」입니다. ${longDay(film.week)} 측정, 출처 GenRank.com`, path: '/', body: filmBody(site, film, opt), cls: 'at-film', palette: film.tone, scripts: ['carry'], first: true }
    : { title: `${film.question} 이 대답을 만든 사람들`, desc, path: filmPath(film), og: `/og/q/${film.slug}.png`, body: filmBody(site, film, opt), cls: 'at-film', palette: film.tone, scripts: ['carry'], first: true });
}

const calendar = week => `<p><a class="line" href="/next.ics" download="만든사람들.ics">${josa(shortDay(nextOpen(week)), '을', '를')} 달력에 넣기</a></p>`;
const copy = '<button type="button" class="copy" hidden>질문 복사</button>';

function suggestions(empty, personal = false) {
  const category = personal && empty.length && branch(empty[0]);
  return `${empty.length ? `<h3>${personal ? '같은 분야에서 아직 비어 있는 질문' : '받쳐 줄 사람을 기다리는 대답'}</h3>
<ul class="suggestions">${empty.slice(0, 3).map(f => `<li><a href="${filmPath(f)}">${esc(f.question)}</a>${personal ? copy : ''}</li>`).join('')}</ul>` : ''}
<p><a href="/empty/${category ? '?c=' + encodeURIComponent(category) : ''}">빈자리 모두 보기</a></p>`;
}

function forWriter(site, p, empty) {
  const last = p.weeks[0], works = new Map(), fields = new Set();
  for (const { film, person } of last.films) {
    fields.add(branch(film));
    if (last.week === site.week) for (const w of person.works) works.set(w.work, w);
  }
  const related = empty.filter(f => fields.has(branch(f)));
  return `<section class="part writer"><h2>이 글을 쓰셨나요</h2>
<p>AI가 지금 읽는 글은 ${works.size ? pieces(works.size) + '입니다' : '없습니다'}. 값이나 날짜가 바뀌었으면 고쳐 두세요. 다음 측정은 ${shortDay(nextOpen(site.week))}입니다</p>
<ul class="works">${[...works.values()].map(w => `<li>${quoted(w.title) || esc(new URL(w.url).hostname)} ${out(w.url, '원글 열기')}</li>`).join('')}</ul>
${related.length ? suggestions(related, true) : ''}${calendar(site.week)}</section>`;
}

export function personPage(site, p, reel, empty = []) {
  const now = p.weeks[0].week === site.week, last = p.weeks[0], n = last.films.length, jobs = [...new Set(p.weeks.flatMap(w => w.films.map(f => f.person.job)))];
  const lead = now ? `이번 주 AI의 대답 ${pieces(n)}에 이름이 올랐습니다` : `${shortDay(site.week)} 명단에는 없습니다. ${shortDay(last.week)} 명단의 대답 ${pieces(n)}에 이름이 올랐습니다`;
  const lines = sentencesOf(p), { rows, ...data } = reel;
  const body = `<main class="person">
<section class="alone">
<header class="top"><p class="q">AI의 대답 ${pieces(n)}이 이 사람의 글을 읽었습니다</p><a class="brand" href="/">만든 사람들</a></header>
<div class="stack">${lines.map(({text, film}) => `<a href="${filmPath(film)}">${esc(text)}</a>`).join('')}</div>
${portrait(p.name)}<h1>${esc(p.name)}</h1>
<footer class="foot">${out(questionPage(lines[0].film), `<span>${shortDay(lines[0].film.week)} 측정, <i>${SOURCE}</i></span>`)}<button id="make" hidden>내 영상 저장</button></footer>
</section>
<div class="sheet">
<div class="reel"><p class="status" role="status"></p><canvas id="screen" width="1080" height="1920" hidden aria-label="만들고 있는 영상"></canvas></div>
${forWriter(site, p, empty)}
<header><p class="small">그림은 본인의 모습이 아닙니다</p>${test(site)}<p>${esc(p.where || jobs[0])}</p><p class="lead">${lead}</p></header>
${p.weeks.map(w => `<section class="part"><h2>${longDay(w.week)} 주</h2>${w.films.map(({ film, person }) => `<article class="job"><h3>${esc(person.job)}</h3><div>
<a class="name" href="${filmPath(film)}"><b>${esc(film.question)}</b></a><p>${esc(readBy(person.ais))}</p>
<ul class="works">${person.works.map(x => `<li>${out(x.url, `${quoted(x.title) || '원글 열기'}${x.year ? `, ${aboutWork(x, w.week)}` : ''}`)}</li>`).join('')}<li>${out(questionPage(film), 'GenRank.com에서 이 질문 보기')}</li></ul></div></article>`).join('')}</section>`).join('\n')}
<section class="part last"><p>${out(HOME, SOURCE, 'line')}</p><p class="links"><a href="/awards/">시상식</a><a href="/about/#remove">이 이름을 빼 주세요</a></p></section>
</div></main>
<script type="application/json" id="reel">${json(data)}</script>`;
  return page(site, { title: `${p.name}${p.where ? ` (${p.where})` : ''}, AI의 대답에 오른 이름`, desc: `${p.name}${p.where ? ` (${p.where})` : ''}: ${lead}. 맡은 일은 ${jobs.join(', ')}입니다. ${longDay(last.week)} 측정, 출처 GenRank.com`, path: personPath(p.key), og: p.og, body, cls: 'at-sheet', palette: data.tone, scripts: ['alone', 'reel', 'copy'] });
}

export function findPage(site, empty = []) {
  const next = nextOpen(site.week);
  const body = `${top(site)}
<main class="find">
<form id="find" action="/find/" data-week="${site.week}" data-shards="${site.shards}"><section class="giant"><div class="held"><div class="field"><input id="who" name="q" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="blog.naver.com/아이디"><button type="submit">찾기</button></div></div>
<div class="holder">${portrait('찾기')}</div>
<div class="words"><h1>내 이름도 있을까</h1><p><label for="who">블로그나 채널의 주소</label>를 넣어 주세요. 아이디만 넣어도 됩니다</p></div></section></form>
<div class="sheet"><div class="answer" role="status"></div>
<p class="from">${out(HOME, measured(site.week), 'line')}</p>
<noscript><p>자바스크립트가 꺼져 있습니다. 첫 화면의 주소 뒤에 p/naver/아이디/ 나 p/tistory/아이디/ 를 붙이면 그 사람의 화면이 바로 열립니다. 유튜브는 p/youtube/@채널아이디/ 입니다.</p></noscript>
<template id="none"><p class="lead">${shortDay(site.week)} 명단에는 없습니다</p><p class="soon">다음 명단은 ${shortDay(next)} ${weekday(next)}에 올라옵니다</p>${calendar(site.week)}${suggestions(empty)}<p class="links"><a href="/q/">이번 주의 모든 대답</a></p></template>
</div></main>`;
  return page(site, { title: '내 이름도 있을까: 블로그 주소로 찾기', desc: `네이버 블로그, 티스토리, 유튜브의 주소를 넣으면 ${longDay(site.week)} 주 AI의 대답에 이름이 올랐는지 알려 드립니다. 출처 GenRank.com`, path: '/find/', body, palette: SEARCH, cls: 'at-sheet', here: 'find', scripts: ['find'] });
}

export function awardsPage(site, a, { weeks, hasPerson, og }) {
  const films = list => `<ul class="works pairs">${list.slice(0, 3).map(f => `<li><a href="${filmPath(f)}">${esc(f.question)}</a>${out(questionPage(f), 'GenRank.com', 'src')}</li>`).join('')}</ul>${list.length > 3 ? `<p>그 밖에도 대답 ${josa(pieces(list.length - 3),'이','가')} 있습니다</p>` : ''}`;
  const winner = (x, kind) => {
    const w = x.item, p = kind === 'people' ? w : w.who, link = p.person && hasPerson(p.person) ? personPath(p.person) : '';
    const name = `<b>${esc(p.name)}</b>${p.where ? `<span>${esc(p.where)}</span>` : ''}`;
    const articles = kind === 'works' ? [w] : [...w.works.values()].slice(0,3);
    return `<div class="who solo">${link ? `<a class="name" href="${link}">${name}</a>` : `<div class="name">${name}</div>`}<p class="because">${esc(x.because)}</p><ul class="works">${articles.map(item=>`<li>${out(item.url, quoted(item.title) || '원글 열기')}</li>`).join('')}</ul>${films(w.films)}</div>`;
  };
  const mute = a.silent.filter(s => s.silent).sort((x, y) => y.silent / y.answers - x.silent / x.answers), told = a.silent.filter(s => !s.silent).map(s => s.ai);
  const stood = portraits(a.list.map(x => ({ name: winnerOf(x)?.name || x.name, empty: !x.winners.length })));
  const best = a.list.find(x => x.winners.length) || a.list[0];
  const body = `${top(site)}
<main class="awards" data-works="${a.works}">
${giant(`<p>${esc(best.name)}</p>`, winnerOf(best)?.name || best.name, `<h1>시상식</h1>${winnerOf(best) ? `<p class="title">${esc(winnerOf(best).name)}</p><p>${esc(best.winners[0].because)}</p>` : ''}<p>${out(HOME, measured(a.week), 'line')}</p>`, best.name)}
<div class="sheet"><header><p>${longDay(a.week)} 측정</p><p class="lead">대답 ${pieces(a.films)}에 이름이 오른 글 ${pieces(a.works)}에서 골랐습니다</p></header>
<div class="prizes">${a.list.map((x, i) => `<section class="prize"><h2>${esc(x.name)}</h2>${stood[i]}<div>${x.winners.length ? x.winners.map(w => winner(w, x.kind)).join('') : `<p class="empty">${esc(x.none)}</p>`}<p class="how">${esc(x.how)}</p></div></section>`).join('\n')}
<section class="prize"><h2>이름 없는 대답</h2>${portrait('이름 없는 대답', true)}<div><p class="because">출처를 하나도 밝히지 않은 대답입니다</p>${mute.length ? `<ul class="silent">${mute.map(s => `<li><b>${esc(s.ai)}</b><span>대답 ${pieces(s.answers)} 가운데 ${pieces(s.silent)}${s.answers >= 10 ? `, ${Math.max(1, Math.round(s.silent / s.answers * 100))}%` : ''}</span></li>`).join('')}</ul>` : ''}${told.length ? `<p class="told">${esc(josa(together(told), '은', '는'))} 모든 대답에 출처를 밝혔습니다</p>` : ''}<p class="how">AI마다 답한 질문을 세고, 인용 주소가 하나도 없는 답을 세었습니다</p></div></section></div>
<section class="part facts"><h2>이 주의 사실</h2>${a.facts.map(f => `<p class="fact">${esc(f.text)}</p><p class="how">${esc(f.how.replace(/을 실린 곳마다 센 것$/, '을 실린 곳마다 세었습니다').replace(' ÷ ', '을 ') + (f.how.includes('÷') ? '으로 나눴습니다' : ''))}</p>`).join('')}<p><a href="/found/">찾은 것 모두 보기</a></p></section>
<section class="part last"><p>${out(HOME, measured(a.week), 'line')}</p><p class="links">${weeks.filter(w => w !== a.week).slice(0, 8).map(w => `<a href="/awards/${w}/">${shortDay(w)} 시상식</a>`).join('')}<a href="/q/">모든 대답</a><a href="/about/">안내</a></p></section>
</div></main>`;
  const won = a.list.find(x => x.winners.length);
  return page(site, { title: `${longDay(a.week)} 주 시상식: AI가 가장 많이 읽은 글`, desc: `${won ? `${won.name}은 ${(won.kind === 'people' ? won.winners[0].item : won.winners[0].item.who).name}, ${won.winners[0].because}. ` : ''}${a.facts[1].text} 출처 GenRank.com`, path: `/awards/${a.week}/`, og, body, palette: AWARDS, cls: 'at-sheet' });
}

const row = (ids, attrs = '') => `<canvas aria-hidden="true" width="1" height="1" data-row="${ids.join(',')}"${attrs}></canvas>`;
function miniature(film, open = false) {
  const ids = arrange(worksOf(film), film.works).map(({person, work}) => (FOLK.indexOf(person)+1) * (work.solo ? 1 : -1));
  if (open) ids.unshift(FOLK.indexOf(cast([film.slug])[0]) + 1);
  return ids.length ? row(ids, open ? ' data-open' : '') : '';
}

export const FOUND = '이번 주에 찾은 것', EMPTY = '받쳐 줄 사람을 기다리는 대답';

function proof(site, item, id) {
  const ai = esc(josa(together(item.ais), '이', '가'));
  const name = item.name && esc(josa(item.name, '을', '를'));
  const article = item.url ? out(item.url, quoted(item.title) || '원글 열기') : '';
  const what = id === 'unsourced' ? `${ai} ${name ? name + ' 꼽고 ' : ''}아무 글도 대지 않았습니다`
    : `${ai} ${esc(item.writer || item.host)}의 글을 ${name ? '읽고 ' + name + ' 꼽았습니다' : '읽었습니다'}`;
  const picks = new Map();
  for (const x of item.choices || []) if (x.name) picks.set(x.name, [...(picks.get(x.name) || []), x.ai]);
  const choices = [...picks].map(([name, ais]) => esc(`${josa(together(ais), '은', '는')} ${josa(name, '을', '를')} 꼽았습니다.`)).join(' ');
  const field = id === 'wanderers' ? `${esc(site.categories[item.category] || item.category)} 분야에서 ` : '';
  return `<li><a href="${filmPath(item)}">${esc(item.question)}</a> ${field}${what}. ${choices} ${article} ${out(questionPage(item), 'GenRank.com', 'src')}</li>`;
}

export function foundPage(site, facts, answers, works) {
  const lead = `받은 대답 ${pieces(answers)}과 AI가 읽은 글 ${josa(pieces(works), '을', '를')} 살펴보았습니다`;
  const bare = x => (x.name || x.question || '').replace(/\s*\([^)]*\)/g, '') || x.name, first = facts.length ? evidence(facts[0]).map(bare).filter(Boolean) : [];
  const held = first.find(name => name.length < 11) || first[0] || FOUND;
  const body = `${top(site)}
<main class="found">
${facts.length ? giant(`<p>${esc(held)}</p>`, held, `<h1>${FOUND}</h1><p class="title">${esc(facts[0].headline)}</p><p>${out(HOME, measured(site.week), 'line')}</p>`, held) : `<header class="sheet"><h1>${FOUND}</h1></header>`}
<div class="sheet"><header><p>${longDay(site.week)} 측정</p><p class="lead">${lead}</p></header>
${facts.length ? facts.map(fact => {
    const items = evidence(fact), self = fact.id === 'selfHeld';
    const ids = cast(items.map(x => x.name || x.question), true).map(k => FOLK.indexOf(k) + 1);
    return `<section class="part" id="${fact.id}"><h2>${esc(fact.headline)}</h2>
${row(ids, ' data-spread')}${self ? `<div class="labels" aria-hidden="true">${items.map(x => `<span>${esc(x.name.replace(/\s*\([^)]*\)/g, '') || x.name)}</span>`).join('')}</div>` : ''}
<p class="how">${esc(fact.how)}</p>
<ul class="proof">${items.map(x => proof(site, x, fact.id)).join('')}</ul></section>`;
  }).join('\n') : '<p>이번 주에는 근거를 모아 보여 드릴 만한 사실이 아직 없습니다</p>'}
<p class="from">${out(HOME, measured(site.week), 'line')}</p></div></main>`;
  return page(site, { title: `${FOUND} | 만든 사람들`, desc: `${lead}. ${facts[0]?.headline || '질문마다 AI가 밝힌 출처를 살펴봅니다'}. 출처 GenRank.com`,
    path: '/found/', og: '/og/found.png', body, palette: FACTS, cls: 'at-sheet', here: 'found', scripts: ['list'] });
}

export function emptyPage(site, empty) {
  const groups = new Map();
  for (const f of empty) {
    const c = branch(f);
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(f);
  }
  const lead = `블로그나 채널에 쓴 사람이 없거나 한 사람뿐인 질문입니다. 써 본 것이 있으면 글로 남겨 보세요. 다음 측정은 ${shortDay(nextOpen(site.week))}입니다`;
  const body = `${top(site)}
<main class="list vacancies">
${giant('<p>빈자리</p>', EMPTY, `<h1 class="title">${EMPTY}</h1><p>${out(HOME, measured(site.week), 'line')}</p>`, '빈자리', true)}
<div class="sheet"><header><p class="lead">${lead}</p></header>
<div class="branches">${empty.length ? [...groups].map(([c, list]) => `<section class="part" data-category="${esc(c)}">
<h2>${esc(site.categories[c] || c || '그 밖의 질문')}</h2>
<ul class="asks">${list.map(f => `<li><a class="name" href="${filmPath(f)}"><b>${esc(f.question)}</b>${miniature(f, true)}</a>
<div class="links"><span>${f.solo ? '혼자 쓴 글은 한 편입니다' : '혼자 쓴 글이 없습니다'}</span>${copy}</div></li>`).join('')}</ul></section>`).join('\n')
    : '<p>이번 주에는 혼자 쓴 글이 없거나 한 편뿐인 대답이 없습니다</p>'}</div>
<p class="from">${out(HOME, measured(site.week), 'line')}</p></div></main>`;
  return page(site, { title: `${EMPTY} | 만든 사람들`, desc: `${lead}. 출처 GenRank.com`,
    path: '/empty/', og: '/og/empty.png', body, palette: OPEN, cls: 'at-sheet', here: 'empty', scripts: ['copy', 'list'] });
}

export function listPage(site, { films, category }) {
  const name = category && (site.categories[category] || category), groups = new Map();
  const heading = c => c ? `<h2><a href="/c/${encodeURIComponent(c)}/">${esc(site.categories[c] || c)}</a>${out(categoryPage(c), 'GenRank.com', 'src')}</h2>` : '<h2>그 밖의 질문</h2>';
  const caption = f => f.works ? `이름이 오른 글은 ${pieces(f.works)}입니다. ${f.solo ? `그중 ${pieces(f.solo)}은 혼자 쓴 글입니다` : '혼자 쓴 글은 없습니다'}` : '이 대답에 이름을 올릴 글이 없습니다';
  // 새 주에 아직 받지 못한 분야는 앞서 받은 자료로 보이므로, 사이트의 날이 아니라 그 자료를 측정한 날을 적습니다.
  const week = films.reduce((day, f) => f.week > day ? f.week : day, films[0]?.week || site.week), older = f => f.week === week ? '' : `. ${shortDay(f.week)} 측정`;
  for (const f of films) { const c = f.categories[0] || ''; groups.set(c, [...(groups.get(c) || []), f]); }
  const body = `${top(site)}
<main class="sheet list">
<header><p>${longDay(week)} 측정</p><h1>${name ? esc(name) : '모든 대답'}</h1><p class="lead">${name ? `이 카테고리의 대답 ${pieces(films.length)}입니다` : `대답 ${pieces(films.length)}을 모았습니다`}</p></header>
${[...groups].map(([c, list]) => `<section class="part">${name ? '' : heading(c)}<ul class="asks">${list.map(f => `<li><a class="name" href="${filmPath(f)}"><b>${esc(f.question)}</b>${miniature(f)}<span>${caption(f)}${older(f)}</span></a></li>`).join('')}</ul></section>`).join('\n')}
<section class="part last"><p>${out(category ? categoryPage(category) : HOME, measured(week), 'line')}</p><p class="links">${name ? '<a href="/q/">모든 대답</a>' : ''}<a href="/awards/">시상식</a><a href="/about/">안내</a></p></section>
</main>`;
  return page(site, { title: name ? `${name}: AI의 대답을 만든 사람들` : '모든 대답: 이번 주에 올라온 명단', desc: `${films.slice(0, 3).map(f => `「${f.question}」`).join(' ')} ${longDay(week)} 측정. AI가 읽은 글과 쓴 사람의 이름을 올립니다. 출처 GenRank.com`, path: category ? `/c/${encodeURIComponent(category)}/` : '/q/', body, cls: 'at-sheet', scripts: ['list'] });
}

export function aboutPage(site) {
  const contact = site.contact ? (/@/.test(site.contact) && !/^https?:/.test(site.contact) ? `<a class="line" href="mailto:${esc(site.contact)}?subject=${encodeURIComponent('이름을 빼 주세요')}">${esc(site.contact)}</a>` : out(site.contact, '이름을 빼 달라고 하기', 'line')) : '<strong>시험 자료로 만든 화면이라 아직 받는 곳을 열지 않았습니다.</strong>';
  const body = `${top(site)}
<main class="sheet about">
${portrait('안내')}<header><h1>안내</h1><p class="lead">${TAGLINE}.</p>
<p>한 사람은 글 한 편입니다. 색이 다른 사람은 혼자 쓴 글을 받칩니다. 글이 많으면 화면 폭에 들어가는 만큼만 섭니다. 한 사람을 눌러 빼면 그 위의 글자가 내려앉고, 한 번 더 누르면 돌아옵니다. 화면을 내리면 모든 이름과 원글을 볼 수 있습니다.</p></header>
<section class="part"><h2>어떻게 만드나요</h2>
<p>GenRank.com은 사람들이 AI에게 묻는 질문을 주마다 여러 AI에 그대로 묻고, 답과 답이 인용한 주소를 공개합니다. 「만든 사람들」은 한 주의 측정이 끝나면 그 주소를 읽어 누가 쓴 글인지 알아내고, 맡은 일을 정해 이름을 올립니다.</p>
<p>혼자 쓴 글이 세 편 이상 나오고 맡은 일이 세 가지 이상인 질문을 카테고리마다 돌아가며 고릅니다. 사람들이 든 문장은 AI의 답에서 한 문장을 그대로 옮긴 것입니다. 옮길 문장이 없으면 질문을 듭니다. 나머지 답은 GenRank.com에서 볼 수 있습니다.</p>
<p>이름이 올랐다는 것은 AI가 그 글을 읽었다고 밝혔다는 뜻입니다. 글이 옳다거나 물건이 좋다는 뜻이 아닙니다.</p></section>
<section class="part"><h2>맡은 일을 정하는 규칙</h2>
${JOBS.map(j => `<div class="job"><h3>${esc(j.name)}</h3><p>${esc(j.what.replace(/입니다$/, ''))}입니다</p></div>`).join('')}<div class="job"><h3>목소리</h3><p>대답한 AI입니다. 출처를 밝히지 않았으면 이름 아래에 그 사실을 적습니다</p></div>
<p>일은 글이 실린 곳의 주소만 보고 정합니다. 그래서 회사가 네이버 블로그에 쓴 글도 「각본」이 됩니다. 둘 이상의 AI가 같은 글을 읽었으면 이름을 크게 씁니다. 네이버 블로그의 쓴 해는 글 번호로 어림하고, 분명하지 않으면 적지 않습니다.</p></section>
<section class="part" id="remove"><h2>이름을 빼 달라고 하려면</h2>
<p>블로그나 채널의 주소를 적어 보내 주십시오. 까닭은 묻지 않습니다. 다음에 화면을 만들 때부터 명단, 찾기, 시상식, 셈에서 모두 빠집니다.</p><p>${contact}</p></section>
<section class="part"><h2>쓴 자료와 도구</h2>
<p>질문과 답과 인용 주소는 ${out('https://www.genrank.com/ko-kr', 'GenRank.com')}의 ${out('https://www.genrank.com/data/api', 'API')}에서 옵니다. 채널 이름은 유튜브 oEmbed, 티스토리 이름은 그 블로그의 RSS, 네이버 블로그는 주소에 적힌 아이디를 그대로 올립니다. 사이트마다 robots.txt를 먼저 읽고, 막혀 있으면 열지 않습니다.</p>
<p>사람 그림은 AI로 그린 판화를 윤곽선으로 옮긴 것입니다. 실제 글쓴이의 모습이 아닙니다. 글꼴은 본명조와 고딕 A1이고 둘 다 SIL OFL 1.1입니다. 영상은 여러분의 기기 안에서 만듭니다.</p></section>
<section class="part last"><p>${out(HOME, SOURCE, 'line')}</p><p class="links"><a href="/">첫 화면</a><a href="/q/">모든 대답</a><a href="/awards/">시상식</a></p></section>
</main>`;
  return page(site, { title: '안내: 이름을 올리는 방법과 빼는 방법', desc: 'AI의 대답에서 글쓴이의 이름을 알아내고 맡은 일을 정하는 규칙, 이름을 빼 달라고 하는 방법, 쓴 자료와 글꼴을 적었습니다.', path: '/about/', body, cls: 'at-sheet' });
}

export function lostPage(site) {
  const body = `${top(site)}
<main class="sheet lost">${portrait('없는 화면',true)}<header><h1>그런 화면은 없습니다</h1><p class="lead">주소가 바뀌었거나 잘못 적혔습니다</p></header>
<p class="links"><a href="/">첫 화면</a><a href="/q/">모든 대답</a><a href="/find/">내 이름 찾기</a></p></main>`;
  return page(site, { title: '없는 화면: 만든 사람들', desc: '찾는 화면이 없습니다. 첫 화면이나 모든 대답에서 이어서 볼 수 있습니다.', path: '/404', body, cls: 'at-sheet', scripts: ['lost'] });
}
