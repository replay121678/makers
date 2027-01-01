import { page, esc, out, source } from './html.mjs';
import { closed } from './ko.mjs';

const pathOf = (kind, area) => '/' + kind + '/' + (area ? area + '/' : '');

// 1152×864 원본에서 술이 풀리기 직전의 중심, 표 쪽으로 뻗는 각도(왼쪽에서 아래로 °),
// 지름, 밝은 실과 그늘진 실, 그림자 농도, 풀린 술의 중심과 바탕색.
const cords = {
  drill:   [256,575, 39, 7.5, '#fffaee','#b6a28d',.42, 244,585,'#edf2ee'],
  tent:    [273,710,  8, 2.8, '#e2dfd3','#a2a193',.18, 251,714,'#e8ede9'],
  brazier: [280,694, 26, 5.1, '#e1d5c3','#a99986',.26, 263,700,'#e8ede9'],
  grill:   [214,668,  6, 5.4, '#e1d1b6','#af9c82',.24, 194,672,'#e9eeea'],
  case:    [468,420, 75, 4.4, '#efeddd','#a6a08e',.32, 464,434,'#425850'],
  beam:    [208,660, -2, 5.7, '#c3b8a7','#928675',.23, 191,661,'#cfd2ca'],
  guitar:  [443,637, 57, 5.2, '#d7cfbe','#a09b88',.33, 433,651,'#e9eeea'],
  dry:     [254,768, 10, 5.3, '#eee4d4','#c7b9a6',.14, 236,771,'#e1e5df'],
};

function picture(x) {
  const [a,b,angle,w,light,dark,shadow,tx,ty,ground] = cords[x.kind];
  const radius = Math.hypot(a-tx,b-ty);
  // 한 경로를 겹쳐 꼬인 실의 비스듬한 결, 윗면의 빛과 아래쪽 그림자를 냅니다.
  const thread = (color, width, offset, attrs = '') => {
    const shift = (offset*w).toFixed(2);
    return `<use href="#cord" stroke="${color}" stroke-width="${(width*w).toFixed(2)}" x="${shift}" y="${shift}" ${attrs}/>`;
  };
  const twist = `stroke-dasharray="${w*.4} ${w*.6}" stroke-linecap="butt" opacity=".6"`;
  return `<figure class="${x.kind}"><span class="photo"><img src="/img/${x.kind}.webp" width="1152" height="864" alt="" fetchpriority="high">
<svg viewBox="0 0 1152 864" aria-hidden="true"><radialGradient id="ground"><stop offset=".55" stop-color="${ground}"/><stop offset="1" stop-color="${ground}" stop-opacity="0"/></radialGradient>
<circle cx="${tx}" cy="${ty}" r="${radius}" fill="url(#ground)"/></svg></span>
<svg viewBox="0 0 1152 864" fill="none" stroke-linecap="round" aria-hidden="true">
<defs><path id="cord" data-end="${a} ${b} ${angle}"/>
<radialGradient id="fade" gradientUnits="userSpaceOnUse" cx="${a}" cy="${b}" r="${radius*.6}">
<stop stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="white"/></radialGradient>
<mask id="join"><rect x="-100%" y="-100%" width="300%" height="300%" fill="url(#fade)"/></mask>
<filter id="shade" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${w*.38}"/></filter></defs>
<g mask="url(#join)">
${thread('#312b20',1,.55,`opacity="${shadow}" filter="url(#shade)"`)}
${thread(dark,1,0)}${thread(light,.76,-.1,'opacity=".65"')}
${thread(light,.38,-.25,twist)}${thread(light,.36,.04,twist+' stroke-dashoffset="'+w*.24+'"')}
</g></svg></figure>`;
}

const areaName = area => area?.[2] || '우리 동네';

function itemArea(c, area) {
  return c.districts.find(([,slug]) => slug === area?.[1])?.[1];
}

function shelf(cases, x, area) {
  const links = cases.filter(c => c !== x).map(c => {
    const slug = itemArea(c,area);
    const places = slug ? c.places.filter(p => p.slug === slug) : c.places;
    return `<a href="${pathOf(c.kind,slug)}"><img src="/img/${c.kind}-small.webp" alt="" width="192" height="144" fetchpriority="low">
<b>${c.name}</b> <span>${places.length}곳</span></a>`;
  });
  return links.length ? `<nav id="shelf" aria-label="다른 물건">${links.join('')}</nav>` : '';
}

