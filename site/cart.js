// 장바구니를 캡처한 그림이나 AI에게 받은 답을 넣으면, 이 동네에서 빌릴 수 있는 이름에 노란 표를 붙입니다.
// 그림과 글은 이 기기에서만 읽습니다. 그림을 읽는 일은 read/reader.js가 따로 돌며 합니다.
const box = document.querySelector('.cart'), version = new URL(import.meta.url).search;
const { beside, find, findInLines, phrase, said, slip, spot, sum, title, wanted, wide } = await import('./match.js'+version);
const $ = s => box.querySelector(s), shot = $('.shot'), paper = $('.paper'), head = $('.total'), note = $('.told'), save = $('.save'), again = $('.again');
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
let names, reader, awake, turn = 0, slow, born, last, area = box.dataset.area, seen, ready, jump;
const first = area, below = []; for (let e = box; (e = e.nextElementSibling);) if (!e.hidden) below.push(e);
// 30초 동안 한 바이트도 오지 않으면 멈춥니다.
async function pull(url) {
  const ac = new AbortController(); let t;
  const tick = () => { clearTimeout(t); t = setTimeout(() => ac.abort(), 30000); };
  tick();
  try {
    const res = await fetch(url, { signal:ac.signal }); if (!res.ok) throw Error(res.status);
    const parts = [];
    for (const r = res.body.getReader();;) { const { done, value } = await r.read(); if (done) break; if (value.length) tick(); parts.push(value); }
    return JSON.parse(await new Blob(parts).text());
  } finally { clearTimeout(t); }
}
const table = () => names ??= pull(new URL('../names.json'+version, import.meta.url)).then(t => ready = t).catch(e => { names = undefined; throw e; });
const tell = (big, small) => { if (big !== undefined) head.textContent = big; note.textContent = small; };
const at = path => new URL('..'+path, import.meta.url).href;

function link(s) {
  const a = make('a'); a.href = s.href.startsWith('/') ? at(s.href) : s.href; if (!s.href.startsWith('#')) { a.target = '_blank'; a.rel = 'noopener'; } return a;
}
// 찾은 이름을 그림 위에 칠하고 그 줄 아래에 표를 붙입니다. 이미 붙인 표는 그대로 두어 새로 찾은 것만 움직입니다.
function stick(hits, table, W, H) {
  const want = new Map();
  for (const h of hits) { const s = slip(h, table, area); if (s) want.set((h.key ?? h.name)+h.index, [h, s]); }
  const on = new Set();
  for (const e of shot.querySelectorAll('[data-id]')) if (want.has(e.dataset.id)) on.add(e.dataset.id); else e.remove();
  for (const [id, [h, s]] of want) {
    if (on.has(id)) continue;
    const a = link(s), mark = make('i', 'ink'), [, y0, , y1] = h.line.box, pad = (y1-y0)*.12;
    a.className = s.sure ? 'slip' : 'slip ask'; a.dataset.id = id; const name = make('b'); name.append(...s.name.split(/(?<=\S)(?=장난감)/).flatMap((w, i) => i ? [make('wbr'), w] : [w])); a.append(name, make('small', '', s.note));
    a.style.setProperty('--y', ((y1+6)/H*100).toFixed(2)+'%');
    mark.dataset.id = id; mark.style.cssText = `left:${(h.x0-pad*2)/W*100}%;top:${(y0+pad)/H*100}%;width:${(h.x1-h.x0+pad*4)/W*100}%;height:${(y1-y0-pad*2)/H*100}%`;
    shot.append(mark, a);
  }
}
function finish(hits, table) {
  const r = sum(hits, table, area), rows = said(hits, table, area), read = new Set(hits.map(h => h.key ?? h.name)).size;
  const call = table.calls?.[area], [what, tag, rest] = title(call), h1 = box.querySelectorAll('h1 > span');
  h1[2].textContent = what; h1[3].replaceChildren(make('b', '', tag), rest);
  card.hidden = !call;
  if (call) { const [, say, copy, list] = card.children; copy.textContent = '이 말 복사하기'; copy.dataset.copy = say.textContent = phrase(wanted(hits, table)); list.innerHTML = call.html; }
  tell(r.head, r.told || (r.yes ? `빌리는 사람: ${r.who}. 노란 표를 누르면 빌리는 방법이 나옵니다.` : r.ask ? '흰 표를 누르면 도서관의 누리집에서 그 이름을 찾아봅니다.' : read ? `이름을 ${read}가지 읽었지만 이 동네 목록에는 없습니다.${rows.length ? ' 있는 동네를 아래에 적었습니다.' : ''}` : '이름이 작거나 잘렸으면 그 부분만 크게 캡처해 보세요.'));
  $('.picks').replaceChildren(...rows.map(r => {
    const li = make('li'), a = make('a'), q = make('a', 'asks', `「${r.text}」`); a.append(make('b', '', r.name)); a.href = at(r.href); q.href = r.ask;
    a.target = q.target = '_blank'; a.rel = q.rel = 'noopener'; li.append(a, ' ', make('span', '', r.told), ' ', q); return li;
  }));
}
// 흰 표를 누르면 물어볼 말로 내려갑니다. 주소는 바꾸지 않아 고른 동네가 그대로 남습니다.
const card = $('.dial');
box.addEventListener('click', e => { if (e.target.closest('a')?.getAttribute('href') === '#call') { e.preventDefault(); card.scrollIntoView({ block:'center', behavior:'smooth' }); card.focus({ preventScroll:true }); } });
const off = () => { clearTimeout(slow); clearTimeout(born); };
const begin = now => { off(); seen = now; again.hidden = save.hidden = card.hidden = $('.try').hidden = true; $('.picks').replaceChildren(); return ++turn; };
const trouble = (retry, what = '글자 읽는 프로그램을', more = ' 글로 붙여 넣으면 이 프로그램이 없어도 찾습니다.') => { off(); seen = undefined; tell(what+' 받지 못했습니다', '인터넷 연결을 확인하고 다시 해 보세요.'+more); again.hidden = false; again.onclick = retry; };

