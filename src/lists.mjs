import { page } from './html.mjs';
import { branch, evidence } from './found.mjs';
import { writers, questionPage, categoryPage } from './films.mjs';
import { josa, longDay, shortDay, together } from './ko.mjs';
import { seedOf } from '../site/print.js';
import { esc, out, num, source, calendar, HOME, mark, bio, filmPath, personPath, copy, categoryPath, categoryName } from './parts.mjs';

function groupBy(rows, key) {
  const groups = new Map();
  for (const f of rows) {
    const c = key(f);
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(f);
  }
  return [...groups];
}
const seeds = f => writers(f).map(p=>seedOf(p.person).toString(36)).join(',');
const cluster = f => `<canvas data-row="${seeds(f)}" width="220" height="200" aria-hidden="true"></canvas>`;
const label = f => writers(f).length ? `AI의 대답 ${f.voices.length}편에 ${writers(f).length}명의 개인 글이 인용됐습니다.` :
  `AI의 대답 ${f.voices.length}편에 개인 글이 한 편도 인용되지 않았습니다.`;
export const silence = s => s.answers===1 && s.silent===1 ? `${josa(s.ai,'은','는')} 대답 한 편에 출처를 달지 않았습니다.` : `${josa(s.ai,'은','는')} 대답 ${num(s.answers)}편${s.silent ? ` 가운데 ${num(s.silent)}편에 출처를 달지 않았습니다` : '에 모두 출처를 달았습니다'}.`;
export function listPage(site, { films, category }) {
  const name = category ? categoryName(site,category) : '질문 밭';
  const week = films.reduce((d,f)=>f.week>d ? f.week : d, films[0]?.week || site.week);
  const date = f => week === f.week ? '' : ' · '+shortDay(f.week)+' 측정';
  const sorted = [...films].sort((a,b)=>writers(b).length-writers(a).length);
  const initial = sorted.find(f=>writers(f).length) || sorted[0];
  const groups = groupBy(films,f=>category || f.categories[0] || '');
  const body = `<section class="garden">
<div class="selected"><h1>${name}</h1><p>질문 ${num(films.length)}개입니다. 질문마다 개인 글이 인용된 사람 수만큼 지문을 찍었습니다.</p>
<p>지문을 누르면 대답이 열립니다.</p>
<a href="${filmPath(initial,site)}"><b>${esc(initial.question)}</b><span>${label(initial)}${date(initial)}</span></a>
<a href="#questions">글로 고르기 ↓</a></div>
<div class="field" hidden>${sorted.map(f=>`<a href="${filmPath(f,site)}" aria-label="${esc(f.question)}" data-note="${label(f)}${date(f)}">${writers(f).length?cluster(f):'<span>0명</span>'}</a>`).join('')}</div></section>
<div class="sheet" id="questions"><header><p>${longDay(week)} 측정</p></header>
${groups.map(([c,list])=>`<section class="part"><h2>${c ? `<a href="${categoryPath(c,site)}">${categoryName(site,c)}</a> ${out(categoryPage(c),'GenRank.com')}`:'그 밖의 질문'}</h2><ul>${list.map(f=>`<li><a class="name" href="${filmPath(f,site)}"><b>${esc(f.question)}</b><span>${label(f)}${date(f)}</span></a></li>`).join('')}</ul></section>`).join('')}</div>`;
  return page(site,{path:category?categoryPath(category,site):'/q/',here:'q',cls:'night',type:'CollectionPage',week,from:category?categoryPage(category):HOME,title:`${category ? site.categories[category] || category : '질문 밭'} | 만든 사람들`,desc:`${category?site.categories[category] || category:'모든 분야'}에서 질문 ${films.length}개를 모았습니다. ${films.slice(0,3).map(f=>f.question).join(' ')} ${longDay(week)} 측정.`,body,scripts:['marks']});
}

export function emptyPage(site, empty) {
  const body = `<div class="sheet vacant"><h1>지문조차 없는 대답</h1>
<p>${empty.length ? `질문 ${num(empty.length)}개에 돌아온 대답에는 개인 글이 한 편도 인용되지 않았습니다. 직접 겪은 일이 있다면 질문을 복사해 글로 남겨 보세요.` : '이번 주에는 개인 글을 한 편도 인용하지 않은 질문이 없습니다.'}</p>
<div>${groupBy(empty, branch).map(([c,rows])=>`<section class="part" data-category="${esc(c)}"><h2>${categoryName(site,c)}</h2><ul class="suggestions">${rows.map(f=>`<li><a href="${filmPath(f,site)}"><b>${esc(f.question)}</b></a>${copy}</li>`).join('')}</ul></section>`).join('')}</div>
${calendar(site.week)}</div>`;
  return page(site,{path:'/empty/',here:'empty',cls:'night',title:'지문조차 없는 대답 | 만든 사람들',desc:'개인 글을 한 편도 인용하지 않은 질문을 분야마다 모았습니다. 질문과 대답의 주소를 복사할 수 있습니다.',body,scripts:['copy']});
}

