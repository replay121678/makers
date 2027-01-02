// 제목 속 두 낱말을 고르기로 바꿉니다. 스크립트가 없으면 아래 링크 목록이 그대로 남습니다.
for (const a of document.querySelectorAll('.pick')) {
  const nav = document.querySelector(a.getAttribute('href')), select = document.createElement('select');
  select.setAttribute('aria-label', nav.getAttribute('aria-label') + ' 고르기');
  for (const link of nav.children) {
    const now = link.hasAttribute('aria-current'), name = link.dataset.group;
    let group = select;
    if (name && !(group = [...select.children].find(g => g.label === name))) {
      group = document.createElement('optgroup');
      group.label = name;
      select.append(group);
    }
    group.append(new Option(link.textContent, link.href, now, now));
  }
  // field-sizing이 없는 브라우저에서도 고른 낱말만큼만 넓어지게 합니다.
  const fit = () => select.style.setProperty('--letters', [...select.selectedOptions[0].text].reduce((n, c) => n + (c === ' ' ? .28 : 1), 0));
  let browsing = false, current = select.selectedIndex;
  // 캡처를 넣은 뒤에 동네를 바꾸면 쪽을 옮기지 않고 cart.js가 표만 다시 붙입니다.
  const go = () => { if (dispatchEvent(new CustomEvent('go', { detail:select, cancelable:true }))) location.assign(select.value); else current = select.selectedIndex; };
  const sync = () => {
    const index = [...select.options].findIndex(o => o.value === location.href);
    select.selectedIndex = current = index < 0 ? [...select.options].findIndex(o => o.defaultSelected) : index;
    fit();
  };
  sync();
  if (nav.id === 'towns') addEventListener('hashchange', () => { sync(); remember(); });
  // 닫힌 고르기에서는 방향키를 누를 때마다 change가 옵니다.
  const cancel = () => { if (browsing) { select.selectedIndex = current; browsing = false; fit(); } };
  select.addEventListener('keydown', e => {
    if (/^(Arrow|Home|End|Page)/.test(e.key) && !e.altKey) browsing = true;
    if (e.key === 'Escape') cancel();
    // 목록을 펼치고 고르는 브라우저에서는 엔터 뒤에 change가 옵니다. 그래서 엔터를 막지 않고, 이미 바뀌어 있을 때만 바로 엽니다.
    if (browsing && e.key === 'Enter') {
      browsing = false;
      if (select.selectedIndex !== current) go();
    }
  });
  select.addEventListener('blur', cancel);
  select.addEventListener('pointerdown', () => { browsing = false; });
  select.addEventListener('change', () => { fit(); if (!browsing) go(); });
  a.replaceWith(select);
  nav.hidden = true;
}
// 고른 동네를 이 브라우저에만 적어 두고, 다음에 첫 화면으로 오면 그 동네의 선반을 엽니다.
const home = document.querySelector('header a').href, town = document.querySelector('select[aria-label^="동네"]');
function remember() {
  try {
    if (home === location.origin + location.pathname) {
      const mine = [...town.options].find(o => o.text === localStorage.getItem('town') && !o.selected);
      if (mine) location.replace(mine.value);
    } else if (town.selectedOptions[0].parentElement.label) localStorage.setItem('town', town.selectedOptions[0].text);
  } catch { /* 저장을 막은 브라우저에서는 늘 첫 동네부터 보여 줍니다. */ }
}
if (town) remember();
// 표마다 빌리러 갈 날과 반납할 날을 달력 파일로 만들고, 이 표의 주소를 보냅니다.
// 한국의 오늘을 한 번 구한 뒤에는 시차와 일광 절약 시간에 영향받지 않는 날짜로 계산합니다.
const iso = d => d.toISOString().slice(0,10);
const today = () => iso(new Date(Date.now() + 9 * 3600e3));
const later = (day, n) => new Date(+day + n * 864e5);
const say = d => `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
// 달력 파일은 한 줄이 75바이트를 넘지 않아야 합니다.
const line = (name, text) => (name + ':' + text.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')).match(/.{1,18}/gsu).join('\r\n ');
const event = (title, day, more) => ['BEGIN:VEVENT', line('UID', iso(day)+'-'+location.pathname+'-'+title+'@borrow'), `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
  `DTSTART;VALUE=DATE:${iso(day).replaceAll('-', '')}`, line('SUMMARY', title), ...more, 'END:VEVENT'];
