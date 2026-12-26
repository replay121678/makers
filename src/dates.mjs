// 네이버 블로그 글의 번호는 시간 순서로 커집니다.
// 네이버 검색 API가 준 (번호, 쓴 날) 짝 사이에 끼는 번호만 그 사이의 날로 어림합니다.
const DAY = 86400e3;
const toTime = d => Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T00:00:00Z`);

// 짝 하나가 틀려도 순서가 깨진 것은 버립니다.
export function cleanPairs(pairs) {
  const seen = new Map();
  for (const [no, day] of pairs) if (/^\d{9,}$/.test(String(no)) && /^\d{8}$/.test(String(day)) && !Number.isNaN(toTime(String(day)))) seen.set(Number(no), toTime(String(day)));
  const all = [...seen].sort((a, b) => a[0] - b[0]);
  // 가장 긴 오름차순만 남깁니다.
  const tail = [], from = Array(all.length).fill(-1);
  all.forEach(([, t], i) => {
    let lo = 0, hi = tail.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (all[tail[mid]][1] <= t) lo = mid + 1; else hi = mid; }
    from[i] = lo ? tail[lo - 1] : -1;
    tail[lo] = i;
  });
  const out = [];
  for (let i = tail.length ? tail.at(-1) : -1; i >= 0; i = from[i]) out.push(all[i]);
  return out.reverse();
}

// 어림한 해가 틀릴 수 있으면 null입니다. need는 전체 짝의 수, gap은 두 짝 사이의 날수입니다.
export function yearOf(no, pairs, { need = 8, gap = 200, margin = 21 } = {}) {
  const n = Number(no), known = pairs.clean ? pairs.clean : cleanPairs(pairs);
  if (!Number.isFinite(n) || known.length < need) return null;
  let i = known.findIndex(([k]) => k >= n);
  if (i < 0) return null;
  if (known[i][0] === n) return new Date(known[i][1]).getUTCFullYear();
  if (i === 0) return null;
  const [a, ta] = known[i - 1], [b, tb] = known[i];
  const ya = new Date(ta).getUTCFullYear(), yb = new Date(tb).getUTCFullYear();
  if (ya === yb) return ya;
  if (tb - ta > gap * DAY) return null;
  const t = ta + (tb - ta) * (n - a) / (b - a), year = new Date(t).getUTCFullYear();
  // 해가 바뀌는 때와 가까우면 적지 않습니다.
  const same = [t - margin * DAY, t + margin * DAY].every(x => new Date(x).getUTCFullYear() === year);
  return same ? year : null;
}

// 신문은 주소에 날짜를 적는 곳이 많습니다. /2024/05/12/ 꼴만 읽습니다.
export function yearInUrl(url) {
  const m = /\/(20[0-2]\d)\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])(?:\/|$)/.exec(new URL(url).pathname);
  return m ? Number(m[1]) : null;
}
