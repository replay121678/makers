// AI가 추천한 장난감이 동네 장난감도서관의 보유 목록에 있는지 맞춥니다.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvRows, phoneNumbers, won } from './loans.mjs';
import { aiName, saidAbout } from './borrow.mjs';
import { edition, plain, whole } from '../site/match.js';
export { plain };

export const toyQuestions = {
  school: 'baby-boardgames-best-general',
  five: 'baby-boardgames-best-toddler-boardgames-2',
  family: 'board-games-families-kids-ko',
  sound: 'baby-toys-best-sensory-toys-2',
};

// 묶는 말. ai는 답에 나온 이름, list는 목록에 적힌 이름에서 찾습니다. 같은 이름인지는 sameName이 따로 정합니다.
// other는 목록을 직접 읽고 「판이나 표기가 다른 같은 제품」으로 정한 목록의 이름입니다. 여기 없고 이름도 다르면 쓰지 않습니다.
// key, 이름, 답의 이름, 목록의 이름, 다른 판
const table = [
  ['halli', '할리갈리', /^할리갈리(딜럭스|디럭스|익스트림)?$/, /^할리갈리(딜럭스|디럭스|익스트림)?$/, ['할리갈리 익스트림','할리갈리 디럭스']],
  ['hallicups', '할리갈리 컵스', /할리갈리컵스|hallig?allicups|스피디컵스/, /할리갈리컵스/, ['할리갈리컵스 딜럭스', '할리갈리컵스딜럭스']],
  ['hallijr', '할리갈리 주니어', /^할리갈리주니어$/, /할리갈리주니어/],
  ['dobble', '도블', /스팟잇|^도블|^dobble|^spotit$/, /^도블/],
  ['jenga', '젠가', /^젠가$/, /^젠가$/, ['나무 젠가', '원목젠가', '원통 젠가', '우든컬러풀쌓기/우든컬러풀젠가', '다람쥐 젠가 보드게임', '칼라블럭(젠가)', '원목컬러도미노 젠가놀이세트']],
  ['monkey', '텀블링 몽키', /텀블링몽키/, /텀블링몽키/, ['텀블링몽키즈']],
  ['louie', '루핑루이', /루핑루이/, /루핑루이/],
  ['shark', '상어 아일랜드', /상어아일랜드/, /상어아일랜드/],
  ['penguin', '펭귄 얼음 깨기', /펭귄얼음깨기/, /^펭귄얼음깨기/],
  ['davinci', '다빈치 코드', /다빈치코드/, /다[빈비]치코드/],
  ['skewer', '꼬치의 달인', /꼬치의달인/, /꼬치의달인/],
  ['chicken', '치킨차차', /치킨차차/, /치킨차차/, ['치킨차차 딜럭스']],
  ['zingo', '징고', /zingo|^징고/, /징고/],
  ['roach', '라쿠카라차', /라쿠카라차/, /라쿠카라차/],
  ['rummi', '루미큐브', /[루류]미큐브/, /루미큐브/, ['루미큐브 마이 퍼스트', '라벤스 루미큐브', '루미큐브 더블 엑스엘']],
  ['rush', '러시아워 주니어', /러시아워/, /러시아워/, ['러시아워']],
  ['bomb', '폭탄 돌리기', /폭탄돌리기/, /폭탄돌리기/, ['폭탄돌리기 : 끝말잇기']],
  ['smurf', '스머프 사다리 게임', /스머프사다리/, /스머프사다리/],
  ['burger', '햄버거 타이쿤', /햄버거타이쿤/, /햄버거타이쿤/],
  ['splendor', '스플렌더', /^스플렌더/, /스플렌더/],
  ['catan', '카탄', /^카탄|^catan/, /카탄/],
  ['dalmuti', '달무티', /달무티/, /달무티/],
  ['honeybee', '픽미업 허니비', /픽미업허니비/, /픽미업허니비/],
  ['marble', '부루마블', /^부루마블(클래식)?$/, /부루마블/],
  ['sibling', '흔한남매 방탈출', /흔한남매방탈출/, /흔한남매방탈출/],
  ['coings', '코잉스', /코잉스/, /코잉스/],
  ['bunny', '퍼니 버니', /퍼니버니/, /퍼니[버바]니/],
  ['dingding', '딩딩링', /^딩딩링(스피드(고리끼우기|반지))?$/, /딩딩링/, ['보드게임 딩딩링 스피드 고리끼우기']],
  ['modoo', '모두의 마블', /모두의마블/, /모두의마블/],
  ['tulip', '튤립 사운드북', /튤립|아기동요세상|코랄이|하늘이|오감놀이|동물놀이동요|아기똑똑동요|예쁜아기동요|아기사랑동요/, /튤립사운드북/],
  ['pinkfong', '핑크퐁 사운드북', /핑크퐁사운드북|핑크퐁아기상어인기동요|^(핑크퐁)?상어가족(사운드북)?$|베베핀.*사운드북|^(자동차|동물|인기율동)동요$/, /핑크퐁사운드북/],
  ['usborne', '어스본 사운드북', /^어스본|시끌벅적정글|우리아기오감발달/, /^(시끌벅적정글|동물농장|행복한숲속|우리집반려동물|꼬마발레리나댄싱|동물오케스트라의베토벤)사운드북/],
  ['rabbit', '블루래빗 사운드북', /^블루래빗사운드북/, /블루래빗.*사운드북/, ['블루래빗 초점 사운드북']],
  ['touch', '터치터치 사운드북', /터치터치사운드북|^훈민출판사터치터치$/, /^터치터치사운드북/],
  ['puppy', '멍멍 강아지와 친구들', /멍멍강아지와친구들/, /멍멍강아지와친구들/],
  ['leap', '립프로그 100 워드북', /^(립프로그)?100워드북/, /립프로그100|^100워드북/, ['립프로그 100 워드북 동물', '100 워드북', '100 워드북(한영버전)', '100 워드북 식사시간', '100 워드북 단어', '100 워드북 동물', '100 워드북 장소', '100워드북-단어', '100워드북-장소', '100워드북 - 탈것']],
  ['english', '영어 동요 백화점', /영어동요백화점/, /영어동요백화점/],
  ['table', '코니스 에듀테이블', /코니스에듀테이블/, /코니스에듀테이블/, ['(NEW)코니스 에듀 테이블 워커', '코니스 에듀테이블 워커']],
  ['mobile', '타이니 러브 모빌', /타이니러브.*모빌(?!홀더)/, /타이니러브.*모빌/],
  ['blokus', '블로커스', /^블로커스|^blokus/, /^블로커스/],
  ['uno', '우노', /^우노(카드게임)?$/, /^우노(카드(게임)?)?$/],
  ['whale', '고래야 놀자 사운드북', /고래야놀자/, /고래야놀자/],
  ['teeth', '치카치카 사운드북', /^치카치카$|치카치카.*사운드북|사운드북.*치카치카/, /치카치카.*사운드북|이닦기습관사운드북/],
];
// 선반에 놓을 때의 크기입니다. 가장 큰 놀이터 모양이 1이고, 카드와 컵은 작습니다.
const size = { halli:.74, hallicups:.74, hallijr:.66, dobble:.72, jenga:.86, monkey:.98, louie:.96, shark:.84, penguin:.88, davinci:.8, skewer:.84, chicken:.84, zingo:.78, roach:.9,
  rummi:.92, rush:.82, bomb:.68, smurf:.92, burger:.78, splendor:.74, catan:.86, dalmuti:.86, honeybee:.84, marble:.94, sibling:.98, coings:.82, bunny:.94, dingding:.78, modoo:.96,
  tulip:.78, pinkfong:.88, usborne:.86, rabbit:.94, touch:.96, leap:.88, puppy:.76, english:1, table:.98, mobile:1, blokus:.84, uno:.76, whale:.64, teeth:.84 };
