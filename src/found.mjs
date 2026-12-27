// 질문 하나에 돌아온 여러 답을 셉니다. 한 AI가 말한 이름을 다른 AI의 출처와 맞추지 않습니다.
import { siteOf, splitTitle, toUrl } from './people.mjs';
import { pieces } from './ko.mjs';

const skip = new Set(['portal', 'social', 'community', 'reference', 'media']);
const shared = new Set(['naver', 'google', 'apple', 'kakao', 'daum', 'amazon', 'coupang',
  'tistory', 'brunch', 'velog', 'medium', 'youtube', 'instagram', 'tiktok', 'facebook', 'reddit', 'wikipedia', 'genrank']);

export const branch = question => (question.categories?.[0] || '').split('-')[0];
const ask = q => ({ slug: q.slug, question: q.text ?? q.question, category: branch(q) });
const front = e => e.name && e.rank > 0 && e.rank <= 3;
const key = name => name.trim().toLowerCase();
const hostOf = url => url.hostname.replace(/\.$/, '').replace(/^(?:(?:www\d?|m|mobile|en|ko|kr)\.)+/, '');

function matches(entity, label) {
  return [entity.name, entity.slug].some(value => {
    const parts = value?.toLowerCase().match(/[a-z]+/g) || [];
    return parts.join('') === label || parts.some(part => part === label ||
      (part.length >= 5 && part.length > label.length * .6 && label.startsWith(part)));
  });
}

// 명단의 글에 표시할 때도 이 규칙 하나를 씁니다.
export function selfNames(entities, citation, url = toUrl(citation.url)) {
  // 정부와 지방자치단체의 누리집은 지명과 글자가 같을 뿐이라 세지 않습니다. seoul.go.kr과 행사 이름의 Seoul이 그랬습니다.
  if (!url || skip.has(citation.type) || /\.go\.kr\.?$/.test(url.hostname)) return [];
  const label = siteOf(url.hostname).split('.')[0];
  if (label.length < 4 || shared.has(label)) return [];
  return (entities || []).filter(e => front(e) && matches(e, label));
}

function* answers(results) {
  for (const { question, models, responses } of results) {
    const names = new Map((models || []).map(m => [m.model_id, m.name]));
    for (const r of responses) if (r.status === 'ok') {
      yield { q: ask(question), ai: names.get(r.model_id) || r.model_id, entities: r.entities || [], citations: r.citations || [] };
    }
  }
}

const source = (url, cite) => ({ host: hostOf(url), url: url.href, title: splitTitle(cite.title).title });
const count = (results, items) => ({
  questions: new Set(items.map(x => x.slug)).size, all: results.length, items,
});

export function selfHeld(results) {
  const groups = new Map();
  for (const { q, ai, entities, citations } of answers(results)) {
    for (const cite of citations) {
      const url = toUrl(cite.url);
      for (const { name, rank } of selfNames(entities, cite, url)) {
        const id = q.slug + '\n' + key(name);
        const item = groups.get(id) || { ...q, name, ...source(url, cite), ais: [], rank };
        if (!item.ais.includes(ai)) item.ais.push(ai);
        item.rank = Math.min(item.rank, rank);
        groups.set(id, item);
      }
    }
  }
  return count(results, [...groups.values()].sort((a, b) => b.ais.length - a.ais.length || a.rank - b.rank));
}

const choice = entities => entities.find(front)?.name || '';

// 같은 글을 읽거나 같은 질문에 출처를 달지 않았어도 꼽은 이름은 서로 다를 수 있습니다.
function mention(item, ai, entities) {
  if (item.ais.includes(ai)) return;
  const name = choice(entities);
  if (!item.ais.length) item.name = name;
  else if (name !== item.name) {
    item.choices ??= item.ais.map(ai => ({ ai, name: item.name }));
    item.name = '';
  }
  item.choices?.push({ ai, name });
  item.ais.push(ai);
}

export function wanderers(results, held = selfHeld(results)) {
  const omit = new Set(['genrank.com', ...held.items.map(item => siteOf(item.host))]);
  const hosts = new Map();
  for (const { q, ai, entities, citations } of answers(results)) {
    for (const cite of citations) {
      if (cite.type !== 'other') continue;
      const url = toUrl(cite.url);
      if (!url || omit.has(siteOf(url.hostname))) continue;
      const host = hostOf(url), questions = hosts.get(host) || new Map();
      const item = questions.get(q.slug) || { ...q, ...source(url, cite), ais: [] };
      if (item.url === url.href) mention(item, ai, entities);
      questions.set(q.slug, item);
      hosts.set(host, questions);
    }
  }
  const list = [];
  for (const [host, questions] of hosts) {
    // 여덟 줄만 보여도 여러 분야의 근거가 보이도록 갈래마다 한 질문씩 먼저 놓습니다.
    const first = new Map(), rest = [];
    for (const item of questions.values()) {
      if (item.category && !first.has(item.category)) first.set(item.category, item);
      else rest.push(item);
    }
    if (first.size >= 3) list.push({ host, questions: questions.size, categories: [...first.keys()], items: [...first.values(), ...rest] });
  }
  return list.sort((a, b) => b.categories.length - a.categories.length || b.questions - a.questions);
}

