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
    cache.set(seed, paths.map(line => ({ d: curve(line), length: line.length * 2.1 })));
  }
  // 긴 결을 먼저 놓고, 글이 늘면 짧은 결을 하나씩 더합니다.
  return selectRidges(cache.get(seed), count);
}
export function selectRidges(lines, count) {
  return lines.slice(0, Math.ceil(lines.length * .81) + Math.max(0, count - 1));
}
export function printBody(seed, count, label, title, ink = '#bb2915', id = 'r') {
  const words = [...([label, title].filter(Boolean).join(' · ') || '만든 사람들') + '　'];
  const defs = [], type = [];
  let at = 0;
  for (const [i, {d, length}] of ridges(seed, count).entries()) {
    const path = id + i;
    defs.push(`<path id="${path}" d="${d}"/>`);
    let text = '';
    for (let n = 4; n < length; ) {
      const c = words[at++ % words.length];
      text += c;
      n += /[ -~]/.test(c) ? 4.3 : 7.8;
    }
    type.push(`<text dy="2.5" opacity="${[.93,.76,1,.6,.85][i%5]}"><textPath xlink:href="#${path}">${escape(text)}</textPath></text>`);
  }
  return `<g fill="${ink}" font-family="Gothic A1, sans-serif" font-weight="800" font-size="7.5"><defs>${defs.join('')}</defs>${type.join('')}</g>`;
}
export const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1260" height="1560" viewBox="0 0 420 520">${body}</svg>`;
export const portrait = p => svg(printBody(seedOf(p.key), p.count, p.name, p.title, '#fff4da'));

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