export const toys = table.map(([key, name, ai, list, other = []]) => ({ key, name, ai, list, other, size:size[key] }));

// 말만 다르고 같은 물건인 이름입니다. 스팟 잇!은 도블의 영어 이름이고, 노란 튤립과 주황 튤립은 목록에 색으로 적혀 있습니다.
const called = {
  dobble:['스팟잇','spotit','dobble'], catan:['catan'], rummi:['류미큐브'], zingo:['zingo'], hallicups:['halligallicups', '스피디컵스halligallicups', '스피디컵스'],
  coings:['행복한바오밥코잉스'], touch:['훈민출판사터치터치'],
  tulip:['스마트베어튤립사운드북', '아기동요세상', '오감놀이동요', '오감놀이', '아기똑똑동요'],
  pinkfong:['상어가족', '자동차동요', '동물동요', '인기율동동요'],
  usborne:['어스본코리아사운드북시리즈', '어스본동물농장사운드북', '시끌벅적정글사운드북'],
  blokus:['blokus'], uno:['우노카드게임'], teeth:['치카치카'],
};
// 목록이 표기를 다르게 적은 같은 물건입니다. 퍼니바니는 토끼 16개와 카드 24장이라는 구성까지 보고 정했습니다.
const listed = { davinci:['보드게임(다비치코드)'], bunny:['코리아보드게임즈 퍼니바니'] };

