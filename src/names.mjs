// 사람의 이름을 알아냅니다. 한 번 알아낸 이름은 다시 묻지 않습니다. 모르면 주소의 아이디를 씁니다.
import { politeFetch } from './robots.mjs';
import { splitTitle } from './people.mjs';

const text = s => String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&(lt|gt|quot|apos|nbsp|#39);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" })[e]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const inside = (xml, tag) => text(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1]);

export function readRss(xml) {
  const [head, ...items] = String(xml).split(/<item(?:\s[^>]*)?>/);
  return { name: inside(head, 'title'), posts: items.map(i => ({ url: inside(i, 'link'), title: inside(i, 'title'), date: Date.parse(inside(i, 'pubDate')) || null })) };
}

export function createNames({ store = {}, years = {}, pairs = [], fetch = globalThis.fetch, polite = politeFetch({ fetch }), naver = { id: process.env.NAVER_CLIENT_ID, secret: process.env.NAVER_CLIENT_SECRET }, now = Date.now, log = () => {} } = {}) {
  let asked = 0;
  const keep = (key, value) => { store[key] = { ...value, at: new Date(now()).toISOString().slice(0, 10) }; };
  // 못 알아낸 것도 30일 동안은 다시 묻지 않습니다.
  const known = key => store[key] && (store[key].name || now() - Date.parse(store[key].at) < 30 * 86400e3);

  async function youtube(credit) {
    const res = await polite(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${credit.video}`)}`);
    if (!res?.ok) return {};
    const body = await res.json(), id = decodeURIComponent(new URL(body.author_url).pathname.split('/').filter(Boolean).at(-1) || '').toLowerCase();
    return { name: text(body.author_name), id, title: text(body.title) };
  }
  async function tistory(credit) {
    const res = await polite(`https://${credit.id}.tistory.com/rss`);
    if (!res?.ok) return {};
    const { name, posts } = readRss(await res.text());
    for (const p of posts) {
      const no = p.url && open(new URL(p.url).pathname.replace(/^\/(m\/)?/, ''));
      if (no && p.date) years[`tistory/${credit.id}/${no}`] = new Date(p.date + 9 * 3600e3).getUTCFullYear();
    }
    return { name };
  }
  async function blog(credit) {
    if (!naver.id || !naver.secret) return null;
    const query = credit.title || credit.id;
    const res = await fetch(`https://openapi.naver.com/v1/search/blog.json?display=30&query=${encodeURIComponent(query)}`, { headers: { 'x-naver-client-id': naver.id, 'x-naver-client-secret': naver.secret }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    let found = {};
    for (const item of (await res.json()).items || []) {
      const m = /blog\.naver\.com\/([\w-]+)\/(\d+)/.exec(item.link || '');
      if (!m) continue;
      if (/^\d{8}$/.test(item.postdate)) pairs.push([m[2], item.postdate]);
      if (m[1].toLowerCase() === credit.id) {
        found = { ...found, name: text(item.bloggername) };
        if (m[2] === credit.work.split('/')[2]) keep(`title:${credit.work}`, { name: splitTitle(text(item.title)).title });
      }
    }
    return found;
  }

  const ways = { youtube, tistory, naver: blog };
  const open = t => { try { return decodeURIComponent(t); } catch { return t; } };
  return {
    store, years, pairs,
    get asked() { return asked; },
    async find(credit) {
      const key = credit.video ? credit.work : credit.person, way = ways[credit.place];
      if (!key || !way || known(key)) return store[key] || null;
      try {
        asked++;
        const got = await way(credit);
        if (got === null) return null;
        keep(key, got);
        return store[key];
      } catch (e) { log(`${key}: 이름을 알아내지 못했습니다 (${e.name})`); return null; }
    },
  };
}
