import { writers } from './films.mjs';

// 질문 하나에 AI 여럿이 같은 사람을 인용해도 질문 밭의 자국은 하나입니다.
export function frequent(films, week) {
  const people = new Map(), silent = new Map();
  for (const film of films) {
    for (const p of writers(film)) {
      const row = people.get(p.person) || { ...p, films: [], articles: new Set() };
      row.films.push(film);
      for (const w of p.works) row.articles.add(w.work);
      people.set(p.person, row);
    }
    for (const v of film.voices) {
      const row = silent.get(v.ai) || { ai: v.ai, answers: 0, silent: 0 };
      row.answers++;
      if (v.silent) row.silent++;
      silent.set(v.ai, row);
    }
  }
  const ordered = [...people.values()].sort((a, b) => b.films.length - a.films.length);
  const leaders = ordered.filter(p => p.films.length === ordered[0].films.length);
  return { week, leaders, silent: [...silent.values()], total: ordered.length, questions: films.length };
}