const makers = { table:'코니스', mobile:'타이니러브' };

// 여러 권이나 여러 모양으로 나오는 것은 이름 뒤에 붙은 제목이 달라도 같은 이름으로 봅니다.
const series = { tulip:/^튤립사운드북/, pinkfong:/^핑크퐁사운드북/, mobile:/타이니러브.*모빌/, usborne:/./, touch:/./ };

export const areas = [
  ['seoul', '서울시'], ['seoul-gwanak', '서울 관악구'], ['seoul-yongsan', '서울 용산구'], ['seoul-seongbuk', '서울 성북구'],
  ['seoul-guro', '서울 구로구'], ['daegu-dong', '대구 동구'], ['gwangju-seo', '광주 서구'],
  ['iksan', '익산시'], ['muan', '무안군'], ['jinan', '진안군'], ['haenam', '해남군'], ['uljin', '울진군'],
].map(([slug, name]) => ({ slug, name }));

// 상품 제목이나 답에서 그 장난감을 알아보는 꼴입니다. 빈칸과 기호를 뺀 글에서 찾고, 겹치면 긴 쪽을 씁니다.
const inTitles = {
  // 「튤」은 그림에서 「툴」이나 「틀」로, 「퐁」은 「풍」으로 읽히기도 합니다. 우노는 남성 화장품의 이름이기도 합니다.
  tulip:['[튤툴틀]립.{0,3}사운드북'], dobble:['도블','스팟잇','spotit'], rummi:['[루류]미큐브'], davinci:['다[빈비]치코드'], rush:['러시아워주니어'], hallicups:['할리갈리컵스','스피디컵스'], modoo:['모두의마블'], marble:['부루마블'],
  table:['코니스.{0,4}에듀테이블'], mobile:['타이니러브.{0,16}모빌(?!홀더)'], pinkfong:['핑크[퐁풍].{0,16}사운드북'], usborne:['어스본.{0,16}사운드북'], rabbit:['블루래빗.{0,16}사운드북'],
  touch:['터치터치.{0,8}사운드북'], leap:['(?:립프로그|leapfrog).{0,8}100.{0,3}(?:워드북|단어|words)'], uno:['우노(?!폼|올인원|로션|스킨|포마드|왁스|헤어)','uno(?=카드|보드|게임)'], dingding:['딩딩링'], sibling:['흔한남매방탈출'],
};
export const seek = toys.flatMap(t => (inTitles[t.key] ?? [plain(t.name)]).map(source => [t.key, source, 'same'])).concat([['rush','러시아워','edition']]);

