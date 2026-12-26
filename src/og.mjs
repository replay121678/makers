// 화면마다 다른 공유 그림. SVG로 짜고 resvg로 PNG를 만듭니다.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, TAGLINE } from './html.mjs';
import { longDay, pieces } from './ko.mjs';
import { grain } from '../site/beam.js';

const W = 1200, H = 630, INK = '#e8e4da', SOFT = '#a7a196', DIM = '#8b867b';
const wide = c => (/[ -~]/.test(c) ? (/[ilI.,:;'|! ]/.test(c) ? .3 : /[A-Zmw@%]/.test(c) ? .72 : .55) : 1);
const width = (s, size) => [...s].reduce((n, c) => n + wide(c), 0) * size;

function fold(text, size, max, lines = 3) {
  const out = [''];
  for (const word of text.split(' ')) {
    const next = out.at(-1) ? out.at(-1) + ' ' + word : word;
    if (width(next, size) <= max || !out.at(-1)) out[out.length - 1] = next; else out.push(word);
  }
  if (out.length > lines) { out.length = lines; out[lines - 1] += '…'; }
  // 마지막 줄에 낱말 하나만 남지 않게 두 줄의 길이를 맞춥니다.
  if (out.length === 2) {
    const words = text.split(' ');
    let best = out;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...two.map(t => width(t, size)));
      if (w <= max && w < Math.max(...best.map(t => width(t, size)))) best = two;
    }
    return best;
  }
  return out;
}
const cut = (s, size, max) => { let t = s; while (width(t, size) > max && t.length > 1) t = t.slice(0, -1); return t === s ? s : t.trimEnd() + '…'; };
const text = (s, x, y, size, { font = 'Gothic A1', fill = INK, weight = 400, anchor = 'start', opacity = 1 } = {}) => `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" opacity="${opacity}">${esc(s)}</text>`;
const serif = { font: 'Gowun Batang' };

// 화면과 같은 영사기의 빛. rays: [글자의 밑줄 y, 글자 크기, 세기]
const AXIS = 470, LENS = [84, 330], n1 = n => n.toFixed(1);
function beam(rays) {
  const [x, y] = LENS, k = 1.55, end = x + (AXIS - 6 - x) * k;
  const stop = list => list.map(([o, a]) => `<stop offset="${o}" stop-color="#fff0d4" stop-opacity="${a}"/>`).join('');
  const rays2 = rays.flatMap(([base, size, power], i) => grain(i * 31 + 7).map(([p, q, a]) => { const top = base - size * .86, h = size * 1.06, at = s => n1(y + (top + h * s - y) * k); return `<path d="M${x} ${y - .8}L${n1(end)} ${at(p)}L${n1(end)} ${at(q)}L${x} ${y + .8}Z" fill="url(#ray)" opacity="${Math.min(1, power * a).toFixed(2)}"/>`; }));
  return `<defs><radialGradient id="ray" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${n1((AXIS - x) * k)}">${stop([[0, 1], [.05, .62], [.2, .4], [.45, .28], [.64, .2], [.8, .07], [1, 0]])}</radialGradient><radialGradient id="lens">${stop([[0, 1], [.05, .8], [.12, .34], [.4, .1], [1, 0]])}</radialGradient></defs>${rays2.join('')}<circle cx="${x}" cy="${y}" r="104" fill="url(#lens)"/>`;
}

function frame(inner, test, rays = []) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#050505"/>${beam(rays)}${inner}${test ? text('시험 자료', W - 60, 74, 22, { fill: DIM, anchor: 'end' }) : ''}</svg>`;
}
const mark = text('만든 사람들', 60, 76, 26, { ...serif, fill: SOFT });

export const homeCard = test => frame(text('만든 사람들', AXIS, 316, 100, serif) + TAGLINE.replace('끝나면 ', '끝나면\n').split('\n').map((l, i) => text(l, AXIS, 396 + i * 48, 31, { fill: SOFT })).join(''), test, [[316, 100, 1.2]]);

// 이름이 아래에서 올라오는 순간. 아래로 갈수록 어둡습니다.
export function filmCard(film) {
  const lines = fold(film.question, 52, 670, 2), top = lines.length > 1 ? 190 : 226;
  const rows = film.credits.flatMap(c => c.people.slice(0, 2).map((p, i) => [i ? '' : c.job, p.name])).slice(0, 5), start = top + lines.length * 70 + 36;
  return frame(mark + lines.map((l, i) => text(l, AXIS, top + i * 70, 52, serif)).join('')
    + rows.map(([job, name], i) => { const o = [1, .82, .56, .32, .14][i], y = start + i * 58; return text(job, AXIS - 34, y, 25, { fill: SOFT, anchor: 'end', opacity: o }) + text(cut(name, 34, 660), AXIS, y, 34, { weight: 600, opacity: o }); }).join(''), film.test, rows.map((r, i) => [start + i * 58, 34, [1.1, .9, .6, .32, .12][i]]));
}
export function personCard(p, film, job, test) {
  const size = Math.max(40, Math.min(88, Math.floor(670 / width(p.name, 1))));
  return frame(mark + text(job, AXIS, 330 - size - 18, 28, { fill: SOFT }) + text(cut(p.name, size, 670), AXIS, 330, size, { weight: 600 })
    + fold(film.question, 34, 670, 2).map((l, i) => text(l, AXIS, 410 + i * 50, 34, { ...serif, fill: SOFT })).join('')
    + text('출처: GenRank.com', AXIS, 562, 22, { fill: DIM }), test, [[330, size, 1.3]]);
}
export function awardsCard(a, test) {
  const won = a.list.filter(x => x.winners.length).slice(0, 4).map(x => [x.name, (x.kind === 'people' ? x.winners[0].item : x.winners[0].item.who).name]);
  const rows = won.length ? won : [['이름이 오른 글', pieces(a.works)]];
  return frame(mark + text('시상식', AXIS, 214, 74, serif) + text(`${longDay(a.week)} 주`, AXIS, 268, 28, { fill: SOFT })
    + rows.map(([n, who], i) => text(n, AXIS - 34, 366 + i * 58, 25, { fill: SOFT, anchor: 'end' }) + text(cut(who, 34, 660), AXIS, 366 + i * 58, 34, { weight: 600 })).join(''), test, [[214, 74, .8], ...rows.map((r, i) => [366 + i * 58, 34, 1])]);
}

export async function painter({ fonts, dir = 'data/og' }) {
  const { initWasm, Resvg } = await import('@resvg/resvg-wasm');
  await initWasm(await readFile(fileURLToPath(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))));
  const fontBuffers = await Promise.all(fonts.map(f => readFile(f)));
  await mkdir(dir, { recursive: true });
  return async svg => {
    const file = join(dir, createHash('sha256').update(svg).digest('hex').slice(0, 20) + '.png');
    try { return await readFile(file); } catch {}
    const png = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Gothic A1' } }).render().asPng();
    await writeFile(file, png);
    return png;
  };
}
