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
const label = f => writers(f).length ? `AI의 대답 ${f.voices.length}편에 ${writers(f).length}명의 글이 인용됐다.` :
  `AI의 대답 ${f.voices.length}편에 개인이 쓴 글은 한 편도 없었다.`;
export const silence = s => s.answers===1 && s.silent===1 ? `${josa(s.ai,'은','는')} 대답 한 편에 출처를 달지 않았다.` : `${josa(s.ai,'은','는')} 대답 ${num(s.answers)}편${s.silent ? ` 가운데 ${num(s.silent)}편에 출처를 달지 않았다` : '에 모두 출처를 달았다'}.`;
export function listPage(site, { films, category }) {
  const name = category ? categoryName(site,category) : '질문 밭';
  const week = films.reduce((d,f)=>f.week>d ? f.week : d, films[0]?.week || site.week);
  const date = f => week === f.week ? '' : ' · '+shortDay(f.week)+' 측정';
  const sorted = [...films].sort((a,b)=>writers(b).length-writers(a).length);
  const initial = sorted.find(f=>writers(f).length) || sorted[0];
  const groups = groupBy(films,f=>category || f.categories[0] || '');
  const body = `<section class="garden">
<div class="selected"><h1>${name}</h1><p>질문 ${num(films.length)}개를 심고, 그 대답에 글이 인용된 사람 수만큼 지문을 찍었다.</p>
<p>지문을 누르면 대답이 열린다.</p>
<a href="${filmPath(initial,site)}"><b>${esc(initial.question)}</b><span>${label(initial)}${date(initial)}</span></a>
<a href="#questions">글로 고르기 ↓</a></div>
<div class="field" hidden>${sorted.map(f=>`<a href="${filmPath(f,site)}" aria-label="${esc(f.question)}" data-note="${label(f)}${date(f)}">${writers(f).length?cluster(f):'<span>0명</span>'}</a>`).join('')}</div></section>
<div class="sheet" id="questions"><header><p>${longDay(week)} 측정</p></header>
${groups.map(([c,list])=>`<section class="part"><h2>${c ? `<a href="${categoryPath(c,site)}">${categoryName(site,c)}</a> ${out(categoryPage(c),'GenRank.com')}`:'그 밖의 질문'}</h2><ul>${list.map(f=>`<li><a class="name" href="${filmPath(f,site)}"><b>${esc(f.question)}</b><span>${label(f)}${date(f)}</span></a></li>`).join('')}</ul></section>`).join('')}</div>`;
  return page(site,{path:category?categoryPath(category,site):'/q/',here:'q',cls:'night',type:'CollectionPage',week,from:category?categoryPage(category):HOME,title:`${category ? site.categories[category] || category : '질문 밭'} | 만든 사람들`,desc:`${category?site.categories[category] || category:'모든 분야'}에서 질문 ${films.length}개를 모았다. ${films.slice(0,3).map(f=>f.question).join(' ')} ${longDay(week)} 측정.`,body,scripts:['marks']});
}

export function emptyPage(site, empty) {
  const body = `<div class="sheet vacant"><h1>지문조차 없는 대답</h1>
<p>${empty.length ? `AI는 이 질문 ${num(empty.length)}개에도 답을 내놓았다. 하지만 그 어느 대답에도 직접 겪어 본 사람의 글은 달려 있지 않았다. 해 본 적이 있는 질문이 눈에 띄면 복사해 가서 쓰면 된다. 다음번에 AI가 그 글을 찾을지도 모른다.` : '이번 주에는 모든 질문에 지문이 하나씩은 찍혔다.'}</p>
<div>${groupBy(empty, branch).map(([c,rows])=>`<section class="part" data-category="${esc(c)}"><h2>${categoryName(site,c)}</h2><ul class="suggestions">${rows.map(f=>`<li><a href="${filmPath(f,site)}"><b>${esc(f.question)}</b></a>${copy}</li>`).join('')}</ul></section>`).join('')}</div>
${calendar(site.week)}</div>`;
  return page(site,{path:'/empty/',here:'empty',cls:'night',title:'지문조차 없는 대답 | 만든 사람들',desc:'AI가 답은 했지만 직접 겪은 사람의 글은 한 편도 달지 않은 질문들이다. 분야별로 모아 두었다.',body,scripts:['copy']});
}