function heading(cases, x, area) {
  const link = (path, key, text, current) =>
    `<a href="${path}" data-key="${key}"${current ? ' aria-current="true"' : ''}>${text}</a>`;
  const items = cases.map(c => link(pathOf(c.kind,itemArea(c,area)), c.kind, c.name, c === x));
  const towns = [[null, '', '우리 동네'], ...x.districts].map(([,slug,name]) =>
    link(pathOf(x.kind,slug), slug, name, slug === (area?.[1] || '')));
  return `<h1><span><a href="#kinds">${x.name}</a>${closed(x.name) ? '을' : '를'} 사기 전에</span>
<span><a href="#areas">${areaName(area)}</a>에서 빌려요</span></h1>
<div id="choices"><nav id="kinds" aria-label="물건">${items.join('')}</nav>
<nav id="areas" aria-label="동네">${towns.join('')}</nav></div>`;
}

function fee(items) {
  const prices = [...new Set(items.map(i => i.fee))];
  if (prices.length === 1) return prices[0];
  if (prices.some(p => !/^(?:무료|[\d,]+원)$/.test(p))) return '';
  const sorted = prices.sort((a,b) => (parseInt(a.replaceAll(',',''),10)||0) - (parseInt(b.replaceAll(',',''),10)||0));
  return sorted[0] + '~' + sorted.at(-1);
}

function itemName(name) {
  // 낱말 하나와 짧은 규격은 붙여 두고, 복합 이름도 괄호 안에서는 끊지 않습니다.
  // 빈칸 없는 조각은 span으로 묶습니다. 맨 글자로 두면 웹킷이 줄을 바꿀 때 그 낱말을 두 번 그립니다.
  if (!/\s|[)\]]./.test(name)) return esc(name);
  return name.replace(/\s+([)\]])/g, "$1").replace(/([(\[])\s+/g, "$1").split(/(\([^)]*\)|\[[^\]]*\])/)
    .map((part,i) => i%2 || part && !/\s/.test(part) ? `<span>${esc(part)}</span>` : esc(part)).filter(Boolean).join('<wbr>');
}

function ticket(p, index) {
  const row = (k,v) => v ? `<div><dt>${k}</dt> <dd>${esc(v)}</dd></div>` : '';
  const price = fee(p.items);
  const various = p.items.some(i => i.fee !== price);
  const names = p.items.map((i,n) => {
    const comma = !various && n < p.items.length-1 ? ',' : '';
    const cost = various && i.fee ? ' <b>'+esc(i.fee)+'</b>' : '';
    return `<span>${itemName(i.name)}${cost}${comma}</span>`;
  });
  const call = p.phones.length ? p.phones.map(tel =>
    `<a class="call" href="tel:${tel}">${tel}<span>전화로 남았는지 확인</span></a>`).join('') :
    out('https://map.naver.com/p/search/' + encodeURIComponent(p.area + ' ' + p.name), '전화번호 찾기', 'call');
  const own = p.own.map(m => `<li><b>${esc(m.name)}</b><span>${esc([...m.by].join(', '))} 추천</span></li>`);
  return `<article id="place-${index}" tabindex="-1"><div class="ticket">
<i class="hole"></i><p class="where">${p.area}</p><h2>${esc(p.name)}</h2>
${price ? `<p class="fee">${esc(price)}</p>` : ''}
<dl><div><dt>물건</dt><dd>${names.join(various ? '<br>' : ' ')}</dd></div>
${row('빌리는 기간',[p.term,p.limit].filter(Boolean).join(' · '))}${row('여는 시간',p.time)}
${row('자격',p.who)}${row('빌리는 방법',p.how)}${row('주소',p.addr)}
</dl>${call}${p.date ? `<p class="date">${esc(p.date)} 자료</p>` : ''}</div>
${own.length ? `<section class="match"><h2>AI가 추천한 제품이<br>대여 목록에 있습니다</h2><ul>${own.join('')}</ul></section>` : ''}
</article>`;
}

function more(places, x, area, locate) {
  const list = places.map((p,i) => {
    const point = p.lat != null ? ` data-lat="${p.lat}" data-lon="${p.lon}"` : '';
    return `<li${point}><a href="#place-${i}"><b>${esc(p.name)}</b><span>${esc(area ? p.items[0].name : p.area)}</span><i>${esc(fee(p.items))}</i></a></li>`;
  });
  const title = area ? area[2]+'에서' : x.name+(closed(x.name) ? '을' : '를');
  return `<section id="more"><h2>${title} 빌려주는 ${places.length}곳</h2>${locate}
<ul class="${area ? 'local' : 'all'}">${list.join('\n')}</ul></section>`;
}

