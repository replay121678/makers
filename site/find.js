import { readInput, shardOf } from './people.js';
import { portrait } from './art.js';
import { addDays, nextOpen, shortDay, today } from './ko.js';

const form = document.querySelector('#find'), box = form.elements.q, answer = document.querySelector('.answer');
const el = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text }, more);
const home = new URL('..', import.meta.url).pathname, path = key => `${home}p/${key.split('/').map(encodeURIComponent).join('/')}/`;
const say = (...nodes) => { answer.replaceChildren(...nodes); };

async function search(text) {
  const want = readInput(text);
  if (!want) { box.focus(); return say(el('p', '블로그나 채널의 주소를 넣어 주십시오')); }
  if (want.crowd) return say(el('p', '여러 사람이 함께 쓰는 곳의 주소입니다', { className: 'lead' }), el('p', `명단에는 「${want.crowd}」로 오르고 쓴 사람은 나오지 않습니다. 내 블로그나 채널의 주소를 넣어 주십시오`));
  const ids = [...new Set([want.id, want.raw, want.id.replace(/\s/g, '')].filter(Boolean))];
  say(el('p', '찾고 있습니다'));
  const slow = setTimeout(() => say(el('p', '4초가 지났습니다. 연결이 느려 아직 찾고 있습니다')), 4000);
  try {
    const found = new Map();
    for (const id of ids) {
      const res = await fetch(`${home}find/${shardOf(id, Number(form.dataset.shards))}.json`);
      if (!res.ok) throw new Error(String(res.status));
      for (const row of (await res.json())[id] || []) if (!want.key || row[0].toLowerCase() === want.key || want.key.startsWith('youtube:') || id === want.raw) found.set(row[0], row);
    }
    if (found.size === 1) { say(el('p', '찾았습니다')); location.href = path([...found.keys()][0]); return; }
    if (found.size) {
      const list = el('ul', ''); list.className = 'works';
      for (const [key, name, where] of found.values()) { const li = el('li', ''); li.append(el('a', `${name}, ${where || key.split('/')[1]}`, { href: path(key) })); list.append(li); }
      return say(el('p', '같은 이름이 여럿 있습니다', { className: 'lead' }), list);
    }
    say(document.querySelector('#none').content.cloneNode(true));
    const week = form.dataset.week;
    if (today() > addDays(nextOpen(week), 2)) answer.querySelectorAll('p')[1].textContent = `이번 주에는 새로 잰 것이 없습니다. 지금 명단은 ${shortDay(week)}에 측정한 것입니다`;
  } catch {
    const again = el('button', '다시 찾기', { type: 'button', className: 'line', onclick: () => search(text) });
    say(el('p', navigator.onLine === false ? '인터넷이 끊겨 찾지 못했습니다' : '이름을 담은 파일을 가져오지 못했습니다', { className: 'lead' }), again);
  } finally { clearTimeout(slow); }
}

form.addEventListener('submit', e => { e.preventDefault(); history.replaceState(null, '', box.value.trim() ? `?q=${encodeURIComponent(box.value.trim())}` : location.pathname); search(box.value); });
const asked = new URLSearchParams(location.search).get('q');
function update() {
  const key = readInput(box.value)?.id || box.value.trim() || '찾기';
  document.querySelector('.holder').innerHTML = portrait(key);
}
box.addEventListener('input', update);
if (asked) { box.value = asked; update(); search(asked); } else if (matchMedia('(hover: hover)').matches) box.focus();
