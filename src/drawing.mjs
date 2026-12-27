import { jobOf } from './people.mjs';
import { peopleOf } from './films.mjs';

export const sentence = film => film.line?.text || film.question;

export const worksOf = film => peopleOf(film).flatMap(p => p.works.map(w => ({
  name: p.name, solo: !!jobOf(p.job).solo, key: p.person,
  url: w.url, title: w.title, reads: w.ais.length, ...(w.self && { self: true })
})));

export function sentencesOf(person) {
  const lines = new Map();
  for (const { film } of person.weeks[0].films) {
    const text = sentence(film);
    if (!lines.has(text)) lines.set(text, { film, text });
    if (lines.size === 6) break;
  }
  return [...lines.values()];
}

export const winnerOf = prize => {
  const item = prize.winners[0]?.item;
  return prize.kind === 'people' ? item : item?.who;
};
