// 이름을 맞추는 규칙입니다. 누리집을 지을 때와 브라우저에서 함께 씁니다.
const letters = s => s.replace(/보드\s*게임|\d+세\s*이상|[™®]/g, '').replace(/[^0-9a-z가-힣]/g, '');
export const edition = /^(주니어|키즈|컵스|클래식|딜럭스|디럭스|포켓몬|마블|익스트림)/;
// 괄호 속 설명, 「보드게임」, 권장 나이, 빈칸은 이름으로 치지 않습니다. 「보드게임(젠가)」처럼 괄호 안에만 이름이 있으면 그것을 씁니다.
export const plain = name => {
  const s = name.replaceAll('™','').normalize('NFKC').toLowerCase();
  return letters(s.replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (_, a, b) => edition.test(letters(a ?? b)) ? a ?? b : '')) || letters(s);
};
// 괄호 속 말까지 넣은 이름입니다. 목록의 「할리갈리[디럭스]」는 답의 「할리갈리 딜럭스」와 같습니다.
export const whole = name => letters(name.replaceAll('™','').normalize('NFKC').toLowerCase()).replaceAll('딜럭스', '디럭스');

const josa = /(이랑|이나|에서|으로|처럼|보다|랑|나|와|과|를|을|은|는|이|가|도|로|의)$/;
// 두 글자 이름은 「언젠가」의 「젠가」처럼 다른 말에 묻히기 쉬워, 앞이 띄어 있고 뒤에도 이름이 끝났을 때만 씁니다.
const ends = /^(카드|보드|게임|클래식|정품|원목|한글|오리지널|\d)/;

// 그림에서는 「텀블링」이 「팀블링」으로 읽히기도 합니다. 두 글자가 첫소리, 가운뎃소리, 끝소리 가운데 하나만 다른지 봅니다.
const near = (a, b) => {
  const [x, y] = [a, b].map(c => c.charCodeAt(0)-0xac00); if (Math.min(x, y) < 0 || Math.max(x, y) > 11171) return false;
  return ((x/588|0) !== (y/588|0))+((x%588/28|0) !== (y%588/28|0))+(x%28 !== y%28) === 1;
};
// 글 한 덩어리에서 장난감 이름을 찾습니다. start와 end는 글에서의 자리입니다. read는 그림에서 읽은 글일 때 참입니다.
export function find(text, names, read) {
  let s = ''; const at = [], open = [];
  for (let i = 0, gap = true; i < text.length; i++) {
    const c = text[i].normalize('NFKC').toLowerCase();
    if (/^[0-9a-z가-힣]$/.test(c)) { s += c; at.push(i); open.push(gap); gap = false; } else gap = true;
  }
  open.push(true); at.push(text.length);
  const hits = [];
  for (const [key, source, how] of names.seek) for (const m of s.matchAll(new RegExp(source, 'g'))) {
    const a = m.index, b = a+m[0].length, rest = s.slice(b);
    if (m[0].length < 3 && !(open[a] && (open[b] || ends.test(rest) || edition.test(rest) || josa.test(rest.slice(0, 1))))) continue;
    hits.push({ key, a, b, how:how === 'same' && edition.test(rest) ? 'edition' : how });
  }
  // 띄어 쓴 네 글자 넘는 이름은 한 글자를 잘못 읽었어도 찾습니다.
  if (read) for (const [key, toy] of Object.entries(names.toys)) {
    const n = plain(toy.name); if (n.length < 4) continue;
    for (let a = 0; a+n.length <= s.length; a++) {
      if (!open[a]) continue;
      let off = 0; for (let i = 0; i < n.length && off < 2; i++) if (s[a+i] !== n[i]) off += near(s[a+i], n[i]) ? 1 : 2;
      if (off === 1) hits.push({ key, a, b:a+n.length, how:edition.test(s.slice(a+n.length)) ? 'edition' : 'same' });
    }
  }
  hits.sort((x, y) => (y.b-y.a)-(x.b-x.a));
  const used = [];
  for (const h of hits) if (!used.some(u => h.a < u.b && u.a < h.b)) used.push(h);
  // 선반에 없는 이름은 목록의 줄과 처음부터 끝까지 같을 때만 씁니다.
  const words = [...text.matchAll(/[0-9A-Za-z가-힣]+/g)].map(m => [m.index, m.index+m[0].length]);
  for (let i = 0; i < words.length; i++) for (let k = Math.min(7, words.length-i); k > 0; k--) {
    const from = words[i][0], to = words[i+k-1][1], raw = text.slice(from, to);
    if (/[.!?:：,·/|\n]/.test(raw)) continue;
    const p = plain(raw), name = [p, p.replace(josa, '')].find(n => n.length > 2 && Object.hasOwn(names.more, n));
    if (!name) continue;
    const a = at.indexOf(from), b = at.findIndex(x => x >= to);
    if (!used.some(u => a < u.b && u.a < b)) used.push({ name, a, b, how:'same' });
    i += k-1; break;
  }
  return used.sort((x, y) => x.a-y.a).map(({ a, b, ...h }) => ({ ...h, start:at[a], end:at[b-1]+1 }));
}

