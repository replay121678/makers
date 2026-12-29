import { isStale, josa, longDay, shortDay, together, addDays } from './ko.mjs';
import { coverArt } from './cover.mjs';
import { personArt } from './one.mjs';
import { questionPage, writers, peopleOf } from './films.mjs';
import { branch } from './found.mjs';
import { esc, out, safeJSON, num, source, calendar, HOME, related, searchForm, results, mark, impression, bio, filmPath, personPath, categoryPath, categoryName } from './parts.mjs';
import { jobOf } from './people.mjs';
export { esc, filmPath, personPath };

const links = [['','표지'],['found','불린 이름'],['q','질문 밭'],['empty','지문조차 없는 대답'],['awards','이번 주의 지문'],['about','안내'],['find','내 지문 찾기']];
const whorl = '<svg viewBox="0 0 21 26" aria-hidden="true"><path d="M2 17C1 9 4 2 10.5 2S20 8 19 16M5.5 21C4.5 15 4.5 6 10.5 6S16.5 13 15.5 22M9 24.5C10.5 20 8.5 11 10.5 10.2S12.5 18 12 24"/></svg>';
export function page(site, { path, title, desc, body, here, cls = '', scripts = [], week = site.week, from = HOME, type = 'WebPage', image, featured, schema = {} }) {
  const url = site.url + path, picture = site.og && site.url + '/og/' + (image || path.slice(1,-1) || 'home') + '.' + site.format;
  const nav = links.map(([key,label]) => `<a href="${key ? '/'+key+'/' : '/'}"${here === key ? ' aria-current="page"' : ''}>${label}</a>`);
  const meta = { '@context':'https://schema.org', '@type':type, name:title, description:desc, url, dateModified:week, ...(picture && { image:picture }), ...schema };
  site.cards?.set(path, { week, title, desc, image, picture, featured });
  return `<!-- teum: no, 매주 측정한 공개 인용 자료를 정적으로 발행합니다. -->
<!doctype html><html lang="ko"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${esc(site.csp)}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="만든 사람들"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">
${picture ? `<meta property="og:image" content="${esc(picture)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#f5f1e5">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
${site.preload.map(f => `<link rel="preload" href="${f}" as="font" type="font/${f.endsWith('.ttf')?'ttf':'woff2'}" crossorigin>`).join('\n')}
<link rel="stylesheet" href="/app.css?${site.version}">
<noscript><style>#find,label:has(.choices),.impression,.stamp,canvas,#lead,#save[hidden],.identity>p:first-child{display:none!important}.alone,.scene,.week,.cover{min-height:0;height:auto}.cover-foot{position:static;margin:24px var(--margin)}[data-field][hidden]{display:block!important}</style></noscript>
<script type="application/ld+json">${safeJSON(meta)}</script>
${['foot', ...scripts].map(s => `<script type="module" src="/js/${s}.js?${site.version}"></script>`).join('\n')}
</head>
<body class="${cls}">
<header class="bar"><a class="home" href="/">${whorl}만든 사람들</a><nav class="toc" aria-label="차례">${nav.slice(0,-1).join('')}</nav><a class="ask" href="/find/">내 지문 찾기</a></header>
<main>${body}</main>
<footer class="bottom">
<p class="stale" data-week="${site.week}"${isStale(site.week) ? '' : ' hidden'}>새 측정이 아직 오지 않아 ${shortDay(site.week)}의 명단을 그대로 걸어 두었다.</p>
<div>${source(week,from)}${site.test ? '<span>시험 자료</span>' : ''}</div>
<nav aria-label="이어서 볼 곳">${nav.join('')}</nav></footer>
</body></html>`;
}

export function homePage(site, facts, first, empty, notes) {
  const body = coverArt({ ...facts, site, notes }) + `<div class="sheet sequel">${searchForm(site)}${results(site,empty)}
<p>한 대답이 같은 글을 두 번 인용해도 한 편으로 셌고, 여러 질문에 이름이 나온 사람도 한 명으로 셌다.</p>
<a class="line" href="/found/">불린 이름과 근거 보기</a><a href="${filmPath(first,site)}" id="next">${esc(first.question)} →</a>
${out(questionPage(first),'GenRank.com에서 보기')}</div>`;
  return page(site,{path:'/', title:'만든 사람들 | AI가 인용한 글쓴이의 지문', desc:`${longDay(site.week)}에 측정한 대답 ${num(facts.answers)}편에서 AI가 출처로 단 글과 그 글을 쓴 사람들이다. 내 블로그나 채널도 있는지 찾아볼 수 있다.`, body, here:'', cls:'front', scripts:['find','notes'],type:'WebSite'});
}

export function findPage(site, empty) {
  const body = `<section class="trace">
<div class="finder"><div id="sample" aria-hidden="true"></div>
<h1><svg viewBox="0 0 480 480" aria-label="당신이 쓴 글도 AI의 대답에 지문을 남겼을까?">
<defs><path id="upper" d="M98 218 Q240 19 382 218"/><path id="lower" d="M77 272 Q240 496 403 272"/></defs>
<text text-anchor="middle"><textPath href="#upper" startOffset="50%">당신이 쓴 글도</textPath></text>
<text text-anchor="middle"><textPath href="#lower" startOffset="50%">AI의 대답에 지문을 남겼을까?</textPath></text></svg></h1>
${searchForm(site)}</div>
<p>${bio}</p>${source(site.week)}</section>
<div class="sheet sequel">${results(site,empty)}</div>`;
  return page(site,{path:'/find/',title:'내 지문 찾기 | 만든 사람들',desc:'네이버 블로그와 티스토리, 유튜브 아이디나 주소를 넣으면 이번 측정에서 인용된 글이 나온다. '+bio,body,here:'find',scripts:['find']});
}

const by = ais => esc(josa(together(ais),'이','가'));
const workLink = w => out(w.url, (w.title || '원글 열기') + (w.year ? ` · ${Number(w.year)}년에 쓴 글` : '') + ' ↗');
const summary = (film, people) => people.length ? `AI는 이 질문에 답하면서 ${people.length}명이 쓴 글을 출처로 달았다.` : 'AI가 답은 했지만, 거기에 지문을 남긴 사람은 없었다.';
function creditList(film,site) {
  return peopleOf(film).map(p => `<article class="credit">
<div>${p.person ? `<a href="${personPath(p.person,site)}">${esc(p.name)} →</a>` : esc(p.name)}<span>${esc(p.where)}</span></div>
<ul>${p.works.map(w => `<li>${workLink(w)}<p>${by(w.ais)} 인용했다.</p></li>`).join('')}</ul></article>`).join('');
}

export function filmPage(site, film, {next} = {}) {
  const people = writers(film);
  // 옮긴 문장과 지문이 서로 다른 AI의 것이면 문장이 그 글들을 인용한 것처럼 보이므로, 문장 대신 질문을 크게 싣습니다.
  const cited = people.filter(p=>p.ais.includes(film.line?.ai));
  const exampleAI = cited.length ? film.line.ai : film.voices.find(v=>people.filter(p=>p.ais.includes(v.ai)).length>=3)?.ai;
  const shown = (exampleAI ? people.filter(p=>p.ais.includes(exampleAI)) : people).slice(0,3);
  const title = film.line?.text.match(/《([가-힣 ]{2,6})》/)?.[1] || film.line?.name;
  const letters = title?.replaceAll(' ','') || '';
  const press = shown.length === 3 && /^(?:[가-힣]{3}|[가-힣]{2}의[가-힣])$/.test(letters);
  const line = cited.length || !people.length || press ? film.line : null;
  const prompt = line ? esc(film.question) : 'AI는 이 질문에 누구의 글을 출처로 달았을까';
  const caption = line ? `${esc(josa(line.ai, '이', '가'))} 한 말이다.${cited.length ? ' 그 말의 출처로 아래 사람들의 글을 달았다.' : ''}` : exampleAI ? `${esc(josa(exampleAI, '은', '는'))} 답을 하면서 아래 사람들의 글을 출처로 달았다.` : shown.length ? '이 질문의 대답들이 아래 사람들의 글을 출처로 달았다.' : '옮길 만한 문장이 없어 질문을 그대로 실었다.';
  const body = `<section class="scene"><h1>${prompt}</h1>
<blockquote>${esc(line?.text || film.question)}</blockquote>
<p>${caption}</p>
<div class="signatures${press?' letters':''}">${shown.map((p,i) => `<a href="${personPath(p.person,site)}" title="${esc(p.works[0].title)}">
${press ? `<span aria-hidden="true" class="letter" ${impression(site.people.get(p.person))} data-letter="${letters.at(i===2?-1:i)}">${letters.at(i===2?-1:i)}</span>${letters.length===4 && i===1 ? `<i aria-hidden="true">${letters[2]}</i>`:''}` : mark(site.people.get(p.person),195)}
<b>${esc(p.name)}</b></a>`).join('')}</div>
<p class="explain">${summary(film,people)}${press && !cited.length ? ` 위 지문의 주인들은 같은 질문에 답한 ${esc(josa(exampleAI || '다른 AI', '이', '가'))} 인용했다.` : ''}</p>
<div class="routes"><a href="#names">출처 모두 보기 ↓</a>${next?`<a href="${filmPath(next,site)}" id="next">다음 대답 →</a>`:''}</div>
<p class="note" role="status"></p>${source(film.week,questionPage(film))}</section>
<div class="sheet" id="names"><h2>${esc(film.question)}</h2>
${film.works ? `<p>AI들이 단 주소를 모아 겹치는 것을 덜어 내니 ${film.works}편이 남았다. ${film.solo ? `그 가운데 개인이 쓴 글은 ${film.solo}편이다.` : '개인이 쓴 글은 하나도 없었다.'}</p>` : ''}
${creditList(film,site) || '<p>이 대답에는 이름을 올릴 글이 없었다.</p>'}
<h2>질문에 답한 AI</h2>
${film.voices.map(v=>`<p>${esc(josa(v.ai,'은','는'))} ${v.silent ? '누구의 글을 읽었는지 밝히지 않았다' : v.works ? `글 ${v.works}편을 출처로 달았다` : '출처를 달기는 했지만 열어 볼 수 있는 주소가 아니었다'}.</p>`).join('')}
${film.categories.map(c=>`<a class="line" href="${categoryPath(c,site)}">${categoryName(site,c)} 질문 보기</a>`).join('')}</div>`;
  return page(site,{path:filmPath(film,site),featured:shown[0]?.person,week:film.week, from:questionPage(film),title:film.question+' | AI의 대답과 출처',desc:`「${film.question}」 ${summary(film,people)} ${longDay(film.week)} 측정, 출처 GenRank.com`,body,here:'q',scripts:['portraits','next'],schema:{ about:{'@type':'Question',name:film.question} }});
}

const articles = w => new Map(w?.films.flatMap(({person})=>person.works.map(x=>[x.work,x])) || []);
export function describePerson(p, site) {
  const last = p.weeks[0], past = last.week !== site.week, works = articles(last);
  const before = p.weeks.find(w => w.week === addDays(site.week,-7));
  let change = past ? `${shortDay(site.week)} 명단에는 없었다. 이것은 ${shortDay(last.week)}의 기록이다.` : '';
  if (site.previous === addDays(site.week,-7)) {
    const old = articles(before), now = past ? new Map() : works;
    const added = [...now.keys()].filter(k => !old.has(k)).length;
    const gone = old.size + added - now.size;
    if (added && gone) change += ` 지난주에 없던 글 ${added}편이 새로 인용됐고, ${gone}편은 이번에 빠졌다.`;
    else if (added) change += ` 지난주에 없던 글 ${added}편이 새로 인용됐다.`;
    else if (gone) change += ` 지난주에 인용된 글 ${gone}편은 이번에 빠졌다.`;
    const diff = (past?0:last.films.length) - (before?.films.length || 0);
    if (diff) change += ` 인용한 질문은 지난주보다 ${Math.abs(diff)}개 ${diff>0?'늘었다':'줄었다'}.`;
  }
  return {...p,past,change,works,count:works.size,title:[...new Set([...works.values()].map(w=>w.title).filter(Boolean))].join(' · ')};
}

export function personPage(site, p, empty) {
  const last = p.weeks[0], first = last.films[0].film;
  const body = personArt(p) + `<div class="sheet" id="works">
<section class="part writer"><h2>이 글을 쓴 사람에게</h2>
<p>${p.past?'지난번에': '이번 주에'} AI가 인용한 당신의 글은 ${p.count}편이다. 그사이 값이 오르거나 날짜가 지났어도 AI는 알지 못하기 때문에, 틀린 곳이 있으면 원글을 고쳐 두는 수밖에 없다.</p>
<ul>${[...p.works.values()].map(w => `<li>${workLink(w)}</li>`).join('')}</ul>${calendar(site.week)}</section>
${p.weeks.map(w => `<section class="part"><h2>${longDay(w.week)} 측정</h2>${w.films.map(({film,person})=>`<article class="citation"><h3><a href="${filmPath(film,site)}">${esc(film.question)} →</a></h3>
${film.line ? `<blockquote>${esc(film.line.text)}</blockquote><p>${esc(josa(film.line.ai, '이', '가'))} 한 말이다.</p>`:''}
<ul>${person.works.map(x=>`<li>${workLink(x)}<p>${by(x.ais)} 이 글을 인용했다.</p></li>`).join('')}</ul>
${out(questionPage(film),'GenRank.com에서 이 질문 보기')}</article>`).join('')}</section>`).join('')}
<section class="part">${related(site,empty,[...new Set(last.films.map(x=>branch(x.film)))])}</section>
<a href="/about/#remove">이 이름을 빼 달라고 하기</a></div>
<script type="application/json" id="card">${safeJSON({name:p.name,count:p.count,week:last.week,test:site.test})}</script>`;
  const name = p.name + ' ('+(p.where || p.place)+' · '+p.id+')';
  const image = jobOf(p.job).solo ? undefined : 'role/'+encodeURIComponent(p.job);
  return page(site,{path:personPath(p.key,site),image,title:name+'의 지문 | 만든 사람들',desc:`${name}의 글 ${p.count}편이 질문 ${last.films.length}개에 인용됐다. ${longDay(last.week)} 측정, 출처 GenRank.com`,week:last.week,from:questionPage(first),body,scripts:['portraits','save','copy'],type:'ProfilePage',schema:{ mainEntity:{'@type':p.place==='site'?'Organization':'Person',name:p.name} }});
}