// 목록마다 이름이 든 칸과 자료 번호가 다릅니다. at은 같은 지역의 지점을 가르는 열쇠입니다.
// gone은 2027년 1월 1일에 그 도서관의 누리집에서 찾아보니 이미 없는 것입니다. 찾는 화면이 있는 관악구, 성북구, 광주 서구, 익산시만 이렇게 볼 수 있었습니다.
const lists = [
  { src:3075788, area:'seoul-gwanak', name:'장난감명', date:'2026-12-02' },
  { src:3077909, area:'seoul-yongsan', name:'상품명', date:'2026-09-16', maker:'제조사' },
  // 앞 목록보다 아홉 달 먼저 나온 같은 곳의 목록입니다. 빌려 간 횟수와 산 값만 여기서 가져옵니다.
  { src:15138611, area:'seoul-yongsan', name:'상품명', maker:'제작사', date:'2025-12-23', loans:'대여횟수', price:'장난감구매원가', extra:true },
  { src:15044150, area:'seoul-seongbuk', name:'장난감명', date:'2026-02-24', maker:'제조사', gone:/^우리 집 반려동물|^행복한 숲속|^에듀테이블$/ },
  { src:15038516, area:'seoul-guro', name:'서명', date:'2025-07-09', maker:'저자', at:'분관', keep:r => r.서지유형 === '장난감' },
  { src:15127665, area:'daegu-dong', name:'도서명_장난감이름', date:'2025-11-10', at:'보유지점', keep:r => r.장난감및도서구분 !== 'book' },
  { src:15134778, area:'gwangju-seo', name:'물품명', date:'2026-09-01', at:'공유센터명', dir:'..' },
  { src:15149714, area:'iksan', name:'장난감품목명', date:'2025-09-17', at:'구분', maker:'제조사',
    gone:/^원통 젠가|^타이니러브 스위트 아일랜드|^뉴타이니러브 (네이쳐팔스|매지컬나이트)/ },
  { src:15162604, area:'muan', name:'물품이름', date:'2026-08-31', keep:r => r.자료구분 === '현재물품', post:'택배대여가능여부' },
  { src:15067430, area:'jinan', name:'상품명', date:'2026-11-19', maker:'제조사' },
  { src:15099787, area:'haenam', name:'장난감명', date:'2025-11-18' },
  { src:15130117, area:'uljin', name:'장난감명', date:'2024-07-18', at:'도서관명', count:'보유수량' },
];

const editions = new Map(toys.map(t => [t.key, new Set(t.other.map(whole))]));

// 답에 나온 이름이 그 물건인지, 「주니어」나 「클래식」이 붙은 다른 판인지 가릅니다.
export const ownName = (toy, name) => {
  const n = plain(name);
  return n === plain(toy.name) || !!called[toy.key]?.includes(n);
};

export function sameName(toy, name, n = plain(name), full = whole(name)) {
  if (editions.get(toy.key)?.has(full)) return 'edition';
  // 「모빌 홀더」는 모빌을 거는 대만 따로 적은 것입니다. 「모빌+홀더」에는 모빌도 들어 있습니다.
  if (!toy.list.test(n) || toy.key === 'mobile' && /모빌\s*홀더/.test(name.split(':')[0])) return '';
  const own = plain(toy.name), is = o => o.replace(/\s/g, '') === name.replace(/\s/g, '');
  if (n === own || n === own+'게임' || series[toy.key]?.test(n) || listed[toy.key]?.some(is)) return 'same';
  return '';
}