function proof(item, id, site) {
  const ai = esc(josa(together(item.ais), '이', '가'));
  const name = item.name && esc(josa(item.name, '을', '를'));
  const what = id === 'unsourced' ? `${ai} ${name ? name+' 꼽고 ':''}아무 글도 대지 않았다`
    : `${ai} ${esc(item.writer || item.host)}의 글을 ${name ? '인용하고 '+name+' 꼽았다':'인용했다'}`;
  const choices = groupBy((item.choices || []).filter(x=>x.name), x=>x.name).map(([n,rows])=>esc(`${josa(together(rows.map(x=>x.ai)), '은', '는')} ${josa(n, '을', '를')} 꼽았다.`)).join(' ');
  return `<li><a href="${filmPath(item,site)}">${esc(item.question)} →</a><p>${what}. ${choices}</p>${item.url?out(item.url,item.title || '원글 열기'):''} ${out(questionPage(item),'GenRank.com')}</li>`;
}

export function foundPage(site, facts, stats) {
  const orgs = stats.orgs.slice(0,6);
  const names = `블로그 글을 인용하면서 글쓴이의 아이디까지 적은 대답은 ${stats.named === 1 ? '한 편뿐이었다.' : stats.named ? num(stats.named)+'편이었다.' : '한 편도 없었다.'}`;
  const cover = orgs.length ? `<div class="desk"><article class="leaf">
<h1>AI는 출처로 쓴 회사와 기관의 이름을 <b>${num(stats.orgsNamed)}번</b> 불러 주었다.</h1>
<div class="type">${orgs.map((o,i)=>`<a href="${filmPath(o,site)}" style="--size:${Math.max(2,Math.min(8,68/[...o.name].length))}vw">${esc(o.name)}</a>${i%2?'':mark({key:[...stats.wall.keys()][i] || 'paper'},130)}`).join('')}</div>
<p>${names}</p><a href="#evidence">무엇을 불렀다고 쳤나 ↓</a></article></div>` : '';
  const body = cover + `<div class="sheet" id="evidence">
${cover ? '<h2>불린 이름</h2>' : '<h1>불린 이름</h1>'}
<p>질문 ${num(stats.questions)}개에 돌아온 대답 ${num(stats.answers)}편을 살폈다. 출처로 단 곳의 이름이 대답하는 글 속에도 나오면 이름을 불렀다고 쳤다. 한 대답이 같은 이름을 열 번 되풀이해도 한 번이다. 주소에만 적힌 이름은 부른 것으로 치지 않았고, 회사인지 개인인지 알 수 없는 영상 채널은 처음부터 뺐다. 블로그 글을 쓴 사람의 아이디도 똑같이 찾았다.</p>
<p>${names} 여기서 블로그 글이란 주소만 보고도 누가 썼는지 가려낼 수 있는 글을 말한다.</p>
${orgs.length ? `<p>가장 자주 불린 여섯 곳을 골라, 그 이름이 나온 대답을 하나씩 붙여 두었다.</p><ul>${orgs.map(o=>`<li><b>${esc(o.name)} · ${o.count}편</b><br><a href="${filmPath(o,site)}">${esc(o.ai)} · ${esc(o.question)} →</a> ${out(questionPage(o),'GenRank.com')}</li>`).join('')}</ul>`:''}
${facts.map(f=>`<section class="part" id="${f.id}"><h2>${esc(f.headline)}.</h2><p>${esc(f.how)}.</p><ul class="proof">${evidence(f).map(x=>proof(x,f.id,site)).join('')}</ul></section>`).join('')}
${facts.length || orgs.length ? '' : '<p>이번 주에는 더 적어 둘 만한 일을 찾지 못했다.</p>'}</div>`;
  return page(site,{path:'/found/',here:'found',title:'불린 이름 | 만든 사람들',desc:`${longDay(site.week)}에 측정한 AI 대답 ${num(stats.answers)}편을 살폈다. ${names}`,body,scripts:['marks']});
}

export function awardsPage(site, a, weeks, latest = false) {
  const path = latest ? '/awards/' : `/awards/${a.week}/`;
  const body = `<section class="week"><p>${longDay(a.week)} 측정</p><h1>${latest?'이번':'이'} 주에 가장 많이 찍힌 지문</h1>
<p>질문 ${num(a.questions)}개에서 ${a.total ? `글쓴이 ${num(a.total)}명을 찾았다. 한 질문에 여러 번 나온 사람도 그 질문에서는 한 번으로 쳤다.` : '개인이 쓴 글을 한 편도 찾지 못했다.'}</p>
<div class="leaders">${a.leaders.map(p=>`<a href="${personPath(p.person,site)}">${mark(site.people.get(p.person),210)}<b>${esc(p.name)}</b><span>질문 ${p.films.length}개에 글 ${p.articles.size}편이 달렸다.</span></a>`).join('') || '<p>이 주에는 지문을 남긴 사람이 없었다.</p>'}</div>
${source(a.week)}</section><div class="sheet"><h2>출처를 밝히지 않은 대답</h2>${a.silent.map(s=>`<p>${esc(silence(s))}</p>`).join('')}<a href="/found/">불린 이름 보기</a>
<h2>다른 측정 기록</h2>${weeks.filter(w=>latest || w!==a.week).map(w=>`<a href="/awards/${w}/">${longDay(w)} 기록</a>`).join('')}</div>`;
  return page(site,{path,here:'awards',week:a.week,title:`${latest?'이번 주':longDay(a.week)}에 가장 많이 찍힌 지문 | 만든 사람들`,desc:`${latest?'이번 주인 ':''}${longDay(a.week)}에 가장 많은 질문에서 인용된 글쓴이와 그들의 글이다.`,body,scripts:['portraits']});
}

