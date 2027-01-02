import { longDay, closed } from './ko.mjs';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const out = (url, text, cls = '') => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const credit = week => `${longDay(week)} 측정, 출처: GenRank.com`;
export const source = (week, url) => out(url, credit(week), 'source');

export function page(site, {path, title, desc, header, body, footer, week, question, share, skin = 'toy'}) {
  const url = site.url + path;
  const image = week && site.url + '/og/' + (path.slice(1,-1) || 'home') + '.png';
  let alt;
  if (week) {
    const {item, town, count, districts, kind, cart} = share, by = {week, image, credit:credit(week)+(site.test?' · 시험 자료':'')};
    const empty = kind === '가지' && (count === 0 || String(count).endsWith(' 중 0'));
    const suffix = (closed(item) ? '을' : '를') + (empty ? '' : ' 사기 전에');
    const action = empty ? ' 목록에서 찾지 못했습니다' : '에서 빌려요';
    const total = kind === '가지' ? count+'가지' : (districts ? districts+'개 동네 · ' : '대여처 ') + count+'곳';
    const things = cart?.tags.map(t => t.item).join(', '), place = path === '/' ? '우리 동네' : town;
    alt = cart ? `${things}${closed(things) ? '을' : '를'} 사기 전에, ${place}에서 빌려요. ${cart.low.join(cart.low[0].startsWith('새로') ? ', ' : ' ')}` : `${item}${suffix}${empty ? '' : ','} ${town}${action}. ${total}`;
    site.cards?.set(path, cart ? {...by, cart, place} : {...by, item, suffix, town, action, total});
  }
  const meta = { '@context':'https://schema.org', '@type':'CollectionPage', name:title,
    description:desc, url, dateModified:week, image, about:{'@type':'Question',name:question} };
  return `<!-- teum: no, 사기 전에 빌리기 -->
<!doctype html><html lang="ko"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${esc(site.csp)}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#274635">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/${skin}.css?${site.version}">
${week ? `<meta property="og:type" content="website"><meta property="og:site_name" content="사기 전에 빌리기"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(meta).replaceAll('<','\\u003c')}</script>
<script type="module" src="/js/${skin}.js?${site.version}"></script>${body.includes('class="cart"') ? `
<script type="module" src="/js/cart.js?${site.version}"></script>` : ''}` : ''}
</head>
<body class="${skin}">
${header}
<main>${body}</main>
${footer}
</body></html>`;
}
