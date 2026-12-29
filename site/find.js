import { readInput, shardOf } from './people.js';
import { isStale, shortDay } from './ko.js';
import { printBody, seedOf, svg } from './print.js';
import './copy.js';

const form = document.querySelector('#find'), box = form.elements.q;
const answer = document.querySelector('.answer'), preview = document.querySelector('#sample');
const home = new URL('..', import.meta.url).pathname;
const path = (key,route) => route ? home+route.slice(1) : home+'p/'+key.split('/').map(encodeURIComponent).join('/')+'/';
const node = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), {textContent:text}, attrs);
let query = 0, frame;
function say(...items) {
  answer.replaceChildren(...items);
  answer.scrollIntoView({block:'nearest'});
}
async function search(text) {
  const want = readInput(text), current = ++query;
  if (!want) { box.focus(); return say(node('p','블로그나 채널의 주소를 넣어 주십시오.')); }
  if (want.crowd) return say(node('p',`여러 사람이 함께 쓰는 곳의 주소입니다. 명단에는 「${want.crowd}」로 오릅니다. 내 블로그나 채널 주소를 넣어 주십시오.`));
  const ids = [...new Set([want.id, want.raw, want.id.replace(/\s/g,'')].filter(Boolean))];
  say(node('p','찾고 있습니다.'));
  const timer = setTimeout(()=>{if (current === query) say(node('p','4초가 지났습니다. 연결이 느려 아직 찾고 있습니다.'));},4000);
  try {
    const shards = new Map(), found = new Map();
    for (const id of ids) {
      const file = shardOf(id, Number(form.dataset.shards));
      if (!shards.has(file)) {
        const res = await fetch(home+'find/'+file+'.json');
        if (!res.ok) throw Error(res.status);
        shards.set(file,await res.json());
      }
      if (query !== current) return;
      const data = shards.get(file);
      if (!Object.hasOwn(data,id)) continue;
      for (const row of data[id]) if (!want.key || row[0].toLowerCase() === want.key || want.key.startsWith('youtube:') || id === want.raw) found.set(row[0],row);
    }
    if (found.size === 1) {
      say(node('p','찾았습니다.'));
      const [key,,,,route] = found.values().next().value;
      location.href = path(key,route);
      return;
    }
    if (found.size) {
      const list = node('ul','');
      for (const [key,name,where,,route] of found.values()) {
        const li = node('li','');
        const id = key.slice(key.indexOf('/')+1);
        const label = [name,where,id !== name ? id : ''].filter(Boolean).join(' · ');
        li.append(node('a',label,{href:path(key,route)}));
        list.append(li);
      }
      return say(node('h2','같은 이름이 여럿 있습니다.'),list);
    }
    const fragment = document.querySelector('#none').content.cloneNode(true);
    if (isStale(form.dataset.week)) fragment.querySelector('.soon').textContent = `새 측정이 아직 오지 않아 ${shortDay(form.dataset.week)}의 명단을 그대로 걸어 두었다.`;
    say(fragment);
    const field = new URLSearchParams(location.search).get('c'), choice = answer.querySelector('.choices');
    if (field && choice && [...choice.options].some(o=>o.value===field)) {
      choice.value=field;
      choice.dispatchEvent(new Event('change',{bubbles:true}));
    }
    answer.focus({preventScroll:true});
    answer.scrollIntoView({block:'start'});
  } catch {
    if (current !== query) return;
    say(node('p',navigator.onLine === false?'인터넷이 끊겨 찾지 못했습니다.':'이름을 담은 파일을 가져오지 못했습니다.'),node('button','다시 찾기',{type:'button',onclick:()=>search(text)}));
  } finally { clearTimeout(timer); }
}
function update() {
  query++;
  answer.replaceChildren();
  if (!preview) return;
  clearTimeout(frame);
  frame = setTimeout(()=>{
    const input = readInput(box.value);
    const id = input?.id || box.value.trim() || '만든 사람들';
    const key = input?.key || 'naver/'+id;
    preview.innerHTML = svg(printBody(seedOf(key),1,id,'', '#bd2b19'));
  });
}
form.addEventListener('submit',e=>{
  e.preventDefault();
  const params = new URLSearchParams(location.search);
  if (box.value.trim()) params.set('q',box.value.trim());
  else params.delete('q');
  history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
  search(box.value);
});
box.addEventListener('input',update);
const asked = new URLSearchParams(location.search).get('q');
if (asked) { box.value = asked; update(); search(asked); }
else if (preview && matchMedia('(hover: hover)').matches) box.focus({preventScroll:true});
if (!asked) update();
form.dataset.ready = '1';
