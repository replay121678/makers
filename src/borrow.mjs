import { areas, kinds } from './loans.mjs';

export const questions = {
  case: 'budget-friendly-suitcases-ko',
  beam: 'budget-projectors-ko',
  dry: 'home-air-best-humidity',
  brazier: 'home-grills-best-charcoal-grill-2',
  grill: 'home-grills-best-gas-grill',
  drill: 'home-tools-best-cordless-drill',
  guitar: 'music-best-general-4',
  tent: 'sports-camping-best-general',
};

// 답에 남은 &quot; 같은 웹 기호를 글자로 풉니다. 두 번 싸인 것도 있어 두 번 풉니다.
const SIGNS = { quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };
const point = n => n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
export const unsign = t => t.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}));/gi, (all, d, x, name) => d ? point(Number(d)) : x ? point(parseInt(x, 16)) : SIGNS[name.toLowerCase()] ?? all);

// 굵은 글씨 표시와 목록 기호만 떼고 문장으로 나눕니다. 낱말은 건드리지 않습니다.
function sentences(text) {
  return unsign(unsign(String(text))).normalize('NFC').split(/\n+/).flatMap(line => {
    const clean = line.replace(/^\s*(?:[-*•>]|\d+[.)]|#+)\s+/, '').replace(/\*\*|__|`/g, '').trim();
    return clean.match(/[^.!?。]+(?:\.(?=\d)[^.!?。]*)*[.!?。]*["'”’)\]]*/g) || [];
  }).map(s => s.trim()).filter(Boolean);
}

const labels = [
  ['openai/gpt','챗GPT'], ['google/gemini','제미나이'], ['anthropic/claude','클로드'],
  ['serpapi/google','구글 AI 개요'], ['serpapi/naver-ai-mode','네이버 AI 모드'],
  ['serpapi/naver-ai-overview','네이버 AI 브리핑'],
];

// '빌리빈' 같은 상품명은 동사의 활용형이 아닙니다. 임대료나 상표만 언급한 문장도 뺍니다.
const action = /빌려|빌릴|빌리(?:세요|면|는|기|고|셔|시|실|자|라|거나|도록)|빌린\s*뒤/;
const rental = /(?:^|[^가-힣]|무료|유료|공구|장비|단기|장기|무상|물품)(?:대여|렌[탈털트])(?=[을를도가에와의는은로]|해|하|할|받|서|소|점|업|샵|숍|가능|추천|신청|\s|[.!,])/;
const option = /(?:대여|렌[탈털트])(?:해|하|할|받|소)|가능|추천|방법|대안|고려|활용|이용|알아|확인|문의|신청|찾아|서비스|있[어습]|좋[아습]|저렴|경제적|괜찮/;
const against = /비추천|비효율|추천안|안(?:돼|되|됩|빌|하|권)|불가|금지|못빌|권(?:장)?하지|추천(?:드리|하)지/;
const refusal = /(?:빌리|빌려|빌릴|대여|렌[탈털트]).{0,18}(?:(?:지[는도]?|진)(?:마|말|않|못)|대신|보다|보단|어렵|어려|힘들|불편|피하|피해|아닙|아니|말고|(?:수|곳|방법|서비스|계획|이유|필요)[이가은는도]?없)/;

export function borrowSentence(text) {
  return sentences(text).find(line => {
    if (/https?:|www\.|[<>]/i.test(line)) return false;
    const words = line.replace(/\s/g,'').replace(/(?:살|구매할|구입할)필요[가는도]?없/g,'');
    if (against.test(words) || refusal.test(words)) return false;
    return action.test(line) || (rental.test(line) && option.test(words));
  });
}

const compact = name => name.normalize('NFKC').toLowerCase().replace(/[^a-z가-힣0-9]/g, '');

// 모델 끝의 세부 번호까지 맞춥니다. 18V, 4인용, 13mm 같은 규격은 번호가 아닙니다.
function modelNumbers(name) {
  return Array.from(name.normalize('NFKC').toUpperCase().matchAll(
    /(?<![A-Z0-9])([A-Z]{2,}[- ]?\d{2,}(?: ?[A-Z]+)?[A-Z0-9]*(?:[.-][A-Z0-9]+)*(?: \d+LI)?)(?![A-Z0-9])/g
  ), m => m[1].replace(/[ .-]/g,'')).filter(id => !/^[A-Z]+\d+(?:V|W|AH|L|MM|CM|KG)$/.test(id));
}

// 품목명과 규격, 제조사만 남는 행은 대조하지 않습니다.
const brands = /스노우라인|샘소나이트|코베아|디[월웰윌]트|보쉬|스텐리|밀워키|계양|지라프|제라|벨락|카즈미|런웨이브|어반캠퍼|아이두젠|엘지|삼성|위닉스|LG|BOSCH|HIVE/gi;
function productName({kind, name}) {
  if (!['grill','tent','brazier'].includes(kind)) return '';
  const clean = name.replace(brands,'').replace(/[\d~.-]+인용?|[\d.]+구|[A-Za-z0-9*]+/g,'')
    .replace(/원터치|팝업|돔텐트|텐트|화로대|가스|버너|스토브|바베큐|그릴|캠핑용?|올인원|불판|거실형|터널형|대형|개인|미니|더블|큐브|코트|그늘막/g,'')
    .replace(/[[\](),]/g,' ').replace(/\s+/g,' ').trim();
  return compact(clean).length >= 3 ? clean : '';
}

export function sameProduct(item, entity) {
  const ids = modelNumbers(item.name);
  if (ids.length) {
    const other = modelNumbers(entity);
    return ids.find(id => other.includes(id));
  }
  const title = productName(item);
  if (title && compact(entity).includes(compact(title))) return title;
}

export const aiName = (id, fallback = id) => labels.find(([prefix]) => id.startsWith(prefix))?.[1] || fallback;

// 답에 붙은 「[1, 2]」 같은 각주 번호를 뺍니다.
export const bare = text => text.replace(/\s*\[\d+(?:,\s*\d+)*\]/g, '');

// 그 물건을 말한 첫 줄을 답에서 그대로 옮깁니다. 이름만 적힌 줄이면 바로 아래의 설명을 잇습니다.
export function saidAbout(text, is) {
  const lines = unsign(unsign(String(text))).normalize('NFC').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').split(/\n+/)
    .map(l => l.replace(/\*\*|__|`/g, '').replace(/^\s*(?:[-*•>|]|\d+[.)](?!\d)|#+)\s*/, '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/\s*\|\s*$/, '').replace(/\s*\|\s*/g, ' / ').trim()).filter(Boolean);
  const at = lines.findIndex(is);
  if (at < 0) return '';
  let line = lines[at];
  line = line.replace(/\s*\((?:[a-z0-9-]+\.)+[a-z]{2,}\)/gi, '');
  if (line.length < 30 && lines[at+1] && !/https?:/.test(lines[at+1])) line += ' ' + lines[at+1];
  if (/https?:|[<>]/.test(line)) return '';
  if (line.length <= 110) return line;
  const cut = line.slice(0, 110), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('요.'), cut.lastIndexOf('다.'));
  return end > 40 ? cut.slice(0, end + (cut[end] === '.' ? 1 : 2)) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

function summary(result, week) {
  const names = new Map((result.models ?? []).map(m => [m.model_id, m.name]));
  const replies = new Map(), borrow = [], first = [];
  for (const r of result.responses) {
    const id = r?.model_id;
    if (typeof id !== 'string' || !id.trim() || r.status !== 'ok' || replies.has(id) ||
        typeof r.response_text !== 'string' || !r.response_text.trim()) continue;
    const ai = aiName(id, names.get(id));
    const products = (r.entities ?? []).filter(e => typeof e?.name === 'string' && e.name.trim() && !/^(brand|company|organization)$/.test(e.type));
    const top = products.find(e => e.rank === 1);
    if (top) first.push({ai, name:top.name.trim()});
    const line = borrowSentence(r.response_text);
    if (line) borrow.push({ai, line});
    replies.set(id, {ai, names:products.map(e => e.name)});
  }
  return { week, slug:result.question.slug, q:result.question.text, answers:replies.size,
    first, borrow, products:[...replies.values()] };
}

// 교체된 질문도 처음 물은 물건에 묶고, 출처는 실제로 답이 온 질문으로 연결합니다.
export function borrowQuestions(rows, week) {
  const chosen = new Map();
  for (const result of rows) {
    const { question, responses } = result;
    if (!question?.slug || !question.text?.trim() || result.retry || (result.week_start && result.week_start !== week)) continue;
    const kind = Object.keys(questions).find(k => questions[k] === (result.requested_slug ?? question.slug));
    if (!kind || !Array.isArray(responses)) continue;
    const answer = summary(result, week);
    if (answer.answers) chosen.set(kind, answer);
  }
  return chosen;
}

export function borrowCases(chosen, loans) {
  const cases = [];
  for (const [kind, name] of Object.entries(kinds)) {
    if (!chosen.has(kind)) continue;
    const { products, ...question } = chosen.get(kind);
    const places = [], same = new Map();
    for (const place of loans) {
      const items = place.items.filter(i => i.kind === kind);
      if (!items.length) continue;
      const own = new Set();
      for (const item of items) for (const {ai, names} of products) for (const product of names) {
        const match = sameProduct(item, product);
        if (!match) continue;
        const key = compact(match);
        if (!same.has(key)) same.set(key, {name:match, by:new Set()});
        const found = same.get(key);
        found.by.add(ai);
        own.add(found);
      }
      places.push({...place, items, own:[...own]});
    }
    // 동네 차례를 유지하고, 한 동네 안에서 이름이 겹치는 곳과 연락처가 있는 곳을 먼저 둡니다.
    const order = areas.map(([src]) => src);
    places.sort((a,b) => order.indexOf(a.src) - order.indexOf(b.src) ||
      b.own.length - a.own.length ||
      Number(!!b.phones.length) - Number(!!a.phones.length));
    const districts = areas.filter(([src]) => places.some(p => p.src === src));
    if (places.length) cases.push({kind, name, ...question, firstAI:products[0]?.ai, places, districts, same:[...same.values()]});
  }
  return cases;
}
