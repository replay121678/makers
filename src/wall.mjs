import { ridgeField, engrave } from '../site/ridges.js';
import { esc } from './parts.mjs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

// 표지의 큰 지문은 한 사람의 지문과 달리 이번 주의 이름을 한데 모은 활판입니다.
// 명단과 글자의 좌표를 전송하지 않도록 발행할 때 한 장의 그림으로 굽습니다.
export function wallSVG(names) {
  const text = names.join('　') || '만든 사람들';
  const letters = [...(text+'　').repeat(Math.max(1,Math.ceil(2700/text.length)))];
  const dense = letters.length > 6500;
  const lanes = [], lines = engrave({...ridgeField(2663866647),pitch:7.8});
  const divisions = dense ? Math.ceil(Math.sqrt(letters.length/3100)) : 1;
  const c = Math.cos(-.39), s = Math.sin(-.39);
  for (const line of lines) {
    // 글줄이 되돌아오면 뒤집어서 언제나 왼쪽부터 읽습니다.
    let run = [], direction;
    const finish = () => {
      if (run.length >= 6) lanes.push(direction<0?run.reverse():run);
      run = [];
    };
    for (const p of line) {
      const x = 582+3.25*(p.x*c-p.y*s), y = 390+3.25*(p.x*s+p.y*c);
      if (x<8 || x>1270 || y<8 || y>792) { finish(); continue; }
      const dx = x - run.at(-1)?.x;
      if (Math.abs(dx)>.85) {
        if (run.length>1 && Math.sign(dx)!==direction) finish();
        direction = Math.sign(dx);
      }
      run.push({x:Math.round(x),y:Math.round(y)});
    }
    finish();
  }
  const length = lanes.reduce((n,line)=>n+line.length-1,0)*divisions;
  let at = 0, distance = 0;
  const rows = [];
  for (const line of lanes) for (let j=0;j<divisions;j++) {
    distance += line.length-1;
    const end = Math.round(letters.length*distance/length);
    const word = letters.slice(at,end).join('');
    at = end;
    if (!word.trim()) continue;
    const shift = ((j+.5)/divisions-.5)*18;
    const d = 'M'+line.map(({x,y},i)=>{
      const a = line[Math.max(0,i-1)], b = line[Math.min(line.length-1,i+1)];
      const angle = Math.atan2(b.y-a.y,b.x-a.x);
      return Math.round(x-shift*Math.sin(angle))+' '+Math.round(y+shift*Math.cos(angle));
    }).join(' ');
    const size = Math.min(15/divisions, 5.7*(line.length-1)/[...word].reduce((n,c)=>n+(/[ -~]/.test(c)?.65:1),0));
    rows.push(`<path id="l${at}" d="${d}" fill="none"/><text font-size="${size}" opacity="${.73+.24*Math.cos(at)}"><textPath xlink:href="#l${at}">${esc(word)}</textPath></text>`);
  }
  return `<svg width="1280" height="800" viewBox="0 0 1280 800" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><rect width="1280" height="800" fill="#b62412"/><g fill="#fff3d7" font-family="Gothic A1,sans-serif" font-weight="800">${rows.join('')}</g></svg>`;
}

// PNG 변환 꾸러미가 없는 오프라인 연습판도 같은 크기로 만듭니다.
export async function proofWall(svg, font) {
  const { pipeWebKit } = await import('../design/comp/webkit.mjs');
  const folder = await mkdtemp(join(tmpdir(),'wall-'));
  const path = join(folder,'wall.html');
  const b = await pipeWebKit(1);
  try {
    await writeFile(path, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Gothic A1';font-weight:800;src:url("${pathToFileURL(font)}")}body{margin:0}</style>${svg}<script>document.fonts.ready.then(()=>requestAnimationFrame(()=>window.pressReady=true))</script>`);
    await b.open(pathToFileURL(path).href);
    const full = await b.png();
    await b.evaluate("document.querySelector('svg').setAttribute('width','640');document.querySelector('svg').setAttribute('height','400');true");
    return [full, await b.png({width:640,height:400})];
  } finally { await b.close(); await rm(folder,{recursive:true,force:true}); }
}
