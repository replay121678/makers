// 주소 하나를 보고 누가 쓴 글인지, 영화라면 무슨 일을 맡았을지 정합니다.
// 화면의 「내 이름 찾기」도 이 파일을 그대로 읽으므로 Node에만 있는 것은 쓰지 않습니다.

// 화면에 나오는 차례입니다. solo는 「혼자 쓴 글」로 세는 일, page는 사람 화면을 만드는 일입니다.
export const JOBS = [
  { name: '각본', solo: true, page: true, what: '혼자 쓰는 블로그. 네이버 블로그, 티스토리, 브런치, 벨로그, 미디엄, 다음 블로그, 표에 넣은 개인 도메인' },
  { name: '촬영', page: true, what: '유튜브, 인스타그램, 틱톡' },
  { name: '취재', page: true, what: '신문과 잡지, 방송 보도' },
  { name: '풍수', page: true, what: '풍수를 풀어 주는 누리집' },
  { name: '사주', page: true, what: '사주와 운세를 풀어 주는 누리집' },
  { name: '식물 자문', page: true, what: '원예 협회와 농업 기관' },
  { name: '의학 자문', page: true, what: '병원과 의학회' },
  { name: '법률 자문', page: true, what: '법령과 재판을 다루는 기관' },
  { name: '자문', page: true, what: '공공기관, 대학, 학회' },
  { name: '대사', what: '카페, 지식iN, 레딧, 아하처럼 여러 사람이 함께 쓰는 곳' },
  { name: '자료 조사', what: '나무위키와 위키백과, 백과사전' },
  { name: '장소', what: '지도와 플레이스' },
  { name: '소품', page: true, what: '쇼핑과 제품 페이지, 브랜드의 누리집' },
  { name: '도움 주신 곳', page: true, what: '어떤 곳인지 확실히 알 수 없는 누리집. 틀릴 수 있는 이름을 붙이지 않으려고 둔 자리입니다' },
  { name: '기록', what: 'GenRank.com. AI가 GenRank도 인용합니다' },
];
export const jobOf = name => JOBS.find(j => j.name === name);

const table = text => new Map(text.trim().split('\n').map(l => l.trim()).filter(Boolean).map(l => {
  const at = l.indexOf(' ');
  return [l.slice(0, at), l.slice(at + 1).trim()];
}));

// 혼자 쓰는 개인 도메인. 확인한 곳만 넣습니다.
const OWN = table(`
blog.outsider.ne.kr Outsider's Dev Story
evan-moon.github.io Evans Library
`);

const PRESS = table(`
chosun.com 조선일보
health.chosun.com 헬스조선
biz.chosun.com 조선비즈
woman.chosun.com 여성조선
donga.com 동아일보
joongang.co.kr 중앙일보
hani.co.kr 한겨레
khan.co.kr 경향신문
hankookilbo.com 한국일보
kmib.co.kr 국민일보
seoul.co.kr 서울신문
segye.com 세계일보
munhwa.com 문화일보
mk.co.kr 매일경제
hankyung.com 한국경제
sedaily.com 서울경제
fnnews.com 파이낸셜뉴스
heraldcorp.com 헤럴드경제
asiae.co.kr 아시아경제
mt.co.kr 머니투데이
edaily.co.kr 이데일리
newspim.com 뉴스핌
yna.co.kr 연합뉴스
yonhapnewstv.co.kr 연합뉴스TV
newsis.com 뉴시스
news1.kr 뉴스1
nocutnews.co.kr 노컷뉴스
ohmynews.com 오마이뉴스
pressian.com 프레시안
sisain.co.kr 시사IN
sisajournal.com 시사저널
busan.com 부산일보
imaeil.com 매일신문
news.kbs.co.kr KBS 뉴스
imnews.imbc.com MBC 뉴스
news.sbs.co.kr SBS 뉴스
news.jtbc.co.kr JTBC 뉴스
ytn.co.kr YTN
mbn.co.kr MBN
zdnet.co.kr 지디넷코리아
etnews.com 전자신문
ddaily.co.kr 디지털데일리
dt.co.kr 디지털타임스
bloter.net 블로터
itworld.co.kr ITWorld
kormedi.com 코메디닷컴
hidoc.co.kr 하이닥
docdocdoc.co.kr 청년의사
allurekorea.com 얼루어 코리아
vogue.co.kr 보그 코리아
gqkorea.co.kr GQ 코리아
wkorea.com 더블유 코리아
elle.co.kr 엘르 코리아
cosmopolitan.co.kr 코스모폴리탄 코리아
harpersbazaar.co.kr 하퍼스 바자 코리아
esquirekorea.co.kr 에스콰이어 코리아
marieclairekorea.com 마리끌레르 코리아
koreatownnews.com 코리아타운뉴스
nytimes.com 뉴욕 타임스
theguardian.com 가디언
forbes.com 포브스
bbc.com BBC
bbc.co.uk BBC
cnn.com CNN
reuters.com 로이터
n.news.naver.com 네이버 뉴스에 실린 기사
news.naver.com 네이버 뉴스에 실린 기사
v.daum.net 다음 뉴스에 실린 기사
news.daum.net 다음 뉴스에 실린 기사
`);