function proof(item, id, site) {
  const ai = esc(josa(together(item.ais), '이', '가'));
  const name = item.name && esc(josa(item.name, '을', '를'));
  const what = id === 'unsourced' ? `${ai} ${name ? name+' 꼽고 ':''}아무 글도 대지 않았습니다`
    : `${ai} ${esc(item.writer || item.host)}의 글을 ${name ? '인용하고 '+name+' 꼽았습니다':'인용했습니다'}`;
  const choices = groupBy((item.choices || []).filter(x=>x.name), x=>x.name).map(([n,rows])=>esc(`${josa(together(rows.map(x=>x.ai)), '은', '는')} ${josa(n, '을', '를')} 꼽았습니다.`)).join(' ');
  return `<li><a href="${filmPath(item,site)}">${esc(item.question)} →</a><p>${what}. ${choices}</p>${item.url?out(item.url,item.title || '원글 열기'):''} ${out(questionPage(item),'GenRank.com')}</li>`;
}

export function foundPage(site, facts, stats) {
  const orgs = stats.orgs.slice(0,6);
  const names = `개인 글을 인용하면서 글쓴이의 아이디까지 적은 대답은 ${stats.named?num(stats.named)+'편이었습니다.':'한 편도 없었습니다.'}`;
  const cover = orgs.length ? `<div class="desk"><article class="leaf">
<h1>AI는 출처로 쓴 회사와 기관의 이름을 대답에 모두 <b>${num(stats.orgsNamed)}번</b> 적었습니다.</h1>
<div class="type">${orgs.map((o,i)=>`<a href="${filmPath(o,site)}" style="--size:${Math.max(2,Math.min(8,68/[...o.name].length))}vw">${esc(o.name)}</a>${i%2?'':mark({key:[...stats.wall.keys()][i] || 'paper'},130)}`).join('')}</div>
<p>${names}</p><a href="#evidence">어떻게 셌나요? ↓</a></article></div>` : '';
  const body = cover + `<div class="sheet" id="evidence">
${cover ? '<h2>불린 이름</h2>' : '<h1>불린 이름</h1>'}
<p>질문 ${num(stats.questions)}개에 돌아온 대답 ${num(stats.answers)}편을 살폈습니다. 대답이 출처로 쓴 곳의 이름이 그 대답의 글에도 나오면 한 번 불린 것으로 셌습니다. 본문에 같은 이름이 반복돼도 답마다 한 번만 셌습니다. 주소에만 나온 이름과, 회사인지 개인인지 알 수 없는 영상 채널은 뺐습니다. 글쓴이도 같은 방법으로 아이디를 찾았습니다.</p>
<p>${names} 개인 글은 블로그처럼 글쓴이를 주소로 구별할 수 있는 글입니다.</p>
${orgs.length ? `<p>가장 자주 불린 곳을 여섯 곳까지 실었습니다. 각 이름 아래에 그 이름이 나온 대답 하나를 붙였습니다.</p><ul>${orgs.map(o=>`<li><b>${esc(o.name)} · ${o.count}편</b><br><a href="${filmPath(o,site)}">${esc(o.ai)} · ${esc(o.question)} →</a> ${out(questionPage(o),'GenRank.com')}</li>`).join('')}</ul>`:''}
${facts.map(f=>`<section class="part" id="${f.id}"><h2>${esc(f.headline)}.</h2><p>${esc(f.how)}.</p><ul class="proof">${evidence(f).map(x=>proof(x,f.id,site)).join('')}</ul></section>`).join('')}
${facts.length || orgs.length ? '' : '<p>이번 주에는 근거를 모아 보여 드릴 만한 사실이 아직 없습니다.</p>'}</div>`;
  return page(site,{path:'/found/',here:'found',title:'불린 이름 | 만든 사람들',desc:`${longDay(site.week)}에 측정한 AI 대답 ${num(stats.answers)}편을 살폈습니다. ${names}`,body,scripts:['marks']});
}

