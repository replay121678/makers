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

// 한 주에 1,100문항, 정상 답 6,700편, 개인 주소 4,600개입니다.
// 40문항에는 개인 글이 없고 나머지에는 두 종류의 공동 출처도 있습니다.
export function large() {
  const data = many(['2026-12-20']), [w] = data.weeks;
  const models = [...MODELS, { model_id: 'm6', name: '일곱째 AI' }];
  let person = 0;
  w.results = Array.from({ length: 1100 }, (_, q) => {
    const i = q % ASKS.length, first = person, count = q >= 1060 ? 0 : 4 + q % 3;
    person += count;
    const responses = models.slice(0, q < 100 ? 7 : 6).map(({ model_id }, j) => {
      const citations = [{ url: 'https://namu.wiki/w/item-' + q }, { url: 'https://cafe.naver.com/room/' + q }];
      for (let k = j; k < count; k += 6) {
        const id = (first + k) % 4600;
        citations.push({ url: 'https://blog.naver.com/author_' + id + '/' + (222000000000 + first + k), title: '한 달 동안 써 보고 남긴 기록 ' + (first + k) });
      }
      return { model_id, status: 'ok', entities: [{ name: '몬스테라', rank: 1 }], response_text: '거실에는 몬스테라가 가장 무난합니다.', citations };
    });
    return { question: { slug: 'large-' + q, text: (q + 1) + '. ' + ASKS[i], categories: [CATS[i]] }, models, responses, week_start: w.week };
  });
  return data;
}

// 매주 같은 질문을 다시 하되 글쓴이와 다른 출처는 모두 새 주소를 줍니다.
export function growing(n = 1) {
  const source = many([]);
  for (const [w,week] of ['2026-12-06','2026-12-13','2026-12-20','2026-12-27'].slice(0,n).entries()) {
    const results = Array.from({length:1100},(_,q)=>{
      const i = q%ASKS.length;
      const responses = MODELS.map(({model_id})=>({
        model_id,status:'ok',entities:[{name:'몬스테라',rank:1}],
        response_text:'거실에는 몬스테라가 가장 무난합니다.',citations:[]
      }));
      for (let j=q; j<5000; j+=1100) {
        const id = w*5000+j;
        source.names['naver/author_'+id] = {name:'초록 일기 '+id};
        responses[Math.floor(j/1100)].citations.push({
          url:'https://blog.naver.com/author_'+id+'/'+(222000000000+id),
          title:'집에서 한 달 동안 써 보고 남기는 솔직한 이야기 '+id
        });
      }
      for (let j=q; j<8000; j+=1100) {
        const id = w*8000+j, path = ['news','products','feng-shui','horoscope'][id%4];
        responses[j%6].citations.push({url:'https://origin'+id+'.example/'+path+'/'+q,title:'생활 속에서 찾아본 기록 '+id});
      }
      return {question:{slug:'growing-'+q,text:(q+1)+'. '+ASKS[i],categories:[CATS[i]]},models:MODELS,responses,week_start:week};
    });
    // 한 사람을 한 번 더 인용해 글이 늘 때의 지문과 주간 명단도 만듭니다.
    results[1].responses[5].citations.push({url:'https://blog.naver.com/author_'+(5000*w)+'/223000000000',title:'두 번째 기록'});
    source.weeks.unshift({week,results});
  }
  return source;
}
