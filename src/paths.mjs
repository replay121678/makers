import { createHash } from 'node:crypto';

// 같은 디렉터리에서 대소문자 충돌이나 윈도 예약 이름이 생겨도 한 조각에 담습니다.
export function component(text, preserveCase = false) {
  if (text && (preserveCase || text === text.toLowerCase()) && Buffer.byteLength(text) <= 160 &&
      !/[\\/:*?"<>|\x00-\x1f]|[. ]$|^~|^\.git$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(text)) return text;
  return digest(text);
}

function digest(text) {
  return '~' + createHash('sha256').update(text).digest('hex').slice(0,32);
}

// 직전 판의 철자를 먼저 예약합니다. 다른 글자가 같은 파일 이름이 되면 새 주소만 줄입니다.
export function routes(previous) {
  const occupied = new Map();
  const fold = path => path.normalize('NFC').toUpperCase();
  for (const path of previous) if (path.endsWith('/index.html')) {
    const dir = path.slice(0,-11);
    occupied.set(fold(dir),dir);
  }
  return (prefix, id) => {
    const dir = prefix + component(id,true);
    const key = fold(dir);
    if (!occupied.has(key)) occupied.set(key,dir);
    return prefix + encodeURIComponent(occupied.get(key) === dir ? component(id,true) : digest(id)) + '/';
  };
}