// 물건 하나에 목록 한 줄이 여럿일 수 있어, 지점과 이름마다 한 번씩만 두고 수를 더합니다.
export async function readToyLists(dir = fileURLToPath(new URL('../loans/toys/', import.meta.url))) {
  const found = new Map(toys.map(t => [t.key, []])), left = [], more = new Map();
  // 「사운드북」이나 「병원놀이」처럼 흔한 말만 적힌 줄은 어느 물건인지 알 수 없어 넣지 않습니다.
  const common = new Set(JSON.parse(await readFile(join(dir, '../common.json'), 'utf8'))), known = seek.map(([, source]) => new RegExp('^(?:'+source+')'));
  const totals = [];
  for (const list of lists) {
    const rows = csvRows(await readFile(join(dir, list.dir ?? '', list.src+'.csv'), 'utf8')).filter(r => r[list.name] && (!list.keep || list.keep(r)));
    if (!rows.length) throw Error(list.src+' 목록이 비었거나 칸 이름이 바뀌었습니다');
    totals.push({ ...list, rows:rows.length });
    for (const r of rows) {
      const line = r[list.name].replace(/\/$/, '').trim();
      if (list.gone?.test(line)) continue;
      const normalized = plain(line), full = whole(line);
      // 선반에 없는 장난감도 캡처에서 찾을 수 있게, 목록의 이름마다 어느 곳에 있는지 적어 둡니다. 끝의 번호는 같은 물건을 여럿 둔 것입니다.
      const any = normalized.replace(/(?<=[가-힣a-z])\d{1,2}$/, '');
      if (!list.extra && any.length > 3 && any.length < 25 && !common.has(any) && !known.some(k => k.test(any)))
        more.set(any, (more.get(any) ?? new Set()).add(list.area+'|'+(list.at ? r[list.at] : '')));
      for (const toy of toys) {
        // 만든 회사가 다른 칸에 적힌 목록에서는 「에듀테이블」처럼 회사 이름이 빠진 줄도 알아봅니다.
        const maker = makers[toy.key];
        const how = sameName(toy, line, normalized, full) || (maker && r[list.maker]?.replace(/\s/g,'').includes(maker) ? sameName(toy, maker+' '+line) : '');
        if (!how) {
          if (toy.list.test(normalized)) left.push({ key:toy.key, area:list.area, line });
          continue;
        }
        const at = list.at ? r[list.at] : '', all = found.get(toy.key);
        const old = all.find(x => x.area === list.area && x.at === at && x.line.replace(/\s/g,'') === line.replace(/\s/g,''));
        const n = Number(r[list.count]) || 1, loans = list.loans ? Number(r[list.loans]) || 0 : undefined;
        if (old) {
          if (!list.extra) old.count += n;
          if (loans !== undefined) { old.loans = (old.loans ?? 0) + loans; old.lent = (old.lent ?? 0) + (loans > 0); }
          if (list.price && Number(r[list.price]) > 0) old.price ??= won(r[list.price]);
          continue;
        }
        if (list.extra) { left.push({ key:toy.key, area:list.area, line }); continue; }
        all.push({ area:list.area, at, src:list.src, date:r.데이터기준일자 || r.데이터기준일 || r.기준일자 || list.date, line, how, count:n,
          ...(list.post && { post:r[list.post] === '가능' }),
          phones:phoneNumbers(r.전화번호 || r.관리기관전화번호 || '') });
      }
    }
  }
  // 목록을 내려받게 하지 않고 누리집에서 찾게 하는 도서관은, 찾은 이름과 그 주소를 loans/looked.json에 적어 둡니다.
  const looked = JSON.parse(await readFile(join(dir, '../looked.json'), 'utf8'));
  for (const l of looked) for (const [key, { kind, word, how, items }] of Object.entries(l.found)) {
    if (!found.has(key)) throw Error(l.label+'에 모르는 장난감이 있습니다: '+key);
    const fill = (s, more) => s.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent({ kind, word, ...more }[k]));
    for (const [line, same] of Map.groupBy(items, i => i.line))
      found.get(key).push({ area:l.area, at:l.at, line, how, count:same.length, date:l.date, phones:[], as:same[0].as, one:fill(l.one, same[0]), find:fill(l.find) });
  }
  return { found, left, totals, looked, more };
}

