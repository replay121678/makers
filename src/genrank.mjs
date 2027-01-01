// GenRank.com API v2를 읽습니다. 키는 환경 변수 GENRANK_API_KEY에서만 읽고 어디에도 적지 않습니다.
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const BASE = 'https://www.genrank.com/api/v2';

export class QuotaSpent extends Error { constructor(message) { super(message); this.name = 'QuotaSpent'; } }
export class ApiError extends Error { constructor(status, code, message) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; } }

export async function readJson(path, fallback = null) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
export async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path + '.part', JSON.stringify(value));
  await rename(path + '.part', path);
}

// 같은 디렉터리에서 대소문자 충돌이나 윈도 예약 이름이 생겨도 한 조각에 담습니다.
function component(text) {
  if (text && text === text.toLowerCase() && Buffer.byteLength(text) <= 160 &&
      !/[\\/:*?"<>|\x00-\x1f]|[. ]$|^~|^\.git$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(text)) return text;
  return '~' + createHash('sha256').update(text).digest('hex').slice(0,32);
}

const kst = now => new Date(now + 9 * 3600e3);

// 하루 몫과 1분 몫을 스스로 셉니다. 일요일(한국 시간)에는 참가작 키도 보통 키의 몫만 쓸 수 있습니다.
export class Meter {
  constructor({ file, perMinute = 30, perDay = 100, perMonth = 9500, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    Object.assign(this, { file, perMinute, perDay, perMonth, now, sleep, recent: [], state: null });
  }
  limits() {
    const sunday = kst(this.now()).getUTCDay() === 0;
    return { minute: sunday ? Math.min(10, this.perMinute) : this.perMinute, day: Math.min(sunday ? 95 : 100, this.perDay), month: this.perMonth };
  }
  async load() {
    this.state ??= (this.file && await readJson(this.file)) || {};
    const day = kst(this.now()).toISOString().slice(0, 10), month = day.slice(0, 7);
    if (this.state.month !== month) this.state = { month, monthUsed: 0 };
    if (this.state.day !== day) Object.assign(this.state, { day, used: 0 });
    return this.state;
  }
  async left() {
    const s = await this.load(), { day, month } = this.limits();
    return Math.max(0, Math.min(day - s.used, month - s.monthUsed));
  }
  async take(cost = 1) {
    if (await this.left() < cost) throw new QuotaSpent(`오늘 몫이 ${await this.left()}개 남아 ${cost}개를 읽지 않았습니다`);
    for (;;) {
      const now = this.now();
      this.recent = this.recent.filter(t => now - t < 60e3);
      if (this.recent.length < this.limits().minute) break;
      await this.sleep(this.recent[0] + 60e3 - now + 50);
    }
    this.recent.push(this.now());
    const s = await this.load();
    s.used += cost; s.monthUsed += cost;
    if (this.file) await writeJson(this.file, s);
  }
  // 서버가 알려 준 남은 몫이 더 적으면 그것을 따릅니다.
  async heed(headers) {
    const s = await this.load(), { day, month } = this.limits();
    const d = headers.get('x-quota-remaining'), m = headers.get('x-quota-month-remaining');
    if (d !== null && d !== '' && Number.isFinite(+d)) s.used = Math.max(s.used, day - +d);
    if (m !== null && m !== '' && Number.isFinite(+m)) s.monthUsed = Math.max(s.monthUsed, month - +m);
    if (this.file) await writeJson(this.file, s);
  }
}

// 주간 발행에는 요청한 주와 질문에 실제로 돌아온 정상 답이 필요합니다.
export function answered(r, week, slug) {
  return r?.week_start === week && !r.retry && !r.replaced_by && !r.question?.replaced_by && !!r.question?.slug && (r.requested_slug ?? r.question.slug) === slug &&
    typeof r.question.text === 'string' && !!r.question.text.trim() &&
    Array.isArray(r.responses) && r.responses.some(a => a?.status === 'ok' && typeof a.model_id === 'string' && a.model_id.trim() &&
      typeof a.response_text === 'string' && a.response_text.trim());
}

export function createClient({ key = process.env.GENRANK_API_KEY, dir = 'data', fetch = globalThis.fetch, meter, sleep = ms => new Promise(r => setTimeout(r, ms)), timeout = 25000, tries = 4, log = () => {} } = {}) {
  if (!key?.trim()) throw new Error('GENRANK_API_KEY가 없습니다. https://www.genrank.com/api-key 에서 받은 키를 환경 변수로 넣어 주십시오');
  meter ??= new Meter({ file: join(dir, 'quota.json'), sleep });

  async function get(path, params = {}, cost = 1) {
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries({ language: 'ko', ...params })) if (v !== undefined) url.searchParams.set(k, v);
    let trouble;
    for (let n = 0; n < tries; n++) {
      await meter.take(cost);
      let res;
      try {
        res = await fetch(url, { headers: { authorization: `Bearer ${key}`, accept: 'application/json' }, signal: AbortSignal.timeout(timeout) });
        await meter.heed(res.headers);
        if (res.ok) return { ...(await res.json()), stale: res.headers.get('x-genrank-stale') || undefined };
      } catch (e) {
        trouble = new ApiError(0, e.name === 'TimeoutError' ? 'SLOW' : 'OFFLINE', e.name === 'TimeoutError' ? `${timeout / 1000}초 안에 답이 오지 않았습니다` : '연결하지 못했습니다');
        log(`${path}: ${trouble.message}`);
        await sleep(1000 * 2 ** n);
        continue;
      }
      const body = await res.json().catch(() => ({}));
      if (res.status === 429 && body.code === 'QUOTA_EXCEEDED') {
        await meter.heed(new Headers({ 'x-quota-remaining': '0' }));
        throw new QuotaSpent('GenRank가 오늘 몫을 다 썼다고 알렸습니다');
      }
      trouble = new ApiError(res.status, body.code || String(res.status), body.error || `HTTP ${res.status}`);
      if (res.status !== 429 && res.status < 500) throw trouble;
      const wait = Number(res.headers.get('retry-after')) || body.retry_after_seconds || 2 ** n;
      log(`${path}: ${res.status}, ${wait}초 쉽니다`);
      await sleep(Math.min(wait, 120) * 1000);
    }
    throw trouble;
  }

  const file = (week, slug) => join(dir, 'raw', week, 'q', component(slug) + '.json');
  return {
    get, meter,
    async weeks() {
      const { runs = [] } = await get('/runs', { weeks: 4 });
      return [...new Set(runs.filter(r => r.status === 'completed' && (r.scope ?? 'national') === 'national'
        && /^\d{4}-\d\d-\d\d$/.test(r.week_start)).map(r => r.week_start))].sort().reverse();
    },
    async results(week, slugs) {
      const todo = [], failed = [];
      for (const slug of slugs) {
        if (!answered(await readJson(file(week, slug)), week, slug)) todo.push([slug]);
      }
      let saved = 0, batchSize = 10;
      while (todo.length) {
        const room = Math.min(batchSize, await meter.left());
        if (!room) return { saved, left: failed.length + todo.length };
        const batch = todo.splice(0, room);
        const ids = batch.map(chain => chain.at(-1));
        let body;
        try {
          body = await get('/questions/results', { slugs: ids.join(',') }, ids.length);
        } catch (e) {
          if (e instanceof QuotaSpent) return { saved, left: failed.length + todo.length + batch.length };
          if (!(e instanceof ApiError) || e.status === 401 || e.status === 403) throw e;
          // 사라진 질문 하나 때문에 묶음이 거절되면 각각 확인합니다.
          if (batch.length > 1) {
            if (![400,404,410].includes(e.status)) throw e;
            batchSize = 1;
            todo.unshift(...batch);
            continue;
          }
          failed.push(batch[0][0]);
          continue;
        }
        for (const chain of batch) {
          const slug = chain.at(-1), original = chain[0];
          const rows = (body.results || []).filter(r => r?.question?.slug === slug);
          const row = rows.find(r => r.question.replaced_by || r.replaced_by);
          const target = row?.question.replaced_by ?? row?.replaced_by ?? body.replaced_by?.[slug];
          if (target) {
            const next = typeof target === 'string' ? target : target.slug;
            if (typeof next === 'string' && next.trim() && !next.includes(',') && !chain.includes(next) && chain.length < 10) {
              todo.push([...chain, next]);
            } else failed.push(original);
            continue;
          }
          const result = rows.find(r => answered(r, week, slug));
          if (!result) { failed.push(original); continue; }
          // 캐시의 파일 이름은 최초 질문, 내용과 화면의 출처는 마지막 질문입니다.
          await writeJson(file(week, original), original === slug ? result : {...result, requested_slug:original});
          saved++;
        }
      }
      return failed.length ? { saved, left: failed.length, failed } : { saved, left: 0 };
    },
  };
}