export function awardsPage(site, a, weeks, latest = false) {
  const path = latest ? '/awards/' : `/awards/${a.week}/`;
  const body = `<section class="week"><p>${longDay(a.week)} 측정</p><h1>${latest?'이번':'이'} 주에 가장 많이 찍힌 지문</h1>
<p>질문 ${num(a.questions)}개에서 ${a.total ? `글쓴이 ${num(a.total)}명의 개인 글을 찾았습니다. 한 질문에서 같은 사람은 한 번만 셌습니다.` : '개인 글을 한 편도 찾지 못했습니다.'}</p>
<div class="leaders">${a.leaders.map(p=>`<a href="${personPath(p.person,site)}">${mark(site.people.get(p.person),210)}<b>${esc(p.name)}</b><span>질문 ${p.films.length}개에 글 ${p.articles.size}편이 인용됐습니다.</span></a>`).join('') || '<p>이 주에는 개인 글이 인용되지 않았습니다.</p>'}</div>
${source(a.week)}</section><div class="sheet"><h2>출처를 밝히지 않은 대답</h2>${a.silent.map(s=>`<p>${esc(silence(s))}</p>`).join('')}<a href="/found/">불린 이름 보기</a>
<h2>다른 측정 기록</h2>${weeks.filter(w=>latest || w!==a.week).map(w=>`<a href="/awards/${w}/">${longDay(w)} 기록</a>`).join('')}</div>`;
  return page(site,{path,here:'awards',week:a.week,title:`${latest?'이번 주':longDay(a.week)}에 가장 많이 찍힌 지문 | 만든 사람들`,desc:`${latest?'이번 주인 ':''}${longDay(a.week)}에 가장 많은 질문에서 인용된 글쓴이와 그 글을 모았습니다.`,body,scripts:['portraits']});
}

export function aboutPage(site) {
  const contact = !site.contact ? '시험 자료로 만든 화면이라 아직 받는 곳을 열지 않았습니다.' :
    /^https?:\/\//.test(site.contact) ? out(site.contact,'이름을 빼 달라고 하기') : `<a href="mailto:${esc(site.contact)}">${esc(site.contact)}</a>`;
  const body = `<article class="sheet about">${mark({key:'about'},155)}<h1>만든 사람들</h1>
<p>AI가 인용한 글을 누가 썼는지 보여 드립니다. ${bio}</p>
<h2>어떻게 세나요?</h2>
<p>GenRank.com이 같은 질문을 여러 AI에 묻고 답과 인용 주소를 기록합니다. 여기서는 질문별로 대답을 모아 한 문장만 옮깁니다. 옮길 문장이 없으면 질문을 보여 드립니다.</p>
<p>네이버 블로그와 티스토리, 브런치 등에서 주소로 구별되는 개인 글쓴이마다 지문을 찍습니다. 같은 글의 모바일 주소나 추적용 꼬리표는 따로 세지 않습니다. 한 사람이 여러 곳에 글을 쓰면 서로 다른 지문이 생깁니다. 회사가 운영하는 블로그도 섞일 수 있습니다.</p>
<p>네이버는 아이디를, 티스토리와 유튜브는 공개된 블로그나 채널 이름을 씁니다. 네이버에 쓴 해는 글 번호로 어림합니다. 여러 사람이 함께 쓰는 곳은 그곳의 이름을 적습니다. 인용 여부만 알 수 있습니다.</p>
<h2 id="remove">이름을 빼 달라고 하려면</h2><p>블로그나 채널의 주소를 보내 주세요. 다음에 만들 때부터 명단과 찾기, 집계에서 빼겠습니다.</p>${contact}
<h2>자료와 글꼴</h2><p>본명조와 고딕 A1은 SIL OFL 1.1에 따라 씁니다. 지문 그림은 기기에서 저장합니다.</p>${out(HOME,'GenRank.com')} ${out('https://www.genrank.com/data/api','자료를 받는 방법')}${calendar(site.week)}</article>`;
  return page(site,{path:'/about/',here:'about',title:'안내 | 만든 사람들',desc:'인용된 글의 주소에서 이름을 찾는 방법과 지문을 세는 기준, 이름을 빼 달라고 하는 방법을 안내합니다.',body,scripts:['marks'],type:'AboutPage'});
}
export function lostPage(site) {
  return page(site,{path:'/404.html',image:'404',title:'없는 주소 | 만든 사람들',desc:'찾는 화면이 없습니다. 표지나 질문 밭에서 다시 찾아보세요.',body:`<section class="sheet lost"><span>404</span><h1>그런 화면은 없습니다.</h1><p class="lead">주소가 바뀌었거나 잘못 적혔습니다.</p><div class="links"><a href="/">표지</a><a href="/q/">질문 밭</a><a href="/find/">내 지문 찾기</a></div></section>`,scripts:['lost']});
}
