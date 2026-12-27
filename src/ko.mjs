// 우리말로 수와 날짜와 조사를 적습니다. 화면에서도 씁니다.
const ONE = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
const TEN = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
// 1 → 한, 20 → 스무, 21 → 스물한. 백부터는 숫자로 적습니다.
export function count(n) {
  if (n <= 0 || n > 99 || !Number.isInteger(n)) return n.toLocaleString('ko-KR');
  return n === 20 ? '스무' : TEN[Math.floor(n / 10)] + ONE[n % 10];
}
export const pieces = (n, unit = '편') => n > 99 ? `${count(n)}${unit}` : `${count(n)} ${unit}`;

const NAMES = ['하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export const several = n => NAMES[n - 1] || String(n);

// 로마자로 끝나는 이름은 소리로 받침을 정합니다.
const SOUND = { chatgpt: false, gemini: false, claude: false, copilot: true, perplexity: false, grok: true };
export function closed(name) {
  // 뒤에 딸린 괄호는 읽지 않으므로 떼고 봅니다.
  const word = name.replace(/(\s*\([^()]*\))+\s*$/, '') || name;
  const last = word.trim().at(-1) || '', code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 > 0;
  const tail = word.trim().split(/\s+/).at(-1).toLowerCase();
  if (tail in SOUND) return SOUND[tail];
  if (/\d/.test(last)) return '013678'.includes(last);
  // Briefing은 「브리핑」, Google은 「구글」로 읽습니다.
  // Camp는 「캠프」, Host는 「호스트」, Sheet는 「시트」, Hub는 「허브」로 읽어 받침이 없습니다.
  if (/([^aeiouyc][kpt]|c[pt]|(ea|ee|oa|ai|ou)[kpt]|hub)$/.test(tail) && !/pp$|tt$/.test(tail)) return false;
  return /(ng|[^aeiou]le|[bcklmnpt])$/.test(tail);
}
export const josa = (word, yes, no) => word + (closed(word) ? yes : no);

// 티스토리로, 유튜브 영상으로, 네이버 카페의 글로
export function toward(word) {
  const code = word.trim().at(-1).charCodeAt(0), l = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 === 8 : /(l|[^aeiou]le)$/i.test(word.trim());
  return word + (closed(word) && !l ? '으로' : '로');
}

// 구글 AI 개요와 Gemini가 읽었습니다
export function together(names) {
  if (names.length === 1) return names[0];
  const last = names.length - 1;
  return `${names.slice(0, last - 1).map(n => n + ', ').join('')}${josa(names[last - 1], '과', '와')} ${names[last]}`;
}
export const readBy = names => `${josa(together(names), '이', '가')} 읽었습니다`;

const parts = day => day.split('-').map(Number);
export const longDay = day => { const [y, m, d] = parts(day); return `${y}년 ${m}월 ${d}일`; };
export const shortDay = day => { const [, m, d] = parts(day); return `${m}월 ${d}일`; };
export function addDays(day, n) {
  const [y, m, d] = parts(day);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const weekday = day => '일월화수목금토'[new Date(day + 'T00:00:00Z').getUTCDay()] + '요일';
// 12월 20일 주의 크레딧은 다음 일요일인 27일에 올라오고, 그다음 크레딧은 1월 3일입니다.
export const nextOpen = week => addDays(week, 14);
export const today = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
export const isStale = (week, day = today()) => day > addDays(nextOpen(week), 2);
