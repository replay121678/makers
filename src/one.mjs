import { esc, impression, num, source } from './parts.mjs';
import { questionPage } from './films.mjs';
import { nameSize } from '../site/print.js';

export function personArt(person) {
  const p = person, {film, person: credit} = p.weeks[0].films[0];
  const size = nameSize(p.name);
  return `<section class="alone">
<div class="impression">
<img id="portrait" width="1260" height="1560" ${impression(p)} data-big alt="${esc(p.name)}의 지문">
<svg aria-hidden="true" viewBox="0 0 520 560">
<defs><path id="arc" d="M38 316 Q224 74 488 231"/></defs>
<text class="halo" font-size="${size}" text-anchor="middle"><textPath startOffset="50%" href="#arc">${esc(p.name)}</textPath></text><text font-size="${size}" text-anchor="middle"><textPath startOffset="50%" href="#arc">${esc(p.name)}</textPath></text>
</svg></div>
<div class="identity">
<p>지문의 결마다<br>${p.title ? 'AI가 인용한 글의 제목과<br>':''}글쓴이의 이름을 새겼다.</p>
<h1>${esc(p.name)}</h1>
<p>${esc(p.where || p.id)}<br>AI가 이 사람의 글 ${num(p.count)}편을 인용했다.</p>
<div class="actions"><button id="save" hidden>지문 저장</button>${!p.past ? `<a href="${esc(credit.works[0].url)}" target="_blank" rel="noopener">원글 고치러 가기 ↗</a>` : ''}</div>
<p id="saved" role="status"></p>
<p class="change">${p.change}</p>
<a class="jump" href="#works">${esc(film.question)} ↓</a>
${source(p.weeks[0].week,questionPage(film))}
</div></section>`;
}
