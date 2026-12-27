import { arrange, paths } from './art.js';
import { positions, measureWith, stage } from './layout.js';
import { pieces } from './ko.js';

const $ = (s,p=document) => p.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const home = new URL('..', import.meta.url);
const ctx = document.createElement('canvas').getContext('2d');
const element = (parent, type, cls, text) => {
  const node = document.createElement(type);
  node.className = cls;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
};

let resize, demo, step, path = location.pathname;
async function mount(first) {
  const box = $('.carry'), scene = $('.stage'), info = $('.card'), back = $('.back');
  const line = $('blockquote').textContent, works = JSON.parse($('#film').textContent);
  const removed = new Set(), guide = $('.guide'), self = $('.self',guide);
  let row, letters, layout;
  resize?.disconnect();
  clearTimeout(demo);
  clearTimeout(step);
  if (!works.length) return;

  function draw() {
    const standing = [];
    for (const {button,work,x} of row) {
      const out = removed.has(work);
      button.classList.toggle('out',out);
      button.setAttribute('aria-pressed',out);
      if (!out) standing.push(x);
    }
    positions(layout,standing).forEach(([d,a],i) => {
      letters[i].style.transform = `translateY(${d}px) rotate(${a}deg)`;
    });
    const w = [...removed].at(-1);
    info.setAttribute('aria-hidden',!w);
    guide.setAttribute('aria-hidden',!!w);
    back.hidden = !w;
    if (!w) return;
    $('b',info).textContent = w.name;
    $('.article').textContent = w.title || new URL(w.url).hostname;
    $('.count').textContent = removed.size > 1 ? `. ${removed.size}명이 빠졌습니다` : '';
    const detail = $('.detail');
    detail.scrollTop = 0;
    detail.tabIndex = detail.scrollHeight > detail.clientHeight ? 0 : -1;
    $('.original').href = w.url;
    const other = $('.other');
    other.hidden = !w.key;
    if (w.key) other.href = new URL('p/'+w.key.split('/').map(encodeURIComponent).join('/')+'/',home);
  }
  const stop = () => {
    clearTimeout(step);
    clearTimeout(demo);
    box.classList.remove('lift');
  };
  back.onclick = () => { stop(); removed.clear(); draw(); row[0].button.focus({preventScroll:true}); };
  if (self) self.onclick = () => {
    stop();
    const next = () => {
      const person = row.find(p => p.work.self && !removed.has(p.work));
      if (!person || !box.isConnected) return;
      removed.add(person.work);
      if (still.matches) row.filter(p => p.work.self).forEach(p => removed.add(p.work));
      else step = setTimeout(next,350);
      draw();
    };
    next();
    back.focus({preventScroll:true});
  };

  function lay() {
    const W = box.clientWidth, phone = W < 700, foot = $('.foot');
    const top = info.offsetTop + info.offsetHeight + 8;
    box.style.minHeight = Math.max(phone ? 620 : 560,top + foot.offsetHeight + 300)+'px';
    const H = box.clientHeight;
    const measure = measureWith(ctx);
    layout = stage(line,works.length,W,H,top,foot.offsetTop,measure);
    const {size,glyphs,palm,ground,tall,gap,n} = layout;
    const focused = row?.find(p => p.button === document.activeElement)?.work;
    scene.replaceChildren();
    const say = element(scene,'div','say');
    say.setAttribute('aria-hidden','true');
    say.style.fontSize = size+'px';
    ctx.font = `900 ${size}px "Noto Serif KR"`;
    const m = ctx.measureText('를'), offset = (m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2 || size*.38;
    letters = glyphs.map(({ch,left,bottom}) => {
      const g = element(say,'span','',ch);
      g.style.cssText = `left:${left}px;top:${bottom-m.actualBoundingBoxDescent-size*.02-offset}px`;
      return g;
    });
    ctx.font = '800 100px "Gothic A1"';
    const end = foot.offsetTop-7, pad = phone ? 10 : 14, room = end-ground-pad, least = phone ? 11 : 13;
    row = arrange(works,n).map(({work,person:k},i) => {
      const x = W/2 + gap*(i+.5-n/2), z = tall/1000;
      const button = element(scene,'button','man'+(work.solo ? ' solo' : ''));
      button.type = 'button';
      button.setAttribute('aria-label',`${work.name}의 글 ${work.title || new URL(work.url).hostname} 빼기`);
      button.style.cssText = `left:${x-gap/2}px;top:${palm}px;width:${gap}px;height:${end-palm}px;--i:${Math.abs(i-(n-1)/2)}`;
      button.innerHTML = `<svg aria-hidden="true" class="figure" width="${k.w*z}" height="${tall}" viewBox="0 0 ${k.w} 1000" style="left:${gap/2-k.hand*z}px">${paths(k)}</svg>`;
      const tag = element(button,'span','tag',work.name);
      // 아주 긴 이름은 읽을 수 있는 크기까지만 줄이고 끝을 줄임표로 맺습니다. 온 이름은 눌렀을 때와 아래 목록에 나옵니다.
      const font = Math.max(least,Math.min(phone ? 16 : 22,room*100/ctx.measureText(work.name).width));
      tag.style.cssText = `top:${tall+pad}px;font-size:${font}px;max-height:${room}px`;
      button.onclick = () => {
        stop();
        if (!removed.delete(work)) removed.add(work);
        draw();
      };
      return {button,work,tag,x};
    });
    if (self) {
      const places = new Set(row.filter(p => p.work.self).map(({work}) => work.key || work.name));
      self.textContent = `제 이름을 받친 ${pieces(places.size, '곳')} 빼기`;
    }
    // 세로쓰기에서는 로마자와 한글의 실제 높이가 다를 수 있습니다.
    for (const {tag} of row) {
      tag.style.maxHeight = 'none';
      const h = tag.offsetHeight+1;
      if (h > room) tag.style.fontSize = Math.max(least,parseFloat(tag.style.fontSize)*room/h)+'px';
      tag.style.maxHeight = room+'px';
    }
    for (const w of removed) if (!row.some(p => p.work === w)) removed.delete(w);
    row.find(p => p.work === focused)?.button.focus({preventScroll:true});
    draw();
  }

  const fonts = Promise.all([document.fonts.load('900 60px "Noto Serif KR"',line),
    document.fonts.load('800 20px "Gothic A1"',works.map(w=>w.name).join('')),document.fonts.ready]).catch(()=>{});
  const late = await Promise.race([fonts,new Promise(ok=>setTimeout(()=>ok(true),800))]);
  if (!box.isConnected) return;
  box.classList.add('ready');
  lay();
  let bounds = '';
  const check = () => {
    const key = [box.clientWidth,box.clientHeight,info.offsetTop,info.offsetHeight,$('.foot').offsetHeight].join();
    if (bounds && key !== bounds) lay();
    bounds = key;
  };
  check();
  resize = new ResizeObserver(check);
  for (const el of [box,$('.top'),info,$('.foot')]) resize.observe(el);
  if (late === true) fonts.then(() => { if (box.isConnected) lay(); });
  if (!still.matches) {
    box.classList.add('lift');
    const end = 1900+Math.max(0,row.length*19-800);
    demo = setTimeout(() => {
      box.classList.remove('lift');
      if (!first || still.matches || !box.isConnected || scrollY) return;
      try {
        if (localStorage.getItem('carry-seen')) return;
        localStorage.setItem('carry-seen','1');
      } catch { return; }
      if (document.documentElement.dataset.touched || removed.size) return;
      const {work} = row[Math.floor(row.length/2)];
      removed.add(work);
      draw();
      demo = setTimeout(() => { removed.delete(work); draw(); },1400);
    },end);
  }
  const next = $('#next');
  if (next.pathname !== path && !navigator.connection?.saveData) get(next.href).catch(()=>{});
}

// 다음 대답의 HTML만 미리 받습니다. 뒤로 갈 때도 같은 주소와 문서 정보를 복원합니다.
const cache = new Map();
function get(href) {
  if (!cache.has(href)) {
    if (cache.size >= 5) cache.delete(cache.keys().next().value);
    cache.set(href, fetch(href).then(r => {
      if (!r.ok) throw Object.assign(new Error(),{status:r.status});
      return r.text();
    }).catch(e => { cache.delete(href); throw e; }));
  }
  return cache.get(href);
}
function note(text,again) {
  const p = $('.note');
  p.textContent = text;
  if (again) { p.append(' '); element(p,'button','', '다시 해 보기').onclick = again; }
}
let turn = 0;
async function show(href,push=true) {
  const me = ++turn;
  note('');
  const slow = setTimeout(() => me === turn && note('대답을 가져오는 데 시간이 걸리고 있습니다'),4000);
  try {
    const text = await get(href);
    if (me !== turn) return;
    const doc = new DOMParser().parseFromString(text,'text/html'), film = $('.film',doc);
    if (!film) { location.href = href; return; }
    if (push) history.pushState(null,'',href);
    path = location.pathname;
    document.title = doc.title;
    document.body.style.cssText = doc.body.style.cssText;
    for (const node of doc.querySelectorAll('meta[property],meta[name=description],meta[name=theme-color],link[rel=canonical]')) {
      const key = node.getAttribute('property');
      const old = $(key ? `meta[property="${key}"]` : node.name ? `meta[name="${node.name}"]` : 'link[rel=canonical]');
      old?.replaceWith(document.adoptNode(node));
    }
    $('.film').replaceWith(document.adoptNode(film));
    note('');
    scrollTo(0,location.hash === '#names' ? $('#names').offsetTop : 0);
    mount(false);
  } catch (e) {
    if (me !== turn) return;
    if (e.status === 404) note('그 대답은 이제 없습니다',() => {location.href = new URL('q/',home);});
    else note(navigator.onLine === false ? '인터넷이 끊겨 다음 대답을 가져오지 못했습니다' : '다음 대답을 가져오지 못했습니다',() => show(href,push));
  } finally { clearTimeout(slow); }
}
addEventListener('popstate',() => {
  if (path !== location.pathname) show(location.href,false);
  else { turn++; note(''); }
});
document.addEventListener('click',e => {
  const a = e.target.closest('#next,.then a');
  if (!a || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  show(a.href,a.pathname !== path || !!location.hash);
});
mount(true);
