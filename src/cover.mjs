import { num, searchForm, source } from './parts.mjs';

// 이 절의 조판만 바꿔도 아래의 검색 결과와 다른 화면은 그대로입니다.
export function coverArt(facts) {
  const { site, people, called, questions, answers, citations, ais } = facts;
  const line = called ? '아이디가' : '아이디라도';
  const title = !people ? `<h1><span>이번 측정에서<br>AI의 대답에</span>
<strong><span>개인 글이</span><span>인용된 이는</span></strong>
<em>한 명도 없었습니다.</em></h1>` : `<h1><span>글쓴이 ${num(people)}명 가운데<br>AI의 대답 본문에</span>
<strong><span>${line}</span><span>적힌 이는</span></strong>
<em>${called ? num(called)+'명이었습니다.' : '한 명도 없었습니다.'}</em></h1>`;
  return `<section class="cover">
<picture>${site.wall==='png'?'<source media="(max-width:700px)" srcset="/wall-small.png">':''}<img class="wall" src="/wall.${site.wall}" fetchpriority="high" alt="${people ? `글쓴이 ${num(people)}명의 이름을 새긴 지문` : ''}"></picture>
<div class="opening">
${title}
<p>AI ${ais}종이 질문 ${num(questions)}개에 내놓은 대답 ${num(answers)}편에서<br>${citations ? `개인 글이 ${num(citations)}번 인용됐습니다.` : '개인 글은 한 편도 인용되지 않았습니다.'}</p>
${searchForm(site)}
${source(site.week)}
</div><div class="opening reverse" aria-hidden="true">${title.replace(/h1>/g,'div>')}</div></section>`;
}
