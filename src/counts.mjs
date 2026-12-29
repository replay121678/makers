import { credit } from './films.mjs';
import { jobOf } from './people.mjs';

// 인용 주소와 대답 본문은 구분합니다. 한 대답 안에서 같은 이름은 한 번만 셉니다.
const words = text => text.toLowerCase().split(/[^a-z0-9가-힣_.-]+/u).map(word => word.replace(/[.]+$/, ''));

// 글쓴이와 회사를 같은 잣대로 셉니다. 대답이 출처로 쓴 곳의 이름이 그 대답의 글에도 나올 때만 불린 것입니다.
// 주소와 링크 글에만 나온 이름은 빼고, 영어 이름은 대소문자까지 같은 온전한 낱말일 때만 셉니다. TIME이나 Make가 보통 낱말에 걸리지 않게 합니다.
const plain = text => String(text || '').replace(/\]\([^)]*\)/g, '] ').replace(/https?:\/\/[^\s)\]>"']+/g, ' ')
  .replace(/\b[\w.-]+\.(?:com|net|kr|org|co|io|me|tv|ai|edu|gov)(?:\/[^\s)\]]*)?/gi, ' ');
const tight = text => String(text || '').toLowerCase().replace(/[\s._\-|()[\]「」]/g, '');
export function calls(text, name) {
  if (tight(name).length < 2 || /\.[a-z]{2,}$/i.test(name) || !tight(text).includes(tight(name))) return false;
  return /[가-힣]/.test(name) || new RegExp(`(^|[^A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`).test(text);
}
// 영상을 올린 채널은 회사인지 개인인지 알 수 없어 어느 쪽으로도 세지 않습니다.
const institution = p => p.person && p.job !== '촬영' && !jobOf(p.job)?.solo;
export function measure(results, ctx) {
  const wall = new Map(), companies = new Map(), called = new Map(), ais = new Set();
  let answers = 0, citations = 0, named = 0, orgsNamed = 0;
  for (const { question, responses, models } of results) {
    const names = new Map(models?.map(m => [m.model_id, m.name]));
    for (const r of responses) {
      if (r.status !== 'ok') continue;
      answers++;
      const ai = names.get(r.model_id) || r.model_id, text = plain(r.response_text), body = words(text);
      ais.add(ai);
      const orgs = new Map(), works = new Set();
      let found = false;
      for (const c of r.citations || []) {
        const p = credit(c, ctx);
        if (!p) continue;
        if (institution(p) && !orgs.has(p.name)) orgs.set(p.name, p);
        if (p.job !== '각본' || !p.person || works.has(p.work)) continue;
        citations++;
        works.add(p.work);
        wall.set(p.person, p.name);
        const id = p.id.toLowerCase().replace(/^@/, '');
        if (id && body.some(word => word === id ||
          ['의','은','는','이','가','을','를','님'].some(end => word === id + end))) {
          if (!called.has(p.person)) called.set(p.person, question.slug);
          found = true;
        }
      }
      if (found) named++;
      for (const [name, work] of orgs) {
        if (!calls(text, name)) continue;
        orgsNamed++;
        const row = companies.get(name) || { name, count: 0, slug: question.slug, question: question.text, ai, work };
        row.count++;
        companies.set(name, row);
      }
    }
  }
  const orgs = [...companies.values()].sort((a, b) => b.count - a.count);
  return { people: wall.size, wall, orgs, orgsNamed, called: called.size, calledIn: called, named, questions: results.length, citations, answers, ais: ais.size };
}
