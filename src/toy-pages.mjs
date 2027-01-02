// 장난감 선반(동네마다 한 쪽), 장난감 한 쪽, 찾은 방법 한 쪽을 그립니다.
import { readFileSync } from 'node:fs';
import { page, esc, out, source } from './html.mjs';
import { closed, longDay } from './ko.mjs';
import { bare } from './borrow.mjs';
import { areas, callTowns, nameTable, plain } from './toys.mjs';
import { findInLines, phrase, said as picks, slip, spot, sum, title, wanted } from '../site/match.js';

// 그림마다 너비 720에 맞춘 높이입니다.
const sizes = JSON.parse(readFileSync(new URL('../site/toy-sizes.json', import.meta.url), 'utf8'));
const picture = (x, more) => `<img src="/img/toy/${x.key}.webp" width="720" height="${sizes[x.key]}" alt="" ${more}>`;
const obj = w => closed(w) ? '을' : '를';
const top = w => closed(w) ? '은' : '는';
const asks = { school:'초등학생', five:'5세 아이', family:'온 가족', sound:'아기 사운드북' };
// 질문 한 쪽의 주소입니다. GenRank가 질문을 바꿔도 주소는 그대로입니다.
const asking = q => `/ask/${q.key}/`;
const asksFor = { school:'초등학생용 보드게임', five:'5세 보드게임', family:'가족 보드게임', sound:'아기 사운드북' };
const shortDay = day => longDay(day).replace(/^\d+년 /, '');
const link = slug => 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(slug);
const here = (x, area) => x.towns.some(t => t.slug === area.slug);
const address = (x, area) => `/${x.key}/` + (area && here(x, area) ? area.slug+'/' : area ? '#'+area.slug : '');
const pick = (id, label, list) => `<nav id="${id}" aria-label="${label}">${list.map(([href, text, current, group]) =>
  `<a href="${href}"${current ? ' aria-current="true"' : ''}${group ? ` data-group="${group}"` : ''}>${text}</a>`).join('')}</nav>`;
// 휴대폰에서는 제목의 줄이 꺾이지 않는 크기로 맞춥니다. 가장 긴 줄이 글자 크기의 몇 배인지 어림합니다.
const widest = (...lines) => Math.max(...lines.map(l => [...l].reduce((n, c) => n + (c === ' ' ? .26 : c < '~' ? .6 : .95), .7))).toFixed(2);
const other = ['/else/', '그 밖의 동네', false, '목록이 없는 곳'];
const whole = { slug:'else', name:'그 밖의 동네', places:[] };
// 이름을 어디에서 맞췄는지 적는 말입니다. 서울시는 누리집에서 찾았고, 나머지 동네는 공개한 목록을 읽었습니다.
const where = show => `${esc(show.looked.map(l => l.label).join(', '))}과 동네 ${areas.length-show.looked.length}곳`;
const ais = n => `AI ${['', '', '두 ', '세 ', '네 ', '다섯 ', '여섯 '][n] || n}곳`;
const choose = (id, text) => `<a class="pick" href="#${id}">${text}</a>`;

const header = `<header><a href="/">사기 전에 빌리기</a><nav aria-label="안내"><a href="/how/">찾은 방법</a><a href="/tools/">공구와 캠핑 용품</a></nav></header>`;

// 새 답을 받지 못했으면 머리 바로 아래에서 어느 날의 답인지 먼저 알립니다.
const opening = show => `${header}
<div class="news"><p id="late" data-week="${show.week}" hidden>새 주의 답을 아직 받지 못해 ${longDay(show.week)}의 답을 보여 드립니다.</p>${show.asked.filter(q => q.week !== show.week).map(q => `
<p>「${esc(q.text)}」의 답은 ${longDay(q.week)}에 받은 것입니다.</p>`).join('')}</div>`;

function footer(site, show, lists, asked = show.asked, week = show.week) {
  return `<footer id="src"><p>목록에 있어도 누가 빌려 갔을 수 있습니다. 가기 전에 꼭 확인하세요. 물건 그림은 실제 제품과 다릅니다. AI로 제작된 콘텐츠입니다.</p>
<div>${source(week, 'https://www.genrank.com/ko-kr')}${site.test ? ' · 시험 자료' : ''}${show.film ? ' <a href="/film/">1분 영상으로 보기</a>' : ''}</div>
${asked.length ? `<div>물은 말 ${asked.map(q => out(link(q.slug), q.text)).join(' ')}</div>
` : ''}${[['공공데이터포털', lists.filter(l => l.src)], ['누리집에서 찾음', lists.filter(l => l.page)]].filter(([, l]) => l.length).map(([from, l]) =>
    `<div>${from} ${l.map(l => out(l.page ?? `https://www.data.go.kr/data/${l.src}/fileData.do`, `${l.label ?? areas.find(a => a.slug === l.area).name}${l.date ? ' '+l.date : ''}`)).join(' ')}</div>`).join('\n')}</footer>`;
}

// 여섯 AI의 블록 빛깔입니다. 어느 탑에서나 아래부터 이 차례로 쌓아, 같은 AI를 눈으로 따라갈 수 있습니다.
export const blocks = { '제미나이':'gemini', '클로드':'claude', '구글 AI 개요':'google', '네이버 AI 브리핑':'brief', '챗GPT':'gpt', '네이버 AI 모드':'mode' };
const order = x => [...new Set([...Object.keys(blocks).reverse(), ...x.by])].filter(ai => x.by.includes(ai));
const block = ai => Object.hasOwn(blocks, ai) ? blocks[ai] : 'other';
const stack = x => `<span class="by">${order(x).map(ai => `<i class="${block(ai)}">${esc(ai)}</i>`).join(' ')}</span>`;

