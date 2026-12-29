import { count } from './ko.mjs';
import { esc, filmPath, HOME, num, out, personPath, safeJSON } from './parts.mjs';

const amount = k => k <= 20 ? `${count(k)} 명` : `${num(k)}명`;

// 이 절의 조판만 바꿔도 아래의 검색 결과와 다른 화면은 그대로입니다.
export function coverArt(facts) {
  const { site, people, called, questions, answers, ais, notes } = facts;
  const aiText = ais <= 10 ? `${count(ais)} 종` : `${num(ais)}종`;
  const foot = `질문 ${num(questions)}개에 AI ${aiText}이 내놓은 <span>대답 ${num(answers)}편을 읽고 셌습니다. ${out(HOME, '출처: GenRank.com', 'cover-source')}</span>`;
  if (!people) {
    return `<section class="cover">
<div id="copy">
<h1><span>이번 측정에서 AI의 대답에</span> <span>개인 글이 인용된 이는</span> <span>한 명도 없었습니다.</span></h1>
<div id="intro">
<p id="rule">한 주 동안 AI의 대답에 인용된<br> 개인 글이 없었습니다.</p>
<a class="cover-find" href="/find/">내가 쓴 글도 있을까</a>
</div>
</div>
<p class="cover-foot">${foot}</p>
</section>`;
  }
  const plate = notes || { seed: 0, top: [], red: null, redIndex: -1, lens: '', named: 0 };
  const ref = i => plate.top.length >= i ? `<sup>${i}</sup>` : '';
  const items = plate.top.map((item, i) =>
    `<li><a class="note" href="${personPath(item.key, site)}"><sup>${i + 1}</sup><span class="note-t">${esc(item.title)}</span></a></li>`
  ).join('');
  const redLink = called === 1 && plate.red?.slug ? filmPath({ slug: plate.red.slug }, site) : '/found/';
  const redCopy = called === 1
    ? `대답에 아이디가 적힌 사람은 <a class="cover-credit" href="${redLink}">한 명</a>입니다.`
    : `대답에 아이디가 적힌 <a class="cover-credit" href="/found/">${amount(called)}</a> 가운데 한 명입니다.`;
  const redBlock = plate.red
    ? `<p id="one"><b><a href="${personPath(plate.red.key, site)}">${esc(plate.red.title)}</a></b>${redCopy}</p>`
    : '';
  return `<section class="cover">
<div id="copy">
<h1><span>본문은 AI가 썼고,${ref(1)}</span> <span>각주는 ${num(people)}명이 썼습니다.${ref(2)}</span></h1>
<div id="intro">
<p id="rule">한 주 동안 AI의 대답에 인용된 글을<br> 쓴 ${people === 1 ? '사람입니다' : '사람들입니다'}. 줄 하나가 한 사람입니다.</p>
<a class="cover-find" href="/find/">내가 쓴 글도 있을까</a>
</div>
</div>
<hr>
<div id="tide">
<div class="tide-top">
<ol id="notes" aria-label="인용된 글의 제목 ${num(plate.named)}편으로 채운 각주">${items}</ol>
${redBlock}
</div>
<canvas id="ink" aria-hidden="true"></canvas>
${plate.red ? '<i id="lead" aria-hidden="true"></i>' : ''}
</div>
<div id="peek" aria-hidden="true" hidden></div>
<p class="cover-foot">${foot}</p>
<script id="tide-data" type="application/json">${safeJSON({ seed: plate.seed, red: plate.redIndex, lens: plate.lens })}</script>
</section>`;
}
