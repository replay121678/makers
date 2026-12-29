import { escape as esc, seedOf } from '../site/print.js';
import { longDay, nextOpen, shortDay } from './ko.mjs';
import { branch } from './found.mjs';
export { esc };
export const num = n => n.toLocaleString('ko-KR');
export const HOME = 'https://www.genrank.com/ko-kr';
const route = (site,prefix,id) => site?.route?.(prefix,id) ?? prefix+encodeURIComponent(id)+'/';
export const filmPath = (f,site) => route(site,'/q/',f.slug);
export const categoryPath = (key,site) => route(site,'/c/',key);
export const personPath = (key,site) => {
  const at = key.indexOf('/');
  return route(site,'/p/'+key.slice(0,at)+'/',key.slice(at+1));
};
export const safeJSON = value => JSON.stringify(value).replaceAll('<', '\\u003c');
export const out = (url, text, cls = '') => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
export const source = (week, url = HOME) => out(url, `${longDay(week)} 측정, 출처: GenRank.com`, 'source');
export const calendar = week => `<a class="calendar" href="/next.ics" download="만든사람들.ics">다음 측정일 ${shortDay(nextOpen(week))}을 달력에 넣기</a>`;
export const impression = ({key, count, name, title}) =>
  `data-portrait="${esc(JSON.stringify({key, count, name, title}))}"`;
export const mark = (p, width = 140, ink = '#bb2915') => p.count != null
  ? `<img class="stamp" alt="" width="${width}" height="${Math.round(width*520/420)}" ${impression(p)}>`
  : `<canvas width="${width*3}" height="${Math.round(width*3*520/420)}" data-print="${seedOf(p.person || p.key)}" data-ink="${ink}" aria-hidden="true"></canvas>`;
export const copy = '<button type="button" class="copy" hidden>질문 복사</button>';
export const bio = '지문은 이름으로 그린 그림이다. 진짜 지문은 받은 적도, 쓴 적도 없다.';
export const categoryName = (site, c) => esc(Object.hasOwn(site.categories, c) ? site.categories[c] : c || '그 밖의 질문');
export function related(site, empty, fields = []) {
  const groups = new Map();
  for (const f of empty) {
    const key = branch(f);
    if (fields.length && !fields.includes(key)) continue;
    if (!groups.has(key)) groups.set(key, []);
    const rows = groups.get(key);
    if (rows.length < 3) rows.push(f);
  }
  const ordered = [...groups].sort((a,b) => b[1].length - a[1].length);
  const current = ordered[0]?.[0];
  if (!ordered.length) return '<p>이 분야의 질문에는 이번 주에 모두 지문이 찍혔다.</p><a href="/empty/">다른 분야 보기</a>';
  return `<h3>아직 아무도 지문을 남기지 못한 질문</h3>
${ordered.length > 1 ? `<label>분야 선택 <select class="choices">${ordered.map(([k]) => `<option value="${esc(k)}">${categoryName(site,k)}</option>`).join('')}</select></label>` : `<p>${categoryName(site,current)} 분야에서 골랐다.</p>`}
${ordered.map(([key, films]) => `<div data-field="${esc(key)}"${key === current ? '' : ' hidden'}><ul class="suggestions">${films.map(f => `<li><a href="${filmPath(f,site)}">${esc(f.question)}</a>${copy}</li>`).join('')}</ul>
<a href="/empty/?c=${encodeURIComponent(key)}">이 분야의 질문 모두 보기</a></div>`).join('')}`;
}
export function searchForm(site) {
  return `<form id="find" action="/find/" data-week="${site.week}" data-shards="${site.shards}">
<div class="entry"><input id="who" name="q" aria-label="블로그나 채널의 아이디 또는 주소" placeholder="블로그 아이디 또는 주소" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button>찾기</button></div></form>`;
}
export function results(site, empty) {
  return `<div class="answer" role="status" tabindex="-1"></div>
<noscript><p>자바스크립트가 꺼져 있습니다. 첫 화면의 주소 뒤에 p/naver/아이디/ 또는 p/tistory/아이디/ 또는 p/youtube/@채널아이디/ 를 붙이면 그 사람의 화면이 열립니다.</p></noscript>
<template id="none"><h2>${shortDay(site.week)} 명단에는 없었다.</h2><p class="soon">다음 측정은 ${shortDay(nextOpen(site.week))}이다. 그때 다시 찾아볼 수 있다.</p>${calendar(site.week)}${related(site, empty)}</template>`;
}
