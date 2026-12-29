// GenRank의 질문 하나에 대한 답 묶음을 크레딧 한 편으로 바꿉니다. 부수 효과가 없습니다.
import { JOBS, jobOf, readUrl, siteOf, splitTitle, unsign } from './people.mjs';
import { yearInUrl, yearOf } from './dates.mjs';
import { selfNames } from './found.mjs';

const first = p => Math.min(...p.works.map(w => w.year || 9999));
const OK = r => r.status === 'ok' && r.response_text;

// 굵은 글씨 표시와 목록 기호만 떼고 문장으로 나눕니다. 낱말은 건드리지 않습니다.
export function sentences(text) {
  return unsign(unsign(String(text))).normalize('NFC').split(/\n+/).flatMap(line => {
    const clean = line.replace(/^\s*(?:[-*•>]|\d+[.)]|#+)\s+/, '').replace(/\*\*|__|`/g, '').trim();
    return clean.match(/[^.!?。]+(?:\.(?=\d)[^.!?。]*)*[.!?。]*["'”’)\]]*/g) || [];
  }).map(s => s.trim()).filter(Boolean);
}

// 많은 AI가 말한 차례로 늘어놓은 이름
export function namesByVoice(responses) {
  const seen = new Map();
  for (const r of responses.filter(OK)) for (const e of new Map((r.entities || []).map(e => [e.name, e])).values()) {
    const s = seen.get(e.name) || { name: e.name, ais: 0, place: 0 };
    s.ais++; s.place += e.rank ?? 99;
    seen.set(e.name, s);
  }
  return [...seen.values()].sort((a, b) => b.ais - a.ais || a.place / a.ais - b.place / b.ais).map(s => s.name);
}

// 가장 많은 AI가 말한 이름
export const topName = responses => namesByVoice(responses)[0] || null;

const RANKING = /순위|점수|\d+\s*위|[일이삼]위|베스트\s*\d|BEST/i;
// 답 속에 섞여 온 단추와 링크의 글
const BUTTON = /(?:페이지|링크|사이트|화면)로 (?:이동|연결)|클릭|바로가기|더 ?보기|로그인|검색 결과/;
// 하나를 골라 말하는 문장. 뒤에 올라오는 이름들이 그 말의 근거로 보입니다
export const CHOICE = /하나만|한 곳만|고르라면|꼽으라면|꼽자면|할게요|볼게요|가장 무난/;
const LEAN = /^(?:그리고|또한|또|하지만|그러나|다만|따라서|그래서|이는|이런|이러한|이 |그 |특히|반면|즉|예를 들어|위의?|앞서|참고로|그중)/;

// 마지막 대사: 답 원문에서 그대로 옮길 한 문장. 맞는 문장이 없으면 null입니다.
// soloBy는 AI마다 인용한 개인 글쓴이의 수입니다. 문장과 그 아래 지문이 같은 대답에서 오도록 셋 이상, 하나 이상, 나머지 차례로 찾습니다.
export function lastLine(result, soloBy = new Map()) {
  const names = namesByVoice(result.responses).slice(0, 8), ids = new Map((result.models || []).map(m => [m.model_id, m.name]));
  for (const least of soloBy.size ? [3, 1, 0] : [0]) {
    const responses = result.responses.filter(r => (soloBy.get(ids.get(r.model_id) || r.model_id) || 0) >= least);
    for (const name of names) { const line = lineAbout({ ...result, responses }, name); if (line) return line; }
  }
  return null;
}

function lineAbout(result, name) {
  const short = name.replace(/\s*\([^)]*\)/g, '').trim(), ais = new Map((result.models || []).map(m => [m.model_id, m.name]));
  let best = null;
  for (const r of result.responses.filter(OK)) {
    for (const text of sentences(r.response_text)) {
      const size = [...text].length;
      if (size < 18 || size > 60 || !(text.includes(name) || (short && text.includes(short)))) continue;
      if (!/[다요][.!。]*["'”’)]*$/.test(text) || /https?:|www\.|[[\]|{}<>]|\(\s*$/.test(text) || RANKING.test(text) || BUTTON.test(text)) continue;
      // 앞말에 기대지 않고, 두 줄에 놓기 좋은 길이를 고릅니다.
      const cost = Math.abs(size - 32) + (LEAN.test(text) ? 24 : 0) + (/^["'“‘(]/.test(text) ? 10 : 0) + (/[:：]/.test(text) ? 12 : 0) + (/\d{4}년|\d+(?:만|억|조)|%/.test(text) ? 12 : 0) - (CHOICE.test(text) ? 20 : 0);
      if (!best || cost < best.cost) best = { text, ai: ais.get(r.model_id) || r.model_id, name, cost };
    }
  }
  return best && { text: best.text, ai: best.ai, name: best.name };
}

// 숨길 사람: 「naver/아이디」 꼴이나 주소
export function hiddenSet(list = []) {
  return new Set(list.map(x => (/[.:]/.test(x) && readUrl(x)?.person) || String(x)).map(x => x.toLowerCase()));
}

// 인용 하나 → 이름과 쓴 해까지 채운 것
export function credit(citation, { names = {}, years = {}, pairs = [] } = {}) {
  const who = readUrl(citation.url, citation.title || '');
  if (!who) return null;
  const site = who.place === 'site' ? siteOf(new URL(who.url).hostname) : '';
  const c = { ...who, title: splitTitle(citation.title, site).title || who.title || names[`title:${who.work}`]?.name || '' };
  const known = names[who.video ? who.work : who.person];
  if (known?.name) c.name = known.name;
  if (who.video && known?.id) Object.assign(c, { id: known.id, person: `youtube/${known.id}` });
  if (who.video && !c.title && known?.title) c.title = known.title;
  const no = who.place === 'naver' ? who.work.split('/')[2] : null;
  c.year = years[who.work] ?? (no ? yearOf(no, pairs) : who.job === '취재' ? yearInUrl(who.url) : null);
  return c;
}

// 사실을 셀 때에도 영상에서 알아낸 채널까지 명단과 같은 방법으로 가립니다.
// 모든 출처가 가려진 답은 출처를 달지 않은 답으로 바꾸지 않습니다.
export function visibleResults(results, ctx) {
  if (!ctx.hidden.size) return results;
  const names = new Set(), sites = [];
  for (const key of ctx.hidden) {
    const id = key.slice(key.indexOf('/') + 1);
    names.add(id);
    if (ctx.names?.[key]?.name) names.add(ctx.names[key].name.toLowerCase());
    if (key.startsWith('site/')) sites.push({ url: 'https://' + id });
  }
  return results.map(result => ({
    ...result,
    responses: result.responses.flatMap(r => {
      const citations = (r.citations || []).filter(c => !ctx.hidden.has(credit(c, ctx)?.person?.toLowerCase()));
      if (r.citations?.length && !citations.length) return [];
      // 출처가 없는 답에도 같은 이름을 꼽았을 수 있습니다.
      const entities = (r.entities || []).filter(e => !names.has(e.name?.toLowerCase()) &&
        !names.has(e.slug?.toLowerCase()) && !sites.some(c => selfNames([e], c).length));
      const text = (r.response_text || '').toLowerCase();
      const omitLine = [...names].some(name => name && text.includes(name));
      return [{ ...r, citations, entities, omitLine }];
    }),
  }));
}

export function toFilm(result, ctx = {}) {
  const { hidden = new Set(), test = false } = ctx;
  if (hidden.size) result = visibleResults([result],ctx)[0];
  const models = new Map((result.models || []).map(m => [m.model_id, m.name]));
  const people = new Map(), works = new Map(), voices = [];
  for (const r of result.responses) {
    if (r.status !== 'ok') continue;
    const ai = models.get(r.model_id) || r.model_id, cites = r.citations || [], mine = new Set();
    for (const cite of cites) {
      const c = credit(cite, ctx);
      if (!c) continue;
      mine.add(c.work);
      // 글이 모이는 자리는 자리마다, 사람은 사람마다, 이름을 모르는 영상은 영상마다 묶습니다.
      const key = c.person || (c.video ? c.work : `crowd/${c.name}`);
      let p = people.get(key);
      if (!p) people.set(key, p = { key, person: c.person, place: c.place, id: c.id, job: c.job, name: c.name, where: c.where, ais: [], works: [] });
      let w = works.get(c.work);
      if (!w) { works.set(c.work, w = { work: c.work, url: c.url, title: c.title, year: c.year, ais: [], job: p.job }); p.works.push(w); }
      if (selfNames(r.entities, cite).length) w.self = true;
      if (!w.title) w.title = c.title;
      for (const list of [w.ais, p.ais]) if (!list.includes(ai)) list.push(ai);
    }
    voices.push({ ai, works: mine.size, silent: cites.length === 0 });
  }
  const credits = JOBS.map(j => ({
    job: j.name,
    // big은 둘 이상의 AI가 같은 글을 읽은 사람입니다. 함께 읽은 AI가 많은 사람, 그다음은 먼저 쓴 사람이 앞에 옵니다.
    people: [...people.values()].filter(p => p.job === j.name).map(p => ({ ...p, big: p.works.some(w => w.ais.length > 1) })).sort((a, b) => b.big - a.big || b.ais.length - a.ais.length || first(a) - first(b)),
  })).filter(j => j.people.length);
  const all = [...works.values()], q = result.question, soloBy = new Map();
  for (const p of people.values()) if (p.person && jobOf(p.job).solo) for (const ai of p.ais) soloBy.set(ai, (soloBy.get(ai) || 0) + 1);
  return {
    slug: q.slug, question: q.text, categories: q.categories || [], week: result.week_start, test,
    line: lastLine(hidden.size ? {...result,responses:result.responses.filter(r=>!r.omitLine)} : result, soloBy), credits,
    voices: [...voices.filter(v => !v.silent), ...voices.filter(v => v.silent)],
    works: all.length, solo: [...people.values()].reduce((n,p) => n + (p.person && jobOf(p.job).solo ? p.works.length : 0),0),
  };
}

export const peopleOf = film => film.credits.flatMap(c => c.people);
export const questionPage = film => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(film.slug)}`;
export const categoryPage = key => `https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}`;

// 주소로 글쓴이를 구별할 수 있는 개인 글만 지문으로 셉니다.
export const writers = film => peopleOf(film).filter(p => p.person && jobOf(p.job).solo);
