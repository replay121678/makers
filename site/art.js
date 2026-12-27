import { FOLK } from './folk.js';

// 바탕, 글자, 혼자 쓴 사람, 살갗, 판화의 잉크
export const colors = [
  ['#121212','#efe8d8','#ff5a2c','#efe8d8','#121212'],
  ['#ffc21a','#141414','#a8140c','#fffaf0','#141414'],
  ['#f6c500','#141414','#aa140c','#fffaf0','#141414'],
  ['#a8140c','#fffaf0','#ffd24b','#fffaf0','#a8140c'],
  ['#fffaf0','#141414','#d8321c','#f1ebdd','#141414'],
  ['#0c5543','#f5ecd4','#ffc21a','#f5ecd4','#0c5543'],
  ['#f1ebdd','#141414','#cb2918','#fffaf0','#141414'],
  ['#efe8d8','#121212','#0c5543','#fffaf0','#121212']
].map(([ground, ink, one, skin, line]) => ({ground, ink, one, skin, line}));

function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}
export const PAPER = 6, AWARDS = 5, OPEN = 0, FACTS = 1, SEARCH = 3;
export function tone(key) {
  const h = hash(key);
  return ((h ^ (h >>> 29)) >>> 0) % colors.length;
}

// 지난 주에만 있던 대답과 이번 주의 마지막 대답은 모두 첫 대답으로 이어집니다.
export function paletteOrder(keys, current = keys.length) {
  const out = [];
  for (const key of keys) {
    let n = tone(key);
    while (n === out.at(-1) || (out.length >= current - 1 && n === out[0])) n = (n + 1) % colors.length;
    out.push(n);
  }
  return out;
}

// alone이면 저마다 홀로 서는 자리라서 무리에 어울리는 사람은 부르지 않습니다.
export function cast(names, alone = names.length === 1) {
  const row = [];
  for (const name of names) {
    const first = hash(name) % FOLK.length, last = row.slice(Math.max(0,row.length - Math.max(1,FOLK.length-2)));
    let i = first;
    const step = FOLK.length % 7 ? 7 : 1;
    while (last.includes(FOLK[i]) || (alone && FOLK[i].crowd)) i = (i + step) % FOLK.length;
    row.push(FOLK[i]);
  }
  return row;
}

// 제 이름을 받친 곳마다 한 편씩 먼저 고른 뒤 혼자 쓴 글과 나머지 글을 섞습니다.
export function arrange(works, limit) {
  const byReads = (a,b) => b.reads - a.reads;
  const seen = new Set(), first = [], more = [];
  for (const w of works.filter(w => w.self).sort(byReads)) {
    const key = w.key || w.name;
    (seen.has(key) ? more : first).push(w);
    seen.add(key);
  }
  const n = Math.min(works.length, limit), held = first.concat(more).slice(0,n);
  const all = held.concat(works.filter(w => !w.self).sort(byReads));
  const own = all.filter(w => w.solo), other = all.filter(w => !w.solo);
  const solo = held.filter(w => w.solo).length;
  const take = Math.min(own.length, n-held.length+solo, Math.max(solo,Math.ceil(n*.55),n-other.length));
  let a = 0, b = 0;
  const row = Array.from({length:n}, (_,i) => {
    const first = a < take && (b === n-take || a/(i || 1) <= (take-a)/(n-i));
    return first ? own[a++] : other[b++];
  });
  const people = cast(row.map(w => w.name));
  return row.map((work,i) => ({work, person:people[i]}));
}

export function paths(k) {
  return `<path class="skin" d="${k.d.slice(0,k.n)}"/><path fill-rule="evenodd" d="${k.d}"/>`;
}
export function portraits(list) {
  const people = cast(list.map(x => x.name), true);
  return list.map((x, i) => figure(people[i], x.empty));
}
export const portrait = (name, empty = false) => portraits([{ name, empty }])[0];
function figure(k, empty) {
  return `<svg class="figure solo${empty ? ' out' : ''}" aria-hidden="true" viewBox="0 0 ${k.w} 1000">${paths(k)}</svg>`;
}

const shapes = new WeakMap();
export function paint(c, k, x, y, height, palette, solo, empty = false) {
  if (!shapes.has(k)) shapes.set(k,[new Path2D(k.d.slice(0,k.n)),new Path2D(k.d)]);
  const [skin,line] = shapes.get(k);
  c.save();
  c.translate(x, y);
  c.scale(height / 1000, height / 1000);
  c.translate(-k.hand, 0);
  if (empty) {
    c.strokeStyle = palette.one;
    c.setLineDash([26,20]);
    c.lineWidth = 9;
    c.stroke(skin);
  } else {
    c.fillStyle = palette.skin;
    c.fill(skin);
    c.fillStyle = solo ? palette.one : palette.line;
    c.fill(line, 'evenodd');
  }
  c.restore();
}
