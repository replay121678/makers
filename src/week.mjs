// 새 주의 측정이 끝났는지 보고, 끝났으면 오늘 몫만큼 받습니다. 받은 것은 data/에 두고 다시 받지 않습니다.
import { createHash } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QuotaSpent, createClient, readJson, writeJson } from './genrank.mjs';
import { createNames } from './names.mjs';
import { hiddenSet, toFilm } from './films.mjs';
import { readUrl } from './people.mjs';
import { pick } from './pick.mjs';
import { component } from './paths.mjs';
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
  const unfinished = () => ({week, ...got, ready:false, changed:got.saved > 0});
  try {
    const { categories } = await client.kept(week, 'categories', () => client.get('/categories', { limit: 1000 }),
      x => x.categories?.some(c => !c.parent_key && c.questions > 0));
    if (!categories?.length) return unfinished();
    const lists = [];
    for (const c of categories.filter(c => !c.parent_key && c.questions > 0)) {
      const { questions } = await client.kept(week, `lists/${component(c.key)}`, () => client.get(`/categories/${encodeURIComponent(c.key)}/questions`, { limit: 200 }), x => x.questions?.length);
      if (!questions?.length) return unfinished();
      lists.push(questions.filter(q => q.status === 'active' && !q.region_id).map(q => q.slug));
    }
    const slugs = deal(lists).slice(0, perWeek);
    if (!slugs.length) return unfinished();
    await writeJson(join(data, 'raw', week, 'selection.json'), slugs);
    got = await client.results(week, slugs, { requireAnswers:true });
    if (!got.left) await writeJson(join(data, 'categories.json'), Object.fromEntries(categories.map(c => [c.key, c.name_ko])));
  } catch (e) { if (!(e instanceof QuotaSpent)) throw e; got.left ||= 1; log(e.message); }

  if (got.left) {
    log(`${week} 주: 남은 질문 ${got.left}개는 다음에 받습니다`);
    return unfinished();
  }
  // 화면에 올릴 대답에 나온 이름만 알아봅니다.
  const real = await loadReal(data);
  const latest = real.weeks[0];
  if (real.pending || latest?.week !== week) return unfinished();
  if (!latest.results.some(r => r.responses.some(a => a.status === 'ok' &&
      a.citations?.some(c => readUrl(c.url,c.title || ''))))) {
    // 모든 인용이 비어 있으면 응답 자체는 남기되 다음 수집에서 다시 확인합니다.
    for (const r of latest.results) {
      await writeJson(join(data,'raw',week,'q',component(r.question.slug)+'.json'),{...r,retry:true});
    }
    log(`${week} 주에는 인용 가능한 주소가 하나도 없습니다`);
    return unfinished();
  }
  names ??= createNames({ store: real.names, years: real.years, pairs: real.pairs, log });
  const snapshot = () => JSON.stringify([names.store, names.years, names.pairs]);
  const before = snapshot();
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
  return { week, ...got, ready:true, changed: got.saved > 0 || before !== snapshot() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = join(dirname(fileURLToPath(import.meta.url)), '../data');
  const { changed, ready } = await readWeek({ client: createClient({ dir: data, log: console.log }), data, perWeek: Number(process.env.QUESTIONS_PER_WEEK) || 1800, max: Number(process.env.MAX_FILMS) || 300 });
  if (process.env.GITHUB_OUTPUT) {
    // 받은 직후에 시험이나 게시가 끊겨도 같은 자료를 다시 식별합니다.
    const version = ready ? createHash('sha256').update(JSON.stringify(await loadReal(data))).digest('hex') : '';
    await appendFile(process.env.GITHUB_OUTPUT, `changed=${!!ready && changed}\nversion=${version}\n`);
  }
}
