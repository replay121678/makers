// robots.txt를 먼저 읽고, 막혀 있으면 열지 않습니다. (RFC 9309)
export function parseRobots(text) {
  const groups = [];
  let agents = null, fresh = false;
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(?:#.*)?$/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === 'user-agent') {
      if (!agents || !fresh) groups.push(agents = { names: [], rules: [] });
      agents.names.push(value.toLowerCase());
      fresh = true;
    } else if (key === 'allow' || key === 'disallow') {
      fresh = false;
      if (agents && value) agents.rules.push({ allow: key === 'allow', path: value });
    }
  }
  return groups;
}

const matches = (rule, path) => {
  const end = rule.endsWith('$'), body = end ? rule.slice(0, -1) : rule;
  return new RegExp('^' + body.split('*').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (end ? '$' : '')).test(path);
};

export function allows(text, agent, path) {
  const groups = parseRobots(text), name = agent.toLowerCase().split('/')[0];
  let mine = groups.filter(g => g.names.some(n => n !== '*' && name.includes(n)));
  if (!mine.length) mine = groups.filter(g => g.names.includes('*'));
  let best = null;
  for (const rule of mine.flatMap(g => g.rules)) {
    if (matches(rule.path, path) && (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow))) best = rule;
  }
  return !best || best.allow;
}

// robots.txt와 상관없이 열지 않기로 정한 곳. 본문과 RSS가 막혀 있습니다.
const NEVER = new Set(['blog.naver.com', 'm.blog.naver.com', 'rss.blog.naver.com']);

// robots.txt를 확인한 뒤에만 여는 fetch. 열면 안 되는 곳은 null을 돌려줍니다.
export function politeFetch({ fetch = globalThis.fetch, agent = 'credits-reader/1.0', wait = 400, sleep = ms => new Promise(r => setTimeout(r, ms)), timeout = 10000 } = {}) {
  const rules = new Map(), last = new Map();
  const get = async url => {
    const host = new URL(url).host, gap = (last.get(host) ?? 0) + wait - Date.now();
    if (gap > 0) await sleep(gap);
    last.set(host, Date.now());
    return fetch(url, { headers: { 'user-agent': agent }, signal: AbortSignal.timeout(timeout), redirect: 'follow' });
  };
  return async url => {
    const u = new URL(url);
    if (NEVER.has(u.hostname)) return null;
    if (!rules.has(u.origin)) {
      rules.set(u.origin, (async () => {
        try {
          const res = await get(`${u.origin}/robots.txt`);
          if (res.ok) return await res.text();
          // 없으면 열어도 되고, 서버가 답하지 못하면 막힌 것으로 봅니다.
          return res.status >= 400 && res.status < 500 && res.status !== 429 ? '' : null;
        } catch { return null; }
      })());
    }
    const text = await rules.get(u.origin);
    if (text === null || !allows(text, agent, u.pathname + u.search)) return null;
    return get(url);
  };
}
