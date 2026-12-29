import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { longDay } from './ko.mjs';
import { jobOf } from './people.mjs';
import { seedOf, ridges, selectRidges } from '../site/print.js';
import { drawStrokes, strokeSVG } from './strokes.mjs';
import { drawText, lettering, resvg, textSVG } from './lettering.mjs';
import { eachFile } from './size.mjs';
import { indexedPNG } from './png.mjs';
import { proofWall, wallSVG } from './wall.mjs';

const paper = '#f5f1e5', red = '#a22215', black = '#1b1916', cream = '#fff4da';
function palette(background, ink, stroke) {
  const rgb = hex => Buffer.from(hex.slice(1),'hex');
  const colors = [rgb(background)];
  for (const [color,n] of [[ink,10],[stroke,5]]) {
    for (let i=1; i<=n; i++) colors.push(rgb(color).map((v,j)=>Math.round(colors[0][j]+(v-colors[0][j])*i/n)));
  }
  return Buffer.concat(colors);
}
const light = palette(paper,black,red), dark = palette(red,paper,cream);

const text = (value, y, size) => {
  const w = [...value].reduce((n,c)=>n+(/[A-Za-z0-9]/.test(c)?.77:1),0);
  return {value,x:55,y,size:Math.min(size,625/w)};
};
export function layout({title, week, featured}, site, p, f) {
  // 공동 그림에는 우연히 먼저 나온 한 곳의 이름·편수·과거 측정일을 넣지 않습니다.
  const role = p && !jobOf(p.job).solo && p.job;
  const writer = site.people.get(featured) || p;
  const subject = role || f?.line?.text || f?.question || p?.name || (title.startsWith('만든 사람들 |') ? title.split(' | ')[1] : title.split(' | ')[0]);
  const lines = [];
  let rest = [...subject];
  while (rest.length>16 && lines.length<4) {
    const size = Math.ceil(rest.length / Math.ceil(rest.length/16));
    let end = rest.slice(0,Math.min(17,size+3)).lastIndexOf(' ');
    if (end < size*.6) end = size;
    if (rest[end]===' ') end++;
    lines.push(rest.splice(0,end).join(''));
  }
  lines.push(rest.join(''));
  const font = lines.length>1 ? Math.min(57,...lines.map(l=>625/[...l].length)) : 78;
  return {
    dark:!!p, seed:seedOf(role ? 'role/'+role : writer?.key || title), count:role ? 1 : writer?.count || 1,
    lines:[
      text('만든 사람들',75,35),
      ...lines.map((line,i)=>text(line,330+(i-(lines.length-1)/2)*69,font)),
      text(role ? 'AI가 인용한 출처' : p ? '인용된 글 '+p.count+'편' : f?.line?.ai || '',495,27),
      text(longDay(role ? site.week : week)+' 측정, 출처: GenRank.com'+(site.test?'   시험 자료':''),577,23)
    ].filter(l=>l.value)
  };
}

export function cardSVG(card, paths) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="${card.dark?red:paper}"/>
${card.lines.map(l=>textSVG(l,card.dark?paper:black)).join('')}
${strokeSVG(paths,card.dark?cream:red)}</svg>`;
}

const hash = value => createHash('sha256').update(value).digest('hex').slice(0,24);
async function version(...files) {
  const values = await Promise.all(files.map(f=>readFile(new URL(f,import.meta.url))));
  return hash(values.map(hash).join(''));
}

async function store(path, bytes) {
  await writeFile(path+'.part',bytes);
  await rename(path+'.part',path);
}

export async function artwork({dir, fonts, webkit, png, wallNames, put}) {
  const stats = {rendered:0, reused:0, seeds:0, wall:0};
  const curves = await version('../site/ridges.js','../site/print.js');
  const fontKey = fonts ? (await Promise.all(fonts.map(async f=>hash(await readFile(f))))).join('') : '';
  const engine = (webkit ? 'webkit' : 'resvg')+fontKey;
  const cache = new Set(await readdir(dir).catch(e=>{ if (e.code!=='ENOENT') throw e; return []; }));
  if (png || fonts) await mkdir(dir,{recursive:true});

  async function wall() {
    if (!fonts) {
      put('/wall.svg',wallSVG(wallNames));
      return 'svg';
    }
    const key = hash(engine+curves+await version('./wall.mjs','./lettering.mjs')+JSON.stringify(wallNames));
    const names = [key+'.png',key+'-small.png'];
    let pair;
    if (names.every(n=>cache.has(n))) pair = await Promise.all(names.map(n=>readFile(join(dir,n))));
    else {
      const svg = wallSVG(wallNames);
      if (webkit) pair = await proofWall(svg,fonts.at(-1));
      else {
        const paint = await resvg(await Promise.all(fonts.map(f=>readFile(f))));
        pair = [paint(svg),paint(svg.replace('width="1280" height="800"','width="640" height="400"'))];
      }
      stats.wall = 2;
      await Promise.all(names.map((n,i)=>store(join(dir,n),pair[i])));
    }
    put('/wall.png',pair[0]);
    put('/wall-small.png',pair[1]);
    return 'png';
  }

  async function cards(jobs) {
    const style = hash(engine+curves+await version('./og.mjs','./strokes.mjs','./lettering.mjs','./png.mjs'));
    const pending = [], cached = [];
    // 먼저 원고를 대조합니다. 맞으면 결을 계산하거나 글꼴을 열 필요가 없습니다.
    for (const [path,card] of jobs) {
      const name = hash(style+JSON.stringify(card))+'.png';
      if (png && cache.has(name)) {
        cached.push([path,join(dir,name)]);
      } else pending.push({...card,name,path});
    }
    await eachFile(cached,async ([path,file])=>{
      put(path,await readFile(file),file);
      stats.reused++;
    });
    if (!pending.length) return;
    pending.sort((a,b)=>a.seed-b.seed);
    // 압축과 저장을 기다리는 동안 다음 장을 그리되 한꺼번에 여덟 장까지만 둡니다.
    const batch = [], saving = new Set();
    let failure, previous, paths;
    function queue(file, bytes, path) {
      const save = !saving.has(file);
      saving.add(file);
      batch.push(Promise.resolve(bytes).then(async b=>{
        if (save) await store(file,b);
        if (path) put(path,b,file);
      }).catch(e=>{ failure ??= e; }));
    }
    async function flush() {
      await Promise.all(batch);
      batch.length = 0;
      saving.clear();
      if (failure) throw failure;
    }
    async function draw(card) {
      if (previous !== card.seed) {
        const file = curves+'-'+card.seed+'.deflate';
        if (png && cache.has(file)) paths = JSON.parse(inflateSync(await readFile(join(dir,file))));
        else {
          paths = ridges(card.seed,Infinity);
          stats.seeds++;
          if (png) queue(join(dir,file),deflateSync(JSON.stringify(paths)));
        }
        previous = card.seed;
      }
      const selected = selectRidges(paths,card.count);
      if (png) {
        const pixels = Buffer.alloc(1200*630);
        drawText(pixels,card.lines);
        drawStrokes(pixels,selected);
        const file = join(dir,card.name);
        const bytes = indexedPNG(1200,630,card.dark?dark:light,pixels);
        queue(file,bytes,card.path);
        if (batch.length>=8) await flush();
      } else put(card.path,Buffer.from(cardSVG(card,selected)));
      stats.rendered++;
    }
    if (png) {
      try { await lettering(pending,fonts,webkit,draw); }
      finally { await flush(); }
    }
    else for (const card of pending) await draw(card);
  }
  return {wall:await wall(),cards,stats};
}
