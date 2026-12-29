// 표지 각주에 실을 제목을 고르고 차례를 정합니다.
import { personPath } from './parts.mjs';

// 정규화한 사본으로만 거르고, 싣는 제목은 원문에서 플랫폼 꼬리표만 뗍니다.
export const excluded = [
  '병 약 질환 질병 질염 진단 치료 진료 의사 의원 의학 의료 환자 증상 증후군 수술 통증 두통 독감 감기 염증 고혈압 당뇨 치매 불치 후유증 통풍 대상포진 뇌졸중 심근경색 암 종양 백혈 코로나 독감예방 바이러스 감염 장애 건강검진 탈모 알레르기 아토피 비염 천식 위염 역류성 디스크 관절염 항생제 진통제 처방 복용 영양제 백신 다이어트 위고비 마약 한의원 한약 체질 클리닉 시술 성형외과 피부과 치과 내과 외과 비만 요양원',
  '임신 임산부 임부 산모 산후 조리원 난자 가임 시험관 모유 임테기 임부복 난임 불임 배란 피임 출산 태아 유산 낙태 입덧 생리 월경 산부인과',
  '정신 심리 마음의병 상담치료 정신과 우울 불안 공황 조현 조울 강박 불면 자해 자살 트라우마 중독 번아웃 adhd ptsd',
  '죽 사망 사별 사인 별세 타계 부고 장례 추모 유족 시신 고인 묘지 숨졌 숨진 숨지 목숨 사형 살인 살해 극단적선택',
  '빚 대출 채무 채권 파산 신용 연체 회생 대부 대환 부채 이자 금리 담보 카드론 사채',
  '투자 투기 주식 주가 증권 매매 종목 상장 배당 공모주 재테크 펀드 코인 비트코인 이더리움 가상자산 가상화폐 암호화폐 코스피 코스닥 나스닥 부동산 청약 연금 예금 적금 저축 etf nft 리딩방 수익률 시세 선물옵션',
  '성 섹스 섹시 야동 야한 음란 음부 포르노 자위 정자 발기 노출 나체 누드 모텔 콘돔 불륜 유흥 매춘 강간 19금 sex porn',
  '술 음주 주류 주점 주당 주량 숙취 알코올 알콜 맥주 소주 막걸리 와인 위스키 양주 칵테일 보드카 전통주 호프집 하이볼 샴페인 사케 탁주 주막 이자카야',
  '정치 정당 여당 야당 선거 대선 총선 민주당 국힘 국민의힘 새누리 한나라당 조국 혁신당 개혁신당 정의당 진보당 녹색당 기본소득당 노동당 보수당 공화당 공산당 국회 장관 대통령 총리 보수신당 국민의당 열린우리당 자유한국당 미래통합당 더불어민주 원내대표 후보자 탄핵 시장후보 도지사',
  '이재명 윤석열 문재인 한동훈 이준석 홍준표 안철수 이낙연 박근혜 이명박 노무현 김대중 김영삼 전두환 박정희 이승만 김건희 김정은 김정일 김일성 오세훈 김문수 심상정 이정희 나경원 이재오 김동연 유승민 우원식 추미애 이재정 이준식 장동혁 김민석 정청래 한덕수 황교안 박원순 배현진 손학규 노태우 권성동 김부겸 박지원 안희정 윤상현 박주민 천하람 한명숙 김대호 김경수 김병준 박정훈 김종인 이해찬 정동영 김기현 김무성 황우여 김황식 김태호 트럼프 바이든 시진핑 푸틴 오바마 해리스 젤렌스키 기시다 다카이치',
].flatMap(line => line.split(' '));

const barred = new RegExp(excluded.join('|'), 'iu');
const contact = /(?:[:：]\/\/|www\.|\.한국|(?:https?|ftp)\s*:|[@＠]|(?:[\p{L}\d-]+\.)+[a-z]{2,}|(?:\d{1,3}\.){3}\d{1,3}|(?:시|군|구|읍|면|동|로|길|리|번지)\s*\d+(?:번길|번지|호|\s*-|\b)|\d+동\s*\d+호)/iu;
const damaged = /[\p{C}\uFFFD\uFFFC□▯]|(?:Ã.|â€|ì[\x80-¿]|\?{3})/u;

export function eligible(title) {
  if (typeof title !== 'string' || damaged.test(title) || /\p{Extended_Pictographic}/u.test(title)) return false;
  const copy = title.normalize('NFKC');
  const joined = copy.replace(/[^\p{L}\d]/gu, '');
  return /[가-힣]/.test(title) && !barred.test(joined) && !contact.test(copy) &&
    !/\d{7}/.test(joined) && !/\d{2,4}[ .()-]*\d{3,4}[ .()-]*\d{4}/.test(copy);
}

// 표지는 그 주를 넘어 남으므로 날짜가 들어갔거나 이미 잘린 제목은 아래로 보냅니다.
export function dated(title) {
  return /(?:19|20)\d\d(?!\d)|\d\s*(?:년|월|주차|분기)|[상하]반기|연말|연초|새해|신년|올해|내년|작년|지난해|이번\s*(?:주|달)|크리스마스|성탄|추석|설날|설\s*연휴|…|⋯|·{2,}|^\d+\s*[.)]|\.\.\.?$/u.test(title);
}

