// 본명조와 고딕 A1을 만들 때 한 번 받아 우리 주소에서 내줍니다. 둘 다 SIL OFL 1.1입니다.
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
export const FACES = [
  { family: 'Noto Serif KR', weight: 900, latin: 100, print: 'NotoSerifKR-Black.ttf' },
  { family: 'Gothic A1', weight: 600, latin: 103, print: 'GothicA1-SemiBold.ttf' },
  { family: 'Gothic A1', weight: 800, latin: 103, print: 'GothicA1-ExtraBold.ttf' },
];
const sheetUrl = face => `https://fonts.googleapis.com/css2?family=${face.family.replace(/ /g, '+')}:wght@${face.weight}`;
const LATIN = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '·×÷–—‘’“”…';

const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12);
async function cached(dir, name, url, agent) {
  const file = join(dir, name);
  try { return await readFile(file); } catch {}
  const res = await fetch(url, { headers: agent ? { 'user-agent': agent } : {}, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`글꼴을 받지 못했습니다 (${res.status})`);
  const body = Buffer.from(await res.arrayBuffer());
  await mkdir(dir, { recursive: true });
  await writeFile(file, body);
  return body;
}

const range = chars => [...chars].map(c => c.codePointAt(0)).sort((a, b) => a - b).map(c => 'U+' + c.toString(16)).join(',');

// 글자를 많이 나오는 순서로 묶어, 첫 화면은 묶음 한둘만 받으면 되게 합니다.
export function groups(texts, size = 420) {
  const seen = new Map();
  for (const text of texts) for (const c of new Set(text)) if (c > '~' && !LATIN.includes(c)) seen.set(c, (seen.get(c) || 0) + 1);
  const chars = [...seen].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([c]) => c), out = [LATIN];
  for (let i = 0; i < chars.length; i += size) out.push(chars.slice(i, i + size).join(''));
  return out;
}

export async function webFonts(texts, { dir = 'data/fonts' } = {}) {
  const files = new Map(), css = [], preload = [];
  for (const face of FACES) for (const [i, chars] of groups(texts).entries()) {
    const key = hash(`${face.family}${face.weight}${chars}`), name = `${face.family.replace(/\s/g, '').toLowerCase()}-${face.weight}-${key}.woff2`;
    const sheet = String(await cached(dir, key + '.css', `${sheetUrl(face)}&text=${encodeURIComponent(chars)}`, AGENT));
    const url = /url\((https:[^)]+)\)\s*format\('woff2'\)/.exec(sheet)?.[1];
    if (!url) throw new Error('글꼴 주소를 읽지 못했습니다');
    files.set(name, await cached(dir, name, url));
    css.push(`@font-face{font-family:'${face.family}';font-weight:${face.weight};font-display:swap;src:url(fonts/${name}) format('woff2');unicode-range:${range(chars)}${i ? '' : `;size-adjust:${face.latin}%`}}`);
    if (i < 2) preload.push(`/fonts/${name}`);
  }
  return { files, css: css.join('\n'), preload };
}

// resvg는 가변 글꼴의 축을 바꿀 수 없어 브라우저용 CSS 대신 굵기별 TTF를 받습니다.
export async function printFonts({ dir = 'data/fonts' } = {}) {
  const out = [];
  for (const face of FACES) {
    const path = join(dir, face.print);
    try { await access(path); } catch {
      const sheet = String(await cached(dir, face.print + '.css', sheetUrl(face), 'makers-print'));
      const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.ttf)\)/.exec(sheet)?.[1];
      if (!url) throw new Error(`${face.family} ${face.weight} TTF 주소가 없습니다`);
      await cached(dir, face.print, url);
    }
    out.push(path);
  }
  return out;
}

export async function proofFonts(dir) {
  const files = new Map(), css = [];
  for (const face of FACES) {
    files.set(face.print, await readFile(join(dir, face.print)));
    css.push(`@font-face{font-family:'${face.family}';font-weight:${face.weight};font-display:swap;src:url(fonts/${face.print}) format('truetype')}`);
  }
  return {files, css:css.join('\n'), preload: FACES.slice(0,2).map(f=>'/fonts/'+f.print)};
}
