// 고운바탕과 고딕 A1을 만들 때 한 번 받아 우리 주소에서 내줍니다. 쓴 글자만 담아 가볍게 합니다. 둘 다 SIL OFL 1.1입니다.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
// latin은 숫자와 로마자를 한글의 키에 맞추는 비율입니다. 화면을 재어 정했습니다.
export const FACES = [
  { family: 'Gowun Batang', weight: 400, latin: 106 },
  { family: 'Gothic A1', weight: 400, latin: 103 },
  { family: 'Gothic A1', weight: 600, latin: 103 },
];
const PRINT = {
  'GowunBatang-Regular.ttf': 'gowunbatang', 'GothicA1-Regular.ttf': 'gothica1', 'GothicA1-SemiBold.ttf': 'gothica1',
};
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
    const sheet = String(await cached(dir, key + '.css', `https://fonts.googleapis.com/css2?family=${face.family.replace(/ /g, '+')}:wght@${face.weight}&text=${encodeURIComponent(chars)}`, AGENT));
    const url = /url\((https:[^)]+)\)\s*format\('woff2'\)/.exec(sheet)?.[1];
    if (!url) throw new Error('글꼴 주소를 읽지 못했습니다');
    files.set(name, await cached(dir, name, url));
    css.push(`@font-face{font-family:'${face.family}';font-weight:${face.weight};font-display:swap;src:url(fonts/${name}) format('woff2');unicode-range:${range(chars)}${i ? '' : `;size-adjust:${face.latin}%`}}`);
    if (i < 2) preload.push(`/fonts/${name}`);
  }
  return { files, css: css.join('\n'), preload };
}

// 공유 그림을 그릴 때 쓰는 원본 글꼴
export async function printFonts({ dir = 'data/fonts' } = {}) {
  const out = [];
  for (const [name, folder] of Object.entries(PRINT)) {
    await cached(dir, name, `https://raw.githubusercontent.com/google/fonts/main/ofl/${folder}/${name}`);
    out.push(join(dir, name));
  }
  return out;
}
