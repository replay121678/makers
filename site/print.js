// design/comp/print.js의 결을 주소 열쇠로 새깁니다. 좌표는 420 × 520입니다.
import { seedOf, ridgeField, reducedField, engrave } from './ridges.js';
export { seedOf };
export const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 결을 따라 2.1 단위로 얻은 점들을 부드러운 이차 곡선으로 줄입니다.
const point = (a, b = a) => `${Math.round((a.x + b.x) / 2) + 210} ${Math.round((a.y + b.y) / 2) + 260}`;
function curve(line) {
  let d = 'M' + point(line[0]) + 'Q';
  for (let i = 4; i < line.length - 6; i += 6) d += point(line[i]) + ' ' + point(line[i], line[i + 6]) + ' ';
  return d + point(line.at(-4)) + ' ' + point(line.at(-1));
}
// 되돌아오는 쪽은 읽는 방향으로 돌리고 꼭짓점의 양쪽에 한 글자 여백을 둡니다.
function readable(line) {
  const runs = [];
  let start = 0, sign = 0;
  for (let i = 1; i < line.length; i++) {
    const dx = line[Math.min(i+3,line.length-1)].x - line[Math.max(0,i-3)].x;
    if (Math.abs(dx)<1.5) continue;
    if (sign && Math.sign(dx)!==sign) {
      if (i-start>10) runs.push(line.slice(start,i-2));
      start = i+2;
    }
    sign = Math.sign(dx);
  }
  if (line.length-start>7) runs.push(line.slice(start));
  return runs.map(run=>run.at(-1).x<run[0].x ? run.reverse() : run);
}
const cache = new Map();
export function ridges(seed, count = 1) {
  if (!cache.has(seed)) {
    const paths = engrave(ridgeField(seed)).flatMap(readable).sort((a, b) => b.length - a.length);
    if (cache.size >= 128) cache.delete(cache.keys().next().value);
    cache.set(seed, paths.map(line => Object.defineProperty({ d: curve(line), length: line.length * 2.1 }, 'line', { value: line })));
  }
  // 긴 결을 먼저 놓고, 글이 늘면 짧은 결을 하나씩 더합니다.
  return selectRidges(cache.get(seed), count);
}
export function selectRidges(lines, count) {
  return lines.slice(0, Math.ceil(lines.length * .81) + Math.max(0, count - 1));
}
// 제목에는 낱말 사이의 막대로 쓴 자모(ㅣ, ㆍ)와 풀린 한글이 섞여 옵니다. 그림에서는 깨진 글자로 보이므로 붙이거나 뺍니다.
export const clean = text => String(text ?? '').normalize('NFC').replace(/[\u1100-\u11ff\u3131-\u318e\ua960-\ua97f\ud7b0-\ud7ff\ufffd]+/g, ' ').replace(/\s+/g, ' ').trim();
const wide = c => /[ilj.,:;'|!()]/.test(c) ? 3 : /[mwMW@]/.test(c) ? 7.2 : /[A-Z0-9]/.test(c) ? 5.4 : /[ -~]/.test(c) ? 5 : 7.8;
// 낱말을 자르지 않고, 먼저 새긴 글자와 닿는 자리는 비웁니다. 결이 만나는 곳에서 글자가 겹치면 자모가 풀린 것처럼 보입니다.
export function setWords(lines, words, covered = () => false) {
  const taken = new Map(), out = [];
  const cell = v => Math.floor(v / 9), at = (x, y) => cell(x) + 512 * cell(y);
  const free = (x, y) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const p of taken.get(at(x + i * 9, y + j * 9)) || []) if ((p.x - x) ** 2 + (p.y - y) ** 2 < 72) return false;
    return true;
  };
  let next = 0;
  for (const { line, length } of lines) {
    const row = [];
    for (let n = 3; n < length - 4; ) {
      const letters = [...words[next % words.length]], size = letters.reduce((sum, c) => sum + wide(c), 0);
      if (n + size > length - 2) break;
      let along = n;
      const spots = letters.map(c => { const p = line[Math.min(line.length - 1, Math.round((along + wide(c) / 2) / 2.1))]; along += wide(c); return p; });
      if (!spots.every(p => free(p.x, p.y) && !covered(p.x, p.y))) { n += 4.2; continue; }
      row.push({ word: letters.join(''), at: n, spots });
      next++; n += size + 4.6;
    }
    // 같은 줄의 이웃한 글자끼리는 닿아도 되므로 줄을 다 놓은 뒤에 적습니다.
    for (const { spots } of row) for (const p of spots) { const k = at(p.x, p.y); if (!taken.has(k)) taken.set(k, []); taken.get(k).push(p); }
    out.push(row);
  }
  return out;
}
// 띄어쓰기가 없는 긴 제목은 마지막에 한 글자만 남지 않게 고르게 나눕니다.
export function even(chars) {
  const parts = Math.ceil(chars.length / 12), size = Math.ceil(chars.length / parts);
  return Array.from({ length: parts }, (_, i) => chars.slice(i * size, (i + 1) * size).join(''));
}
// 사람 화면은 큰 이름을 활처럼 휘어 지문 위에 얹습니다. 그 밑에 깔릴 낱말은 잘려 보이므로 새기지 않습니다.
// 결의 점은 그림 한가운데가 0입니다. 이름의 활은 520×560 자리에 그리고, 지문은 420×520 자리에서 15도 돌려 겹칩니다(src/one.mjs와 app.css).
export const nameSize = name => Math.min(47, 423 / [...name].length);
export function underName(name) {
  const size = nameSize(name), k = 420 / 520, turn = -Math.PI / 12, arc = [];
  for (let i = 0; i <= 200; i++) {
    const t = i / 200, u = 1 - t, x = u * u * 38 + 2 * u * t * 224 + t * t * 488, y = u * u * 316 + 2 * u * t * 74 + t * t * 231;
    const dx = 2 * u * 186 + 2 * t * 264, dy = -2 * u * 242 + 2 * t * 157, d = Math.hypot(dx, dy);
    arc.push({ x: x + dy / d * size * .27, y: y - dx / d * size * .27, at: i ? arc[i - 1].at + Math.hypot(x - arc[i - 1].px, y - arc[i - 1].py) : 0, px: x, py: y });
  }
  const half = [...name].reduce((sum, c) => sum + (/[ -~]/.test(c) ? .62 : .98), 0) * size / 2, middle = arc.at(-1).at / 2;
  const spots = arc.filter(p => Math.abs(p.at - middle) <= half).map(p => {
    const x = p.x * k - 210, y = p.y * k + (520 - 560 * k) / 2 - 260;
    return { x: x * Math.cos(turn) - y * Math.sin(turn), y: x * Math.sin(turn) + y * Math.cos(turn) };
  });
  const reach = (size * .55 + 9) * k + 7;
  return (x, y) => spots.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < reach * reach);
}
export function printBody(seed, count, label, title, ink = '#bb2915', id = 'r', covered) {
  const text = [clean(label), clean(title)].filter(Boolean).join(' ') || '만든 사람들';
  // 띄어쓰기 없이 긴 제목은 결 하나에 다 들어가지 않으므로 열두 글자까지만 한 낱말로 봅니다.
  const words = text.split(' ').flatMap(w => [...w].length > 14 && /[^ -~]/.test(w) ? even([...w]) : [w]);
  const defs = [], type = [], lines = ridges(seed, count);
  for (const [i, row] of setWords(lines, words, covered).entries()) {
    const path = id + i;
    defs.push(`<path id="${path}" d="${lines[i].d}"/>`);
    if (row.length) type.push(`<text dy="2.5" opacity="${[.93,.76,1,.6,.85][i%5]}">${row.map(({ word, at }) => `<textPath xlink:href="#${path}" startOffset="${at.toFixed(1)}">${escape(word)}</textPath>`).join('')}</text>`);
  }
  return `<g fill="${ink}" font-family="Gothic A1, sans-serif" font-weight="800" font-size="7.5"><defs>${defs.join('')}</defs>${type.join('')}</g>`;
}
export const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1260" height="1560" viewBox="0 0 420 520">${body}</svg>`;
export const portrait = p => svg(printBody(seedOf(p.key), p.count, p.name, p.title, '#fff4da', 'r', p.big ? underName(p.name) : undefined));

// 작은 자국은 같은 중심과 흐름을 조금 성기게 따라갑니다.
const small = new Map();
export function stamp(ctx, seed, x, y, width, color) {
  const scale = width < 60 ? .36 : .64, key = seed + '-' + scale;
  if (!small.has(key)) {
    const path = new Path2D();
    for (const line of engrave(reducedField(ridgeField(seed), scale), scale)) {
      path.moveTo(line[0].x, line[0].y);
      for (const p of line) path.lineTo(p.x, p.y);
    }
    if (small.size >= 256) small.delete(small.keys().next().value);
    small.set(key, path);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((seed % 45 - 22) * Math.PI / 180);
  ctx.scale(width / 420 / scale, width / 420 / scale);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.setLineDash([10, 6, 5, 4, 20, 8]);
  ctx.lineWidth = width < 60 ? 5 : 4;
  ctx.stroke(small.get(key));
  ctx.restore();
}
