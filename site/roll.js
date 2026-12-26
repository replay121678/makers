// 첫 대사 → 검은 화면 → 제목 → 올라가는 이름. 손이 닿으면 멈추고 따라갑니다.
import { lamp } from './beam.js';
import { sound } from './sound.js';
import { addDays, nextOpen, today } from './ko.js';

const LINE = 2400, BLACK = 650, TITLE = 1900, IDLE = 1300, PACE = 3.5; // PACE: 1초에 올라가는 글자 높이
const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
const $ = s => document.querySelector(s), hold = $('#hold'), noise = $('#sound'), next = $('#next');
let film, roll, em = 16, off = 0, speed = 0, max = 0, last = 0, idle = 0, down = false, over = false, focus = false, stopped = false, skip = null, turn = 0;
const seen = () => { try { return localStorage.seen; } catch { return '1'; } }, see = () => { try { localStorage.seen = '1'; } catch {} };
const nap = ms => new Promise(ok => { const t = setTimeout(done, ms); function done() { clearTimeout(t); skip = null; ok(); } skip = done; });

const light = lamp({ still: still.matches, shift: () => scrollY + off });
// 대사에는 대사의 빛이, 검은 화면에는 아무것도, 이름에는 이름마다 하나씩 닿습니다
const at = to => {
  root.dataset.at = to;
  const count = Number(film?.dataset.works) || 40, title = document.querySelectorAll(`.card .${film?.dataset.title || 'ask'} .title`);
  if (to === 'line') light.aim(document.querySelectorAll(film.querySelector('blockquote') ? '.scene blockquote' : '.scene .ask'), { count, fix: true, strong: 1.1 });
  if (to === 'title' || to === 'roll' || to === 'still') light.aim([...title, ...document.querySelectorAll('.roll .who:not(.none) .name b,.roll .who:not(.none)>b,.end>.title')], { count });
  light.on(to !== 'black');
};
const place = () => { roll.style.transform = off ? `translate3d(0,${-off}px,0)` : ''; };
const measure = () => { max = root.scrollHeight - innerHeight; em = parseFloat(getComputedStyle(root).fontSize); };
// 움직인 만큼을 진짜 스크롤로 바꿔, 손가락과 휠과 자판이 그대로 듣게 합니다.
function settle() {
  if (off) { const y = scrollY + off; off = 0; place(); scrollTo({ top: y, behavior: 'instant' }); }
  speed = 0; idle = performance.now() + IDLE;
}
function label() { hold.textContent = root.dataset.at === 'roll' && scrollY + off >= max - 1 ? '처음부터' : stopped ? '다시 올리기' : '멈춤'; }

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(48, now - last); last = now;
  if (root.dataset.at !== 'roll') return;
  const rest = max - scrollY - off, go = !(down || over || focus || stopped || now < idle || document.hidden || rest <= 0);
  // 천천히 움직이기 시작하고, 마지막 장 앞에서 천천히 섭니다.
  const want = go ? PACE * em * Math.min(1, .12 + rest / (em * 7)) : 0;
  speed += (want - speed) * (1 - Math.exp(-dt / (go ? 700 : 90)));
  if (speed > .5 && rest > 0) { off += Math.min(rest, speed * dt / 1000); place(); if (rest < .6) { settle(); label(); } }
}

async function play(first) {
  const me = ++turn;
  film = $('.film'); roll = $('.roll'); off = 0; place(); stopped = false; next.dataset.of = location.pathname;
  const days = film.dataset.week;
  $('.stale').hidden = today() <= addDays(nextOpen(days), 2);
  hold.hidden = noise.hidden = false; label();
  if (still.matches) { hold.hidden = true; root.classList.remove('play'); at('still'); scrollTo(0, 0); if (seen()) film.dataset.title = 'ask'; see(); return; }
  root.classList.add('play'); at('line'); scrollTo(0, 0);
  await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]);
  if (first && !seen()) film.dataset.title = 'brand'; else film.dataset.title = 'ask';
  at('line');
  await nap(LINE); if (me !== turn) return;
  at('black'); await nap(BLACK); if (me !== turn) return;
  at('title'); see(); measure(); await nap(TITLE); if (me !== turn) return;
  speed = 0; measure(); at('roll'); label(); ahead();
}

