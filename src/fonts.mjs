// 빌드할 때만 Gothic A1의 필요한 글자를 받아 우리 주소에서 내줍니다.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
export const FACES = [400, 700, 800].map(weight => ({family:'Gothic A1', weight}));
const sheetUrl = face => `https://fonts.googleapis.com/css2?family=${face.family.replace(/ /g, '+')}:wght@${face.weight}`;
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12);
async function cached(dir, name, url, agent, check) {
  const file = join(dir, name);
  try { return await readFile(file); } catch {}
  const res = await fetch(url, { headers: agent ? { 'user-agent': agent } : {}, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`글꼴을 받지 못했습니다 (${res.status})`);
  const body = Buffer.from(await res.arrayBuffer());
  check?.(body);
  await mkdir(dir, { recursive: true });
  await writeFile(file, body);
  return body;
}

const range = chars => [...chars].map(c => c.codePointAt(0)).sort((a, b) => a - b).map(c => 'U+' + c.toString(16)).join(',');

// 화면에 나오는 글자만 모읍니다. 자주 쓰는 글자는 앞 묶음에 둡니다.
export function groups(texts, size = 420) {
  const seen = new Map();
  for (const text of texts) for (const c of new Set(text)) {
    if (c >= ' ') seen.set(c, (seen.get(c) || 0) + 1);
  }
  const chars = [...seen].sort((a,b) => b[1] - a[1] || a[0].codePointAt(0) - b[0].codePointAt(0)).map(([c]) => c);
  const out = [];
  for (let i = 0; i < chars.length; i += size) out.push(chars.slice(i, i + size).join(''));
  return out;
}

export async function webFonts(texts, { dir = 'data/fonts' } = {}) {
  const files = new Map(), css = [], chunks = groups(texts);
  for (const face of FACES) for (const chars of chunks) {
    const key = hash(`${face.family}${face.weight}${chars}`), name = `${face.family.replace(/\s/g, '').toLowerCase()}-${face.weight}-${key}.woff2`;
    const sheet = String(await cached(dir, key + '.css', `${sheetUrl(face)}&text=${encodeURIComponent(chars)}`, AGENT));
    const url = /url\((https:[^)]+)\)\s*format\('woff2'\)/.exec(sheet)?.[1];
    if (!url) throw new Error('글꼴 주소를 읽지 못했습니다');
    files.set(name, await cached(dir, name, url));
    css.push(`@font-face{font-family:'${face.family}';font-weight:${face.weight};font-display:swap;src:url(fonts/${name}) format('woff2');unicode-range:${range(chars)}}`);
  }
  return { files, css: css.join('\n') };
}

function verifyCardFont(font) {
  if (font.readUInt32BE(0)!==0x10000 || !font.includes(Buffer.from('GothicA1-ExtraBold','utf16le').swap16()))
    throw Error('올바른 Gothic A1 ExtraBold TTF가 아닙니다');
  let weight;
  for (let i=12; i<12+16*font.readUInt16BE(4); i+=16) {
    const offset=font.readUInt32BE(i+8), length=font.readUInt32BE(i+12);
    if (offset+length>font.length) throw Error('TTF 파일이 잘렸습니다');
    if (font.toString('ascii',i,i+4)==='OS/2') weight=font.readUInt16BE(offset+4);
  }
  if (weight!==800) throw Error('글꼴 굵기가 800이 아닙니다');
}

// 공유 그림에는 굵기가 고정된 TTF가 필요합니다. 화면용 웹 글꼴과 달리 생략하지 않습니다.
export async function cardFont(dir, local) {
  const name = 'GothicA1-ExtraBold.ttf';
  try {
    let font;
    if (local) font = await readFile(new URL('../design/fonts/'+name, import.meta.url));
    else {
      try { font = await readFile(join(dir, name)); }
      catch (e) {
        if (e.code !== 'ENOENT') throw e;
        const sheet = await cached(dir, name+'.css', sheetUrl(FACES.find(f=>f.weight===800)), 'borrow-first');
        const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/.exec(sheet.toString())?.[1];
        if (!url) throw Error('TTF 주소가 없습니다');
        font = await cached(dir, name, url, undefined, verifyCardFont);
      }
    }
    verifyCardFont(font);
    return font;
  } catch (e) {
    throw Error('공유 그림에 필요한 Gothic A1 800 글꼴을 읽지 못해 빌드를 중단합니다. '+e.message, {cause:e});
  }
}