// 여러 사람이 쓰는 자리는 사람 이름 대신 자리의 이름을 적습니다.
const CROWD = table(`
cafe.naver.com 네이버 카페의 글
kin.naver.com 네이버 지식iN의 답
in.naver.com 네이버 인플루언서의 글
post.naver.com 네이버 포스트의 글
cafe.daum.net 다음 카페의 글
reddit.com 레딧의 글
a-ha.io 아하의 답
quora.com 쿼라의 답
clien.net 클리앙의 글
dcinside.com 디시인사이드의 글
theqoo.net 더쿠의 글
fmkorea.com 에펨코리아의 글
ppomppu.co.kr 뽐뿌의 글
ruliweb.com 루리웹의 글
bobaedream.co.kr 보배드림의 글
mlbpark.donga.com 엠엘비파크의 글
inven.co.kr 인벤의 글
82cook.com 82쿡의 글
teamblind.com 블라인드의 글
instiz.net 인스티즈의 글
pann.nate.com 네이트판의 글
damoang.net 다모앙의 글
okky.kr OKKY의 글
stackoverflow.com 스택 오버플로의 답
facebook.com 페이스북의 글
threads.net 스레드의 글
threads.com 스레드의 글
x.com X의 글
twitter.com X의 글
tripadvisor.co.kr 트립어드바이저의 후기
tripadvisor.com 트립어드바이저의 후기
`);

const BOOKS = table(`
namu.wiki 나무위키 편집자들
ko.wikipedia.org 위키백과 편집자들
en.wikipedia.org 영어 위키백과 편집자들
ja.wikipedia.org 일본어 위키백과 편집자들
wikipedia.org 위키백과 편집자들
terms.naver.com 네이버 지식백과
encykorea.aks.ac.kr 한국민족문화대백과사전
`);

const MAPS = table(`
map.naver.com 네이버 지도
place.naver.com 네이버 플레이스
map.kakao.com 카카오맵
place.map.kakao.com 카카오맵
maps.google.com 구글 지도
maps.app.goo.gl 구글 지도
diningcode.com 다이닝코드
catchtable.co.kr 캐치테이블
`);

const GOODS = table(`
coupang.com 쿠팡
smartstore.naver.com 네이버 스마트스토어
brand.naver.com 네이버 브랜드스토어
shopping.naver.com 네이버 쇼핑
search.shopping.naver.com 네이버 쇼핑
11st.co.kr 11번가
gmarket.co.kr G마켓
auction.co.kr 옥션
ssg.com SSG닷컴
lotteon.com 롯데온
danawa.com 다나와
enuri.com 에누리
musinsa.com 무신사
29cm.co.kr 29CM
oliveyoung.co.kr 올리브영
hwahae.co.kr 화해
glowpick.com 글로우픽
kurly.com 컬리
ohou.se 오늘의집
ikea.com 이케아
amazon.com 아마존
samsung.com 삼성전자
lge.co.kr LG전자
lg.com LG전자
apple.com 애플
`);