function advice(x) {
  const n = x.borrow.length;
  const one = x.firstAI;
  const title = x.answers === 1 ? (n ? `${esc(one)}${closed(one) ? '이' : '가'} 빌리는 길을 알려 줬습니다.` : `${esc(one)}의 답에는 빌리라는 말이 없었습니다.`) :
    !n ? `AI ${x.answers}개 모두<br>빌리라는 말은 없었습니다` :
    `AI ${x.answers}개 중 ${n === 1 ? esc(x.borrow[0].ai)+'만' : n+'개가'} <br>빌리는 길을 알려 줬습니다`;
  return `<section id="ai"><h2>${title}</h2>
${x.borrow.map(b => `<blockquote>${esc(b.line)}<cite>${esc(b.ai)}의 답</cite></blockquote>`).join('')}</section>`;
}

function render(site, cases, x, area, path) {
  const places = area ? x.places.filter(p => p.slug === area[1]) : x.places;
  const main = path === '/tools/';
  const title = main ? '공구와 캠핑 용품 | 사기 전에 빌리기' : `${area ? area[2]+' ' : ''}${x.name} 빌리는 곳 | 사기 전에 빌리기`;
  const desc = main ? 'AI가 사라고 한 물건을 우리 동네에서 빌려주는 곳과 요금, 전화번호를 찾습니다.' :
    `${area ? area[2]+' ' : ''}${x.name} 대여처 ${places.length}곳의 요금, 자격, 전화번호와 AI가 추천한 제품. 지금 남아 있는지는 전화로 확인하세요.`;
  const question = `https://www.genrank.com/ko-kr/q/${encodeURIComponent(x.slug)}`;
  const sources = (area ? [area] : x.districts).map(([src,,name]) =>
    out(`https://www.data.go.kr/data/${src}/fileData.do`, name) +
    (places.some(p => p.src === src && p.date) ? '' : '(기준일 없음)'));
  const header = '<header><a href="/">사기 전에 빌리기</a><a href="/">장난감</a></header>';
  const footer = `<footer id="src"><p>지금 남아 있는지는 전화로 확인하세요. 물건 그림은 빌려주는 제품과 다릅니다. AI로 제작된 콘텐츠입니다.</p>
<div>${source(x.week,question)}${site.test ? ' · 시험 자료' : ''}</div>
<div>공공데이터포털 ${sources.join(' ')}</div></footer>`;
  const locate = places.some(p => p.lat != null) && places.length > 1 ?
    '<div class="near"><button hidden type="button" id="nearest">내 위치에서 가까운 차례</button><span role="status"></span></div>' : '';
  const body = `<div class="stage">${picture(x)}${heading(cases,x,area)}
<div id="slip" aria-live="polite">${ticket(places[0],0)}</div>${places.length > 1 ? `<a id="all" href="#more">${places.length}곳 모두 보기</a>` : ''}</div>
${shelf(cases,x,area)}
<div class="two">${places.length > 1 ? more(places,x,area,locate) : ''}<div><div id="own"></div>${advice(x)}</div></div>
<section id="said">${x.first.length ? '<h2>AI가 1위로 추천한 제품</h2>' : '<h2>첫 번째로 추천한 제품을 확인하지 못했습니다.</h2>'}<p class="q">물은 말: ${out(question,x.q)}</p>
${x.first.length ? `<ul>${x.first.map(f => `<li><b>${esc(f.ai)}</b><span>${esc(f.name)}</span></li>`).join('')}</ul>` : ''}</section>
<div id="others">${places.map((p,i) => i ? ticket(p,i) : '').join('\n')}</div>`;
  const share = {item:x.name, town:areaName(area), count:places.length, districts:main ? x.districts.length : 0};
  return page(site, {path, title, desc, header, footer, body, week:x.week, question:x.q, share, skin:'borrow'});
}

export function borrowPages(site, cases, add) {
  if (!cases.length) return;
  add('/tools/',render(site,cases,cases[0],null,'/tools/'));
  for (const x of cases) for (const area of [null, ...x.districts]) {
    const path = pathOf(x.kind,area?.[1]);
    add(path,render(site,cases,x,area,path));
  }
}
