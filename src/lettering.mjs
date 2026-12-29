// 수천 장에 반복되는 제호, 날짜, 설명은 한 번만 그립니다.
// 한 번에 여러 줄을 조판해 큰 한글 글꼴을 장마다 다시 읽지 않습니다.
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { esc } from './parts.mjs';

export const textSVG = ({value, size, x, y}, ink) =>
  `<text x="${x}" y="${y}" font-family="Noto Serif KR" font-weight="900" fill="${ink}" font-size="${size}">${esc(value)}</text>`;

let ready;
export async function resvg(fontBuffers) {
  const { initWasm, Resvg } = await import('@resvg/resvg-wasm');
  ready ??= readFile(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))).then(bytes=>initWasm(bytes));
  await ready;
  return (svg, alpha = false) => {
    const image = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Gothic A1' } });
    let rendered;
    try {
      rendered = image.render();
      if (!alpha) return Buffer.from(rendered.asPng());
      const rgba = rendered.pixels, mask = Buffer.alloc(rgba.length/4);
      for (let i=0; i<mask.length; i++) mask[i] = rgba[4*i+3];
      return mask;
    } finally { rendered?.free(); image.free(); }
  };
}

// 변환 꾸러미가 없는 연습판에서는 표지를 찍을 때와 같은 로컬 WebKit을 씁니다.
async function withWebKit(font, run) {
  const { pipeWebKit } = await import('../design/comp/webkit.mjs');
  const folder = await mkdtemp(join(tmpdir(),'letters-'));
  const path = join(folder, 'text.html');
  let b;
  try {
    await writeFile(path, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Noto Serif KR';font-weight:900;src:url("${pathToFileURL(font)}")}</style>
<canvas></canvas><script>
document.fonts.load('900 78px "Noto Serif KR"').then(f=>window.pressReady=f.length>0);
function mask(lines,w,h) {
  const canvas=document.querySelector('canvas');
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  for (const {size,value,x,y} of lines) {
    ctx.font='900 '+size+'px "Noto Serif KR"';
    ctx.fillText(value,x,y);
  }
  const rgba=ctx.getImageData(0,0,w,h).data, bytes=new Uint8Array(w*h);
  for (let i=0;i<bytes.length;i++) bytes[i]=rgba[4*i+3];
  let result='';
  for(let i=0;i<bytes.length;i+=8192) result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(result);
}
</script>`);
    b = await pipeWebKit(1);
    await b.open(pathToFileURL(path).href);
    return await run(async (lines,w,h) =>
      Buffer.from(await b.evaluate(`mask(${JSON.stringify(lines)},${w},${h})`), 'base64'));
  } finally {
    await b?.close();
    await rm(folder,{recursive:true,force:true});
  }
}

const WIDTH = 668;
export async function lettering(cards, fonts, webkit, run) {
  const render = async raster => {
    const masks = new Map();
    // 같은 글줄은 마지막으로 쓴 뒤 버립니다.
    for (const card of cards) for (const line of card.lines) {
      const key = JSON.stringify([line.value,line.size]);
      if (!masks.has(key)) masks.set(key, {value:line.value, size:line.size, uses:0});
      line.mask = masks.get(key);
      line.mask.uses++;
    }
    for (let start=0; start<cards.length; start+=32) {
      const batch = cards.slice(start,start+32), pending = new Set();
      for (const card of batch) for (const {mask} of card.lines) if (!mask.alpha) pending.add(mask);
      if (pending.size) {
        let height = 0;
        const rows = [];
        for (const m of pending) {
          m.top = height;
          m.baseline = Math.ceil(m.size*1.2);
          m.height = Math.ceil(m.size*1.65);
          rows.push({value:m.value, size:m.size, x:4, y:height+m.baseline});
          height += m.height;
        }
        const sheet = await raster(rows,WIDTH,height);
        for (const m of pending) m.alpha = Buffer.from(sheet.subarray(WIDTH*m.top,WIDTH*(m.top+m.height)));
      }
      for (const card of batch) {
        await run(card);
        for (const {mask} of card.lines) if (--mask.uses === 0) delete mask.alpha;
      }
    }
  };
  if (webkit) return withWebKit(fonts[0],render);
  const paint = await resvg([await readFile(fonts[0])]);
  return render((lines,w,h)=>paint(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${lines.map(l=>textSVG(l,'#000000')).join('')}</svg>`,true));
}

export function drawText(pixels, lines) {
  for (const {x,y,mask} of lines) {
    let offset = 0;
    for (let j=0; j<mask.height; j++) {
      const at = (Math.round(y)-mask.baseline+j)*1200+x-4;
      for (let i=0; i<WIDTH; i++) {
        const a = mask.alpha[offset++];
        if (a) pixels[at+i] = Math.round(a*10/255);
      }
    }
  }
}