// 앞의 낱말이 화면에 나올 맡은 일입니다.
const ADVICE = [
  ['식물 자문', table(`
rhs.org.uk 영국 왕립원예협회
extension.illinois.edu 일리노이대학교
nongsaro.go.kr 농사로
rda.go.kr 농촌진흥청
nihhs.go.kr 국립원예특작과학원
nature.go.kr 국가생물종지식정보시스템
forest.go.kr 산림청
`)],
  ['의학 자문', table(`
snuh.org 서울대학교병원
amc.seoul.kr 서울아산병원
samsunghospital.com 삼성서울병원
severance.healthcare 세브란스병원
cmcseoul.or.kr 서울성모병원
health.kdca.go.kr 국가건강정보포털
kdca.go.kr 질병관리청
hira.or.kr 건강보험심사평가원
nhis.or.kr 국민건강보험공단
mayoclinic.org 메이요 클리닉
clevelandclinic.org 클리블랜드 클리닉
nih.gov 미국 국립보건원
who.int 세계보건기구
`)],
  ['법률 자문', table(`
law.go.kr 국가법령정보센터
easylaw.go.kr 찾기쉬운 생활법령정보
scourt.go.kr 대한민국 법원
klac.or.kr 대한법률구조공단
`)],
  ['자문', table(`
korea.kr 대한민국 정책브리핑
mfds.go.kr 식품의약품안전처
me.go.kr 환경부
moe.go.kr 교육부
nts.go.kr 국세청
seoul.go.kr 서울특별시
visitkorea.or.kr 한국관광공사
kca.go.kr 한국소비자원
consumer.go.kr 소비자24
fss.or.kr 금융감독원
energy.or.kr 한국에너지공단
snu.ac.kr 서울대학교
yonsei.ac.kr 연세대학교
korea.ac.kr 고려대학교
kaist.ac.kr KAIST
illinois.edu 일리노이대학교
harvard.edu 하버드대학교
stanford.edu 스탠퍼드대학교
mit.edu MIT
`)],
];

// 풍수나 사주를 다루는 누리집 가운데 이름을 확인한 곳
const FORTUNE = table(`
sinabrolabs.kr 시나브로랩스
`);

// 아래에 붙은 이름이 저마다 다른 사람인 곳. 앞 이름까지 하나의 누리집으로 봅니다.
const SHARED = ['github.io', 'wordpress.com', 'blogspot.com', 'imweb.me', 'cafe24.com', 'notion.site', 'modoo.at', 'wixsite.com', 'netlify.app', 'vercel.app', 'pages.dev', 'myshopify.com', 'substack.com', 'oopy.io', 'creatorlink.net'];
const SECOND = /\.(?:co|or|go|ac|re|ne|pe|kr|com|org|net|gov|edu|gr|lg|ltd|plc|me|seoul|busan)\.(?:kr|uk|jp|au|nz|cn|tw|hk|sg|in|br)$/;

export const PLACES = {
  naver: '네이버 블로그', tistory: '티스토리', brunch: '브런치', velog: '벨로그', medium: '미디엄', daum: '다음 블로그',
  youtube: '유튜브', instagram: '인스타그램', tiktok: '틱톡', site: '누리집',
};

// 읽는 데 필요 없는 꼬리표. 네이버 카페의 art는 로그인하지 않은 사람에게 글을 열어 주므로 남깁니다.
const TRACK = /^(utm_\w+|fbclid|gclid|srsltid|igshid|igsh|si|feature|tc|trackingCode|ref|ref_src|from|spm)$/i;

const open = text => { try { return decodeURIComponent(text); } catch { return text; } };
const plain = host => {
  let h = host.toLowerCase().replace(/\.$/, '');
  for (;;) {
    const cut = h.replace(/^(?:www\d?|m|mobile|amp)\./, '');
    if (cut === h || !cut.includes('.')) return h;
    h = cut;
  }
};
const look = (map, host) => {
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (map.has(h)) return map.get(h);
  return null;
};
export function siteOf(host) {
  const h = plain(host), parts = h.split('.');
  if (SHARED.some(s => h.endsWith('.' + s))) return parts.slice(-3).join('.');
  return parts.slice(SECOND.test(h) ? -3 : -2).join('.');
}

