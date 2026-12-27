// 화면마다 다른 공유 그림. SVG로 짜고 resvg로 PNG를 만듭니다.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EMPTY, FOUND, esc } from './html.mjs';
import { longDay } from './ko.mjs';
import { sentence, worksOf, sentencesOf, winnerOf } from './drawing.mjs';
import { arrange, cast, colors, tone, AWARDS, PAPER } from '../site/art.js';
import { typeset, stack } from '../site/layout.js';

const W = 1200, H = 630;
// 본명조 900의 한글과 공백은 각각 966, 247 단위입니다. 로마자는 넉넉하게 잡습니다.
const measure = s => [...s].reduce((a,c) => a + (/[가-힣]/.test(c) ? .966 :
  c === ' ' ? .247 : /[ilI.,:;'|!]/.test(c) ? .38 : /[MWmw@%]/.test(c) ? 1.12 :
  /[A-Z]/.test(c) ? .85 : /[ -~]/.test(c) ? .65 : 1), 0);
const fit = (text, size, width) => Math.min(size,width/measure(text));
function text(s,x,y,size,fill,center=false,serif=false) {
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${serif ? 'Noto Serif KR' : 'Gothic A1'}" font-weight="${serif ? 900 : 800}" font-size="${size}" text-anchor="${center ? 'middle' : 'start'}">${esc(s)}</text>`;
}
function figure(p,k,x,y,h,solo,empty=false) {
  const scale = h/1000, outline = k.d.slice(0,k.n);
  return `<g transform="translate(${x-k.hand*scale} ${y}) scale(${scale})">${empty
    ? `<path d="${outline}" fill="none" stroke="${p.ink}" stroke-width="8" stroke-dasharray="26 20"/>`
    : `<path d="${outline}" fill="${p.skin}"/><path d="${k.d}" fill="${solo ? p.one : p.line}" fill-rule="evenodd"/>`}</g>`;
}

function frame(p, inner, label, test, source='출처: GenRank.com') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="${p.ground}"/>
${text(label,46,57,fit(label,26,870),p.ink)}${text('만든 사람들',1004,57,27,p.ink)}
${inner}
${text(source,46,598,fit(source,21,860),p.ink)}
${test ? text('시험 자료',1064,598,20,p.ink) : ''}</svg>`;
}

function answer(film,home) {
  const p = colors[film.tone ?? tone(film.slug)], palm = 278, h = 260;
  const {lines,width,size} = typeset(sentence(film),1090,palm-92,measure,false);
  const row = arrange(worksOf(film),Math.max(1,Math.floor(width/(h*.21))));
  const left = (W-width)/2;
  const type = lines.map((s,i) => text(s,left,palm-size*(.13+1.12*(lines.length-i-1)), size,p.ink,false,true)).join('');
  const crowd = row.map(({person,work},i) => figure(p,person,left+(i+.5)*width/row.length,palm,h,work.solo)).join('');
  return frame(p,type+crowd,film.question,film.test,`${home ? '만든 사람들, ' : ''}${film.line?.ai || 'AI'}의 대답, 출처: GenRank.com`);
}
export const homeCard = film => answer(film,true);
export const filmCard = film => answer(film,false);

export function personCard(person,test) {
  const p = colors[tone(person.name)], palm = 273, [k] = cast([person.name]);
  const {size,blocks} = stack(sentencesOf(person).map(s=>s.text),900,palm-80,measure,70);
  let y = palm;
  const lines = blocks.map(b => {
    const part = b.lines.map((s,i) => text(s,600,y-size*(.13+1.14*(b.lines.length-i-1)),size,p.ink,true,true)).join('');
    y -= b.height;
    return part;
  });
  return frame(p,lines.join('') + figure(p,k,600,palm,300,true) +
    text(person.name,46,505,fit(person.name,86,475),p.one,false,true),
    `AI의 대답 ${person.weeks[0].films.length}편이 이 사람의 글을 읽었습니다`,test);
}

export function awardsCard(awards,test) {
  const p = colors[AWARDS];
  const list = [...awards.list, {name:'이름 없는 대답', winners:[]}];
  const figures = list.map((prize,i) => {
    const x = 50 + (i+.5)*1100/list.length, person = winnerOf(prize);
    const [k] = cast([person?.name || prize.name]);
    return text(prize.name,x,194,fit(prize.name,40,166),p.ink,true,true) +
      figure(p,k,x,200,266,true,!person) +
      (person ? text(person.name,x,507,fit(person.name,25,163),p.one,true) : '');
  });
  return frame(p,figures.join(''),`${longDay(awards.week)} 주 시상식`,test);
}

function weekly(site, title, heading, empty) {
  const p = colors[PAPER], palm = 286;
  const { lines, size } = typeset(heading,1080,190,measure,false);
  const type = lines.map((s,i) => text(s,600,palm-size*(.13+1.12*(lines.length-i-1)),size,p.ink,true,true)).join('');
  const row = cast(Array.from(title),true).map((k,i,all) =>
    figure(p,k,100+(i+.5)*1000/all.length,palm,248,i%3===0,empty && i%3===0)).join('');
  return frame(p,type+row,`${longDay(site.week)} 측정, ${title}`,site.test);
}
export const foundCard = (site, fact) => weekly(site,FOUND,fact?.headline || FOUND,false);
export const emptyCard = site => weekly(site,EMPTY,EMPTY,true);

let ready;
export async function painter({ fonts, dir = 'data/og' }) {
  const { initWasm, Resvg } = await import('@resvg/resvg-wasm');
  ready ??= readFile(fileURLToPath(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))).then(bytes=>initWasm(bytes));
  await ready;
  const fontBuffers = await Promise.all(fonts.map(f => readFile(f)));
  await mkdir(dir, { recursive: true });
  return async svg => {
    const file = join(dir, createHash('sha256').update(svg).digest('hex').slice(0, 20) + '.png');
    try { return await readFile(file); } catch {}
    const image = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Gothic A1' } });
    const rendered = image.render(), png = rendered.asPng();
    rendered.free();
    image.free();
    await writeFile(file, png);
    return png;
  };
}