// 답이 빌리는 길을 말했을 수 있는 낱말입니다. 이런 답이 오면 「빌려 보라는 말은 없었습니다」를 쓰지 않습니다.
const lending = /빌[려리릴린]|대여|렌[탈털]|장난감\s*도서관/;
// 「스플렌더 주니어」만 말한 답을 GenRank가 「스플렌더」로 적기도 합니다. 그 이름 뒤에 판의 이름이 붙지 않은 줄이 있어야 바로 그 물건입니다.
function onlyEdition(text, name) {
  const n = plain(name), after = text.split('\n').flatMap(line => { const l = plain(line); return [...l.matchAll(new RegExp(n, 'g'))].map(m => l.slice(m.index + n.length).match(edition)?.[0] ?? ''); });
  return after.length && after.every(Boolean) ? after[0] : '';
}
// 다른 곳의 순위를 옮겨 적은 줄에 나온 이름은 그 AI가 추천한 것이 아닙니다.
const quoted = /(랭킹|순위)[^]*\d\s*[등위]/;

// 네 질문의 답에서 이름을 모읍니다. AI 하나가 같은 물건을 두 번 적으면 앞선 순위만 씁니다.
export function toyAnswers(results, week, all = true) {
  const said = new Map(toys.map(t => [t.key, []])), names = new Map();
  const asked = [];
  for (const [key, slug] of Object.entries(toyQuestions)) {
    const r = results.find(x => (x.requested_slug ?? x.question.slug) === slug);
    if (!r && all) throw Error('장난감 질문의 답이 없습니다: '+slug);
    if (!r) continue;
    const q = { key, slug:r.question.slug, text:r.question.text, answers:0, week:r.week_start ?? week, lists:[], lends:[] };
    asked.push(q);
    const seen = new Set();
    for (const a of r.responses ?? []) {
      if (a?.status !== 'ok' || typeof a.response_text !== 'string' || !a.response_text.trim() ||
          typeof a.model_id !== 'string' || !a.model_id.trim()) continue;
      const ai = aiName(a.model_id), told = [];
      if (seen.has(ai)) continue;
      seen.add(ai);
      q.answers++;
      q.lists.push([ai, told]);
      if (lending.test(a.response_text)) q.lends.push(ai);
      const rank = e => Number.isInteger(e.rank) && e.rank > 0 ? e.rank : Infinity;
      const entries = (a.entities ?? []).filter(e => typeof e?.name === 'string' && e.name.trim());
      for (const e of entries.sort((x, y) => rank(x) - rank(y))) {
        const normalized = plain(e.name);
        const base = toys.find(t => t.ai.test(normalized) || t.key === 'mobile' && sameName(t, e.name));
        const other = base && ownName(base, e.name) ? onlyEdition(a.response_text, e.name) : '';
        const name = e.name.trim() + (other && ' '+other);
        const toy = other ? toys.find(t => t.ai.test(plain(name))) ?? base : base;
        const own = !!toy && ownName(toy, name);
        const id = key === 'sound' ? 'sound' : 'game', n = name.normalize('NFKC').toLowerCase().replace(/[^0-9a-z가-힣]/g, '') || name;
        const row = names.get(id+n) ?? { set:id, name, toy:toy?.key, own, by:new Set() };
        row.by.add(ai);
        names.set(id+n, row);
        if (!told.includes(row)) told.push(row);
        if (!toy) continue;
        const list = said.get(toy.key), old = list.find(x => x.ai === ai && x.q === key);
        // 같은 답에 두 판이 있으면 바로 그 물건을, 그다음에는 앞선 순위를 남깁니다.
        if (old && (old.own > own || (old.own === own && old.rank <= rank(e)))) continue;
        if (old) list.splice(list.indexOf(old), 1);
        const about = l => toy.ai.test(plain(l)) || plain(l).includes(plain(e.name));
        const line = (own && saidAbout(a.response_text, l => about(l) && !onlyEdition(l, name) && !quoted.test(l))) || saidAbout(a.response_text, l => about(l) && !quoted.test(l)) || saidAbout(a.response_text, about);
        list.push({ ai, q:key, week:q.week, rank:rank(e), name, own, line, quoted:quoted.test(line) });
      }
    }
  }
  return { week, said, names:[...names.values()], asked };
}