export function aboutPage(site) {
  const contact = !site.contact ? '시험 자료로 만든 화면이라 아직 받는 곳을 열지 않았다.' :
    /^https?:\/\//.test(site.contact) ? out(site.contact,'이름을 빼 달라고 하기') : `<a href="mailto:${esc(site.contact)}">${esc(site.contact)}</a>`;
  const body = `<article class="sheet about">${mark({key:'about'},155)}<h1>만든 사람들</h1>
<p>“거실에 두기 좋은 큰 식물 뭐 있어?” AI에게 물으면 몬스테라가 좋다는 답이 온다. 그 밑에 달린 주소를 눌러 보면 누군가의 블로그가 나온다. 답을 읽은 사람은 많아도 그 블로그까지 가 본 사람은 드물 것이다. 그래서 글을 쓴 사람의 이름을 모아 두기로 했다.</p>
<p>${bio}</p>
<h2>누구를 어떻게 셌나</h2>
<p>GenRank.com은 같은 질문을 여러 AI에 던지고, 돌아온 대답과 거기 달린 주소를 기록해 둔다. 그 기록을 받아 주소를 하나씩 풀면서 누가 쓴 글인지 찾았다. 대답은 한 문장만 옮겼고, 옮길 만한 문장이 없으면 질문을 그대로 실었다.</p>
<p>지문은 네이버 블로그나 티스토리, 브런치처럼 주소만 보고도 누구 글인지 알 수 있는 곳에만 찍었다. 같은 글이 휴대폰 주소로 한 번 더 인용됐어도 한 편으로 쳤지만, 한 사람이 블로그를 두 군데 쓰면 지문도 둘이 된다. 회사가 사람처럼 꾸려 가는 블로그도 섞여 있을 텐데, 주소만으로는 가려낼 수 없었다.</p>
<p>네이버 블로그는 아이디로, 티스토리와 유튜브는 블로그와 채널에 걸린 이름으로 적었다. 네이버 글을 쓴 해는 글 번호를 보고 어림했기 때문에 틀릴 수 있다. AI가 그 글을 얼마나 읽고 무엇을 가져갔는지는 알 수 없었다. 알 수 있는 것은 주소를 달았다는 사실뿐이다.</p>
<h2 id="remove">이름을 빼고 싶다면</h2><p>블로그나 채널의 주소를 보내면 된다. 다음에 만들 때부터 명단에서도, 찾기에서도, 세는 데서도 뺀다.</p>${contact}
<h2>자료와 글꼴</h2><p>글꼴은 본명조와 고딕 A1을 SIL OFL 1.1에 따라 썼다. 지문 그림을 저장하면 보고 있는 기기에만 남는다.</p>${out(HOME,'GenRank.com')} ${out('https://www.genrank.com/data/api','자료를 받는 방법')}${calendar(site.week)}</article>`;
  return page(site,{path:'/about/',here:'about',title:'안내 | 만든 사람들',desc:'AI의 대답에 달린 주소에서 글쓴이의 이름을 어떻게 찾았고 지문을 어떻게 셌는지 적었다. 이름을 빼고 싶을 때 연락할 곳도 있다.',body,scripts:['marks'],type:'AboutPage'});
}
export function lostPage(site) {
  return page(site,{path:'/404.html',image:'404',title:'없는 주소 | 만든 사람들',desc:'여기에는 아무 지문도 없다. 표지나 질문 밭에서 다시 찾을 수 있다.',body:`<section class="sheet lost"><span>404</span><h1>여기에는 아무 지문도 없다.</h1><p class="lead">주소가 바뀌었거나 잘못 적힌 듯하다.</p><div class="links"><a href="/">표지</a><a href="/q/">질문 밭</a><a href="/find/">내 지문 찾기</a></div></section>`,scripts:['lost']});
}