export function toUrl(text) {
  let raw = String(text ?? '').trim();
  if (!raw) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = 'https://' + raw.replace(/^\/+/, '');
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null;
  if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname === '/url') return toUrl(url.searchParams.get('q') || url.searchParams.get('url'));
  return url;
}

// 화면에서 여는 주소. 꼬리표와 글 안의 자리 표시만 떼고 그대로 둡니다.
function hrefOf(url) {
  const clean = new URL(url);
  clean.hash = '';
  for (const key of [...clean.searchParams.keys()]) if (TRACK.test(key)) clean.searchParams.delete(key);
  return clean.href;
}

const squash = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const TAILS = /\s*(?:[|:\-–—·<]\s*)(?:네이버\s*블로그|네이버\s*포스트|티스토리|tistory|브런치(?:스토리)?|brunch|velog|YouTube|유튜브|Medium|나무위키|네이버\s*카페)\s*$/i;

// 제목 끝에 붙은 누리집 이름은 주소와 글자가 맞을 때만 이름으로 씁니다.
// 제목에 남은 &quot; 같은 웹 기호를 글자로 풉니다. 두 번 싸인 것도 있어 두 번 풉니다.
const SIGNS = { quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };
const point = n => n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
export const unsign = t => t.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}));/gi, (all, d, x, name) => d ? point(Number(d)) : x ? point(parseInt(x, 16)) : SIGNS[name.toLowerCase()] ?? all);
// 크레딧은 글자로만 씁니다. 상표 기호는 남깁니다.
const PICTURES = /(?![©®™])\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu;
export function splitTitle(title, site = '') {
  let text = unsign(unsign(String(title ?? ''))).normalize('NFC').replace(/\ufffd+/g, ' ').replace(PICTURES, ' ').replace(/\s+/g, ' ').trim().replace(/^#+ (?=\S)/, ''), name = '';
  text = text.replace(TAILS, '').trim();
  const label = squash(site.split('.')[0] || '');
  const m = /^(.*\S)\s*(?:\||–|—| - | : )\s*([^|–—]{2,30})$/.exec(text);
  if (m && label && squash(m[2]) === label) { text = m[1].replace(/\s*[|–—-]\s*$/, ''); name = m[2].trim(); }
  // 세로줄 뒤는 누리집과 메뉴의 이름입니다. 앞이 너무 짧지 않으면 앞만 씁니다.
  const bar = text.indexOf(' | ');
  if (bar >= 6) text = text.slice(0, bar).trim();
  // AI가 제목 대신 주소만 준 글입니다. 주소는 이미 이름 자리에 있으니 제목은 비웁니다.
  if (/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|net|org|kr|io|me|ai|tv|jp|uk|us|cn|edu|gov|info|biz|wiki|blog|shop|store|xyz|app|dev)\/?$/.test(text)) text = '';
  // 문서를 만든 프로그램이 남긴 파일 이름입니다. 읽을 제목이 아닙니다.
  if (/\.(?:indd|hwpx?|docx?|pptx?|ai|psd)$/i.test(text)) text = '';
  return { title: text, name };
}

const person = (job, place, id, no, url, more = {}) => ({
  job, place, id, name: more.name || id, where: more.where ?? PLACES[place], person: `${place}/${id}`,
  work: no ? `${place}/${id}/${no}` : `${place}/${id}`, url, title: more.title || '', ...(more.video && { video: more.video }),
});
const crowd = (job, name, url) => ({ job, place: 'crowd', id: '', name, where: '', person: null, work: `${plain(url.hostname)}${open(url.pathname).replace(/\/+$/, '')}${keep(url)}`, url: hrefOf(url), title: '' });
// 질의 문자열로 글을 가리키는 곳이 있어, 꼬리표가 아닌 것은 글의 열쇠에 남깁니다.
const keep = url => {
  const rest = [...url.searchParams].filter(([k]) => !TRACK.test(k) && k !== 'art').map(([k, v]) => `${k}=${v}`).sort();
  return rest.length ? '?' + rest.join('&') : '';
};