// 이번 주에 빠진 물건은 마지막으로 추천된 주의 답을 그대로 두어 쪽의 주소가 사라지지 않게 합니다.
export function toyCases([now, ...before], { found, left, totals, looked, more }) {
  const { names, asked } = now;
  const exact = (p, name) => [p.line, ...p.as ?? []].some(s => whole(s) === whole(name));
  const cases = toys.map(t => {
    const from = [now, ...before].find(w => w.said.get(t.key).length);
    if (!from || !found.get(t.key).length) return;
    const mentions = from.said.get(t.key), week = mentions.map(s => s.week).sort().at(-1);
    const recent = mentions.filter(s => s.week === week), quoted = recent.every(s => s.quoted);
    const said = recent.filter(s => quoted || !s.quoted), own = said.some(s => s.own);
    const name = own ? t.name : said[0].name;
    const places = own ? found.get(t.key) : found.get(t.key).map(p => ({...p, how:exact(p,name) ? 'same' : 'edition'}));
    const primary = said.filter(s => own ? s.own : whole(s.name) === whole(name));
    const by = [...new Set(primary.map(s => s.ai))];
    return { ...t, name, baseName:t.name, said, primary, week, quoted, by, places, asked:from.asked,
      qs:[...new Set(primary.map(s => s.q))], towns:areas.filter(a => places.some(p => p.area === a.slug)),
      old:week !== now.week, fresh:week === now.week && !quoted && !!before.length && !before[0].said.get(t.key).length };
  }).filter(Boolean)
    .sort((a,b) => a.old - b.old || b.by.length - a.by.length || b.towns.length - a.towns.length);
  const how = n => {
    const places = found.get(n.toy);
    if (!places?.length) return '';
    return places.some(p => n.own ? p.how === 'same' : exact(p,n.name)) ? 'same' : 'edition';
  };
  for (const n of names) n.how = how(n);
  return { cases, asked, left, totals, looked, names, more };
}

// 브라우저가 캡처에서 이름을 맞출 때 쓰는 표입니다. 빌리는 곳은 libs의 차례로 적습니다.
export const callTowns = near => [...Map.groupBy(near.places, p => p.area)].filter(([name]) => near.towns[name]).map(([name, places]) => ({ slug:near.towns[name], name, places }));
export function nameTable({ cases, more, libraries, looked }) {
  const at = new Map(libraries.map((l, i) => [l.area+'|'+l.at, i])), on = new Set(cases.map(c => c.key));
  const toys = Object.fromEntries(cases.map(c => [c.key, { name:c.name, at:libraries.flatMap((l, i) => {
    const here = c.places.filter(p => p.area === l.area && p.at === l.at);
    return here.length ? [[i, here.reduce((n, p) => n + p.count, 0), here.some(p => p.how === 'same') ? 'same' : 'edition']] : [];
  }) }]));
  return { areas:Object.fromEntries(areas.map(a => [a.slug, a.name])), libs:libraries.map(l => ({ area:l.area, name:l.name, fee:l.fee.split(', 다자녀')[0], who:l.short ?? '조건은 전화로 확인', rule:l.rule, find:looked.find(k => k.area === l.area && k.at === l.at && k.area === 'seoul')?.find.replace('{kind}', 'toy') })),
    toys, seek:seek.filter(([key]) => on.has(key)),
    more:Object.fromEntries([...more].map(([name, places]) => [name, [...places].map(p => at.get(p)).filter(i => i !== undefined)]).filter(([, l]) => l.length).sort(([a], [b]) => a < b ? -1 : 1)) };
}