// 다음 대답은 미리 받아 두고, 화면만 갈아 끼워 소리가 끊기지 않게 합니다.
const kept = new Map();
const get = href => { if (!kept.has(href)) kept.set(href, fetch(href).then(async r => { if (!r.ok) throw Object.assign(new Error(), { status: r.status }); return r.text(); }).catch(e => { kept.delete(href); throw e; })); return kept.get(href); };
const ahead = () => { if (next.pathname !== location.pathname && !navigator.connection?.saveData) get(next.href).catch(() => {}); };
const say = (text, again) => { const note = $('.note'); note.textContent = text; if (again) { const b = document.createElement('button'); b.className = 'line'; b.textContent = '다시 해 보기'; b.onclick = again; note.append(' ', b); } };

async function show(href, push = true) {
  const me = ++turn;
  settle(); say(''); at('black'); roll.style.transition = 'opacity .25s';
  const slow = setTimeout(() => me === turn && say('대답을 가져오는 데 시간이 걸리고 있습니다'), 4000);
  try {
    const [text] = await Promise.all([get(href), new Promise(r => setTimeout(r, 300))]);
    if (me !== turn) return;
    const doc = new DOMParser().parseFromString(text, 'text/html'), fresh = doc.querySelector('.film');
    if (!fresh) { location.href = href; return; }
    if (push) history.pushState(null, '', href);
    $('.film').replaceWith(document.adoptNode(fresh)); document.title = doc.title; next.href = doc.querySelector('#next').href; say('');
    play(false);
  } catch (e) {
    if (me !== turn) return;
    at('roll');
    if (e.status === 404) say('그 대답은 이제 없습니다', () => { location.href = new URL('../q/', import.meta.url).href; });
    else say(navigator.onLine === false ? '인터넷이 끊겨 다음 대답을 가져오지 못했습니다' : '다음 대답을 가져오지 못했습니다', () => show(href, push));
  } finally { clearTimeout(slow); }
}

const touch = () => { skip?.(); if (root.dataset.at === 'roll' || root.dataset.at === 'title') settle(); };
addEventListener('pointerdown', e => { if (e.target.closest('.top,.foot,.note')) return; down = true; touch(); }, { passive: true });
for (const kind of ['pointerup', 'pointercancel']) addEventListener(kind, e => { if (kind === 'pointercancel' && e.pointerType === 'touch') return; down = false; idle = performance.now() + IDLE; });
for (const kind of ['touchend', 'touchcancel']) addEventListener(kind, () => { down = false; idle = performance.now() + IDLE; }, { passive: true });
addEventListener('wheel', touch, { passive: true });
addEventListener('scroll', () => { if (off) settle(); idle = performance.now() + IDLE; label(); }, { passive: true });
addEventListener('keydown', e => {
  if (e.key === ' ' && !e.target.closest('a,button,input')) { e.preventDefault(); if (root.dataset.at === 'roll') hold.click(); else skip?.(); }
  else if (/^(Arrow|Page|Home|End|Tab)/.test(e.key)) touch();
});
if (matchMedia('(hover: hover)').matches) for (const kind of ['mouseover', 'mouseout']) addEventListener(kind, e => { over = kind === 'mouseover' && !!e.target.closest('.roll a'); });
addEventListener('focusin', e => { focus = !!e.target.closest('.roll') && e.target.matches(':focus-visible'); if (focus) settle(); });
addEventListener('focusout', () => { focus = false; });
addEventListener('resize', () => { if (root.dataset.at === 'roll') { settle(); measure(); } if (root.dataset.at) at(root.dataset.at); });
addEventListener('popstate', () => show(location.href, false));

hold.onclick = () => {
  if (hold.textContent === '처음부터') return play(false);
  stopped = !stopped; settle(); idle = 0; label();
};
noise.onclick = () => { const on = noise.textContent === '소리'; noise.textContent = on ? '소리 끄기' : '소리'; sound(on).catch(() => { noise.textContent = '소리'; say('이 기기에서는 소리를 낼 수 없습니다'); }); };
document.addEventListener('click', e => {
  const a = e.target.closest('#next,.then a');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  if (a.pathname === location.pathname || a.pathname === new URL(document.querySelector('link[rel=canonical]').href).pathname) play(false); else show(a.href);
});

last = performance.now(); requestAnimationFrame(frame);
play(true);
