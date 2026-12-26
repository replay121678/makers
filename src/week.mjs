// 새 주의 측정이 끝났는지 보고, 끝났으면 오늘 몫만큼 받습니다. 받은 것은 data/에 두고 다시 받지 않습니다.
import { appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QuotaSpent, createClient, readJson, writeJson } from './genrank.mjs';
import { createNames } from './names.mjs';
import { hiddenSet, toFilm } from './films.mjs';
import { readUrl } from './people.mjs';
import { pick } from './pick.mjs';
import { loadReal } from './build.mjs';

// 카테고리마다 하나씩 돌아가며 늘어놓습니다. 하루 몫이 다해 중간에 끊겨도 고르게 남습니다.
export function deal(lists) {
  const out = [], seen = new Set();
  for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length && !seen.has(l[i])) { seen.add(l[i]); out.push(l[i]); }
  return out;
}

export async function readWeek({ client, data, names, perWeek = 1800, max = 300, lookups = 600, log = console.log }) {
  const weeks = await client.weeks().catch(e => { if (!(e instanceof QuotaSpent)) throw e; log(e.message); });
  if (!weeks) return { week: null, changed: false };
  const [week] = weeks;
  if (!week) { log('측정이 끝난 주가 없습니다'); return { week: null, changed: false }; }

  let got = { saved: 0, left: 0 };
  try {
    const { categories } = await client.kept(week, 'categories', () => client.get('/categories', { limit: 1000 }));
    await writeJson(join(data, 'categories.json'), Object.fromEntries(categories.map(c => [c.key, c.name_ko])));
    const lists = [];
    for (const c of categories.filter(c => !c.parent_key && c.questions > 0)) {
      const { questions } = await client.kept(week, `lists/${c.key}`, () => client.get(`/categories/${encodeURIComponent(c.key)}/questions`, { limit: 200 }));
      lists.push(questions.filter(q => q.status === 'active' && !q.region_id).map(q => q.slug));
    }
    got = await client.results(week, deal(lists).slice(0, perWeek));
  } catch (e) { if (!(e instanceof QuotaSpent)) throw e; got.left ||= 1; log(e.message); }

  // 화면에 올릴 대답에 나온 이름만 알아봅니다.
  const real = await loadReal(data);
  names ??= createNames({ store: real.names, years: real.years, pairs: real.pairs, log });
  const hidden = hiddenSet(await readJson(join(data, 'hidden.json'), []));
  for (const { week: w, results } of real.weeks.slice(0, 1)) {
    const shown = new Set(pick(results.map(r => toFilm(r, { hidden })), { max }).films.map(f => f.slug));
    for (const r of results) if (shown.has(r.question.slug)) for (const c of r.responses.flatMap(x => x.citations || [])) {
      const who = readUrl(c.url, c.title || '');
      if (who && names.asked < lookups && !hidden.has((who.person || '').toLowerCase())) await names.find({ ...who, title: c.title || who.title });
    }
    log(`${w}: 이름을 ${names.asked}번 물었습니다`);
  }
  await writeJson(join(data, 'names.json'), names.store); await writeJson(join(data, 'years.json'), names.years); await writeJson(join(data, 'pairs.json'), names.pairs);
  log(`${week} 주: 새로 받은 대답 ${got.saved}편, ${got.left ? '남은 것은 내일 받습니다' : '다 받았습니다'}`);
  return { week, ...got, changed: got.saved > 0 || names.asked > 0 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = join(dirname(fileURLToPath(import.meta.url)), '../data');
  const { changed } = await readWeek({ client: createClient({ dir: data, log: console.log }), data, perWeek: Number(process.env.QUESTIONS_PER_WEEK) || 1800, max: Number(process.env.MAX_FILMS) || 300 });
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}
