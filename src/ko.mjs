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

const parts = day => day.split('-').map(Number);
export const longDay = day => { const [y, m, d] = parts(day); return `${y}년 ${m}월 ${d}일`; };
