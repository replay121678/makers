
const letters = s => s.replace(/보드\s*게임|\d+세\s*이상|[™®]/g, '').replace(/[^0-9a-z가-힣]/g, '');
export const edition = /^(주니어|키즈|컵스|클래식|딜럭스|디럭스|포켓몬|마블|익스트림)/;
export const plain = name => {
const s = name.replaceAll('™','').normalize('NFKC').toLowerCase();
return letters(s.replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (_, a, b) => edition.test(letters(a ?? b)) ? a ?? b : '')) || letters(s);
};
export const whole = name => letters(name.replaceAll('™','').normalize('NFKC').toLowerCase()).replaceAll('딜럭스', '디럭스');
const josa = /(이랑|이나|에서|으로|처럼|보다|랑|나|와|과|를|을|은|는|이|가|도|로|의)$/, tail = new RegExp('^'+josa.source.slice(0, -1));
const ends = /^(카드|보드|게임|클래식|정품|원목|한글|오리지널|\d)/;
const near = (a, b) => {
const [x, y] = [a, b].map(c => c.charCodeAt(0)-0xac00); if (Math.min(x, y) < 0 || Math.max(x, y) > 11171) return false;
return ((x/588|0) !== (y/588|0))+((x%588/28|0) !== (y%588/28|0))+(x%28 !== y%28) === 1;
};
export function find(text, names, read, area) {
const hits = [text, text.replace(/\([^)]*\)|\[[^\]]*\]/g, m => '('.repeat(m.length))].flatMap((t, i, [full]) => i && t === full ? [] : search(t, names, read));
hits.sort((x, y) => y.size-x.size);
const used = [];
for (const h of hits) if (!used.some(u => h.start < u.end && u.start < h.end)) used.push({ raw:text.slice(h.start, h.end), ...h });
const words = [...text.matchAll(/[0-9A-Za-z가-힣]+/g)].map(m => [m.index, m.index+m[0].length]);
for (const here of area ? [true, false] : [false]) for (let i = 0; i < words.length; i++) {
for (let k = Math.min(7, words.length-i); k > 0; k--) {
const start = words[i][0], end = words[i+k-1][1], raw = text.slice(start, end);
if (/[.!?:：,·/|\n]/.test(raw)) continue;
const p = plain(raw), name = [p, p.replace(josa, '')].find(n => n.length > 2 && Object.hasOwn(names.more, n) && (!here || names.more[n].some(l => names.libs[l].area === area)));
if (!name || used.some(u => start < u.end && u.start < end)) continue;
used.push({ name, start, end, how:'same', raw:name === p ? raw : raw.replace(josa, '') }); i += k-1; break;
}
}
return used.sort((x, y) => x.start-y.start).map(({ size, ...h }) => h);
}
function search(text, names, read) {
let s = ''; const at = [], open = [], hits = [], add = (key, a, b, how) => hits.push({ key, start:at[a], end:at[b-1]+1, size:b-a, how });
for (let i = 0, gap = true; i < text.length; i++) {
const c = text[i].normalize('NFKC').toLowerCase();
if (/^[0-9a-z가-힣]$/.test(c)) { s += c; at.push(i); open.push(gap); gap = false; } else gap = true;
}
open.push(true);
const packed = a => { let x = a, y = a+1; while (!open[x]) x--; while (!open[y]) y++; return y-x > 7 && /카드|보드|게임|원목/.test(s.slice(x, y)); };
for (const [key, source, how] of names.seek) for (const m of s.matchAll(new RegExp(source, 'g'))) {
const a = m.index, b = a+m[0].length, rest = s.slice(b);
if (m[0].length < 3 && !(open[a] && (open[b] || ends.test(rest) || edition.test(rest) || open[b+(tail.exec(rest)?.[0].length ?? .5)])) && !packed(a)) continue;
add(key, a, b, how === 'same' && edition.test(rest) ? 'edition' : how);
}
if (read) for (const [key, toy] of Object.entries(names.toys)) {
const n = plain(toy.name), gaps = new Set(); if (n.length < 4) continue;
toy.name.split(' ').reduce((i, w) => { gaps.add(i); return i+w.length; }, 0);
for (let a = 0; a+n.length <= s.length; a++) {
if (!open[a]) continue;
let off = 0; for (let i = 0; i < n.length && off < 2; i++) if (s[a+i] !== n[i]) off += near(s[a+i], n[i]) ? 1 : 2;
if (off === 1 && [...n].every((_, i) => !i || !open[a+i] || gaps.has(i))) add(key, a, a+n.length, edition.test(s.slice(a+n.length)) ? 'edition' : 'same');
}
}
return hits;
}
const won = /(?:(\d{1,3})\s*만\s*)?(?:(\d{1,3}(?:[,.]\d{3})+|\d{4,7})|(\d)\s*천)?\s*원|[₩￦#]\s*(\d{1,3}(?:,\d{3})+)/g;
const before = /(?:배송비?|택배비?|적립금?|포인트|쿠폰(?:\s*적용)?\s*(?:시|가)?|할인(?:액|금액)?|혜택가?|최대|월|당\s*약?|총.{0,8}|상품\s*금액|합계)[\s:+(-]*$/, after = /^\s*(?:이상|할인|적립|쿠폰|즉시)/;
const number = s => Number((s ?? '0').replace(/[,.]/g, ''));
const pricesIn = t => [...t.matchAll(won)].filter(m => !before.test(t.slice(0, m.index)) && !after.test(t.slice(m.index+m[0].length))).map(([, man, n, thousand, sign]) => number(man)*1e4+number(n ?? sign)+number(thousand)*1e3).filter(n => n >= 500 && n <= 2e6);
const part = /^\s*(?:[^\s]+\s+){0,2}(?:호환|교체용|리필|보관|케이스|파우치|슬리브)/;
const aside = /도착|배송|품절|재입고|쿠폰|할인|혜택|적립|옵션|선택|수량|담기|구매|후기|리뷰|평점|금액|가격|판매가|합계|주문|결제/;
const high = l => l.box[3]-l.box[1];
export function findInLines(lines, names, area) {
const out = [], read = new Set(), cost = lines.map(l => pricesIn(l.text));
for (let i = 0; i < lines.length; i++) {
if (read.has(i)) continue;
const block = [i], tall = high(lines[i]);
for (let j = i+1; j < lines.length; j++) {
const [x, y] = lines[j].box, last = lines[block.at(-1)];
if (!read.has(j) && !cost[j].length && Math.abs(x-lines[i].box[0]) < tall && y > last.box[1]+tall/2 && y-last.box[3] < tall*.9) { block.push(j); read.add(j); }
}
const text = block.map(j => lines[j].text).join(' ');
for (const h of find(text, names, true, area)) {
if (h.key && part.test(text.slice(h.end))) continue;
let n = 0, from = h.start; while (from > lines[block[n]].text.length) from -= lines[block[n++]].text.length+1;
const line = lines[block[n]], to = Math.min(line.text.length, from+h.end-h.start);
const a = line.at?.[from], b = line.at?.[to-1], half = a < b ? (b-a)/(to-from-1)/2 : high(line)/3;
out.push({ ...h, index:block[n], block, line, x0:Math.max(0, (a ?? line.box[0]+half)-half), x1:(b ?? line.box[2]-half)+half });
}
}
out.sort((a, b) => a.index-b.index || a.x0-b.x0);
const id = h => h.key ?? h.name, over = (a, b, room) => a.box[0] < b.box[2] && b.box[0] < a.box[2]+room, mid = l => (l.box[1]+l.box[3])/2;
const put = (h, first, list) => {
const tags = list.filter(l => l.box[1] >= first.box[1]-high(first)/2 && l.box[1]-first.box[1] < high(h.line)*2.2 && over(l, first, 0));
h.price = Math.min(...tags.flatMap(l => cost[lines.indexOf(l)])); h.low = Math.max(...tags.map(l => l.box[3])); h.from = first;
};
const priced = lines.filter((_, i) => cost[i].length);
for (const h of out) {
const tall = high(h.line), column = lines.filter(l => l.box[1] > h.line.box[1]+tall/2 && over(l, h.line, tall));
h.end = h.line.box[1]+tall*12;
for (const [i, l] of column.entries()) {
const gap = l.box[1]-(column[i-1] ?? h.line).box[3], other = gap > tall*1.5 && /[가-힣]{2}/.test(l.text) && !aside.test(l.text) && !priced.includes(l);
if (other || out.some(k => k.line === l && (k.block !== h.block || h.key && k.key))) { h.end = Math.min(h.end, l.box[1]); break; }
}
const near = [h.line, ...column].filter(l => priced.includes(l) && l.box[1] < h.end); if (!near.length) continue;
put(h, near[0], near);
const row = priced.filter(l => Math.abs(mid(l)-mid(h.from)) < tall*1.5), next = row.filter(l => l.box[0] > Math.max(h.from.box[2]+tall*3, h.line.box[0]+tall*4));
if (next.length || row.some(l => l.box[2]+tall*3 < h.line.box[0])) Object.assign(h, { grid:true, right:Math.min(...next.map(l => l.box[0]))-tall*.3 });
}
for (const h of out) {
if (h.price) continue;
const tall = high(h.line), side = priced.filter(l => l.box[0] > h.line.box[2]-tall && mid(l) > h.line.box[1]-tall*.3 && mid(l) < Math.min(h.end, mid(h.line)+tall*3.5) && !out.some(k => k.from === l) &&
!lines.some(t => t !== l && !priced.includes(t) && !aside.test(t.text) && /[가-힣]{2}/.test(t.text) && Math.abs(t.box[0]-l.box[0]) < tall && t.box[1] < l.box[1] && l.box[1]-t.box[3] < tall*3));
if (side.length) { const far = l => Math.abs(mid(l)-mid(h.line))+(l.box[0]-h.line.box[2])/6; put(h, side.reduce((a, b) => far(b) < far(a) ? b : a), side); }
}
if (new Set(out.map(id)).size === 1 && !out.some(h => h.price)) { const h = out.at(-1), big = priced.find(l => l.box[1] > h.line.box[1] && high(l) > high(h.line)*1.2); if (big) put(h, big, priced); }
const same = (h, k) => id(k) === id(h), kept = [];
for (const h of out) if (h.price ? !kept.some(k => same(h, k) && k.index === h.index) : !out.some(k => k.price && same(h, k)) && !kept.some(k => same(h, k))) kept.push(h);
return kept;
}
export const wide = (W, H) => W > 1100 || W > H;
export const beside = (h, w) => ({ ...h, grid:false, right:h.line.box[2]+high(h.line)*.3+w });
export function spot(h, lines, taken, W, w, t) {
const top = h.line.box[3]+t*.06, tall = high(h.line), right = Math.max(Math.min(h.right ?? W, W), w), left = right-w;
const over = (y, [x0, y0, x1, y1]) => Math.max(0, Math.min(right, x1)-Math.max(left, x0))*Math.max(0, Math.min(y+t, y1)-Math.max(y, y0));
const from = h.line.box[1]-t*(h.grid ? 1 : .2), end = h.grid ? h.low-t : Math.min(Math.max(top, (h.low ?? top+tall*2)+tall*2-t/2), Math.max(h.line.box[1], (h.end ?? Infinity)-t*.6));
const name = [h.x0 ?? h.line.box[0], h.line.box[1], h.x1 ?? h.line.box[2], h.line.box[3]];
let best = Math.min(top, end), least = Infinity;
for (let y = from; y <= end; y += tall/4) {
const cost = lines.reduce((n, l) => n+over(y, l.box)*(pricesIn(l.text).length ? 4 : 1), 0)+over(y, name)*3+taken.reduce((n, box) => n+over(y, box)*9, 0)+Math.abs(y-top)*w*.04;
if (cost < least) { least = cost; best = y; }
}
taken.push([left, best, right, best+t]);
return best;
}
export const title = call => call ? ['빌릴 수 있는지', '물어볼 말', '을 드립니다'] : ['빌릴 수 있는 것에', '노란 표', '가 붙습니다'];
export const wanted = (hits, names) => [...new Map(hits.map(h => [h.key ?? h.name, h.key && h.how !== 'edition' ? names.toys[h.key].name : h.raw])).values()];
export const phrase = list => (list.length > 1 ? list.join(', ')+' 가운데 지금 빌릴 수 있는 것이 있나요?' : list.length ? list[0]+' 지금 빌릴 수 있나요?' : '지금 빌릴 수 있는 장난감이 있나요?')+' 회원 가입은 어떻게 하나요?';
export function slip(hit, names, area) {
const [many, , quoted] = names.toys[hit.key]?.ai ?? [], ai = many ? `AI ${many}곳 ${quoted ? '말함' : '추천'}` : '';
if (names.calls?.[area]) return { name:'전화로 물어보기', note:hit.how === 'edition' ? '다른 판일 수 있음' : ai || '다른 동네 목록에 있음', href:'#call', sure:false };
const here = l => names.libs[l].area === area;
if (hit.key) {
const at = (names.toys[hit.key]?.at ?? []).filter(([l]) => here(l)).sort((a, b) => (b[2] === 'same')-(a[2] === 'same')); if (!at.length) return;
const [l, , how] = at[0], count = at.filter(a => a[2] === how).reduce((n, a) => n+a[1], 0);
return { lib:l, name:names.libs[l].name, note:how === 'edition' || hit.how === 'edition' ? '다른 판일 수 있음' : `목록에 ${count}개${ai && ', '+ai}`, href:`/${hit.key}/${area}/`, sure:true };
}
const l = (names.more[hit.name] ?? []).find(here);
if (l !== undefined) return { lib:l, name:names.libs[l].name, note:'같은 이름이 목록에 있음', href:names.libs[l].rule, sure:true };
const ask = names.libs.findIndex(x => x.area === area && x.find);
if (ask >= 0) return { lib:ask, name:names.libs[ask].name, note:'누리집에서 찾아보기', href:names.libs[ask].find.replace('{word}', encodeURIComponent(hit.name)), sure:false };
}
export function said(hits, names, area) {
return [...new Set(hits.filter(h => names.toys[h.key]?.ai).map(h => h.key))].map(key => {
const { name, at, ai:[many, i, quoted] } = names.toys[key], [slug, text, week] = names.asks[i], towns = [...new Set(at.map(([l]) => names.libs[l].area))], here = towns.includes(area);
const day = week === names.week ? '' : `${+week.slice(5, 7)}월 ${+week.slice(8)}일에 `;
return { name, text, here, many, href:`/${key}/${here ? area+'/' : ''}`, ask:'https://www.genrank.com/ko-kr/q/'+encodeURIComponent(slug),
told:`${day}AI ${many}곳이 ${quoted ? '말함' : '추천'}${here ? '' : towns.length ? `, ${towns.slice(0, 2).map(t => names.areas[t]).join(', ')}에 있음` : ''}` };
}).sort((a, b) => b.here-a.here || b.many-a.many);
}
const count = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export function sum(hits, names, area) {
const all = hits.map(h => [h, slip(h, names, area)]), call = names.calls?.[area], yes = all.filter(([, s]) => call ? s : s?.sure), town = names.areas[area];
const only = new Map();
for (const [h] of yes) only.set(h.key ?? h.name, Math.min(h.price ?? Infinity, only.get(h.key ?? h.name) ?? Infinity));
const priced = [...only.values()].filter(Number.isFinite), total = priced.reduce((n, p) => n+p, 0);
const many = `${count[only.size] ?? only.size} 가지를`, buy = total && `새로 사면 ${total.toLocaleString('ko-KR')}원`;
if (call) return { yes:0, ask:only.size, head:only.size ? `${many} 전화로 물어보세요` : '장난감 이름을 찾지 못했습니다',
told:only.size && `${buy ? buy+'입니다. ' : ''}목록을 맞춰 보지 못한 동네라 물어볼 말을 적었습니다.` };
const libs = [...new Set(yes.map(([, s]) => s.lib))], { fee, who } = names.libs[libs[0]] ?? {};
return { yes:only.size, total, priced:priced.length, who, ask:all.filter(([, s]) => s && !s.sure).length,
head:!only.size ? `${town}에서 빌릴 수 있는 이름을 찾지 못했습니다` : buy ? `${buy}, 빌리면 ${fee}` : `${many} ${town}에서 빌릴 수 있습니다` };
}