// 달력에 넣은 날은 이 브라우저에도 적어 두었다가, 다음에 선반을 열면 갈 날이나 반납할 날을 맨 위에 보여 줍니다.
const validDay = d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && iso(new Date(d)) === d;
const plans = {
  read() {
    try {
      const rows = JSON.parse(localStorage.getItem('plans'));
      return Array.isArray(rows) ? rows.filter(p => typeof p?.item === 'string' && /^\/(?![/\\])/.test(p.url) &&
        validDay(p.go) && (!p.back || validDay(p.back))) : [];
    } catch { return []; }
  },
  write(list) { try { localStorage.setItem('plans', JSON.stringify(list)); } catch { /* 저장을 막은 브라우저입니다. */ } }
};
if (document.querySelector('.room')) for (const p of plans.read()) {
  const now = today(), end = p.back || p.go, left = d => (Date.parse(d) - Date.parse(now)) / 864e5;
  const drop = () => plans.write(plans.read().filter(q => q.url !== p.url));
  if (now > end) { drop(); continue; }
  const day = now <= p.go ? p.go : p.back, note = document.createElement('p'), link = document.createElement('a'), gone = document.createElement('button');
  link.href = p.url;
  link.textContent = p.item;
  gone.textContent = '지우기';
  gone.type = 'button';
  gone.addEventListener('click', () => { drop(); note.remove(); });
  note.className = 'mine';
  note.append(link, ` ${day === p.go ? '빌리러 가는' : '반납하는'} 날은 ${left(day) ? `${say(new Date(day))}이고, ${left(day)}일 남았습니다.` : '오늘입니다.'} `, gone);
  document.querySelector('main').prepend(note);
}
// 첫 화면에서 캡처를 넣고 「그 밖의 동네」로 왔으면, 물어볼 말을 캡처에서 찾은 이름으로 바꿉니다. 한 번 쓰고 지웁니다.
const words = document.querySelector('.ringing .words');
if (words) {
  let list; try { list = JSON.parse(sessionStorage.getItem('ask')); } catch { /* 깨진 값은 쓰지 않습니다. */ }
  try { sessionStorage.removeItem('ask'); } catch { /* 저장을 막은 브라우저입니다. */ }
  if (list?.length) words.textContent = words.nextElementSibling.dataset.copy = `${list.join(', ')}${list.length > 1 ? ' 가운데 지금 빌릴 수 있는 것이' : ''} 있나요? 회원 가입은 어떻게 하나요?`;
}
for (const b of document.querySelectorAll('[data-copy]')) {
  b.hidden = false;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = '복사했습니다'; }
    catch { b.textContent = '복사하지 못했습니다. 위의 말을 길게 눌러 복사하세요.'; }
  });
}
for (const plan of document.querySelectorAll('.plan')) {
  const { item, open, days } = plan.dataset, ticket = plan.closest('.ticket'), place = ticket.querySelector('h2').textContent;
  const input = plan.querySelector('input'), note = plan.querySelector('p'), [put, send] = plan.querySelectorAll('button');
  const shut = d => open && !open.includes(d.getUTCDay()), chosen = () => validDay(input.value) ? new Date(input.value) : null;
  let first = later(new Date(today()), 1);
  while (shut(first)) first = later(first, 1);
  input.min = today();
  input.value = iso(first);
  const tell = () => {
    const d = chosen();
    input.min = today();
    const past = input.value < input.min;
    put.disabled = !d || past || !!shut(d);
    const due = d && days ? later(d, +days) : null;
    // 반납할 날에 문을 닫으면 늦지 않게 그 앞에 여는 날로 잡습니다.
    let back = due;
    while (back && shut(back)) back = later(back, -1);
    note.textContent = !d ? '갈 날을 골라 주세요.' : past ? '오늘이나 그 뒤의 날짜를 골라 주세요.' :
      shut(d) ? `${'일월화수목금토'[d.getUTCDay()]}요일에는 문을 열지 않습니다. 다른 날을 골라 주세요.` :
      (due ? `${days}일 뒤인 ${say(due)}${+back === +due ? '에' : `은 쉬는 날이라, 그 앞의 ${say(back)}에`} 반납할 것도 함께 넣습니다. ` : '') + '공휴일에는 쉴 수 있으니 먼저 확인하세요.';
    return back;
  };
  input.addEventListener('input', tell);
  put.addEventListener('click', () => {
    const back = tell(), go = chosen();
    if (put.disabled) return;
    const rows = [...ticket.querySelectorAll('dl div')].map(r => r.children[0].textContent + ': ' + r.children[1].textContent);
    const where = rows.find(r => r.startsWith('주소: '))?.slice(4) ?? place, more = [line('LOCATION', where), line('DESCRIPTION', [place, ...rows, location.href].join('\n'))];
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//borrow//ko', ...event(`${item} 빌리러 가기`, go, more),
      ...(back ? event(`${item} 반납하기`, back, [...more, 'BEGIN:VALARM', 'ACTION:DISPLAY', line('DESCRIPTION', `${item} 반납`), 'TRIGGER:-PT12H', 'END:VALARM']) : []), 'END:VCALENDAR', ''].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type:'text/calendar' }));
    a.download = `${item} 빌리기.ics`;
    a.click();
    plans.write([...plans.read().filter(p => p.url !== location.pathname), { item, url:location.pathname, go:input.value, back:back ? iso(back) : '' }]);
    note.textContent = `달력 파일을 만들었습니다. 열면 ${say(go)}에 빌리${back ? `고 ${say(back)}에 반납하` : ''}는 일정이 들어갑니다. 남은 날은 첫 화면에서도 볼 수 있습니다.`;
  });
  send.addEventListener('click', async () => {
    try {
      if (navigator.share) return await navigator.share({ title:document.title, url:location.href });
      await navigator.clipboard.writeText(location.href);
      note.textContent = '이 표의 주소를 복사했습니다. 붙여 넣어 보내세요.';
    } catch (e) { if (e.name !== 'AbortError') note.textContent = '보내지 못했습니다. 주소창의 주소를 복사해 주세요.'; }
  });
  tell();
  plan.hidden = false;
}
// 답은 일요일마다 새로 나옵니다. 열흘이 지나도록 새 답을 받지 못했으면 알립니다.
const late = document.querySelector('#late');
if (late && Date.parse(today()) - Date.parse(late.dataset.week) > 10 * 864e5) late.hidden = false;