export function unsourced(results) {
  const questions = new Map(), byAI = new Map();
  for (const { q, ai, entities, citations } of answers(results)) {
    if (citations.length) continue;
    const item = questions.get(q.slug) || { ...q, ais: [] };
    if (!item.ais.includes(ai)) {
      mention(item, ai, entities);
      byAI.set(ai, (byAI.get(ai) || 0) + 1);
    }
    questions.set(q.slug, item);
  }
  return { ...count(results, [...questions.values()]), byAI: Object.fromEntries(byAI) };
}

export function empties(films, { max = Infinity } = {}) {
  return films.filter(f => f.solo <= 1).sort((a, b) => a.solo - b.solo || b.works - a.works).slice(0, max);
}

// 근거로 보여 줄 질문과 실제로 만들 대답 화면을 같은 차례로 고릅니다.
export function evidence(fact) {
  if (fact.id !== 'selfHeld') return fact.items.slice(0, 8);
  const first = new Map();
  for (const x of fact.items) if (!first.has(key(x.name))) first.set(key(x.name), x);
  return [...first.values()].slice(0, 8);
}

function oldest(prize, results, films) {
  const items = [], questions = new Map(results.map(r => [r.question.slug, r]));
  const bySlug = new Map(films.map(f => [f.slug, f]));
  for (const { item: w } of prize.winners) for (const f of w.films) {
    // 상에는 여러 대답의 AI가 모여 있으므로 이 질문에서 이 글을 읽은 AI만 적습니다.
    const film = bySlug.get(f.slug) || f;
    const work = film.credits.flatMap(c => c.people).flatMap(p => p.works).find(x => x.work === w.work);
    if (!work) continue;
    const item = { ...ask(film), writer: w.who.name, ais: [], url: w.url, title: w.title };
    const result = questions.get(film.slug);
    const picks = new Map();
    if (result) for (const { ai, entities } of answers([result])) picks.set(ai, entities);
    for (const ai of work.ais) mention(item, ai, picks.get(ai) || []);
    items.push(item);
  }
  return items;
}

export function discoveries({ results, films = [], awards }) {
  const held = selfHeld(results), [wide] = wanderers(results, held), none = unsourced(results);
  const list = [], names = new Set(held.items.map(x => key(x.name)));
  if (names.size >= 3) list.push({
    id: 'selfHeld', headline: `AI가 앞자리에 꼽은 ${pieces(names.size, '곳')}은 제 이름을 제가 받치고 있습니다`,
    how: 'AI가 처음 세 자리에 꼽은 곳 가운데 같은 답에서 그곳의 글을 읽은 경우를 찾아 같은 이름은 한 번만 세었습니다. 이름과 누리집 주소의 영문이 같은 것만 세었으므로 실제로는 더 많을 수 있습니다',
    items: held.items,
  });
  if (wide) list.push({
    id: 'wanderers', headline: `누리집 하나가 서로 다른 분야 ${pieces(wide.categories.length, '가지')}의 대답을 함께 받치고 있습니다`,
    how: '기타로 분류된 누리집마다 글을 읽은 질문을 큰 갈래로 묶었습니다. GenRank.com과 제 이름을 받친 곳을 빼고 가장 많은 갈래에 걸친 곳을 골랐습니다',
    items: wide.items,
  });
  if (none.questions) list.push({
    id: 'unsourced', headline: `질문 ${pieces(none.all, '개')} 가운데 ${pieces(none.questions, '개')}에는 아무 글도 대지 않은 답이 섞여 있습니다`,
    how: 'AI가 답했지만 출처를 하나도 달지 않은 경우를 찾았습니다. 한 질문에 그런 답이 여럿이어도 한 번만 세었습니다',
    items: none.items,
  });
  const prize = awards?.list?.find(p => p.name === '공로상');
  if (prize?.winners.length) {
    const items = oldest(prize, results, films);
    if (items.length) list.push({ id: 'old', headline: `${prize.winners[0].item.year}년에 쓴 글이 지금도 대답을 받치고 있습니다`, how: prize.how, items });
  }
  return list;
}