async function readPicture(file) {
  const now = begin({}), retry = () => readPicture(file);
  let msg = '처음에는 읽는 프로그램 17MB를 받습니다.', late, total = 0;
  // 12초 뒤 느림 안내는 끝날 때까지 남깁니다.
  const say = s => { msg = s; tell(undefined, late ? s+' 조금 느립니다. 그대로 두면 끝납니다.' : s); };
  tell('글자를 읽고 있습니다', msg);
  const img = make('img'); img.alt = '넣은 그림'; img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { if (now === turn) { seen = undefined; tell('그림을 열지 못했습니다', 'JPG나 PNG 그림을 골라 주세요.'); } return; }
  if (now !== turn) return;
  paper.hidden = true; shot.hidden = false; shot.replaceChildren(img); shot.className = 'shot reading';
  if (matchMedia('(max-width:900px)').matches) $('.result').scrollIntoView({ block:'start', behavior:'smooth' });
  // 사진은 글자를 읽기에 알맞은 너비로 줄입니다.
  const r = Math.min(1, 1600/img.naturalWidth, Math.sqrt(16e6/(img.naturalWidth*img.naturalHeight))), W = Math.round(img.naturalWidth*r), H = Math.round(img.naturalHeight*r);
  const c = make('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently:true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
  slow = setTimeout(() => { if (now === turn) { late = 1; say(msg); } }, 12000);
  const lines = [];
  try {
    const t = await table(); if (now !== turn) return;
    const stop = () => { reader?.terminate(); reader = awake = undefined; shot.classList.remove('reading'); trouble(retry); };
    reader ??= new Worker(new URL('../read/reader.js'+version, import.meta.url), { type:'module' });
    reader.onerror = () => now === turn && stop();
    if (!awake) born = setTimeout(() => now === turn && stop(), 30000);
    reader.onmessage = ({ data }) => {
      if (now !== turn) return;
      awake = 1; clearTimeout(born);
      if (data.got !== undefined) return !lines.length && !total && say(`읽는 프로그램을 받고 있습니다. ${Math.round(data.got*100)}%`);
      if (data.step === 'boot') return say('읽는 프로그램을 켜고 있습니다.');
      if (data.id !== now) return;
      if (data.error) return stop();
      if (data.step === 'find') say('글자가 있는 자리를 찾고 있습니다.');
      if (data.lines) say(`글 ${total = data.lines}줄을 읽고 있습니다.`);
      if (data.at) say(`글 ${total}줄 가운데 ${data.at}줄을 읽었습니다.`);
      if (data.line) { lines.push(data.line); stick(findInLines(lines, t, area), t, W, H); shot.style.setProperty('--read', data.line.box[3]/H); }
      if (data.done) { off(); shot.classList.remove('reading'); seen = { img, W, H, lines }; done(t); }
    };
    const { data } = g.getImageData(0, 0, W, H); reader.postMessage({ id:now, img:{ data, width:W, height:H } }, [data.buffer]);
  } catch { if (now === turn) { shot.classList.remove('reading'); trouble(retry); } }
}
// 읽기를 마친 그림입니다. 동네를 바꾸면 읽은 줄로 표만 다시 붙입니다.
function done(t) {
  const { lines, W, H } = seen, hits = findInLines(lines, t, area), k = W/shot.clientWidth, taken = [], tagged = hits.filter(h => slip(h, t, area)); stick(hits, t, W, H); finish(hits, t);
  // 이름이 촘촘하게 놓였으면 표를 한 줄로 줄입니다.
  const thin = tagged.some(h => tagged.some(n => n.line.box[1] > h.line.box[1] && n.line.box[1]-h.line.box[1] < 50*k && !h.right)); shot.classList.toggle('thin', thin || wide(W, H)); shot.classList.toggle('wide', wide(W, H));
  // 글을 다 읽었으므로 표를 글자가 덜 가리는 자리로 옮깁니다.
  for (const h of hits) {
    const e = shot.querySelector(`a[data-id="${CSS.escape((h.key ?? h.name)+h.index)}"]`); if (!e) continue;
    const w = e.offsetWidth*k, to = wide(W, H) ? beside(h, w) : h;
    h.y = spot(to, lines, taken, W, to.right ? w : w-20*k, e.offsetHeight*k); if (to.right) e.style.right = (1-taken.at(-1)[2]/W)*100+'%'; e.style.setProperty('--y', (h.y/H*100).toFixed(2)+'%');
  }
  last = { ...seen, thin, hits:hits.map(h => [h, slip(h, t, area)]).filter(([, s]) => s?.sure), head:head.textContent }; save.hidden = !last.hits.length;
}
addEventListener('go', e => {
  if (!seen || !box.contains(e.detail)) return;
  const href = e.detail.value, next = href.split('/').at(-2), town = e.detail.selectedOptions[0].text, call = /\/else\//.test(href);
  e.preventDefault(); area = next; if (!call) try { localStorage.setItem('town', town); } catch {}
  const same = next === first, main = box.parentElement;
  // 선반을 숨겨도 높이가 줄어 튀지 않게 합니다.
  main.style.minHeight = same ? '' : Math.max(0, scrollY+innerHeight-main.offsetTop-(main.nextElementSibling?.offsetHeight ?? 0)+1)+'px';
  for (const el of below) el.hidden = !same;
  if (!same) {
    if (!jump) box.after(jump = make('p', 'elsewhere')), jump.append(make('a'));
    Object.assign(jump.firstChild, { href, textContent:`${town}에서 빌릴 수 있는 장난감 모두 보기` });
  }
  if (jump) jump.hidden = same || call;
  if (seen.text) return readText(seen.text);
  for (const el of shot.querySelectorAll('[data-id]')) el.remove();
  if (seen.lines) done(ready);
});
async function readText(text) {
  const now = begin({ text }); tell('이름을 찾고 있습니다', '');
  let t; try { t = await table(); } catch { return now === turn && trouble(() => readText(text), '장난감 이름표를', ''); }
  if (now !== turn) return;
  const hits = find(text, t, false, area).map((h, i) => ({ ...h, index:0, i })), out = []; let from = 0;
  for (const h of hits) {
    const s = slip(h, t, area); if (!s) continue;
    const a = link(s); a.className = s.sure ? 'same' : 'same ask'; a.textContent = text.slice(h.start, h.end); out.push(text.slice(from, h.start), a); from = h.end;
  }
  paper.replaceChildren(...out, text.slice(from)); paper.hidden = false; shot.hidden = true; finish(hits, t);
}

// 그림을 고르거나, 끌어다 놓거나, 붙여 넣습니다.
const pick = $('input[type=file]'), form = $('form'), words = $('textarea'), write = $('.write');
pick.addEventListener('change', () => { if (pick.files[0]) readPicture(pick.files[0]); pick.value = ''; });
write.addEventListener('click', () => { form.hidden = !form.hidden; write.setAttribute('aria-expanded', !form.hidden); if (!form.hidden) words.focus(); });
form.addEventListener('submit', e => { e.preventDefault(); if (words.value.trim()) readText(words.value.slice(0, 20000)); });
$('.try').addEventListener('click', async () => { const now = turn; try { const f = await (await fetch($('.try').dataset.src)).blob(); if (now === turn) readPicture(f); } catch { if (now === turn) tell(undefined, '보기 그림을 받지 못했습니다. 인터넷 연결을 확인해 주세요.'); } });
const image = list => [...list ?? []].find(f => f.type.startsWith('image/'));
addEventListener('paste', e => {
  const f = image(e.clipboardData?.files); if (f) { e.preventDefault(); return readPicture(f); }
  if (e.target === words) setTimeout(() => form.requestSubmit());
});
addEventListener('dragover', e => { if ([...e.dataTransfer?.types ?? []].includes('Files')) { e.preventDefault(); box.classList.add('over'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) box.classList.remove('over'); });
addEventListener('drop', e => { box.classList.remove('over'); const f = image(e.dataTransfer?.files); if (f) { e.preventDefault(); readPicture(f); } });
$('.ways').hidden = write.disabled = false;

// 표가 붙은 모습을 그림으로 만들어 보내거나 저장합니다.
save.addEventListener('click', async () => {
  const { img, W, H, lines, hits, thin, head:title } = last, taken = [], home = new URL(at('/')), k = W/(wide(W, H) ? 900 : 390), c = make('canvas'), g = c.getContext('2d'), top = 76*k; c.width = W; c.height = H+top;
  g.fillStyle = '#274635'; g.fillRect(0, 0, W, top); g.fillStyle = '#ffd84a'; g.textBaseline = 'middle';
  const font = (w, px) => { g.font = `${w} ${px*k}px "Gothic A1","Malgun Gothic",sans-serif`; };
  for (let px = 22; font(800, px), g.measureText(title).width > W-36*k; px--);
  g.fillText(title, 18*k, 31*k);
  g.fillStyle = '#f6f2e4'; font(400, 13); g.fillText('사기 전에 빌리기  '+(home.host+home.pathname).replace(/\/$/, ''), 18*k, 56*k); g.drawImage(img, 0, top, W, H);
  for (const [h, s] of hits) {
    font(400, 13); const small = g.measureText(s.note).width; font(700, 15); const w = Math.max(g.measureText(s.name).width, small)+28*k, t = (thin ? 32 : 52)*k, down = spot(wide(W, H) ? beside(h, w) : h, lines, taken, W, w+6*k, t), x = taken.at(-1)[0], y = top+down;
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ffdf66'; g.fillRect(h.x0, top+h.line.box[1], h.x1-h.x0, h.line.box[3]-h.line.box[1]); g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffd84a'; g.beginPath(); for (const [a, b] of [[10*k, 0], [w, 0], [w, t], [10*k, t], [0, t-10*k], [0, 10*k]]) g.lineTo(x+a, y+b); g.fill();
    g.fillStyle = '#15231c'; g.fillText(s.name, x+16*k, y+(thin ? 17 : 18)*k); if (!thin) { font(400, 13); g.fillText(s.note, x+16*k, y+37*k); }
  }
  const file = new File([await new Promise(r => c.toBlob(r, 'image/jpeg', .9))], '빌릴 수 있는 장바구니.jpg', { type:'image/jpeg' });
  try { if (navigator.canShare?.({ files:[file] }) && matchMedia('(pointer:coarse)').matches) return await navigator.share({ files:[file], title, url:location.href }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = make('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
});