export const plain = title => String(title ?? '').trim()
  .replace(/\s*[:|·–-]\s*(?:네이버\s*블로그|네이버|티스토리|브런치(?:스토리)?|벨로그|velog)$/iu, '');

export function editionSeed(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
    throw Error('조사 날짜 오류');
  return Number(date.replaceAll('-', ''));
}

// 첫 줄들에는 겹치지 않는 순우리말 제목을 놓고, 붉은 줄은 물결 안에 둡니다.
export function types(data, rows) {
  let seed = editionSeed(data.measured ?? data.week);
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const called = rows.filter(p => p.called && p.title);
  const quoteId = data.story?.quote?.id;
  const firstCalled = data.story?.calledWho?.[0];
  const red = called.find(p => [p.id, p.who, p.id.slice(p.id.indexOf('/') + 1)].includes(quoteId)) ||
    called.find(p => [p.id, p.who].includes(firstCalled)) || called[0];
  const seen = new Set(), key = p => p.id.normalize().trim().toLowerCase();
  if (red) seen.add(key(red));
  const shuffled = rows.filter(p => p.title && !seen.has(key(p)) && seen.add(key(p)));
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const lead = [], rest = [], late = [], titles = new Set([red?.title]);
  for (const p of shuffled) {
    if (dated(p.title)) late.push(p);
    else if (!titles.has(p.title) && p.title.length > 5 && p.title.length < 34 && !/\p{L}/u.test(p.title.replace(/[가-힣]/g, ''))) {
      titles.add(p.title);
      lead.push(p);
    } else rest.push(p);
  }
  for (let i = 1; i < Math.min(70, lead.length); i++) {
    const recent = lead.slice(Math.max(0, i - 5), i).map(p => p.title.slice(0, 4));
    let j = i;
    while (j < lead.length && recent.includes(lead[j].title.slice(0, 4))) j++;
    if (j < lead.length) [lead[i], lead[j]] = [lead[j], lead[i]];
  }
  const order = lead.concat(rest, late);
  if (red) order.splice(20, 0, red);
  return { order, red };
}

// 길이 0~50을 첫 화면 JSON에 한 글자씩 담기 위한 51자 부호입니다.
const CODE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmno';
const encodeLen = n => CODE[Math.max(0, Math.min(50, n))];

// 이번 주(facts.wall) 사람만 한 사람에 한 편씩 모아 표지와 /notes.json 자료를 만듭니다.
export function coverNotes({ week, facts, published }, site, base = '') {
  const seed = editionSeed(week);
  const calledIn = facts.calledIn || new Map();
  if (!facts.wall?.size) {
    return { seed, top: [], red: null, redIndex: -1, lens: '', named: 0, total: 0, json: { notes: [] } };
  }
  const rawTitles = new Map(), goodTitles = new Map();
  for (const film of published || []) {
    for (const c of film.credits) {
      if (c.job !== '각본') continue;
      for (const p of c.people) {
        if (!p.person || !facts.wall.has(p.person)) continue;
        for (const w of p.works) {
          const raw = (w.title || '').trim();
          if (!raw) continue;
          if (!rawTitles.has(p.person)) rawTitles.set(p.person, raw);
          if (!goodTitles.has(p.person) && eligible(raw)) {
            const clean = plain(raw);
            if (clean) goodTitles.set(p.person, clean);
          }
        }
      }
    }
  }
  const rows = [...facts.wall.entries()].map(([key, name], row) => ({
    row,
    key,
    id: key,
    who: name,
    title: goodTitles.get(key) || '',
    raw: rawTitles.get(key) || '',
    called: calledIn.has(key),
    slug: calledIn.get(key) || '',
  }));
  const { order, red } = types({ measured: week, story: { calledWho: [...calledIn.keys()] } }, rows);
  const top = [];
  for (let i = 0; i < 2 && i < order.length && order[i] !== red; i++) top.push(order[i]);
  const printed = new Set(order.map(p => p.row));
  const unnamed = rows.filter(p => !printed.has(p.row)).map(p => Math.min(50, plain(p.raw).length));
  const rest = order.slice(top.length);
  // 제목을 싣지 않은 사람도 물결 사이에 고르게 섞어 N과 줄 수를 정확히 맞춥니다.
  const bars = [];
  const every = rest.length / (unnamed.length + 1);
  let k = 0;
  for (let n = 0; n <= rest.length; n++) {
    while (k < unnamed.length && every * (k + 1) <= n) bars.push({ len: unnamed[k++] });
    if (n < rest.length) bars.push({ p: rest[n], serial: top.length + n + 1, len: Math.min(50, rest[n].title.length) });
  }
  while (k < unnamed.length) bars.push({ len: unnamed[k++] });
  let redIndex = -1;
  const lens = [], notes = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    lens.push(encodeLen(b.len));
    if (b.p) {
      if (b.p === red) redIndex = i;
      notes.push([base + personPath(b.p.key, site), b.p.title, i, b.serial]);
    }
  }
  return {
    seed,
    top,
    red: red || null,
    redIndex,
    lens: lens.join(''),
    named: order.length,
    total: top.length + bars.length,
    json: { notes },
  };
}
