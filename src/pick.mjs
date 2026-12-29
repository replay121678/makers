// 보여 줄 크레딧을 고르고, 첫 화면에 올릴 한 편과 그 까닭을 정합니다. 부수 효과가 없습니다.
import { CHOICE, peopleOf } from './films.mjs';
import { jobOf } from './people.mjs';
import { josa, pieces } from './ko.mjs';
import { branch } from './found.mjs';

export const jobCount = film => film.credits.filter(c => c.job !== '기록').length;
export const fits = (film, { solo = 3, jobs = 3 } = {}) => film.solo >= solo && jobCount(film) >= jobs;

// 흔한 쇼핑몰이나 큰 카페보다, 이 질문에만 나온 이름과 보기 드문 일이 뜻밖입니다.
const ODD = { 풍수: 4, 사주: 4, '법률 자문': 2, '의학 자문': 1.5, '식물 자문': 1.5, 자문: 1, 취재: .5 };
// 대답이 짧고 단정하면 그 뒤에 올라오는 이름들이 가장 크게 들립니다
const chose = film => !!film.line && CHOICE.test(film.line.text) && [...film.line.text].length <= 34;
// 이름이 영화의 끝처럼 올라가므로, 영화를 물은 대답이 있으면 처음 온 사람이 가장 빨리 알아봅니다
const cinema = film => chose(film) && /영화/.test(film.question);

function distribution(films) {
  const seen = new Map(), jobs = new Map();
  for (const f of films) {
    for (const key of new Set(peopleOf(f).map(p => p.key))) seen.set(key, (seen.get(key) || 0) + 1);
    for (const c of f.credits) jobs.set(c.job, (jobs.get(c.job) || 0) + 1);
  }
  return { seen, jobs };
}

export function surprise(film, films, { seen, jobs } = distribution(films)) {
  let best = null, sum = 0;
  for (const p of peopleOf(film)) {
    const rare = Math.log((films.length + 1) / seen.get(p.key)) * .2 + Math.log((films.length + 1) / jobs.get(p.job)) + (ODD[p.job] || 0) + (jobOf(p.job).solo && p.works.some(w => w.year && Number(film.week.slice(0, 4)) - w.year >= 4) ? 1.5 : 0);
    if (!best || rare > best.rare) best = { rare, person: p };
    sum += rare;
  }
  return { score: best ? best.rare * 3 + Math.min(12, sum) * .3 + (film.line ? 3 : 0) + (chose(film) ? 12 : 0) + (cinema(film) ? 20 : 0) + (film.voices.some(v => v.silent) ? 1 : 0) : -1, person: best?.person };
}

export function pick(films, { max = 200, ...need } = {}) {
  let good = films.filter(f => fits(f, need));
  const loose = !good.length;
  if (loose) good = films.filter(f => f.works > 0);
  const stats = distribution(good);
  const scored = good.map(f => ({ film: f, ...surprise(f, good, stats) })).sort((a, b) => b.score - a.score || (a.film.slug < b.film.slug ? -1 : 1));
  // 카테고리마다 한 편씩 돌아가며 고릅니다.
  const lanes = new Map();
  for (const s of scored) lanes.set(branch(s.film), [...(lanes.get(branch(s.film)) || []), s]);
  const out = [];
  while (out.length < max && [...lanes.values()].some(l => l.length)) for (const lane of lanes.values()) if (lane.length && out.length < max) out.push(lane.shift());
  const first = out[0];
  return {
    films: out.map(s => s.film), all: films, loose, seen: films.length, fit: loose ? 0 : good.length,
    first: first && { slug: first.film.slug, why: first.person ? `${cinema(first.film) ? '영화를 물은 질문입니다. ' : ''}${chose(first.film) ? '대답이 하나를 골라 말했습니다. ' : ''}${josa(first.person.name, '이', '가')} 「${first.person.job}」 자리에 올랐습니다. 고른 대답 ${pieces(good.length)}에서 가장 드문 이름입니다` : '' },
  };
}