// AI의 말을 널에 새길 만큼 자릅니다. 앞에 붙은 이름표를 지나 문장 끝까지이고, 문장이 길면 서술어가 있는 뒤쪽을 남깁니다. 글자는 고치지 않습니다.
const wide = s => [...s].reduce((n, c) => n + (c === ' ' ? .3 : c <= '~' ? .55 : 1), 0);
const place = (text, name) => {
  const want = plain(name), from = want ? [...text.split('').keys()].find(i => text[i] !== ' ' && plain(text.slice(i)).startsWith(want)) ?? -1 : -1;
  let to = from + 1;
  while (from >= 0 && to < text.length && plain(text.slice(from, to)) !== want) to++;
  return [from, to];
};
export function piece(text, names = [], room = 35) {
  text = bare(text);
  const label = text.match(/^.{2,70}?특징\s*[:：]\s+/)?.[0] ?? text.match(/^[^.?!]{2,32}?\s*[:：—–]\s+/)?.[0] ?? '';
  let rest = text.slice(/추천 연령\s*[:：]\s+$/.test(label) ? label.lastIndexOf('추천 연령') : label.length).trim();
  if (rest.length < 8) rest = text;
  // 표에서 나온 말이면 이름이 아닌 칸 가운데 가장 긴 것을 씁니다.
  const cells = rest.split(' / ');
  if (cells.length > 1) rest = cells.slice(1).reduce((a, b) => b.length > a.length ? b : a);
  // 「고래야 놀자!」처럼 이름에 든 느낌표는 문장의 끝이 아닙니다.
  const spans = names.map(n => place(rest, n)).filter(([i]) => i >= 0), named = s => spans.some(([a, b]) => s.length > a && (s.length <= b || !a && s.length === b + 1));
  const ends = [...rest.matchAll(/[.!?](?=\s|$)/g)].map(m => rest.slice(0, m.index + 1)).filter(s => s === rest || !named(s)), whole = ends.filter(s => s.length >= 8 && wide(s) <= room).at(-1);
  if (whole || wide(rest) <= room) return whole ?? rest;
  const one = ends[0] ?? rest, [from, to] = names.map(n => place(one, n)).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0] ?? [-1, 0];
  // 이름이 뒤쪽에 여럿과 함께 나오면 뒷말이 다른 물건의 이야기일 수 있으므로, 그 이름이 든 자리를 남깁니다.
  const like = one.indexOf('처럼 ', to), far = from > 12 && like < 0;
  // 괄호나 따옴표의 가운데, 이름의 가운데, 「등은」 같은 말에서는 시작하지 않습니다. 쉼표 다음을 먼저 고릅니다.
  const tails = [...one.matchAll(/(,?) (?=\S\S)/g)].map(m => [m[1], one.slice(m.index + m[0].length), m.index + m[0].length])
    .filter(([, s, at]) => wide(s) <= room && !(at > from && at < to) && (!far || at <= from) && !(from > 12 && like >= 0 && at <= like) && !/^(등|처럼|및)/.test(s) && !/^[^(]*\)/.test(s) && (s.match(/'/g) ?? []).length % 2 === 0);
  const tail = tails.find(([comma, s]) => comma && wide(s) > room*.6) ?? tails[0];
  // 「재미있지만」을 빼고 뒷말만 실으면 뜻이 달라지므로, 자리가 되면 함께 남깁니다.
  if (tail) return '…' + (/지만, $/.test(one.slice(0, tail[2])) ? tails[0] : tail)[1];
  const starts = [0, ...[...one.matchAll(/ (?=\S\S)/g)].map(m => m.index + 1)].filter(i => i <= Math.max(from, 0));
  const start = starts.find(i => wide(one.slice(i, to)) <= room*.6) ?? starts.at(-1);
  let end = one.length;
  while (wide(one.slice(start, end)) > room) {
    const space = one.lastIndexOf(' ', end - 1);
    if (space > start) end = space;
    else {
      end = start;
      for (const c of one.slice(start)) {
        if (wide(one.slice(start, end + c.length)) > room) break;
        end += c.length;
      }
      break;
    }
  }
  return (start ? '…' : '') + one.slice(start, end).replace(/[\s,([/]+$/, '') + (end < one.length ? '…' : '');
}
// GenRank가 「스팟 잇!」으로 적은 도블처럼 이름이 아주 다르면 이 누리집에서 쓰는 이름을 함께 적습니다.
const called = (n, show) => {
  const toy = n.toy && show.cases.find(c => c.key === n.toy), a = plain(n.name), b = toy && plain(toy.name);
  return esc(n.name).replace('행복한바오밥', '행복한<wbr>바오밥') + (toy && !/[가-힣]{2}/.test([...new Set(a)].filter(c => b.includes(c)).join('')) ? `<wbr>(${esc(toy.name)})` : '');
};
// 이름만 있거나 다른 물건 이야기로 시작하는 줄은 인용하지 않습니다.
const good = (x, s) => s.line.length >= 24 && !s.quoted && [s.name, x.name].some(n => plain(s.line).slice(0, 26).includes(plain(n).slice(0, 4)));
const nth = n => !Number.isFinite(n) ? '' : n > 10 ? n+'번째로' : ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][n - 1]+' 번째로';
// 한 장난감의 탑. 널 하나에 그 장난감을 추천한 AI의 이름과 실제로 한 말이 있고, 누르면 GenRank의 그 질문이 열립니다. q를 주면 그 질문의 답만 씁니다.
const sayers = (x, q) => {
  if (x.primary) return x.primary.filter(s => !q || s.q === q);
  const list = x.said.filter(s => x.by.includes(s.ai) && (!q || s.q === q)), own = list.filter(s => s.own);
  return x.said.some(s => s.own) ? own : list;
};
// 취학 전 아이에게만 빌려주는 곳에서는 초등학생을 물은 답을 뒤로 보냅니다.
const nearest = pre => (a, b) => b.own - a.own || (pre ? (a.q === 'school') - (b.q === 'school') : 0) || a.rank - b.rank;
const tower = (x, q, pre) => {
  const list = sayers(x, q).sort(nearest(pre));
  return `<ul class="by">${order(x).filter(ai => list.some(s => s.ai === ai)).map(ai => {
    const mine = list.filter(s => s.ai === ai), line = mine.find(s => good(x, s)), s = line ?? mine[0];
    return `<li class="${block(ai)}"><a href="${link(x.asked.find(a => a.key === s.q).slug)}" target="_blank" rel="noopener"><b>${esc(ai)}</b> ${line ? `<q>${esc(piece(s.line, [s.name, x.name]))}</q>` : `<span>답에서 ${nth(s.rank)} ${s.quoted ? '말했습니다' : '추천했습니다'}</span>`}</a></li>`;
  }).join('\n')}</ul>`;
};
const niche = (x, card = '', q, pre) => `<figure class="niche" style="--b:${new Set(sayers(x, q).map(s => s.ai)).size}"><div class="top">${picture(x, 'fetchpriority="high"')}${card}</div>
${tower(x, q, pre)}</figure>`;
const card = (lib, places, others, href, more = '') => {
  const many = places.reduce((n, p) => n + p.count, 0);
  return `<a class="card${more}" href="${href}"><b>${esc(lib.name).replace(/(?<=\S)장난감/, '<wbr>장난감')}${many > 1 ? ` <span class="keep">목록에 ${many}개</span>` : ''}</b> <small>${esc(lib.short ?? '조건은 전화로 확인')}</small> <u>빌리는 방법${others > 1 ? ` ${others}곳` : ''}</u></a>`;
};

// 그 동네에는 딜럭스나 주니어처럼 판이 다른 것만 있는 장난감입니다.
const otherOnly = (x, area) => x.places.filter(p => p.area === area.slug).every(p => p.how === 'edition');

// 선반 한 칸. 장난감은 추천한 AI의 수만큼 쌓은 블록 위에 있습니다. 이 동네 목록에 있으면 불이 켜지고 이름표가 노랗습니다.
function toyCell(x, area, eager, i) {
  const on = !area || here(x, area), note = !on ? '이 동네 목록에 없음' : area && otherOnly(x, area) ? '다른 판이 있음' : x.old ? `${shortDay(x.week)}에 추천` : x.fresh ? '이번 주에 새로 추천' : '';
  return `<li class="${on ? 'on' : 'off'}" style="--s:${x.size};--b:${x.by.length};--i:${i}"><a href="${address(x, area)}">
<span class="box">${picture(x, eager ? '' : 'loading="lazy"')}${stack(x)}</span>
<span class="tag"><b>${esc(x.name)}</b>${note ? ` <small>${note}</small>` : ''}</span></a></li>`;
}

// 넓은 화면에서 맨 앞줄에 놓을 여덟 가지입니다. 여러 AI가 추천한 것부터 놓되, 어느 동네를 골라도 하나는 불이 켜지게 채웁니다.
export function front(cases, many = 8) {
  const list = [...cases].sort((a, b) => a.old - b.old || b.by.length - a.by.length || b.towns.length - a.towns.length), added = [];
  for (;;) {
    const row = [...list.filter(x => !added.includes(x)).slice(0, many - added.length), ...added];
    const dark = areas.filter(a => list.some(x => here(x, a)) && !row.some(x => here(x, a)));
    if (!dark.length || added.length === many) return row;
    const lights = x => dark.filter(a => here(x, a)).length;
    added.push(list.filter(x => !row.includes(x)).reduce((best, x) => lights(x) > lights(best) ? x : best));
  }
}
// 동네를 바꿔도 장난감은 제자리에 있고 불만 옮겨 갑니다. 휴대폰에서는 빌릴 수 있는 것부터 놓습니다.
function room(cases, at, area) {
  return `<ul class="shelf room">${cases.map((x, i) => toyCell(x, area, i < 6 || at.get(x) < 8, at.get(x))).join('\n')}</ul>`;
}
// 답 하나가 표 하나입니다. 한 줄에 질문 여덟 개와 그 답 마흔여덟 개가 갈래 차례로 놓입니다.
function answersWall({ answers, said, toys }) {
  const at = i => `translate(${i%48*20} ${Math.floor(i/48)*16})`, tag = 'M5 2h10l3 3v9H2V5z';
  return `<svg class="answers" viewBox="0 0 960 ${answers/48*16}" role="img" aria-label="답 ${answers.toLocaleString('ko-KR')}개 가운데 빌려 보라는 답 ${said.length}개의 자리"><defs><pattern id="answer" width="20" height="16" patternUnits="userSpaceOnUse"><path d="${tag}"/></pattern></defs>
<rect width="960" height="${answers/48*16}" fill="url(#answer)"/>${toys.map(i => `<path class="toy" transform="${at(i)}" d="${tag}"/>`).join('')}${said.map(s => `<path class="yes" transform="${at(s.at)}" d="${tag}"/>`).join('')}</svg>`;
}

// 반장 선거의 표를 세듯, 다섯 번마다 바를 정 자 하나를 칠판에 적습니다. 그림은 한 획부터 다섯 획까지이고 손이 조금씩 다른 네 벌입니다.
export const tally = n => `<span class="tally" aria-hidden="true">${Array.from({ length:Math.ceil(n/5) }, (_, i) => {
  const strokes = Math.min(5, n - i*5);
  return `<i class="v${(i*7 + (i >> 2) + n)%4}${strokes < 5 ? ' s'+strokes : ''}"></i>`;
}).join('')}</span>`;
// 대여 횟수를 공개한 동네에서, AI가 추천한 장난감을 몇 번이나 돌려 썼는지 셉니다. 횟수는 목록에 적힌 것을 더한 값입니다.
export function turns(cases) {
  const rows = cases.filter(x => !x.old).map(x => ({ x, at:x.places.filter(p => p.loans > 0) })).filter(r => r.at.length)
    .map(({ x, at }) => ({ x, area:at[0].area, lent:at.reduce((n, p) => n + p.lent, 0), loans:at.reduce((n, p) => n + p.loans, 0), edition:at.every(p => p.how === 'edition'), price:at.length === 1 ? at[0].price : '' }))
    .sort((a, b) => b.loans - a.loans);
  return { rows, lent:rows.reduce((n, r) => n + r.lent, 0), loans:rows.reduce((n, r) => n + r.loans, 0) };
}
function board(show) {
  const { rows, lent, loans } = turns(show.cases);
  if (rows.length < 2) return '';
  // 대여 횟수는 이름 목록과 따로 나온 목록에 있으므로 그 목록의 번호와 날짜를 적습니다.
  const area = areas.find(a => a.slug === rows[0].area), count = n => n.toLocaleString('ko-KR'), list = show.totals.find(t => t.loans);
  // 칠판에 올라온 장난감들을 추천받은 질문만 겹치지 않게 모읍니다.
  const keys = new Set(rows.flatMap(r => r.x.qs)), seen = new Set();
  const qs = show.asked.filter(q => keys.has(q.key) && !seen.has(q.slug) && seen.add(q.slug));
  return `<section class="turns"><h2><span class="keep">${area.name}에서는 장난감 ${lent}개를</span> <span class="keep"><b>${count(loans)}번</b> 빌려 갔습니다</span></h2>
<p class="lead">AI가 말한 장난감을 ${esc(show.libraries.find(l => l.area === area.slug).name)}에서는 이만큼 돌려 썼습니다. 바를 정 자 하나가 다섯 번입니다.</p>
<ul>${rows.map(r => `<li><a href="${address(r.x, area)}">${picture(r.x, 'loading="lazy"')}<b>${esc(r.x.name)}</b><small>${r.lent}개${r.price ? `, 하나에 ${r.price}` : ''}${r.edition ? ', 다른 판' : ''}</small></a>${tally(r.loans)}<strong>${count(r.loans)}번</strong></li>`).join('\n')}</ul>
<p class="cite">${longDay(list.date)}에 나온 ${out(`https://www.data.go.kr/data/${list.src}/fileData.do`, '공공데이터포털의 목록')}에 적힌 대여 횟수를 더했습니다. 언제부터 센 것인지는 목록에 없습니다. <span class="keep">${source(show.week, 'https://www.genrank.com/ko-kr')}</span>${qs.length ? `<br>AI에게 물은 말은 ${qs.map(q => `「${out(link(q.slug), q.text)}」`).join(', ')}입니다.` : ''}</p></section>`;
}

// 보기 장바구니입니다. 브라우저에서 읽은 줄을 그대로 두고, 이 동네의 표를 같은 규칙으로 미리 붙여 둡니다.
const sample = JSON.parse(readFileSync(new URL('../site/cart-sample.json', import.meta.url), 'utf8'));
const pct = (n, of) => (n/of*100).toFixed(2)+'%';
// 목록을 맞춰 보지 못한 동네의 전화번호입니다. 브라우저는 지어 둔 것을 그대로 넣습니다.
const phones = places => `<ul>${places.map(p => `<li><b>${esc(p.name)}</b> <small>${out('https://map.naver.com/p/search/'+encodeURIComponent(p.addr), p.addr.replace(/^\S+ (\S+[시군구] )?/, ''))}${p.find ? ' '+out(p.find, '이름으로 찾기') : ''}</small><a href="tel:${p.tel}" aria-label="${esc(p.name)} ${p.tel}">${p.tel}</a></li>`).join('')}</ul>`;
const from = places => [...Map.groupBy(places, p => p.src)].map(([src, l]) => ({ src, page:l[0].find, date:l[0].date, label:l.every(p => p.area === l[0].area) ? l[0].area : l[0].area.split(' ')[0] }));
const origin = list => `<p class="date">전화번호의 출처 ${list.map(l => out(l.page ?? `https://www.data.go.kr/data/${l.src}/fileData.do`, `${l.page ? '도서관 누리집' : '공공데이터포털'} ${l.date}`)).join(', ')}</p>`;
const dial = (call, list) => `<div class="dial" id="call" tabindex="-1"${call ? '' : ' hidden'}><h2>이렇게 물어보세요</h2><p class="words">${esc(phrase(list))}</p><button type="button" aria-live="polite" data-copy="${esc(phrase(list))}">이 말 복사하기</button><div>${call?.html ?? ''}</div></div>`;
// 이름표에, 그 장난감을 가장 많은 AI가 말한 질문을 함께 적습니다. 수가 같으면 초등학생을 물은 질문을 뒤로 보냅니다.
export function tableOf(show) {
  if (show.table) return show.table;
  const t = nameTable(show), asks = [];
  for (const x of show.cases) {
    const { q, many } = heard(x).reduce((best, c) => c.many > best.many || c.many === best.many && best.q.key === 'school' ? c : best);
    if (many) t.toys[x.key].ai = [many, (asks.findIndex(a => a[0] === q.slug && a[2] === q.week)+1 || asks.push([q.slug, q.text, q.week]))-1, x.quoted ? 1 : 0];
  }
  return show.table = Object.assign(t, { asks, week:show.week,
    calls:Object.fromEntries([...callTowns(show.near), whole].map(t => [t.slug, { many:t.places.length, html:t === whole ? out('https://central.childcare.go.kr/lcentral/d1_10000/d1_10007.jsp', '전국 육아종합지원센터 찾기') : phones(t.places)+origin(from(t.places)) }])) });
}
function inCart(show, area) {
  const names = tableOf(show), found = findInLines(sample.lines, names, area.slug).map(x => [x, slip(x, names, area.slug)]), hits = found.filter(([, s]) => s);
  return { names, found, hits, r:sum(hits.map(([x]) => x), names, area.slug) };
}
// 링크를 보낼 때 보이는 그림에도 같은 장바구니와 표를 씁니다. 한 해 내는 돈이 사는 값보다 적지 않은 동네에서는 값 대신 빌릴 수 있는 가짓수를 적습니다.
export const wonOf = s => { const [, a, b] = /(\d+)만(?: (\d)천)? 원/.exec(s) ?? []; return (a ?? 0)*1e4+(b ?? 0)*1e3; };
function cartShare(show, area, many) {
  const { hits, r } = inCart(show, area), sure = hits.filter(([, s]) => s.sure), [buy, ...fee] = r.head.split(', ');
  const low = r.total > wonOf(fee.join()) ? [buy, fee.join(', ')] : ['AI가 추천한 장난감', many+'가지가 있습니다'];
  return sure.length ? { low, lines:sample.lines, tags:sure.map(([x, s]) => ({ item:x.key ? show.cases.find(c => c.key === x.key)?.name ?? x.name : x.name, hit:x, name:s.name, note:s.note })) } : undefined;
}
// 목록을 맞춰 본 동네를 먼저, 전화로 물어볼 동네를 그 뒤에 놓습니다.
function townsOf(show, area) {
  const kid = a => ({ pre:'취학 전 아이가 있는 집', school:'초등학생이 있는 집도' })[show.libraries.find(l => l.area === a.slug).kid] ?? '조건은 전화로 확인';
  return pick('towns', '동네', [...areas.map(a => [`/${a.slug}/`, a.name, a === area, kid(a)]), ...[...callTowns(show.near), whole].map(t => [t === whole ? '/else/' : `/else/${t.slug}/`, esc(t.name), t.slug === area.slug, '전화로 물어볼 곳'])]);
}
function cart(show, area) {
  const { names, found, hits, r } = inCart(show, area), { w, h, lines } = sample, call = names.calls[area.slug], [what, tag, rest] = title(call), towns = townsOf(show, area);
  // 표의 크기는 휴대폰에서 그릴 때의 크기로 어림합니다.
  const taken = [], put = (x, s) => { const wide = Math.max(s.name.length*29, s.note.length*23)+70; return spot(x, lines, taken, w, Math.min(wide, w*.54), wide > w*.54 ? 152 : 112); };
  const rows = picks(found.map(([x]) => x), names, area.slug);
  return `<section class="cart" id="cart" data-area="${area.slug}"><div class="how"><h1><span>장바구니를 캡처해 넣으면</span> <span>${choose('towns', area.name)}에서</span> <span>${what}</span> <span><b>${tag}</b>${rest}</span></h1>
<p class="lead">AI의 답을 캡처하거나 <button type="button" class="write" aria-expanded="false" disabled>글로 넣어도</button> 됩니다.</p>
<div class="choices">${towns}</div>
<div class="ways" hidden><label class="go">내 캡처 고르기<input type="file" accept="image/*"></label><button type="button" class="try" data-src="/img/chat.webp">AI 답 넣어 보기</button></div>
<form hidden><label>AI에게 받은 답이나 상품 이름<textarea rows="6" placeholder="여기에 붙여 넣으면 바로 찾습니다"></textarea></label><button type="submit">이름 찾기</button></form>
<div class="result" role="status"><p class="total">${esc(r.head)}</p><p class="told">${esc(r.told || (r.who ?? '다른 동네를 골라 보세요.'))}</p> <button type="button" class="again" hidden>다시 하기</button><button type="button" class="save" hidden>표 붙은 그림 저장하기</button><p class="week"><span>AI 추천은</span> ${source(show.week, 'https://www.genrank.com/ko-kr')}</p></div></div>
<div class="view"><figure class="shot"><img src="/img/cart.webp" width="${w}" height="${h}" alt="보기로 만든 장바구니. 튤립 사운드북, 할리갈리, 상어 아일랜드, 텀블링 몽키, 물티슈가 담겨 있습니다" fetchpriority="high">${hits.map(([x, s], i) => { const [, y0, , y1] = x.line.box, pad = (y1-y0)*.12, id = (x.key ?? x.name)+x.index;
    return `<i class="ink" data-id="${id}" style="--i:${i};left:${pct(x.x0-pad*2, w)};top:${pct(y0+pad, h)};width:${pct(x.x1-x.x0+pad*4, w)};height:${pct(y1-y0-pad*2, h)}"></i><a class="slip${s.sure ? '' : ' ask'}" data-id="${id}" style="--i:${i};--y:${pct(put(x, s), h)}" href="${esc(s.href)}"><b>${esc(s.name).replace(/(?<=\S)장난감/, '<wbr>장난감')}</b><small>${esc(s.note)}</small></a>`; }).join('')}</figure><div class="paper" hidden></div></div>
<div class="found">${dial(call, call ? wanted(hits.map(([x]) => x), names) : [])}<ul class="picks">${rows.map(r => `<li><a href="${r.href}"><b>${esc(r.name)}</b></a> <span>${esc(r.told)}</span> <a class="asks" href="${esc(r.ask)}" target="_blank" rel="noopener">「${esc(r.text)}」</a></li>`).join('')}</ul>
<p class="safe">그림과 글은 이 기기에서만 읽고 어디로도 보내지 않습니다. 그림을 처음 넣을 때 읽는 프로그램 17MB를 한 번 받습니다.</p></div></section>`;
}

const questionsOf = show => `<ul class="asked two">${show.asked.map(q => `<li><a href="${asking(q)}">${esc(q.text)}</a><small>${out(link(q.slug), `GenRank.com 답 ${q.answers}개`)}</small></li>`).join('')}</ul>`;
const shelf = (cases, area) => `<ul class="shelf">${cases.map((x, i) => toyCell(x, area, false, i)).join('\n')}</ul>`;

// 첫 장면. 한 질문의 답에서 가장 많은 AI가 추천했고 이 동네에서 빌려주는 하나입니다. 취학 전 아이에게만 빌려주는 동네에서는 초등학생을 물은 답을 내세우지 않습니다.
const heard = x => x.asked.map(q => ({ x, q, many:new Set(sayers(x, q.key).map(s => s.ai)).size }));
export function headline(mine, libs) {
  const all = (mine.some(x => !x.quoted) ? mine.filter(x => !x.quoted) : mine).flatMap(heard).filter(c => c.many);
  const fit = libs.some(l => l.kid === 'pre') ? all.filter(c => c.q.key !== 'school') : all;
  return (fit.length ? fit : all).reduce((best, c) => c.many > best.many ? c : best);
}
// 그 동네에서 이 장난감을 가진 곳들입니다. AI가 말한 것과 같은 판이 있는 곳과 줄이 앞에 옵니다.
function held(x, area, libs) {
  const first = (a, b) => (b.how === 'same') - (a.how === 'same');
  return libs.filter(l => l.area === area.slug).map(l => [l, x.places.filter(p => p.area === area.slug && p.at === l.at).sort(first)])
    .filter(([, p]) => p.length).sort(([, [a]], [, [b]]) => first(a, b));
}
function scene(show, mine, area, libs) {
  const same = mine.filter(x => !otherOnly(x, area) && !x.quoted);
  const { x, q, many } = headline(same.length ? same : mine, libs);
  const at = held(x, area, libs);
  const one = sayers(x, q.key)[0].ai, who = many === 1 ? esc(one)+(closed(one) ? '이' : '가') : ais(many)+'이'+(many === 6 ? ' 모두' : '');
  const told = `${obj(x.name)} ${x.quoted ? '말했습니다' : '추천했습니다'}.`, none = q.lends.length ? '' : '빌려 보라는 말은 없었습니다.';
  const available = otherOnly(x, area) ? '에는 다른 판이 있습니다.' : '에서 빌려줍니다.';
  return `<div class="one scene"><div class="head"><h2 style="--em:${widest(x.name+told, none, area.name+available)}"><span>${who}</span> <span>${choose('kinds', esc(x.name))}${told}</span> ${none && `<span>${none}</span> `}<span>${choose('towns', area.name)}${available}</span></h2>
<p class="lead">AI가 추천한 장난감을 동네 장난감도서관에서 찾아 드립니다.</p>
<div class="choices">${pick('kinds', '장난감', show.cases.map(c => [address(c, area), esc(c.name), c === x, here(c, area) ? `${area.name}에 있는 것` : '없는 것']))}</div>
<p class="cite"><a href="${asking(q)}">「${esc(q.text)}」</a>의 답 <span class="keep">${source(q.week, link(q.slug))}</span></p></div>
${niche(x, card(...at[0], at.length, address(x, area)), q.key)}</div>`;
}

// 한 동네의 선반. 있는 것을 앞에 놓고, 그 안에서는 여러 AI가 추천한 차례를 지킵니다.
function townPage(site, show, area, path) {
  const mine = show.cases.filter(x => here(x, area)), rest = show.cases.filter(x => !here(x, area));
  const libs = show.libraries.filter(l => l.area === area.slug && mine.some(x => x.places.some(p => p.area === area.slug && p.at === l.at)));
  const fresh = show.cases.filter(x => x.fresh).sort((a, b) => here(b, area) - here(a, area)).slice(0, 5);
  const current = mine.filter(x => !x.old), old = show.cases.filter(x => x.old).length;
  const body = `${cart(show, area)}${current.length ? scene(show, current, area, libs) : `<section class="none"><h2>${!show.cases.length || old ? `이번 주 답에서 ${choose('towns', area.name)} 목록에 있는 장난감을 찾지 못했습니다.` : `<span>AI가 말한 장난감 ${show.cases.length}가지를</span> <span>${choose('towns', area.name)}에서는 찾지 못했습니다</span>`}</h2></section>`}
<section class="fact"><h2>빌려 보라는 답은 ${show.fact.answers.toLocaleString('ko-KR')}개 가운데 ${show.fact.said.length}개였습니다</h2>
${answersWall(show.fact)}
<p>${longDay(show.fact.week)}, GenRank의 제품 질문 ${show.fact.of.toLocaleString('ko-KR')}개 가운데 앞의 ${show.fact.questions}개에 여섯 AI가 한 답입니다. <span class="keep"><i class="chip"></i> 노란 표가</span> 빌려 보라는 답이고, 아기침대와 골프채, 스키 장비를 물었을 때 주로 나왔습니다. <span class="keep"><i class="chip toy"></i> 초록 표는</span> 장난감을 물은 답 ${show.fact.toys.length}개인데, 빌려 보라는 말이 하나도 없었습니다.</p>
<p><a href="/ask/all/">물은 말 ${show.fact.questions}가지와 그 답 ${show.fact.said.length}개 읽어 보기</a> <span class="keep">${source(show.fact.week, 'https://www.genrank.com/ko-kr')}</span></p></section>${board(show)}
${show.cases.length ? `<h2 class="all"><span class="keep">AI가 말한 장난감 ${show.cases.length}가지 중</span> <span class="keep"><b>${mine.length}가지</b>가 ${area.name}에 있습니다</span></h2>
` : ''}${room([...mine, ...rest], show.at, area)}${mine.length ? `
<p class="lead from">불이 켜진 것은 ${libs.map(l => esc(l.name)).join(', ')} 목록에 있습니다. 누가 빌려 갔을 수 있으니 장난감을 눌러 지금 빌릴 수 있는지 확인하세요.</p>` : ''}
<p class="lead from">${old ? `선반에는 지난 답에서 가져온 장난감 ${old}가지도 있습니다. ` : show.cases.length ? `AI가 말한 이름 가운데 ${where(show)}의 목록에 있던 ${show.cases.length}가지를 선반에 놓았습니다. ` : ''}일요일마다 새 답으로 다시 찾습니다.${fresh.length ? ` 이번 주에 새로 추천된 것은 ${fresh.map(x => `<a href="${address(x, area)}">${esc(x.name)}</a>`).join(', ')}입니다.` : ''} <span class="keep">${source(show.week, 'https://www.genrank.com/ko-kr')}</span></p>
<section class="four"><h3>AI에게 물은 말</h3>${questionsOf(show)}</section>`;
  return page(site, { path, title:path === '/' ? '사기 전에 빌리기 | 장바구니를 캡처하면 빌릴 수 있는 장난감을 찾아 줍니다' : `${area.name}에서 빌릴 수 있는 AI 추천 장난감 ${mine.length}가지 | 사기 전에 빌리기`,
    desc:path === '/' ? `장바구니를 캡처해 넣으면 동네 장난감도서관에서 빌릴 수 있는 것에 노란 표를 붙여 줍니다. AI가 추천한 보드게임과 사운드북 ${show.cases.length}가지는 미리 찾아 두었습니다.` :
      `AI가 추천한 보드게임과 사운드북 가운데 ${area.name} 장난감도서관 목록에 있는 ${mine.length}가지와 빌리는 조건, 전화번호입니다.`,
    header:opening(show), footer:footer(site, show, [...show.totals, ...show.looked].filter(t => t.area === area.slug), []), body, week:show.week, question:show.asked[1].text,
    share:{ item:'AI가 추천한 장난감', ...(path === '/' ? { town:'동네 장난감도서관', count:show.cases.length } : { town:area.name, count:mine.length }), kind:'가지', cart:cartShare(show, area, mine.length) } });
}

const row = (k, v) => v ? `<div><dt>${k}</dt> <dd>${v}</dd></div>` : '';
// 쉼표로 이어진 긴 품목 이름에서 숫자와 단위가 꺾이지 않게 합니다.
const itemLine = s => esc(s).replace(/,(?=\S)/g, ',<wbr>').replace(/\d[\d,.]*(?:개|세트|권|종|가지|번|원|일|박|세|살|층|동|호)/g, '<span class="u">$&</span>');

// 「화~토 9:30~17:30」에서 문을 여는 요일을 뽑습니다. 일요일이 0입니다.
export function openDays(time = '') {
  const week = '일월화수목금토', open = new Set(time.includes('평일') ? [1, 2, 3, 4, 5] : []);
  for (const [, from, to] of time.matchAll(/([월화수목금토일])~([월화수목금토일])/g)) for (let d = week.indexOf(from); ; d = (d + 1) % 7) { open.add(d); if (week[d] === to) break; }
  for (const [, day] of time.matchAll(/([월화수목금토일])요일/g)) open.add(week.indexOf(day));
  return [...open].sort().join('');
}

function ticket(x, area, lib, places) {
  const many = places.reduce((n, p) => n + p.count, 0), few = places.length > 5 ? places.slice(0, 4) : places;
  const lines = few.map(p => p.one ? `<span class="each">${out(p.one, p.line)}</span>` : `<span>${itemLine(p.line)}</span>`).join(few[0].one ? ' ' : ', ') + (few === places ? '' : ` <span class="each">그 밖에 ${places.length-4}가지</span>`);
  const edition = places.every(p => p.how === 'edition');
  const lent = places.filter(p => p.loans !== undefined), date = places[0].date;
  const loans = lent.reduce((sum, p) => sum + p.loans, 0);
  const word = encodeURIComponent(lib.word?.[x.key] ?? places[0].line.replace(/^보드게임\((.+)\)$/, '$1').replace(/\s*[([].*$/, ''));
  const tel = lib.tel || places[0].phones[0];
  const look = places[0].find ?? (lib.live ? lib.live+word : lib.search);
  // search만 있는 곳은 이름을 넣은 주소를 만들 수 없어 찾는 쪽까지만 갑니다.
  const hint = lib.hint ?? (look === lib.search ? '누리집에서 이름을 찾으면 장난감마다 대여 상태가 나옵니다' : '');
  const call = look ? out(look, look === lib.search ? '도서관 누리집에서 찾아보기' : '지금 빌릴 수 있는지 보기', 'call') + (hint ? `<p class="hint">${hint}</p>` : '') + (tel ? `<a class="tel" href="tel:${tel}">전화 ${tel}</a>` : '') :
    tel ? `<a class="call" href="tel:${tel}">${tel}<span>전화로 남았는지 확인</span></a>` :
    out('https://map.naver.com/p/search/'+encodeURIComponent(area.name+' '+lib.name), '전화번호 찾기', 'call');
  return `<article class="ticket"><i class="hole"></i><p class="where">${area.name}</p><h2>${esc(lib.name)}</h2>
<dl>${row('목록의 이름', lines + (edition ? '<em>AI가 말한 것과 판이 다를 수 있습니다</em>' : ''))}
${row('가진 수', many > 1 ? `목록에 ${many}개` : '')}
${lent.length ? row('빌려 간 횟수', `${loans.toLocaleString('ko-KR')}번${places.length === 1 && lent[0].price ? `, 용산구가 산 값은 하나에 ${lent[0].price}` : ''}${loans ? tally(loans) : ''}`) : ''}
${row('빌리는 사람', esc(lib.who))}${row('내는 돈', esc(lib.fee))}${row(/개/.test(lib.limit) ? '한 번에' : '빌리는 동안', esc(lib.limit))}${row('여는 시간', esc(lib.time))}${row('주소', lib.addr ? out('https://map.naver.com/p/search/'+encodeURIComponent(lib.addr), lib.addr) : '')}
${row('받는 곳', lib.get ? out(lib.getAt, lib.get) : '')}${places.some(p => p.post) ? row('택배', '받을 수 있다고 목록에 적혀 있습니다') : ''}</dl>
${call}
<div class="plan" hidden data-item="${esc(x.name)}" data-open="${openDays(lib.time)}" data-days="${lib.limit?.match(/(\d+)박/)?.[1] ?? lib.limit?.match(/(?:^|, )(\d+)일$/)?.[1] ?? ''}"><label>빌리러 갈 날 <input type="date"></label><button type="button">달력에 넣기</button><button type="button">이 표 보내기</button><p role="status"></p></div>
<p class="date">${lib.rule ? `${out(lib.rule, '가입과 이용 안내')} ` : ''}${places[0].find ? `${longDay(date)}에 도서관 누리집에서 찾음` : date ? `${longDay(date)}에 나온 목록` : '기준일이 적히지 않은 목록'}</p></article>`;
}


function said(x, pre) {
  const list = [...x.said].sort((a,b) => x.primary.includes(b) - x.primary.includes(a) || nearest(pre)(a,b)), seen = new Set();
  const best = list.filter(s => !seen.has(s.ai) && seen.add(s.ai));
  const rows = l => `<ul>${l.map(s => {
    const q = x.asked.find(a => a.key === s.q);
    return `<li><b>${esc(s.ai)}</b><div>${good(x, s) ? `<q>${esc(bare(s.line))}</q>` : ''}<small>「${out(link(q.slug), q.text)}」의 답에서 ${Number.isFinite(s.rank) ? s.rank+'번째' : '언급했습니다.'}${s.own ? '' : `, 이름은 「${esc(s.name)}」`}</small></div></li>`;
  }).join('')}</ul>`;
  if (x.quoted) return `<section class="said"><h2>${esc(best[0].ai)}${closed(best[0].ai) ? '이' : '가'} 다른 곳의 랭킹을 옮겨 말했습니다</h2>
<ul>${best.map(s => `<li><b>${esc(s.ai)}</b><div><q>${esc(bare(s.line))}</q><small>「${out(link(x.asked.find(a => a.key === s.q).slug), x.asked.find(a => a.key === s.q).text)}」의 답에서 ${Number.isFinite(s.rank) ? s.rank+'번째' : '언급했습니다.'}</small></div></li>`).join('')}</ul></section>`;
  // 다른 판이나 같은 시리즈의 다른 것을 말한 AI는 추천한 수에 넣지 않았으므로 따로 적습니다.
  const same = best.filter(s => x.by.includes(s.ai)), near = best.filter(s => !x.by.includes(s.ai));
  return `<section class="said"><h2>${x.old ? `${longDay(x.week)}에 ` : ''}${same.length === 1 ? esc(same[0].ai)+(closed(same[0].ai) ? '이' : '가')+' 추천했습니다' : `AI ${same.length}곳이 추천했습니다`}</h2>
${rows(same)}${near.length ? `<h3>다른 판이나 비슷한 것을 추천한 AI ${near.length}곳</h3>${rows(near)}` : ''}</section>`;
}

// 같은 질문에 추천된 것 가운데 그 동네에 있는 것입니다. GenRank의 답이 있어야 고를 수 있습니다.
const instead = (x, area, show) => show.cases.filter(c => c !== x && c.week === x.week && !c.quoted && here(c, area) && c.qs.some(q => x.qs.includes(q)));

function toyPage(site, show, x, area, path) {
  const libs = area ? held(x, area, show.libraries) : [];
  const more = area ? instead(x, area, show) : [], pre = libs.some(([l]) => l.kid === 'pre');
  const names = [...new Set(x.qs.map(q => asks[q]))].join(', ');
  const title = area ? `${x.name} ${area.name}에서 빌리는 곳` : `${x.name} 빌려주는 지역 ${x.towns.length}곳`;
  const towns = pick('towns', '동네', [...(area ? [] : [[path, '우리 동네', true]]), ...[...areas].sort((a, b) => here(x, b) - here(x, a)).map(a => [address(x, a), a.name, a === area, here(x, a) ? '빌려주는 곳' : '목록에 없는 곳']), other]);
  const kinds = pick('kinds', '장난감', show.cases.map(c => [address(c, area), esc(c.name), c === x, area && (here(c, area) ? `${area.name}에 있는 것` : '없는 것')]));
  const missing = area ? '' : areas.filter(a => !here(x, a)).map(a => {
    const list = instead(x, a, show), whole = areas.find(b => a.slug.startsWith(b.slug+'-') && here(x, b));
    return `<div class="miss" id="${a.slug}"><p><b>${a.name} 목록에서 ${esc(x.name)}${obj(x.name)} 찾지 못했습니다.</b> ${whole ? `<a href="${address(x, whole)}">${esc(show.libraries.find(l => l.area === whole.slug).name)}에는 있습니다.</a> ` : ''}${list.length ? `같은 질문에 AI가 추천한 다른 ${list.length}가지가 ${a.name}에 있습니다.` : `<a href="/${a.slug}/">${a.name}에 있는 다른 장난감 보기</a>`}</p>${list.length ? shelf(list, a) : ''}</div>`;
  }).join('\n');
  const slips = libs.map(([l, p]) => ticket(x, area, l, p));
  const body = `<div class="one"><div class="head"><h1 style="--em:${widest(x.name+obj(x.name)+' 사기 전에', (area?.name ?? '우리 동네')+'에서 빌려요')}"><span>${choose('kinds', esc(x.name))}${obj(x.name)} 사기 전에</span> <span>${choose('towns', area?.name ?? '우리 동네')}에서 빌려요</span></h1>
<div class="choices">${kinds}${towns}</div>
${x.old ? '' : `<p class="lead">${x.asked.some(q => x.qs.includes(q.key) && q.lends.length) ? '' : '빌려 보라고 한 AI는 하나도 없었습니다. '}<span class="keep">${source(x.week, link(x.asked.find(a => a.key === x.qs[0]).slug))}</span></p>`}</div>
${niche(x, area ? card(...libs[0], libs.length, '#lend', ' near') : '', '', pre)}
${area ? `<div class="tickets" id="lend">${slips[0]}</div>` :
    `<div class="tickets"><div class="ticket list"><i class="hole"></i><h2>목록에 있는 지역 ${x.towns.length}곳</h2><ul>${x.towns.map(t => `<li><a href="/${x.key}/${t.slug}/"><b>${t.name}</b><span>${itemLine(held(x, t, show.libraries)[0][1][0].line)}${otherOnly(x, t) ? ' <em>다른 판</em>' : ''}</span></a></li>`).join('')}</ul></div></div>`}</div>
${slips.length > 1 ? `<div class="tickets more">${slips.slice(1).join('\n')}</div>` : ''}${missing}
${said(x, pre)}
${more.length ? `<section><h2>${area.name}에서 빌릴 수 있는 다른 추천</h2><p class="lead">AI에게 ${names} 장난감을 물었을 때 함께 나온 ${more.length}가지입니다.</p>${shelf(more, area)}</section>` : ''}`;
  return page(site, { path, title:title+' | 사기 전에 빌리기', desc:area ? `AI ${x.by.length}곳이 ${x.quoted ? '말한' : '추천한'} ${x.name}${top(x.name)} ${area.name} ${libs.map(([l]) => l.name).join(', ')} 목록에 있습니다. 빌리는 조건과 전화번호를 확인하세요.` :
      `AI ${x.by.length}곳이 ${x.quoted ? '말한' : '추천한'} ${x.name}${obj(x.name)} 빌려주는 장난감도서관을 동네별로 찾습니다.`,
    header:opening(show), footer:footer(site, show, [...show.totals, ...show.looked].filter(t => area ? t.area === area.slug : x.towns.some(a => a.slug === t.area)), x.asked.filter(q => x.qs.includes(q.key)), x.week), body, week:x.week, question:x.asked.find(a => a.key === x.qs[0]).text,
    share:{ item:[...x.name].length > 16 ? x.baseName : x.name, town:area?.name ?? '우리 동네', count:area ? libs.length : new Set(x.places.map(p => p.area+p.at)).size, districts:area ? 0 : x.towns.length, kind:'곳' } });
}

function howPage(site, show) {
  const games = show.names.filter(n => n.set === 'game'), sounds = show.names.filter(n => n.set === 'sound');
  const count = (l, how) => l.filter(n => n.how === how).length;
  const label = { same:'같은 이름이 목록에 있습니다', edition:'다른 판만 있습니다', '':'목록에서 찾지 못했습니다' };
  const lines = show.totals.reduce((n, t) => n + t.rows, 0);
  // 마지막 줄에 하나만 남지 않도록 한 줄에 놓을 수를 정합니다.
  const across = n => Math.ceil(n / Math.ceil(n / 13));
  const listOf = (l, h) => `<div class="wall">` + Object.keys(label).map(how => [how, l.filter(n => n.how === how)]).filter(([, g]) => g.length).map(([how, g]) =>
    `<${h} class="group"><b>${g.length}가지</b> ${label[how]}</${h}>
<ul class="names ${how || 'none'}"${how === 'same' ? ` style="--c:${across(new Set(g.map(n => n.toy)).size)}"` : ''}>${how === 'same' ? [...Map.groupBy(g, n => n.toy)].map(([toy, all]) =>
      `<li><a href="/${toy}/">${picture({ key:toy }, 'loading="lazy"')}<span>${all.map(n => `<b>${called(n, show)}</b>`).join(' ')}</span></a></li>`).join(' ') : g.map(n => `<li>${how ? `<a href="/${n.toy}/">${esc(n.name)}</a>` : `<span>${esc(n.name)}</span>`}</li>`).join(' ')}</ul>`).join('\n') + '</div>';
  const body = `<h1><span><span class="keep">AI가 말한</span> <span class="keep">보드게임 이름 ${games.length}가지,</span></span> <span><span class="keep">${count(games,'same')}가지가</span> <span class="keep">목록에 있습니다</span></span></h1>
<p class="lead">GenRank가 ${ais(new Set(show.asked.flatMap(q => q.lists.map(([ai]) => ai))).size)}에서 받은 답에서 이름을 모으고, 동네 ${areas.length-show.looked.length}곳의 장난감도서관과 공유센터가 공개한 목록 ${lines.toLocaleString('ko-KR')}줄과 하나씩 맞췄습니다. ${show.looked.map(l => `${esc(l.label)}${top(l.label)} 누리집의 ${esc(l.read)}에서 찾았습니다.`).join(' ')} <span class="keep">${show.asked.every(q => q.week === show.week) ? source(show.week, 'https://www.genrank.com/ko-kr') : out('https://www.genrank.com/ko-kr', '출처: GenRank.com')}</span></p>
${listOf(games, 'h2')}
<table><thead><tr><th>답에 나온 이름</th><th>전체</th><th>같은 이름</th><th>다른 판만</th><th>찾지 못함</th></tr></thead><tbody>
${[['보드게임', games], ['사운드북과 아기 장난감', sounds]].map(([k, l]) => `<tr><th>${k}</th><td>${l.length}</td><td><b>${count(l,'same')}</b></td><td>${count(l,'edition')}</td><td>${count(l,'')}</td></tr>`).join('')}</tbody></table>
<section class="rules"><h2>가린 기준</h2><dl>
${row('같은 이름', '빈칸, 괄호 속 설명, 「보드게임」, 권장 나이를 빼고 이름이 똑같은 것입니다. 괄호 속에 「디럭스」처럼 판의 이름이 있으면 빼지 않았습니다. 스팟 잇!과 도블처럼 영어 이름과 한국 이름만 다른 것, 디럭스와 딜럭스처럼 적는 법만 다른 것도 넣었습니다. 사운드북과 모빌은 여러 권이나 여러 모양으로 나와서 이름 앞부분이 같으면 넣었습니다.')}
${row('다른 판', '딜럭스, 주니어, 클래식처럼 판이 다르거나, 같은 시리즈의 다른 권만 있는 것입니다. 저희가 목록을 읽고 하나씩 정했습니다. 다른 판만 있는 동네의 표에는 판이 다를 수 있다고 적었습니다.')}
${row('찾지 못함', '저희가 본 목록에 없다는 뜻입니다. 목록을 공개하지 않은 동네에는 있을 수 있습니다.')}
</dl></section>
<section><h2>물은 말 ${show.asked.length}가지</h2>${questionsOf(show)}</section>
<section><h2>목록 ${show.totals.length}개와 누리집 ${show.looked.length}곳</h2><ul class="asked">${show.totals.map(t => `<li>${out(`https://www.data.go.kr/data/${t.src}/fileData.do`, areas.find(a => a.slug === t.area).name)}<small>${t.rows.toLocaleString('ko-KR')}줄, ${t.date || '기준일 없음'}</small></li>`).join('')}${show.looked.map(l => `<li>${out(l.page, l.label)}<small class="note">누리집의 ${esc(l.read)}, ${l.date}에 찾음</small></li>`).join('')}</ul></section>
<section><h2>사운드북과 아기 장난감 이름 ${sounds.length}가지</h2>${listOf(sounds, 'h3')}</section>
<section><h2>빌려 보라고 한 답 ${show.fact.said.length}개</h2><ul class="asked"><li><a href="/ask/all/">물은 말 ${show.fact.questions}가지와 함께 읽어 보기</a></li></ul></section>`;
  return page(site, { path:'/how/', title:'찾은 방법 | 사기 전에 빌리기', desc:`AI가 추천한 보드게임 이름 ${games.length}가지 가운데 ${count(games,'same')}가지가 동네 장난감도서관 목록에 같은 이름으로 있습니다. 맞춘 방법과 이름 전체를 공개합니다.`,
    header:opening(show), footer:footer(site, show, [...show.totals, ...show.looked]), body, week:show.week, question:show.asked[0].text,
    share:{ item:'AI가 말한 보드게임', town:'동네', count:`${games.length}가지 중 ${count(games,'same')}`, kind:'가지' } });
}

// 질문 하나의 쪽. AI마다 말한 이름이 널 하나에 말한 차례대로 있고, 빌릴 수 있는 이름에는 노란 이름표가 붙습니다.
function askPage(site, show, q) {
  const names = new Set(q.lists.flatMap(([, l]) => l)), have = [...names].filter(n => n.how === 'same'), path = asking(q);
  const toys = [...new Set(have.map(n => n.toy))].map(key => show.cases.find(c => c.key === key)).sort((a, b) => b.by.length - a.by.length);
  const summary = !q.answers ? '이 질문의 답을 받지 못했습니다.' :
    !names.size ? `${ais(q.answers)}의 답에서 장난감 이름을 찾지 못했습니다.` :
    `GenRank가 ${ais(q.answers)}의 답에서 뽑은 이름 ${names.size}가지를 ${where(show)}의 목록에서 찾아보니 ${have.length ? `<b class="yes">${have.length}가지가</b> 있었습니다.` : '같은 이름이 없었습니다.'}`;
  const help = [have.length && '노란 이름표를 누르면 빌려주는 동네가 나옵니다.', [...names].some(n => n.how === 'edition') && '밑줄만 있는 이름은 다른 판이 있습니다.'].filter(Boolean).join(' ');
  const body = `<h1><span>${esc(q.text)}</span></h1>
<p class="lead">${summary} <span class="keep">${source(q.week, link(q.slug))}</span></p>
${q.answers ? `<figure class="niche every"><div class="top">${toys.map(x => picture(x, '')).join('')}</div>
<ul class="by">${order({by:q.lists.map(([ai]) => ai)}).map(ai => q.lists.find(([a]) => a === ai)).map(([ai, list]) => `<li class="${block(ai)}"><b>${esc(ai)}</b> <p>${list.map(n =>
    n.how ? `<a class="${n.how}" href="/${n.toy}/">${called(n, show)}</a>` : `<span>${esc(n.name)}</span>`).join(' ') || '이름을 말하지 않았습니다.'}</p></li>`).join('\n')}</ul></figure>` : ''}
${help ? `<p class="lead">${help}</p>` : ''}
<section><h2>다른 질문</h2><ul class="asked">${show.asked.filter(o => o !== q).map(o => `<li><a href="${asking(o)}">${esc(o.text)}</a></li>`).join('')}</ul></section>`;
  return page(site, { path, title:`${q.text} | 사기 전에 빌리기`, desc:!names.size ? `「${q.text}」 ${summary}` : `「${q.text}」에 AI ${q.lists.length}곳이 말한 이름 ${names.size}가지와, 그 가운데 ${where(show)}의 목록에 있는 ${have.length}가지입니다.`,
    header:opening(show), footer:footer(site, show, [...show.totals, ...show.looked], [q], q.week), body, week:q.week, question:q.text,
    share:{ item:asksFor[q.key], town:'동네 장난감도서관', count:have.length, kind:'가지' } });
}

// 살 물건을 물은 200가지와, 그 답 가운데 빌려 보라고 한 것을 모두 적어 센 수를 누구나 다시 볼 수 있게 합니다.
function allPage(site, show) {
  const { fact } = show, yes = Map.groupBy(fact.said, s => s.slug), total = fact.answers.toLocaleString('ko-KR');
  const body = `<h1><span>빌려 보라는 답은</span> <span class="keep">${total}개 가운데 ${fact.said.length}개</span></h1>
<p class="lead">${longDay(fact.week)}, GenRank의 제품 질문 ${fact.of.toLocaleString('ko-KR')}개 가운데 앞의 ${fact.questions}개에 여섯 AI가 한 답에서 빌린다는 뜻의 말을 찾아 읽었습니다. 사기 전에 빌리거나 사는 대신 빌리는 길을 말한 답만 셌고, 정수기처럼 다달이 돈을 내는 렌털 계약은 뺐습니다. <span class="keep">${source(fact.week, 'https://www.genrank.com/ko-kr')}</span></p>
<section class="fact">${answersWall(fact)}</section>
<section class="said"><ul>${fact.said.map(s => `<li><b>${esc(s.ai)}</b><div><q>${esc(bare(s.text))}</q><small>「${out(link(s.slug), s.question)}」의 답</small></div></li>`).join('')}</ul></section>
<section><h2>물은 말 ${fact.questions}가지</h2><ul class="asked">${fact.asked.map(([slug, text]) => `<li>${out(link(slug), text)}${yes.has(slug) ? `<small><i class="chip"></i> ${yes.get(slug).length}개</small>` : ''}</li>`).join('')}</ul></section>`;
  return page(site, { path:'/ask/all/', title:`빌려 보라는 답은 ${total}개 가운데 ${fact.said.length}개 | 사기 전에 빌리기`, desc:`살 물건을 추천해 달라는 질문 ${fact.questions}가지에 여섯 AI가 한 답 ${total}개 가운데 빌려 보라고 한 ${fact.said.length}개를 모두 옮겼습니다.`,
    header:opening(show), footer:footer(site, show, show.totals, []), body, week:show.week, question:fact.asked[0][1],
    share:{ item:'AI에게 물은 물건', town:'동네', count:fact.questions, kind:'가지' } });
}

// 목록을 맞춰 보지 못한 동네입니다. 캡처에서 읽은 이름으로 물어볼 말을 만들고 전화번호를 드립니다.
function callPage(site, show, town) {
  const { run, runYear, runSrc, places:all } = show.near, every = town === whole, places = every ? all : town.places, groups = [...Map.groupBy(all, p => p.area)];
  const common = [...show.cases].filter(x => !x.old && !x.quoted).sort((a, b) => b.towns.length - a.towns.length || b.by.length - a.by.length).slice(0, 9);
  const body = `${cart(show, town)}${every ? `
<section class="phones"><h2>전화번호를 찾은 동네 ${groups.length}곳</h2><p class="lead">서울에 살면 어느 구에서나 <a href="/${areas[0].slug}/">서울장난감도서관</a>에서 빌릴 수 있습니다. 육아종합지원센터가 장난감과 책을 빌려주는 곳은 ${runYear}년에 전국 ${run}곳이었습니다.</p>
<div>${groups.map(([name, list]) => `<div><h3>${show.near.towns[name] ? `<a href="/else/${show.near.towns[name]}/">${esc(name)}</a>` : esc(name)}</h3>${phones(list)}</div>`).join('')}</div></section>` : ''}${common.length ? `
<section><h2>${common.length > 1 ? '여러 동네의 목록에 있던 AI 추천 장난감' : '다른 동네의 목록에 있던 AI 추천 장난감'}</h2><ul class="names same" style="--c:${common.length}">${common.map(x => `<li><a href="/${x.key}/">${picture(x, '')}<span><b>${esc(x.name)}</b> <small>동네 ${x.towns.length}곳에 있음</small></span></a></li>`).join('')}</ul></section>` : ''}`;
  return page(site, { path:every ? '/else/' : `/else/${town.slug}/`, title:`${town.name}에서 장난감 빌리기 | 사기 전에 빌리기`,
    desc:`장바구니를 캡처해 넣으면 ${every ? '가까운' : town.name} 장난감도서관에 전화로 물어볼 말을 만들어 드립니다. ${every ? `동네 ${groups.length}곳의 ` : ''}전화번호 ${places.length}개가 있습니다.`,
    header:opening(show), footer:footer(site, show, [...from(places), ...(every ? [{ src:runSrc, label:'전국 운영 현황', date:String(runYear)+'년' }] : [])]), body, week:show.week, question:show.asked[0].text,
    share:{ item:'장난감', town:town.name, count:places.length, districts:every ? groups.length : 0, kind:'곳' } });
}

// 써 보는 모습을 찍은 영상 한 편입니다. 영상은 그 주의 답으로 찍은 것이라 찍은 주를 따로 적습니다.
function filmPage(site, show) {
  const { week, scenes } = show.film;
  const body = `<h1><span>1분 영상으로 보기</span></h1>
<p class="lead">${longDay(week)}의 답으로 찍었습니다. 그 뒤의 화면에는 새로 추천된 장난감이 나올 수 있습니다. <span class="keep">${source(week, 'https://www.genrank.com/ko-kr')}</span></p>
<video class="film" src="/film/borrow.mp4" poster="/film/first.webp" width="1920" height="1080" controls playsinline preload="metadata"></video>
<section><h2>나오는 차례</h2><ul class="asked">${scenes.map(([at, text, to]) => `<li><a href="${esc(to)}">${esc(text)}</a><small>${esc(at)}</small></li>`).join('')}</ul></section>`;
  return page(site, { path:'/film/', title:'1분 영상으로 보기 | 사기 전에 빌리기', desc:'AI가 추천한 장난감을 동네 장난감도서관에서 찾아 대여 상태를 보고 달력에 넣을 때까지를 1분 영상으로 보여 드립니다.',
    header:opening(show), footer:footer(site, show, show.totals), body, week:show.week, question:show.asked[0].text,
    share:{ item:'AI가 추천한 장난감', town:'동네 장난감도서관', count:show.cases.length, kind:'가지' } });
}

// 없는 주소로 와도 동네를 고르면 선반으로 갑니다.
const lostPage = site => page(site, { path:'/404.html', title:'없는 화면 | 사기 전에 빌리기', desc:'동네를 고르면 빌릴 수 있는 장난감이 나옵니다.', header,
  body:`<h1>없는 화면입니다</h1><p class="lead">동네를 고르면 AI가 추천한 장난감 가운데 그곳에서 빌릴 수 있는 것이 나옵니다.</p>
<section><ul class="asked">${areas.map(a => `<li><a href="/${a.slug}/">${a.name}</a></li>`).join('')}</ul></section>`, footer:site.test ? '<footer>시험 자료</footer>' : '' });

export function toyPages(site, show, add) {
  const first = front(show.cases);
  show = { ...show, at:new Map([...first, ...show.cases.filter(x => !first.includes(x))].map((x, i) => [x, i])) };
  add('/404.html', lostPage(site));
  add('/', townPage(site, show, areas[0], '/'));
  for (const a of areas) add(`/${a.slug}/`, townPage(site, show, a, `/${a.slug}/`));
  for (const x of show.cases) {
    add(`/${x.key}/`, toyPage(site, show, x, null, `/${x.key}/`));
    for (const a of x.towns) add(`/${x.key}/${a.slug}/`, toyPage(site, show, x, a, `/${x.key}/${a.slug}/`));
  }
  for (const q of show.asked) add(asking(q), askPage(site, show, q));
  add('/ask/all/', allPage(site, show));
  add('/else/', callPage(site, show, whole));
  for (const t of callTowns(show.near)) add(`/else/${t.slug}/`, callPage(site, show, t));
  add('/how/', howPage(site, show));
  if (show.film) add('/film/', filmPage(site, show));
}
