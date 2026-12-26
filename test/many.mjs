// 화면이 많은 자료를 견디는지 보려고 지어낸 답 묶음입니다. 늘 「시험 자료」로 표시됩니다.
const MODELS = ['ChatGPT', '네이버 AI 브리핑', 'Claude', 'Gemini', '구글 AI 개요', '네이버 AI탭'].map((name, i) => ({ model_id: 'm' + i, name }));
const ASKS = ['거실에 두기 좋은 큰 식물 뭐 있어?', '허리 아플 때 앉기 좋은 의자 추천해 줘', '초보가 쓰기 쉬운 에스프레소 머신은?', '서울에서 혼자 밥 먹기 좋은 곳', '아이랑 가기 좋은 제주 숙소는 어디야?', '장마철에 빨래 냄새 안 나게 하는 세제', '전세 계약 전에 꼭 확인할 것과 도움 되는 서비스를 알려 줘', '고양이 화장실 모래 뭐가 좋아?', '입문용 필름 카메라 추천', '부모님 선물로 드릴 안마기', '겨울 캠핑 난로 안전한 것', '속눈썹 영양제 효과 있는 것'];
const CATS = ['houseplants', 'products-office-chair', 'products-kitchen', 'services-food', 'places-stay', 'products-laundry', 'services-law', 'products-pet', 'products-camera', 'products-health', 'places-camp', 'products-beauty'];
const WHO = ['a_very_long_blog_id_2024', 'kim', 'greenroom', 'moonlight_92', 'zxcv12', 'haneul', 'park-family', 'ourhome', 'daily1', 'writer'];

export function many(weeks = ['2026-12-20', '2026-12-13'], asks = ASKS.length) {
  let seed = 7;
  const dice = n => (seed = (seed * 48271) % 2147483647) % n;
  const cite = (q, w) => [
    () => `https://${dice(2) ? 'm.' : ''}blog.naver.com/${WHO[dice(5)]}/${222000000000 + dice(4) * 1000}`,
    () => `https://${WHO[dice(WHO.length)].replace(/_/g, '-')}.tistory.com/${dice(3)}`,
    () => `https://brunch.co.kr/@${WHO[dice(WHO.length)]}/${dice(9)}`,
    () => `https://www.youtube.com/watch?v=video${dice(6)}abcde`,
    () => `https://www.hani.co.kr/arti/2019/0${1 + dice(8)}/11/${dice(3)}.html`,
    () => `https://namu.wiki/w/${q}`, () => `https://cafe.naver.com/cafe${w}/${dice(40)}`,
    () => `https://www.law.go.kr/${q}`, () => `https://www.coupang.com/vp/products/${dice(9)}`, () => 'https://www.genrank.com/ko-kr/c/x',
  ][dice(10)]();
  const results = weeks.map((week, w) => ({
    week,
    results: ASKS.slice(0, asks).map((text, q) => ({
      question: { slug: 'ask-' + q, text, categories: [CATS[q]] }, week_start: week, models: MODELS,
      responses: MODELS.map((m, i) => ({
        model_id: m.model_id, status: i === 5 && q === 3 ? 'empty' : 'ok', entities: [{ name: '몬스테라', rank: 1 }],
        response_text: q % 3 === 2 ? '이름을 말하지 않은 답입니다.' : '처음이라면 물을 자주 주지 않아도 되는 몬스테라부터 들여 보시는 게 가장 마음 편해요.',
        citations: i === 2 && q % 4 ? [] : Array.from({ length: 4 + dice(5) }, () => ({ url: cite(q, w), title: dice(3) ? '처음 써 본 사람이 석 달 뒤에 남기는 솔직한 이야기: 네이버 블로그' : '' })),
      })),
    })),
  }));
  return { weeks: results, names: { 'naver/kim': { name: '김 씨네 작은 방' }, 'youtube:video1abcde': { name: '오래 쓰는 물건', id: '@longuse' } }, years: { 'naver/kim/222000000000': 2020, 'naver/greenroom/222000001000': 2021 }, pairs: [], categories: { houseplants: '실내 식물' }, test: true };
}