// 인용 주소 → 맡은 일과 이름. 글이 아닌 것(검색 결과 화면 따위)은 null입니다.
export function readUrl(text, title = '') {
  let url = toUrl(text);
  if (!url) return null;
  // 구글의 근거 주소는 어디로 가는지 숨깁니다. 제목이 도메인일 때만 그 도메인으로 읽습니다.
  if (/^vertexaisearch\.cloud\.google\.com$/.test(url.hostname)) {
    const real = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(String(title).trim()) ? readUrl(title) : null;
    if (!real || real.place !== 'site') return null;
    return { ...real, url: url.href, work: url.pathname, title: '' };
  }
  const host = plain(url.hostname), path = url.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, ''), seg = path.split('/').slice(1).map(open), q = url.searchParams, href = hrefOf(url);
  if (/^(?:search\.naver\.com|google\.[a-z.]+|search\.daum\.net|bing\.com|share\.google)$/.test(host) && !path.startsWith('/maps')) return null;

  if (host === 'blog.naver.com' || host.endsWith('.blog.me')) {
    const own = host.endsWith('.blog.me');
    const id = (own ? host.replace('.blog.me', '') : q.get('blogId') || seg[0] || '').toLowerCase(), no = q.get('logNo') || (own ? seg[0] : seg[1]) || '';
    if (!/^[a-z0-9_-]{2,40}$/.test(id) || /^post(view|list)/.test(id)) return null;
    const post = /^\d{6,}$/.test(no) ? no : '';
    return person('각본', 'naver', id, post, `https://blog.naver.com/${id}${post ? '/' + post : ''}`);
  }
  if (host.endsWith('.tistory.com')) {
    const id = host.replace('.tistory.com', ''), rest = seg[0] === 'm' ? seg.slice(1) : seg;
    if (id.includes('.')) return null;
    const no = rest.join('/'), slug = rest[0] === 'entry' ? rest[1] : '';
    // 티스토리는 글 제목을 그대로 주소로 씁니다.
    return person('각본', 'tistory', id, no, `https://${id}.tistory.com${no ? '/' + no.split('/').map(encodeURIComponent).join('/') : ''}`, { title: slug ? slug.replace(/-+/g, ' ').trim() : '' });
  }
  if (host === 'brunch.co.kr') {
    if (/^@@?/.test(seg[0] || '')) return person('각본', 'brunch', seg[0].replace(/^@/, '').toLowerCase(), seg[1], href);
    return crowd('각본', '브런치의 글', url);
  }
  if (host === 'velog.io' && seg[0]?.startsWith('@')) return person('각본', 'velog', seg[0].slice(1).toLowerCase(), seg[1], href);
  if (host === 'medium.com' && seg[0]?.startsWith('@')) return person('각본', 'medium', seg[0].slice(1).toLowerCase(), seg[1], href);
  if (host.endsWith('.medium.com')) return person('각본', 'medium', host.replace('.medium.com', ''), seg[0], href);
  if (host === 'medium.com') return crowd('각본', '미디엄의 글', url);
  if (host === 'blog.daum.net' && seg[0]) return person('각본', 'daum', seg[0].toLowerCase(), seg.slice(1).join('/'), href);

  if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    const video = host === 'youtu.be' ? seg[0] : q.get('v') || (/^(shorts|embed|live|v)$/.test(seg[0]) ? seg[1] : '');
    if (video && /^[\w-]{6,20}$/.test(video)) {
      return { job: '촬영', place: 'youtube', id: '', name: '유튜브 영상', where: '유튜브', person: null, work: `youtube:${video}`, url: seg[0] === 'shorts' ? `https://www.youtube.com/shorts/${video}` : `https://www.youtube.com/watch?v=${video}`, title: '', video };
    }
    const id = seg[0]?.startsWith('@') ? seg[0].toLowerCase() : /^(channel|c|user)$/.test(seg[0]) ? seg[1] : '';
    return id ? person('촬영', 'youtube', id, '', href) : null;
  }
  if (host === 'instagram.com') {
    const post = /^(p|reel|reels|tv)$/;
    if (seg[0] && !post.test(seg[0]) && !/^(explore|stories|accounts)$/.test(seg[0])) return person('촬영', 'instagram', seg[0].toLowerCase(), post.test(seg[1]) ? seg[2] : '', href);
    return seg[1] ? crowd('촬영', '인스타그램 게시물', url) : null;
  }
  if (host === 'tiktok.com') return seg[0]?.startsWith('@') ? person('촬영', 'tiktok', seg[0].toLowerCase(), seg[2] || '', href) : seg[0] ? crowd('촬영', '틱톡 영상', url) : null;
  if (host === 'tv.naver.com') return crowd('촬영', '네이버TV 영상', url);

  if (host === 'genrank.com') return { ...crowd('기록', 'GenRank.com', url), where: '' };
  if (/^google\.[a-z.]+$/.test(host)) return crowd('장소', '구글 지도', url);

  const book = look(BOOKS, host), map = look(MAPS, host), place = look(CROWD, host);
  if (book) return crowd('자료 조사', book, url);
  if (map) return crowd('장소', map, url);
  if (place) return crowd('대사', place, url);

  const site = siteOf(host), named = splitTitle(title, site);
  // 표에 하위 주소로 적힌 곳(health.chosun.com)은 그 주소를 아이디로 씁니다.
  const make = (job, name, id = site) => person(job, 'site', id, `${host === id ? '' : host}${open(path)}${keep(url)}`.replace(/^\//, ''), href, { name, where: '', title: '' });
  const within = map => { for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (map.has(h)) return h; return null; };

  let hit = within(OWN);
  if (hit) return make('각본', OWN.get(hit), hit);
  if ((hit = within(PRESS))) return /실린 기사$/.test(PRESS.get(hit)) ? crowd('취재', PRESS.get(hit), url) : make('취재', PRESS.get(hit), hit);
  for (const [job, names] of ADVICE) if ((hit = within(names))) return make(job, names.get(hit), hit);
  if ((hit = within(GOODS))) return make('소품', GOODS.get(hit), hit);
  const about = `${open(path)} ${title}`;
  if (/풍수|feng-?shui/i.test(about)) return make('풍수', look(FORTUNE, host) || named.name || site);
  if (/사주|운세|타로|horoscope/i.test(about)) return make('사주', look(FORTUNE, host) || named.name || site);
  if (/\.(?:go|ac|re)\.kr$|\.(?:edu|gov)$|\.(?:ac|gov)\.uk$|\.(?:ac|go)\.jp$|\.edu\.au$/.test(host)) return make('자문', named.name || site);
  if (/\/(?:products?|goods|items?|shop|store|product_detail)(?:\/|\.|$)/i.test(path)) return make('소품', named.name || site);
  return make('도움 주신 곳', named.name || site);
}

// 「내 이름 찾기」에 넣은 글자. 주소면 사람을, 아니면 아이디로 봅니다.
export function readInput(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  if (!raw.startsWith('@') && /[./]/.test(raw) && !/\s/.test(raw)) {
    const who = readUrl(raw);
    if (who?.person) return { key: who.person.toLowerCase(), id: who.id.toLowerCase(), place: who.place, raw: raw.toLowerCase() };
    if (who?.video) return { key: who.work.toLowerCase(), id: who.work.toLowerCase(), place: 'youtube' };
    if (who && !who.person) return { crowd: who.name };
  }
  // 인스타그램 아이디에는 점이 들어가기도 합니다.
  return { id: raw.replace(/^@/, '').toLowerCase() };
}

// 찾기 자료를 나누는 해시 (FNV-1a). 화면과 만드는 쪽이 같은 것을 씁니다.
export function shardOf(id, shards) {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(id)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return (h % shards).toString(16).padStart(2, '0');
}
