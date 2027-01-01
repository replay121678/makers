import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import zlib from 'node:zlib';
import { esc } from './html.mjs';
import { cardFont } from './fonts.mjs';

const wasm = new URL('../node_modules/@resvg/resvg-wasm/index_bg.wasm', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

// 왼쪽 두 귀퉁이를 잘라 낸 노란 표와 화면 제목의 초록색을 그대로 씁니다.
function ticket({item, suffix, town, action, total}) {
  const line = (y, key, rest) => {
    const units = [...(key+rest)].reduce((n,c)=>n+(c===' ' ? 0.245 : 1.01),0);
    const size = Math.min(109, Math.floor(1070/units));
    return `<text x="600" y="${y}" font-size="${size}" letter-spacing="-4"><tspan fill="#0b7a4b">${esc(key)}</tspan>${esc(rest)}</text>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#274635"/>
<path fill="#ffd84a" d="M100 30H1170V600H100L30 530V100Z"/>
<g fill="#15231c" font-family="Gothic A1 ExtraBold, Gothic A1" font-weight="800" text-anchor="middle">
${line(190,item,suffix)}
${line(326,town,action)}
<path d="M84 393H1116" stroke="#15231c" stroke-opacity=".45" stroke-width="4" stroke-dasharray="16 14"/>
<text x="600" y="540" fill="#0b7a4b" font-size="116" letter-spacing="-4">${esc(total)}</text>
</g></svg>`;
}

let ready;
async function renderer(font, preview, log) {
  if (preview) {
    log('시험판에 resvg가 설치되지 않아 로컬 WebKit으로 PNG를 만듭니다.');
    const { previewCards } = await import('../design/comp/webkit.mjs');
    return previewCards(font);
  }
  const {initWasm, Resvg} = await import('@resvg/resvg-wasm');
  ready ??= readFile(wasm).then(bytes=>initWasm(bytes));
  await ready;
  return { draw(svg) {
    const scene = new Resvg(svg, {font:{fontBuffers:[font], defaultFontFamily:'Gothic A1 ExtraBold'}});
    let image;
    try {
      image = scene.render();
      // 글꼴을 열지 못해도 resvg는 배경만 있는 PNG를 만들 수 있습니다.
      const rgba = image.pixels;
      for (const [top,bottom] of [[45,210],[215,370],[415,580]]) {
        let ink = 0;
        // 노란 표 안만 셉니다. 표 밖의 벽은 글자만큼 어둡습니다.
        for (let y=top;y<bottom;y++) for (let x=Math.max(34,134-y,y-496);x<1166;x++) if (rgba[(y*1200+x)*4]<90) ink++;
        if (ink<5000) throw Error('공유 그림에 Gothic A1 800 글자가 빠져 빌드를 중단합니다.');
      }
      return Buffer.from(image.asPng());
    } finally { image?.free(); scene.free(); }
  }};
}

// Node 20에는 zlib.crc32가 없습니다.
const crc32 = zlib.crc32 ?? (bytes => {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit=0;bit<8;bit++) crc = crc&1 ? 0xedb88320^(crc>>>1) : crc>>>1;
  }
  return ~crc>>>0;
});

// 화면에는 작은 글씨를 보태지 않고 출처와 측정일을 PNG의 UTF-8 설명에 남깁니다.
function describe(png, credit) {
  const data = Buffer.from('iTXtDescription\0\0\0\0\0'+credit);
  const chunk = Buffer.alloc(data.length+8);
  chunk.writeUInt32BE(data.length-4);
  data.copy(chunk,4);
  chunk.writeUInt32BE(crc32(data), chunk.length-4);
  return Buffer.concat([png.subarray(0,-12),chunk,png.subarray(-12)]);
}

function valid(png) {
  if (!png || png.length<45 || png.readBigUInt64BE(0)!==0x89504e470d0a1a0an ||
      png.toString('ascii',12,16)!=='IHDR' || png.readUInt32BE(16)!==1200 || png.readUInt32BE(20)!==630) return false;
  let pixels = false;
  for (let i=8; i+12<=png.length;) {
    const end = i+8+png.readUInt32BE(i);
    if (end+4>png.length || crc32(png.subarray(i+4,end))!==png.readUInt32BE(end)) return false;
    const type = png.toString('ascii',i+4,i+8);
    if (type==='IDAT') pixels = true;
    if (type==='IEND') return pixels && end+4===png.length;
    i=end+4;
  }
  return false;
}

export async function drawCards(site, data, local, put, log, dir) {
  const font = await cardFont(join(data,'fonts'), local);
  const preview = !existsSync(wasm);
  if (preview && !local) throw Error('공유 그림을 만들려면 @resvg/resvg-wasm 2.6.2가 필요합니다. npm ci로 설치하세요.');
  const version = (preview ? 'webkit' : 'resvg-2.6.2')+hash(font);
  await mkdir(dir,{recursive:true});
  let paint, rendered = 0, reused = 0;
  try {
    for (const meta of site.cards.values()) {
      const svg = ticket(meta);
      const file = join(dir,hash(version+svg)+'.png');
      let png;
      try { png = await readFile(file); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (valid(png)) reused++;
      else {
        paint ??= await renderer(font, preview, log);
        png = await paint.draw(svg);
        if (!valid(png)) throw Error('1200×630 PNG를 만들지 못했습니다. '+meta.image);
        // 두 빌드가 같은 그림을 함께 그려도 서로의 임시 파일을 건드리지 않습니다.
        const part = `${file}.${process.pid}.part`;
        await writeFile(part,png);
        await rename(part,file);
        rendered++;
      }
      put(meta.image.slice(site.url.length),describe(png,meta.credit));
    }
  } finally { await paint?.close?.(); }
  return {rendered,reused};
}
