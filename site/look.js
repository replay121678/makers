const get = id => document.getElementById(id);

// 정적 링크에서 고르기를 만듭니다. 하위 폴더에 발행해도 링크의 주소를 그대로 씁니다.
for (const id of ['kinds','areas']) {
  const nav = get(id), select = document.createElement('select');
  select.id = id === 'kinds' ? 'k' : 'a';
  select.setAttribute('aria-label', nav.getAttribute('aria-label'));
  for (const link of nav.children) {
    const active = link.hasAttribute('aria-current');
    select.add(new Option(link.textContent,link.dataset.key,active,active));
  }
  const fit = () => select.style.setProperty('--letters', select.selectedOptions[0].text.length);
  const go = () => location.assign(nav.children[select.selectedIndex].href);
  const current = select.selectedIndex;
  let browsing = false;
  fit();
  const cancel = () => { if (browsing) { select.selectedIndex = current; browsing = false; fit(); } };
  select.addEventListener('keydown', e => {
    if (/^(Arrow|Home|End|Page)/.test(e.key) && !e.altKey) browsing = true;
    if (e.key === 'Escape') cancel();
    if (browsing && e.key === 'Enter') { browsing = false; if (select.selectedIndex !== current) go(); }
  });
  select.addEventListener('blur', cancel);
  select.addEventListener('pointerdown', () => { browsing = false; });
  select.addEventListener('change', () => { fit(); if (!browsing) go(); });
  document.querySelector('h1 a[href="#'+id+'"]').replaceWith(select);
}
get('choices').hidden = true;

const slip = get('slip'), others = get('others'), own = get('own');
const list = document.querySelector('#more ul');
others.hidden = true;
function show(link, focus) {
  const current = slip.firstElementChild, next = link ? get(link.hash.slice(1)) : current;
  if (own.firstElementChild) current.append(own.firstElementChild);
  if (next !== current) {
    others.append(current);
    slip.append(next);
  }
  const match = next.querySelector('.match');
  if (match) own.append(match);
  get('ai').hidden = !!match && !get('ai').querySelector('blockquote');
  const status = document.querySelector('.near [role=status]');
  if (status) status.textContent = link.querySelector('small')?.textContent || '';
  if (list) {
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    link.setAttribute('aria-current','true');
  }
  if (focus) {
    next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest'});
  }
}
if (list) {
  const links = [...list.querySelectorAll('a')];
  show(links.find(a => a.hash === location.hash) || links[0], false);
  list.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    show(link, true);
  });
} else show(null,false);

// 구멍 가운데를 원본 좌표로 옮깁니다. 첫 제어점은 사진 속 끈의 접선에 둡니다.
const cord = get('cord'), photo = document.querySelector('figure img');
function tie() {
  const box = photo.getBoundingClientRect(), hole = slip.querySelector('.hole').getBoundingClientRect();
  const [x,y,angle] = cord.dataset.end.split(' ').map(Number);
  const hx = (hole.left+hole.width/2-box.left)*1152/box.width;
  const hy = (hole.top+hole.height/2-box.top)*864/box.height;
  const length = Math.hypot(hx-x,hy-y), t = angle*Math.PI/180;
  const down = matchMedia('(max-width:820px)').matches;
  const reach = Math.min(length*.42, down ? 118 : (x-hx)*.6);
  const a = x-reach*Math.cos(t), b = y+reach*Math.sin(t);
  const c = hx+(down ? -length*.19 : (x-hx)*.5);
  const d = hy+length*(down ? -.32 : .32);
  cord.setAttribute('d', `M${x} ${y}C${a} ${b} ${c} ${d} ${hx} ${hy}`);
}
const layout = new ResizeObserver(tie);
layout.observe(slip);
layout.observe(photo);
addEventListener('resize', tie);

// 두 지점의 대권 거리(km). 위치는 이 계산에만 쓰고 저장하지 않습니다.
function distance({latitude, longitude}, row) {
  if (!row.hasAttribute('data-lat')) return Infinity;
  const rad = Math.PI / 180, lat = Number(row.dataset.lat), lon = Number(row.dataset.lon);
  const h = Math.sin((lat-latitude)*rad/2)**2 +
    Math.cos(latitude*rad)*Math.cos(lat*rad)*Math.sin((lon-longitude)*rad/2)**2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1,h)));
}

const button = get('nearest');
if (button) {
  button.hidden = false;
  const status = button.nextElementSibling;
  function fail() {
    button.disabled = false;
    status.textContent = '위치를 확인하지 못했습니다.';
  }
  function sort({coords}) {
    if (!Number.isFinite(coords?.latitude) || !Number.isFinite(coords?.longitude)) return fail();
    const rows = [...list.children].map(row => ({row, km:distance(coords,row)}));
    rows.sort((a,b) => a.km - b.km);
    for (const {row, km} of rows) {
      if (Number.isFinite(km)) {
        const value = km < 1 ? Math.round(km*1000)+'m' : km.toFixed(1)+'km';
        const label = row.querySelector('small') || document.createElement('small');
        label.textContent = value;
        row.firstElementChild.firstElementChild.append(label);
      }
      list.append(row);
    }
    list.scrollTop = 0;
    const first = list.querySelector('a');
    show(first,false);
    button.disabled = false;
  }
  button.addEventListener('click', () => {
    button.disabled = true;
    status.textContent = '위치 확인 중';
    try { navigator.geolocation.getCurrentPosition(sort,fail,{timeout:10000}); }
    catch { fail(); }
  });
}