const won = /(\d{1,3}(?:[,.]\d{3})+|\d{4,7})\s*원/g, notPrice = /배송비|배송\s*\d|적립|쿠폰|최대|이상|당\s*\d|[(（].*당/;
const pricesIn = t => notPrice.test(t) ? [] : [...t.matchAll(won)].map(m => Number(m[1].replace(/[,.]/g, ''))).filter(n => n >= 500 && n <= 2e6);
const high = l => l.box[3]-l.box[1];
// 캡처에서 읽은 줄들에서 이름과 그 물건의 값을 찾습니다. 줄이 바뀌어 잘린 이름은 아랫줄과 이어서 봅니다.
export function findInLines(lines, names) {
  const out = [];
  for (let i = 0; i < lines.length;) {
    let j = i+1;
    while (j < lines.length && Math.abs(lines[j].box[0]-lines[i].box[0]) < high(lines[i]) && lines[j].box[1]-lines[j-1].box[3] < high(lines[i])*.9 && !pricesIn(lines[j].text).length) j++;
    const block = lines.slice(i, j), text = block.map(l => l.text).join(' ');
    for (const h of find(text, names, true)) {
      let n = 0, from = h.start; while (from > block[n].text.length) from -= block[n++].text.length+1;
      const line = block[n], to = Math.min(line.text.length, from+h.end-h.start);
      // at은 글자의 가운데이므로 반 글자씩 넓힙니다.
      const a = line.at?.[from], b = line.at?.[to-1], half = a < b ? (b-a)/(to-from-1)/2 : high(line)/3;
      out.push({ ...h, index:i+n, line, x0:Math.max(0, (a ?? line.box[0]+half)-half), x1:(b ?? line.box[2]-half)+half });
    }
    i = j;
  }
  // 값은 이름과 같은 세로줄에서, 다음 상품이 나오기 전까지만 찾습니다. 상자 그림에 적힌 이름이나 찾기 칸의 말에는 값이 붙지 않습니다.
  const id = h => h.key ?? h.name, below = (h, l) => l.box[0] < h.line.box[2] && h.line.box[0] < l.box[2]+high(h.line);
  for (const h of out) {
    const tall = high(h.line), next = out.find(n => n.index > h.index && below(h, n.line))?.index ?? lines.length;
    const near = lines.slice(h.index, next).filter(l => below(h, l) && l.box[1]-h.line.box[1] < tall*12), first = near.findIndex(l => pricesIn(l.text).length);
    // 지운 정가와 파는 값이 잇달아 적혀 있으면 낮은 쪽이 파는 값입니다.
    const tags = first < 0 ? [] : near.slice(first).filter(l => l.box[1]-near[first].box[1] < tall*2.2 && pricesIn(l.text).length);
    if (tags.length) { h.price = Math.min(...tags.flatMap(l => pricesIn(l.text))); h.low = tags.at(-1).box[3]; }
  }
  // 값이 붙은 이름이 있으면 찾기 칸이나 설명에 거듭 나온 같은 이름에는 표를 붙이지 않습니다.
  const same = (h, k) => id(k) === id(h), kept = [];
  for (const h of out) if (h.price ? !kept.some(k => same(h, k) && k.index === h.index) : !out.some(k => k.price && same(h, k)) && !kept.some(k => same(h, k))) kept.push(h);
  return kept;
}

// 표가 이름의 오른쪽 아래에서 글자, 특히 값을 가장 덜 가리는 높이를 고릅니다. 다음 상품까지 내려가지는 않습니다. w와 t는 표의 너비와 높이입니다.
export function spot(h, lines, taken, W, w, t) {
  const top = h.line.box[3]+t*.06, tall = high(h.line), left = W-w;
  const over = (y, [x0, y0, x1, y1]) => Math.max(0, Math.min(W, x1)-Math.max(left, x0))*Math.max(0, Math.min(y+t, y1)-Math.max(y, y0));
  let best = top, least = Infinity;
  for (let y = h.line.box[1]-t*.2, end = Math.max(top, (h.low ?? top+tall*2)+tall*2-t/2); y <= end; y += tall/4) {
    const cost = lines.reduce((n, l) => n+over(y, l.box)*(l === h.line || pricesIn(l.text).length ? 4 : 1), 0)+taken.reduce((n, a) => n+over(y, [left, a, W, a+t])*9, 0)+Math.abs(y-top)*w*.04;
    if (cost < least) { least = cost; best = y; }
  }
  return best;
}

// 찾은 이름 하나에 붙일 표입니다. 이 동네에서 빌릴 수 없으면 아무것도 돌려주지 않습니다.
export function slip(hit, names, area) {
  const here = l => names.libs[l].area === area;
  if (hit.key) {
    const at = (names.toys[hit.key]?.at ?? []).filter(([l]) => here(l)).sort((a, b) => (b[2] === 'same')-(a[2] === 'same')); if (!at.length) return;
    const [l, , how] = at[0], count = at.filter(a => a[2] === how).reduce((n, a) => n+a[1], 0);
    return { lib:l, name:names.libs[l].name, note:how === 'edition' || hit.how === 'edition' ? '다른 판일 수 있음' : `목록에 ${count}개`, href:`/${hit.key}/${area}/`, sure:true };
  }
  const l = (names.more[hit.name] ?? []).find(here);
  if (l !== undefined) return { lib:l, name:names.libs[l].name, note:'같은 이름이 목록에 있음', href:names.libs[l].rule, sure:true };
  // 서울장난감도서관은 목록을 내려받게 하지 않으므로, 다른 동네에 있는 이름이면 그 누리집에서 찾아보게 합니다.
  const ask = names.libs.findIndex(x => x.area === area && x.find);
  if (ask >= 0) return { lib:ask, name:names.libs[ask].name, note:'누리집에서 찾아보기', href:names.libs[ask].find.replace('{word}', encodeURIComponent(hit.name)), sure:false };
}
// 찾은 이름 가운데 AI가 추천한 것과, 그 답이 나온 GenRank.com의 질문입니다. 이 동네에 없으면 어느 동네에 있는지 적습니다.
export function said(hits, names, area) {
  return [...new Set(hits.filter(h => names.toys[h.key]?.ai).map(h => h.key))].map(key => {
    const { name, at, ai:[many, i, quoted] } = names.toys[key], [slug, text, week] = names.asks[i], towns = [...new Set(at.map(([l]) => names.libs[l].area))], here = towns.includes(area);
    const day = week === names.week ? '' : `${+week.slice(5, 7)}월 ${+week.slice(8)}일에 `;
    return { name, text, here, many, href:`/${key}/${here ? area+'/' : ''}`, ask:'https://www.genrank.com/ko-kr/q/'+encodeURIComponent(slug),
      told:`${day}AI ${many}곳이 ${quoted ? '말함' : '추천'}${here ? '' : towns.length ? `, ${towns.slice(0, 2).map(t => names.areas[t]).join('와 ')}에 있음` : ''}` };
  }).sort((a, b) => b.here-a.here || b.many-a.many);
}
const count = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
// 표를 모두 붙인 뒤의 한마디입니다. 값은 캡처에서 읽은 것만 더합니다.
export function sum(hits, names, area) {
  const all = hits.map(h => [h, slip(h, names, area)]), yes = all.filter(([, s]) => s?.sure), town = names.areas[area];
  const only = new Map();
  // 같은 물건이 여럿 보이면 하나만, 가장 싼 값으로 셉니다.
  for (const [h] of yes) only.set(h.key ?? h.name, Math.min(h.price ?? Infinity, only.get(h.key ?? h.name) ?? Infinity));
  const priced = [...only.values()].filter(Number.isFinite), total = priced.reduce((n, p) => n+p, 0);
  const libs = [...new Set(yes.map(([, s]) => s.lib))], { fee, who } = names.libs[libs[0]] ?? {};
  return { yes:only.size, total, priced:priced.length, who, ask:all.filter(([, s]) => s && !s.sure).length,
    head:!only.size ? `${town}에서 빌릴 수 있는 이름을 찾지 못했습니다` : total ? `새로 사면 ${total.toLocaleString('ko-KR')}원, 빌리면 ${fee}` : `${count[only.size] ?? only.size} 가지를 ${town}에서 빌릴 수 있습니다` };
}
